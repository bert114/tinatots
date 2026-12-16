# 03 — Architecture & Verified File Map

> Verified against live workspace directory trees (`packages/shared/src`, `apps/server/src`, `apps/client/src`), `apps/client/vite.config.js`, and `render.yaml`.

---

## 1. Monorepo Layout

```text
.
├── knowledge-base/                 # Single Source of Truth for AI & devs (verified by kb:verify)
├── scripts/verify-kb.mjs           # Automated anti-hallucination & drift verifier
├── packages/shared/src/            # Shared ESM constants, REST paths & Joi DTO schemas
├── apps/server/src/                # Express 5 API, pg.Pool SQL, Cloudinary, sharp/HEIC, ZIP
├── apps/client/src/                # React 19 Vite PWA, Tailwind v4, Booth, Albums, Editor
├── docs/                           # Approved MVP PRD & historical Nov 17 TechDesign blueprint
├── DESIGN.md                       # Root Cozy Kawaii Stationery visual spec (used by impeccable)
├── MEMORY.md                       # Thin handoff summary pointing into knowledge-base/
├── render.yaml                     # Render Singapore Web Service + Static Site proxy spec
└── .github/workflows/ci-cd.yml     # CI (lint, kb:verify, pg migrate x2, test, build) + Render CD
```

---

## 2. Verified Source File Map

### `packages/shared/src/`
- `index.js` — Re-exports all modules below.
- `constants.js` — Quotas, batch limits, allowed MIMEs, gallery filters, album sorts/delete modes, booth filters/timers, editor presets/layers/emojis, Target-KB presets, Meme Challenge constants.
- `endpoints.js` — `API_PREFIX` (`'/api'`) and canonical `API_ENDPOINTS` path builders.
- `health.js`, `auth.js`, `photos.js`, `albums.js`, `editor.js`, `together.js`, `shares.js` — Joi schemas for request bodies, query strings, params, and response DTOs (plus co-located `*.test.js`).

### `apps/server/src/` (Hybrid Modular Architecture)
- `server.js` — Entrypoint: creates app, binds `env.PORT`, starts `retention-cleanup.js`, registers graceful `SIGINT`/`SIGTERM` shutdown.
- `app.js` — `createApp(options)` factory configuring Helmet, CORS, `express.json({ limit: '1mb' })`, `cookieParser`, `pinoHttp`, Clerk `clerkMiddleware`, `/api` router, and centralized error handlers. Wires all services/repos onto `app.locals.deps` for clean Supertest injection.
- `config/env.js` — Loads root `.env` and validates via Joi (`parseEnv`, `hasCloudinaryConfig`).
- `db/pool.js` — Singleton `pg.Pool`, `query()`, `withTransaction(fn)`, `checkDbHealth()`.
- `db/migrate.js` + `db/migrations/001_init.sql` — Sequential idempotent SQL migration runner (tracks applied files in `schema_migrations`).
- `middleware/` — `clerk-auth.js` (`requireClerkAuth`, `ensureLocalUser`), `storage-guard.js` (`requireStorageConfigured`), `validate.js` (`validateBody`, `validateQuery`, `validateParams` setting `req.validatedQuery`), `error-handler.js` (`HttpError`, `createNotFoundHandler`, `createErrorHandler` with dev-only redacted `debug`).
- `modules/index.js` — Mounts 7 feature routers onto `/api`:
  - `modules/health/` (`health.routes.js`, `health.controller.js`)
  - `modules/auth/` (`auth.routes.js`, `auth.controller.js`, `auth.queries.js`)
  - `modules/photos/` (`photos.routes.js`, `photos.controller.js`, `photos.service.js`, `photos.queries.js`, `photos.helpers.js`)
  - `modules/albums/` (`albums.routes.js`, `albums.controller.js`, `albums.service.js`, `albums.queries.js`)
  - `modules/exports/` (`exports.routes.js`, `exports.controller.js`, `exports.service.js`)
  - `modules/shares/` (`shares.routes.js`, `shares.controller.js`, `shares.service.js`, `shares.queries.js`)
  - `modules/together/` (`together.routes.js`, `together.controller.js`, `together.service.js`, `together.store.js`)
