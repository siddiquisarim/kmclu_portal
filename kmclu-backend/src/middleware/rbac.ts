import type { NextFunction, Request, Response } from "express";
import type { Role } from "@prisma/client";
import { ApiError } from "../utils/apiError";

/** User's role must be one of `roles` (admin is NOT implicitly included — pass it explicitly where admins should also be allowed). */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden());
    }
    next();
  };
}

/** Shorthand: admin, or any of the given staff roles. */
export function requireRoleOrAdmin(...roles: Role[]) {
  return requireRole("admin", ...roles);
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(ApiError.unauthorized());
  if (req.user.role !== "admin") return next(ApiError.forbidden("Admin access only"));
  next();
}
