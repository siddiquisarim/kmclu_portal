// The frontend (kmclu-degree-pass) was originally built against a
// localStorage-only store using snake_case field names. To avoid rewriting
// every component's field access, all request-shaped API responses are
// serialized to match that shape exactly.

function dobToString(dob: unknown): string {
  return dob instanceof Date ? dob.toISOString().slice(0, 10) : String(dob);
}

function maskPhone(p: string | null | undefined) {
  if (!p) return null;
  const d = p.replace(/\D/g, "");
  return d.length >= 4 ? `******${d.slice(-4)}` : "****";
}

function maskEmail(e: string | null | undefined) {
  if (!e) return null;
  const [user, domain] = e.split("@");
  if (!domain) return "***";
  return `${user!.slice(0, 1)}***@${domain}`;
}

/**
 * Public shape — used by /api/requests/track. Anyone holding a tracking code
 * sees this, so personal data is masked and date of birth is never returned.
 */
export function toPublicRequest(r: any) {
  return {
    id: r.id,
    tracking_code: r.trackingCode,
    service_code: r.serviceCode,
    service_name: r.serviceName,
    fee: r.fee,
    semesters: r.semesters,
    hostel_resident: r.hostelResident,
    status: r.status,
    current_stage: r.currentStage,
    denied_stage: r.deniedStage,
    denial_reason: r.denialReason,
    download_url: r.status === "approved" ? r.downloadUrl : null,
    certificate_name: r.status === "approved" ? r.certificateName : null,
    enrollment_no: r.enrollmentNo,
    roll_no: r.rollNo,
    full_name: r.fullName,
    course_code: r.courseCode,
    course_name: r.courseName,
    department: r.departmentCode,
    email: maskEmail(r.email),
    phone: maskPhone(r.phone),
    certificate_serial: r.status === "approved" ? r.certificateSerial ?? null : null,
    payments: (r.paymentOrders ?? []).map((p: any) => ({ order_id: p.id, receipt_no: p.receiptNo, amount: p.amount, paid_at: p.paidAt })),
    created_at: r.createdAt,
    updated_at: r.updatedAt,
    stages: r.stages,
    documents: (r.documents ?? []).map((d: any) => ({ doc_type: d.docType, name: d.originalName })),
    history: (r.approvals ?? []).map((a: any) => ({
      stage: a.stage,
      action: a.action,
      reason: a.reason,
      created_at: a.createdAt,
    })),
  };
}

/** Staff/admin shape — adds document ids (so staff can fetch the actual file) and actor names in history. */
export function toStaffRequest(r: any) {
  return {
    ...toPublicRequest(r),
    // Staff see the unmasked contact details and date of birth.
    dob: dobToString(r.dob),
    email: r.email,
    phone: r.phone,
    certificate_serial: r.certificateSerial ?? null,
    deleted_at: r.deletedAt ?? null,
    // Staff can see denied/pending download info regardless of status filtering the public view applies.
    download_url: r.downloadUrl ?? null,
    certificate_name: r.certificateName ?? null,
    documents: (r.documents ?? []).map((d: any) => ({
      id: d.id,
      doc_type: d.docType,
      name: d.originalName,
      size: d.sizeBytes,
      url: `/api/requests/${r.id}/documents/${d.id}`,
    })),
    history: (r.approvals ?? []).map((a: any) => ({
      stage: a.stage,
      action: a.action,
      reason: a.reason,
      actor_name: a.actorName ?? a.actor?.name,
      created_at: a.createdAt,
    })),
  };
}
