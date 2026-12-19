import crypto from "node:crypto";
import { customAlphabet } from "nanoid";

// Unambiguous alphabet (no 0/O/1/I) for tracking codes students will type
// back in on the /track page.
const trackingAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const nanoidTracking = customAlphabet(trackingAlphabet, 8);

export function generateTrackingCode(): string {
  return `KM-${nanoidTracking()}`;
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function randomToken(bytes = 48): string {
  return crypto.randomBytes(bytes).toString("hex");
}

// Constant-time compare for tokens/hashes read from the DB vs. user input.
export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
