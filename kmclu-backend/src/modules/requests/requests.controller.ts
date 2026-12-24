import type { Request, Response } from "express";
import path from "node:path";
import fs from "node:fs";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiError } from "../../utils/apiError";
import { verifyMagicBytes, sha256File } from "../../middleware/upload";
import { docTypeEnum } from "./requests.schema";
import * as requestsService from "./requests.service";
import { toPublicRequest } from "./requests.mapper";
import { env } from "../../config/env";
import { audit } from "../audit/audit.service";



export const create = asyncHandler(async (req: Request, res: Response) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  let docTypes: string[];
const raw = req.body.doc_types;
if (typeof raw === "string") {
  try {
    const parsed = JSON.parse(raw);
    docTypes = Array.isArray(parsed) ? parsed.map(String) : [String(raw)];
  } catch {
    docTypes = [raw];
  }
} else if (Array.isArray(raw)) {
  docTypes = raw.map(String);
} else {
  docTypes = [];
}

  if (files.length !== docTypes.length) {
    cleanupFiles(files);
    throw ApiError.badRequest("Each uploaded file must have a matching doc_type entry.");
  }

  const documents = files.map((f, i) => {
    const parsed = docTypeEnum.safeParse(docTypes[i]);
    if (!parsed.success) {
      cleanupFiles(files);
      throw ApiError.badRequest(`Invalid document type: ${docTypes[i]}`);
    }
    if (!verifyMagicBytes(f.path, f.mimetype)) {
      cleanupFiles(files);
      throw ApiError.badRequest(`File "${f.originalname}" does not match its declared type.`);
    }
    return {
      docType: parsed.data,
      originalName: f.originalname.slice(0, 200),
      storedPath: f.filename,
      mimeType: f.mimetype,
      sizeBytes: f.size,
      checksum: sha256File(f.path),
    };
  });

  try {
    const created = await requestsService.createRequest(req, req.body, documents);
    res.status(201).json({
      data: {
        id: created.id,
        tracking_code: created.trackingCode,
        status: created.status,
        current_stage: created.currentStage,
      },
    });
  } catch (err) {
    cleanupFiles(files);
    throw err;
  }
});

function cleanupFiles(files: Express.Multer.File[]) {
  for (const f of files) {
    fs.rm(f.path, { force: true }, () => void 0);
  }
}

export const issueSerial = asyncHandler(async (req: Request, res: Response) => {
  res.json({ data: await requestsService.issueCertificateSerial(req, req.params.id) });
});

export const verifyCertificate = asyncHandler(async (req: Request, res: Response) => {
  res.set("Cache-Control", "no-store");
  res.json({ data: await requestsService.verifyCertificate(req, String(req.params.code ?? "")) });
});

export const track = asyncHandler(async (req: Request, res: Response) => {
  const results = await requestsService.findByTrackingOrCredentials(req.query as any);
  res.json({ data: results.map(toPublicRequest) });
});

// export const pay = asyncHandler(async (req: Request, res: Response) => {
//   const { id } = req.params;
//   const { tracking_code, reference } = req.body as { tracking_code?: string; reference?: string };
//   if (!tracking_code) throw ApiError.badRequest("tracking_code is required to confirm payment.");
//   const r = await requestsService.findById(id);
//   if (r.trackingCode !== tracking_code.trim().toUpperCase()) {
//     throw ApiError.forbidden("Tracking code does not match this request.");
//   }
//   const updated = await requestsService.markPaid(req, id, reference);
//   res.json({ data: { id: updated.id, current_stage: updated.currentStage } });
// });

export const downloadUploadedDoc = asyncHandler(async (req: Request, res: Response) => {
  const { id, docId } = req.params;
  const r = await requestsService.findById(id);
  const doc = r.documents.find((d: { id: string }) => d.id === docId);
  if (!doc) throw ApiError.notFound("Document not found");

  // Least privilege: only roles on this request's route, once it has reached them.
  if (!requestsService.canViewRequestDocuments(req.user!, r)) {
    throw ApiError.forbidden("You do not have access to this request's documents.");
  }

  const baseDir = path.resolve(env.UPLOAD_DIR);
  const absPath = path.resolve(baseDir, path.basename(doc.storedPath));
  if (!absPath.startsWith(baseDir + path.sep)) throw ApiError.forbidden();
  if (!fs.existsSync(absPath)) throw ApiError.notFound("File missing on server");

  await audit(req, "document_downloaded", { entity: "AttachedDocument", entityId: doc.id, meta: { requestId: r.id, docType: doc.docType } });

  res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(doc.originalName)}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.type(doc.mimeType).sendFile(absPath);
});
