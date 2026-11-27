# Memory

Update this after major decisions, completed phases, or bugs that future agents need to know about. Keep it short. This shared project handoff is separate from a coding tool's private automatic memory.

## Current State

- Current task: Implemented Phase 7C (**Web Share API & Quick-Share Fallback** — `SHR-02`, `BOOTH-03`) across [web-share.js](file:///c:/Users/pwt/Desktop/New%20folder%20(2)/apps/client/src/lib/web-share.js), [PhotoLightbox.jsx](file:///c:/Users/pwt/Desktop/New%20folder%20(2)/apps/client/src/components/gallery/PhotoLightbox.jsx), [HomePage.jsx](file:///c:/Users/pwt/Desktop/New%20folder%20(2)/apps/client/src/components/home/HomePage.jsx), and [PhotoBoothView.jsx](file:///c:/Users/pwt/Desktop/New%20folder%20(2)/apps/client/src/components/booth/PhotoBoothView.jsx).
- Current phase: Phase 7C (`SHR-02` Complete in code/unit+integration tests) → Phase 7D (`SHR-01` Expiring / PIN-Protected `ShareLink`s & Public `/s/:token` View).
- Next step: Plan Phase 7D (`share_links` expiring/PIN endpoints + `/s/:token` viewer).
- Blocked by: Chrome remote debugging (`chrome://inspect/#remote-debugging`) is not enabled for automated browser inspection; `.env` now has live Neon PostgreSQL, Clerk, and Cloudinary Free Tier credentials.

## Decisions

- 2026-11-27 Applied **Cozy Kawaii Stationery** theme to `HomePage.jsx` only (8 hex tokens, `border-2 border-[#C43670]` sticker borders, zero-blur `shadow-[0_2px_0_...]`, no `backdrop-blur`). Kept `gallery-popover-layer` / `gallery-popover-notch` / `gallery-popover-content` classes because `index.css` supplies positioning + enter/exit animations and `PhotoGallery.test.jsx` asserts them; Tailwind v4 utilities override the notch's dark colors. Child components and `index.css` are still dark-themed.

- 2026-11-26 Implemented Phase 7C (`SHR-02`, `BOOTH-03`) Web Share API integration (`sharePhotoBlob` + `resolvePhotoExportFilename` in `apps/client/src/lib/web-share.js`): uses `navigator.canShare({ files })` + `navigator.share` with graceful `AbortError` handling, falls back to `ClipboardItem` + `navigator.clipboard.write` or blob download when unsupported, and wires Lightbox **Share** through `/api/photos/:id/download` (honoring `Strip GPS/EXIF` and `version`) plus Photo Booth post-capture **Share**.

- 2026-11-26 Implemented Phase 7B (`EXP-02`, `SHR-03`) streaming batch `.zip` downloads (`POST /api/exports/zip`): installed `archiver@8.0.0` (ESM named export `ZipArchive`), validates `{ albumId } ^ { photoIds }` (`MAX_BATCH_FILES`), enforces Clerk + resource ownership + non-trashed status, streams objects sequentially (`zlib: { level: 1 }`) through `imageProcessor.prepareDownloadBuffer` (stripping EXIF/GPS by default), deduplicates colliding filenames, and adds Library **Select Multiple -> Download ZIP** plus Album **Download All (.zip)**.

- 2026-11-26 Implemented **30-Day Scheduled Trash & Abandoned Pending Upload Auto-Purge** (`purgeExpiredTrashPhotos`, `purgeAbandonedPendingPhotos`, and `createRetentionCleanup`): atomically removes `> 30 day` trashed photos inside `withTransaction` (`FOR UPDATE SKIP LOCKED`), reclaims `users.storage_used_bytes` via `GREATEST(0, ...)`, cleans up stale `> 60 min` pending uploads without altering quota, deletes returned Cloudinary object keys safely, and runs on server startup/interval with clean `SIGINT`/`SIGTERM` shutdown.

- 2026-11-26 Implemented Phase 7A (`EXP-01` & `SHR-03`) single-photo download endpoint (`GET /api/photos/:id/download?version=original|edited&stripExif=true|false`) with `sharp` EXIF/GPS stripping by default (omitting `.keepMetadata()` so EXIF/IPTC/GPS metadata is stripped while preserving orientation) and Lightbox Download controls (`Strip GPS/EXIF` checked by default, version selector when `editedBytes > 0`).

- 2026-11-26 Implemented Phase 6B (`SIZE-01`–`SIZE-02`, `COMP-01`–`COMP-03`, `IMG-03`) pixel/percentage/preset resizing, iterative `≤ Target KB` binary-search compression (`JPEG`/`WebP` with PNG alpha warning and `0.85x` auto-scale fallback), and `POST /api/photos/:id/save-version` (`overwrite` delta quota math, `copy`, and `revert`).

- 2026-11-26 Implemented Phase 6A (`EDIT-01`–`EDIT-03`, `DES-01`–`DES-03`, `EMOJI-01`–`EMOJI-02`) non-destructive Studio Editor (`GET/PUT /api/photos/:id/editor` persisting `edit_projects` JSONB, immutable Undo/Redo stack, Before/After toggle, tone/transform sliders, text/shape/PiP overlays, and searchable categorized emojis).

- 2026-11-26 Implemented Phase 5 (`BOOTH-01`–`BOOTH-03`) live camera Photo Booth with 10 real-time filter presets (`0%–100%` intensity), Front/Rear switching, mirror toggle, `Off/3s/5s/10s` countdown, and instant Retake / Download / Save-to-Vault (+ optional Album) pipeline.

- 2026-11-26 Implemented Phase 4 (`ALB-01`–`ALB-04`) customizable albums (`/api/albums`, `COALESCE` non-trashed cover fallback, `date_taken_desc`/`date_added_desc`/`name_asc`/`size_desc` sorting, `album_only` vs `with_photos_trash` deletion, and Lightbox Add-to-Album assignment).

- 2026-11-26 Implemented `SRCH-01` & `SRCH-02` gallery search and metadata filtering (`q` keyword across filename/caption/tags, `dateMode` `uploaded|captured` + `from`/`to`, `format`, `sizeBucket`, `orientation`) using parameterized SQL predicates in `photos.queries.js` and `PhotoFilterBar.jsx`.

- 2026-11-26 Implemented `IMG-03` & `SRCH-03` metadata editing (`PATCH /api/photos/:id`) and Lightbox Info Inspector (`filename`, `caption`, `tags`, `capturedAt`, pixel dimensions, aspect ratio, file size) without requiring any SQL migrations (`photos` columns already present in `001_init.sql`).

- 2026-11-26 Switched media storage from Cloudflare R2 to **Cloudinary Free Tier** (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) via signed `POST` `multipart/form-data` direct browser uploads and CDN delivery URLs (`apps/server/src/services/storage/cloudinary-storage.js`), removing `R2_*` env vars.

- 2026-11-17 Approved `docs/PRD-PhotoStudio-MVP.md` and `docs/TechDesign-PhotoStudio-MVP.md` for PhotoStudio MVP (User level B — Developer).
- 2026-11-17 Selected PERN stack in plain JavaScript (ESM) with Joi validation (no TypeScript / `typecheck`): React 19 + Vite PWA (`apps/client`), Express.js + Node.js 22 (`apps/server`), shared Joi schemas (`packages/shared`), and Render Managed PostgreSQL queried via `node-postgres` (`pg.Pool` + raw SQL migrations in `001_init.sql`, no Prisma).
- 2026-11-17 Selected Cloudflare R2 for presigned media storage (`20 MB`/file, `25` batch max, `5 GB`/user quota) and Render (Singapore) for hosting with `/api/*` Static Site proxy rewrite.
- 2026-11-17 Selected `react-konva` + Zustand for `60 fps` layered editing, `@jsquash/jpeg` & `@jsquash/webp` in a Web Worker for `1–3s` `≤ Target KB` compression, and `heic-convert` + `sharp` + `archiver` on the server for HEIC fallback, thumbnails, EXIF GPS stripping, and streaming `.zip` downloads.
- 2026-11-17 Replaced custom manual auth (`Argon2id` + `SmsService` Semaphore/Twilio + `otp_challenges`/`backup_codes`/`trusted_devices`) with **Clerk** (`@clerk/react` `^6.18.9` + `@clerk/express` `^2.1.91`) and JIT PostgreSQL `users` sync (`ensureUser`) for faster development while keeping `5 GB` per-user storage accounting in PostgreSQL.
- 2026-11-17 Set explicit Clerk redirect props (`signInFallbackRedirectUrl="/"`, `signUpFallbackRedirectUrl="/"`, `afterSignOutUrl="/sign-in"`), decoupled `/` rendering (`HomePage` with `<h1>Welcome to PhotoStudio</h1>` and `<UserButton />`) from blocking on `GET /api/auth/me` so signed-in Clerk sessions land on `/` immediately, and removed `DashboardPage.jsx`.
- 2026-11-17 Implemented first vertical slice (**Core Photo Upload, Quota Bar & Thumbnail Gallery**): `@aws-sdk/client-s3` presigned R2 `PUT`/`GET` (`503 STORAGE_NOT_CONFIGURED` guard when `R2_*` unset), `file-type` magic-byte check, `heic-convert` + `sharp` `400px` WebP thumbnailing, `FOR UPDATE` quota transaction locking (`15m` pending reservation + `Number(...)` BIGINT mapping), Express 5 `validateQuery` (`req.validatedQuery`), and `<img crossOrigin="anonymous" />` gallery + lightbox soft-delete UI.
- 2026-11-17 Centralized the Axios REST API connection layer across the monorepo: shared `API_PREFIX` / `API_ENDPOINTS` (`packages/shared/src/endpoints.js`), Express `/api` router registry (`apps/server/src/routes/index.js`), and client `createApiClient` / `uploadExternal` + `createPhotoStudioApi` / `useApiClient` (`apps/client/src/lib/api-client.js` & `api.js`) using `axios` with Clerk Bearer JWT injection, Joi response validation, normalized `ApiClientError` handling, and separated third-party R2 binary `PUT` uploads.
- 2026-11-17 Adopted a hybrid modular layout in `apps/server/src`: feature modules under `src/modules/{health,auth,photos}` (`*.routes.js`, `*.controller.js`, `*.service.js`, `*.queries.js`, and co-located tests) alongside shared `config/`, `db/`, `middleware/` (`requireClerkAuth`, `ensureLocalUser`, `requireStorageConfigured`, Joi `validate*`, global `errorHandler`), cross-feature `services/` (`storage/`, `media/`), and `utils/`, wired via `app.locals.deps`.
- 2026-11-23 Upgraded `apps/server/src/middleware/error-handler.js` (`createErrorHandler`, `createNotFoundHandler`) to return specific developer trigger diagnostics (`code`, `message`, `debug.trigger`, `debug.origin`, `debug.hint`, `debug.database`, `debug.cause`, `debug.stack`, with secret redaction) strictly when `NODE_ENV === 'development'`, while returning safe default responses with no `debug`/stack leaks in `production` (and non-development defaults). Preserved optional `debug` on client `ApiClientError`.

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
- [x] 30-Day Trash View, Restore & Permanent Delete with Quota Reclamation (`IMG-04` UI + API)
- [x] Photo Metadata Edit & Lightbox Info Inspector (`IMG-03` & `SRCH-03` UI + `PATCH /api/photos/:id`)
- [x] Date, Keyword, Format, Size & Orientation Search Filters (`SRCH-01`, `SRCH-02` UI + API)
- [x] Customizable Albums (`ALB-01`–`ALB-04` UI + `/api/albums` + Lightbox assignment)
- [x] Live Camera Photo Booth & real-time filters (`BOOTH-01`–`BOOTH-03`)
- [x] Studio Editor: non-destructive adjustments, overlays, shapes/text, searchable emojis & `edit_projects` persistence (`EDIT`, `DES`, `EMOJI`)
- [x] Studio Editor Export: pixel resize, `≤ Target KB` compressor & Save as Copy / Overwrite (`SIZE`, `COMP`)
- [x] 30-day Scheduled Trash & Pending Upload Auto-Purge
- [x] Single photo download & EXIF GPS stripping (`EXP-01`, `SHR-03` UI + `GET /api/photos/:id/download`)
- [x] Streaming `.zip` batch downloads (`EXP-02` Library multi-select & Album **Download All** + `POST /api/exports/zip`)
- [x] Web Share API & Quick-Share fallback (`SHR-02`, `BOOTH-03` Lightbox & Photo Booth Share)
- [ ] `ShareLink` (PIN/expiry/revoke) & public `/s/:token` viewer (`SHR-01`)
- [ ] Launch & cross-browser checks
