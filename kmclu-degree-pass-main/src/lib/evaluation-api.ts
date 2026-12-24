// API client for the answer-sheet copy + challenge evaluation module.
// Uses the same cookie + CSRF helpers as the rest of the portal.

import { apiGet, apiGetPaginated, apiSend, apiUpload, ApiError, type Paginated, type RequestOpts } from "@/lib/api-client";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "/api";

export type EvalType = "copy" | "challenge";
export type EvalStatus = "payment_due" | "paid" | "confirmed" | "copy_shared" | "challenge_confirmed" | "rejected";
export type LoginMode = "otp" | "dob";

export type EvalConfig = {
  enabled: boolean;
  copy_fee: number;
  challenge_fee: number;
  copy_window_days: number;
  challenge_window_days: number;
  login_mode: LoginMode;
};

export type StudentProfile = {
  id: string;
  enrollment_no: string;
  full_name: string;
  course_code: string | null;
  course_name: string;
  term: string | null;
  phone_masked: string | null;
};

export type EligiblePaper = {
  id: string;
  paper_code: string;
  subject_name: string;
  session: string;
  semester: number;
  exam_date: string;
  apply_by: string;
  already_applied: boolean;
  fee: number;
};

export type EvalRequest = {
  id: string;
  tracking_code: string;
  type: EvalType;
  status: EvalStatus;
  paper_code: string;
  subject_name: string;
  session: string;
  semester: number;
  fee: number;
  reject_reason: string | null;
  created_at: string;
  paid_at: string | null;
  copy_shared_at: string | null;
  parent_id: string | null;
  can_view_copy: boolean;
  can_challenge: boolean;
  challenge_apply_by: string | null;
  receipt_no: string | null;
};

export type StaffEvalRequest = EvalRequest & {
  enrollment_no: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  confirmed_at: string | null;
  confirmed_by: string | null;
  has_scan: boolean;
  scan_name: string | null;
  rejected_at: string | null;
  updated_at: string;
};

export type EvalSettings = {
  enabled: boolean;
  copyWindowDays: number;
  challengeWindowDays: number;
  copyFee: number;
  challengeFee: number;
};

export type PaperRow = {
  id: string;
  paper_code: string;
  subject_name: string;
  course_code: string | null;
  session: string;
  semester: number;
  exam_date: string;
  active: boolean;
};

export type EvalReport = {
  counts: { type: EvalType; status: EvalStatus; count: number }[];
  fees_collected: number;
  paid_orders: number;
  waiting_over_7_days: number;
};

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function wrap<T>(fn: () => Promise<T>, fallback: string): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : fallback };
  }
}

function absoluteFromApi(pathOrUrl: string): string {
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl;
  if (!API_BASE.startsWith("http")) return pathOrUrl; // same-origin proxy setup
  return new URL(pathOrUrl, API_BASE).toString();
}

// ---------------------------------------------------------------------------
// Public + student
// ---------------------------------------------------------------------------

export const getEvalConfig = () => wrap(() => apiGet<EvalConfig>("/evaluation/config"), "Could not load settings.");

export const requestOtp = (enrollment_no: string, opts?: RequestOpts) =>
  wrap(() => apiSend<{ phone_masked: string; expires_in_seconds: number }>("POST", "/student-auth/otp", { enrollment_no }, opts), "Could not send OTP.");

export const verifyStudentLogin = (input: { enrollment_no: string; otp?: string; dob?: string }, opts?: RequestOpts) =>
  wrap(() => apiSend<StudentProfile>("POST", "/student-auth/verify", input, opts), "Login failed.");

export async function currentStudent(): Promise<StudentProfile | null> {
  try {
    return await apiGet<StudentProfile>("/student-auth/me");
  } catch {
    return null;
  }
}

export async function studentLogout() {
  try {
    await apiSend("POST", "/student-auth/logout");
  } catch {
    // best effort
  }
}

export const listEligiblePapers = () => wrap(() => apiGet<EligiblePaper[]>("/evaluation/papers"), "Could not load papers.");
export const listMyEvalRequests = () => wrap(() => apiGet<EvalRequest[]>("/evaluation/my"), "Could not load your applications.");

export const applyForCopy = (paper_id: string) =>
  wrap(() => apiSend<EvalRequest>("POST", "/evaluation/copy", { paper_id }), "Could not submit your application.");

export const applyForChallenge = (copyRequestId: string) =>
  wrap(() => apiSend<EvalRequest>("POST", `/evaluation/${copyRequestId}/challenge`), "Could not submit challenge evaluation.");

export const startEvalPayment = (id: string) =>
  wrap(async () => {
    const { checkoutUrl } = await apiSend<{ checkoutUrl: string }>("POST", `/evaluation/${id}/pay`);
    return absoluteFromApi(checkoutUrl);
  }, "Could not start payment.");

/** Opens in a new tab; the browser sends the student cookie (path /api). */
export const studentCopyUrl = (id: string) => `${API_BASE}/evaluation/${id}/copy`;

// ---------------------------------------------------------------------------
// Staff (COE + admin)
// ---------------------------------------------------------------------------

export const getEvalQueue = (query: { status?: EvalStatus; type?: EvalType; q?: string; page?: number }) =>
  wrap(() => apiGetPaginated<StaffEvalRequest>("/evaluation/staff/queue", query), "Could not load the queue.") as Promise<
    Result<Paginated<StaffEvalRequest>>
  >;

export const confirmEval = (id: string) =>
  wrap(() => apiSend<StaffEvalRequest>("POST", `/evaluation/staff/${id}/confirm`), "Could not confirm.");

export const rejectEval = (id: string, reason: string) =>
  wrap(() => apiSend<StaffEvalRequest>("POST", `/evaluation/staff/${id}/reject`, { reason }), "Could not reject.");

export const uploadEvalScan = (id: string, file: File) => {
  const fd = new FormData();
  fd.append("scan", file);
  return wrap(() => apiUpload<StaffEvalRequest>("POST", `/evaluation/staff/${id}/scan`, fd), "Could not upload the scan.");
};

export const staffScanUrl = (id: string) => `${API_BASE}/evaluation/staff/${id}/scan`;

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export const getEvalSettings = () => wrap(() => apiGet<EvalSettings>("/evaluation/admin/settings"), "Could not load settings.");

export const saveEvalSettings = (patch: Partial<EvalSettings>) =>
  wrap(() => apiSend<EvalSettings>("PATCH", "/evaluation/admin/settings", patch as Record<string, unknown>), "Could not save settings.");

export const importPapersCsv = (file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return wrap(
    () =>
      apiUpload<{ created: number; updated: number; totalRows: number; rowErrors: { row: number; reason: string }[] }>(
        "POST",
        "/evaluation/admin/papers/import",
        fd,
      ),
    "Could not import papers.",
  );
};

export const listPapers = (q?: string, page = 1) =>
  wrap(() => apiGetPaginated<PaperRow>("/evaluation/admin/papers", { q, page }), "Could not load papers.");

export const getEvalReport = () => wrap(() => apiGet<EvalReport>("/evaluation/admin/report"), "Could not load the report.");

export const challengesExportUrl = (from?: string, to?: string) => {
  const qs = new URLSearchParams();
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const s = qs.toString();
  return `${API_BASE}/evaluation/admin/challenges/export${s ? `?${s}` : ""}`;
};
