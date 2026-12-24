import crypto from "node:crypto";
import type { Request } from "express";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { timingSafeEqualHex } from "../../utils/tokens";
import { audit } from "../audit/audit.service";
import { maskPhone, smsProvider } from "./sms";
import { signStudentToken, studentActor } from "./studentAuth.middleware";

const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_GAP_MS = 60_000;
const OTP_MAX_PER_HOUR = 5;

function hashOtp(studentId: string, otp: string): string {
  return crypto.createHmac("sha256", env.STUDENT_JWT_SECRET).update(`${studentId}:${otp}`).digest("hex");
}

async function findStudentByEnrollment(enrollmentNo: string) {
  return prisma.student.findFirst({
    where: { enrollmentNo: { equals: enrollmentNo.trim(), mode: "insensitive" } },
    include: { course: true },
  });
}

type FoundStudent = NonNullable<Awaited<ReturnType<typeof findStudentByEnrollment>>>;

async function requireRegisteredStudent(req: Request, enrollmentNo: string): Promise<FoundStudent> {
  const student = await findStudentByEnrollment(enrollmentNo);
  if (!student) {
    await audit(req, "student_login_failed", {
      entity: "Student",
      actorEmail: studentActor(enrollmentNo.trim()),
      meta: { reason: "not_in_roster" },
    });
    throw ApiError.notFound("This enrollment number is not in university records. Please contact the examination office.");
  }
  if (student.status === "inactive") {
    await audit(req, "student_login_failed", {
      entity: "Student",
      entityId: student.id,
      actorEmail: studentActor(student.enrollmentNo),
      meta: { reason: "inactive" },
    });
    throw ApiError.forbidden("This enrollment is not active. Please contact the examination office.");
  }
  return student;
}

export function publicStudent(s: FoundStudent) {
  return {
    id: s.id,
    enrollment_no: s.enrollmentNo,
    full_name: s.fullName,
    course_code: s.courseCode,
    course_name: s.course?.name ?? s.courseNameRaw,
    term: s.term,
    phone_masked: s.phone ? maskPhone(s.phone) : null,
  };
}

/** Step 1 (otp mode): send a 6-digit OTP to the mobile number on the roster. */
export async function requestOtp(req: Request, enrollmentNo: string) {
  if (env.STUDENT_LOGIN_MODE !== "otp") throw ApiError.badRequest("OTP login is not enabled.");
  const student = await requireRegisteredStudent(req, enrollmentNo);
  if (!student.phone) {
    throw ApiError.badRequest("No mobile number is on record for this enrollment. Please contact the examination office.");
  }

  const now = Date.now();
  const [last, lastHourCount] = await Promise.all([
    prisma.studentOtp.findFirst({ where: { studentId: student.id }, orderBy: { createdAt: "desc" } }),
    prisma.studentOtp.count({ where: { studentId: student.id, createdAt: { gte: new Date(now - 3_600_000) } } }),
  ]);
  if (last && now - last.createdAt.getTime() < OTP_RESEND_GAP_MS) {
    throw ApiError.tooManyRequests("Please wait a minute before requesting another OTP.");
  }
  if (lastHourCount >= OTP_MAX_PER_HOUR) {
    throw ApiError.tooManyRequests("Too many OTP requests. Please try again after an hour.");
  }

  const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  const record = await prisma.studentOtp.create({
    data: {
      studentId: student.id,
      codeHash: hashOtp(student.id, otp),
      expiresAt: new Date(now + OTP_TTL_MS),
      ip: req.ip,
    },
  });

  try {
    await smsProvider.sendOtp(student.phone, otp);
  } catch {
    await prisma.studentOtp.delete({ where: { id: record.id } });
    throw new ApiError(502, "SMS_FAILED", "Could not send the OTP right now. Please try again in a few minutes.");
  }

  await audit(req, "student_login_otp_sent", {
    entity: "Student",
    entityId: student.id,
    actorEmail: studentActor(student.enrollmentNo),
  });

  return { phone_masked: maskPhone(student.phone), expires_in_seconds: OTP_TTL_MS / 1000 };
}

/** Step 2: verify OTP (otp mode) or date of birth (dob mode) and issue a session token. */
export async function verifyLogin(req: Request, input: { enrollment_no: string; otp?: string; dob?: string }) {
  const student = await requireRegisteredStudent(req, input.enrollment_no);
  const fail = async (reason: string, message: string) => {
    await audit(req, "student_login_failed", {
      entity: "Student",
      entityId: student.id,
      actorEmail: studentActor(student.enrollmentNo),
      meta: { reason },
    });
    throw ApiError.unauthorized(message);
  };

  if (env.STUDENT_LOGIN_MODE === "otp") {
    if (!input.otp) throw ApiError.badRequest("Please enter the OTP.");
    const record = await prisma.studentOtp.findFirst({
      where: { studentId: student.id, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!record) return fail("otp_expired", "OTP expired. Please request a new one.");
    if (record.attempts >= OTP_MAX_ATTEMPTS) return fail("otp_attempts_exceeded", "Too many wrong attempts. Please request a new OTP.");

    if (!timingSafeEqualHex(hashOtp(student.id, input.otp), record.codeHash)) {
      await prisma.studentOtp.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      return fail("otp_wrong", "Incorrect OTP.");
    }
    // Single use: consume only if nobody else consumed it in the meantime.
    const consumed = await prisma.studentOtp.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) return fail("otp_reused", "OTP already used. Please request a new one.");
  } else {
    if (!input.dob) throw ApiError.badRequest("Please enter your date of birth.");
    const given = new Date(input.dob);
    if (Number.isNaN(given.getTime()) || given.toISOString().slice(0, 10) !== student.dob.toISOString().slice(0, 10)) {
      return fail("dob_mismatch", "Enrollment number and date of birth do not match our records.");
    }
  }

  const token = signStudentToken({ sub: student.id, enr: student.enrollmentNo });
  await audit(req, "student_login_success", {
    entity: "Student",
    entityId: student.id,
    actorEmail: studentActor(student.enrollmentNo),
    meta: { mode: env.STUDENT_LOGIN_MODE },
  });
  return { token, student: publicStudent(student) };
}

export async function getStudentProfile(studentId: string) {
  const s = await prisma.student.findUnique({ where: { id: studentId }, include: { course: true } });
  if (!s) throw ApiError.unauthorized();
  return publicStudent(s);
}
