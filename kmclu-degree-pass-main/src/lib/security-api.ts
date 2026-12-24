// API calls for the security-hardening features: certificate serials and
// verification, finance desk (payments, refunds, reconciliation), feedback,
// audit chain check and admin 2-step reset.

import { API_ROOT, apiGet, apiGetPaginated, apiSend, apiUpload, ApiError, type RequestOpts } from "@/lib/api-client";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
async function wrap<T>(fn: () => Promise<T>, fallback: string): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : fallback };
  }
}

// ---- Certificates ----------------------------------------------------------

export async function issueCertificateSerial(requestId: string): Promise<{ serial: string; verify_url: string }> {
  return apiSend("POST", `/requests/${requestId}/certificate-serial`);
}

export type VerifyResult =
  | { valid: false }
  | { valid: true; serial: string; document: string; full_name: string; enrollment_no: string; course: string; issued_on: string | null; fingerprint: string | null };

export const verifyCertificate = (code: string) =>
  wrap(() => apiGet<VerifyResult>(`/requests/verify/${encodeURIComponent(code)}`), "Could not check this certificate.");

export const certificateDownloadUrl = (requestId: string, trackingCode: string, dob: string) =>
  `${API_ROOT}/documents/${requestId}/certificate?tracking_code=${encodeURIComponent(trackingCode)}&dob=${encodeURIComponent(dob)}`;

export const degreeReceiptUrl = (orderId: string, trackingCode: string) =>
  `${API_ROOT}/payments/${orderId}/receipt?tracking_code=${encodeURIComponent(trackingCode)}`;

export const evaluationReceiptUrl = (evaluationId: string) => `${API_ROOT}/evaluation/${evaluationId}/receipt`;

// ---- Finance desk ------------------------------------------------------------

export type FinanceOrder = {
  id: string;
  receipt_no: string | null;
  gateway: string;
  gateway_order_id: string;
  gateway_txn_id: string | null;
  bank_ref: string | null;
  mode: string | null;
  amount: number;
  status: "created" | "paid" | "failed";
  flag: string | null;
  created_at: string;
  paid_at: string | null;
  tracking_code: string | null;
  full_name: string | null;
  enrollment_no: string | null;
  purpose: string | null;
  refunded: number;
};

export type OrdersQuery = { status?: string; flagged?: string; q?: string; from?: string; to?: string; page?: number };

export const listOrders = (q: OrdersQuery) =>
  wrap(() => apiGetPaginated<FinanceOrder>("/finance/orders", q), "Could not load payments.");

export const ordersExportUrl = (q: OrdersQuery) => {
  const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== "") as [string, string][]);
  return `${API_ROOT}/finance/orders/export?${p.toString()}`;
};

export const financeReceiptUrl = (orderId: string) => `${API_ROOT}/finance/orders/${orderId}/receipt`;

export type RefundCandidate = { order_id: string; receipt_no: string | null; amount: number; reason: string; refunded: number };
export type RefundRow = {
  id: string;
  amount: number;
  reason: string;
  status: "initiated" | "completed" | "failed";
  initiatedByEmail: string;
  completedByEmail: string | null;
  createdAt: string;
  completedAt: string | null;
  paymentOrder: { receiptNo: string | null; gatewayOrderId: string };
};

export const refundCandidates = () => wrap(() => apiGet<RefundCandidate[]>("/finance/refunds/candidates"), "Could not load refund list.");
export const listRefunds = () => wrap(() => apiGet<RefundRow[]>("/finance/refunds"), "Could not load refunds.");
export const initiateRefund = (orderId: string, amount: number, reason: string) =>
  wrap(() => apiSend<RefundRow>("POST", `/finance/orders/${orderId}/refunds`, { amount, reason }), "Could not start the refund.");
export const completeRefund = (refundId: string, outcome: "completed" | "failed", note?: string) =>
  wrap(() => apiSend<RefundRow>("POST", `/finance/refunds/${refundId}/complete`, { outcome, note }), "Could not update the refund.");

export type ReconResult = {
  summary: { bankRows: number; portalPaid: number; portalPaidTotal: number; bankPaidTotal: number; issues: number };
  issues: { issue: string; gateway_order_id: string; receipt_no: string | null; portal_amount: number | null; bank_amount: number | null }[];
};
export const reconcile = (file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return wrap(() => apiUpload<ReconResult>("POST", "/finance/reconcile", fd), "Could not reconcile.");
};

// ---- Feedback ----------------------------------------------------------------

export type FeedbackInput = { name?: string; email?: string; phone?: string; category: string; message: string };
export const submitFeedback = (input: FeedbackInput, opts: RequestOpts) =>
  wrap(() => apiSend<{ reference: string }>("POST", "/feedback", input as Record<string, unknown>, opts), "Could not send your feedback.");

export type FeedbackRow = { id: string; name: string | null; email: string | null; phone: string | null; category: string; message: string; status: string; createdAt: string };
export const listFeedback = (status: "open" | "closed") => wrap(() => apiGet<FeedbackRow[]>("/feedback", { status }), "Could not load feedback.");
export const closeFeedback = (id: string) => wrap(() => apiSend<FeedbackRow>("POST", `/feedback/${id}/close`), "Could not close.");

// ---- Audit -------------------------------------------------------------------

export type ChainResult = { ok: boolean; checked: number; legacy: number; brokenAtSeq?: string; reason?: string };
export const verifyAuditChain = () => wrap(() => apiGet<ChainResult>("/admin/audit-logs/verify"), "Could not check the audit log.");
