# Memory — PhotoStudio Active Handoff

> Thin live-state pointer synced with [knowledge-base/08-current-state-and-roadmap.md](knowledge-base/08-current-state-and-roadmap.md) and [knowledge-base/decisions/ADR-LOG.md](knowledge-base/decisions/ADR-LOG.md). Start at [knowledge-base/INDEX.md](knowledge-base/INDEX.md) for full verified ground truth.

## Current State (`2026-12-04`)

- **Latest completed work:**
  1. Built the **fullscreen 50/50 split capture stage** (`BoothFullscreenCaptureStage.jsx`, refactored `MemeReferenceStage.jsx` & `PhotoBoothView.jsx`) launching after setup into a true full-viewport (`fixed inset-0`) capture overlay: side-by-side 50/50 on desktop (`md+`), top-and-bottom 50/50 on mobile (`<md`) for Meme Challenge, and 100% live camera for Classic Booth, with Cozy Kawaii Stationery floating pills (`← Edit Setup`, `Pose` / `● Reference`, `● Your Camera`, `Timer`, Mirror, Flip, `Filters`), bottom pose/shot queue dock + responsive shutter, lightweight `#booth-filters-drawer` & `#meme-deck-drawer` overlays, and automatic exit into Review & Save.
  2. Built the guided Photo Booth pre-capture setup wizard (`BoothSetupWizard.jsx`, `BoothSetupPicPicker.jsx`, `booth-setup-storage.js`, integrated into `PhotoBoothView.jsx` & `MemeReferenceStage.jsx`) with camera-off-until-capture gating, dynamic Classic (2-step) / Meme Solo (6-step) / Meme Duo (7-step) branching, ordered reference pic selection (`#1`, `#2`, `#3`…) from Built-in / Library & Albums / Device Uploads / My Mix, persisted `Quick Start / Skip setup`, and `Edit Setup` re-entry.
  2. Built the unified, mechanically verified `knowledge-base/` Single Source of Truth + universal AI routers (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursor/rules/photostudio.mdc`, `.github/copilot-instructions.md`, `knowledge-base/AI-BOOTSTRAP.md`) + `npm run kb:verify` CI gate.
  3. Completed full Photo Booth **Meme Challenge** UI/UX, responsive (`360px`–`1440px`), and P0/P1/P2 reliability overhaul (`PhotoBoothView.jsx`, `MemeReferenceStage.jsx`, `MemePickerPanel.jsx`, `MemeReviewControls.jsx`, `HomePage.jsx`, `meme-compositor.js`, `meme-presets.js`).
  4. Completed Cozy Kawaii Stationery overhauls across `HomePage`, `PhotoGrid`, `UploadDropzone`, `AlbumsView`, and `PhotoBoothView`.
- **Current phase:** Phases 1–7C complete (`AUTH`, `IMG`, `SRCH`, `ALB`, `BOOTH` + Meme Challenge, `EDIT`/`DES`/`EMOJI`/`SIZE`/`COMP`, `EXP-01..02`, `SHR-02..03`) -> **Next: Phase 7D (`SHR-01` Expiring / PIN-Protected `ShareLink`s & public `/s/:token` viewer)**.
- **Active blockers:**
  - Automated Chrome DevTools browser inspection is blocked on the host until `chrome://inspect/#remote-debugging` (`DevToolsActivePort`) is enabled and a Clerk session is signed in.
  - `.env` contains live Neon PostgreSQL, Clerk, and Cloudinary credentials (never commit or expose).

## Completed Milestones Checklist

- [x] PERN ESM monorepo scaffold (`packages/shared`, `apps/server`, `apps/client` in plain JS + Joi)
- [x] PostgreSQL schema & idempotent migration runner (`apps/server/src/db/migrations/001_init.sql` + `pg.Pool`)
- [x] Clerk Auth & SMS 2FA + JIT PostgreSQL `users` `5 GB` quota sync (`AUTH-01`–`AUTH-04`)
- [x] Batch Cloudinary Upload, HEIC/`sharp` `400px` WebP Thumbnails, Gallery Grid, Lightbox & Soft-Delete (`IMG-01`–`IMG-02`)
- [x] 30-Day Trash View, Restore, Permanent Delete & Scheduled Auto-Purge (`IMG-04`)
- [x] Metadata Editing, EXIF Inspector & Date/Keyword/Format/Size/Orientation Search (`IMG-03`, `SRCH-01`–`SRCH-03`)
- [x] Customizable Albums with Event Dates, Cover Fallback, Sorting, Delete Modes & `/albums/:albumId` Deep Links (`ALB-01`–`ALB-04`)
- [x] Live Camera Photo Booth (10 Filters) + Solo/Duo Meme Challenge (1/3/4-Shot Strips, Frames, Custom/Library/Album/Mix Decks) (`BOOTH-01`–`BOOTH-03`)
- [x] Studio Editor (Canvas2D adjustments, layers, emojis, pixel resize, `<= Target KB` compression, Copy/Overwrite/Revert) (`EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`)
- [x] Single EXIF-Stripped Download, Streaming `.zip` Batch Export & Web Share API (`EXP-01`–`EXP-02`, `SHR-02`–`SHR-03`)
- [x] Unified `knowledge-base/` Single Source of Truth + `npm run kb:verify` CI gate
- [ ] Phase 7D: Expiring / PIN-Protected `ShareLink`s (`/api/shares`) & Public `/s/:token` Viewer (`SHR-01`)
- [ ] Pre-beta launch checks (privacy policy text, budget cap, cross-browser QA)

## Full Decision History & Details

- Active roadmap & open decisions: `knowledge-base/08-current-state-and-roadmap.md`
- Architecture Decision Records (ADR-001 through ADR-010): `knowledge-base/decisions/ADR-LOG.md`
- Known issues & testing playbook: `knowledge-base/07-conventions-gotchas-testing.md`
