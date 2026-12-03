# PhotoStudio — AI Bootstrap Summary (Paste-Ready for Web Chat AIs)

> Copy-paste this entire file into ChatGPT, Claude.ai, Gemini web, or any external AI session that cannot directly read local repo files. Every fact below is code-verified against the live repository.

---

## 1. What PhotoStudio Is
- **Product:** Secure, non-destructive PERN Responsive Web App / PWA combining a Clerk SMS-2FA-protected photo vault, live-filter **Photo Booth** (Classic + TikTok-style **Meme Challenge**), customizable **Albums**, date/EXIF/metadata search, a non-destructive **Studio Editor** (Canvas2D adjustments, overlays, emojis, pixel resize, `<= Target KB` compression), streaming `.zip` downloads, and privacy-safe EXIF-stripped sharing.
- **Product AI Scope:** **None** (`deterministic` image processing only; zero product LLM/AI features).
- **Hard Limits:** `20 MB` max per image (`MAX_UPLOAD_BYTES`), `25` files max per batch (`MAX_BATCH_FILES`), `5 GB` (`5,368,709,120` bytes) per-user quota (`DEFAULT_QUOTA_BYTES`, excludes thumbnails), `15 min` pending upload reservation, `30-day` Trash retention.

## 2. Verified Tech Stack (Plain JavaScript ESM — NO TypeScript)
- **Monorepo (`package.json` workspaces):** `packages/shared`, `apps/server`, `apps/client` (all `"type": "module"`, plain `.js`/`.jsx`, ESLint 9 flat config).
- **Frontend (`apps/client`):** React `19.1`, Vite `6.3`, `vite-plugin-pwa`, Tailwind CSS `v4` (`@tailwindcss/vite`), React Router `v8`, TanStack Query `v5`, Axios, Lucide icons, `@clerk/react`, native HTML5 Canvas2D (no external canvas library).
- **Backend (`apps/server`):** Node.js `22` LTS, Express `5.1`, `pg` (`node-postgres` `pg.Pool` raw parameterized SQL `$1, $2`), Joi `18.3` validation, `@clerk/express`, `sharp` `0.35`, `heic-convert`, `file-type`, `archiver` `8.0`, `helmet`, `cors`, `pino`/`pino-http`.
- **Database:** PostgreSQL (`apps/server/src/db/migrations/001_init.sql` — 6 tables: `users`, `albums`, `photos`, `album_photos`, `edit_projects`, `share_links`).
- **Object Storage:** **Cloudinary Free Tier** (`apps/server/src/services/storage/cloudinary-storage.js`) via signed browser `POST multipart/form-data` uploads and CDN URLs.
- **Hosting (`render.yaml`):** Render Singapore — `photostudio-server` Web Service + `photostudio-client` Static Site rewriting `/api/* -> https://tinatots.onrender.com/api/:splat` and `/* -> /index.html`.
- **Testing:** Vitest `5.1`, Supertest `7.1`, React Testing Library `16.3`, JSDOM `26.1`.

<!-- kb:allow-banned-terms:start -->
## 3. CRITICAL "DOES NOT USE" List (Never Suggest or Import These)
- **NO TypeScript** (`.ts`/`.tsx`, `tsc`) — plain ESM `.js`/`.jsx` + Joi only.
- **NO ORM** (no Prisma, Drizzle, Sequelize, TypeORM) — raw parameterized `pg.Pool` SQL + `withTransaction` only.
- **NO `react-konva` / Konva** — Studio Editor & Meme Compositor use native HTML5 Canvas2D.
- **NO `zustand` / Redux** — React state + TanStack Query + Clerk `useAuth` only.
- **NO `shadcn/ui`** — custom Cozy Kawaii Stationery Tailwind v4 components.
- **NO `@jsquash/*` WASM or `compress.worker.js`** — `apps/client/src/lib/target-kb.js` uses binary-search `canvas.toBlob` in JS.
- **NO Cloudflare R2** — retired in favor of Cloudinary (`@aws-sdk/client-s3` in `apps/server/package.json` is unused legacy).
- **NO `express-rate-limit` or Playwright installed yet** — planned for Phase 7D / launch.
<!-- kb:allow-banned-terms:end -->

