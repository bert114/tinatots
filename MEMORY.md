# Memory

Update this after major decisions, completed phases, or bugs that future agents need to know about. Keep it short. This shared project handoff is separate from a coding tool's private automatic memory.

## Current State

- Current task: Implemented first end-to-end photo vertical slice (**Core Photo Upload, `5 GB` Quota Bar & Thumbnail Gallery** — `IMG-01` & `IMG-02` core) on `/` (`HomePage.jsx` + `UploadDropzone`, `QuotaBadge`, `PhotoGrid`, `PhotoLightbox`, shared `photos.js` Joi contracts, `r2-storage.js`, `image-processor.js`, `photos-repo.js`, `routes/photos.js`).
- Current phase: Phase 3A (Core Photo Upload & Gallery Complete in code/unit+integration tests) → Phase 3B (`SRCH` Search/Date/EXIF Filters, Metadata Edit & 30-day Trash Restore/Purge UI).
- Next step: Add Cloudflare `R2_*` credentials (with bucket CORS) alongside `DATABASE_URL` and Clerk keys in `.env`, run `npm run db:migrate -w apps/server`, test live Clerk login -> photo upload -> thumbnail gallery -> Move to Trash at `1280×800` & `390×844` (`npm run dev`), then plan Phase 3B (`SRCH` + Trash restore/purge).
- Blocked by: Local PostgreSQL 18 (`postgresql-x64-18`) awaits `.env` `DATABASE_URL` password for live DB migration/E2E runs; live browser upload/lightbox checks await `.env` Clerk + Cloudflare R2 bucket credentials; Chrome remote debugging (`chrome://inspect/#remote-debugging`) is not enabled for automated browser inspection.

## Decisions

- 2026-11-17 Approved `docs/PRD-PhotoStudio-MVP.md` and `docs/TechDesign-PhotoStudio-MVP.md` for PhotoStudio MVP (User level B — Developer).
- 2026-11-17 Selected PERN stack in plain JavaScript (ESM) with Joi validation (no TypeScript / `typecheck`): React 19 + Vite PWA (`apps/client`), Express.js + Node.js 22 (`apps/server`), shared Joi schemas (`packages/shared`), and Render Managed PostgreSQL queried via `node-postgres` (`pg.Pool` + raw SQL migrations in `001_init.sql`, no Prisma).
- 2026-11-17 Selected Cloudflare R2 for presigned media storage (`20 MB`/file, `25` batch max, `5 GB`/user quota) and Render (Singapore) for hosting with `/api/*` Static Site proxy rewrite.
- 2026-11-17 Selected `react-konva` + Zustand for `60 fps` layered editing, `@jsquash/jpeg` & `@jsquash/webp` in a Web Worker for `1–3s` `≤ Target KB` compression, and `heic-convert` + `sharp` + `archiver` on the server for HEIC fallback, thumbnails, EXIF GPS stripping, and streaming `.zip` downloads.
- 2026-11-17 Replaced custom manual auth (`Argon2id` + `SmsService` Semaphore/Twilio + `otp_challenges`/`backup_codes`/`trusted_devices`) with **Clerk** (`@clerk/react` `^6.18.9` + `@clerk/express` `^2.1.91`) and JIT PostgreSQL `users` sync (`ensureUser`) for faster development while keeping `5 GB` per-user storage accounting in PostgreSQL.
- 2026-11-17 Set explicit Clerk redirect props (`signInFallbackRedirectUrl="/"`, `signUpFallbackRedirectUrl="/"`, `afterSignOutUrl="/sign-in"`), decoupled `/` rendering (`HomePage` with `<h1>Welcome to PhotoStudio</h1>` and `<UserButton />`) from blocking on `GET /api/auth/me` so signed-in Clerk sessions land on `/` immediately, and removed `DashboardPage.jsx`.
- 2026-11-17 Implemented first vertical slice (**Core Photo Upload, Quota Bar & Thumbnail Gallery**): `@aws-sdk/client-s3` presigned R2 `PUT`/`GET` (`503 STORAGE_NOT_CONFIGURED` guard when `R2_*` unset), `file-type` magic-byte check, `heic-convert` + `sharp` `400px` WebP thumbnailing, `FOR UPDATE` quota transaction locking (`15m` pending reservation + `Number(...)` BIGINT mapping), Express 5 `validateQuery` (`req.validatedQuery`), and `<img crossOrigin="anonymous" />` gallery + lightbox soft-delete UI.
- 2026-11-17 Centralized the Axios REST API connection layer across the monorepo: shared `API_PREFIX` / `API_ENDPOINTS` (`packages/shared/src/endpoints.js`), Express `/api` router registry (`apps/server/src/routes/index.js`), and client `createApiClient` / `uploadExternal` + `createPhotoStudioApi` / `useApiClient` (`apps/client/src/lib/api-client.js` & `api.js`) using `axios` with Clerk Bearer JWT injection, Joi response validation, normalized `ApiClientError` handling, and separated third-party R2 binary `PUT` uploads.
- 2026-11-17 Adopted a hybrid modular layout in `apps/server/src`: feature modules under `src/modules/{health,auth,photos}` (`*.routes.js`, `*.controller.js`, `*.service.js`, `*.queries.js`, and co-located tests) alongside shared `config/`, `db/`, `middleware/` (`requireClerkAuth`, `ensureLocalUser`, `requireStorageConfigured`, Joi `validate*`, global `errorHandler`), cross-feature `services/` (`storage/`, `media/`), and `utils/`, wired via `app.locals.deps`.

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
- [x] Core Photo Upload, `5 GB` Quota Bar, HEIC/`sharp` WebP Thumbnails, Gallery Grid & Lightbox Soft-Delete (`IMG-01`, `IMG-02` core)
- [ ] Metadata Edit, Date/EXIF Search & 30-day Trash Restore/Permanent Purge UI (`IMG-03`, `IMG-04`, `SRCH`)
- [ ] Customizable Albums (`ALB-01`–`ALB-04`)
- [ ] Live Camera Photo Booth & real-time filters (`BOOTH-01`–`BOOTH-03`)
- [ ] Studio Editor: adjustments, overlays, shapes/text, emojis, resize & `≤ Target KB` WASM compressor (`EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`)
- [ ] Single/streaming `.zip` downloads, `ShareLink` (PIN/expiry/revoke), Web Share API & EXIF GPS stripping (`EXP`, `SHR`)
- [ ] Launch & cross-browser checks
