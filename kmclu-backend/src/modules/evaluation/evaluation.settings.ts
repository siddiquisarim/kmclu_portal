import type { Request } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { audit } from "../audit/audit.service";

const SETTINGS_KEY = "evaluation";

export const evaluationSettingsSchema = z.object({
  /** Master switch. Off = both services disappear from the apply list and the API refuses new applications. */
  enabled: z.boolean(),
  /** Days after the exam date during which a student can apply for the answer-sheet copy. */
  copyWindowDays: z.number().int().min(1).max(365),
  /** Days after the copy is shared during which a student can apply for challenge evaluation. */
  challengeWindowDays: z.number().int().min(1).max(365),
  copyFee: z.number().int().min(0).max(100_000),
  challengeFee: z.number().int().min(0).max(100_000),
});

export type EvaluationSettings = z.infer<typeof evaluationSettingsSchema>;

export const DEFAULT_EVALUATION_SETTINGS: EvaluationSettings = {
  enabled: true,
  copyWindowDays: 30,
  challengeWindowDays: 30, // OPEN QUESTION for the university — change in admin settings once decided
  copyFee: 300,
  challengeFee: 1000,
};

export const evaluationSettingsPatchSchema = evaluationSettingsSchema.partial().strict();

export async function getEvaluationSettings(): Promise<EvaluationSettings> {
  const row = await prisma.appSetting.findUnique({ where: { key: SETTINGS_KEY } });
  const stored = evaluationSettingsSchema.partial().safeParse(row?.value ?? {});
  return { ...DEFAULT_EVALUATION_SETTINGS, ...(stored.success ? stored.data : {}) };
}

export async function updateEvaluationSettings(req: Request, patch: Partial<EvaluationSettings>) {
  const before = await getEvaluationSettings();
  const after = evaluationSettingsSchema.parse({ ...before, ...patch });
  await prisma.appSetting.upsert({
    where: { key: SETTINGS_KEY },
    create: { key: SETTINGS_KEY, value: after as unknown as Prisma.InputJsonValue, updatedById: req.user?.sub },
    update: { value: after as unknown as Prisma.InputJsonValue, updatedById: req.user?.sub },
  });
  await audit(req, "evaluation_settings_changed", {
    entity: "AppSetting",
    entityId: SETTINGS_KEY,
    meta: { before, after } as unknown as Prisma.InputJsonValue,
  });
  return after;
}

// ---------------------------------------------------------------------------
// Apply windows are counted in Indian calendar days and close at 23:59:59 IST.
// ---------------------------------------------------------------------------

const IST_OFFSET_MS = 330 * 60_000;

/** Last moment (end of day, IST) of a window that opens on `start` and lasts `days` days. */
export function windowDeadline(start: Date, days: number): Date {
  const ist = new Date(start.getTime() + IST_OFFSET_MS);
  const endOfLastDayUtcMidnight = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + days + 1);
  return new Date(endOfLastDayUtcMidnight - IST_OFFSET_MS - 1);
}
