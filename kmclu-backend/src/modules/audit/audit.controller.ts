import type { Request, Response } from "express";
import type { AuditAction, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../utils/asyncHandler";
import { csvCell } from "../../utils/csv";
import { verifyAuditChain } from "./audit.verify";

function buildAuditWhere(req: Request): Prisma.AuditLogWhereInput {
  const action = req.query.action as AuditAction | undefined;
  const entity = req.query.entity as string | undefined;
  const entityId = req.query.entityId as string | undefined;
  const q = (req.query.q as string | undefined)?.trim();
  const from = req.query.from as string | undefined;
  const to = req.query.to as string | undefined;

  const createdAt: Prisma.DateTimeFilter = {};
  // Dates are Indian calendar days, whatever the server's time zone.
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) createdAt.gte = new Date(`${from}T00:00:00+05:30`);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) createdAt.lte = new Date(`${to}T23:59:59.999+05:30`);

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
    // BigInt is not JSON-serialisable; send seq as a string.
    data: items.map((i) => ({ ...i, seq: i.seq.toString() })),
    meta: { total, page, pageSize },
  });
});

/** Recomputes the whole hash chain. Also available as `npm run audit:verify` for a daily cron. */
export const verifyChain = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ data: await verifyAuditChain() });
});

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
    "Seq",
    "Timestamp (IST)",
    "Action",
    "Actor Name",
    "Actor Email",
    "Actor Role",
    "Entity",
    "Entity ID",
    "IP Address",
    "User Agent",
    "Metadata",
    "Hash",
  ];

  const rows = items.map((log) =>
    [
      log.id,
      log.seq.toString(),
      log.createdAt,
      log.action,
      log.actor?.name ?? "",
      log.actorEmail ?? log.actor?.email ?? "System / Student",
      log.actor?.role ?? "",
      log.entity ?? "",
      log.entityId ?? "",
      log.ip ?? "",
      log.userAgent ?? "",
      log.meta ?? "",
      log.hash ?? "",
    ]
      .map(csvCell)
      .join(","),
  );

  const csv = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
  const filename = `kmclu-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(csv);
});