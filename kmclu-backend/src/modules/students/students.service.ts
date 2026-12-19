import { parse } from "csv-parse/sync";
import type { Request as ExpressRequest } from "express";
import { prisma } from "../../lib/prisma";
import { StudentStatus } from "@prisma/client";
import { ApiError } from "../../utils/apiError";
import { audit } from "../audit/audit.service";

// Matches the exact header row of the convocation/roster export this was
// built against. If the college later sends a differently-shaped export
// (e.g. a "current students" roster instead of a convocation pass list),
// adjust ROSTER_COLUMNS + parseRows() below — the import/upsert logic
// itself doesn't need to change.
const ROSTER_COLUMNS = {
  programmeName: "Programme Name",
  programmeCode: "Programme Code",
  term: "term",
  resultStatus: "result_status",
  name: "Name",
  enrollmentNo: "Enrolment Number",
  rollNo: "Roll Number",
  mobile: "Mobile Number",
  email: "Email",
  dob: "Date Of Birth",
} as const;

function slugifyCourseCode(programmeCode: string): string {
  return programmeCode
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function mapResultStatus(raw: string): StudentStatus {
  const v = raw.trim().toUpperCase();
  if (v === "PASS") return StudentStatus.graduated;
  if (v === "FAILED") return StudentStatus.ineligible;
  return StudentStatus.active; // unrecognised value — don't silently block someone, but don't mark them graduated either
}

type ParsedRow = {
  enrollmentNo: string;
  rollNo: string;
  fullName: string;
  dob: Date;
  programmeCode: string;
  programmeName: string;
  term: string;
  status: StudentStatus;
  email: string | null;
  phone: string | null;
};

type RowError = { row: number; reason: string };

function parseRows(buffer: Buffer): { rows: ParsedRow[]; errors: RowError[] } {
  const records: Record<string, string>[] = parse(buffer, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true, // this export has a UTF-8 BOM
  });

  const rows: ParsedRow[] = [];
  const errors: RowError[] = [];

  records.forEach((r, i) => {
    const rowNum = i + 2; // +1 for header, +1 for 1-indexing
    const enrollmentNo = r[ROSTER_COLUMNS.enrollmentNo]?.trim();
    const rollNo = r[ROSTER_COLUMNS.rollNo]?.trim();
    const fullName = r[ROSTER_COLUMNS.name]?.trim();
    const dobRaw = r[ROSTER_COLUMNS.dob]?.trim();
    const programmeCode = r[ROSTER_COLUMNS.programmeCode]?.trim();
    const programmeName = r[ROSTER_COLUMNS.programmeName]?.trim();

    if (!enrollmentNo || !rollNo || !fullName || !programmeCode) {
      errors.push({ row: rowNum, reason: "Missing enrollment no, roll no, name, or programme code." });
      return;
    }
    const dob = dobRaw ? new Date(dobRaw) : null;
    if (!dob || Number.isNaN(dob.getTime())) {
      errors.push({ row: rowNum, reason: `Invalid date of birth: "${dobRaw}"` });
      return;
    }

    rows.push({
      enrollmentNo,
      rollNo,
      fullName,
      dob,
      programmeCode,
      programmeName: programmeName || programmeCode,
      term: r[ROSTER_COLUMNS.term]?.trim() ?? "",
      status: mapResultStatus(r[ROSTER_COLUMNS.resultStatus] ?? ""),
      email: r[ROSTER_COLUMNS.email]?.trim() || null,
      phone: r[ROSTER_COLUMNS.mobile]?.trim() || null,
    });
  });

  return { rows, errors };
}

export async function importRoster(req: ExpressRequest, buffer: Buffer, batchLabel: string) {
  const { rows, errors } = parseRows(buffer);
  if (rows.length === 0) {
    throw ApiError.badRequest("No valid rows found in this file.", { errors });
  }

  // Auto-create any Course the roster references that we don't already
  // have. departmentCode is left null — an admin has to map it before
  // HOD-routed services work correctly for that course (see
  // PATCH /api/admin/students/courses/:code/department). Everything else
  // (COE-only services like transcripts/duplicates) works immediately.
  const distinctCourses = new Map(rows.map((r) => [slugifyCourseCode(r.programmeCode), r]));
  let newCourses = 0;
  for (const [code, r] of distinctCourses) {
    const existing = await prisma.course.findUnique({ where: { code } });
    if (!existing) {
      await prisma.course.create({
        data: { code, name: r.programmeName, departmentCode: null, source: `roster_import:${batchLabel}` },
      });
      newCourses++;
    }
  }

  let imported = 0;
  let updated = 0;
  for (const r of rows) {
    const courseCode = slugifyCourseCode(r.programmeCode);
    const existing = await prisma.student.findUnique({ where: { enrollmentNo: r.enrollmentNo } });
    await prisma.student.upsert({
      where: { enrollmentNo: r.enrollmentNo },
      create: {
        enrollmentNo: r.enrollmentNo,
        rollNo: r.rollNo,
        fullName: r.fullName,
        dob: r.dob,
        courseCode,
        courseNameRaw: r.programmeName,
        term: r.term,
        status: r.status,
        email: r.email,
        phone: r.phone,
        importBatch: batchLabel,
      },
      update: {
        rollNo: r.rollNo,
        fullName: r.fullName,
        dob: r.dob,
        courseCode,
        courseNameRaw: r.programmeName,
        term: r.term,
        status: r.status,
        email: r.email,
        phone: r.phone,
        importBatch: batchLabel,
      },
    });
    if (existing) updated++;
    else imported++;
  }

  await audit(req, "student_roster_imported", {
    entity: "Student",
    meta: { batchLabel, imported, updated, newCourses, rowErrors: errors.length },
  });

  return { imported, updated, newCourses, rowErrors: errors, totalRows: rows.length };
}

/** Used at request-submission time — verifies the student is real and eligible before a request row is ever created. */
export async function findMatchingStudent(enrollment_no: string, roll_no: string, dob: string) {
  const parsedDob = new Date(dob);
  if (Number.isNaN(parsedDob.getTime())) return null;

  return prisma.student.findFirst({
    where: {
      enrollmentNo: { equals: enrollment_no.trim(), mode: "insensitive" },
      rollNo: { equals: roll_no.trim(), mode: "insensitive" },
      dob: parsedDob,
    },
    include: { course: true },
  });
}

export async function listUnmappedCourses() {
  return prisma.course.findMany({ where: { departmentCode: null }, orderBy: { name: "asc" } });
}

export async function setCourseDepartment(req: ExpressRequest, courseCode: string, departmentCode: string) {
  const updated = await prisma.course.update({ where: { code: courseCode }, data: { departmentCode } });
  await audit(req, "course_updated", { entity: "Course", entityId: courseCode, meta: { departmentCode } });
  return updated;
}
