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

## 2. Live REST Endpoints (50 Implemented Routes)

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
| `PUT` | `/api/albums/:id/photos/order` | Clerk + JIT User | Yes | `albumIdParamSchema`, `reorderAlbumPhotosRequestSchema` | Persists custom album photo order (`album_photos.position`) & sets `sort_preference = 'custom'` |
| `DELETE` | `/api/albums/:id/photos/:photoId` | Clerk + JIT User | Yes | `albumPhotoParamsSchema` | Removes single photo from album (keeps photo in Library) |
| `DELETE` | `/api/albums/:id` | Clerk + JIT User | No | `albumIdParamSchema`, `deleteAlbumQuerySchema` | Deletes album (`mode=album_only` or `mode=with_photos_trash`) |

### Exports (`apps/server/src/modules/exports/exports.routes.js`)
| Method | Path | Auth | Storage Guard | Validation | Purpose |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/exports/zip` | Clerk + JIT User | Yes | `exportZipRequestSchema` | Streams `.zip` (`{ albumId }` XOR `{ photoIds }`, `<= 25` files, `stripExif` default `true`) sequentially |

### Together Booth (`apps/server/src/modules/together/together.routes.js`)
| Method | Path | Auth | Storage Guard | Validation | Purpose |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/together/time` | Public | No | — | Returns server timestamp for client NTP-midpoint shutter clock-offset sync |
| `POST` | `/api/together/rooms` | Clerk + JIT User | No | `createTogetherRoomRequestSchema` | Creates ephemeral 2-person room with 15-minute single-use invite |
| `GET` | `/api/together/rooms/:roomId` | Clerk + JIT User | No | `togetherRoomIdParamSchema` | Returns host-owned room state, invite expiry, and pending request |
| `POST` | `/api/together/rooms/:roomId/revoke` | Clerk + JIT User | No | `togetherRoomIdParamSchema` | Revokes an unused invitation link |
| `POST` | `/api/together/rooms/:roomId/requests/:requestId/decision` | Clerk + JIT User | No | `togetherRequestParamsSchema`, `togetherDecisionRequestSchema` | Approves (consumes invite & locks room to 2) or declines a guest request |
| `POST` | `/api/together/rooms/:roomId/end` | Clerk + JIT User | No | `togetherRoomIdParamSchema` | Ends room and invalidates guest access |
| `PATCH` | `/api/together/rooms/:roomId/scene` | Clerk + JIT User | No | `togetherRoomIdParamSchema`, `updateTogetherSceneRequestSchema` | Host-only scene, shot-count & coordinated filter/prop/frame selection; clears Ready checks |
| `PATCH` | `/api/together/rooms/:roomId/pose-prompt` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema`, `updateTogetherPosePromptRequestSchema` | Selects, skips, or hides optional shared pose prompt (kept out of saved photo) |
| `PATCH` | `/api/together/rooms/:roomId/participant` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema`, `updateTogetherParticipantRequestSchema` | Updates caller's own camera/consent/mic/framing/ready slot in active room |
| `POST` | `/api/together/rooms/:roomId/capture/cancel` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema` | Cancels active countdown, discards partial shot, and clears Ready checks |
| `POST` | `/api/together/rooms/:roomId/capture/shot` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema`, `submitTogetherShotRequestSchema` | Submits shot contribution for active index; pairs host + guest into review |
| `POST` | `/api/together/rooms/:roomId/review/retake` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema`, `retakeTogetherRequestSchema` | Retakes one shot or restarts strip; clears approvals and bumps result version |
| `POST` | `/api/together/rooms/:roomId/review/approve` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema`, `approveTogetherResultRequestSchema` | Records Keep approval on exact resultVersion; unlocks export when both approve |
| `POST` | `/api/together/rooms/:roomId/signals` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema`, `sendTogetherSignalRequestSchema` | Sends ephemeral WebRTC offer/answer/ICE candidate to the other room participant |
| `GET` | `/api/together/rooms/:roomId/signals` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema`, `listTogetherSignalsQuerySchema` | Polls buffered WebRTC signals from partner since `afterSeq` |
| `POST` | `/api/together/rooms/:roomId/interrupt` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema` | Pauses on interruption (`reconnecting`), cancels countdown, discards partial shot & clears signals |
| `POST` | `/api/together/rooms/:roomId/resume` | Host Clerk or Guest Cookie | No | `togetherRoomIdParamSchema` | Explicit resume from `reconnecting` back to `previewing_privately` |
| `GET` | `/api/together/invites/:token` | Public | No | `togetherInviteTokenParamSchema` | Inspects invite state (`open`, `expired`, `revoked`, `consumed`) without camera/Library access |
| `POST` | `/api/together/invites/:token/join-request` | Public | No | `togetherInviteTokenParamSchema`, `togetherJoinRequestBodySchema` | Submits guest name and binds `HttpOnly` guest session cookie |
| `GET` | `/api/together/invites/:token/status` | Public, optional Clerk or guest cookie | No | `togetherInviteTokenParamSchema` | Returns `hosting` for the authenticated owner of an open or active room. Guest states are `open`, `pending`, `approved`, `declined`, `cancelled`, `ended` and `unavailable`. Only the approved guest cookie receives stage data here. Host access uses a separate protected room read. |
| `POST` | `/api/together/rooms/:roomId/leave` | Public (Guest Cookie) | No | `togetherRoomIdParamSchema` | Withdraws pending request or ends active session on guest departure |

### Share Links (`apps/server/src/modules/shares/shares.routes.js`)
| Method | Path | Auth | Storage Guard | Validation | Purpose |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/shares` | Clerk + JIT User | No | `createShareLinkRequestSchema` | Creates expiring/optional-PIN share link (`scrypt` hash) for an owned photo or album |
| `GET` | `/api/shares` | Clerk + JIT User | No | `listShareLinksQuerySchema` | Lists caller-owned share links with optional `targetType`/`targetId` filters & status |
| `DELETE` | `/api/shares/:id` | Clerk + JIT User | No | `shareLinkIdParamSchema` | Revokes caller-owned share link (`SET revoked_at = COALESCE(revoked_at, NOW())`) |
| `GET` | `/api/shares/public/:token` | Public (Optional PIN Cookie) | No | `shareTokenParamSchema` | Returns locked or unlocked public share metadata without leaking private storage URLs |
| `POST` | `/api/shares/public/:token/unlock` | Public | No | `shareTokenParamSchema`, `unlockShareLinkRequestSchema` | Verifies PIN (5-attempt/15m sliding-window rate limit) and sets HMAC HttpOnly unlock cookie |
| `GET` | `/api/shares/public/:token/photos/:photoId/media` | Public (Optional PIN Cookie) | Yes | `sharePublicMediaParamsSchema`, `publicShareMediaQuerySchema` | Streams EXIF-stripped photo/album media inline or as download (`allowDownload` checked) |

