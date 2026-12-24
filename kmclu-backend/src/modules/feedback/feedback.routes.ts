import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/rbac";
import { submitLimiter } from "../../middleware/rateLimit";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { audit } from "../audit/audit.service";
import { requireCaptcha } from "../captcha/captcha.service";

// GIGW feedback form. Public submit (CAPTCHA + rate limit), admin review.
export const feedbackRouter = Router();

const submitSchema = z.object({
  name: z.string().trim().max(150).optional().or(z.literal("")),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  phone: z.string().trim().regex(/^[+0-9 ()-]{7,20}$/).optional().or(z.literal("")),
  category: z.enum(["feedback", "grievance", "accessibility", "technical", "other"]),
  message: z.string().trim().min(10).max(2000),
});

feedbackRouter.post(
  "/",
  submitLimiter,
  requireCaptcha,
  validate({ body: submitSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const b = req.body as z.infer<typeof submitSchema>;
    const row = await prisma.feedback.create({
      data: { name: b.name || null, email: b.email || null, phone: b.phone || null, category: b.category, message: b.message, ip: req.ip },
    });
    await audit(req, "feedback_submitted", { entity: "Feedback", entityId: row.id, meta: { category: b.category } });
    res.status(201).json({ data: { reference: row.id.slice(0, 8).toUpperCase() } });
  }),
);

feedbackRouter.get(
  "/",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const status = req.query.status === "closed" ? "closed" : "open";
    const items = await prisma.feedback.findMany({ where: { status }, orderBy: { createdAt: "desc" }, take: 500 });
    res.json({ data: items });
  }),
);

feedbackRouter.post(
  "/:id/close",
  requireAuth,
  requireAdmin,
  requireCsrf,
  validate({ params: z.object({ id: z.string().uuid() }) }),
  asyncHandler(async (req: Request, res: Response) => {
    const row = await prisma.feedback.update({ where: { id: req.params.id }, data: { status: "closed", closedAt: new Date(), closedById: req.user!.sub } });
    res.json({ data: row });
  }),
);
