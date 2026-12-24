import crypto from "node:crypto";
import type { Request } from "express";
import type { AuditAction, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { logger } from "../../config/logger";

type AuditOpts = { entity?: string; entityId?: string; meta?: Prisma.InputJsonValue; actorEmail?: string };

// Any constant works; it only has to be the same for every writer so that
// chain inserts are serialised (one at a time) across all app instances.
const AUDIT_CHAIN_LOCK = 724_310_001;

export type ChainFields = {
  action: string;
  actorId: string | null;
  actorEmail: string | null;
  entity: string | null;
  entityId: string | null;
  ip: string | null;
  userAgent: string | null;
  meta: unknown;
  createdAt: Date;
};

/** Deterministic JSON (sorted keys) so the hash can be recomputed later from the stored row. */
function canonical(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .filter((k) => obj[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function computeAuditHash(prevHash: string | null, f: ChainFields): string {
  return crypto
    .createHash("sha256")
    .update(prevHash ?? "GENESIS")
    .update("|")
    .update(
      canonical({
        action: f.action,
        actorId: f.actorId,
        actorEmail: f.actorEmail,
        entity: f.entity,
        entityId: f.entityId,
        ip: f.ip,
        userAgent: f.userAgent,
        meta: f.meta ?? null,
        createdAt: f.createdAt,
      }),
    )
    .digest("hex");
}

function fieldsFrom(req: Request, action: AuditAction, opts: AuditOpts): ChainFields {
  return {
    action,
    actorId: req.user?.sub ?? null,
    actorEmail: opts.actorEmail ?? req.user?.email ?? null,
    entity: opts.entity ?? null,
    entityId: opts.entityId ?? null,
    ip: req.ip ?? null,
    userAgent: req.get("user-agent")?.slice(0, 300) ?? null,
    // Round-trip through JSON so the hashed value equals what Postgres stores and returns.
    meta: opts.meta === undefined ? null : JSON.parse(JSON.stringify(opts.meta)),
    createdAt: new Date(), // Postgres timestamp(3) keeps milliseconds, same as JS Date
  };
}

/** Writes one chained audit row inside the given transaction. Throws on failure. */
export async function auditTx(tx: Prisma.TransactionClient, req: Request, action: AuditAction, opts: AuditOpts = {}) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_CHAIN_LOCK})`;
  const last = await tx.auditLog.findFirst({ orderBy: { seq: "desc" }, select: { hash: true } });
  const f = fieldsFrom(req, action, opts);
  const hash = computeAuditHash(last?.hash ?? null, f);
  await tx.auditLog.create({
    data: {
      action,
      actorId: f.actorId,
      actorEmail: f.actorEmail,
      entity: f.entity,
      entityId: f.entityId,
      ip: f.ip,
      userAgent: f.userAgent,
      meta: (f.meta ?? undefined) as Prisma.InputJsonValue | undefined,
      createdAt: f.createdAt,
      prevHash: last?.hash ?? null,
      hash,
    },
  });
}

/**
 * Best-effort audit row in its own transaction. Used for events where the
 * main action has already happened (logins, downloads). For money and state
 * changes, call auditTx() inside the same transaction as the change instead,
 * so the change and its audit row succeed or fail together.
 */
export async function audit(req: Request, action: AuditAction, opts: AuditOpts = {}) {
  try {
    await prisma.$transaction((tx) => auditTx(tx, req, action, opts));
  } catch (err) {
    // Must never break the user's request — logged at error level so
    // monitoring can alert on it.
    logger.error({ err, action }, "Failed to write audit log");
  }
}
