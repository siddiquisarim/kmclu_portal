# KMCLU Script Portal — integrated project

This bundle contains both halves of the system, now wired together:

```
kmclu-backend/          Node.js + Express + Prisma + PostgreSQL API (see its own README.md)
kmclu-degree-pass-main/ TanStack Start frontend, now calling the real API instead of localStorage
```

## What changed in the frontend

- **`src/lib/api-client.ts`** (new) — a small fetch wrapper. Sends `credentials: "include"` on every call (cookie-based sessions) and attaches the `X-CSRF-Token` header (read from the non-httpOnly `kmclu_csrf` cookie) on every mutating request.
- **`src/lib/store.ts`** — catalogue constants (services, courses, departments, fees, denial reasons) stayed static, since they mirror the backend's seed data exactly and never change at runtime. Every function that used to read/write `localStorage` (`createRequest`, `listByCredentials`, `actOn`, `markPaid`, `adminUpdateRequest`, `stats`, etc.) now calls the backend API and is `async`.
- **`src/lib/auth.ts`** — `login`/`logout`/`currentUser`/user management now call `/api/auth/*` and `/api/admin/users`. There's no more `password` field client-side and no session localStorage key — the session lives entirely in the backend's httpOnly cookies.
- **`src/routes/request.tsx`** — document uploads switched from base64 `data_url` reads to real `File` objects sent as `multipart/form-data`.
- **`src/routes/track.tsx`** — lookup and payment confirmation are async; certificate download now links to the backend's `/api/documents/:id/certificate?tracking_code=...` endpoint instead of an in-memory base64 blob.
- **`src/routes/staff.tsx`** — sign-in/queue/approve-deny are async. Client-generated certificates (via `pdf-lib`, unchanged) are converted from a data URL to a real `File` before upload, since the backend stores certificates as files, not base64 blobs.
- **`src/routes/admin.tsx`** — every admin action (stats, user CRUD, request overrides, stage moves, certificate replacement) is async and hits the real API. Added a new `adminUploadCertificate` path (`PATCH /api/admin/requests/:id/certificate`) since the old version just swapped a base64 string in place.
- **`vite.config.ts`** — added a dev-only proxy so `vite dev` forwards `/api/*` to `http://localhost:4000` (override with `VITE_DEV_API_PROXY_TARGET`), matching how Nginx will proxy it in production.
- Removed: `resetAll()` / demo data seeding — not meaningful against a real database.

Both `npx tsc --noEmit` and `npm run build` were run against the frontend after these changes — **zero errors**, and the production build (SSR bundle) completes successfully.

## Running it locally

```bash
# 1. Backend
cd kmclu-backend
cp .env.example .env        # fill in DATABASE_URL, JWT secrets, etc.
npm install
npx prisma migrate deploy
npm run seed
npm run dev                 # listens on :4000

# 2. Frontend (separate terminal)
cd kmclu-degree-pass-main
cp .env.example .env        # VITE_API_URL=/api is correct for local dev — the Vite proxy forwards it
npm install
npm run dev
```

Open the frontend's dev URL, sign in at `/staff` or `/admin` with the account created by `npm run seed` (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `kmclu-backend/.env`).

## Deploying together

Simplest and most secure setup: **put both apps behind one Nginx host on the same domain**, frontend at `/` and backend at `/api/*`. This means:
- No CORS configuration needed (same origin).
- Cookies work with `sameSite: "lax"` (the default already set in the backend) instead of needing `sameSite: "none"` + cross-site cookie exceptions.
- `VITE_API_URL=/api` in the frontend's production `.env` — no code change needed between environments.

Example Nginx block (extends `kmclu-backend/nginx.conf.example`):
```nginx
server {
    listen 443 ssl http2;
    server_name portal.kmclu.ac.in;
    # ... ssl_certificate lines ...

    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;   # the frontend's Node/SSR server, or a static build
        proxy_set_header Host $host;
    }
}
```

If you'd rather run them on separate subdomains (e.g. `portal.kmclu.ac.in` and `api.kmclu.ac.in`), that works too — just set `VITE_API_URL=https://api.kmclu.ac.in/api`, set `COOKIE_SAMESITE`-equivalent behaviour to `"none"` in `kmclu-backend/src/modules/auth/auth.controller.ts` (`sameSite: "none"`, keep `COOKIE_SECURE=true`), and add the frontend's exact origin to `CORS_ORIGINS`.

## Known follow-ups (not yet done)

- **Prisma CLI dev-dependency advisory**: `npm audit` flags a high-severity stack-exhaustion issue in `deepmerge-ts`, pulled in transitively by `@prisma/config` (used by the `prisma` CLI for config merging). This affects **only the CLI tooling** (`prisma migrate`, `prisma generate` — run locally/at deploy time against files you control), not the `@prisma/client` runtime library your server actually executes. It's present even in the latest stable Prisma release as of this build, so there's no version bump that clears it yet — worth re-running `npm audit` after your next `npm update` to see if upstream has patched it.
- Password-change UI (`POST /api/auth/change-password`) exists on the backend but there's no frontend screen for it yet — staff with `mustChangePassword: true` can currently still use the portal without being forced to change it. Worth adding a forced-change modal in `staff.tsx`/`admin.tsx` before this goes live with real accounts.
- The frontend's admin "Requests" search re-fetches on every keystroke (no debounce) — fine for a college-scale dataset, but worth debouncing if the list grows large.
