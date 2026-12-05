# Memory — PhotoStudio Active Handoff

> Thin live-state pointer synced with [knowledge-base/08-current-state-and-roadmap.md](knowledge-base/08-current-state-and-roadmap.md) and [knowledge-base/decisions/ADR-LOG.md](knowledge-base/decisions/ADR-LOG.md). Start at [knowledge-base/INDEX.md](knowledge-base/INDEX.md) for full verified ground truth.

## Current State (`2026-12-04`)

- **Latest completed work:**
  1. Redesigned Step 4 (`BoothSetupPicPicker.jsx`) to be distraction-free **stats-only** (source tabs with counts, a paginated 5-per-page text-row selection list with `Previous` / `Page X of Y` / `Next` controls, direct `1`–`4` numbered badges, and zero image previews or extra summary strip) and added a dedicated **Preview** step (`BoothSetupWizard.jsx`) that renders the chosen pose previews (`1`–`4`) only once the user clicks Next.
  2. Installed `blader/humanizer` (`v4.0.0`) locally at `C:\Users\pwt\.gemini\config\skills\humanizer\SKILL.md` and applied its full anti-AI-writing pass (§1–§26) across all Photo Booth UI screens and built-in meme packs, captions, and pose tips in plain, friendly everyday English.
  3. Decluttered and streamlined the full **Photo Booth & Meme Challenge** journey from setup stepper through fullscreen 50/50 split capture and `#meme-deck-drawer`: eliminated the redundant standalone `Pic Source` step via inline source tabs (`Built-in` | `Library` | `Uploads` | `My Mix`), replaced wrapping summary chips with a single-line breadcrumb trail, flattened resting option cards, removed redundant/overlapping floating badges on the 50/50 capture stage, consolidated active filter readout onto the `Filters` button and session options into one compact icon popover, and simplified deck tiles with corner heart toggles.
  4. Built the unified, mechanically verified `knowledge-base/` Single Source of Truth + universal AI routers (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursor/rules/photostudio.mdc`, `.github/copilot-instructions.md`, `knowledge-base/AI-BOOTSTRAP.md`) + `npm run kb:verify` CI gate.
  5. Completed full Photo Booth **Meme Challenge** UI/UX, responsive (`360px`–`1440px`), and P0/P1/P2 reliability overhaul (`PhotoBoothView.jsx`, `MemeReferenceStage.jsx`, `MemePickerPanel.jsx`, `MemeReviewControls.jsx`, `HomePage.jsx`, `meme-compositor.js`, `meme-presets.js`).
  6. Completed Cozy Kawaii Stationery overhauls across `HomePage`, `PhotoGrid`, `UploadDropzone`, `AlbumsView`, and `PhotoBoothView`.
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
