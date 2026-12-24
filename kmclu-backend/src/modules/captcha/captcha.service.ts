import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import svgCaptcha from "svg-captcha";
import { env } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { kvSet, kvTake } from "../../lib/kv";

// Self-hosted image CAPTCHA (no Google/third-party calls — data stays in India).
// Characters are drawn as SVG paths, not text, so the answer is not in the markup.
// Challenges are stored in Redis (lib/kv.ts) so they work across PM2 cluster
// processes; each lasts 5 minutes and can be tried once.

const TTL_SECONDS = 300;
const hash = (s: string) => crypto.createHash("sha256").update(s.trim().toLowerCase()).digest("hex");

export async function newChallenge() {
  const c = svgCaptcha.create({ size: 5, noise: 3, color: false, ignoreChars: "0oO1iIlL", width: 160, height: 56 });
  const id = crypto.randomUUID();
  await kvSet(`kmclu:captcha:${id}`, hash(c.text), TTL_SECONDS);
  return { id, image: `data:image/svg+xml;base64,${Buffer.from(c.data).toString("base64")}` };
}

/** Checks and consumes a challenge (one attempt per challenge, right or wrong). */
export async function checkChallenge(id: string | undefined, answer: string | undefined): Promise<boolean> {
  if (!id || !answer || !/^[0-9a-f-]{36}$/i.test(id)) return false;
  const stored = await kvTake(`kmclu:captcha:${id}`);
  if (!stored) return false;
  return crypto.timingSafeEqual(Buffer.from(stored, "hex"), Buffer.from(hash(answer), "hex"));
}

/**
 * Requires headers X-Captcha-Id and X-Captcha-Answer. Headers (not body
 * fields) so it works for GET, JSON and multipart requests alike.
 */
export function requireCaptcha(req: Request, _res: Response, next: NextFunction) {
  if (!env.CAPTCHA_ENABLED) return next();
  checkChallenge(req.get("x-captcha-id"), req.get("x-captcha-answer"))
    .then((ok) => next(ok ? undefined : new ApiError(400, "CAPTCHA_INVALID", "The characters you entered did not match. Please try the new image.")))
    .catch(next);
}

export const captchaRouter = Router();
captchaRouter.get("/", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!env.CAPTCHA_ENABLED) return res.json({ data: { id: "disabled", image: null } });
  newChallenge()
    .then((data) => res.json({ data }))
    .catch(next);
});
