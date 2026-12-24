import path from "node:path";
import crypto from "node:crypto";
import type { Request as ExpressRequest } from "express";
import { Prisma, type Stage, type RequestStatus, type DegreeRequest } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env, publicPortalUrl } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { generateTrackingCode } from "../../utils/tokens";
import { nextSequence } from "../../lib/sequence";
import { sha256File } from "../../middleware/upload";
import { audit, auditTx } from "../audit/audit.service";
import { findMatchingStudent } from "../students/students.service";
import {
  DENIAL_REASONS,
  STAGES,
  serviceByCode,
  serviceFee,
  resolveStages,
  type StageCode,
} from "../catalog/catalog.data";

type UploadedDoc = {
  docType: string;
  originalName: string;
  storedPath: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
};

export async function createRequest(
  req: ExpressRequest,
  input: {
    service_code: string;
    course_code: string;
    enrollment_no: string;
    roll_no: string;
    dob: string;
    full_name: string;
    email?: string;
    phone?: string;
    hostel_resident?: boolean;
    semesters?: number;
  },
  documents: UploadedDoc[],
) {
  const service = serviceByCode(input.service_code);
  if (!service) throw ApiError.badRequest("Invalid service selection.");

  // The roster is the source of truth now — verify the student is real and
  // eligible *before* trusting anything else they typed (name, course).
  const student = await findMatchingStudent(input.enrollment_no, input.roll_no, input.dob);
  if (!student) {
    throw ApiError.badRequest(
      "We couldn't find a matching student record. Please check your enrollment number, roll number and date of birth, or contact the registrar.",
    );
  }
  if (student.status === "inactive" || student.status === "ineligible") {
    throw ApiError.forbidden("This enrollment is not currently eligible to submit requests. Contact the registrar.");
  }

  // Course comes from the DB now (populated by roster import), not the
  // static catalog — the static list only ever had 9 hand-written entries
  // and can't represent the ~54 real programmes in the roster. Trust the
  // student record's course over whatever the client's dropdown sent.
  const courseCode = student.courseCode ?? input.course_code;
  const course = await prisma.course.findUnique({ where: { code: courseCode } });
  if (!course) throw ApiError.badRequest("Invalid course selection.");

  const stages = resolveStages(service, input.hostel_resident) as Stage[];

  // A course imported from the roster with no department mapped yet can't
  // be routed to an HOD queue — better to block up front with a clear
  // message than to create a request that silently sits unroutable forever.
  if (stages.includes("hod" as Stage) && !course.departmentCode) {
    throw ApiError.badRequest(
      "This course isn't fully set up yet (no department assigned). Please contact the admin office.",
    );
  }

  const providedTypes = new Set(documents.map((d) => d.docType));
  const missing = service.documents.filter((d) => !providedTypes.has(d));
  if (missing.length > 0) {
    throw ApiError.badRequest("Please attach all required documents.", { missing });
  }

  // One pending request per (student, service) at a time.
  const existing = await prisma.degreeRequest.findFirst({
    where: {
      enrollmentNo: { equals: input.enrollment_no.trim(), mode: "insensitive" },
      rollNo: { equals: input.roll_no.trim(), mode: "insensitive" },
      serviceCode: service.code,
      status: "pending",
      deletedAt: null,
    },
  });
  if (existing) {
    throw ApiError.conflict("You already have a pending request for this service.");
  }

  const fee = serviceFee(service, input.semesters ?? 1);
  const trackingCode = await uniqueTrackingCode();

  const created = await prisma.degreeRequest.create({
    data: {
      trackingCode,
      serviceCode: service.code,
      serviceName: service.name,
      fee,
      semesters: service.feePerSemester ? input.semesters ?? 1 : null,
      hostelResident: input.hostel_resident ?? false,
      courseCode: course.code,
      courseName: course.name,
      departmentCode: course.departmentCode ?? "",
      enrollmentNo: input.enrollment_no.trim(),
      rollNo: input.roll_no.trim(),
      dob: new Date(input.dob),
      fullName: student.fullName, // trusted from the roster, not the form
      email: input.email?.trim() || student.email || null,
      phone: input.phone?.trim() || student.phone || null,
      stages,
      status: "pending",
      currentStage: stages[0]!,
      submittedByIp: req.ip,
      documents: {
        create: documents.map((d) => ({
          docType: d.docType,
          originalName: d.originalName,
          storedPath: d.storedPath,
          mimeType: d.mimeType,
          sizeBytes: d.sizeBytes,
          checksum: d.checksum,
        })),
      },
    },
    include: { documents: { select: { id: true, docType: true, originalName: true, sizeBytes: true } } },
  });

  await audit(req, "request_created", { entity: "DegreeRequest", entityId: created.id });
  return created;
}