- `services/`:
  - `storage/cloudinary-storage.js` — Signed direct browser upload params, SHA-1 signatures, CDN delivery URLs, server fetch/upload/destroy.
  - `media/image-processor.js` — `file-type` magic-byte check, `heic-convert` decode, `sharp` `400px` WebP thumbnails, `prepareDownloadBuffer` EXIF GPS strip.
  - `zip/zip-exporter.js` — Sequential streaming `archiver` `.zip` (`zlib level 1`) with filename deduplication.
  - `cleanup/retention-cleanup.js` — 30-day Trash purge + >60m abandoned `pending` upload cleanup.
- `utils/logger.js` — `pino` JSON logger with header/secret redaction.

### `apps/client/src/`
- `main.jsx`, `AppProviders.jsx` (`ClerkProvider` + `QueryClientProvider`), `App.jsx`, `index.css`.
- `components/auth/ClerkAuthViews.jsx` — `/sign-in/*` and `/sign-up/*` Clerk screens.
- `components/landing/` — Public Blossom Storybook landing page: `LandingPage.jsx` (left rail, swept-notch hero, 2x2 feature squircles, wavy CTA pills, `SegmentedMeter`, `StripedChecklist`, 2-page dots, scenic footer), `StorybookIllustrations.jsx` (inline `2.5px`-stroke SVG mascots, scenery and icons), and `landing.css` (landing layout using shared `apps/client/src/storybook.css` tokens).
- `components/home/HomePage.jsx` — Main authenticated shell, view switcher tabs (`library`, `albums`, `booth`, `trash`), quota badge, upload/search shelf popovers, batch selection bar, Photo Lightbox & Studio Editor modal host.
- `components/gallery/` — `PhotoGrid.jsx`, `PhotoFilterBar.jsx`, `PhotoLightbox.jsx`, `QuotaBadge.jsx`, `UploadDropzone.jsx`, `use-photo-upload-queue.js`, `library.css` (Blossom Storybook shell rail, wavy ribbon, flat sticker tokens).
- `components/albums/AlbumsView.jsx` — Album index, detail folio header, inline create/edit/delete dialogs, add-photos infinite modal, in-album batch selection.
- `components/booth/` — `PhotoBoothView.jsx` (Classic Booth + Meme Challenge + Together Booth entry), `BoothSetupWizard.jsx` & `BoothSetupPicPicker.jsx` (guided pre-capture setup stepper & ordered pic picker), `TogetherHostLobby.jsx`, `TogetherGuestView.jsx` & `TogetherStagePanel.jsx` (PhotoStudio 2.0 invite gate, shared scene, framing, countdown, retake & mutual approval), `BoothFullscreenCaptureStage.jsx` (true full-viewport 50/50 split capture overlay + Deck/Filters overlay drawers), `MemeReferenceStage.jsx`, `MemePickerPanel.jsx`, `MemeReviewControls.jsx`.
- `components/editor/StudioEditorModal.jsx` — Non-destructive Canvas2D editor, layers, emoji catalog, pixel resize, Target-KB preview, Save Copy / Overwrite / Revert.
- `lib/`:
  - `api-client.js`, `api.js` — Axios factory, Clerk Bearer JWT interceptor, Joi response validation, `ApiClientError`, `uploadExternal`, `useApiClient()`.
  - `booth-filters.js` — 10 CSS/Canvas filters + Safari WebKit pixel fallback + WYSIWYG `computeCoverCropRect`.
  - `booth-setup-storage.js` — `localStorage` persistence (`photostudio:booth-setup-prefs:v1`), dynamic step graph (`getBoothSetupSteps`), and Quick Start label formatting for `BoothSetupWizard`.
  - `meme-presets.js`, `meme-compositor.js`, `meme-deck-storage.js` — Built-in photo/SVG meme packs, `resolveActiveMemeDeck`, deterministic Canvas2D layout/frame compositor, IndexedDB upload deck storage.
  - `target-kb.js` — Aspect/pixel resizer + iterative `<= Target KB` compression (`JPEG`/`WebP`).
  - `together-cutout.js` — Lazy MediaPipe person-segmentation cutout engine & fail-closed camera lifecycle for Together Booth.
  - `together-clock.js` — Client NTP-midpoint server clock offset estimator and shutter delay compensation (`TOG-08`, `TOG-09`).
  - `together-scene.js` — Fixed logical coordinate framing, Canvas2D backdrop/strip compositor & GPS-free export for Together Booth.
  - `together-voice.js` — Separate-permission audio-only microphone controller (`audio: true, video: false`) and track cleanup for Together Booth (`TOG-07`).
  - `together-webrtc.js` — Ephemeral WebRTC cutout-stream & optional audio peer controller (`RTCPeerConnection` + signaling cursor) for Together Booth.
  - `web-share.js`, `download.js`, `format.js`, `use-dialog-focus-trap.js`.

