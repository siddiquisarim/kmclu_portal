import "dotenv/config";
import { z } from "zod";

// Fail fast on boot if the server is misconfigured — this is what protects
// a live college server from ever running with default/weak secrets.
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
  JWT_ACCESS_TTL: z.string().default("15m"),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),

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
