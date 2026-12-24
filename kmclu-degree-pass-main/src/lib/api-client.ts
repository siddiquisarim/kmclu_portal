// Talks to the KMCLU backend (see /kmclu-backend). Session auth is via
// httpOnly cookies (set by the backend on login) — this client never
// stores a token itself, it just needs `credentials: "include"` on every
// call plus the CSRF header on mutating requests.

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "/api";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

type JsonBody = Record<string, unknown> | undefined;

async function parseResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = body?.error ?? { code: "UNKNOWN", message: "Something went wrong." };
    throw new ApiError(res.status, err.code, err.message, err.details);
  }
  return (body?.data ?? body) as T;
}

function withCsrf(headers: Record<string, string> = {}): Record<string, string> {
  const token = readCookie("kmclu_csrf");
  return token ? { ...headers, "X-CSRF-Token": token } : headers;
}

/** Extra per-call options, e.g. CAPTCHA headers from useCaptcha(). */
export type RequestOpts = { headers?: Record<string, string> };

export const API_ROOT = API_BASE;

// ---------------------------------------------------------------------------
// Staff session upkeep. The access cookie lasts 15 minutes; on a 401 we ask
// /auth/refresh once and retry. The backend ends the session after
// SESSION_IDLE_MINUTES without activity, or JWT_REFRESH_TTL_HOURS after login.
// ---------------------------------------------------------------------------

let refreshing: Promise<boolean> | null = null;

function tryRefresh(): Promise<boolean> {
  refreshing ??= fetch(`${API_BASE}/auth/refresh`, { method: "POST", credentials: "include", headers: withCsrf() })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      setTimeout(() => (refreshing = null), 0);
    });
  return refreshing;
}

// Student routes and the auth calls themselves never trigger a staff refresh.
const NO_REFRESH = /^\/(auth\/(login|refresh|logout)|student-auth|captcha|evaluation\/(config|papers|my|copy|\w{8}-))/;

async function send(path: string, init: RequestInit): Promise<Response> {
  let res = await fetch(`${API_BASE}${path}`, { credentials: "include", ...init });
  if (res.status === 401 && !NO_REFRESH.test(path) && (await tryRefresh())) {
    const headers = { ...(init.headers as Record<string, string> | undefined) };
    if (headers["X-CSRF-Token"]) Object.assign(headers, withCsrf());
    res = await fetch(`${API_BASE}${path}`, { credentials: "include", ...init, headers });
  }
  if (res.status === 403 && typeof window !== "undefined" && window.location.pathname !== "/account") {
    // Account must change its password or set up two-step login first.
    const peek = await res.clone().json().catch(() => null);
    if (peek?.error?.code === "ACCOUNT_SETUP_REQUIRED") window.location.assign("/account");
  }
  return res;
}

function toQuery(query?: Record<string, string | number | boolean | undefined>) {
  return query
    ? "?" +
        Object.entries(query)
          .filter(([, v]) => v !== undefined && v !== "")
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
          .join("&")
    : "";
}

export async function apiGet<T>(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
  opts: RequestOpts = {},
): Promise<T> {
  const res = await send(`${path}${toQuery(query)}`, { headers: { ...opts.headers } });
  return parseResponse<T>(res);
}

export async function apiSend<T>(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: JsonBody,
  opts: RequestOpts = {},
): Promise<T> {
  const res = await send(path, {
    method,
    headers: withCsrf({ "Content-Type": "application/json", ...opts.headers }),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return parseResponse<T>(res);
}

/** For endpoints that need file uploads (multipart/form-data). Never set Content-Type manually — the browser adds the correct boundary. */
export async function apiUpload<T>(method: "POST" | "PATCH", path: string, formData: FormData, opts: RequestOpts = {}): Promise<T> {
  const res = await send(path, { method, headers: withCsrf({ ...opts.headers }), body: formData });
  return parseResponse<T>(res);
}

export type Paginated<T> = { data: T[]; meta: { total: number; page: number; pageSize: number } };

/** Same as apiGet but also returns the `meta` envelope for paginated list endpoints. */
export async function apiGetPaginated<T>(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): Promise<Paginated<T>> {
  const res = await send(`${path}${toQuery(query)}`, {});
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = body?.error ?? { code: "UNKNOWN", message: "Something went wrong." };
    throw new ApiError(res.status, err.code, err.message, err.details);
  }
  return { data: body.data as T[], meta: body.meta };
}