async function uniqueTrackingCode(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const code = generateTrackingCode();
    const exists = await prisma.degreeRequest.findUnique({ where: { trackingCode: code } });
    if (!exists) return code;
  }
  throw ApiError.internal("Could not generate a unique tracking code, please retry.");
}

function nextStage(stages: Stage[], stage: Stage): Stage {
  const i = stages.indexOf(stage);
  return (stages[i + 1] ?? "done") as Stage;
}

export async function findByTrackingOrCredentials(input: {
  tracking_code?: string;
  enrollment_no?: string;
  roll_no?: string;
  dob?: string;
}) {
  const include = {
    documents: true,
    approvals: { orderBy: { createdAt: "asc" as const } },
    paymentOrders: { where: { status: "paid" as const }, select: { id: true, receiptNo: true, amount: true, paidAt: true } },
  };
  if (input.tracking_code) {
    const r = await prisma.degreeRequest.findFirst({
      where: { trackingCode: input.tracking_code.trim().toUpperCase(), deletedAt: null },
      include,
    });
    return r ? [r] : [];
  }
  return prisma.degreeRequest.findMany({
    where: {
      enrollmentNo: { equals: input.enrollment_no!.trim(), mode: "insensitive" },
      rollNo: { equals: input.roll_no!.trim(), mode: "insensitive" },
      dob: new Date(input.dob!),
      deletedAt: null,
    },
    include,
    orderBy: { createdAt: "desc" },
  });
}

/** Staff/admin view. Soft-deleted requests are hidden unless includeDeleted (admin audit view). */
export async function findById(id: string, opts: { includeDeleted?: boolean } = {}) {
  const r = await prisma.degreeRequest.findUnique({
    where: { id },
    include: { documents: true, approvals: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true } } } } },
  });
  if (!r || (r.deletedAt && !opts.includeDeleted)) throw ApiError.notFound("Request not found");
  return r;
}

/**
 * Least privilege for uploaded documents: admin always; HOD only for their
 * department; every other role only for requests whose route includes that
 * role AND has reached (or passed) that role's stage.
 */
export function canViewRequestDocuments(user: { role: string; department: string | null }, r: Pick<DegreeRequest, "stages" | "currentStage" | "departmentCode">) {
  if (user.role === "admin") return true;
  if (user.role === "hod") return user.department === r.departmentCode && r.stages.includes("hod" as Stage);
  const own = r.stages.indexOf(user.role as Stage);
  if (own === -1) return false;
  const current = r.currentStage === "done" ? r.stages.length : r.stages.indexOf(r.currentStage);
  return own <= current;
}

/** Queue for a generic stage (library/proctor/finance/hostel/coe). */
export function listByStage(stage: Stage, page: number, pageSize: number) {
  return paginatedList({ status: "pending", currentStage: stage }, page, pageSize);
}

/** HOD queue is scoped to their own department. */
export function listForHod(departmentCode: string, page: number, pageSize: number) {
  return paginatedList({ status: "pending", currentStage: "hod", departmentCode }, page, pageSize);
}

