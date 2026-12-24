import { z } from "zod";

export const idParam = z.object({ id: z.string().uuid() });

export const applyCopySchema = z.object({ paper_id: z.string().uuid() });

export const rejectSchema = z.object({ reason: z.string().trim().min(3).max(300) });

const STATUSES = ["payment_due", "paid", "confirmed", "copy_shared", "challenge_confirmed", "rejected"] as const;
const TYPES = ["copy", "challenge"] as const;

export const staffQueueQuery = z.object({
  status: z.enum(STATUSES).optional(),
  type: z.enum(TYPES).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const papersQuery = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const exportQuery = z.object({
  from: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date").optional(),
  to: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date").optional(),
});
