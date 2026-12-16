# 01 â€” Project Overview & Verified Feature Status

> Verified against live source code (`packages/shared`, `apps/server`, `apps/client`). Approved requirements baseline: [docs/PRD-PhotoStudio-MVP.md](../docs/PRD-PhotoStudio-MVP.md).

---

## 1. Product Vision & Target Users

Library lightbox slideshow (`IMG-02`) is built. Play advances through loaded photos in the current order five seconds after each preview loads. Playback pauses for interaction or a hidden tab, stops at the last photo and offers Replay. Albums and Trash do not enable playback.

- **One-Line Vision:** A secure, non-destructive PERN Responsive Web App / PWA combining SMS-2FA-protected cloud photo management, a live-filter Photo Booth (Classic + Meme Challenge), customizable albums, date/EXIF/metadata search, a layered Studio Editor (`<= Target KB` compression & pixel resizing), streaming `.zip` downloads, and privacy-safe EXIF-stripped sharing.
- **Target Users:**
  - **Primary ("Maya"):** Everyday users capturing, organizing, and sharing personal/event photos without leaking EXIF GPS metadata.
  - **Secondary â€” Content Creators:** Adding overlays, shapes/text, emojis, aspect presets (`1:1`, `9:16`, `16:9`), and TikTok-style Solo/Duo Meme Challenge strips.
  - **Secondary â€” Students & Professionals:** Exact pixel resizing (`Width x Height`, Passport/ID) and strict `<= Target KB` compression (`50`, `100`, `200`, `500 KB`, or custom) for strict upload portals.
- **Product AI Scope:** The approved machine-learning use in v1 is optional on-device face tracking for Classic Booth accessories. Editing and export use deterministic image processing. Image generation, auto-tagging, and background removal are out of scope.

---

## 2. Hard Product Limits (Source: `packages/shared/src/constants.js`)

| Constant | Value | Meaning |
| --- | --- | --- |
| `MAX_UPLOAD_BYTES` | `20,971,520` (`20 MB`) | Max single image upload size |
| `MAX_BATCH_FILES` | `25` | Max files per presign batch / ZIP selection |
| `DEFAULT_QUOTA_BYTES` | `5,368,709,120` (`5 GB`) | Per-user storage quota (originals + edited + Trash; excludes thumbnails) |
| `PENDING_UPLOAD_TTL_MINUTES` | `15` | Active pending upload quota reservation window |
| `TRASH_RETENTION_DAYS` | `30` | Soft-deleted photo recovery window before auto-purge |
| `ALLOWED_IMAGE_MIMES` | `jpeg`, `png`, `webp`, `heic`, `heif` | Verified server-side via `file-type` magic bytes |

---

## 3. Verified Feature Status Matrix (Built vs. Planned)

Never assume a planned feature already exists in code. Check status here first:

| Feature Area | PRD IDs | Status | Primary Source Locations |
| --- | --- | --- | --- |
| **Clerk Auth, SMS 2FA & JIT Quota Sync** | `AUTH-01`â€“`AUTH-04` | **BUILT** | `apps/client/src/components/auth/ClerkAuthViews.jsx`, `apps/server/src/middleware/clerk-auth.js`, `apps/server/src/modules/auth/` |
| **Batch Upload, Magic-Byte Check, HEIC, 400px WebP Thumbs, Quota Bar** | `IMG-01`â€“`IMG-02` | **BUILT** | `apps/client/src/components/gallery/UploadDropzone.jsx`, `QuotaBadge.jsx`, `apps/server/src/modules/photos/`, `services/media/image-processor.js`, `services/storage/cloudinary-storage.js` |
| **Gallery Grid, Lightbox, EXIF Inspector & Metadata Editing** | `IMG-03`, `SRCH-03` | **BUILT** | `apps/client/src/components/gallery/PhotoGrid.jsx`, `PhotoLightbox.jsx` |
| **Capture vs. Upload Date, Keyword, Format, Size & Orientation Search** | `SRCH-01`â€“`SRCH-02` | **BUILT** | `apps/client/src/components/gallery/PhotoFilterBar.jsx`, `apps/server/src/modules/photos/photos.queries.js` |
| **30-Day Trash, Restore, Permanent Delete & Scheduled Auto-Purge** | `IMG-04` | **BUILT** | `apps/client/src/components/home/HomePage.jsx`, `apps/server/src/services/cleanup/retention-cleanup.js` |
| **Customizable Albums (Event Dates, Cover Fallback, Sort, Delete Modes, Deep Links `/albums/:albumId`)** | `ALB-01`â€“`ALB-04` | **BUILT** | `apps/client/src/components/albums/AlbumsView.jsx`, `apps/server/src/modules/albums/` |
| **Live Camera Photo Booth (10 Filters, Countdown, Mirror, Camera Switch, Inline Album Create)** | `BOOTH-01`â€“`BOOTH-03` | **BUILT** | `apps/client/src/components/booth/PhotoBoothView.jsx`, `apps/client/src/lib/booth-filters.js` |
| **Photo Booth Meme Challenge (Solo/Duo, 1/3/4-Shot Roulette/Same Strips, 3 Frame Themes, Built-in/Uploads/Library/Albums/My Mix, IndexedDB Deck Persistence)** | `BOOTH` Extension | **BUILT** | `apps/client/src/components/booth/{PhotoBoothView,MemeReferenceStage,MemePickerPanel,MemeReviewControls}.jsx`, `apps/client/src/lib/{meme-presets,meme-compositor,meme-deck-storage}.js` |
| **Together Booth — Slices 1–8 (`TOG-01`–`TOG-14`): Rooms, Invites, Admission, Shared Scene/Styles, Framing, Countdown, Capture, Retake, Mutual Approval, Cutouts, Signaling, Separate Voice, Recovery & Pose Prompts** | `TOG-01`–`TOG-14` | **BUILT (PhotoStudio 2.0 Slices 1–8)** | `packages/shared/src/together.js`, `apps/server/src/modules/together/`, `apps/client/src/lib/{together-scene,together-cutout,together-webrtc,together-voice}.js`, `apps/client/src/components/booth/{TogetherHostLobby,TogetherGuestView,TogetherStagePanel}.jsx` |
| **Together Booth — One invite URL for host and guest, session recovery and local segmentation** | `TOG-01`–`TOG-04`, `TOG-12` | **BUILT** | [Invite verification](../TOGETHER-BOOTH-REPORT.md) |
| **Together Booth — Live Multi-Device TURN/Audio Peer QA & Shared Collections** | `TOG-15` | **PLANNED (PhotoStudio 2.0)** | [Together Booth PRD](../docs/PRD-PhotoStudio-v2.0.md) |
| **Studio Editor (Non-Destructive Adjustments, Transform, Text/Shape/Photo/Emoji Layers, Undo/Redo, Before/After, `edit_projects` Persistence)** | `EDIT-01`â€“`03`, `DES-01`â€“`03`, `EMOJI-01`â€“`02` | **BUILT** | `apps/client/src/components/editor/StudioEditorModal.jsx`, `packages/shared/src/editor.js` |
| **Pixel/Aspect Resize & Target KB + Save Copy / Overwrite / Revert** | `SIZE-01`â€“`02`, `COMP-01`â€“`03`, `IMG-03` | **BUILT.** The preview estimates size. Server encoding can downsize the image or save a file above the target when no attempt fits. | `apps/client/src/lib/target-kb.js`, `StudioEditorModal.jsx`, `POST /api/photos/:id/save-version` |
| **Single Download & EXIF GPS Stripping (`stripExif=true` default)** | `EXP-01`, `SHR-03` | **BUILT** | `GET /api/photos/:id/download`, `apps/client/src/lib/download.js`, `image-processor.js` |
| **Streaming Batch `.zip` Downloads (Library Multi-Select & Album Download All)** | `EXP-02`, `SHR-03` | **BUILT** | `POST /api/exports/zip`, `apps/server/src/modules/exports/`, `services/zip/zip-exporter.js` |
| **Web Share API & Clipboard/Download Fallback** | `SHR-02`, `BOOTH-03` | **BUILT** | `apps/client/src/lib/web-share.js`, `PhotoLightbox.jsx`, `PhotoBoothView.jsx` |
| **Expiring / PIN-Protected `ShareLink`s & Public `/s/:token` Viewer** | `SHR-01` | **IN PROGRESS (Phase 7D Slices 1–2 Backend BUILT)** | `packages/shared/src/shares.js`, `apps/server/src/modules/shares/`, `share_links` SQL table (CRUD + public PIN unlock + rate limit + EXIF-stripped media proxy built; Share modal & `/s/:token` viewer UI planned) |
| **Playwright Cross-Browser E2E Suite** | Launch QA | **NOT BUILT YET** | Playwright not installed; Vitest + RTL + Supertest cover unit & integration suites |

---

## 4. Explicitly Out of Scope (v1)

- Native iOS/Android App Store binaries (PWA only).
- AI image generation, auto-tagging, or background removal.
- Video recording, storage, or editing.
- Enterprise SSO / SAML and paid billing gateways.

## Classic Booth accessory amendment, December 13, 2026

The approved extension adds Off, Sunglasses, and Cowboy Hat controls to the existing Classic Booth filters drawer. MediaPipe landmarks select the most prominent visible face among up to four detections, with stable selection across near ties. Three.js renders locally hosted CC0 GLBs. Face geometry stays in memory. Captured composites preserve the selected accessory through color edits and export, with clean original comparison. No server endpoints or schema changes are required. See [the implementation plan](../context/classic-booth-accessories/PLAN.md) for behavior and verification.