async function paginatedList(whereIn: Prisma.DegreeRequestWhereInput, page: number, pageSize: number) {
  const where: Prisma.DegreeRequestWhereInput = { ...whereIn, deletedAt: null };
  const [items, total] = await Promise.all([
    prisma.degreeRequest.findMany({
      where,
      orderBy: { createdAt: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { documents: { select: { id: true, docType: true, originalName: true } } },
    }),
    prisma.degreeRequest.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

export async function listAll(
  filters: { status?: RequestStatus; q?: string },
  page: number,
  pageSize: number,
) {
  const where: Prisma.DegreeRequestWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.q
      ? {
          OR: [
            { fullName: { contains: filters.q, mode: "insensitive" } },
            { enrollmentNo: { contains: filters.q, mode: "insensitive" } },
            { rollNo: { contains: filters.q, mode: "insensitive" } },
            { trackingCode: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  return paginatedList(where, page, pageSize);
}

export async function actOn(
  req: ExpressRequest,
  id: string,
  stage: StageCode,
  action: "approve" | "deny",
  reason: string | undefined,
  certificate?: { name: string; storedPath: string },
) {
  const updated = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const existing = await tx.degreeRequest.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound("Request not found");
    if (existing.status !== "pending") throw ApiError.conflict("This request has already been resolved.");
    if (existing.currentStage !== stage) throw ApiError.forbidden("This request is not at your stage.");

    if (action === "deny") {
      if (!reason || !DENIAL_REASONS[stage].includes(reason)) {
        throw ApiError.badRequest("Please pick a valid denial reason.");
      }
      const row = await tx.degreeRequest.update({
        where: { id },
        data: { status: "denied", deniedStage: stage, denialReason: reason },
      });
      await tx.requestApproval.create({
        data: {
          requestId: id,
          stage,
          action: "denied",
          reason,
          actorId: req.user!.sub,
          actorName: req.user!.email,
          actorIp: req.ip,
        },
      });
      return row;
    }

    if (stage === "coe" && !certificate) {
      throw ApiError.badRequest("Please upload the certificate/document before approving.");
    }

    const next = nextStage(existing.stages, stage as Stage);
    const data: Prisma.DegreeRequestUpdateInput = { currentStage: next };
    if (next === "done") {
      data.status = "approved";
      data.downloadUrl = `/api/documents/${existing.id}/certificate`;
      if (certificate) {
        data.certificateName = certificate.name;
        data.certificateFilePath = certificate.storedPath;
        data.certificateChecksum = sha256File(path.join(path.resolve(env.CERTIFICATE_DIR), certificate.storedPath));
      }
      if (!existing.certificateSerial) Object.assign(data, await newCertificateSerial(tx, existing.serviceCode));
      data.certificateIssuedAt = new Date();
    }

    const row = await tx.degreeRequest.update({ where: { id }, data });
    await tx.requestApproval.create({
      data: {
        requestId: id,
        stage,
        action: "approved",
        actorId: req.user!.sub,
        actorName: req.user!.email,
        actorIp: req.ip,
      },
    });
    return row;
  });

  await audit(req, "request_action", { entity: "DegreeRequest", entityId: id, meta: { stage, action, certificateSerial: updated.certificateSerial ?? null } });
  return updated;
}

// ---------------------------------------------------------------------------
// Certificate serial numbers + public verification
// ---------------------------------------------------------------------------

const VERIFY_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function randomVerifyCode(len = 12) {
  const bytes = crypto.randomBytes(len);
  return Array.from(bytes, (b) => VERIFY_ALPHABET[b % VERIFY_ALPHABET.length]).join("");
}

/** KMCLU/TRANSFER-CERTIFICATE/2026/000042 — from a database sequence, never typed by staff. */
async function newCertificateSerial(tx: Prisma.TransactionClient, serviceCode: string) {
  const year = new Date(Date.now() + 330 * 60_000).getUTCFullYear();
  const n = await nextSequence(`cert:${serviceCode}:${year}`, tx);
  const code = serviceCode.toUpperCase().replace(/[^A-Z0-9]+/g, "-");
  return { certificateSerial: `KMCLU/${code}/${year}/${String(n).padStart(6, "0")}`, certificateVerifyCode: randomVerifyCode() };
}

export function verifyUrl(code: string) {
  return `${publicPortalUrl}/verify/${code}`;
}

/**
 * COE calls this before generating the certificate PDF so the serial and the
 * QR verification link can be printed on it. Idempotent: returns the same
 * serial on every call for the same request.
 */
export async function issueCertificateSerial(req: ExpressRequest, id: string) {
  const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const r = await tx.degreeRequest.findUnique({ where: { id } });
    if (!r || r.deletedAt) throw ApiError.notFound("Request not found");
    if (r.status !== "pending" || r.currentStage !== "coe") throw ApiError.conflict("A serial can only be issued at the COE stage.");
    if (r.certificateSerial && r.certificateVerifyCode) return { serial: r.certificateSerial, code: r.certificateVerifyCode, created: false };
    const fresh = await newCertificateSerial(tx, r.serviceCode);
    await tx.degreeRequest.update({ where: { id }, data: fresh });
    await auditTx(tx, req, "certificate_serial_issued", { entity: "DegreeRequest", entityId: id, meta: { serial: fresh.certificateSerial } });
    return { serial: fresh.certificateSerial, code: fresh.certificateVerifyCode, created: true };
  });
  return { serial: result.serial, verify_url: verifyUrl(result.code) };
}

/** Public: confirms a certificate is genuine. Shows only what is printed on the certificate itself. */
export async function verifyCertificate(req: ExpressRequest, code: string) {
  const r = await prisma.degreeRequest.findUnique({ where: { certificateVerifyCode: code.trim().toUpperCase() } });
  const valid = !!r && r.status === "approved" && !r.deletedAt;
  await audit(req, "certificate_verified", { entity: "DegreeRequest", entityId: r?.id, meta: { code: code.slice(0, 20), valid } });
  if (!valid || !r) return { valid: false as const };
  return {
    valid: true as const,
    serial: r.certificateSerial,
    document: r.serviceName,
    full_name: r.fullName,
    enrollment_no: r.enrollmentNo,
    course: r.courseName,
    issued_on: r.certificateIssuedAt?.toISOString().slice(0, 10) ?? null,
    fingerprint: r.certificateChecksum ? r.certificateChecksum.slice(0, 16).toUpperCase() : null,
  };
}

/**
 * Moves a request past the payment stage inside the caller's transaction
 * (payments.service settleOrder). Returns false — instead of throwing — when
 * the request can no longer take the payment (already paid, denied, deleted),
 * so the money is recorded and flagged for refund rather than lost.
 */
export async function markPaidTx(tx: Prisma.TransactionClient, req: ExpressRequest, id: string, receiptNo: string): Promise<boolean> {
  const existing = await tx.degreeRequest.findUnique({ where: { id } });
  if (!existing || existing.deletedAt || existing.status !== "pending" || existing.currentStage !== "payment") return false;

  const next = nextStage(existing.stages, "payment");
  const moved = await tx.degreeRequest.updateMany({
    where: { id, status: "pending", currentStage: "payment" },
    data: { currentStage: next },
  });
  if (moved.count !== 1) return false;
  await tx.requestApproval.create({
    data: { requestId: id, stage: "payment", action: "approved", reason: `Payment received, receipt ${receiptNo}`, actorIp: req.ip },
  });
  return true;
}

// ---------------------------------------------------------------------------
// Admin overrides — guarded so they cannot skip payment or rewrite a paid fee
// ---------------------------------------------------------------------------

function snapshot(r: DegreeRequest) {
  return {
    status: r.status,
    currentStage: r.currentStage,
    deniedStage: r.deniedStage,
    denialReason: r.denialReason,
    fee: r.fee,
    fullName: r.fullName,
    enrollmentNo: r.enrollmentNo,
    rollNo: r.rollNo,
    dob: r.dob.toISOString().slice(0, 10),
    email: r.email,
    phone: r.phone,
  };
}

function isPastPayment(stages: Stage[], stage: Stage) {
  if (!stages.includes("payment" as Stage)) return false;
  if (stage === "done") return true;
  return stages.indexOf(stage) > stages.indexOf("payment" as Stage);
}

async function assertPaymentRespected(tx: Prisma.TransactionClient, row: DegreeRequest) {
  if (row.fee <= 0 || row.status === "denied" || !isPastPayment(row.stages, row.currentStage)) return;
  const paid = await tx.paymentOrder.count({ where: { requestId: row.id, status: "paid" } });
  if (paid === 0) {
    throw ApiError.conflict("This request has a fee and no verified payment. It cannot be moved past the payment stage or approved.");
  }
}

export async function adminUpdate(req: ExpressRequest, id: string, patch: Record<string, unknown>) {
  const data: Prisma.DegreeRequestUpdateInput = {};
  const map: Record<string, string> = {
    full_name: "fullName",
    enrollment_no: "enrollmentNo",
    roll_no: "rollNo",
    email: "email",
    phone: "phone",
    fee: "fee",
    status: "status",
    current_stage: "currentStage",
    denied_stage: "deniedStage",
    denial_reason: "denialReason",
  };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (k === "dob") {
      (data as any).dob = new Date(v as string);
      continue;
    }
    const field = map[k];
    if (field) (data as any)[field] = v;
  }

  const updated = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const existing = await tx.degreeRequest.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) throw ApiError.notFound("Request not found");

    if (patch.fee !== undefined && patch.fee !== existing.fee) {
      const paid = await tx.paymentOrder.count({ where: { requestId: id, status: "paid" } });
      if (paid > 0) throw ApiError.conflict("The fee cannot be changed after it has been paid.");
    }
    const before = snapshot(existing);

    let row = await tx.degreeRequest.update({ where: { id }, data });

    if (row.status === "approved") {
      row = await tx.degreeRequest.update({
        where: { id },
        data: { currentStage: "done", deniedStage: null, denialReason: null, downloadUrl: row.downloadUrl ?? `/api/documents/${id}/certificate` },
      });
    } else if (row.status === "pending") {
      row = await tx.degreeRequest.update({
        where: { id },
        data: {
          deniedStage: null,
          denialReason: null,
          currentStage: row.currentStage === "done" ? (row.stages[row.stages.length - 1] as Stage) : row.currentStage,
        },
      });
    } else if (row.status === "denied" && !row.deniedStage) {
      row = await tx.degreeRequest.update({
        where: { id },
        data: { deniedStage: row.currentStage === "done" ? (row.stages[row.stages.length - 1] as Stage) : row.currentStage },
      });
    }
    await assertPaymentRespected(tx, row);
    await auditTx(tx, req, "request_admin_update", {
      entity: "DegreeRequest",
      entityId: id,
      meta: { before, after: snapshot(row), requested: patch } as Prisma.InputJsonValue,
    });
    return row;
  });
  return updated;
}

