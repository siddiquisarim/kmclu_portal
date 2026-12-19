# KMCLU Script Portal — Backend

Production backend for the document-request workflow used by
`kmclu-degree-pass` (degree certificates, TC, transcripts, corrections,
etc.). Replaces the frontend's `localStorage`-based `src/lib/store.ts` /
`src/lib/auth.ts` with a real API: **Node.js + Express + TypeScript +
PostgreSQL (Prisma) + Redis**.

The business logic (stages, departments, fees, denial reasons, hostel-only
stage) is kept byte-for-byte identical to `src/lib/catalog.data.ts` →
mirrored from `src/lib/store.ts` in the original repo, so behaviour doesn't
change during migration — only where the data lives.

## 1. Architecture

```
src/
  config/        env validation (fails fast on weak/missing secrets), logger
  lib/prisma.ts  Prisma client singleton
  middleware/    auth (JWT+cookies), rbac, csrf, rate limiting, upload, security headers, error handler
  modules/
    auth/        login, refresh rotation, logout, change-password
    catalog/     services/courses/departments/denial-reasons (static reference data)
    requests/    public submission, tracking, payment confirmation
    staff/       role/department-scoped approval queues + approve/deny
    admin/       full overrides, user management, stats, audit log
    documents/   certificate download (public, tracking-code gated)
    audit/       immutable audit trail writer
    health/      liveness/readiness for Nginx / process manager
```

Each module follows **routes → controller → service** so business rules
live in one testable place, not scattered across route handlers.

## 2. Security measures implemented