## 4. Architecture & Key Files
- **Shared (`packages/shared/src/`):** `constants.js`, `endpoints.js`, `auth.js`, `photos.js`, `albums.js`, `editor.js`, `health.js`.
- **Server (`apps/server/src/`):** `app.js` (DI via `app.locals.deps`), `modules/index.js` mounts `health`, `auth`, `photos`, `albums`, `exports` under `/api`; `db/pool.js`, `db/migrate.js`, `db/migrations/001_init.sql`; `middleware/{clerk-auth,error-handler,storage-guard,validate}.js`; `services/{storage/cloudinary-storage,media/image-processor,zip/zip-exporter,cleanup/retention-cleanup}.js`.
- **Client (`apps/client/src/`):** `App.jsx` routes (`/`, `/library`, `/albums`, `/albums/:albumId`, `/booth`, `/trash`, `/sign-in/*`, `/sign-up/*`), `components/home/HomePage.jsx`, `components/gallery/{PhotoGrid,PhotoFilterBar,PhotoLightbox,QuotaBadge,UploadDropzone}.jsx`, `components/albums/AlbumsView.jsx`, `components/booth/{PhotoBoothView,MemeReferenceStage,MemePickerPanel,MemeReviewControls}.jsx`, `components/editor/StudioEditorModal.jsx`, `lib/{api-client,api,booth-filters,meme-presets,meme-compositor,meme-deck-storage,target-kb,web-share,download,format,use-dialog-focus-trap}.js`.

## 5. Live REST API Summary (`/api` Prefix)
- `GET /api/health`
- `GET /api/auth/me` (Clerk JWT + JIT `ensureLocalUser`)
- `POST /api/photos/presign-batch`, `POST /api/photos/:id/complete`, `GET /api/photos`, `GET /api/photos/:id`, `PATCH /api/photos/:id`, `DELETE /api/photos/:id`, `POST /api/photos/:id/restore`, `DELETE /api/photos/:id/permanent`, `GET /api/photos/:id/editor`, `PUT /api/photos/:id/editor`, `POST /api/photos/:id/save-version`, `GET /api/photos/:id/download`
- `GET /api/albums`, `POST /api/albums`, `GET /api/albums/:id`, `PATCH /api/albums/:id`, `DELETE /api/albums/:id`, `POST /api/albums/:id/photos`, `DELETE /api/albums/:id/photos/:photoId`
- `POST /api/exports/zip`
- **Not built yet:** `/api/shares` & public `/s/:token` (`Phase 7D` — `SHR-01`).

## 6. Design System — Cozy Kawaii Stationery (`DESIGN.md`)
- **8 Hex Tokens:** Champagne `#FBF4EB` (canvas), Blush `#FBD9E5` (cards/rails), Cherry Blossom `#FBC2D6` (layered tint/destructive fill), Tickle Me Pink `#F283AF` (accents), Raspberry Rose `#C43670` (`2px` borders, primary CTAs, headings), Sunset `#F3CC97` (active toggle fills), Deep Berry `#6B1B3D` (body ink on pastel/sunset fills, `8.74:1`), Muted Mauve `#9B5672` (muted text on `#FBF4EB` `4.85:1` and `>=3.0:1` borders).
- **Rules:** Zero `#000000`/`#FFFFFF`, zero blur shadows or glassmorphism (hard offset `shadow-[0_2px_0_#C43670]`), keep matte `#1E1E20` strictly behind thumbnails/camera/lightbox/editor canvas.

## 7. High-Risk Gotchas
1. `pg` returns `BIGINT` columns (`storage_used_bytes`, `storage_quota_bytes`) as strings — always wrap with `Number(...)`.
2. Pending uploads (`15 min`) count toward the `5 GB` cap; `overwrite` saves update quota by delta (`newEditedBytes - oldEditedBytes`).
3. Prebuilt `sharp` lacks `libheif` — decode `image/heic` & `image/heif` via `heic-convert` first; omit `.keepMetadata()` to strip EXIF/GPS.
4. Set `img.crossOrigin = "anonymous"` for all Cloudinary canvas loads; stream `.zip` sequentially (`zlib level 1`, concurrency 1–2).
5. **Commands:** `npm run dev`, `npm test`, `npm run lint`, `npm run build`, `npm run kb:verify`, `npm run db:migrate -w apps/server`.
6. **Next Milestone:** Phase 7D — `SHR-01` expiring/PIN `share_links` API + public `/s/:token` viewer.
