import rateLimit, { type Store } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { isProd } from "../config/env";
import { logger } from "../config/logger";
import { redis } from "../lib/kv";

let store: Store | undefined;

if (redis) {
  // Shares the single Redis connection from lib/kv.ts. Until it is ready,
  // rate limiting degrades to in-memory per-process (still functional).
  store = new RedisStore({
    sendCommand: (...args: string[]) => redis!.sendCommand(args),
    prefix: "kmclu:rl:",
  });
} else if (isProd) {
  logger.warn(
    "REDIS_URL not set — rate limiting and CAPTCHA are per-process only. " +
      "Fine for a single Node instance, but REQUIRED if you run PM2 cluster mode or more than one server.",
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
