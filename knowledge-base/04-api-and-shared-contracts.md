# 04 — API & Shared Contracts

> Verified directly against `packages/shared/src/endpoints.js`, `apps/server/src/modules/index.js`, all `*.routes.js`, and `apps/client/src/lib/api.js`.

---

## 1. Conventions

- **Base Prefix:** `API_PREFIX = '/api'` (`packages/shared/src/endpoints.js`).
- **Authentication:** Every protected route runs `requireClerkAuth` + `ensureLocalUser` (`apps/server/src/middleware/clerk-auth.js`). Client attaches `Authorization: Bearer <token>` from Clerk `useAuth().getToken()` plus `credentials: 'include'`. Never trust client-supplied `userId`.
- **Storage Guard:** Routes touching media/CDN run `requireStorageConfigured` (`apps/server/src/middleware/storage-guard.js`), returning `503 STORAGE_NOT_CONFIGURED` if Cloudinary credentials are unset.
- **Validation:** Express 5 `validateBody`, `validateParams`, and `validateQuery` (reads validated query from `req.validatedQuery`, **not** mutating `req.query`).
- **Error Shape:** Structured JSON `{ error: { code, message } }` (plus redacted `debug` diagnostics strictly when `NODE_ENV === 'development'`).

---

## 2. Live REST Endpoints (22 Implemented Routes)

### Health (`apps/server/src/modules/health/health.routes.js`)
| Method | Path | Auth | Storage Guard | Validation | Purpose |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Public | No | — | Service & PostgreSQL connectivity health check |

### Auth (`apps/server/src/modules/auth/auth.routes.js`)
| Method | Path | Auth | Storage Guard | Validation | Purpose |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/auth/me` | Clerk + JIT User | No | — | Upserts local PostgreSQL `users` row & returns quota/profile DTO |

### Photos (`apps/server/src/modules/photos/photos.routes.js`)
| Method | Path | Auth | Storage Guard | Validation | Purpose |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/photos/presign-batch` | Clerk + JIT User | Yes | `presignBatchRequestSchema` | Checks `20 MB`/file, `25`/batch & `5 GB` quota (incl. active 15m pending); creates `pending` rows; returns signed Cloudinary `POST` fields |
| `POST` | `/api/photos/:id/complete` | Clerk + JIT User | Yes | `photoIdParamSchema` | Downloads upload, checks magic bytes (`file-type`), decodes HEIC if needed, builds `400px` WebP thumb, marks `ready` & adds quota |
| `GET` | `/api/photos` | Clerk + JIT User | Yes | `listPhotosQuerySchema` | Lists photos (`limit`, `offset`, `trashed`, `q`, `dateMode`, `from`, `to`, `format`, `sizeBucket`, `orientation`, `albumId`) |
| `GET` | `/api/photos/:id/editor` | Clerk + JIT User | Yes | `photoIdParamSchema` | Fetches saved `edit_projects` adjustments & layers JSON |
| `PUT` | `/api/photos/:id/editor` | Clerk + JIT User | Yes | `photoIdParamSchema`, `upsertEditProjectRequestSchema` | Upserts non-destructive `edit_projects` state |
| `POST` | `/api/photos/:id/save-version` | Clerk + JIT User | Yes | `photoIdParamSchema`, `savePhotoVersionRequestSchema` | Persists rendered edit (`overwrite` delta quota, `copy` new row, or `revert` to original) |
| `GET` | `/api/photos/:id/download` | Clerk + JIT User | Yes | `photoIdParamSchema`, `downloadPhotoQuerySchema` | Streams single photo (`version=original\|edited`, `stripExif=true\|false`, default `stripExif=true`) |
| `GET` | `/api/photos/:id` | Clerk + JIT User | Yes | `photoIdParamSchema` | Photo detail DTO + EXIF metadata + signed/CDN view URLs |
| `PATCH` | `/api/photos/:id` | Clerk + JIT User | Yes | `photoIdParamSchema`, `updatePhotoMetadataRequestSchema` | Edits `filename`, `caption`, `tags`, `capturedAt` |
| `POST` | `/api/photos/:id/restore` | Clerk + JIT User | No | `photoIdParamSchema` | Restores soft-deleted photo from Trash (`is_trashed = FALSE`) |
| `DELETE` | `/api/photos/:id/permanent` | Clerk + JIT User | Yes | `photoIdParamSchema` | Permanently deletes DB row + Cloudinary objects & reclaims quota |
| `DELETE` | `/api/photos/:id` | Clerk + JIT User | No | `photoIdParamSchema` | Soft-deletes photo to 30-day Trash (`is_trashed = TRUE`) |

