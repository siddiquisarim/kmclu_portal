// Certificate fields the COE fills in. The PDF itself is rendered, stamped
// with the COE signature and digitally signed on the server
// (kmclu-backend/src/modules/certificates). This list must match the
// backend's CERT_FIELDS in certificate.templates.ts.

import type { ServiceCode } from "@/lib/store";

export type CertField =
  | "father_name"
  | "semester"
  | "session"
  | "division"
  | "academic_year"
  | "fee_amount"
  | "serial_no"
  | "issue_date";

// Which services have a printable template, and what the COE must fill in.
export const CERT_FIELDS: Partial<Record<ServiceCode, CertField[]>> = {
  character_certificate: ["serial_no", "issue_date", "father_name", "semester", "session"],
  transfer_certificate: ["serial_no", "issue_date", "father_name", "semester", "session"],
  diploma_certificate: ["serial_no", "issue_date", "father_name", "session", "division"],
  provisional_degree: ["serial_no", "issue_date", "father_name", "academic_year", "division"],
  bonafide: ["serial_no", "issue_date", "father_name", "semester", "session", "fee_amount"],
  medium_certificate: ["serial_no", "issue_date", "father_name", "academic_year"],
};

export function hasTemplate(code: string): code is ServiceCode {
  return Boolean(CERT_FIELDS[code as ServiceCode]);
}

export type CertValues = Partial<Record<CertField, string>>;
