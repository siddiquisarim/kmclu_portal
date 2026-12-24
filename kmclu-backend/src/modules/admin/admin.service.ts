import type { Request } from "express";
import { prisma } from "../../lib/prisma";
import { ApiError } from "../../utils/apiError";
import { assertPasswordNotReused, hashPassword, rememberOldPassword } from "../auth/auth.service";
import { audit, auditTx } from "../audit/audit.service";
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
      totpEnabled: true,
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
  patch: { name?: string; email?: string; password?: string; role?: Role; department?: string | null; active?: boolean; resetMfa?: boolean },
) {
  const data: Record<string, unknown> = {};
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.email !== undefined) {
    const email = patch.email.toLowerCase();
    const clash = await prisma.user.findFirst({ where: { email, NOT: { id } } });
    if (clash) throw ApiError.conflict("An account with this email already exists.");
    data.email = email;
  }
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound("Account not found.");
  if (patch.password) {
    await assertPasswordNotReused(id, existing.passwordHash, patch.password);
    data.passwordHash = await hashPassword(patch.password);
    data.mustChangePassword = true; // admin-set passwords are temporary
    data.passwordChangedAt = new Date();
    data.tokenVersion = { increment: 1 };
  }
  if (patch.resetMfa) {
    // Lost phone: the user must enrol again at next sign-in.
    data.totpEnabled = false;
    data.totpSecretEnc = null;
    data.totpLastStep = null;
    data.recoveryCodeHashes = [];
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

  const updated = await prisma.$transaction(async (tx) => {
    if (patch.password) await rememberOldPassword(tx, id, existing.passwordHash);
    const row = await tx.user.update({ where: { id }, data });
    if ((patch.active === false && current.active) || patch.password || patch.resetMfa) {
      await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await auditTx(tx, req, "user_updated", {
      entity: "User",
      entityId: id,
      meta: {
        changed: Object.keys(patch).filter((k) => (patch as Record<string, unknown>)[k] !== undefined && k !== "password"),
        passwordReset: !!patch.password,
        before: { name: current.name, email: current.email, role: current.role, department: current.departmentCode, active: current.active },
        after: { name: row.name, email: row.email, role: row.role, department: row.departmentCode, active: row.active },
      },
    });
    if (patch.resetMfa) await auditTx(tx, req, "mfa_disabled", { entity: "User", entityId: id, meta: { by: "admin" } });
    return row;
  });
  return updated;
}

/**
 * "Delete" now deactivates. Staff accounts are never physically removed: their
 * id is referenced by approvals and the (append-only) audit log, so deleting
 * would either fail or erase who did what.
 */
export async function deleteUser(req: Request, id: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw ApiError.notFound("Account not found.");
  if (user.id === req.user?.sub) throw ApiError.badRequest("You cannot deactivate your own account.");
  if (user.role === "admin" && user.active) {
    const adminCount = await prisma.user.count({ where: { role: "admin", active: true } });
    if (adminCount <= 1) throw ApiError.badRequest("At least one active admin account must remain.");
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { active: false, tokenVersion: { increment: 1 } } });
    await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await auditTx(tx, req, "account_deactivated", { entity: "User", entityId: id, meta: { email: user.email, role: user.role } });
  });
}
