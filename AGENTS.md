# AGENTS.md — PhotoStudio

## Project

- **What this is:** A secure, non-destructive PERN Responsive Web App / PWA combining SMS-2FA-protected photo management, a live-filter Photo Booth, customizable albums, date/EXIF search, a layered Studio Editor (`60 fps` Konva canvas + WASM `≤ Target KB` compressor), batch `.zip` downloads, and expiring/PIN share links.
- **Who it is for:** Everyday users organizing/sharing event photos, social media creators adding overlays/designs/emojis, and students/professionals needing exact pixel resizing and `≤ Target KB` compression for portals.

## Commands

- `npm run db:migrate -w apps/server` — Runs sequential `.sql` migrations (`apps/server/src/db/migrations/001_init.sql`) via the custom `pg` migration runner (`apps/server` uses `node-postgres` `pg.Pool`, **not** Prisma). Requires a valid `.env` `DATABASE_URL`.
- `SMS_PROVIDER_MODE=mock npm run dev` (or `$env:SMS_PROVIDER_MODE='mock'; npm run dev` in PowerShell) — Runs local Vite (`apps/client`, `:5173` or next free port) + Express (`apps/server`, `:4000`) dev servers using `MockConsoleProvider`.
- `SMS_PROVIDER_MODE=mock npm test` — Runs unit, React Testing Library, and Supertest integration tests across workspaces without external SMS requests.

## Read first — when relevant

- Product scope or acceptance criteria: `docs/PRD-PhotoStudio-MVP.md`.
- Architecture or integration choices: `docs/TechDesign-PhotoStudio-MVP.md`.
- Non-obvious product constraints: `agent_docs/project_brief.md`.
- Stack-specific setup: `agent_docs/tech_stack.md`.
- Project code conventions: `agent_docs/code_patterns.md`.
- Choosing or troubleshooting checks: `agent_docs/testing.md`.

Read only the documents needed for the task. Current progress belongs in `MEMORY.md`.

## Gotchas

- **No ORM (`pg.Pool` parameterized SQL only):** `apps/server` uses `node-postgres` (`pg.Pool`) with raw `.sql` migrations (`001_init.sql`). Always use `$1, $2, ...` placeholders and `withTransaction(client => ...)` for multi-statement quota/photo updates—never string interpolation.
- **Plain JavaScript (ESM) + Joi validation (no TypeScript):** All workspaces (`packages/shared`, `apps/server`, `apps/client`) run plain `.js`/`.jsx` ESM without `tsc` or `typecheck`. Validate external payloads, environment variables, and shared API schemas using `joi`.
- **`BIGINT` JSON serialization in `pg`:** PostgreSQL `BIGINT` columns (`users.storage_used_bytes`, `users.storage_quota_bytes`) are returned as strings by `pg`. Always convert them with `Number(...)` in the repository/DTO layer (`photos.size_bytes` and `edited_bytes` are 32-bit `INTEGER`).
- **Pending upload & overwrite quota math:** `POST /api/photos/presign-batch` must include active `status = 'pending'` uploads (`created_at > NOW() - INTERVAL '15 minutes'`) when checking the `5 GB` (`5,368,709,120` bytes) user cap. When saving an edit in `"overwrite"` mode, update `users.storage_used_bytes` by the delta (`newEditedBytes - oldPhoto.edited_bytes`), never by adding the full size again. System thumbnails are excluded from quota.
- **Prebuilt `sharp` does not decode `HEIC/HEIF`:** Standard prebuilt `sharp` binaries omit `libheif`. When magic-byte validation detects `image/heic` or `image/heif`, decode via `heic-convert` into a JPEG/PNG buffer before passing to `sharp`.
- **Canvas CORS tainting with Cloudflare R2:** Every client `Image` / Konva image loader fetching presigned R2 URLs must set `img.crossOrigin = "anonymous"` (paired with R2 bucket CORS) or `<canvas>.toBlob()` / `getImageData()` will throw a security error during export and Target-KB compression.
- **Never buffer batch `.zip` exports in memory:** On `POST /api/exports/zip`, stream R2 objects sequentially (concurrency `1–2`) through `sharp().rotate().keepMetadata(false)` (when `stripExif=true`) into `archiver('zip', { zlib: { level: 1 } })` to avoid OOM crashes on Render's starter RAM tier.
- **Same-origin `/api/*` proxy required on Render:** Because `.onrender.com` is on the Public Suffix List, `photostudio-client` (Render Static Site) must proxy `/api/* -> https://photostudio-server.onrender.com/api/:splat` before `/* -> /index.html` so `HttpOnly; Secure; SameSite=Lax` cookies work across browser requests.
- **Optional `SEMAPHORE_SENDER_NAME` fallback:** If `SEMAPHORE_SENDER_NAME` is blank or unset, `SemaphoreProvider` must omit `sendername` from the request payload so Semaphore defaults to its shared `SEMAPHORE` sender ID while custom Sender ID approval is pending.

## Protected areas

Keep secrets, credentials (`SESSION_SECRET`, `OTP_SECRET`, `R2_SECRET_ACCESS_KEY`, `SEMAPHORE_API_KEY`, `TWILIO_AUTH_TOKEN`), private logs, and production data out of commits and unapproved transmissions. Preserve unrelated working-tree changes.

Within the requested scope, continue through local implementation, affected checks, and fixes without repeated approval. Changing auth, storage, infrastructure (`render.yaml`), or migration source (`001_init.sql`) is distinct from applying it to a live system. Before an external SMS send (`SMS_PROVIDER_MODE=live`), live R2 bucket mutation, Render deployment, production database migration, destructive data operation, or access change, confirm that the action and target are covered by the user's authorization. Ask only for missing authorization or a consequential decision; a multi-file edit alone is not an approval boundary.

## Done means

Complete the requested behavior, run checks appropriate to the changed area, and fix failures caused by the change. For runtime work, exercise the relevant user journey when the environment permits it. Reuse still-valid results; repeat checks when code changes or new evidence justifies it.

Report the outcome, actual checks and limitations, and rollback notes when relevant. If completion is blocked, identify the concrete blocker and remaining work rather than presenting an unchecked implementation as finished.
