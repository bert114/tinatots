# Code Patterns

Project-specific conventions derived from `docs/TechDesign-PhotoStudio-MVP.md`.

## Architecture

- **Primary pattern:** PERN npm workspaces monorepo (`packages/shared`, `apps/server`, `apps/client`) in plain JavaScript (ESM).
- Organize `apps/server/src` in a **hybrid modular structure**: feature folders under `apps/server/src/modules/<feature>/` (`<feature>.routes.js`, `<feature>.controller.js`, `<feature>.service.js`, `<feature>.queries.js`, `<feature>.helpers.js`, and tests) alongside shared cross-cutting `config/`, `db/` (`pool.js`, `migrate.js`, `migrations/`), `middleware/`, `services/` (`storage/`, `media/`), and `utils/`.
- Share constants and Joi validation schemas (`edit_projects`, request/response DTOs) through `packages/shared`.

## Data And State

- **Database access (`apps/server`):** Singleton `pg.Pool` (`apps/server/src/db/pool.js`). Always use parameterized SQL (`$1, $2, ...`) and wrap multi-table mutations (such as photo completion + `users.storage_used_bytes` updates) in `withTransaction(client => ...)`.
- **`BIGINT` mapping:** Convert `users.storage_used_bytes` and `users.storage_quota_bytes` using `Number(row.storage_used_bytes)` before returning JSON responses (`photos.size_bytes` and `edited_bytes` are `INTEGER`).
- **Clerk auth & JIT sync (`apps/server` & `apps/client`):** Frontend reads `useAuth().getToken()` and attaches `Authorization: Bearer <token>` on `/api/*` requests; Express runs `clerkMiddleware()` + `requireClerkAuth` + `ensureLocalUser` to verify JWTs and upsert the PostgreSQL `users` quota row.
- **Client server-state (`apps/client`):** TanStack Query calling relative `/api/...` endpoints with `credentials: 'include'` and Clerk Bearer JWTs.
- **Client editor & upload state (`apps/client`):** Zustand stores for Konva layer ordering, immutable Undo/Redo history stacks, and signed Cloudinary upload queues.
- **Canvas & Web Worker boundary:** Load Cloudinary images into Konva with `img.crossOrigin = "anonymous"`. Offload `@jsquash/jpeg` and `@jsquash/webp` binary-search Target-KB compression to `apps/client/src/workers/compress.worker.js`.

## Media & Streaming Conventions

- **HEIC fallback:** Check uploaded file magic bytes with `file-type`; if `image/heic` or `image/heif`, decode via `heic-convert` before passing the buffer to `sharp`.
- **Streaming `.zip` exports:** Pipe Cloudinary streams sequentially (concurrency `1–2`) through `sharp().rotate().keepMetadata(false)` (when `stripExif=true`) into `archiver('zip', { zlib: { level: 1 } })`. Never buffer whole batches in RAM.

## Errors And Validation

- Validate all request bodies, query params, and environment variables at the boundary using **Joi**.
- Return user-safe structured errors (`{ error: { code, message } }`) to the UI.
- Log developer context server-side via `pino` with strict redaction of authorization headers, passwords, cookies, and share PINs/tokens.

## Naming

- **Files:** `kebab-case.js` for utilities/routes/services, `PascalCase.jsx` for React components.
- **Database identifiers:** `snake_case` tables and columns in PostgreSQL (`users`, `albums`, `photos`, `album_photos`, `edit_projects`, `share_links`), mapped to `camelCase` in JSON payloads.
- **Env vars/constants:** `UPPER_SNAKE_CASE`.

## AI Tool Patterns

*Not applicable — no AI tools or model calls exist in the product.*
