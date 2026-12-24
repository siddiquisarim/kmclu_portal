import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Request } from "express";
import type { Prisma, Role, User } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env, mfaRequiredRoles } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { randomToken, sha256Hex } from "../../utils/tokens";
import { decryptSecret, encryptSecret } from "../../lib/secretBox";
import { signAccessToken, type SessionRestriction } from "../../middleware/auth";
import { audit, auditTx } from "../audit/audit.service";
import { generateRecoveryCodes, generateTotpSecret, hashRecoveryCode, otpauthUri, verifyTotp } from "./totp";

const BCRYPT_ROUNDS = 12;
const MAX_FAILED_ATTEMPTS = 8;
const LOCKOUT_MINUTES = 15;

// Compared against when the email does not exist, so a wrong email takes as
// long as a wrong password (no account enumeration by timing).
const DUMMY_HASH = bcrypt.hashSync("kmclu-timing-equaliser-not-a-password", BCRYPT_ROUNDS);

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** What the account must do before it can use the portal. */
export function sessionRestrictions(u: Pick<User, "role" | "mustChangePassword" | "passwordChangedAt" | "totpEnabled">): SessionRestriction[] {
  const rs: SessionRestriction[] = [];
  const expired =
    env.PASSWORD_MAX_AGE_DAYS > 0 && u.passwordChangedAt.getTime() < Date.now() - env.PASSWORD_MAX_AGE_DAYS * 86_400_000;
  if (u.mustChangePassword || expired) rs.push("password");
  if (mfaRequiredRoles.has(u.role) && !u.totpEnabled) rs.push("mfa");
  return rs;
}

export function publicUser(u: User) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    department: u.departmentCode,
    active: u.active,
    mustChangePassword: u.mustChangePassword,
    must_change_password: u.mustChangePassword,
    totp_enabled: u.totpEnabled,
    mfa_required: mfaRequiredRoles.has(u.role),
    restrictions: sessionRestrictions(u),
    password_expires_at:
      env.PASSWORD_MAX_AGE_DAYS > 0 ? new Date(u.passwordChangedAt.getTime() + env.PASSWORD_MAX_AGE_DAYS * 86_400_000) : null,
  };
}

async function registerFailure(req: Request, user: User, reason: string) {
  const failedLoginCount = user.failedLoginCount + 1;
  const lockedUntil = failedLoginCount >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000) : null;
  await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount, lockedUntil } });
  await audit(req, reason.startsWith("mfa") ? "mfa_failed" : "login_failed", { entity: "User", entityId: user.id, meta: { reason } });
}

/** Checks a 6-digit TOTP code or a recovery code; consumes it on success. */
async function consumeSecondFactor(req: Request, user: User, code: string): Promise<boolean> {
  if (!user.totpSecretEnc) return false;
  if (/^\d{6}$/.test(code)) {
    const step = verifyTotp(decryptSecret(user.totpSecretEnc), code, user.totpLastStep);
    if (step === null) return false;
    // Conditional update: the same code cannot be used twice, even concurrently.
    const ok = await prisma.user.updateMany({
      where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    });
    return ok.count === 1;
  }
  const h = hashRecoveryCode(code);
  if (!user.recoveryCodeHashes.includes(h)) return false;
  await prisma.user.update({ where: { id: user.id }, data: { recoveryCodeHashes: user.recoveryCodeHashes.filter((x) => x !== h) } });
  await audit(req, "mfa_recovery_code_used", { entity: "User", entityId: user.id, meta: { remaining: user.recoveryCodeHashes.length - 1 } });
  return true;
}

export async function login(req: Request, email: string, password: string, otp?: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    await audit(req, "login_failed", { entity: "User", meta: { email: email.slice(0, 200), reason: "no_such_user" } });
    throw ApiError.unauthorized("Invalid email or password");
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await audit(req, "login_failed", { entity: "User", entityId: user.id, meta: { reason: "locked" } });
    throw new ApiError(423, "ACCOUNT_LOCKED", "Too many failed attempts. Try again in a few minutes.");
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    await registerFailure(req, user, "bad_password");
    throw ApiError.unauthorized("Invalid email or password");
  }

  if (!user.active) {
    await audit(req, "login_failed", { entity: "User", entityId: user.id, meta: { reason: "inactive" } });
    throw ApiError.forbidden("This account has been disabled. Contact the registrar.");
  }

  if (user.totpEnabled) {
    if (!otp) throw new ApiError(401, "MFA_REQUIRED", "Enter the 6-digit code from your authenticator app.");
    if (!(await consumeSecondFactor(req, user, otp))) {
      await registerFailure(req, user, "mfa_bad_code");
      throw new ApiError(401, "MFA_INVALID", "That code is not valid. Try the latest code from your app.");
    }
  }

  const fresh = await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date(), lastLoginIp: req.ip },
  });

  const { accessToken, refreshToken } = await issueTokenPair(req, fresh);
  await audit(req, "login_success", {
    entity: "User",
    entityId: user.id,
    meta: { mfa: user.totpEnabled, restrictions: sessionRestrictions(fresh) },
  });

  return { accessToken, refreshToken, user: publicUser(fresh) };
}

