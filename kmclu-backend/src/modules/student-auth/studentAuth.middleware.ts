import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { prisma } from "../../lib/prisma";

export const STUDENT_COOKIE = "kmclu_st";

export interface StudentTokenPayload {
  sub: string; // Student.id
  enr: string; // enrollment number (for audit rows)
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      student?: StudentTokenPayload;
    }
  }
}

const ISSUER = "kmclu-portal";
const AUDIENCE = "kmclu-portal-student"; // different audience from staff tokens

export function signStudentToken(payload: StudentTokenPayload): string {
  return jwt.sign(payload, env.STUDENT_JWT_SECRET, {
    expiresIn: `${env.STUDENT_SESSION_MINUTES}m` as jwt.SignOptions["expiresIn"],
    issuer: ISSUER,
    audience: AUDIENCE,
  });
}

function verifyStudentToken(token: string): StudentTokenPayload {
  return jwt.verify(token, env.STUDENT_JWT_SECRET, { issuer: ISSUER, audience: AUDIENCE }) as StudentTokenPayload;
}

/** Returns the payload of a valid token, or null. Never throws. */
export function tryVerifyStudentToken(token: string | undefined): StudentTokenPayload | null {
  if (!token) return null;
  try {
    return verifyStudentToken(token);
  } catch {
    return null;
  }
}

// Same short cache idea as staff auth: a student marked inactive in the
// roster loses access within 30 seconds without a DB hit per request.
const stateCache = new Map<string, { active: boolean; expiresAt: number }>();
const CACHE_TTL_MS = 30_000;

async function isStudentActive(studentId: string): Promise<boolean> {
  const cached = stateCache.get(studentId);
  if (cached && cached.expiresAt > Date.now()) return cached.active;
  const s = await prisma.student.findUnique({ where: { id: studentId }, select: { status: true } });
  const active = !!s && s.status !== "inactive";
  stateCache.set(studentId, { active, expiresAt: Date.now() + CACHE_TTL_MS });
  return active;
}

/** Requires a valid student session cookie. Attaches req.student. */
export async function requireStudent(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[STUDENT_COOKIE];
  if (!token) return next(ApiError.unauthorized("Please log in with your enrollment number."));
  try {
    const payload = verifyStudentToken(token);
    if (!(await isStudentActive(payload.sub))) {
      return next(ApiError.unauthorized("Your session has ended. Please log in again."));
    }
    req.student = payload;
    next();
  } catch {
    next(ApiError.unauthorized("Your session has ended. Please log in again."));
  }
}

/** For audit rows written on behalf of a student (AuditLog.actorId is a staff FK, so students go in actorEmail). */
export function studentActor(enrollmentNo: string) {
  return `student:${enrollmentNo}`;
}
