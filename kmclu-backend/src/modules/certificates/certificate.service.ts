// Renders, signs and stores the certificate when the COE approves a request.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Request as ExpressRequest } from "express";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { ApiError } from "../../utils/apiError";
import { issueCertificateSerial } from "../requests/requests.service";
import { hasTemplate, loadSignatureImage, renderCertificate, type CertValues } from "./certificate.templates";
import { saveAndSign } from "./certificate.sign";

export { hasTemplate };

/**
 * Builds the certificate for request `id` with the values the COE filled in.
 * The serial and QR code are issued here by the server; anything the COE sent
 * as serial_no is ignored. Returns the stored file, ready for actOn().
 */
export async function generateForRequest(req: ExpressRequest, id: string, values: CertValues) {
  const r = await prisma.degreeRequest.findUnique({ where: { id } });
  if (!r || r.deletedAt) throw ApiError.notFound("Request not found");
  if (!hasTemplate(r.serviceCode)) throw ApiError.badRequest("This service has no certificate template. Please upload the document.");

  const issued = await issueCertificateSerial(req, id); // checks the request is pending at the COE stage
  const issueDate = values.issue_date || new Date().toISOString().slice(0, 10);

  let signatureImage: Buffer | undefined;
  try {
    signatureImage = loadSignatureImage(env.CERT_SIGNATURE_IMAGE);
  } catch {
    throw ApiError.internal("The COE signature image could not be read. Check CERT_SIGNATURE_IMAGE.");
  }

  const pdf = await renderCertificate(
    {
      service_code: r.serviceCode,
      full_name: r.fullName,
      enrollment_no: r.enrollmentNo,
      roll_no: r.rollNo,
      course_name: r.courseName,
    },
    { ...values, serial_no: issued.serial, issue_date: issueDate },
    { verifyUrl: issued.verify_url, signatureImage, signerName: env.CERT_SIGNER_NAME },
  );

  let out: { bytes: Buffer; signed: boolean };
  try {
    out = await saveAndSign(pdf);
  } catch (err) {
    console.error("certificate signing failed:", err);
    throw ApiError.internal("The certificate could not be digitally signed. Nothing was issued.");
  }

  const dir = path.resolve(env.CERTIFICATE_DIR);
  fs.mkdirSync(dir, { recursive: true });
  const storedPath = `${crypto.randomUUID()}.pdf`;
  fs.writeFileSync(path.join(dir, storedPath), out.bytes, { mode: 0o640 });

  return {
    name: `KMCLU-${r.serviceCode}-${r.enrollmentNo}.pdf`.replace(/[^\w.-]/g, "_"),
    storedPath,
    signed: out.signed,
  };
}
