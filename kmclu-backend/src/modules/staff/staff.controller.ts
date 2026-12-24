import type { Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { env } from "../../config/env";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiError } from "../../utils/apiError";
import { verifyMagicBytes } from "../../middleware/upload";
import * as requestsService from "../requests/requests.service";
import * as certificateService from "../certificates/certificate.service";
import type { CertValues } from "../certificates/certificate.templates";
import { toStaffRequest } from "../requests/requests.mapper";
import type { StageCode } from "../catalog/catalog.data";

function roleToStage(req: Request): StageCode {
  const role = req.user!.role;
  if (role === "admin") throw ApiError.badRequest("Admins act through /api/admin, not /api/staff.");
  return role as StageCode;
}

export const queue = asyncHandler(async (req: Request, res: Response) => {
  const stage = roleToStage(req);
  const page = Number(req.query.page ?? 1);
  const pageSize = Math.min(Number(req.query.pageSize ?? 20), 100);

  const result =
    stage === "hod"
      ? await requestsService.listForHod(req.user!.department ?? "__none__", page, pageSize)
      : await requestsService.listByStage(stage, page, pageSize);

  res.json({ data: result.items.map(toStaffRequest), meta: { total: result.total, page: result.page, pageSize: result.pageSize } });
});

export const act = asyncHandler(async (req: Request, res: Response) => {
  const stage = roleToStage(req);
  const { id } = req.params;
  const { action, reason, cert_values } = req.body as {
    action: "approve" | "deny";
    reason?: string;
    cert_values?: CertValues;
  };

  let certificate: { name: string; storedPath: string } | undefined;
  let createdPath: string | undefined; // file to remove if the approval fails
  const file = req.file as Express.Multer.File | undefined;
  if (file) {
    if (!verifyMagicBytes(file.path, file.mimetype)) {
      fs.rm(file.path, { force: true }, () => void 0);
      throw ApiError.badRequest("Uploaded file does not match its declared type.");
    }
    certificate = { name: file.originalname.slice(0, 200), storedPath: file.filename }; // stored under CERTIFICATE_DIR (see uploadCertificate middleware)
    createdPath = file.path;
  } else if (stage === "coe" && action === "approve" && cert_values) {
    // No upload: the server renders, stamps and signs the certificate itself.
    const generated = await certificateService.generateForRequest(req, id, cert_values);
    certificate = { name: generated.name, storedPath: generated.storedPath };
    createdPath = path.join(path.resolve(env.CERTIFICATE_DIR), generated.storedPath);
  }

  try {
    const updated = await requestsService.actOn(req, id, stage, action, reason, certificate);
    res.json({ data: { id: updated.id, status: updated.status, current_stage: updated.currentStage } });
  } catch (err) {
    if (createdPath) fs.rm(createdPath, { force: true }, () => void 0);
    throw err;
  }
});
