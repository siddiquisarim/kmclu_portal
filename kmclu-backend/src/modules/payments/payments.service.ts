import type { Request as ExpressRequest } from "express";
import type { PaymentOrder, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { financialYear, nextSequence } from "../../lib/sequence";
import { audit, auditTx } from "../audit/audit.service";
import { activeGateway } from "./payments.gateway.mock";
import type { GatewayPaymentInfo } from "./payments.gateway";
import { markPaidTx as advanceRequestPastPayment } from "../requests/requests.service";
import { markPaidFromWebhookTx as markEvaluationPaid } from "../evaluation/evaluation.service";

type OrderRef = { requestId: string } | { evaluationRequestId: string };

/**
 * Returns a checkout URL for the reference. Re-uses an open order created in
 * the last PAYMENT_ORDER_REUSE_MINUTES instead of opening a new gateway order
 * on every click (which used to leave many "created" orders per request).
 */
export async function createOrReuseOrder(req: ExpressRequest, ref: OrderRef, amount: number, auditEntity: string) {
  const refId = "requestId" in ref ? ref.requestId : ref.evaluationRequestId;
  const since = new Date(Date.now() - env.PAYMENT_ORDER_REUSE_MINUTES * 60_000);
  const open = await prisma.paymentOrder.findFirst({
    where: { ...ref, status: "created", amount, createdAt: { gte: since }, checkoutUrl: { not: null } },
    orderBy: { createdAt: "desc" },
  });
  if (open?.checkoutUrl) return { checkoutUrl: open.checkoutUrl, orderId: open.gatewayOrderId, reused: true };

  const { orderId, checkoutUrl } = await activeGateway.createOrder(refId, amount);
  await prisma.paymentOrder.create({
    data: { ...ref, gateway: activeGateway.name, gatewayOrderId: orderId, amount, checkoutUrl },
  });
  await audit(req, "payment_order_created", { entity: auditEntity, entityId: refId, meta: { orderId, amount } });
  return { checkoutUrl, orderId, reused: false };
}

export async function initiatePayment(req: ExpressRequest, requestId: string, trackingCode: string) {
  const request = await prisma.degreeRequest.findUnique({ where: { id: requestId } });
  if (!request || request.deletedAt) throw ApiError.notFound("Request not found");
  if (request.trackingCode !== trackingCode.trim().toUpperCase()) {
    throw ApiError.forbidden("Tracking code does not match this request.");
  }
  if (request.status !== "pending" || request.currentStage !== "payment") throw ApiError.conflict("Payment is not due for this request.");
  const { checkoutUrl } = await createOrReuseOrder(req, { requestId }, request.fee, "DegreeRequest");
  return { checkoutUrl };
}

async function newReceiptNo(tx: Prisma.TransactionClient) {
  const fy = financialYear();
  const n = await nextSequence(`receipt:${fy}`, tx);
  return `KMCLU/RCPT/${fy}/${String(n).padStart(6, "0")}`;
}

/**
 * Single place where an order becomes paid or failed — used by the webhook,
 * the browser return, and the pending-order sweep job.
 *
 * 1. A "paid" report is never trusted alone: the gateway is asked directly
 *    (double verification) and the amount must equal the order amount.
 * 2. The order is claimed with a conditional update, so concurrent or repeated
 *    notifications are processed once.
 * 3. Order update, receipt number, the request moving past payment and the
 *    audit rows commit in ONE transaction.
 */
export async function settleOrder(req: ExpressRequest, order: PaymentOrder, reported: GatewayPaymentInfo, source: "webhook" | "sweep" | "return") {
  if (order.status !== "created") {
    await audit(req, "payment_webhook_received", {
      entity: "PaymentOrder",
      entityId: order.id,
      meta: { source, reported: reported.status, note: `order already ${order.status}, ignored` },
    });
    return { outcome: "ignored" as const };
  }

  let info = reported;
  if (reported.status === "paid") {
    info = await activeGateway.fetchStatus(order.gatewayOrderId);
    await prisma.paymentOrder.update({ where: { id: order.id }, data: { statusCheckedAt: new Date() } });
    await audit(req, "payment_status_checked", {
      entity: "PaymentOrder",
      entityId: order.id,
      meta: { source, reported: reported.status, gateway: info.status, gatewayAmount: info.amount ?? null },
    });
    if (info.status === "pending") return { outcome: "pending" as const };
  }

  if (info.status === "failed") {
    const failed = await prisma.$transaction(async (tx) => {
      const claimed = await tx.paymentOrder.updateMany({
        where: { id: order.id, status: "created" },
        data: { status: "failed", verifiedAt: new Date() },
      });
      if (claimed.count === 1) {
        await auditTx(tx, req, "payment_failed", {
          entity: order.requestId ? "DegreeRequest" : "EvaluationRequest",
          entityId: order.requestId ?? order.evaluationRequestId ?? undefined,
          meta: { orderId: order.gatewayOrderId, source },
        });
      }
      return claimed.count === 1;
    });
    return { outcome: failed ? ("failed" as const) : ("ignored" as const) };
  }

  const paidAmount = info.amount ?? reported.amount;
  if (paidAmount !== order.amount) {
    await prisma.paymentOrder.update({ where: { id: order.id }, data: { flag: "amount_mismatch", paidAmount: paidAmount ?? null } });
    await audit(req, "payment_amount_mismatch", {
      entity: "PaymentOrder",
      entityId: order.id,
      meta: { expected: order.amount, received: paidAmount ?? null, source },
    });
    return { outcome: "amount_mismatch" as const };
  }

  return prisma.$transaction(async (tx) => {
    const receiptNo = await newReceiptNo(tx);
    const claimed = await tx.paymentOrder.updateMany({
      where: { id: order.id, status: "created" },
      data: {
        status: "paid",
        verifiedAt: new Date(),
        paidAt: new Date(),
        paidAmount,
        gatewayTxnId: info.gatewayTxnId ?? reported.gatewayTxnId ?? null,
        bankRef: info.bankRef ?? reported.bankRef ?? null,
        paymentMode: info.paymentMode ?? reported.paymentMode ?? null,
        receiptNo,
      },
    });
    if (claimed.count === 0) return { outcome: "ignored" as const };

    let advanced = false;
    if (order.requestId) advanced = await advanceRequestPastPayment(tx, req, order.requestId, receiptNo);
    else if (order.evaluationRequestId) advanced = await markEvaluationPaid(tx, req, order.evaluationRequestId, { ...order, receiptNo });

    if (!advanced) {
      // Money received but the request can no longer use it (already paid by
      // another order, rejected or deleted meanwhile) — flag for refund.
      await tx.paymentOrder.update({ where: { id: order.id }, data: { flag: "needs_refund" } });
      await auditTx(tx, req, "payment_duplicate", {
        entity: "PaymentOrder",
        entityId: order.id,
        meta: { receiptNo, amount: order.amount, needsRefund: true, source },
      });
    }
    await auditTx(tx, req, "payment_verified", {
      entity: order.requestId ? "DegreeRequest" : "EvaluationRequest",
      entityId: order.requestId ?? order.evaluationRequestId ?? undefined,
      meta: { orderId: order.gatewayOrderId, receiptNo, amount: order.amount, source, advanced },
    });
    return { outcome: "paid" as const, receiptNo };
  });
}

/** Gateway webhook for BOTH degree-request orders and evaluation orders. */
export async function handleWebhook(req: ExpressRequest, rawBody: Buffer, signatureHeader: string | undefined) {
  if (!activeGateway.verifyWebhookSignature(rawBody, signatureHeader)) {
    throw ApiError.forbidden("Invalid webhook signature.");
  }
  const reported = activeGateway.parseWebhookPayload(rawBody);
  const order = await prisma.paymentOrder.findUnique({ where: { gatewayOrderId: reported.orderId } });
  if (!order) throw ApiError.notFound("Unknown payment order.");

  if (order.rawWebhookPayload === null) {
    await prisma.paymentOrder.update({ where: { id: order.id }, data: { rawWebhookPayload: JSON.parse(rawBody.toString("utf8")) } });
  }
  await audit(req, "payment_webhook_received", { entity: "PaymentOrder", entityId: order.id, meta: { status: reported.status } });
  await settleOrder(req, order, reported, "webhook");
  return { ok: true };
}

/**
 * Pending-order sweep: asks the gateway about orders that never got a webhook.
 * Run every 15 minutes from cron (npm run payments:sweep).
 */
export async function sweepPendingOrders(req: ExpressRequest) {
  const orders = await prisma.paymentOrder.findMany({
    where: {
      status: "created",
      flag: null,
      createdAt: { lt: new Date(Date.now() - 15 * 60_000), gt: new Date(Date.now() - 3 * 86_400_000) },
    },
    take: 200,
    orderBy: { createdAt: "asc" },
  });
  const results: Record<string, number> = {};
  for (const order of orders) {
    const info = await activeGateway.fetchStatus(order.gatewayOrderId);
    const { outcome } = await settleOrder(req, order, info, "sweep");
    results[outcome] = (results[outcome] ?? 0) + 1;
  }
  return { checked: orders.length, results };
}
