import rateLimit, { type Store } from "express-rate-limit";
import { createClient } from "redis";
import { RedisStore } from "rate-limit-redis";
import { env, isProd } from "../config/env";
import { logger } from "../config/logger";

let store: Store | undefined;

if (env.REDIS_URL) {
  const redisClient = createClient({ url: env.REDIS_URL });
  redisClient.on("error", (err) => logger.error({ err }, "Redis client error"));
  // Connect in background; rate limiting degrades to in-memory per-process
  // (still functional, just not shared) until the connection is ready.
  redisClient.connect().catch((err) => logger.error({ err }, "Redis connect failed"));
  store = new RedisStore({
    sendCommand: (...args: string[]) => redisClient.sendCommand(args),
    prefix: "kmclu:rl:",
  });
} else if (isProd) {
  logger.warn(
    "REDIS_URL not set — rate limiting will be per-process only. " +
      "Fine for a single Node instance, but set REDIS_URL if you run this behind a cluster/PM2 with >1 instance.",
  );
}

// General API traffic
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  store,
});

// Login is the highest-value target for brute force — much tighter limit,
// keyed by IP + attempted email so one bad actor can't lock out real users
// but also can't hammer a single account from many IPs unnoticed (paired
// with the per-account lockout in the auth service).
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  store,
  keyGenerator: (req) => `${req.ip}:${String(req.body?.email ?? "").toLowerCase()}`,
  message: { error: { code: "TOO_MANY_REQUESTS", message: "Too many login attempts. Try again later." } },
});

// Student "track my request" lookup — public, unauthenticated, and uses
// enrollment_no + roll_no + dob as a credential, so it needs its own strict
// limiter to prevent enumeration/brute forcing of student identities.
export const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  store,
  message: { error: { code: "TOO_MANY_REQUESTS", message: "Too many lookup attempts. Try again later." } },
});

// New request submissions — public. Prevents spam/DoS via mass junk requests.
export const submitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store,
  message: { error: { code: "TOO_MANY_REQUESTS", message: "Too many submissions from this network. Try again later." } },
});

// ---------------------------------------------------------------------------
// NEW — student login (answer-sheet copy / challenge evaluation)
// ---------------------------------------------------------------------------

function studentKey(req: import("express").Request) {
  return `${req.ip}:${String(req.body?.enrollment_no ?? "").trim().toLowerCase()}`;
}

// OTP sends cost money and can be abused to spam a student's phone. The
// service also enforces 1 per minute and 5 per hour per student.
export const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  store,
  keyGenerator: studentKey,
  message: { error: { code: "TOO_MANY_REQUESTS", message: "Too many OTP requests. Try again later." } },
});

// OTP / date-of-birth verification attempts.
export const studentLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store,
  keyGenerator: studentKey,
  message: { error: { code: "TOO_MANY_REQUESTS", message: "Too many login attempts. Try again later." } },
});
