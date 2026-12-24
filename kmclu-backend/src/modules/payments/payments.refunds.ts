import type { Request } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { audit, auditTx } from "../audit/audit.service";
import { activeGateway } from "./payments.gateway.mock";

/** Paid orders that most likely need a refund. Finance decides; nothing is refunded automatically. */
export async function refundCandidates() {
  const [flagged, rejectedEval, deniedDegree] = await Promise.all([
    prisma.paymentOrder.findMany({ where: { status: "paid", flag: { in: ["needs_refund", "amount_mismatch"] } }, include: { refunds: true } }),
    prisma.paymentOrder.findMany({ where: { status: "paid", evaluationRequest: { status: "rejected" } }, include: { refunds: true } }),
    prisma.paymentOrder.findMany({ where: { status: "paid", request: { status: "denied" } }, include: { refunds: true } }),
  ]);
  const seen = new Set<string>();
  const out: { order_id: string; receipt_no: string | null; amount: number; reason: string; refunded: number }[] = [];
  const add = (list: typeof flagged, reason: string) => {
    for (const o of list) {
      if (seen.has(o.id)) continue;
      seen.add(o.id);
      const refunded = o.refunds.filter((r) => r.status !== "failed").reduce((s, r) => s + r.amount, 0);
      if (refunded >= o.amount) continue;
      out.push({ order_id: o.id, receipt_no: o.receiptNo, amount: o.amount, reason, refunded });
    }
  };
  add(flagged, "Duplicate or late payment");
  add(rejectedEval, "Evaluation application rejected after payment");
  add(deniedDegree, "Degree request denied after payment (check fee policy)");
  return out;
}

export async function initiateRefund(req: Request, orderId: string, amount: number, reason: string) {
  const order = await prisma.paymentOrder.findUnique({ where: { id: orderId }, include: { refunds: true } });
  if (!order || order.status !== "paid") throw ApiError.badRequest("Only paid orders can be refunded.");
  const already = order.refunds.filter((r) => r.status !== "failed").reduce((s, r) => s + r.amount, 0);
  if (amount < 1 || already + amount > order.amount) {
    throw ApiError.badRequest(`Refund exceeds the refundable amount (Rs. ${order.amount - already}).`);
  }

  const { refundId } = await activeGateway.initiateRefund({
    gatewayOrderId: order.gatewayOrderId,
    gatewayTxnId: order.gatewayTxnId,
    amount,
    reason,
  });

  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const refund = await tx.refund.create({
      data: {
        paymentOrderId: order.id,
        amount,
        reason,
        gatewayRefundId: refundId,
        initiatedById: req.user!.sub,
        initiatedByEmail: req.user!.email,
      },
    });
    await auditTx(tx, req, "refund_initiated", {
      entity: "Refund",
      entityId: refund.id,
      meta: { paymentOrderId: order.id, receiptNo: order.receiptNo, amount, reason, gatewayRefundId: refundId },
    });
    return refund;
  });
}

/** Second person confirms the money actually left (from the gateway/bank statement). */
export async function completeRefund(req: Request, refundId: string, outcome: "completed" | "failed", note?: string) {
  const refund = await prisma.refund.findUnique({ where: { id: refundId } });
  if (!refund) throw ApiError.notFound("Refund not found.");
  if (refund.status !== "initiated") throw ApiError.conflict("This refund is already closed.");
  if (env.REFUND_MAKER_CHECKER && refund.initiatedById === req.user!.sub) {
    throw ApiError.forbidden("A different person must confirm this refund (maker-checker).");
  }
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const updated = await tx.refund.update({
      where: { id: refundId },
      data: {
        status: outcome,
        completedById: req.user!.sub,
        completedByEmail: req.user!.email,
        completedAt: new Date(),
        failureReason: outcome === "failed" ? note ?? "Not specified" : null,
      },
    });
    await auditTx(tx, req, outcome === "completed" ? "refund_completed" : "refund_failed", {
      entity: "Refund",
      entityId: refundId,
      meta: { amount: refund.amount, note: note ?? null },
    });
    return updated;
  });
}

export async function listRefunds() {
  return prisma.refund.findMany({ orderBy: { createdAt: "desc" }, take: 500, include: { paymentOrder: { select: { receiptNo: true, gatewayOrderId: true } } } });
}

export async function logRefundExport(req: Request, rows: number) {
  await audit(req, "finance_export_downloaded", { entity: "Refund", meta: { rows } });
}
