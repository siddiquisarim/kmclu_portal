import type { Request, Response } from "express";
import path from "node:path";
import fs from "node:fs";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiError } from "../../utils/apiError";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { audit } from "../audit/audit.service";

export const downloadCertificate = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const trackingCode = String(req.query.tracking_code ?? "").trim().toUpperCase();
  if (!trackingCode) throw ApiError.badRequest("tracking_code query parameter is required.");

  const r = await prisma.degreeRequest.findUnique({ where: { id } });
  if (!r) throw ApiError.notFound("Request not found");
  if (r.trackingCode !== trackingCode) throw ApiError.forbidden("Tracking code does not match this request.");
  if (r.status !== "approved" || !r.certificateFilePath) {
    throw ApiError.notFound("No certificate is available for this request yet.");
  }

  const absPath = path.join(path.resolve(env.CERTIFICATE_DIR), r.certificateFilePath);
  if (!absPath.startsWith(path.resolve(env.CERTIFICATE_DIR))) throw ApiError.forbidden();
  if (!fs.existsSync(absPath)) throw ApiError.notFound("Certificate file missing on server.");

  await audit(req, "certificate_downloaded", { entity: "DegreeRequest", entityId: r.id });

  const displayName = r.certificateName ?? `${r.serviceCode}-${r.trackingCode}${path.extname(absPath)}`;
  res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(displayName)}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(absPath);
});

export const downloadAttachedDocument = asyncHandler(async (req: Request, res: Response) => {
  const { requestId, docId } = req.params;

  const doc = await prisma.attachedDocument.findFirst({
    where: { id: docId, requestId },
    include: { request: { select: { id: true, departmentCode: true } } },
  });
  if (!doc) throw ApiError.notFound("Document not found");

  // HODs may only view documents belonging to their own department's requests
  if (req.user?.role === "hod" && req.user.department !== doc.request.departmentCode) {
    throw ApiError.forbidden("You do not have access to this department's documents.");
  }

  const baseDir = path.resolve(env.UPLOAD_DIR);
  const absPath = path.resolve(baseDir, path.basename(doc.storedPath));
  if (!absPath.startsWith(baseDir)) throw ApiError.forbidden();
  if (!fs.existsSync(absPath)) throw ApiError.notFound("Document file missing on server.");

  await audit(req, "document_downloaded", {
    entity: "AttachedDocument",
    entityId: doc.id,
    meta: { requestId, docType: doc.docType },
  });

  res.setHeader("Content-Type", doc.mimeType || "application/octet-stream");
  res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(doc.originalName)}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(absPath);
});