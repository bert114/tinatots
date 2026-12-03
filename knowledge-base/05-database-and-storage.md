# 05 — Database Schema, Storage Pipeline & Environment Contract

> Verified against `apps/server/src/db/migrations/001_init.sql`, `apps/server/src/db/pool.js`, `apps/server/src/services/storage/cloudinary-storage.js`, `apps/server/src/services/media/image-processor.js`, `apps/server/src/services/zip/zip-exporter.js`, `apps/server/src/config/env.js`, and `.env.example`.

---

## 1. PostgreSQL Schema (`apps/server/src/db/migrations/001_init.sql`)

Database access uses `node-postgres` (`pg.Pool`) with raw parameterized SQL (`$1, $2, ...`) and `withTransaction(client => ...)` — **no ORM**. Migrations run sequentially via `npm run db:migrate -w apps/server` (`apps/server/src/db/migrate.js`).

| Table | Primary Key | Key Columns & Purpose |
| --- | --- | --- |
| `users` | `id TEXT` (Clerk `user_*`) | `email`, `username`, `storage_used_bytes BIGINT` (default `0`), `storage_quota_bytes BIGINT` (default `5368709120`), timestamps. **No `password_hash`** (Clerk owns auth/MFA). |
| `albums` | `id TEXT` | `user_id` FK -> `users(id)`, `title`, `description`, `custom_date TIMESTAMPTZ`, `cover_photo_id`, `sort_preference` (default `'date_taken_desc'`). Index: `idx_albums_user_date`. |
| `photos` | `id TEXT` | `user_id` FK -> `users(id)`, `status` (`'pending' \| 'ready'`), `original_key`, `edited_key`, `thumbnail_key`, `filename`, `mime_type`, `size_bytes INTEGER`, `edited_bytes INTEGER`, `width`, `height`, `captured_at`, `exif_json JSONB`, `tags TEXT[]`, `caption`, `is_trashed BOOLEAN`, `trashed_at`. Indexes: `idx_photos_user_trashed_created`, `idx_photos_user_trashed_captured`, `idx_photos_user_mime_size`, `idx_photos_pending_cleanup`. |
| `album_photos` | `(album_id, photo_id)` | Junction table linking `albums` and `photos` (`ON DELETE CASCADE`) with `position INTEGER`, `added_at`. Index: `idx_album_photos_position`. |
| `edit_projects` | `id TEXT` (`photo_id UNIQUE`) | Non-destructive editor state per photo: `adjustments_json JSONB`, `layers_json JSONB`, `updated_at`. |
| `share_links` | `id TEXT` (`token UNIQUE`) | Pre-migrated for Phase 7D (`SHR-01`): `user_id`, `target_type` (`'photo' \| 'album'`), `target_id`, `token`, `password_hash`, `allow_download`, `strip_exif`, `expires_at`, `revoked_at`. Index: `idx_share_links_user_target`. |

### Critical SQL & Quota Rules
1. **`BIGINT` -> `Number(...)`:** `pg` returns `BIGINT` (`users.storage_used_bytes`, `users.storage_quota_bytes`) as JavaScript **strings**. Always convert via `Number(...)` in query/DTO mappers (`photos.size_bytes` and `edited_bytes` are 32-bit `INTEGER`).
2. **Pending Upload Reservation:** `POST /api/photos/presign-batch` locks the `users` row (`FOR UPDATE`) and includes active `status = 'pending'` rows (`created_at > NOW() - INTERVAL '15 minutes'`) when checking the `5 GB` cap.
3. **Overwrite Quota Delta:** On `POST /api/photos/:id/save-version` with `mode = 'overwrite'`, update `users.storage_used_bytes` by `newEditedBytes - oldPhoto.edited_bytes` (clamped with `GREATEST(0, ...)`), never adding full size again.
4. **Thumbnails Excluded:** `thumbnail_key` (`400px` WebP) is excluded from user quota accounting.
5. **Retention Auto-Purge (`apps/server/src/services/cleanup/retention-cleanup.js`):** Runs on server startup & interval using `FOR UPDATE SKIP LOCKED` to permanently delete `> 30 day` trashed photos (reclaiming quota & destroying Cloudinary keys) and purge `> 60 min` abandoned `pending` uploads.

