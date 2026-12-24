// Frontend data layer for the KMCLU document-request workflow.
// Catalogue data (services/courses/departments/fees/denial reasons) is
// static and mirrors the backend's seed data 1:1 — it never changes at
// runtime, so there's no need to fetch it over the network. Everything
// that actually changes (requests, approvals, accounts) goes through the
// real backend API (see /kmclu-backend) over `api-client.ts`.

import { type RequestOpts, apiGet, apiGetPaginated, apiSend, apiUpload, ApiError } from "./api-client";

export const STAGES = ["hod", "library", "proctor", "payment", "finance", "hostel", "coe"] as const;
export type Stage = (typeof STAGES)[number];
export type Status = "pending" | "approved" | "denied";

export const STAGE_LABEL: Record<string, string> = {
  hod: "Head of Department",
  library: "Library",
  proctor: "Proctor Office",
  payment: "Fee Payment",
  finance: "Finance",
  hostel: "Hostel",
  coe: "Controller of Examination",
  done: "Completed",
};

export const DEPARTMENTS = [
  { code: "cse", name: "Computer Science & Engineering" },
  { code: "ece", name: "Electronics & Communication" },
  { code: "me",  name: "Mechanical Engineering" },
  { code: "ce",  name: "Civil Engineering" },
  { code: "ba",  name: "Business Administration" },
  { code: "sci", name: "Sciences" },
  { code: "hum", name: "Humanities" },
] as const;
export type DepartmentCode = (typeof DEPARTMENTS)[number]["code"];

export const DEPARTMENT_LABEL: Record<string, string> =
  Object.fromEntries(DEPARTMENTS.map((d) => [d.code, d.name]));

export const COURSES: { code: string; name: string; dept: DepartmentCode }[] = [
  { code: "btech-cse", name: "B.Tech — Computer Science",       dept: "cse" },
  { code: "btech-ece", name: "B.Tech — Electronics & Comm.",    dept: "ece" },
  { code: "btech-me",  name: "B.Tech — Mechanical",             dept: "me"  },
  { code: "btech-ce",  name: "B.Tech — Civil",                  dept: "ce"  },
  { code: "mba",       name: "MBA",                             dept: "ba"  },
  { code: "bba",       name: "BBA",                             dept: "ba"  },
  { code: "bsc-phy",   name: "B.Sc — Physics",                  dept: "sci" },
  { code: "bsc-math",  name: "B.Sc — Mathematics",              dept: "sci" },
  { code: "ba-eng",    name: "B.A — English",                   dept: "hum" },
];

export function courseByCode(code: string) {
  return COURSES.find((c) => c.code === code);
}

// ---------------------------------------------------------------------------
// Document / service catalogue
// ---------------------------------------------------------------------------

