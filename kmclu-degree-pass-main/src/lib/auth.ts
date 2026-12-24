// Staff / admin accounts for the KMCLU portal.
// Session is managed entirely by the backend via httpOnly cookies (see
// kmclu-backend/src/modules/auth) — this module never stores a token or
// password itself, it just calls the API and lets the browser hold the
// cookie.

import { STAGES, type Stage, type DepartmentCode } from "@/lib/store";
import { apiGet, apiSend, ApiError, type RequestOpts } from "@/lib/api-client";

export type Role = "admin" | Stage;

export type StaffUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  department?: DepartmentCode | null;
  active: boolean;
  created_at?: string;
  must_change_password?: boolean;
  totp_enabled?: boolean;
  mfa_required?: boolean;
  /** Setup the account must finish before it can use the portal. */
  restrictions?: ("password" | "mfa")[];
  password_expires_at?: string | null;
};

export type LoginResult =
  | { ok: true; user: StaffUser }
  | { ok: false; error: string; code?: string };

export const ROLE_OPTIONS: Role[] = ["admin", ...STAGES];

function usersChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("kmclu:users"));
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

export async function login(email: string, password: string, otp?: string, opts?: RequestOpts): Promise<LoginResult> {
  try {
    const user = await apiSend<StaffUser>("POST", "/auth/login", { email, password, ...(otp ? { otp } : {}) }, opts);
    return { ok: true, user };
  } catch (err) {
    return err instanceof ApiError ? { ok: false, error: err.message, code: err.code } : { ok: false, error: "Invalid email or password." };
  }
}

/** Where a signed-in account should land. */
export function homeFor(user: StaffUser): string {
  if (user.restrictions?.length) return "/account";
  if (user.role === "admin") return "/admin";
  return "/staff";
}

export async function startMfaSetup(): Promise<{ ok: true; secret: string; otpauth_uri: string } | { ok: false; error: string }> {
  try {
    const r = await apiSend<{ secret: string; otpauth_uri: string }>("POST", "/auth/mfa/setup");
    return { ok: true, ...r };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not start setup." };
  }
}

export async function confirmMfaSetup(code: string): Promise<{ ok: true; recovery_codes: string[] } | { ok: false; error: string }> {
  try {
    const r = await apiSend<{ recovery_codes: string[] }>("POST", "/auth/mfa/confirm", { code });
    return { ok: true, ...r };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not confirm the code." };
  }
}

export async function logout() {
  try {
    await apiSend("POST", "/auth/logout");
  } catch {
    // best-effort — cookies are also cleared server-side; if this call
    // fails (e.g. already logged out) there's nothing more to do client-side
  }
}

export async function currentUser(): Promise<StaffUser | null> {
  try {
    return await apiGet<StaffUser>("/auth/me");
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Staff account management (admin only)
// ---------------------------------------------------------------------------

export async function listUsers(): Promise<StaffUser[]> {
  try {
    return await apiGet<StaffUser[]>("/admin/users");
  } catch {
    return [];
  }
}

export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: Role;
  department?: DepartmentCode | null;
}): Promise<{ ok: true; user: StaffUser } | { ok: false; error: string }> {
  try {
    const user = await apiSend<StaffUser>("POST", "/admin/users", input);
    usersChanged();
    return { ok: true, user };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not create this account." };
  }
}

export async function updateUser(
  id: string,
  patch: Partial<Pick<StaffUser, "name" | "email" | "active">> & { password?: string; role?: Role; department?: DepartmentCode | null; resetMfa?: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await apiSend("PATCH", `/admin/users/${id}`, patch);
    usersChanged();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not update this account." };
  }
}

export async function deleteUser(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await apiSend("DELETE", `/admin/users/${id}`);
    usersChanged();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Could not delete this account." };
  }
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await apiSend("POST", "/auth/change-password", {
      currentPassword,
      newPassword,
      current_password: currentPassword,
      new_password: newPassword,
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof ApiError ? err.message : "Could not change password.",
    };
  }
}