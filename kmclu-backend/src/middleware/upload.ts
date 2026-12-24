import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer, { type FileFilterCallback } from "multer";
import type { Request } from "express";
import { env } from "../config/env";
import { ApiError } from "../utils/apiError";

// Only these are ever accepted — matches what the frontend's document
// picker actually needs (photos + scanned PDFs of marksheets/receipts).
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

const EXT_BY_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o750 });
}

ensureDir(env.UPLOAD_DIR);
ensureDir(env.CERTIFICATE_DIR);

function fileFilter(_req: Request, file: Express.Multer.File, cb: FileFilterCallback) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(new ApiError(415, "UNSUPPORTED_FILE_TYPE", "Only PDF, JPG, PNG or WEBP files are allowed."));
  }
  cb(null, true);
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.UPLOAD_DIR),
  filename: (_req, file, cb) => {
    // Never trust the client-supplied filename for the path on disk —
    // prevents path traversal and overwrite attacks. Original name is
    // preserved separately in the DB for display/download purposes only.
    const ext = EXT_BY_MIME[file.mimetype] ?? path.extname(file.originalname).slice(0, 10);
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

export const uploadDocuments = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 10,
  },
});

const certificateStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.CERTIFICATE_DIR),
  filename: (_req, file, cb) => {
    const ext = EXT_BY_MIME[file.mimetype] ?? path.extname(file.originalname).slice(0, 10);
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

export const uploadCertificate = multer({
  storage: certificateStorage,
  fileFilter,
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
});

// Magic-byte sniffing — a second, server-side check that the file's actual
// content matches its declared MIME type. Multer/browsers only check the
// Content-Type header, which is trivially spoofable.
const MAGIC_BYTES: { mime: string; check: (buf: Buffer) => boolean }[] = [
  { mime: "application/pdf", check: (b) => b.subarray(0, 4).toString("ascii") === "%PDF" },
  { mime: "image/jpeg", check: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: "image/png",
    check: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: "image/webp",
    check: (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP",
  },
];

export function verifyMagicBytes(filePath: string, declaredMime: string): boolean {
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    const rule = MAGIC_BYTES.find((r) => r.mime === declaredMime);
    return rule ? rule.check(buf) : false;
  } finally {
    fs.closeSync(fd);
  }
}

export function sha256File(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}


const CSV_MIME_TYPES = new Set([
  "text/csv", "application/csv", "application/vnd.ms-excel", "text/plain", "application/octet-stream",
]);

export const uploadRosterCsv = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const looksLikeCsv = CSV_MIME_TYPES.has(file.mimetype) || file.originalname.toLowerCase().endsWith(".csv");
    if (!looksLikeCsv) return cb(new ApiError(415, "UNSUPPORTED_FILE_TYPE", "Please upload a .csv file."));
    cb(null, true);
  },
});

// ---------------------------------------------------------------------------
// NEW — scanned answer sheets (staff upload). PDF/JPG/PNG only: the student
// download is re-rendered as a watermarked PDF, and pdf-lib cannot embed WEBP.
// ---------------------------------------------------------------------------

const SCAN_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);

ensureDir(env.EVAL_SCAN_DIR);

export const uploadEvaluationScan = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, env.EVAL_SCAN_DIR),
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${EXT_BY_MIME[file.mimetype] ?? ".bin"}`),
  }),
  fileFilter: (_req, file, cb) => {
    if (!SCAN_MIME_TYPES.has(file.mimetype)) {
      return cb(new ApiError(415, "UNSUPPORTED_FILE_TYPE", "Scanned answer sheet must be a PDF, JPG or PNG."));
    }
    cb(null, true);
  },
  limits: { fileSize: env.EVAL_SCAN_MAX_MB * 1024 * 1024, files: 1 },
});
