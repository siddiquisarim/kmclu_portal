import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { ApiError } from "../utils/apiError";
import type { Role } from "@prisma/client";
import { prisma } from "../lib/prisma";

/** Setup the account must finish before it can use anything except /api/auth. */
export type SessionRestriction = "password" | "mfa";

export interface AccessTokenPayload {
  sub: string; // user id
  email: string;
  role: Role;
  department: string | null;
  tv: number; // token version — bump to invalidate all outstanding access tokens for a user
  rs?: SessionRestriction[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

export const ACCESS_COOKIE = "kmclu_at";
export const REFRESH_COOKIE = "kmclu_rt";
export const CSRF_COOKIE = "kmclu_csrf";

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions["expiresIn"],
    issuer: "kmclu-portal",
    audience: "kmclu-portal-staff",
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: "kmclu-portal",
    audience: "kmclu-portal-staff",
  }) as AccessTokenPayload;
}

// Short-lived cache of {tokenVersion, active} per user so we can revoke a
// staff account (or bump tokenVersion on password change / suspected theft)
// and have it take effect within seconds — without a DB round trip on
// every single request. 30s is a deliberate tradeoff between "instant"
// revocation and load on Postgres for a portal this size.
const userStateCache = new Map<string, { tv: number; active: boolean; expiresAt: number }>();
const CACHE_TTL_MS = 30_000;

async function getUserState(userId: string) {
  const cached = userStateCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) return cached;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { tokenVersion: true, active: true },
  });
  if (!user) return null;
  const state = { tv: user.tokenVersion, active: user.active, expiresAt: Date.now() + CACHE_TTL_MS };
  userStateCache.set(userId, state);
  return state;
}

/** Requires a valid access token cookie. Attaches req.user. Also checks the
 * account is still active and the token hasn't been invalidated (password
 * change, admin-forced logout, account disabled). */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return next(ApiError.unauthorized());
  try {
    const payload = verifyAccessToken(token);
    const state = await getUserState(payload.sub);
    if (!state || !state.active || state.tv !== payload.tv) {
      return next(ApiError.unauthorized("Session expired, please log in again"));
    }
    // Enforced on the server, not just in the UI: until the password is
    // changed / two-step login is set up, only /api/auth/* is reachable.
    if (payload.rs?.length && req.baseUrl !== "/api/auth") {
      return next(
        new ApiError(403, "ACCOUNT_SETUP_REQUIRED", "Finish your account setup first.", { restrictions: payload.rs }),
      );
    }
    req.user = payload;
    next();
  } catch {
    next(ApiError.unauthorized("Session expired, please log in again"));
  }
}

/** Attaches req.user if present, but never rejects the request. */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) return next();
  try {
    req.user = verifyAccessToken(token);
  } catch {
    // ignore — treated as anonymous
  }
  next();
}

/**
 * Double-submit-cookie CSRF protection for cookie-authenticated,
 * state-changing requests (POST/PUT/PATCH/DELETE). The frontend must read
 * the non-httpOnly `kmclu_csrf` cookie and echo it back in the
 * `X-CSRF-Token` header — a cross-site page cannot read the cookie, so it
 * cannot forge the header.
 */
export function requireCsrf(req: Request, _res: Response, next: NextFunction) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.get("x-csrf-token");
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(ApiError.forbidden("CSRF token missing or invalid"));
  }
  next();
}