export const DOC_TYPES = [
  "passport_photo",
  "marksheets_all",
  "final_sem_marksheet",
  "highschool_marksheet",
  "intermediate_marksheet",
  "marksheet_to_correct",
  "degree_copy",
  "fee_receipt",
  "fir_copy",
  "affidavit",
  "application",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export type ServiceCode =
  | "degree"
  | "transfer_certificate"
  | "character_certificate"
  | "transcript"
  | "bonafide"
  | "provisional_degree"
  | "diploma_certificate"
  | "medium_certificate"
  | "marksheet_correction"
  | "degree_correction"
  | "duplicate_marksheet"
  | "duplicate_degree";

export type ServiceGroup = "certificates" | "corrections";

export type Service = {
  code: ServiceCode;
  name: string;
  group: ServiceGroup;
  fee: number;
  fee_per_semester?: number;
  stages: Stage[];
  optional_hostel?: boolean;
  documents: DocType[];
};

const FULL_FLOW: Stage[] = ["hod", "library", "proctor", "payment", "finance", "coe"];

export const SERVICES: Service[] = [
  { code: "degree", name: "Degree Certificate", group: "certificates", fee: 0, stages: FULL_FLOW, documents: ["passport_photo", "final_sem_marksheet"] },
  { code: "transfer_certificate", name: "Transfer Certificate (Migration)", group: "certificates", fee: 500, stages: ["hod", "library", "proctor", "payment", "finance", "coe"], optional_hostel: true, documents: ["passport_photo", "final_sem_marksheet", "application"] },
  { code: "character_certificate", name: "Character Certificate", group: "certificates", fee: 0, stages: ["hod", "library", "proctor", "payment", "finance", "coe"], optional_hostel: true, documents: ["passport_photo", "final_sem_marksheet", "application"] },
  { code: "transcript", name: "Transcript", group: "certificates", fee: 2000, stages: ["coe"], documents: ["passport_photo", "marksheets_all"] },
  { code: "bonafide", name: "Bonafide Certificate", group: "certificates", fee: 0, stages: ["coe"], documents: ["passport_photo", "fee_receipt"] },
  { code: "provisional_degree", name: "Provisional Degree", group: "certificates", fee: 300, stages: ["coe"], documents: ["passport_photo", "final_sem_marksheet"] },
  { code: "diploma_certificate", name: "Diploma Certificate", group: "certificates", fee: 0, stages: ["coe"], documents: ["passport_photo", "final_sem_marksheet"] },
  { code: "medium_certificate", name: "Medium Certificate", group: "certificates", fee: 0, stages: ["coe"], documents: ["passport_photo", "final_sem_marksheet"] },
  { code: "marksheet_correction", name: "Marksheet Correction", group: "corrections", fee: 0, fee_per_semester: 300, stages: ["coe"], documents: ["passport_photo", "highschool_marksheet", "intermediate_marksheet", "marksheet_to_correct"] },
  { code: "degree_correction", name: "Degree Name Correction", group: "corrections", fee: 0, stages: ["coe"], documents: ["passport_photo", "degree_copy", "highschool_marksheet", "intermediate_marksheet"] },
  { code: "duplicate_marksheet", name: "Duplicate Marksheet", group: "corrections", fee: 1000, stages: ["coe"], documents: ["passport_photo", "application"] },
  { code: "duplicate_degree", name: "Duplicate Degree", group: "corrections", fee: 1200, stages: ["coe"], documents: ["passport_photo", "fir_copy", "affidavit", "application"] },
];

export function serviceByCode(code: string) {
  return SERVICES.find((s) => s.code === code);
}

export function serviceFee(service: Service, semesters = 1) {
  if (service.fee_per_semester) return service.fee_per_semester * Math.max(1, semesters);
  return service.fee;
}

export function resolveStages(service: Service, hostel_resident?: boolean): Stage[] {
  if (!service.optional_hostel || !hostel_resident) return [...service.stages];
  const stages = [...service.stages];
  const i = stages.indexOf("coe");
  stages.splice(i < 0 ? stages.length : i, 0, "hostel");
  return stages;
}

export const DENIAL_REASONS: Record<Stage, string[]> = {
  hod: [
    "Student records incomplete in department",
    "Pending internal marks not submitted",
    "Course completion not verified by department",
    "Mismatch in enrollment details",
  ],
  library: ["Library books not returned", "Outstanding library fine pending", "Library no-dues form not submitted"],
  proctor: ["Disciplinary case pending", "Hostel no-dues not cleared", "Identity card not surrendered"],
  payment: ["Online payment failed or reversed", "Payment reference could not be verified"],
  finance: ["Tuition fee balance pending", "Examination fee not paid", "Service fee not paid"],
  hostel: ["Hostel room not vacated", "Hostel dues pending", "Hostel property damage charges pending"],
  coe: [
    "Examination records incomplete",
    "Grade sheet discrepancy — visit COE office",
    "Result withheld pending re-evaluation",
    "Submitted documents unclear or incomplete",
  ],
};

// ---------------------------------------------------------------------------
// Request shape returned by the API (snake_case, matches the backend's
// serializer — see kmclu-backend/src/modules/requests/requests.mapper.ts)
// ---------------------------------------------------------------------------

export type HistoryEntry = {
  stage: Stage;
  action: "approved" | "denied";
  reason?: string;
  actor_name?: string;
  created_at: string;
};

export type AttachedDocument = {
  id?: string; // present on staff/admin views only
  doc_type: DocType;
  name: string;
  size?: number;
  url?: string; // staff/admin only — GET this (with credentials) to view the file
};

export type DegreeRequest = {
  id: string;
  tracking_code: string;
  service_code: ServiceCode;
  service_name: string;
  fee: number;
  semesters?: number | null;
  hostel_resident?: boolean;
  documents: AttachedDocument[];
  stages: Stage[];
  enrollment_no: string;
  roll_no: string;
  /** Only returned to staff; the public track view never includes date of birth. */
  dob: string;
  full_name: string;
  course_code: string;
  course_name: string;
  department: DepartmentCode;
  email?: string;
  phone?: string;
  status: Status;
  current_stage: Stage | "done";
  denied_stage?: Stage | null;
  denial_reason?: string | null;
  download_url?: string | null;
  certificate_name?: string | null;
  created_at: string;
  updated_at: string;
  history: HistoryEntry[];
  certificate_serial?: string | null;
  payments?: { order_id: string; receipt_no: string | null; amount: number; paid_at: string | null }[];
};

// A small event bus so components can react to changes made elsewhere in
// the tree without prop-drilling — same trick the old localStorage version
// used (`window.dispatchEvent(new Event("kmclu:changed"))`), just now fired
// after a network call resolves instead of after a localStorage write.
function notifyChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("kmclu:changed"));
}

