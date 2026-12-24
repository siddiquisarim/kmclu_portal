import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiError } from "../../utils/apiError";
import * as requestsService from "../requests/requests.service";
import { toStaffRequest } from "../requests/requests.mapper";
import * as adminService from "./admin.service";
import { prisma } from "../../lib/prisma";

// ---- Requests ----

export const listRequests = asyncHandler(async (req: Request, res: Response) => {
  const { page, pageSize, status, q } = req.query as any;
  const result = await requestsService.listAll({ status, q }, page, pageSize);
  res.json({ data: result.items.map(toStaffRequest), meta: { total: result.total, page: result.page, pageSize: result.pageSize } });
});

export const getRequest = asyncHandler(async (req: Request, res: Response) => {
  const r = await requestsService.findById(req.params.id, { includeDeleted: true });
  res.json({ data: toStaffRequest(r) });
});

export const updateRequest = asyncHandler(async (req: Request, res: Response) => {
  const updated = await requestsService.adminUpdate(req, req.params.id, req.body);
  res.json({ data: toStaffRequest(updated) });
});

export const setStage = asyncHandler(async (req: Request, res: Response) => {
  const updated = await requestsService.adminSetStage(req, req.params.id, req.body.stage);
  res.json({ data: toStaffRequest(updated) });
});

export const uploadCertificate = asyncHandler(async (req: Request, res: Response) => {
  const file = req.file as Express.Multer.File | undefined;
  if (!file) throw ApiError.badRequest("No file uploaded.");
  const updated = await requestsService.adminAttachCertificate(req, req.params.id, {
    name: file.originalname.slice(0, 200),
    storedPath: file.filename,
  });
  res.json({ data: toStaffRequest(updated) });
});

export const deleteRequestHandler = asyncHandler(async (req: Request, res: Response) => {
  const reason = typeof req.query.reason === "string" ? req.query.reason : (req.body?.reason as string | undefined);
  await requestsService.deleteRequest(req, req.params.id, reason);
  res.status(204).send();
});

export const stats = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ data: await requestsService.stats() });
});

// ---- Users ----

function toPublicUser(u: any) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    department: u.departmentCode ?? null,
    active: u.active,
    created_at: u.createdAt,
    last_login_at: u.lastLoginAt,
    totp_enabled: u.totpEnabled ?? false,
  };
}

export const listUsers = asyncHandler(async (_req: Request, res: Response) => {
  const users = await adminService.listUsers();
  res.json({ data: users.map(toPublicUser) });
});

export const createUser = asyncHandler(async (req: Request, res: Response) => {
  const { department, ...rest } = req.body;
  const user = await adminService.createUser(req, { ...rest, department: department || undefined });
  res.status(201).json({ data: toPublicUser(user) });
});

export const updateUser = asyncHandler(async (req: Request, res: Response) => {
  const { department, ...rest } = req.body;
  const user = await adminService.updateUser(req, req.params.id, {
    ...rest,
    department: department === undefined ? undefined : department || null,
  });
  res.json({ data: toPublicUser(user) });
});

export const deleteUser = asyncHandler(async (req: Request, res: Response) => {
  await adminService.deleteUser(req, req.params.id);
  res.status(204).send();
});

// ---- Audit log (read-only, paginated) ----

// Superseded by /api/admin/audit-logs (filters, IST CSV export, chain check). Kept for the existing admin screen.
export const auditLog = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 50)));
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.count(),
  ]);
  res.json({ data: items.map((i) => ({ ...i, seq: i.seq.toString() })), meta: { total, page, pageSize } });
});