---

## 3. Client Routing & Auth Guard (`apps/client/src/App.jsx`)

| Route | Component | Auth |
| --- | --- | --- |
| `/` | `<ProtectedHome view="library" publicFallback={<LandingPage />} />` (`LandingPage` when signed out; preserves mounted shell across signed-in tab routes) | Public / Clerk |
| `/welcome` | `LandingPage` (always public preview) | Public |
| `/library` | `<ProtectedHome view="library" />` | Clerk signed-in (redirects to `/sign-in`) |
| `/albums`, `/albums/:albumId` | `<ProtectedHome view="albums" />` | Clerk signed-in |
| `/booth` (supports `?mode=meme`, `?mode=together`) | `<ProtectedHome view="booth" />` | Clerk signed-in |
| `/together/:token` | `TogetherGuestView` checks status and opens the protected host lobby for the signed-in owner or the guest flow for others. Media starts off. | Public entry, Clerk for host controls |
| `/trash` | `<ProtectedHome view="trash" />` | Clerk signed-in |
| `/sign-in/*`, `/sign-up/*` | `SignInView` / `SignUpView` | Public |
| `*` | Redirects to `/library` | — |

`ProtectedHome` triggers `api.auth.me()` non-blocking via TanStack Query so the UI renders immediately while JIT PostgreSQL `users` sync completes.

---

## 4. Network Proxy, PWA & Render Deployment

- Together Booth browser requests use the same-origin `/api/together` proxy even when other APIs use an absolute environment URL. The guest cookie is HttpOnly and scoped to that path. Both participants must reach the same Express instance because rooms live in memory.
- **Local Dev (`apps/client/vite.config.js`):** Vite runs on `:5173` (falls back to `:5174`/`:5175` if busy) and proxies `/api` → `http://localhost:4000`.
- **PWA (`vite-plugin-pwa`):** `navigateFallbackDenylist: [/^\/api\//]` prevents the service worker from intercepting API calls; `/memes/*.{jpg,jpeg,png,webp,gif}` uses `CacheFirst` (64 entries, 30 days).
- **Production (`render.yaml`, Render Singapore):**
  - `photostudio-server` (Node Web Service, `startCommand: npm run start:prod -w apps/server`, health check `/api/health`).
  - `photostudio-client` (Static Site publishing `apps/client/dist`) rewrites `/api/*` → `https://tinatots.onrender.com/api/:splat` **before** `/*` → `/index.html`, keeping API requests same-origin across `.onrender.com` (Public Suffix List).

## Optional Classic Booth accessories

`apps/client/src/lib/use-booth-accessory.js` manages a lazy face tracking worker and renderer. `accessory-placement.js` selects the visible target. `accessory-tracker.worker.js` runs MediaPipe inference. `accessory-renderer.js` fits GLBs with Three.js. `scripts/sync-accessory-runtime.mjs` copies the SDK runtime during client predev and prebuild. Public accessory assets load on selection and stay outside service worker precaching.

The accessory worker serializes VIDEO inference and independent IMAGE snapshots, restoring video mode afterward. Monotonic timestamps are maintained across mode changes. Live overlay rendering is capped at 960px wide, with full-size Canvas2D output for captured composites.