export async function issueTokenPair(req: Request, user: User, sessionStartedAt = new Date()) {
  const rs = sessionRestrictions(user);
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    department: user.departmentCode,
    tv: user.tokenVersion,
    ...(rs.length ? { rs } : {}),
  });

  const refreshToken = randomToken(48);
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256Hex(refreshToken),
      userAgent: req.get("user-agent")?.slice(0, 300),
      ip: req.ip,
      sessionStartedAt,
      // Absolute limit: the session ends JWT_REFRESH_TTL_HOURS after login, however active.
      expiresAt: new Date(sessionStartedAt.getTime() + env.JWT_REFRESH_TTL_HOURS * 3_600_000),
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

  // Idle timeout: each refresh token is minted on the previous refresh, so its
  // age is the time since the user was last active.
  const idleExpired = record.createdAt.getTime() < Date.now() - env.SESSION_IDLE_MINUTES * 60_000;
  if (record.expiresAt < new Date() || idleExpired) {
    await prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: new Date() } });
    throw ApiError.unauthorized(idleExpired ? "Signed out after inactivity, please log in again" : "Session expired, please log in again");
  }

  if (!record.user.active) {
    throw ApiError.forbidden("This account has been disabled.");
  }

  // Rotate: issue a new refresh token, revoke this one and link it.
  const { accessToken, refreshToken } = await issueTokenPair(req, record.user, record.sessionStartedAt);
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

/** Rejects the new password if it matches the current one or any of the last PASSWORD_HISTORY passwords. */
export async function assertPasswordNotReused(userId: string, currentHash: string, newPassword: string) {
  const history = await prisma.passwordHistory.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: env.PASSWORD_HISTORY,
    select: { passwordHash: true },
  });
  for (const h of [currentHash, ...history.map((x) => x.passwordHash)]) {
    if (await verifyPassword(newPassword, h)) {
      throw ApiError.badRequest(`You cannot reuse your current password or any of your last ${env.PASSWORD_HISTORY} passwords.`);
    }
  }
}

/** Stores the outgoing hash in history (inside the caller's transaction) and trims old entries. */
export async function rememberOldPassword(tx: Prisma.TransactionClient, userId: string, oldHash: string) {
  await tx.passwordHistory.create({ data: { userId, passwordHash: oldHash } });
  const keep = await tx.passwordHistory.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.max(env.PASSWORD_HISTORY, 1),
    select: { id: true },
  });
  await tx.passwordHistory.deleteMany({ where: { userId, id: { notIn: keep.map((k) => k.id) } } });
}

export async function changePassword(req: Request, userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) throw ApiError.badRequest("Current password is incorrect");
  await assertPasswordNotReused(userId, user.passwordHash, newPassword);

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await rememberOldPassword(tx, userId, user.passwordHash);
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date(), tokenVersion: { increment: 1 } },
    });
    // Force re-login everywhere.
    await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await auditTx(tx, req, "password_changed", { entity: "User", entityId: userId });
  });
}

// ---------------------------------------------------------------------------
// Two-step login (TOTP)
// ---------------------------------------------------------------------------

export async function startMfaSetup(req: Request, userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.totpEnabled) throw ApiError.conflict("Two-step login is already on for this account.");
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { id: userId }, data: { totpSecretEnc: encryptSecret(secret), totpLastStep: null } });
  await audit(req, "mfa_enabled", { entity: "User", entityId: userId, meta: { stage: "setup_started" } });
  return { secret, otpauth_uri: otpauthUri(user.email, secret) };
}

export async function confirmMfaSetup(req: Request, userId: string, code: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.totpEnabled) throw ApiError.conflict("Two-step login is already on for this account.");
  if (!user.totpSecretEnc) throw ApiError.badRequest("Start the setup first.");
  const step = verifyTotp(decryptSecret(user.totpSecretEnc), code, null);
  if (step === null) {
    await audit(req, "mfa_failed", { entity: "User", entityId: userId, meta: { reason: "setup_bad_code" } });
    throw ApiError.badRequest("That code is not valid. Check the time on your phone and try the latest code.");
  }
  const { codes, hashes } = generateRecoveryCodes();
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { totpEnabled: true, totpLastStep: step, recoveryCodeHashes: hashes, tokenVersion: { increment: 1 } },
    });
    await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await auditTx(tx, req, "mfa_enabled", { entity: "User", entityId: userId, meta: { stage: "confirmed" } });
  });
  return { recovery_codes: codes };
}

/** Self-service switch-off — only for roles where two-step login is optional. */
export async function disableMfa(req: Request, userId: string, password: string, code: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (mfaRequiredRoles.has(user.role)) {
    throw ApiError.forbidden("Two-step login is mandatory for your role. Ask an admin to reset it if you lost your phone.");
  }
  if (!(await verifyPassword(password, user.passwordHash)) || !(await consumeSecondFactor(req, user, code))) {
    throw ApiError.badRequest("Password or code is incorrect.");
  }
  await prisma.user.update({
    where: { id: userId },
    data: { totpEnabled: false, totpSecretEnc: null, totpLastStep: null, recoveryCodeHashes: [], tokenVersion: { increment: 1 } },
  });
  await audit(req, "mfa_disabled", { entity: "User", entityId: userId, meta: { by: "self" } });
}

export function verifyJwtTokenVersion(payloadTv: number, userTv: number) {
  if (payloadTv !== userTv) throw ApiError.unauthorized("Session expired, please log in again");
}

export type { Role };
export { jwt };
