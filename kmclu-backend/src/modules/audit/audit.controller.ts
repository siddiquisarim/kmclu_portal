import type { Request, Response } from "express";
import type { AuditAction, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../utils/asyncHandler";

function buildAuditWhere(req: Request): Prisma.AuditLogWhereInput {
  const action = req.query.action as AuditAction | undefined;
  const entity = req.query.entity as string | undefined;
  const entityId = req.query.entityId as string | undefined;
  const q = (req.query.q as string | undefined)?.trim();
  const from = req.query.from as string | undefined;
  const to = req.query.to as string | undefined;

  const createdAt: Prisma.DateTimeFilter = {};
  if (from && !Number.isNaN(Date.parse(from))) {
    createdAt.gte = new Date(from);
  }
  if (to && !Number.isNaN(Date.parse(to))) {
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);
    createdAt.lte = end;
  }

  return {
    ...(action ? { action } : {}),
    ...(entity ? { entity } : {}),
    ...(entityId ? { entityId } : {}),
    ...(Object.keys(createdAt).length > 0 ? { createdAt } : {}),
    ...(q
      ? {
          OR: [
            { actorEmail: { contains: q, mode: "insensitive" } },
            { entityId: { contains: q, mode: "insensitive" } },
            { ip: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));
  const where = buildAuditWhere(req);

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  res.json({
    data: items,
    meta: { total, page, pageSize },
  });
});

function csvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  return `"${str.replaceAll('"', '""')}"`;
}

export const exportAuditLogsCsv = asyncHandler(async (req: Request, res: Response) => {
  const where = buildAuditWhere(req);
  const items = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 5000,
    include: {
      actor: { select: { name: true, email: true, role: true } },
    },
  });

  const headers = [
    "ID",
    "Timestamp (ISO)",
    "Action",
    "Actor Name",
    "Actor Email",
    "Actor Role",
    "Entity",
    "Entity ID",
    "IP Address",
    "User Agent",
    "Metadata",
  ];

  const rows = items.map((log) =>
    [
      log.id,
      log.createdAt.toISOString(),
      log.action,
      log.actor?.name ?? "",
      log.actorEmail ?? log.actor?.email ?? "System / Student",
      log.actor?.role ?? "",
      log.entity ?? "",
      log.entityId ?? "",
      log.ip ?? "",
      log.userAgent ?? "",
      log.meta ?? "",
    ]
      .map(csvCell)
      .join(","),
  );

  const csv = [headers.join(","), ...rows].join("\r\n");
  const filename = `kmclu-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(csv);
});