### Albums (`apps/server/src/modules/albums/albums.routes.js`)
| Method | Path | Auth | Storage Guard | Validation | Purpose |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/albums` | Clerk + JIT User | Yes | — | Lists user albums with `COALESCE` non-trashed cover fallback & photo counts |
| `POST` | `/api/albums` | Clerk + JIT User | Yes | `createAlbumRequestSchema` | Creates album (title, description, custom event date, optional initial `photoIds`) |
| `GET` | `/api/albums/:id` | Clerk + JIT User | Yes | `albumIdParamSchema` | Returns album metadata + sorted non-trashed photos |
| `PATCH` | `/api/albums/:id` | Clerk + JIT User | Yes | `albumIdParamSchema`, `updateAlbumRequestSchema` | Updates title, description, custom date, cover photo, sort preference |
| `POST` | `/api/albums/:id/photos` | Clerk + JIT User | Yes | `albumIdParamSchema`, `albumPhotosModifyRequestSchema` | Adds photos to album (`album_photos` junction) |
| `DELETE` | `/api/albums/:id/photos/:photoId` | Clerk + JIT User | Yes | `albumPhotoParamsSchema` | Removes single photo from album (keeps photo in Library) |
| `DELETE` | `/api/albums/:id` | Clerk + JIT User | No | `albumIdParamSchema`, `deleteAlbumQuerySchema` | Deletes album (`mode=album_only` or `mode=with_photos_trash`) |

### Exports (`apps/server/src/modules/exports/exports.routes.js`)
| Method | Path | Auth | Storage Guard | Validation | Purpose |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/exports/zip` | Clerk + JIT User | Yes | `exportZipRequestSchema` | Streams `.zip` (`{ albumId }` XOR `{ photoIds }`, `<= 25` files, `stripExif` default `true`) sequentially |

### Planned — NOT IMPLEMENTED YET (Phase 7D)
- `/api/shares` (create/list/revoke `share_links`) and public `/s/:token` viewer (`SHR-01`) do **not** exist in `apps/server/src/modules/` or `packages/shared/src/endpoints.js` yet.

---

## 3. Shared Workspace (`packages/shared/src/`) & Client API Facade

- **`packages/shared/src/index.js`** re-exports `constants.js`, `endpoints.js`, `health.js`, `auth.js`, `photos.js`, `albums.js`, `editor.js`.
- **Client HTTP Layer (`apps/client/src/lib/api-client.js` & `api.js`):**
  - `resolveApiBaseUrl()` resolves `VITE_API_URL` (`'/api'` default) vs dev/prod env overrides.
  - `createPhotoStudioApi(client)` exposes `health.check`, `auth.me`, `photos.*`, `albums.*`, and `exports.zip`, validating JSON responses against `@photostudio/shared` Joi schemas.
  - `useApiClient()` memoizes the facade wired to Clerk's `getToken()`.
  - `uploadExternal(...)` sends direct `POST multipart/form-data` uploads straight to Cloudinary (never sending Clerk JWTs to third-party origins).
  - Errors normalize to `ApiClientError` (`status`, `code`, `message`, optional dev `debug`). Explicit Vite development builds show specific API/response errors in the UI and log diagnostics to the browser console. Other builds keep actionable app API 4xx messages without diagnostic details, but mask unexpected 5xx, invalid responses, and external upload failures with safe defaults; network failures and timeouts use stable retry messages. Missing Clerk setup details are development-only.