export { ApiError };

// ---------------------------------------------------------------------------
// Student-facing: submit + track
// ---------------------------------------------------------------------------

export type NewDocument = { doc_type: DocType; file: File };

export async function createRequest(
  input: {
    service_code: string;
    enrollment_no: string;
    roll_no: string;
    dob: string;
    full_name: string;
    course_code: string;
    email?: string;
    phone?: string;
    hostel_resident?: boolean;
    semesters?: number;
  },
  documents: NewDocument[],
  opts: RequestOpts = {},
): Promise<{ ok: true; request: { id: string; tracking_code: string } } | { ok: false; error: string }> {
  const form = new FormData();
  form.set("service_code", input.service_code);
  form.set("course_code", input.course_code);
  form.set("enrollment_no", input.enrollment_no);
  form.set("roll_no", input.roll_no);
  form.set("dob", input.dob);
  form.set("full_name", input.full_name);
  if (input.email) form.set("email", input.email);
  if (input.phone) form.set("phone", input.phone);
  if (input.hostel_resident) form.set("hostel_resident", "true");
  if (input.semesters) form.set("semesters", String(input.semesters));
  const docTypes: string[] = [];
  for (const d of documents) {
    form.append("documents", d.file, d.file.name);
    docTypes.push(d.doc_type);
  }
  form.set("doc_types", JSON.stringify(docTypes));
  try {
    const request = await apiUpload<{ id: string; tracking_code: string }>("POST", "/requests", form, opts);
    notifyChanged();
    return { ok: true, request };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not submit your request." };
  }
}

export async function listByCredentials(enrollment_no: string, roll_no: string, dob: string): Promise<DegreeRequest[]> {
  if (!enrollment_no || !roll_no || !dob) return [];
  try {
    return await apiGet<DegreeRequest[]>("/requests/track", { enrollment_no, roll_no, dob });
  } catch {
    return [];
  }
}

/** Lookup by enrollment + roll number + DOB. Needs CAPTCHA headers; returns the server's error message. */
export async function lookupByCredentials(
  enrollment_no: string,
  roll_no: string,
  dob: string,
  opts: RequestOpts,
): Promise<{ ok: true; data: DegreeRequest[] } | { ok: false; error: string }> {
  try {
    return { ok: true, data: await apiGet<DegreeRequest[]>("/requests/track", { enrollment_no, roll_no, dob }, opts) };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not look up your requests." };
  }
}