| Concern | Mitigation |
|---|---|
| Passwords | bcrypt, 12 rounds, min 10 chars incl. upper/lower/digit |
| Sessions | Short-lived (15m) JWT access token in `httpOnly` cookie; opaque refresh token, hashed at rest, **rotated on every use**, reuse triggers full session revocation for that user (theft detection) |
| Instant revocation | Access tokens are re-checked against DB `tokenVersion`/`active` every ~30s (cached) — disabling a staff account or forcing logout takes effect almost immediately, not just at token expiry |
| CSRF | Double-submit cookie (`kmclu_csrf`), required on every mutating request |
| Brute force | Per-IP+email login rate limit (8/15min) **and** per-account lockout (15min after 8 bad attempts) |
| Enumeration | Public "track my request" and "submit request" endpoints are separately, tightly rate-limited |
| File uploads | Whitelisted MIME types only, size-capped, server-generated filenames (no path traversal / overwrite), **magic-byte sniffing** (rejects a `.pdf`-declared file that isn't actually a PDF), SHA-256 checksum stored per file |
| Path traversal | Downloads only ever resolve DB-stored, server-generated filenames — client input never touches the filesystem path |
| SQL injection | Prisma parameterised queries throughout, zero raw SQL with interpolated input |
| XSS / headers | `helmet` (CSP, HSTS, frame-ancestors none, referrer policy), no inline scripts allowed |
| CORS | Explicit origin whitelist (`CORS_ORIGINS`), credentials only for whitelisted origins, never `*` |
| Mass assignment | Every input validated + whitelisted via `zod` before touching the DB |
| Secrets | Server refuses to boot if `JWT_*_SECRET` are short/missing — no silent fallback to a default secret |
| Audit trail | Every login, request action, admin override, and user-management change is written to an immutable `AuditLog` table with actor, IP, and timestamp |
| DoS | Tiered rate limits (general API, login, track, submit), body-size caps, `keepAliveTimeout`/`headersTimeout` tuned against slowloris, `trust proxy` configured for accurate client IPs behind Nginx |

## 3. Prerequisites on the college server

- Node.js 20 LTS
- PostgreSQL 14+
- Redis (recommended — required if you run more than one Node process/PM2 cluster instance)
- Nginx as reverse proxy + TLS termination (Let's Encrypt)

## 4. First-time setup

```bash
cp .env.example .env
# Edit .env:
#  - DATABASE_URL to your Postgres instance
#  - JWT_ACCESS_SECRET / JWT_REFRESH_SECRET: generate with `openssl rand -hex 32` (run twice, use different values)
#  - CORS_ORIGINS: the real frontend URL(s)
#  - SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD: temporary, removed after first seed

npm install
npx prisma migrate deploy   # creates all tables
npm run seed                # loads services/courses/departments + bootstrap admin
npm run build
npm start                   # or use PM2 / Docker, see below
```

Log in as the seeded admin, then **immediately** change the password
(`POST /api/auth/change-password`) and remove `SEED_ADMIN_EMAIL` /
`SEED_ADMIN_PASSWORD` from `.env`. Create the real HOD/library/proctor/
finance/hostel/coe accounts from the admin panel — they're all forced to
change their password on first login (`mustChangePassword`).

## 5. Deployment options

### Option A — Docker (recommended, isolates Postgres/Redis versions from the rest of the server)
```bash
cp .env.example .env   # fill in as above, plus POSTGRES_PASSWORD
docker compose up -d --build
docker compose exec api npx prisma migrate deploy
docker compose exec api npm run seed
```

### Option B — PM2 on bare metal (if Postgres/Redis are already managed on the box, e.g. alongside your .NET/Laravel services)
```bash
npm install -g pm2
npm run build
pm2 start ecosystem.config.js
pm2 save
pm2 startup   # follow the printed instructions to survive reboots
```
`ecosystem.config.js` runs 2 cluster instances — set `REDIS_URL` so rate
limiting is shared correctly across them.

### Nginx
Use `nginx.conf.example` as a starting point — proxies a dedicated
subdomain (e.g. `api.kmclu.ac.in`) to the Node process, forces HTTPS,
and adds an edge-level rate limit as a second line of defence.

## 6. Adapting the frontend

The current frontend (`src/lib/store.ts`, `src/lib/auth.ts`) reads/writes
`localStorage` directly. To point it at this backend:

1. Replace direct `localStorage` calls with `fetch(..., { credentials: "include" })` against the endpoints below. Keep the same function *names* (`createRequest`, `actOn`, `login`, etc.) as thin wrappers so components don't need to change.
2. On every mutating call, read the `kmclu_csrf` cookie and send it as the `X-CSRF-Token` header (it's `httpOnly: false` specifically for this).
3. `request.tsx`'s document picker currently reads files as base64 `data_url`s. Switch it to build a `FormData` with the raw `File` objects (field name `documents`, repeated) plus a parallel `doc_types` field per file, and `POST /api/requests` as `multipart/form-data` — this avoids bloating your DB/localStorage with base64 blobs and is what the backend expects.
4. `auth.ts`'s `currentUser()` becomes `GET /api/auth/me` (cookie-based, no token to manage manually).

### Key endpoints

| Purpose | Method & path |
|---|---|
| Submit a request | `POST /api/requests` (multipart) |
| Track a request | `GET /api/requests/track?tracking_code=...` or `?enrollment_no=&roll_no=&dob=` |
| Confirm payment | `POST /api/requests/:id/pay` `{ tracking_code, reference? }` |
| Download certificate | `GET /api/documents/:id/certificate?tracking_code=...` |
| Staff login | `POST /api/auth/login` `{ email, password }` |
| Staff queue | `GET /api/staff/queue` (role-scoped, HOD auto-scoped to their department) |
| Approve/deny | `POST /api/staff/requests/:id/action` `{ action, reason? }` (+ `certificate` file for COE approvals) |
| Admin: list/edit any request | `GET/PATCH /api/admin/requests/:id`, `POST /api/admin/requests/:id/stage` |
| Admin: manage staff accounts | `GET/POST/PATCH/DELETE /api/admin/users` |
| Admin: stats | `GET /api/admin/stats` |
| Admin: audit log | `GET /api/admin/audit-log` |
| Reference data | `GET /api/catalog/{services,courses,departments,doc-types}` |

All responses are `{ data: ... }` (or `{ data, meta: { total, page, pageSize } }` for paginated lists); errors are `{ error: { code, message, details? } }`.

## 7. Operational notes

- **Backups**: put nightly `pg_dump` on a cron job, and back up `storage/uploads` + `storage/certificates` (or point them at network storage) — these directories hold the actual submitted documents and issued certificates.
- **Multiple apps on one server**: you mentioned this server also runs a .NET/Laravel stack for the college site — this backend is fully self-contained behind its own subdomain/port, so it won't collide; just give it its own Postgres database and Nginx `server{}` block.
- **This build was assembled in a sandboxed environment without access to `binaries.prisma.sh`**, so `prisma generate`/`migrate` couldn't be executed here as a final check. Run `npm install && npx prisma generate && npx prisma migrate dev` on your machine first — standard Prisma workflow, nothing unusual in the schema — and let me know if anything doesn't compile so I can fix it directly.
