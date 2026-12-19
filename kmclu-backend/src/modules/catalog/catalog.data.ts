// Single source of truth for the request workflow's static catalogue data.
// Used by the Prisma seed script (to populate Department/Course/Service
// tables) and by the requests module (for validation: required documents,
// stage resolution, denial-reason whitelists). Kept 1:1 with the original
// frontend's src/lib/store.ts so behaviour doesn't change during migration.

export const STAGES = ["hod", "library", "proctor", "payment", "finance", "hostel", "coe"] as const;
export type StageCode = (typeof STAGES)[number];

export const STAGE_LABEL: Record<StageCode | "done", string> = {
  hod: "Head of Department",
  library: "Library",
  proctor: "Proctor Office",
  payment: "Fee Payment",
  finance: "Finance",
  hostel: "Hostel",
  coe: "Controller of Examination",
  done: "Completed",
};

export const DEPARTMENTS = [
  { code: "cse", name: "Computer Science & Engineering" },
  { code: "ece", name: "Electronics & Communication" },
  { code: "me", name: "Mechanical Engineering" },
  { code: "ce", name: "Civil Engineering" },
  { code: "ba", name: "Business Administration" },
  { code: "sci", name: "Sciences" },
  { code: "hum", name: "Humanities" },
] as const;
export type DepartmentCode = (typeof DEPARTMENTS)[number]["code"];

export const COURSES: { code: string; name: string; dept: DepartmentCode }[] = [
  { code: "btech-cse", name: "B.Tech — Computer Science", dept: "cse" },
  { code: "btech-ece", name: "B.Tech — Electronics & Comm.", dept: "ece" },
  { code: "btech-me", name: "B.Tech — Mechanical", dept: "me" },
  { code: "btech-ce", name: "B.Tech — Civil", dept: "ce" },
  { code: "mba", name: "MBA", dept: "ba" },
  { code: "bba", name: "BBA", dept: "ba" },
  { code: "bsc-phy", name: "B.Sc — Physics", dept: "sci" },
  { code: "bsc-math", name: "B.Sc — Mathematics", dept: "sci" },
  { code: "ba-eng", name: "B.A — English", dept: "hum" },
];

export const DOC_TYPES = [
  "passport_photo",
  "marksheets_all",
  "final_sem_marksheet",
  "highschool_marksheet",
  "intermediate_marksheet",
  "marksheet_to_correct",
  "degree_copy",
  "fee_receipt",
  "fir_copy",
  "affidavit",
  "application",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export type ServiceGroup = "certificates" | "corrections";

export type ServiceDef = {
  code: string;
  name: string;
  group: ServiceGroup;
  fee: number;
  feePerSemester?: number;
  stages: StageCode[];
  optionalHostel?: boolean;
  documents: DocType[];
};

const FULL_FLOW: StageCode[] = ["hod", "library", "proctor", "payment", "finance", "coe"];

export const SERVICES: ServiceDef[] = [
  { code: "degree", name: "Degree Certificate", group: "certificates", fee: 0, stages: FULL_FLOW, documents: ["passport_photo", "final_sem_marksheet"] },
  { code: "transfer_certificate", name: "Transfer Certificate (Migration)", group: "certificates", fee: 500, stages: ["hod", "library", "proctor", "payment", "finance", "coe"], optionalHostel: true, documents: ["passport_photo", "final_sem_marksheet", "application"] },
  { code: "character_certificate", name: "Character Certificate", group: "certificates", fee: 0, stages: ["hod", "library", "proctor", "payment", "finance", "coe"], optionalHostel: true, documents: ["passport_photo", "final_sem_marksheet", "application"] },
  { code: "transcript", name: "Transcript", group: "certificates", fee: 2000, stages: ["coe"], documents: ["passport_photo", "marksheets_all"] },
  { code: "bonafide", name: "Bonafide Certificate", group: "certificates", fee: 0, stages: ["coe"], documents: ["passport_photo", "fee_receipt"] },
  { code: "provisional_degree", name: "Provisional Degree", group: "certificates", fee: 300, stages: ["coe"], documents: ["passport_photo", "final_sem_marksheet"] },
  { code: "diploma_certificate", name: "Diploma Certificate", group: "certificates", fee: 0, stages: ["coe"], documents: ["passport_photo", "final_sem_marksheet"] },
  { code: "medium_certificate", name: "Medium Certificate", group: "certificates", fee: 0, stages: ["coe"], documents: ["passport_photo", "final_sem_marksheet"] },
  { code: "marksheet_correction", name: "Marksheet Correction", group: "corrections", fee: 0, feePerSemester: 300, stages: ["coe"], documents: ["passport_photo", "highschool_marksheet", "intermediate_marksheet", "marksheet_to_correct"] },
  { code: "degree_correction", name: "Degree Name Correction", group: "corrections", fee: 0, stages: ["coe"], documents: ["passport_photo", "degree_copy", "highschool_marksheet", "intermediate_marksheet"] },
  { code: "duplicate_marksheet", name: "Duplicate Marksheet", group: "corrections", fee: 1000, stages: ["coe"], documents: ["passport_photo", "application"] },
  { code: "duplicate_degree", name: "Duplicate Degree", group: "corrections", fee: 1200, stages: ["coe"], documents: ["passport_photo", "fir_copy", "affidavit", "application"] },
];

export function courseByCode(code: string) {
  return COURSES.find((c) => c.code === code);
}
export function serviceByCode(code: string) {
  return SERVICES.find((s) => s.code === code);
}
export function serviceFee(service: ServiceDef, semesters = 1) {
  if (service.feePerSemester) return service.feePerSemester * Math.max(1, semesters);
  return service.fee;
}
export function resolveStages(service: ServiceDef, hostelResident?: boolean): StageCode[] {
  if (!service.optionalHostel || !hostelResident) return [...service.stages];
  const stages = [...service.stages];
  const i = stages.indexOf("coe");
  stages.splice(i < 0 ? stages.length : i, 0, "hostel");
  return stages;
}

export const DENIAL_REASONS: Record<StageCode, string[]> = {
  hod: [
    "Student records incomplete in department",
    "Pending internal marks not submitted",
    "Course completion not verified by department",
    "Mismatch in enrollment details",
  ],
  library: ["Library books not returned", "Outstanding library fine pending", "Library no-dues form not submitted"],
  proctor: ["Disciplinary case pending", "Hostel no-dues not cleared", "Identity card not surrendered"],
  payment: ["Online payment failed or reversed", "Payment reference could not be verified"],
  finance: ["Tuition fee balance pending", "Examination fee not paid", "Service fee not paid"],
  hostel: ["Hostel room not vacated", "Hostel dues pending", "Hostel property damage charges pending"],
  coe: [
    "Examination records incomplete",
    "Grade sheet discrepancy — visit COE office",
    "Result withheld pending re-evaluation",
    "Submitted documents unclear or incomplete",
  ],
};
