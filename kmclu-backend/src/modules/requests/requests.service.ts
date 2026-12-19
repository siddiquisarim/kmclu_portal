import type { Request as ExpressRequest } from "express";
import { Prisma, type Stage, type RequestStatus } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { ApiError } from "../../utils/apiError";
import { generateTrackingCode } from "../../utils/tokens";
import { audit } from "../audit/audit.service";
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
  if (input.tracking_code) {
    const r = await prisma.degreeRequest.findUnique({
      where: { trackingCode: input.tracking_code.trim().toUpperCase() },
      include: { documents: true, approvals: { orderBy: { createdAt: "asc" } } },
    });
    return r ? [r] : [];
  }
  return prisma.degreeRequest.findMany({
    where: {
      enrollmentNo: { equals: input.enrollment_no!.trim(), mode: "insensitive" },
      rollNo: { equals: input.roll_no!.trim(), mode: "insensitive" },
      dob: new Date(input.dob!),
    },
    include: { documents: true, approvals: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function findById(id: string) {
  const r = await prisma.degreeRequest.findUnique({
    where: { id },
    include: { documents: true, approvals: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true } } } } },
  });
  if (!r) throw ApiError.notFound("Request not found");
  return r;
}

/** Queue for a generic stage (library/proctor/finance/hostel/coe). */
export function listByStage(stage: Stage, page: number, pageSize: number) {
  return paginatedList({ status: "pending", currentStage: stage }, page, pageSize);
}

/** HOD queue is scoped to their own department. */
export function listForHod(departmentCode: string, page: number, pageSize: number) {
  return paginatedList({ status: "pending", currentStage: "hod", departmentCode }, page, pageSize);
}

async function paginatedList(where: Prisma.DegreeRequestWhereInput, page: number, pageSize: number) {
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
      }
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

  await audit(req, "request_action", { entity: "DegreeRequest", entityId: id, meta: { stage, action } });
  return updated;
}

export async function markPaid(req: ExpressRequest, id: string, reference?: string) {
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const existing = await tx.degreeRequest.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound("Request not found");
    if (existing.currentStage !== "payment") throw ApiError.conflict("Payment is not due for this request.");

    const next = nextStage(existing.stages, "payment");
    const updated = await tx.degreeRequest.update({ where: { id }, data: { currentStage: next } });
    await tx.requestApproval.create({
      data: {
        requestId: id,
        stage: "payment",
        action: "approved",
        reason: reference ? `Payment reference ${reference}` : undefined,
        actorIp: req.ip,
      },
    });
    return updated;
  });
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
    if (!existing) throw ApiError.notFound("Request not found");

    const before = {
  status: existing.status,
  currentStage: existing.currentStage,
  deniedStage: existing.deniedStage,
  denialReason: existing.denialReason,
  fee: existing.fee,
};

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
    return {row,before};
  });
await audit(req, "request_admin_update", {
    entity: "DegreeRequest",
    entityId: id,
    meta: { before: updated.before, after: patch } as Prisma.InputJsonValue,
  });
  return updated.row;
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
  const updated = await prisma.degreeRequest.update({
    where: { id },
    data: {
      currentStage: stage,
      status: stage === "done" ? "approved" : "pending",
      deniedStage: null,
      denialReason: null,
    },
  });
  if (stage === "done" && !updated.downloadUrl) {
    await prisma.degreeRequest.update({ where: { id }, data: { downloadUrl: `/api/documents/${id}/certificate` } });
  }
  await audit(req, "request_admin_stage_override", { entity: "DegreeRequest", entityId: id, meta: { stage } });
  return prisma.degreeRequest.findUniqueOrThrow({ where: { id } });
}

export async function deleteRequest(req: ExpressRequest, id: string) {
  const existing = await prisma.degreeRequest.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound("Request not found");
  await prisma.degreeRequest.delete({ where: { id } });
  await audit(req, "request_deleted", { entity: "DegreeRequest", entityId: id });
}

export async function stats() {
  const [total, pending, approved, denied, feeAgg, byStageRaw] = await Promise.all([
    prisma.degreeRequest.count(),
    prisma.degreeRequest.count({ where: { status: "pending" } }),
    prisma.degreeRequest.count({ where: { status: "approved" } }),
    prisma.degreeRequest.count({ where: { status: "denied" } }),
    prisma.degreeRequest.aggregate({ _sum: { fee: true } }),
    prisma.degreeRequest.groupBy({
      by: ["currentStage"],
      where: { status: "pending" },
      _count: { _all: true },
    }),
  ]);
  const byStage = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<StageCode, number>;
  for (const row of byStageRaw) {
    if (row.currentStage !== "done") byStage[row.currentStage as StageCode] = row._count._all;
  }
  return { total, pending, approved, denied, fees: feeAgg._sum.fee ?? 0, by_stage: byStage };
}