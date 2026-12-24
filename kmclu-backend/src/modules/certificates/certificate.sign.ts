// Digital signature (PKCS#7, adbe.pkcs7.detached) on issued certificates.
//
// The signing key comes from a .pfx/.p12 file (CERT_SIGN_P12). Adobe Reader and
// other viewers show "Signed by ..." and flag any change made after signing.
// A self-signed test certificate shows as "validity unknown" until the
// university's CCA-issued Document Signer certificate is used.

import fs from "node:fs";
import type { PDFDocument } from "pdf-lib";
import { pdflibAddPlaceholder } from "@signpdf/placeholder-pdf-lib";
import { P12Signer } from "@signpdf/signer-p12";
import forge from "node-forge";
import signpdf from "@signpdf/signpdf";
import { env } from "../../config/env";

// The .pfx is read once. A new P12Signer is made for every document: the
// library consumes its key buffer while signing, so one instance signs only once.
let p12Bytes: Buffer | null | undefined;

function getSigner(): P12Signer | null {
  if (p12Bytes === undefined) p12Bytes = env.CERT_SIGN_P12 ? fs.readFileSync(env.CERT_SIGN_P12) : null;
  if (!p12Bytes) return null;
  return new P12Signer(p12Bytes, { passphrase: env.CERT_SIGN_P12_PASSWORD });
}

/**
 * Run at startup: confirms the signature image and the .pfx can be read and the
 * password is right, so a mistake shows up now rather than at COE approval.
 * Returns the signer's name and expiry for the startup log.
 */
export function checkCertificateSetup(): { signer: string | null; expires: Date | null } {
  if (env.CERT_SIGNATURE_IMAGE && !fs.existsSync(env.CERT_SIGNATURE_IMAGE)) {
    throw new Error(`CERT_SIGNATURE_IMAGE not found: ${env.CERT_SIGNATURE_IMAGE}`);
  }
  if (!env.CERT_SIGN_P12) return { signer: null, expires: null };
  if (!fs.existsSync(env.CERT_SIGN_P12)) throw new Error(`CERT_SIGN_P12 not found: ${env.CERT_SIGN_P12}`);
  const der = fs.readFileSync(env.CERT_SIGN_P12).toString("binary");
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(der), env.CERT_SIGN_P12_PASSWORD);
  } catch {
    throw new Error("CERT_SIGN_P12 could not be opened: wrong CERT_SIGN_P12_PASSWORD, or not a .pfx/.p12 file.");
  }
  const keys = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? [];
  const certs = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
  if (keys.length === 0) throw new Error("CERT_SIGN_P12 has no private key. Export the certificate WITH its private key.");
  const cert = certs[0]?.cert;
  if (!cert) throw new Error("CERT_SIGN_P12 has no certificate.");
  if (cert.validity.notAfter < new Date()) throw new Error(`The signing certificate expired on ${cert.validity.notAfter.toISOString().slice(0, 10)}.`);
  const cn = cert.subject.getField("CN")?.value ?? "unknown";
  return { signer: String(cn), expires: cert.validity.notAfter };
}

export function signingConfigured() {
  return Boolean(env.CERT_SIGN_P12);
}

/** Saves the PDF and, when a signing certificate is configured, signs it. */
export async function saveAndSign(pdf: PDFDocument): Promise<{ bytes: Buffer; signed: boolean }> {
  const s = getSigner();
  if (!s) {
    if (env.CERT_SIGN_REQUIRED) throw new Error("Certificate signing is required but no signing certificate is configured.");
    return { bytes: Buffer.from(await pdf.save()), signed: false };
  }
  pdflibAddPlaceholder({
    pdfDoc: pdf,
    reason: env.CERT_SIGN_REASON,
    contactInfo: env.CERT_SIGN_CONTACT,
    name: env.CERT_SIGN_NAME,
    location: env.CERT_SIGN_LOCATION,
    signatureLength: 16384,
    appName: "KMCLU portal",
  });
  const unsigned = Buffer.from(await pdf.save({ useObjectStreams: false }));
  const bytes = await signpdf.sign(unsigned, s);
  return { bytes, signed: true };
}
