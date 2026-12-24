// Renders one sample of every certificate type with the settings in .env
// (signature image + signing certificate), so you can check them before going live.
//
//   npm run cert:sample            -> ./storage/samples/*.pdf

import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env";
import { CERT_FIELDS, loadSignatureImage, renderCertificate } from "../modules/certificates/certificate.templates";
import { saveAndSign } from "../modules/certificates/certificate.sign";

async function main() {
  const dir = path.resolve("storage/samples");
  fs.mkdirSync(dir, { recursive: true });
  const signatureImage = loadSignatureImage(env.CERT_SIGNATURE_IMAGE);
  if (!signatureImage) console.warn("CERT_SIGNATURE_IMAGE is not set: samples will have no signature image.");
  for (const service of Object.keys(CERT_FIELDS)) {
    const pdf = await renderCertificate(
      { service_code: service, full_name: "Sample Student", enrollment_no: "SAMPLE0001", roll_no: "0001", course_name: "Bachelor of Arts (English)" },
      { father_name: "Sample Father", semester: "6th", session: "2023-2026", division: "First Division", academic_year: "2026", fee_amount: "10,000", serial_no: "KMCLU/SAMPLE/2026/000000", issue_date: new Date().toISOString().slice(0, 10) },
      { verifyUrl: "https://example.invalid/verify/SAMPLE", signatureImage, signerName: env.CERT_SIGNER_NAME },
    );
    const out = await saveAndSign(pdf);
    const file = path.join(dir, `${service}.pdf`);
    fs.writeFileSync(file, out.bytes);
    console.log(`${out.signed ? "signed  " : "UNSIGNED"}  ${file}`);
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