export async function adminAttachCertificate(
  req: ExpressRequest,
  id: string,
  certificate: { name: string; storedPath: string },
) {
  const existing = await prisma.degreeRequest.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound("Request not found");
  const updated = await prisma.degreeRequest.update({
    where: { id },
    data: {
      certificateName: certificate.name,
      certificateFilePath: certificate.storedPath,
      downloadUrl: existing.downloadUrl ?? `/api/documents/${id}/certificate`,
    },
  });
  await audit(req, "certificate_uploaded", { entity: "DegreeRequest", entityId: id });
  return updated;
}

export async function adminSetStage(req: ExpressRequest, id: string, stage: Stage) {
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const existing = await tx.degreeRequest.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) throw ApiError.notFound("Request not found");
    const row = await tx.degreeRequest.update({
      where: { id },
      data: {
        currentStage: stage,
        status: stage === "done" ? "approved" : "pending",
        deniedStage: null,
        denialReason: null,
        ...(stage === "done" && !existing.downloadUrl ? { downloadUrl: `/api/documents/${id}/certificate` } : {}),
      },
    });
    await assertPaymentRespected(tx, row);
    await auditTx(tx, req, "request_admin_stage_override", {
      entity: "DegreeRequest",
      entityId: id,
      meta: { before: snapshot(existing), after: snapshot(row) } as Prisma.InputJsonValue,
    });
    return row;
  });
}

