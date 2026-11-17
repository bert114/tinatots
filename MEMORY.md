# Memory

Update this after major decisions, completed phases, or bugs that future agents need to know about. Keep it short. This shared project handoff is separate from a coding tool's private automatic memory.

## Current State

- Current task: Phase 1 migrated to `apps/server`, `apps/client`, plain JavaScript (ESM), and Joi validation (`001_init.sql` schema & migration runner, `GET /api/health`, and React + Vite PWA shell).
- Current phase: Phase 1 (Complete — pending local `.env` DB migration run) → Phase 2 (`AUTH-01`–`AUTH-04` Registration, Login & SMS 2FA).
- Next step: Configure local `.env` (`DATABASE_URL`) and run `npm run db:migrate -w apps/server`, then propose and build Phase 2 (`AUTH-01`–`AUTH-04` with `SmsService` mock/live adapters).
- Blocked by: Local PostgreSQL 18 (`postgresql-x64-18`) requires `.env` `DATABASE_URL` password before `npm run db:migrate -w apps/server` can execute against a live DB; Chrome remote debugging (`chrome://inspect/#remote-debugging`) was not active for live browser viewport verification.

## Decisions

- 2026-11-17 Approved `docs/PRD-PhotoStudio-MVP.md` and `docs/TechDesign-PhotoStudio-MVP.md` for PhotoStudio MVP (User level B — Developer).
- 2026-11-17 Selected PERN stack in plain JavaScript (ESM) with Joi validation (no TypeScript / `typecheck`): React 19 + Vite PWA (`apps/client`), Express.js + Node.js 22 (`apps/server`), shared Joi schemas (`packages/shared`), and Render Managed PostgreSQL queried via `node-postgres` (`pg.Pool` + raw SQL migrations in `001_init.sql`, no Prisma).
- 2026-11-17 Selected Cloudflare R2 for presigned media storage (`20 MB`/file, `25` batch max, `5 GB`/user quota) and Render (Singapore) for hosting with `/api/*` Static Site proxy rewrite for `SameSite=Lax` cookies.
- 2026-11-17 Selected `react-konva` + Zustand for `60 fps` layered editing, `@jsquash/jpeg` & `@jsquash/webp` in a Web Worker for `1–3s` `≤ Target KB` compression, and `heic-convert` + `sharp` + `archiver` on the server for HEIC fallback, thumbnails, EXIF GPS stripping, and streaming `.zip` downloads.
- 2026-11-17 Selected unified `SmsService` adapter (`SemaphoreProvider` for `+63` with optional `SEMAPHORE_SENDER_NAME` fallback, `TwilioProvider` for global E.164, `MockConsoleProvider` for local/CI).
- 2026-11-17 Removed TypeScript, `tsx`, and `zod` in favor of native Node ESM `.js` + Vite `.jsx` + `joi` (`^18.3.2`) + `vitest` (`^5.1.0`), achieving 0 production vulnerabilities (`npm audit --omit=dev`). Configured `helmet` with `frameguard: { action: 'deny' }` so `X-Frame-Options: DENY` matches the Tech Design.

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
- [x] Core PostgreSQL schema & migration runner code (`001_init.sql` + `pg.Pool` + `migrate.ts` — live DB apply pending `.env` `DATABASE_URL`)
- [ ] Auth & SMS 2FA (`AUTH-01`–`AUTH-04` with `SmsService`, backup codes, rate limits)
- [ ] Photo CRUD, R2 presigned upload, HEIC/`sharp` thumbnails, Search & 30-day Trash (`IMG`, `SRCH`)
- [ ] Customizable Albums (`ALB-01`–`ALB-04`)
- [ ] Live Camera Photo Booth & real-time filters (`BOOTH-01`–`BOOTH-03`)
- [ ] Studio Editor: adjustments, overlays, shapes/text, emojis, resize & `≤ Target KB` WASM compressor (`EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`)
- [ ] Single/streaming `.zip` downloads, `ShareLink` (PIN/expiry/revoke), Web Share API & EXIF GPS stripping (`EXP`, `SHR`)
- [ ] Launch & cross-browser checks
