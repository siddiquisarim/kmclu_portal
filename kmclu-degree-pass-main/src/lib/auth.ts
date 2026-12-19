// Staff / admin accounts for the KMCLU portal.
// Session is managed entirely by the backend via httpOnly cookies (see
// kmclu-backend/src/modules/auth) — this module never stores a token or
// password itself, it just calls the API and lets the browser hold the
// cookie.

import { STAGES, type Stage, type DepartmentCode } from "@/lib/store";
import { apiGet, apiSend, ApiError } from "@/lib/api-client";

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
};

export const ROLE_OPTIONS: Role[] = ["admin", ...STAGES];

function usersChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("kmclu:users"));
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

export async function login(email: string, password: string): Promise<{ ok: true; user: StaffUser } | { ok: false; error: string }> {
  try {
    const user = await apiSend<StaffUser>("POST", "/auth/login", { email, password });
    return { ok: true, user };
  } catch (err) {
    return { ok: false, error: err instanceof ApiError ? err.message : "Invalid email or password." };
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
  patch: Partial<Pick<StaffUser, "name" | "email" | "active">> & { password?: string; role?: Role; department?: DepartmentCode | null },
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