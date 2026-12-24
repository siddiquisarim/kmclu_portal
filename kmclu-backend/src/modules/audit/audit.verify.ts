import { prisma } from "../../lib/prisma";
import { computeAuditHash } from "./audit.service";

/**
 * Walks the audit log in insertion order and recomputes every hash.
 * Any edited, deleted or re-ordered row breaks the chain from that point.
 * Rows written before the hash chain existed (hash = null) are counted as legacy.
 */
export async function verifyAuditChain() {
  let prev: string | null = null;
  let checked = 0;
  let legacy = 0;
  let cursor: bigint | undefined;
  const BATCH = 2000;
  for (;;) {
    const rows = await prisma.auditLog.findMany({
      where: cursor === undefined ? {} : { seq: { gt: cursor } },
      orderBy: { seq: "asc" },
      take: BATCH,
    });
    if (rows.length === 0) break;
    for (const r of rows) {
      cursor = r.seq;
      if (!r.hash) {
        if (checked === 0) {
          legacy++;
          continue;
        }
        return { ok: false, checked, legacy, brokenAtSeq: r.seq.toString(), brokenAtId: r.id, reason: "missing hash after chain start" };
      }
      if ((r.prevHash ?? null) !== prev) {
        return { ok: false, checked, legacy, brokenAtSeq: r.seq.toString(), brokenAtId: r.id, reason: "previous-hash link broken (row deleted or inserted)" };
      }
      const expected = computeAuditHash(prev, {
        action: r.action,
        actorId: r.actorId,
        actorEmail: r.actorEmail,
        entity: r.entity,
        entityId: r.entityId,
        ip: r.ip,
        userAgent: r.userAgent,
        meta: r.meta,
        createdAt: r.createdAt,
      });
      if (expected !== r.hash) {
        return { ok: false, checked, legacy, brokenAtSeq: r.seq.toString(), brokenAtId: r.id, reason: "row content changed" };
      }
      prev = r.hash;
      checked++;
    }
  }
  return { ok: true, checked, legacy };
}