---

## 2. Cloudinary Storage & Media Processing Pipeline

- **Storage Service (`apps/server/src/services/storage/cloudinary-storage.js`):**
  - Uses **Cloudinary Free Tier** signed direct browser `POST multipart/form-data` uploads (`signCloudinaryParams` SHA-1 over sorted params + `CLOUDINARY_API_SECRET`).
  - `keyToPublicId(key)` maps logical keys (`originals/<user>/<id>.<ext>`, `edited/...`, `thumbnails/...`) to Cloudinary `public_id`.
  - Returns `503 STORAGE_NOT_CONFIGURED` via `requireStorageConfigured` when credentials are empty.
- **Image Processor (`apps/server/src/services/media/image-processor.js`):**
  - Verifies uploaded magic bytes with `file-type` (`fileTypeFromBuffer`) against `ALLOWED_IMAGE_MIMES`.
  - **HEIC/HEIF Fallback:** Prebuilt `sharp` binaries omit `libheif`; when magic bytes detect `image/heic` or `image/heif`, decode to PNG via `heic-convert` before passing to `sharp`.
  - Generates `400px` progressive WebP thumbnails (`THUMBNAIL_MAX_WIDTH = 400`, `MAX_INPUT_PIXELS = 100_000_000`).
  - **EXIF GPS Stripping:** In `prepareDownloadBuffer`, `sharp` strips EXIF/IPTC/GPS metadata by default when `.keepMetadata()` is **omitted** while calling `.rotate()` to bake EXIF orientation cleanly.
- **Streaming `.zip` Exporter (`apps/server/src/services/zip/zip-exporter.js`):**
  - Uses `archiver` (`ZipArchive`, `zlib: { level: 1 }`) streaming objects sequentially (concurrency `1–2`) through `prepareDownloadBuffer` without buffering whole batches in memory (prevents Render RAM OOM). Deduplicates colliding filenames while preserving Unicode/emoji.

---

## 3. Environment Variables Contract (Synced with `.env.example` & `apps/server/src/config/env.js`)

Root `.env` is loaded automatically by `apps/server/src/config/env.js` and `apps/client/vite.config.js` (`envDir: rootEnvDir`). **Never commit `.env` or expose secrets.**

| Variable | Scope | Prod Required? | Default / Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | Server | Optional | `'development'` (`'development' \| 'test' \| 'production'`) |
| `PORT` | Server | Optional | `4000` |
| `APP_ORIGIN` | Server | Optional | Explicit CORS origin(s), comma-separated; falls back to `PROD_APP_ORIGIN` (prod) or `DEV_APP_ORIGIN` (dev/test) |
| `DEV_APP_ORIGIN` | Server | Optional | `http://localhost:5173` |
| `PROD_APP_ORIGIN` | Server | Optional | `https://tinatots.onrender.com` |
| `DATABASE_URL` | Server | **Required** | Dev default `postgres://postgres:postgres@localhost:5432/photostudio_dev` (`photostudio_test` in test) |
| `CLERK_PUBLISHABLE_KEY` | Server | **Required** | Falls back to `VITE_CLERK_PUBLISHABLE_KEY` if unset |
| `CLERK_SECRET_KEY` | Server | **Required** | Clerk backend JWT & user API secret (**SECRET**) |
| `CLOUDINARY_CLOUD_NAME` | Server | Required for uploads | Cloudinary cloud name (`503` guard if unset) |
| `CLOUDINARY_API_KEY` | Server | Required for uploads | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Server | Required for uploads | Cloudinary SHA-1 signing secret (**SECRET**) |
| `VITE_API_URL` | Client | Optional | `/api` (same-origin relative proxy base) |
| `VITE_DEV_API_URL` | Client | Optional | `http://localhost:4000/api` |
| `VITE_PROD_API_URL` | Client | Optional | `https://tinatots.onrender.com/api` |
| `VITE_CLERK_PUBLISHABLE_KEY` | Client | **Required for live UI** | Clerk frontend publishable key |
