import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { env } from "../../config/env";
import { validate } from "../../middleware/validate";
import { CSRF_COOKIE, requireCsrf } from "../../middleware/auth";
import { otpRequestLimiter, studentLoginLimiter } from "../../middleware/rateLimit";
import { requireCaptcha } from "../captcha/captcha.service";
import { asyncHandler } from "../../utils/asyncHandler";
import { randomToken } from "../../utils/tokens";
import { audit } from "../audit/audit.service";
import * as service from "./studentAuth.service";
import { STUDENT_COOKIE, requireStudent, studentActor, tryVerifyStudentToken } from "./studentAuth.middleware";

const enrollmentField = z.string().trim().min(2).max(40);

const otpRequestSchema = z.object({ enrollment_no: enrollmentField });
const verifySchema = z.object({
  enrollment_no: enrollmentField,
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits").optional(),
  dob: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date of birth").optional(),
});

const sessionMs = env.STUDENT_SESSION_MINUTES * 60_000;

const studentCookieOpts = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax" as const,
  domain: env.COOKIE_DOMAIN,
  path: "/api", // sent to API calls only (includes the copy download)
  maxAge: sessionMs,
};

const csrfCookieOpts = {
  httpOnly: false, // frontend reads it and echoes it in X-CSRF-Token
  secure: env.COOKIE_SECURE,
  sameSite: "lax" as const,
  domain: env.COOKIE_DOMAIN,
  path: "/",
  maxAge: sessionMs,
};

export const studentAuthRouter = Router();

// Tells the frontend which login form to show.
studentAuthRouter.get("/mode", (_req, res) => {
  res.json({ data: { mode: env.STUDENT_LOGIN_MODE } });
});

studentAuthRouter.post(
  "/otp",
  otpRequestLimiter,
  requireCaptcha,
  validate({ body: otpRequestSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    res.json({ data: await service.requestOtp(req, req.body.enrollment_no) });
  }),
);

studentAuthRouter.post(
  "/verify",
  studentLoginLimiter,
  // In OTP mode the CAPTCHA was solved when the OTP was requested, and the OTP
  // itself is single-use with 5 tries; date-of-birth mode needs its own CAPTCHA.
  (req: Request, res: Response, next: NextFunction) => (env.STUDENT_LOGIN_MODE === "dob" ? requireCaptcha(req, res, next) : next()),
  validate({ body: verifySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const { token, student } = await service.verifyLogin(req, req.body);
    res.cookie(STUDENT_COOKIE, token, studentCookieOpts);
    res.cookie(CSRF_COOKIE, randomToken(16), csrfCookieOpts);
    res.json({ data: student });
  }),
);

studentAuthRouter.get(
  "/me",
  requireStudent,
  asyncHandler(async (req: Request, res: Response) => {
    res.json({ data: await service.getStudentProfile(req.student!.sub) });
  }),
);

studentAuthRouter.post(
  "/logout",
  requireCsrf,
  asyncHandler(async (req: Request, res: Response) => {
    // Audit only when the cookie is a genuine, unexpired student token.
    const payload = tryVerifyStudentToken(req.cookies?.[STUDENT_COOKIE]);
    res.clearCookie(STUDENT_COOKIE, { ...studentCookieOpts, maxAge: undefined });
    if (payload) {
      await audit(req, "student_logout", { entity: "Student", entityId: payload.sub, actorEmail: studentActor(payload.enr) });
    }
    res.status(204).send();
  }),
);
