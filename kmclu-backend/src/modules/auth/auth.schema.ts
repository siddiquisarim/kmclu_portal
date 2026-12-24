import { z } from "zod";

/**
 * Staff password policy (CERT-In / GIGW audit expectations):
 * 10–200 characters with upper case, lower case, a number and a special character.
 * Reuse of the last PASSWORD_HISTORY passwords is blocked in auth.service.
 */
export const strongPassword = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(200)
  .regex(/[a-z]/, "Must include a lowercase letter")
  .regex(/[A-Z]/, "Must include an uppercase letter")
  .regex(/[0-9]/, "Must include a number")
  .regex(/[^A-Za-z0-9]/, "Must include a special character");

export const loginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(200),
  // 6-digit authenticator code, or a recovery code (XXXXX-XXXXX)
  otp: z.string().trim().max(20).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: strongPassword,
});

export const mfaCodeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code") });

export const mfaDisableSchema = z.object({ password: z.string().min(1).max(200), code: z.string().trim().max(20) });
