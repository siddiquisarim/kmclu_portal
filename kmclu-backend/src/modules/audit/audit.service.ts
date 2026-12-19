import type { Request } from "express";
import type { AuditAction, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { logger } from "../../config/logger";

export async function audit(
  req: Request,
  action: AuditAction,
  opts: { entity?: string; entityId?: string; meta?: Prisma.InputJsonValue; actorEmail?: string } = {},
) {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        actorId: req.user?.sub,
        actorEmail: opts.actorEmail ?? req.user?.email,
        entity: opts.entity,
        entityId: opts.entityId,
        ip: req.ip,
        userAgent: req.get("user-agent")?.slice(0, 300),
        meta: opts.meta,
      },
    });
  } catch (err) {
    // Audit logging must never break the primary request flow.
    logger.error({ err, action }, "Failed to write audit log");
  }
}
