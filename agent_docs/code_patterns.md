# Code Patterns

Project-specific conventions derived from `docs/TechDesign-PhotoStudio-MVP.md`.

## Architecture

- **Primary pattern:** PERN npm workspaces monorepo (`packages/shared`, `apps/server`, `apps/client`) in plain JavaScript (ESM).
- Keep SQL queries in `apps/server/src/db/repositories/`, business/media logic in `apps/server/src/services/`, and HTTP validation/transport in `apps/server/src/routes/`.
- Share constants, E.164 helpers, and Joi validation schemas (`edit_projects`, request/response DTOs) through `packages/shared`.

## Data And State

- **Database access (`apps/server`):** Singleton `pg.Pool` (`apps/server/src/db/pool.js`). Always use parameterized SQL (`$1, $2, ...`) and wrap multi-table mutations (such as photo completion + `users.storage_used_bytes` updates) in `withTransaction(client => ...)`.
- **`BIGINT` mapping:** Convert `users.storage_used_bytes` and `users.storage_quota_bytes` using `Number(row.storage_used_bytes)` before returning JSON responses (`photos.size_bytes` and `edited_bytes` are `INTEGER`).
- **Client server-state (`apps/client`):** TanStack Query calling relative `/api/...` endpoints with `credentials: 'include'`.
- **Client editor & upload state (`apps/client`):** Zustand stores for Konva layer ordering, immutable Undo/Redo history stacks, and presigned R2 upload queues.
- **Canvas & Web Worker boundary:** Load R2 images into Konva with `img.crossOrigin = "anonymous"`. Offload `@jsquash/jpeg` and `@jsquash/webp` binary-search Target-KB compression to `apps/client/src/workers/compress.worker.js`.

## Media & Streaming Conventions

- **HEIC fallback:** Check uploaded file magic bytes with `file-type`; if `image/heic` or `image/heif`, decode via `heic-convert` before passing the buffer to `sharp`.
- **Streaming `.zip` exports:** Pipe R2 streams sequentially (concurrency `1–2`) through `sharp().rotate().keepMetadata(false)` (when `stripExif=true`) into `archiver('zip', { zlib: { level: 1 } })`. Never buffer whole batches in RAM.

## Errors And Validation

- Validate all request bodies, query params, and environment variables at the boundary using **Joi**.
- Return user-safe structured errors (`{ error: { code, message } }`) to the UI.
- Log developer context server-side via `pino` with strict redaction of passwords, OTPs, session cookies, phone numbers, and share PINs/tokens.

## Naming

- **Files:** `kebab-case.js` for utilities/routes/services, `PascalCase.jsx` for React components.
- **Database identifiers:** `snake_case` tables and columns in PostgreSQL (`users`, `otp_challenges`, `album_photos`, `edit_projects`, `share_links`), mapped to `camelCase` in JSON payloads.
- **Env vars/constants:** `UPPER_SNAKE_CASE`.

## AI Tool Patterns

*Not applicable — no AI tools or model calls exist in the product.*