---

## 3. Shared Workspace (`packages/shared/src/`) & Client API Facade

- **`packages/shared/src/index.js`** re-exports `constants.js`, `endpoints.js`, `health.js`, `auth.js`, `photos.js`, `albums.js`, `editor.js`, `together.js`, `shares.js`.
- **Client HTTP Layer (`apps/client/src/lib/api-client.js` & `api.js`):**
  - `resolveApiBaseUrl()` resolves `VITE_API_URL` (`'/api'` default) vs dev/prod env overrides.
  - `createPhotoStudioApi(client)` exposes `health.check`, `auth.me`, `photos.*`, `albums.*`, `exports.zip`, `shares.*`, and `together.*`, validating JSON responses against `@photostudio/shared` Joi schemas. Together status can send an existing Clerk token. Guest actions skip Bearer injection and use the guest cookie. Host actions preserve the Clerk Bearer header.
  - `useApiClient()` memoizes the facade wired to Clerk's `getToken()`.
  - `uploadExternal(...)` sends direct `POST multipart/form-data` uploads straight to Cloudinary (never sending Clerk JWTs to third-party origins).
  - Errors normalize to `ApiClientError` (`status`, `code`, `message`, optional dev `debug`). Explicit Vite development builds show specific API/response errors in the UI and log diagnostics to the browser console. Other builds keep actionable app API 4xx messages without diagnostic details, but mask unexpected 5xx, invalid responses, and external upload failures with safe defaults; network failures and timeouts use stable retry messages. Missing Clerk setup details are development-only.
