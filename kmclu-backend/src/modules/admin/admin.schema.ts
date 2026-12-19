import { z } from "zod";
import { DEPARTMENTS } from "../catalog/catalog.data";

const deptCodes = DEPARTMENTS.map((d) => d.code) as [string, ...string[]];
const roles = ["admin", "hod", "library", "proctor", "finance", "hostel", "coe"] as [string, ...string[]];

export const createUserSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(200),
    password: z
      .string()
      .min(10)
      .max(200)
      .regex(/[a-z]/)
      .regex(/[A-Z]/)
      .regex(/[0-9]/),
    role: z.enum(roles),
    department: z.enum(deptCodes).nullable().optional(),
  })
  .refine((v) => v.role !== "hod" || !!v.department, {
    message: "Pick a department for an HOD account.",
    path: ["department"],
  });

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  email: z.string().trim().email().max(200).optional(),
  password: z
    .string()
    .min(10)
    .max(200)
    .regex(/[a-z]/)
    .regex(/[A-Z]/)
    .regex(/[0-9]/)
    .optional(),
  role: z.enum(roles).optional(),
  department: z.enum(deptCodes).nullable().optional(),
  active: z.boolean().optional(),
});

export const userIdParam = z.object({ id: z.string().uuid() });
