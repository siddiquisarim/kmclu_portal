import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiError } from "../../utils/apiError";
import * as studentsService from "./students.service";
import { prisma } from "../../lib/prisma";

export const importRoster = asyncHandler(async (req: Request, res: Response) => {
  const file = req.file as Express.Multer.File | undefined;
  if (!file) throw ApiError.badRequest("Please attach a .csv file.");

  // e.g. "convocation_2026-01-15T10-30" — lets you tell imports apart later.
  const batchLabel =
    (req.body.batch_label as string | undefined)?.trim() || `import_${new Date().toISOString().slice(0, 16)}`;

  const summary = await studentsService.importRoster(req, file.buffer, batchLabel);
  res.json({ data: summary });
});

export const listStudents = asyncHandler(async (req: Request, res: Response) => {
  const q = String(req.query.q ?? "").trim();
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 25)));

  const where = q
    ? {
        OR: [
          { enrollmentNo: { contains: q, mode: "insensitive" as const } },
          { rollNo: { contains: q, mode: "insensitive" as const } },
          { fullName: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : {};

  const [items, total] = await Promise.all([
    prisma.student.findMany({ where, orderBy: { fullName: "asc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.student.count({ where }),
  ]);
  res.json({ data: items, meta: { total, page, pageSize } });
});

export const unmappedCourses = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ data: await studentsService.listUnmappedCourses() });
});

export const setCourseDepartment = asyncHandler(async (req: Request, res: Response) => {
  const updated = await studentsService.setCourseDepartment(req, req.params.code, req.body.department_code);
  res.json({ data: updated });
});
