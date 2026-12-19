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

function withCsrf(headers: HeadersInit = {}): HeadersInit {
  const token = readCookie("kmclu_csrf");
  return token ? { ...headers, "X-CSRF-Token": token } : headers;
}

export async function apiGet<T>(path: string, query?: Record<string, string | number | boolean | undefined>): Promise<T> {
  const qs = query
    ? "?" +
      Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join("&")
    : "";
  const res = await fetch(`${API_BASE}${path}${qs}`, { credentials: "include" });
  return parseResponse<T>(res);
}

export async function apiSend<T>(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: JsonBody,
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: "include",
    headers: withCsrf({ "Content-Type": "application/json" }),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return parseResponse<T>(res);
}

/** For endpoints that need file uploads (multipart/form-data). Never set Content-Type manually — the browser adds the correct boundary. */
export async function apiUpload<T>(method: "POST" | "PATCH", path: string, formData: FormData): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: "include",
    headers: withCsrf(),
    body: formData,
  });
  return parseResponse<T>(res);
}

export type Paginated<T> = { data: T[]; meta: { total: number; page: number; pageSize: number } };

/** Same as apiGet but also returns the `meta` envelope for paginated list endpoints. */
export async function apiGetPaginated<T>(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): Promise<Paginated<T>> {
  const qs = query
    ? "?" +
      Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join("&")
    : "";
  const res = await fetch(`${API_BASE}${path}${qs}`, { credentials: "include" });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = body?.error ?? { code: "UNKNOWN", message: "Something went wrong." };
    throw new ApiError(res.status, err.code, err.message, err.details);
  }
  return { data: body.data as T[], meta: body.meta };
}