export async function findByTrackingCode(tracking_code: string): Promise<DegreeRequest | null> {
  try {
    const results = await apiGet<DegreeRequest[]>("/requests/track", { tracking_code });
    return results[0] ?? null;
  } catch {
    return null;
  }
}

export async function findPendingForService(
  enrollment_no: string,
  roll_no: string,
  dob: string,
  service_code: ServiceCode,
): Promise<DegreeRequest | undefined> {
  const found = await listByCredentials(enrollment_no, roll_no, dob);
  return found.find((r) => r.service_code === service_code && r.status === "pending");
}

// Student-side payment step. Replace PAYMENT_GATEWAY_URL with the real
// gateway checkout URL once the merchant account is live.
export const PAYMENT_GATEWAY_URL = "https://example-payment-gateway.test/checkout";

export async function markPaid(id: string, tracking_code: string, reference?: string) {
  try {
    await apiSend("POST", `/requests/${id}/pay`, { tracking_code, reference });
    notifyChanged();
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: err instanceof ApiError ? err.message : "Could not confirm payment." };
  }
}

function resolveCheckoutUrl(checkoutUrl: string): string {
  const base = (import.meta.env.VITE_API_URL as string | undefined) || "/api";
  if (!base.startsWith("http")) return checkoutUrl; // same-origin dev/proxy setup — already a full path
  return new URL(checkoutUrl, base).toString();
}

export async function initiatePayment(
  id: string,
  tracking_code: string,
): Promise<{ ok: true; checkoutUrl: string } | { ok: false; error: string }> {
  try {
    const { checkoutUrl } = await apiSend<{ checkoutUrl: string }>("POST", `/payments/${id}/initiate`, {
      tracking_code,
    });
    return { ok: true, checkoutUrl: resolveCheckoutUrl(checkoutUrl) };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not start payment." };
  }
}

/** Absolute URL for the "download my certificate" link/button. Date of birth is required as a second check. */
export function certificateDownloadUrl(id: string, tracking_code: string, dob: string) {
  const base = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "/api";
  return `${base}/documents/${id}/certificate?tracking_code=${encodeURIComponent(tracking_code)}&dob=${encodeURIComponent(dob)}`;
}

// ---------------------------------------------------------------------------
// Staff: role-scoped queue + approve/deny
// ---------------------------------------------------------------------------

/** Fetches the signed-in staff member's queue. The backend derives the stage/department from the session — no need to pass either. */
export async function getStaffQueue(): Promise<DegreeRequest[]> {
  const { data } = await apiGetPaginated<DegreeRequest>("/staff/queue", { pageSize: 100 });
  return data;
}

export async function actOn(
  id: string,
  action: "approve" | "deny",
  reason?: string,
  certificate?: File,
  certValues?: Record<string, string | undefined>,
) {
  try {
    if (certificate) {
      const form = new FormData();
      form.set("action", action);
      if (reason) form.set("reason", reason);
      form.set("certificate", certificate, certificate.name);
      await apiUpload("POST", `/staff/requests/${id}/action`, form);
    } else {
      await apiSend("POST", `/staff/requests/${id}/action`, {
        action,
        reason,
        ...(certValues ? { cert_values: certValues } : {}),
      });
    }
    notifyChanged();
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: err instanceof ApiError ? err.message : "Could not process this request." };
  }
}

// ---------------------------------------------------------------------------
// Admin overrides — full control over any request, at any stage.
// ---------------------------------------------------------------------------

export type AdminPatch = Partial<{
  full_name: string;
  enrollment_no: string;
  roll_no: string;
  dob: string;
  email: string | null;
  phone: string | null;
  fee: number;
  status: Status;
  current_stage: Stage | "done";
  denied_stage: Stage | null;
  denial_reason: string | null;
}>;

export async function listAll(params?: { q?: string; status?: Status | "all" }): Promise<DegreeRequest[]> {
  const { data } = await apiGetPaginated<DegreeRequest>("/admin/requests", {
    pageSize: 100,
    q: params?.q,
    status: params?.status && params.status !== "all" ? params.status : undefined,
  });
  return data;
}

