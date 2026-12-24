import type { Request as ExpressRequest } from "express";
import { prisma } from "../../lib/prisma";
import { ApiError } from "../../utils/apiError";
import { audit } from "../audit/audit.service";
import { activeGateway } from "./payments.gateway.mock";
import { markPaid as advanceRequestPastPayment } from "../requests/requests.service";
import { markPaidFromWebhook as markEvaluationPaid } from "../evaluation/evaluation.service";

export async function initiatePayment(req: ExpressRequest, requestId: string, trackingCode: string) {
  const request = await prisma.degreeRequest.findUnique({ where: { id: requestId } });
  if (!request) throw ApiError.notFound("Request not found");
  if (request.trackingCode !== trackingCode.trim().toUpperCase()) {
    throw ApiError.forbidden("Tracking code does not match this request.");
  }
  if (request.currentStage !== "payment") throw ApiError.conflict("Payment is not due for this request.");

  const { orderId, checkoutUrl } = await activeGateway.createOrder(requestId, request.fee);

  await prisma.paymentOrder.create({
    data: { requestId, gateway: activeGateway.name, gatewayOrderId: orderId, amount: request.fee },
  });
  await audit(req, "payment_order_created", { entity: "DegreeRequest", entityId: requestId, meta: { orderId } });

  return { checkoutUrl };
}

/**
 * Handles a gateway webhook for BOTH degree-request orders and evaluation
 * (answer-sheet copy / challenge) orders.
 */
export async function handleWebhook(req: ExpressRequest, rawBody: Buffer, signatureHeader: string | undefined) {
  if (!activeGateway.verifyWebhookSignature(rawBody, signatureHeader)) {
    throw ApiError.forbidden("Invalid webhook signature.");
  }
  const { orderId, status } = activeGateway.parseWebhookPayload(rawBody);

  const order = await prisma.paymentOrder.findUnique({ where: { gatewayOrderId: orderId } });
  if (!order) throw ApiError.notFound("Unknown payment order.");

  // Idempotency + concurrency: claim the order with a conditional update.
  // Two webhooks arriving at the same time can no longer both pass a
  // "status === created" read and process the payment twice.
  const claimed = await prisma.paymentOrder.updateMany({
    where: { id: order.id, status: "created" },
    data: { status, rawWebhookPayload: JSON.parse(rawBody.toString("utf8")), verifiedAt: new Date() },
  });
  if (claimed.count === 0) {
    await audit(req, "payment_webhook_received", {
      entity: "PaymentOrder",
      entityId: order.id,
      meta: { orderId, status, note: "duplicate, ignored" },
    });
    return { ok: true };
  }
  await audit(req, "payment_webhook_received", { entity: "PaymentOrder", entityId: order.id, meta: { orderId, status } });

  if (order.requestId) {
    if (status === "paid") {
      await advanceRequestPastPayment(req, order.requestId);
      await audit(req, "payment_verified", { entity: "DegreeRequest", entityId: order.requestId });
    } else {
      await audit(req, "payment_failed", { entity: "DegreeRequest", entityId: order.requestId });
    }
  } else if (order.evaluationRequestId) {
    if (status === "paid") {
      await markEvaluationPaid(req, order.evaluationRequestId, { id: order.id, gatewayOrderId: order.gatewayOrderId, amount: order.amount });
    } else {
      await audit(req, "payment_failed", { entity: "EvaluationRequest", entityId: order.evaluationRequestId });
    }
  }

  return { ok: true };
}
