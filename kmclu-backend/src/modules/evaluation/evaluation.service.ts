import fs from "node:fs";
import path from "node:path";
import type { Request } from "express";
import { parse } from "csv-parse/sync";
import { customAlphabet } from "nanoid";
import { Prisma, type EvaluationRequest, type EvaluationStatus, type EvaluationType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { sha256File, verifyMagicBytes } from "../../middleware/upload";
import { audit, auditTx } from "../audit/audit.service";
import { createOrReuseOrder } from "../payments/payments.service";
import { buildReceiptPdf } from "../payments/payments.receipt";
import { studentActor } from "../student-auth/studentAuth.middleware";
import { getEvaluationSettings, windowDeadline } from "./evaluation.settings";
import { watermarkedPdf } from "./evaluation.watermark";

const DAY_MS = 86_400_000;
const nanoidTracking = customAlphabet("23456789ABCDEFGHJKLMNPQRSTUVWXYZ", 8);
const newTrackingCode = () => `EV-${nanoidTracking()}`;

function isUniqueViolation(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

// ---------------------------------------------------------------------------
// Response shapes (snake_case, like the rest of the API)
// ---------------------------------------------------------------------------

type RequestWithChildren = EvaluationRequest & {
  challenges?: EvaluationRequest[];
  paymentOrders?: { id: string; receiptNo: string | null; status: string }[];
};

export function toStudentView(r: RequestWithChildren, challengeDeadline?: Date | null) {
  const activeChallenge = r.challenges?.find((c) => c.status !== "rejected") ?? null;
  return {
    id: r.id,
    tracking_code: r.trackingCode,
    type: r.type,
    status: r.status,
    paper_code: r.paperCode,
    subject_name: r.subjectName,
    session: r.session,
    semester: r.semester,
    fee: r.fee,
    reject_reason: r.status === "rejected" ? r.rejectReason : null,
    created_at: r.createdAt,
    paid_at: r.paidAt,
    copy_shared_at: r.copySharedAt,
    parent_id: r.parentId,
    can_view_copy: r.type === "copy" && r.status === "copy_shared",
    can_challenge:
      r.type === "copy" &&
      r.status === "copy_shared" &&
      !activeChallenge &&
      !!challengeDeadline &&
      challengeDeadline.getTime() >= Date.now(),
    challenge_apply_by: r.type === "copy" && r.status === "copy_shared" ? challengeDeadline ?? null : null,
    receipt_no: r.paymentOrders?.find((p) => p.status === "paid")?.receiptNo ?? null,
  };
}

export function toStaffView(r: EvaluationRequest & { student?: { phone: string | null; email: string | null } | null }) {
  return {
    ...toStudentView(r),
    reject_reason: r.rejectReason,
    enrollment_no: r.enrollmentNo,
    full_name: r.fullName,
    phone: r.student?.phone ?? null,
    email: r.student?.email ?? null,
    confirmed_at: r.confirmedAt,
    confirmed_by: r.confirmedByEmail,
    has_scan: !!r.scanStoredPath,
    scan_name: r.scanOriginalName,
    rejected_at: r.rejectedAt,
    updated_at: r.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// Public config
// ---------------------------------------------------------------------------

export async function getPublicConfig() {
  const s = await getEvaluationSettings();
  return {
    enabled: s.enabled,
    copy_fee: s.copyFee,
    challenge_fee: s.challengeFee,
    copy_window_days: s.copyWindowDays,
    challenge_window_days: s.challengeWindowDays,
    login_mode: env.STUDENT_LOGIN_MODE,
  };
}

// ---------------------------------------------------------------------------
// Student side
// ---------------------------------------------------------------------------

async function loadActiveStudent(studentId: string) {
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student || student.status === "inactive") throw ApiError.forbidden("This enrollment is not active.");
  return student;
}

/** Papers of the student's course whose copy window is open right now. */
export async function listEligiblePapers(studentId: string) {
  const settings = await getEvaluationSettings();
  if (!settings.enabled) return [];
  const student = await loadActiveStudent(studentId);

  const now = new Date();
  const earliestExam = new Date(now.getTime() - (settings.copyWindowDays + 2) * DAY_MS);
  const papers = await prisma.paper.findMany({
    where: {
      active: true,
      examDate: { gte: earliestExam, lte: now },
      OR: [{ courseCode: null }, ...(student.courseCode ? [{ courseCode: student.courseCode }] : [])],
    },
    orderBy: [{ semester: "asc" }, { paperCode: "asc" }],
  });

  const open = papers
    .map((p) => ({ p, deadline: windowDeadline(p.examDate, settings.copyWindowDays) }))
    .filter(({ deadline }) => deadline.getTime() >= now.getTime());

  const applied = await prisma.evaluationRequest.findMany({
    where: { studentId, type: "copy", status: { not: "rejected" }, paperId: { in: open.map(({ p }) => p.id) } },
    select: { paperId: true },
  });
  const appliedIds = new Set(applied.map((a) => a.paperId));

  return open.map(({ p, deadline }) => ({
    id: p.id,
    paper_code: p.paperCode,
    subject_name: p.subjectName,
    session: p.session,
    semester: p.semester,
    exam_date: p.examDate.toISOString().slice(0, 10),
    apply_by: deadline,
    already_applied: appliedIds.has(p.id),
    fee: settings.copyFee,
  }));
}

export async function listMyRequests(studentId: string) {
  const settings = await getEvaluationSettings();
  const rows = await prisma.evaluationRequest.findMany({
    where: { studentId },
    include: { challenges: true, paymentOrders: { where: { status: "paid" }, select: { id: true, receiptNo: true, status: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) =>
    toStudentView(
      r,
      r.type === "copy" && r.copySharedAt && settings.enabled ? windowDeadline(r.copySharedAt, settings.challengeWindowDays) : null,
    ),
  );
}

export async function createCopyRequest(req: Request, studentId: string, paperId: string) {
  const settings = await getEvaluationSettings();
  if (!settings.enabled) throw ApiError.forbidden("Applications for answer-sheet copies are closed.");
  const student = await loadActiveStudent(studentId);

  const paper = await prisma.paper.findUnique({ where: { id: paperId } });
  if (!paper || !paper.active) throw ApiError.notFound("Paper not found.");
  if (paper.courseCode && paper.courseCode !== student.courseCode) {
    throw ApiError.forbidden("This paper is not part of your course.");
  }
  const now = Date.now();
  if (paper.examDate.getTime() > now) throw ApiError.badRequest("Applications open after the exam.");
  if (windowDeadline(paper.examDate, settings.copyWindowDays).getTime() < now) {
    throw ApiError.forbidden("The last date to apply for this paper has passed.");
  }

  let created: EvaluationRequest;
  try {
    created = await prisma.evaluationRequest.create({
      data: {
        trackingCode: newTrackingCode(),
        type: "copy",
        status: "payment_due",
        studentId: student.id,
        enrollmentNo: student.enrollmentNo,
        fullName: student.fullName,
        paperId: paper.id,
        paperCode: paper.paperCode,
        subjectName: paper.subjectName,
        session: paper.session,
        semester: paper.semester,
        fee: settings.copyFee,
        dedupeKey: `copy:${student.id}:${paper.id}`,
        submittedByIp: req.ip,
      },
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw ApiError.conflict("You have already applied for a copy of this paper.");
    throw err;
  }

  await audit(req, "evaluation_copy_requested", {
    entity: "EvaluationRequest",
    entityId: created.id,
    actorEmail: studentActor(student.enrollmentNo),
    meta: { paperCode: paper.paperCode, session: paper.session, semester: paper.semester, fee: created.fee },
  });
  return toStudentView(created);
}

export async function createChallenge(req: Request, studentId: string, copyId: string) {
  const settings = await getEvaluationSettings();
  if (!settings.enabled) throw ApiError.forbidden("Applications for challenge evaluation are closed.");
  const student = await loadActiveStudent(studentId);

  const copy = await prisma.evaluationRequest.findUnique({ where: { id: copyId } });
  if (!copy || copy.studentId !== student.id) throw ApiError.notFound("Application not found.");
  if (copy.type !== "copy") throw ApiError.badRequest("Challenge evaluation can only be applied for from an answer-sheet copy.");
  if (copy.status !== "copy_shared" || !copy.copySharedAt) {
    throw ApiError.conflict("You can apply for challenge evaluation after your answer-sheet copy is shared.");
  }
  if (windowDeadline(copy.copySharedAt, settings.challengeWindowDays).getTime() < Date.now()) {
    throw ApiError.forbidden("The last date to apply for challenge evaluation has passed.");
  }

  let created: EvaluationRequest;
  try {
    created = await prisma.evaluationRequest.create({
      data: {
        trackingCode: newTrackingCode(),
        type: "challenge",
        status: "payment_due",
        studentId: student.id,
        enrollmentNo: student.enrollmentNo,
        fullName: student.fullName,
        paperId: copy.paperId,
        paperCode: copy.paperCode,
        subjectName: copy.subjectName,
        session: copy.session,
        semester: copy.semester,
        fee: settings.challengeFee,
        parentId: copy.id,
        dedupeKey: `challenge:${copy.id}`,
        submittedByIp: req.ip,
      },
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw ApiError.conflict("You have already applied for challenge evaluation of this paper.");
    throw err;
  }

  await audit(req, "evaluation_challenge_requested", {
    entity: "EvaluationRequest",
    entityId: created.id,
    actorEmail: studentActor(student.enrollmentNo),
    meta: { copyRequestId: copy.id, paperCode: copy.paperCode, fee: created.fee },
  });
  return toStudentView(created);
}

export async function initiatePayment(req: Request, studentId: string, id: string) {
  const ev = await prisma.evaluationRequest.findUnique({ where: { id } });
  if (!ev || ev.studentId !== studentId) throw ApiError.notFound("Application not found.");
  if (ev.status !== "payment_due") throw ApiError.conflict("Payment is not due for this application.");

  const { checkoutUrl, orderId, reused } = await createOrReuseOrder(req, { evaluationRequestId: ev.id }, ev.fee, "EvaluationRequest");
  if (!reused) {
    await audit(req, "evaluation_payment_order_created", {
      entity: "EvaluationRequest",
      entityId: ev.id,
      actorEmail: studentActor(ev.enrollmentNo),
      meta: { orderId, amount: ev.fee },
    });
  }
  return { checkoutUrl };
}

/** Student's own e-receipt. */
export async function studentReceipt(req: Request, studentId: string, id: string) {
  const ev = await prisma.evaluationRequest.findUnique({
    where: { id },
    include: { paymentOrders: { where: { status: "paid" }, orderBy: { paidAt: "asc" }, take: 1 } },
  });
  if (!ev || ev.studentId !== studentId || !ev.paymentOrders[0]) throw ApiError.notFound("Receipt not found.");
  const out = await buildReceiptPdf(ev.paymentOrders[0].id);
  await audit(req, "receipt_downloaded", { entity: "PaymentOrder", entityId: ev.paymentOrders[0].id, actorEmail: studentActor(ev.enrollmentNo) });
  return out;
}

/**
 * Called by payments.service when a verified "paid" webhook arrives for an
 * evaluation order. Conditional update = safe against duplicate/concurrent
 * webhooks. A second successful payment for the same application is logged
 * for refund instead of being silently ignored.
 */
export async function markPaidFromWebhookTx(
  tx: Prisma.TransactionClient,
  req: Request,
  evaluationRequestId: string,
  order: { id: string; gatewayOrderId: string; amount: number; receiptNo: string },
): Promise<boolean> {
  const updated = await tx.evaluationRequest.updateMany({
    where: { id: evaluationRequestId, status: "payment_due" },
    data: { status: "paid", paidAt: new Date() },
  });
  const meta = { paymentOrderId: order.id, gatewayOrderId: order.gatewayOrderId, amount: order.amount, receiptNo: order.receiptNo };
  if (updated.count === 1) {
    await auditTx(tx, req, "evaluation_paid", { entity: "EvaluationRequest", entityId: evaluationRequestId, meta });
    return true;
  }
  await auditTx(tx, req, "evaluation_duplicate_payment", { entity: "EvaluationRequest", entityId: evaluationRequestId, meta: { ...meta, needsRefund: true } });
  return false;
}

/** Student download: watermarked PDF of their own shared copy. */
export async function studentDownloadCopy(req: Request, studentId: string, id: string) {
  const ev = await prisma.evaluationRequest.findUnique({ where: { id } });
  if (!ev || ev.studentId !== studentId) throw ApiError.notFound("Application not found.");
  if (ev.type !== "copy" || ev.status !== "copy_shared" || !ev.scanStoredPath || !ev.scanMimeType) {
    throw ApiError.notFound("Your answer-sheet copy is not available yet.");
  }
  const absPath = scanPath(ev.scanStoredPath);

  const stamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: false });
  const text = `KMCLU | ${ev.enrollmentNo} | ${ev.paperCode} | Downloaded ${stamp} IST | For personal reference only`.replace(/[^\x20-\x7E]/g, "");
  const pdf = await watermarkedPdf(absPath, ev.scanMimeType, text);

  await audit(req, "evaluation_copy_downloaded", {
    entity: "EvaluationRequest",
    entityId: ev.id,
    actorEmail: studentActor(ev.enrollmentNo),
  });
  return { pdf, filename: `answer-sheet-${ev.paperCode}-${ev.trackingCode}.pdf` };
}

function scanPath(storedPath: string) {
  const baseDir = path.resolve(env.EVAL_SCAN_DIR);
  const absPath = path.resolve(baseDir, path.basename(storedPath));
  if (!absPath.startsWith(baseDir + path.sep)) throw ApiError.forbidden();
  if (!fs.existsSync(absPath)) throw ApiError.notFound("Scan file missing on server.");
  return absPath;
}

// ---------------------------------------------------------------------------
// Staff side (COE + admin)
// ---------------------------------------------------------------------------

export async function listQueue(filters: { status?: EvaluationStatus; type?: EvaluationType; q?: string }, page: number, pageSize: number) {
  const where: Prisma.EvaluationRequestWhereInput = {
    // Default view = work waiting for staff.
    ...(filters.status ? { status: filters.status } : { status: { in: ["paid", "confirmed"] } }),
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.q
      ? {
          OR: [
            { enrollmentNo: { contains: filters.q, mode: "insensitive" } },
            { fullName: { contains: filters.q, mode: "insensitive" } },
            { paperCode: { contains: filters.q, mode: "insensitive" } },
            { trackingCode: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.evaluationRequest.findMany({
      where,
      orderBy: { paidAt: "asc" }, // oldest paid first
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: { student: { select: { phone: true, email: true } } },
    }),
    prisma.evaluationRequest.count({ where }),
  ]);
  return { items: items.map(toStaffView), total, page, pageSize };
}

/** paid -> confirmed (copy) or paid -> challenge_confirmed (challenge, final). */
export async function confirm(req: Request, id: string) {
  const ev = await prisma.evaluationRequest.findUnique({ where: { id } });
  if (!ev) throw ApiError.notFound("Application not found.");
  const next: EvaluationStatus = ev.type === "copy" ? "confirmed" : "challenge_confirmed";

  const updated = await prisma.evaluationRequest.updateMany({
    where: { id, status: "paid" },
    data: { status: next, confirmedAt: new Date(), confirmedById: req.user!.sub, confirmedByEmail: req.user!.email },
  });
  if (updated.count !== 1) throw ApiError.conflict("Only paid applications can be confirmed.");

  await audit(req, "evaluation_confirmed", { entity: "EvaluationRequest", entityId: id, meta: { type: ev.type, from: "paid", to: next } });
  return prisma.evaluationRequest.findUniqueOrThrow({ where: { id } }).then(toStaffView);
}

/** confirmed -> copy_shared. Re-uploading while copy_shared replaces the file but keeps the original share date. */
export async function uploadScan(req: Request, id: string, file: Express.Multer.File) {
  const cleanup = () => fs.rm(file.path, { force: true }, () => void 0);
  const ev = await prisma.evaluationRequest.findUnique({ where: { id } });
  if (!ev) {
    cleanup();
    throw ApiError.notFound("Application not found.");
  }
  if (ev.type !== "copy" || !["confirmed", "copy_shared"].includes(ev.status)) {
    cleanup();
    throw ApiError.conflict("A scan can only be uploaded for a confirmed answer-sheet copy request.");
  }
  if (!verifyMagicBytes(file.path, file.mimetype)) {
    cleanup();
    throw ApiError.badRequest("Uploaded file does not match its declared type.");
  }

  const checksum = sha256File(file.path);
  const replaced = ev.status === "copy_shared";
  const updated = await prisma.evaluationRequest.updateMany({
    where: { id, status: ev.status }, // guards against a concurrent reject
    data: {
      status: "copy_shared",
      scanStoredPath: file.filename,
      scanOriginalName: file.originalname.slice(0, 200),
      scanMimeType: file.mimetype,
      scanChecksum: checksum,
      copySharedAt: ev.copySharedAt ?? new Date(),
      copySharedById: req.user!.sub,
    },
  });
  if (updated.count !== 1) {
    cleanup();
    throw ApiError.conflict("This application changed while you were uploading. Please refresh.");
  }
  // The previous file is deliberately NOT deleted: it stays on disk as evidence, its checksum is in the audit log.
  await audit(req, "evaluation_scan_uploaded", {
    entity: "EvaluationRequest",
    entityId: id,
    meta: { replaced, checksum, previousChecksum: ev.scanChecksum, sizeBytes: file.size },
  });
  return prisma.evaluationRequest.findUniqueOrThrow({ where: { id } }).then(toStaffView);
}

export async function reject(req: Request, id: string, reason: string) {
  const ev = await prisma.evaluationRequest.findUnique({ where: { id } });
  if (!ev) throw ApiError.notFound("Application not found.");
  const rejectable: EvaluationStatus[] = ["payment_due", "paid", "confirmed"];
  const updated = await prisma.evaluationRequest.updateMany({
    where: { id, status: { in: rejectable } },
    data: { status: "rejected", rejectedAt: new Date(), rejectedById: req.user!.sub, rejectReason: reason, dedupeKey: null },
  });
  if (updated.count !== 1) throw ApiError.conflict("This application can no longer be rejected.");

  await audit(req, "evaluation_rejected", {
    entity: "EvaluationRequest",
    entityId: id,
    meta: { from: ev.status, reason, needsRefund: ev.status === "paid" || ev.status === "confirmed" },
  });
  return prisma.evaluationRequest.findUniqueOrThrow({ where: { id } }).then(toStaffView);
}

/** Staff view of the original scan (no watermark). */
export async function staffViewScan(req: Request, id: string) {
  const ev = await prisma.evaluationRequest.findUnique({ where: { id } });
  if (!ev || !ev.scanStoredPath) throw ApiError.notFound("No scan uploaded for this application.");
  const absPath = scanPath(ev.scanStoredPath);
  await audit(req, "evaluation_scan_viewed", { entity: "EvaluationRequest", entityId: id });
  return { absPath, mimeType: ev.scanMimeType ?? "application/octet-stream", name: ev.scanOriginalName ?? "scan" };
}

// ---------------------------------------------------------------------------
// Admin side
// ---------------------------------------------------------------------------

// Same slug rule as students.service.ts so programme codes match imported courses.
function slugifyCourseCode(programmeCode: string): string {
  return programmeCode.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

const PAPER_COLUMNS = ["paper_code", "subject_name", "programme_code", "session", "semester", "exam_date"] as const;

/** CSV columns: paper_code, subject_name, programme_code (blank = all courses), session, semester, exam_date (YYYY-MM-DD). */
export async function importPapers(req: Request, buffer: Buffer) {
  const records: Record<string, string>[] = parse(buffer, { columns: true, skip_empty_lines: true, trim: true, bom: true });
  const missingCols = records.length > 0 ? PAPER_COLUMNS.filter((c) => !(c in records[0]!)) : [];
  if (missingCols.length > 0) throw ApiError.badRequest(`Missing columns: ${missingCols.join(", ")}`, { expected: PAPER_COLUMNS });

  const courseCodes = new Set((await prisma.course.findMany({ select: { code: true } })).map((c) => c.code));
  const errors: { row: number; reason: string }[] = [];
  let created = 0;
  let updated = 0;

  for (const [i, r] of records.entries()) {
    const row = i + 2;
    const paperCode = r.paper_code?.trim();
    const subjectName = r.subject_name?.trim();
    const session = r.session?.trim();
    const semester = Number(r.semester);
    const examDate = new Date(`${r.exam_date?.trim()}T00:00:00.000Z`);
    const courseCode = r.programme_code?.trim() ? slugifyCourseCode(r.programme_code) : null;

    if (!paperCode || !subjectName || !session) {
      errors.push({ row, reason: "paper_code, subject_name and session are required." });
      continue;
    }
    if (!Number.isInteger(semester) || semester < 1 || semester > 12) {
      errors.push({ row, reason: `Invalid semester "${r.semester}".` });
      continue;
    }
    if (Number.isNaN(examDate.getTime())) {
      errors.push({ row, reason: `Invalid exam_date "${r.exam_date}" — use YYYY-MM-DD.` });
      continue;
    }
    if (courseCode && !courseCodes.has(courseCode)) {
      errors.push({ row, reason: `Unknown programme_code "${r.programme_code}". Import the student roster first.` });
      continue;
    }

    const key = { paperCode_session_semester: { paperCode, session, semester } };
    const exists = await prisma.paper.findUnique({ where: key, select: { id: true } });
    await prisma.paper.upsert({
      where: key,
      create: { paperCode, subjectName, session, semester, examDate, courseCode, active: true },
      update: { subjectName, examDate, courseCode, active: true },
    });
    if (exists) updated++;
    else created++;
  }

  await audit(req, "evaluation_papers_imported", {
    entity: "Paper",
    meta: { created, updated, rowErrors: errors.length, totalRows: records.length },
  });
  return { created, updated, rowErrors: errors, totalRows: records.length };
}

export async function listPapers(q: string | undefined, page: number, pageSize: number) {
  const where: Prisma.PaperWhereInput = q
    ? { OR: [{ paperCode: { contains: q, mode: "insensitive" } }, { subjectName: { contains: q, mode: "insensitive" } }] }
    : {};
  const [items, total] = await Promise.all([
    prisma.paper.findMany({ where, orderBy: [{ examDate: "desc" }, { paperCode: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.paper.count({ where }),
  ]);
  return {
    items: items.map((p) => ({
      id: p.id,
      paper_code: p.paperCode,
      subject_name: p.subjectName,
      course_code: p.courseCode,
      session: p.session,
      semester: p.semester,
      exam_date: p.examDate.toISOString().slice(0, 10),
      active: p.active,
    })),
    total,
    page,
    pageSize,
  };
}

// Stops spreadsheet formula injection when the office opens the CSV in Excel.
function csvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  let s = val instanceof Date ? val.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: false }) : String(val);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}

/** Confirmed challenges for the office to work from. */
export async function exportConfirmedChallenges(req: Request, from?: string, to?: string) {
  const confirmedAt: Prisma.DateTimeNullableFilter = {};
  if (from) confirmedAt.gte = new Date(`${from}T00:00:00+05:30`);
  if (to) confirmedAt.lte = new Date(`${to}T23:59:59.999+05:30`);

  const rows = await prisma.evaluationRequest.findMany({
    where: { type: "challenge", status: "challenge_confirmed", ...(from || to ? { confirmedAt } : {}) },
    orderBy: { confirmedAt: "asc" },
    include: {
      student: { select: { phone: true, email: true, rollNo: true } },
      paymentOrders: { where: { status: "paid" }, select: { gatewayOrderId: true, amount: true, verifiedAt: true } },
    },
    take: 10_000,
  });

  const headers = [
    "Tracking code", "Enrollment no", "Roll no", "Name", "Phone", "Email", "Paper code", "Subject",
    "Session", "Semester", "Fee (INR)", "Paid at (IST)", "Gateway order id", "Confirmed at (IST)", "Confirmed by",
  ];
  const lines = rows.map((r) =>
    [
      r.trackingCode, r.enrollmentNo, r.student?.rollNo, r.fullName, r.student?.phone, r.student?.email, r.paperCode,
      r.subjectName, r.session, r.semester, r.fee, r.paidAt, r.paymentOrders[0]?.gatewayOrderId, r.confirmedAt, r.confirmedByEmail,
    ]
      .map(csvCell)
      .join(","),
  );

  await audit(req, "evaluation_export_downloaded", { entity: "EvaluationRequest", meta: { from, to, rows: rows.length } });
  return [headers.map(csvCell).join(","), ...lines].join("\r\n");
}

export async function report() {
  const [byTypeStatus, feesPaid, stuck] = await Promise.all([
    prisma.evaluationRequest.groupBy({ by: ["type", "status"], _count: { _all: true } }),
    prisma.paymentOrder.aggregate({ where: { status: "paid", evaluationRequestId: { not: null } }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.evaluationRequest.count({ where: { status: { in: ["paid", "confirmed"] }, updatedAt: { lt: new Date(Date.now() - 7 * DAY_MS) } } }),
  ]);
  return {
    counts: byTypeStatus.map((r) => ({ type: r.type, status: r.status, count: r._count._all })),
    fees_collected: feesPaid._sum.amount ?? 0, // from PAID gateway orders only — reconciles with the bank
    paid_orders: feesPaid._count._all,
    waiting_over_7_days: stuck,
  };
}
