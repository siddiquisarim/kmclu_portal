import type { Request, Response } from "express";
import { env } from "../../config/env";
import { ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE } from "../../middleware/auth";
import { randomToken } from "../../utils/tokens";
import { asyncHandler } from "../../utils/asyncHandler";
import * as authService from "./auth.service";
import { prisma } from "../../lib/prisma";
import { ApiError } from "../../utils/apiError";

const accessCookieOpts = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax" as const, // set to "none" (with COOKIE_SECURE=true) if the frontend is on a different origin
  domain: env.COOKIE_DOMAIN,
  path: "/",
  maxAge: 15 * 60 * 1000,
};

const refreshCookieOpts = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax" as const,
  domain: env.COOKIE_DOMAIN,
  path: "/api/auth", // only sent to auth endpoints — reduces exposure
  maxAge: env.JWT_REFRESH_TTL_HOURS * 3_600_000,
};

const csrfCookieOpts = {
  httpOnly: false, // frontend JS must read this to echo it back in a header
  secure: env.COOKIE_SECURE,
  sameSite: "lax" as const,
  domain: env.COOKIE_DOMAIN,
  path: "/",
  maxAge: env.JWT_REFRESH_TTL_HOURS * 3_600_000,
};

function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie(ACCESS_COOKIE, accessToken, accessCookieOpts);
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOpts);
  res.cookie(CSRF_COOKIE, randomToken(16), csrfCookieOpts);
}

function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...accessCookieOpts, maxAge: undefined });
  res.clearCookie(REFRESH_COOKIE, { ...refreshCookieOpts, maxAge: undefined });
  res.clearCookie(CSRF_COOKIE, { ...csrfCookieOpts, maxAge: undefined });
}

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password, otp } = req.body;
  const { accessToken, refreshToken, user } = await authService.login(req, email, password, otp);
  setAuthCookies(res, accessToken, refreshToken);
  res.json({ data: user });
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw ApiError.unauthorized("No session found");
  const { accessToken, refreshToken, user } = await authService.refresh(req, token);
  setAuthCookies(res, accessToken, refreshToken);
  res.json({ data: user });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  await authService.logout(token);
  clearAuthCookies(res);
  res.status(204).send();
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.sub } });
  res.json({ data: authService.publicUser(user) });
});

export const mfaSetup = asyncHandler(async (req: Request, res: Response) => {
  res.json({ data: await authService.startMfaSetup(req, req.user!.sub) });
});

export const mfaConfirm = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.confirmMfaSetup(req, req.user!.sub, req.body.code);
  clearAuthCookies(res); // sign in again, this time with the code
  res.json({ data: result });
});

export const mfaDisable = asyncHandler(async (req: Request, res: Response) => {
  await authService.disableMfa(req, req.user!.sub, req.body.password, req.body.code);
  clearAuthCookies(res);
  res.status(204).send();
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  await authService.changePassword(req, req.user!.sub, currentPassword, newPassword);
  clearAuthCookies(res);
  res.status(204).send();
});
