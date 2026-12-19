import type { Request } from "express";
import { prisma } from "../../lib/prisma";
import { ApiError } from "../../utils/apiError";
import { hashPassword } from "../auth/auth.service";
import { audit } from "../audit/audit.service";
import type { Role } from "@prisma/client";

export function listUsers() {
  return prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      departmentCode: true,
      active: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });
}

export async function createUser(
  req: Request,
  input: { name: string; email: string; password: string; role: Role; department?: string },
) {
  const email = input.email.toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw ApiError.conflict("An account with this email already exists.");

  const passwordHash = await hashPassword(input.password);
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email,
      passwordHash,
      role: input.role,
      departmentCode: input.role === "hod" ? input.department ?? null : null,
      mustChangePassword: true,
    },
    select: { id: true, name: true, email: true, role: true, departmentCode: true, active: true },
  });
  await audit(req, "user_created", { entity: "User", entityId: user.id, meta: { role: user.role } });
  return user;
}

export async function updateUser(
  req: Request,
  id: string,
  patch: { name?: string; email?: string; password?: string; role?: Role; department?: string | null; active?: boolean },
) {
  const data: Record<string, unknown> = {};
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.email !== undefined) {
    const email = patch.email.toLowerCase();
    const clash = await prisma.user.findFirst({ where: { email, NOT: { id } } });
    if (clash) throw ApiError.conflict("An account with this email already exists.");
    data.email = email;
  }
  if (patch.password) {
    data.passwordHash = await hashPassword(patch.password);
    data.mustChangePassword = true;
    data.tokenVersion = { increment: 1 };
  }
  if (patch.role !== undefined) {
    data.role = patch.role;
    data.departmentCode = patch.role === "hod" ? patch.department ?? undefined : null;
  } else if (patch.department !== undefined) {
    data.departmentCode = patch.department;
  }
  if (patch.active !== undefined) {
    data.active = patch.active;
    if (!patch.active) data.tokenVersion = { increment: 1 }; // force-logout on disable
  }

  const current = await prisma.user.findUnique({ where: { id } });
  if (!current) throw ApiError.notFound("Account not found.");
  const nextRole = (data.role as Role | undefined) ?? current.role;
  if (nextRole === "hod" && !(data.departmentCode ?? current.departmentCode)) {
    throw ApiError.badRequest("Pick a department for an HOD account.");
  }

  const updated = await prisma.user.update({ where: { id }, data });
  if (!patch.active && current.active) {
    await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  await audit(req, "user_updated", { entity: "User", entityId: id });
  return updated;
}

export async function deleteUser(req: Request, id: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw ApiError.notFound("Account not found.");
  if (user.role === "admin") {
    const adminCount = await prisma.user.count({ where: { role: "admin" } });
    if (adminCount <= 1) throw ApiError.badRequest("At least one admin account must remain.");
  }
  await prisma.user.delete({ where: { id } });
  await audit(req, "user_deleted", { entity: "User", entityId: id });
}
