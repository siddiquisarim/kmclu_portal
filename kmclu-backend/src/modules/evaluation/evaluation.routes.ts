import { Router, type Request, type Response } from "express";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import { requireAdmin, requireRoleOrAdmin } from "../../middleware/rbac";
import { validate } from "../../middleware/validate";
import { uploadEvaluationScan, uploadRosterCsv } from "../../middleware/upload";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiError } from "../../utils/apiError";
import { requireStudent } from "../student-auth/studentAuth.middleware";
import { scanUploads } from "../../middleware/virusScan";
import * as service from "./evaluation.service";
import { evaluationSettingsPatchSchema, getEvaluationSettings, updateEvaluationSettings } from "./evaluation.settings";
import { applyCopySchema, exportQuery, idParam, papersQuery, rejectSchema, staffQueueQuery } from "./evaluation.schema";

// =============================================================================
// Student routes — mounted at /api/evaluation
// =============================================================================

export const evaluationStudentRouter = Router();

// Public: lets the home page decide whether to show the service at all.
evaluationStudentRouter.get(
  "/config",
  asyncHandler(async (_req: Request, res: Response) => {
    res.set("Cache-Control", "no-store");
    res.json({ data: await service.getPublicConfig() });
  }),
);

evaluationStudentRouter.get(
  "/papers",
  requireStudent,
  asyncHandler(async (req: Request, res: Response) => {
    res.json({ data: await service.listEligiblePapers(req.student!.sub) });
  }),
);

evaluationStudentRouter.get(
  "/my",
  requireStudent,
  asyncHandler(async (req: Request, res: Response) => {
    res.json({ data: await service.listMyRequests(req.student!.sub) });
  }),
);

evaluationStudentRouter.post(
  "/copy",
  requireStudent,
  requireCsrf,
  validate({ body: applyCopySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    res.status(201).json({ data: await service.createCopyRequest(req, req.student!.sub, req.body.paper_id) });
  }),
);

evaluationStudentRouter.post(
  "/:id/challenge",
  requireStudent,
  requireCsrf,
  validate({ params: idParam }),
  asyncHandler(async (req: Request, res: Response) => {
    res.status(201).json({ data: await service.createChallenge(req, req.student!.sub, req.params.id) });
  }),
);

evaluationStudentRouter.post(
  "/:id/pay",
  requireStudent,
  requireCsrf,
  validate({ params: idParam }),
  asyncHandler(async (req: Request, res: Response) => {
    res.json({ data: await service.initiatePayment(req, req.student!.sub, req.params.id) });
  }),
);

evaluationStudentRouter.get(
  "/:id/receipt",
  requireStudent,
  validate({ params: idParam }),
  asyncHandler(async (req: Request, res: Response) => {
    const { pdf, filename } = await service.studentReceipt(req, req.student!.sub, req.params.id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(pdf);
  }),
);

evaluationStudentRouter.get(
  "/:id/copy",
  requireStudent,
  validate({ params: idParam }),
  asyncHandler(async (req: Request, res: Response) => {
    const { pdf, filename } = await service.studentDownloadCopy(req, req.student!.sub, req.params.id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(filename)}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(pdf);
  }),
);

// =============================================================================
// Staff routes (COE + admin) — mounted at /api/evaluation/staff
// =============================================================================

export const evaluationStaffRouter = Router();
evaluationStaffRouter.use(requireAuth, requireRoleOrAdmin("coe"));

evaluationStaffRouter.get(
  "/queue",
  validate({ query: staffQueueQuery }),
  asyncHandler(async (req: Request, res: Response) => {
    const { status, type, q, page, pageSize } = req.query as unknown as {
      status?: Parameters<typeof service.listQueue>[0]["status"];
      type?: Parameters<typeof service.listQueue>[0]["type"];
      q?: string;
      page: number;
      pageSize: number;
    };
    const result = await service.listQueue({ status, type, q }, page, pageSize);
    res.json({ data: result.items, meta: { total: result.total, page: result.page, pageSize: result.pageSize } });
  }),
);

evaluationStaffRouter.post(
  "/:id/confirm",
  requireCsrf,
  validate({ params: idParam }),
  asyncHandler(async (req: Request, res: Response) => {
    res.json({ data: await service.confirm(req, req.params.id) });
  }),
);

evaluationStaffRouter.post(
  "/:id/scan",
  requireCsrf,
  uploadEvaluationScan.single("scan"),
  scanUploads,
  validate({ params: idParam }),
  asyncHandler(async (req: Request, res: Response) => {
    const file = req.file as Express.Multer.File | undefined;
    if (!file) throw ApiError.badRequest("Please attach the scanned answer sheet.");
    res.json({ data: await service.uploadScan(req, req.params.id, file) });
  }),
);

evaluationStaffRouter.post(
  "/:id/reject",
  requireCsrf,
  validate({ params: idParam, body: rejectSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    res.json({ data: await service.reject(req, req.params.id, req.body.reason) });
  }),
);

evaluationStaffRouter.get(
  "/:id/scan",
  validate({ params: idParam }),
  asyncHandler(async (req: Request, res: Response) => {
    const { absPath, mimeType, name } = await service.staffViewScan(req, req.params.id);
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(name)}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.sendFile(absPath);
  }),
);

// =============================================================================
// Admin routes — mounted at /api/evaluation/admin
// =============================================================================

export const evaluationAdminRouter = Router();
evaluationAdminRouter.use(requireAuth, requireAdmin);

evaluationAdminRouter.get(
  "/settings",
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({ data: await getEvaluationSettings() });
  }),
);

evaluationAdminRouter.patch(
  "/settings",
  requireCsrf,
  validate({ body: evaluationSettingsPatchSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    res.json({ data: await updateEvaluationSettings(req, req.body) });
  }),
);

evaluationAdminRouter.post(
  "/papers/import",
  requireCsrf,
  uploadRosterCsv.single("file"),
  asyncHandler(async (req: Request, res: Response) => {
    const file = req.file as Express.Multer.File | undefined;
    if (!file) throw ApiError.badRequest("Please attach a .csv file.");
    res.json({ data: await service.importPapers(req, file.buffer) });
  }),
);

evaluationAdminRouter.get(
  "/papers",
  validate({ query: papersQuery }),
  asyncHandler(async (req: Request, res: Response) => {
    const { q, page, pageSize } = req.query as unknown as { q?: string; page: number; pageSize: number };
    const result = await service.listPapers(q, page, pageSize);
    res.json({ data: result.items, meta: { total: result.total, page: result.page, pageSize: result.pageSize } });
  }),
);

evaluationAdminRouter.get(
  "/challenges/export",
  validate({ query: exportQuery }),
  asyncHandler(async (req: Request, res: Response) => {
    const { from, to } = req.query as { from?: string; to?: string };
    const csv = await service.exportConfirmedChallenges(req, from, to);
    const filename = `kmclu-confirmed-challenges-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send("\uFEFF" + csv); // BOM so Excel opens Hindi names correctly
  }),
);

evaluationAdminRouter.get(
  "/report",
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({ data: await service.report() });
  }),
);
