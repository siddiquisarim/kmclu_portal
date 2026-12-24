import type { Request } from "express";
import { parse } from "csv-parse/sync";
import { prisma } from "../../lib/prisma";
import { ApiError } from "../../utils/apiError";
import { audit } from "../audit/audit.service";

export type ReconRow = { issue: string; gateway_order_id: string; receipt_no: string | null; portal_amount: number | null; bank_amount: number | null; portal_status: string | null; bank_status: string | null };

/**
 * Compares the gateway/bank settlement file with PAID orders in the portal.
 * Expected CSV columns (rename in your provider's export if needed):
 *   order_id, amount, status   (status: success/paid or failed)
 * Optional: txn_id, settled_at.
 */
export async function reconcileSettlement(req: Request, csv: Buffer, from?: Date, to?: Date) {
  const records: Record<string, string>[] = parse(csv, { columns: true, skip_empty_lines: true, trim: true, bom: true });
  if (records.length > 0 && !("order_id" in records[0]! && "amount" in records[0]! && "status" in records[0]!)) {
    throw ApiError.badRequest("Settlement file needs columns: order_id, amount, status");
  }
  const bank = new Map(records.map((r) => [r.order_id!, { amount: Math.round(Number(r.amount)), paid: /^(paid|success|captured|settled)$/i.test(r.status ?? "") }]));

  const createdAt = from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } : undefined;
  const orders = await prisma.paymentOrder.findMany({
    where: { OR: [{ status: "paid" }, { gatewayOrderId: { in: [...bank.keys()] } }], ...(createdAt ? { createdAt } : {}) },
  });
  const portal = new Map(orders.map((o) => [o.gatewayOrderId, o]));

  const issues: ReconRow[] = [];
  for (const [id, b] of bank) {
    const o = portal.get(id);
    if (!o) {
      if (b.paid) issues.push({ issue: "Paid at bank, unknown in portal", gateway_order_id: id, receipt_no: null, portal_amount: null, bank_amount: b.amount, portal_status: null, bank_status: "paid" });
      continue;
    }
    if (b.paid && o.status !== "paid") issues.push({ issue: "Paid at bank, not paid in portal", gateway_order_id: id, receipt_no: o.receiptNo, portal_amount: o.amount, bank_amount: b.amount, portal_status: o.status, bank_status: "paid" });
    else if (!b.paid && o.status === "paid") issues.push({ issue: "Paid in portal, failed at bank", gateway_order_id: id, receipt_no: o.receiptNo, portal_amount: o.amount, bank_amount: b.amount, portal_status: o.status, bank_status: "failed" });
    else if (b.paid && b.amount !== o.amount) issues.push({ issue: "Amount differs", gateway_order_id: id, receipt_no: o.receiptNo, portal_amount: o.amount, bank_amount: b.amount, portal_status: o.status, bank_status: "paid" });
  }
  for (const o of orders) {
    if (o.status === "paid" && !bank.has(o.gatewayOrderId)) {
      issues.push({ issue: "Paid in portal, missing from settlement file", gateway_order_id: o.gatewayOrderId, receipt_no: o.receiptNo, portal_amount: o.amount, bank_amount: null, portal_status: "paid", bank_status: null });
    }
  }

  const summary = {
    bankRows: records.length,
    portalPaid: orders.filter((o) => o.status === "paid").length,
    portalPaidTotal: orders.filter((o) => o.status === "paid").reduce((s, o) => s + o.amount, 0),
    bankPaidTotal: [...bank.values()].filter((b) => b.paid).reduce((s, b) => s + b.amount, 0),
    issues: issues.length,
  };
  await audit(req, "reconciliation_run", { entity: "PaymentOrder", meta: summary });
  return { summary, issues };
}
