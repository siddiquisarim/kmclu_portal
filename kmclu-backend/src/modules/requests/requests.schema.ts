import { z } from "zod";
import { DOC_TYPES } from "../catalog/catalog.data";

// Loose-but-safe patterns — real enrollment/roll formats vary by
// institution era, so we validate shape/length, not an exact regex.
const idField = z.string().trim().min(2).max(40);

export const createRequestSchema = z.object({
  service_code: z.string().trim().min(1).max(60),
  course_code: z.string().trim().min(1).max(60),
  enrollment_no: idField,
  roll_no: idField,
  dob: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date of birth"),
  full_name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .regex(/^[+0-9 ()-]{7,20}$/, "Invalid phone number")
    .optional()
    .or(z.literal("")),
  hostel_resident: z.coerce.boolean().optional(),
  semesters: z.coerce.number().int().min(1).max(12).optional(),
  doc_types: z.string().optional()
  // doc_type for each uploaded file, in the same order the files arrive
  // (multer field name "documents", body field "doc_types" is a JSON
  // array or repeated form fields — parsed in the controller).
});

export const trackSchema = z
  .object({
    tracking_code: z.string().trim().min(4).max(20).optional(),
    enrollment_no: idField.optional(),
    roll_no: idField.optional(),
    dob: z.string().optional(),
  })
  .refine(
    (v) => !!v.tracking_code || (!!v.enrollment_no && !!v.roll_no && !!v.dob),
    "Provide a tracking code, or enrollment number + roll number + date of birth",
  );

export const docTypeEnum = z.enum(DOC_TYPES);

export const requestIdParam = z.object({ id: z.string().uuid() });

const certText = z.string().trim().max(120);

/** Values the COE fills in for a server-rendered certificate. serial_no is issued by the server. */
export const certValuesSchema = z
  .object({
    father_name: certText.optional(),
    semester: certText.optional(),
    session: certText.optional(),
    division: certText.optional(),
    academic_year: certText.optional(),
    fee_amount: z.string().trim().regex(/^[0-9,]{1,10}$/, "Fee must be a number").optional().or(z.literal("")),
    issue_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").optional().or(z.literal("")),
  })
  .strip();

export const actionSchema = z.object({
  action: z.enum(["approve", "deny"]),
  reason: z.string().trim().max(300).optional(),
  // Multipart uploads send this as a JSON string; JSON requests send an object.
  cert_values: z
    .preprocess((v) => {
      if (typeof v !== "string") return v;
      try {
        return JSON.parse(v);
      } catch {
        return v;
      }
    }, certValuesSchema)
    .optional(),
});

export const markPaidSchema = z.object({
  reference: z.string().trim().max(120).optional(),
  tracking_code: z.string().trim().min(4).max(20),
});

export const adminPatchSchema = z.object({
  full_name: z.string().trim().min(2).max(150).optional(),
  enrollment_no: idField.optional(),
  roll_no: idField.optional(),
  dob: z.string().optional(),
  email: z.string().trim().email().max(200).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  fee: z.coerce.number().int().min(0).max(1_000_000).optional(),
  status: z.enum(["pending", "approved", "denied"]).optional(),
  current_stage: z.enum(["hod", "library", "proctor", "payment", "finance", "hostel", "coe", "done"]).optional(),
  denied_stage: z.enum(["hod", "library", "proctor", "payment", "finance", "hostel", "coe"]).nullable().optional(),
  denial_reason: z.string().trim().max(300).nullable().optional(),
});

export const adminStageSchema = z.object({
  stage: z.enum(["hod", "library", "proctor", "payment", "finance", "hostel", "coe", "done"]),
});

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["pending", "approved", "denied"]).optional(),
  q: z.string().trim().max(150).optional(),
});
