import type { Request, Response } from "express";
import path from "node:path";
import fs from "node:fs";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiError } from "../../utils/apiError";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { audit } from "../audit/audit.service";
import { canViewRequestDocuments } from "../requests/requests.service";

export const downloadCertificate = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const trackingCode = String(req.query.tracking_code ?? "").trim().toUpperCase();
  const dob = String(req.query.dob ?? "").trim();
  if (!trackingCode || !dob) throw ApiError.badRequest("Tracking code and date of birth are required.");

  const r = await prisma.degreeRequest.findUnique({ where: { id } });
  if (!r || r.deletedAt) throw ApiError.notFound("Request not found");
  // Tracking code alone is not enough to download someone's certificate.
  const dobOk = !Number.isNaN(Date.parse(dob)) && new Date(dob).toISOString().slice(0, 10) === r.dob.toISOString().slice(0, 10);
  if (r.trackingCode !== trackingCode || !dobOk) {
    await audit(req, "login_failed", { entity: "DegreeRequest", entityId: r.id, meta: { reason: "certificate_download_mismatch" } });
    throw ApiError.forbidden("Tracking code and date of birth do not match this request.");
  }
  if (r.status !== "approved" || !r.certificateFilePath) {
    throw ApiError.notFound("No certificate is available for this request yet.");
  }

  const certDir = path.resolve(env.CERTIFICATE_DIR);
  const absPath = path.resolve(certDir, path.basename(r.certificateFilePath));
  if (!absPath.startsWith(certDir + path.sep)) throw ApiError.forbidden();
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
    include: { request: { select: { id: true, departmentCode: true, stages: true, currentStage: true, deletedAt: true } } },
  });
  if (!doc || doc.request.deletedAt) throw ApiError.notFound("Document not found");

  if (!canViewRequestDocuments(req.user!, doc.request)) {
    throw ApiError.forbidden("You do not have access to this request's documents.");
  }

  const baseDir = path.resolve(env.UPLOAD_DIR);
  const absPath = path.resolve(baseDir, path.basename(doc.storedPath));
  if (!absPath.startsWith(baseDir + path.sep)) throw ApiError.forbidden();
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