import "dotenv/config";
import { z } from "zod";

// Fail fast on boot if the server is misconfigured — this is what protects
// a live college server from ever running with default/weak secrets.
const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),

    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

    // JWT (staff)
    JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
    JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
    JWT_ACCESS_TTL: z.string().default("15m"),
    // Absolute staff session length. Was 30 days; government audits expect a
    // working-day session plus an idle timeout.
    JWT_REFRESH_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 7).default(8),
    SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(240).default(30),

    // CORS — comma separated list of allowed origins (the deployed frontend URL(s))
    CORS_ORIGINS: z.string().min(1, "CORS_ORIGINS is required, e.g. https://portal.kmclu.ac.in"),

    COOKIE_DOMAIN: z.string().optional(),
    COOKIE_SECURE: z
      .string()
      .default("true")
      .transform((v) => v === "true"),

    // File storage
    UPLOAD_DIR: z.string().default("./storage/uploads"),
    CERTIFICATE_DIR: z.string().default("./storage/certificates"),
    MAX_UPLOAD_MB: z.coerce.number().int().positive().default(8),

    // Redis (optional but strongly recommended in production for rate limiting
    // + refresh-token/session state across multiple app instances behind Nginx)
    REDIS_URL: z.string().optional(),

    // Bootstrap admin (used only by `npm run seed`, never in normal requests)
    SEED_ADMIN_EMAIL: z.string().email().optional(),
    SEED_ADMIN_PASSWORD: z.string().min(12).optional(),

    TRUST_PROXY: z
      .string()
      .default("1")
      .transform((v) => v === "true" || v === "1"),

    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),

    // ---------------------------------------------------------------------
    // NEW — answer-sheet copy / challenge evaluation
    // ---------------------------------------------------------------------

    // Separate secret for student sessions so a leak of one never lets an
    // attacker mint the other kind of token. Generate: openssl rand -hex 32
    STUDENT_JWT_SECRET: z.string().min(32, "STUDENT_JWT_SECRET must be at least 32 characters"),
    STUDENT_SESSION_MINUTES: z.coerce.number().int().min(5).max(120).default(30),

    // otp = enrollment number + OTP to the roster mobile number (recommended)
    // dob = enrollment number + date of birth (fallback if no SMS gateway yet)
    STUDENT_LOGIN_MODE: z.enum(["otp", "dob"]).default("otp"),

    EVAL_SCAN_DIR: z.string().default("./storage/evaluation-scans"),
    EVAL_SCAN_MAX_MB: z.coerce.number().int().positive().default(20),

    // SMS for OTP. "mock" only logs (dev). "http" posts to your DLT-registered
    // SMS provider — adapt sms.ts to the provider's exact API.
    SMS_PROVIDER: z.enum(["mock", "http"]).default("mock"),
    SMS_API_URL: z.string().url().optional(),
    SMS_API_KEY: z.string().optional(),
    SMS_SENDER_ID: z.string().optional(),
    SMS_OTP_TEMPLATE_ID: z.string().optional(),

    // The mock payment gateway (and its public "simulate success" routes) is
    // refused in production unless this is explicitly "true" (staging only).
    ALLOW_MOCK_GATEWAY: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
    // Signing secret for the mock gateway (dev/staging). Random per boot if unset.
    MOCK_GATEWAY_SECRET: z.string().min(16).optional(),
    PAYMENT_ORDER_REUSE_MINUTES: z.coerce.number().int().min(0).max(120).default(30),

    // ---------------------------------------------------------------------
    // Security hardening
    // ---------------------------------------------------------------------

    // Public base URL of the portal — used in certificate QR codes.
    PUBLIC_PORTAL_URL: z.string().url().optional(),

    // 32-byte key (64 hex chars) that encrypts staff TOTP secrets. openssl rand -hex 32
    MFA_ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, "MFA_ENCRYPTION_KEY must be 64 hex characters"),
    // Roles that must enrol in two-step login before they can use the portal.
    MFA_REQUIRED_ROLES: z.string().default("admin,hod,library,proctor,finance,hostel,coe"),

    PASSWORD_MAX_AGE_DAYS: z.coerce.number().int().min(0).max(365).default(90), // 0 = never expires
    PASSWORD_HISTORY: z.coerce.number().int().min(0).max(24).default(5),

    CAPTCHA_ENABLED: z
      .string()
      .default("true")
      .transform((v) => v === "true"),

    // Virus scanning of uploads through a clamd daemon (INSTREAM over TCP).
    CLAMAV_ENABLED: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
    CLAMAV_HOST: z.string().default("127.0.0.1"),
    CLAMAV_PORT: z.coerce.number().int().positive().default(3310),

    // A refund must be completed by a different person from the one who initiated it.
    REFUND_MAKER_CHECKER: z
      .string()
      .default("true")
      .transform((v) => v === "true"),

    // ---------------------------------------------------------------------
    // Certificates (rendered on the server at COE approval)
    // ---------------------------------------------------------------------
    // PNG/JPEG of the COE's signature, stamped above the signatory line. Keep it
    // outside the web root and readable only by the app user.
    CERT_SIGNATURE_IMAGE: z.string().optional(),
    // Name printed under the signature on the letter-style certificates.
    CERT_SIGNER_NAME: z.string().default("Dr. Ataur Rahman Azami"),
    // Digital signature (PKCS#7) with a .pfx / .p12 file. For production use the
    // university's Class 3 Document Signer certificate.
    CERT_SIGN_P12: z.string().optional(),
    CERT_SIGN_P12_PASSWORD: z.string().default(""),
    CERT_SIGN_NAME: z.string().default("Controller of Examination, KMCLU"),
    CERT_SIGN_REASON: z.string().default("Issued by Khwaja Moinuddin Chishti Language University"),
    CERT_SIGN_LOCATION: z.string().default("Lucknow, India"),
    CERT_SIGN_CONTACT: z.string().default("coe@kmclu.ac.in"),
    // When true, COE approval fails rather than issuing an unsigned certificate.
    CERT_SIGN_REQUIRED: z
      .string()
      .default("false")
      .transform((v) => v === "true"),
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV === "production" && v.STUDENT_LOGIN_MODE === "otp" && v.SMS_PROVIDER === "mock") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SMS_PROVIDER"],
        message: "SMS_PROVIDER=mock cannot be used in production with STUDENT_LOGIN_MODE=otp",
      });
    }
    if (v.SMS_PROVIDER === "http" && !v.SMS_API_URL) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["SMS_API_URL"], message: "SMS_API_URL is required when SMS_PROVIDER=http" });
    }
    if (v.NODE_ENV === "production" && !v.CLAMAV_ENABLED) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["CLAMAV_ENABLED"], message: "Uploads must be virus-scanned in production: set CLAMAV_ENABLED=true" });
    }
    if (v.NODE_ENV === "production" && !v.CAPTCHA_ENABLED) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["CAPTCHA_ENABLED"], message: "CAPTCHA cannot be disabled in production" });
    }
    if (v.CERT_SIGN_REQUIRED && !v.CERT_SIGN_P12) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["CERT_SIGN_P12"], message: "CERT_SIGN_REQUIRED=true needs CERT_SIGN_P12 (the signing certificate)" });
    }
    if (v.STUDENT_JWT_SECRET === v.JWT_ACCESS_SECRET || v.STUDENT_JWT_SECRET === v.JWT_REFRESH_SECRET) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["STUDENT_JWT_SECRET"], message: "STUDENT_JWT_SECRET must differ from the staff JWT secrets" });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Intentionally verbose + fatal: a misconfigured production server that
  // "kind of works" with fallback secrets is a much bigger risk than a
  // server that refuses to start.
  console.error("Invalid environment configuration:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const corsOrigins = env.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean);

export const isProd = env.NODE_ENV === "production";

export const publicPortalUrl = (env.PUBLIC_PORTAL_URL ?? corsOrigins[0] ?? "http://localhost:8080").replace(/\/$/, "");

export const mfaRequiredRoles = new Set(env.MFA_REQUIRED_ROLES.split(",").map((s) => s.trim()).filter(Boolean));
