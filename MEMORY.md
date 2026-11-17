# Memory

Update this after major decisions, completed phases, or bugs that future agents need to know about. Keep it short. This shared project handoff is separate from a coding tool's private automatic memory.

## Current State

- Current task: Configured Clerk post-login/post-sign-up redirect to `/` and simplified the Homepage (`apps/client/src/components/home/HomePage.jsx`) to a centered `<h1>Welcome to PhotoStudio</h1>` with a top-right Clerk `<UserButton />` while keeping `GET /api/auth/me` PostgreSQL JIT sync non-blocking in the background.
- Current phase: Phase 2 (Clerk Auth + Homepage Redirect Complete — pending live `.env` Clerk keys & PostgreSQL DB migration verification in browser) → Phase 3 (`IMG` & `SRCH` Photo CRUD, R2 Presigned Upload & Search).
- Next step: Verify `.env` contains valid `DATABASE_URL` and Clerk keys (`CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`), run `npm run db:migrate -w apps/server`, test live Clerk Sign-In -> `/` redirect in browser (`npm run dev`), and propose Phase 3 Photo CRUD & R2 uploads.
- Blocked by: Local PostgreSQL 18 (`postgresql-x64-18`) awaits `.env` `DATABASE_URL` password for live DB migration/E2E runs; live Clerk UI awaits `.env` Clerk keys; Chrome remote debugging (`chrome://inspect/#remote-debugging`) is not enabled for automated browser inspection.

## Decisions

- 2026-11-17 Approved `docs/PRD-PhotoStudio-MVP.md` and `docs/TechDesign-PhotoStudio-MVP.md` for PhotoStudio MVP (User level B — Developer).
- 2026-11-17 Selected PERN stack in plain JavaScript (ESM) with Joi validation (no TypeScript / `typecheck`): React 19 + Vite PWA (`apps/client`), Express.js + Node.js 22 (`apps/server`), shared Joi schemas (`packages/shared`), and Render Managed PostgreSQL queried via `node-postgres` (`pg.Pool` + raw SQL migrations in `001_init.sql`, no Prisma).
- 2026-11-17 Selected Cloudflare R2 for presigned media storage (`20 MB`/file, `25` batch max, `5 GB`/user quota) and Render (Singapore) for hosting with `/api/*` Static Site proxy rewrite.
- 2026-11-17 Selected `react-konva` + Zustand for `60 fps` layered editing, `@jsquash/jpeg` & `@jsquash/webp` in a Web Worker for `1–3s` `≤ Target KB` compression, and `heic-convert` + `sharp` + `archiver` on the server for HEIC fallback, thumbnails, EXIF GPS stripping, and streaming `.zip` downloads.
- 2026-11-17 Replaced custom manual auth (`Argon2id` + `SmsService` Semaphore/Twilio + `otp_challenges`/`backup_codes`/`trusted_devices`) with **Clerk** (`@clerk/react` `^6.18.9` + `@clerk/express` `^2.1.91`) and JIT PostgreSQL `users` sync (`ensureUser`) for faster development while keeping `5 GB` per-user storage accounting in PostgreSQL.
- 2026-11-17 Set explicit Clerk redirect props (`signInFallbackRedirectUrl="/"`, `signUpFallbackRedirectUrl="/"`, `afterSignOutUrl="/sign-in"`), decoupled `/` rendering (`HomePage` with `<h1>Welcome to PhotoStudio</h1>` and `<UserButton />`) from blocking on `GET /api/auth/me` so signed-in Clerk sessions land on `/` immediately, and removed `DashboardPage.jsx`.

## AI / Tooling Decisions

- 2026-11-17 Product AI scope is **none** (deterministic image editing, compression, and search only). AI is used strictly for development assistance in Google Antigravity.

## Open Decisions (Non-Blocking for Initial Scaffold)

- Exact monthly dollar ceiling for Render Starter services and SMS credits during beta (`TBD` — decide before live beta launch).
- Exact beta launch target date within the 4–8 week MVP window (`TBD`).
- Formal Philippine Data Privacy Act (RA 10173) / GDPR privacy policy text and automated account deletion scope (`TBD` before public beta).

## Known Issues

- `npm run db:migrate -w apps/server` has been unit-tested with a fake `PoolClient`, and fails against `localhost:5432` without a valid `.env` `DATABASE_URL` password (`password authentication failed for user "postgres"`).
- `npm audit` still reports 3 moderate dev-only advisories under `workbox-build` (`glob`/`minimatch`); production dependencies (`npm audit --omit=dev`) have 0 vulnerabilities.
- Vite dev server fell back to port `5174` when `5173` was already in use during dev startup.

## Completed

- [x] Initial PERN monorepo scaffold (`package.json`, `packages/shared`, `apps/server`, `apps/client` in plain JS + Joi)
- [x] Core PostgreSQL schema & migration runner code (`001_init.sql` + `pg.Pool` + `migrate.js` — live DB apply pending `.env` `DATABASE_URL`)
- [x] Clerk Auth & SMS 2FA integration (`@clerk/react` + `@clerk/express` + JIT `users` quota sync; live Clerk keys pending `.env`)
- [ ] Photo CRUD, R2 presigned upload, HEIC/`sharp` thumbnails, Search & 30-day Trash (`IMG`, `SRCH`)
- [ ] Customizable Albums (`ALB-01`–`ALB-04`)
- [ ] Live Camera Photo Booth & real-time filters (`BOOTH-01`–`BOOTH-03`)
- [ ] Studio Editor: adjustments, overlays, shapes/text, emojis, resize & `≤ Target KB` WASM compressor (`EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`)
- [ ] Single/streaming `.zip` downloads, `ShareLink` (PIN/expiry/revoke), Web Share API & EXIF GPS stripping (`EXP`, `SHR`)
- [ ] Launch & cross-browser checks