export async function adminUpdateRequest(id: string, patch: AdminPatch) {
  try {
    await apiSend("PATCH", `/admin/requests/${id}`, patch);
    notifyChanged();
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: err instanceof ApiError ? err.message : "Could not update this request." };
  }
}

export async function adminUploadCertificate(id: string, file: File) {
  try {
    const form = new FormData();
    form.set("certificate", file, file.name);
    await apiUpload("PATCH", `/admin/requests/${id}/certificate`, form);
    notifyChanged();
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: err instanceof ApiError ? err.message : "Could not upload the document." };
  }
}

export async function adminSetStage(id: string, stage: Stage | "done") {
  try {
    await apiSend("POST", `/admin/requests/${id}/stage`, { stage });
    notifyChanged();
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: err instanceof ApiError ? err.message : "Could not move this request." };
  }
}

export async function deleteRequest(id: string) {
  try {
    await apiSend("DELETE", `/admin/requests/${id}`);
    notifyChanged();
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: err instanceof ApiError ? err.message : "Could not delete this request." };
  }
}

export type Stats = {
  total: number;
  pending: number;
  approved: number;
  denied: number;
  fees: number;
  by_stage: Record<Stage, number>;
};

export async function stats(): Promise<Stats> {
  return apiGet<Stats>("/admin/stats");
}

// ---------------------------------------------------------------------------
// Admin: student roster import — validates enrollment/roll/DOB on new
// requests against a real roster instead of trusting the form.
// ---------------------------------------------------------------------------

export type RosterImportResult = {
  imported: number;
  updated: number;
  newCourses: number;
  totalRows: number;
  rowErrors: { row: number; reason: string }[];
};

export async function importRoster(
  file: File,
  batchLabel?: string,
): Promise<{ ok: true; result: RosterImportResult } | { ok: false; error: string }> {
  try {
    const form = new FormData();
    form.set("file", file, file.name);
    if (batchLabel) form.set("batch_label", batchLabel);
    const result = await apiUpload<RosterImportResult>("POST", "/admin/students/import", form);
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not import this file." };
  }
}

export type UnmappedCourse = {
  code: string;
  name: string;
  departmentCode: string | null;
};

export async function listUnmappedCourses(): Promise<UnmappedCourse[]> {
  try {
    return await apiGet<UnmappedCourse[]>("/admin/students/unmapped-courses");
  } catch {
    return [];
  }
}

export async function setCourseDepartment(
  courseCode: string,
  departmentCode: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await apiSend("PATCH", `/admin/students/courses/${encodeURIComponent(courseCode)}/department`, {
      department_code: departmentCode,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not update this course." };
  }
}


export type AuditAction =
  | "login_success"
  | "login_failed"
  | "logout"
  | "token_refresh"
  | "password_changed"
  | "user_created"
  | "user_updated"
  | "user_deleted"
  | "request_created"
  | "request_action"
  | "request_admin_update"
  | "request_admin_stage_override"
  | "request_deleted"
  | "document_uploaded"
  | "document_downloaded"
  | "certificate_uploaded"
  | "certificate_downloaded"
  | "payment_order_created"
  | "payment_webhook_received"
  | "payment_verified"
  | "payment_failed";

export type AuditLogEntry = {
  id: string;
  action: AuditAction;
  actorId: string | null;
  actorEmail: string | null;
  entity: string | null;
  entityId: string | null;
  ip: string | null;
  userAgent: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
};
export async function listAuditLogs(params: {
  page?: number;
  pageSize?: number;
  action?: string;
  q?: string;
  from?: string;
  to?: string;
}) {
  return apiGetPaginated<AuditLogEntry>("/admin/audit-logs", {
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 25,
    action: params.action || undefined,
    q: params.q || undefined,
    from: params.from || undefined,
    to: params.to || undefined,
  });
}

export function auditLogsCsvUrl(params: { action?: string; q?: string; from?: string; to?: string }) {
  const base = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "/api";
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
  return `${base}/admin/audit-logs/export${qs ? `?${qs}` : ""}`;
}