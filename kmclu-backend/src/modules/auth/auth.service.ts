import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Request } from "express";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { randomToken, sha256Hex } from "../../utils/tokens";
import { signAccessToken } from "../../middleware/auth";
import { audit } from "../audit/audit.service";

const BCRYPT_ROUNDS = 12;
const MAX_FAILED_ATTEMPTS = 8;
const LOCKOUT_MINUTES = 15;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

function publicUser(u: {
  id: string;
  name: string;
  email: string;
  role: string;
  departmentCode: string | null;
  mustChangePassword: boolean;
}) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    department: u.departmentCode,
    mustChangePassword: u.mustChangePassword,
  };
}

export async function login(req: Request, email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

  if (!user) {
    await audit(req, "login_failed", { entity: "User", meta: { email, reason: "no_such_user" } });
    throw ApiError.unauthorized("Invalid email or password");
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await audit(req, "login_failed", { entity: "User", entityId: user.id, meta: { reason: "locked" } });
    throw new ApiError(423, "ACCOUNT_LOCKED", "Too many failed attempts. Try again in a few minutes.");
  }

  if (!user.active) {
    await audit(req, "login_failed", { entity: "User", entityId: user.id, meta: { reason: "inactive" } });
    throw ApiError.forbidden("This account has been disabled. Contact the registrar.");
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    const failedLoginCount = user.failedLoginCount + 1;
    const lockedUntil =
      failedLoginCount >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000) : null;
    await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount, lockedUntil } });
    await audit(req, "login_failed", { entity: "User", entityId: user.id, meta: { reason: "bad_password" } });
    throw ApiError.unauthorized("Invalid email or password");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date(), lastLoginIp: req.ip },
  });

  const { accessToken, refreshToken } = await issueTokenPair(req, user);
  await audit(req, "login_success", { entity: "User", entityId: user.id });

  return { accessToken, refreshToken, user: publicUser(user) };
}

export async function issueTokenPair(
  req: Request,
  user: { id: string; email: string; role: import("@prisma/client").Role; departmentCode: string | null; tokenVersion: number },
) {
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    department: user.departmentCode,
    tv: user.tokenVersion,
  });

  const refreshToken = randomToken(48);
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256Hex(refreshToken),
      userAgent: req.get("user-agent")?.slice(0, 300),
      ip: req.ip,
      expiresAt: new Date(Date.now() + env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000),
    },
  });

  return { accessToken, refreshToken };
}

export async function refresh(req: Request, presentedToken: string) {
  const tokenHash = sha256Hex(presentedToken);
  const record = await prisma.refreshToken.findUnique({ where: { tokenHash }, include: { user: true } });

  if (!record) {
    throw ApiError.unauthorized("Session expired, please log in again");
  }

  if (record.revokedAt) {
    // Reuse of an already-rotated/revoked refresh token: possible token
    // theft. Nuke every session for this user as a precaution.
    await prisma.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await prisma.user.update({ where: { id: record.userId }, data: { tokenVersion: { increment: 1 } } });
    await audit(req, "login_failed", {
      entity: "User",
      entityId: record.userId,
      meta: { reason: "refresh_token_reuse_detected" },
    });
    throw ApiError.unauthorized("Session invalid, please log in again");
  }

  if (record.expiresAt < new Date()) {
    throw ApiError.unauthorized("Session expired, please log in again");
  }

  if (!record.user.active) {
    throw ApiError.forbidden("This account has been disabled.");
  }

  // Rotate: issue a new refresh token, revoke this one and link it.
  const { accessToken, refreshToken } = await issueTokenPair(req, record.user);
  await prisma.refreshToken.update({
    where: { id: record.id },
    data: { revokedAt: new Date(), replacedBy: sha256Hex(refreshToken) },
  });

  await audit(req, "token_refresh", { entity: "User", entityId: record.userId });

  return { accessToken, refreshToken, user: publicUser(record.user) };
}

export async function logout(presentedToken: string | undefined) {
  if (!presentedToken) return;
  const tokenHash = sha256Hex(presentedToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function changePassword(req: Request, userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) throw ApiError.badRequest("Current password is incorrect");

  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash, mustChangePassword: false, tokenVersion: { increment: 1 } },
  });
  // Force re-login everywhere else.
  await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await audit(req, "password_changed", { entity: "User", entityId: userId });
}

export function verifyJwtTokenVersion(payloadTv: number, userTv: number) {
  if (payloadTv !== userTv) throw ApiError.unauthorized("Session expired, please log in again");
}

export { jwt };