/**
 * Soft delete. Nothing is physically removed: approvals, documents and the
 * audit trail stay as evidence. Paid requests cannot be deleted at all.
 */
export async function deleteRequest(req: ExpressRequest, id: string, reason?: string) {
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const existing = await tx.degreeRequest.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) throw ApiError.notFound("Request not found");
    const paid = await tx.paymentOrder.count({ where: { requestId: id, status: "paid" } });
    if (paid > 0) throw ApiError.conflict("A request with a verified payment cannot be deleted. Deny it instead and refund if required.");
    await tx.degreeRequest.update({
      where: { id },
      data: { deletedAt: new Date(), deletedById: req.user!.sub, deleteReason: reason?.slice(0, 300) ?? null },
    });
    await auditTx(tx, req, "request_soft_deleted", { entity: "DegreeRequest", entityId: id, meta: { reason: reason ?? null, before: snapshot(existing) } });
  });
}

export async function stats() {
  const live = { deletedAt: null };
  const [total, pending, approved, denied, feeAgg, byStageRaw] = await Promise.all([
    prisma.degreeRequest.count({ where: live }),
    prisma.degreeRequest.count({ where: { ...live, status: "pending" } }),
    prisma.degreeRequest.count({ where: { ...live, status: "approved" } }),
    prisma.degreeRequest.count({ where: { ...live, status: "denied" } }),
    // Revenue = money actually received (verified gateway payments), not the
    // sum of fees on every request (which counted unpaid and denied ones).
    prisma.paymentOrder.aggregate({ where: { status: "paid", requestId: { not: null } }, _sum: { amount: true } }),
    prisma.degreeRequest.groupBy({
      by: ["currentStage"],
      where: { ...live, status: "pending" },
      _count: { _all: true },
    }),
  ]);
  const byStage = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<StageCode, number>;
  for (const row of byStageRaw) {
    if (row.currentStage !== "done") byStage[row.currentStage as StageCode] = row._count._all;
  }
  return { total, pending, approved, denied, fees: feeAgg._sum.amount ?? 0, by_stage: byStage };
}