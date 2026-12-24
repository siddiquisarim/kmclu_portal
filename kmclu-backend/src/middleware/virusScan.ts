import fs from "node:fs";
import net from "node:net";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { ApiError } from "../utils/apiError";
import { audit } from "../modules/audit/audit.service";

/**
 * Streams a file to clamd (INSTREAM) and returns the scan result.
 * Fails CLOSED: if the scanner is unreachable the upload is rejected.
 */
export function clamScan(filePath: string): Promise<{ clean: boolean; signature?: string }> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: env.CLAMAV_HOST, port: env.CLAMAV_PORT });
    let reply = "";
    socket.setTimeout(30_000, () => socket.destroy(new Error("clamd timeout")));
    socket.on("error", reject);
    socket.on("data", (d) => (reply += d.toString("utf8")));
    socket.on("end", () => {
      const text = reply.replace(/\0/g, "").trim(); // "stream: OK" or "stream: Eicar-Test-Signature FOUND"
      if (/:\s*OK$/.test(text)) return resolve({ clean: true });
      const found = text.match(/:\s*(.+)\s+FOUND$/);
      if (found) return resolve({ clean: false, signature: found[1] });
      reject(new Error(`Unexpected clamd reply: ${text.slice(0, 200)}`));
    });
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const stream = fs.createReadStream(filePath, { highWaterMark: 64 * 1024 });
      stream.on("data", (chunk) => {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(buf.length, 0);
        socket.write(size);
        socket.write(buf);
      });
      stream.on("end", () => socket.write(Buffer.alloc(4))); // zero-length chunk = end of stream
      stream.on("error", (e) => socket.destroy(e));
    });
  });
}

function filesOf(req: Request): Express.Multer.File[] {
  if (req.file) return [req.file];
  if (Array.isArray(req.files)) return req.files;
  if (req.files && typeof req.files === "object") return Object.values(req.files).flat();
  return [];
}

/** Use right after a multer disk-storage middleware. Deletes all files of the request if any is infected. */
export async function scanUploads(req: Request, _res: Response, next: NextFunction) {
  if (!env.CLAMAV_ENABLED) return next();
  const files = filesOf(req).filter((f) => f.path);
  const removeAll = () => files.forEach((f) => fs.rm(f.path, { force: true }, () => void 0));
  try {
    for (const f of files) {
      const result = await clamScan(f.path);
      if (!result.clean) {
        removeAll();
        await audit(req, "upload_virus_detected", { meta: { file: f.originalname.slice(0, 200), signature: result.signature ?? null } });
        return next(new ApiError(400, "VIRUS_DETECTED", `"${f.originalname}" was blocked by the virus scanner.`));
      }
    }
    next();
  } catch (err) {
    removeAll();
    logger.error({ err }, "Virus scan failed");
    next(new ApiError(503, "SCAN_UNAVAILABLE", "File scanning is temporarily unavailable. Please try again shortly."));
  }
}
