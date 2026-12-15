# 08 — Current Project State & Roadmap

> Last verified: `2026-12-04`. Update this file (and thin root [MEMORY.md](../MEMORY.md)) whenever a phase completes or active priorities shift.

---

## 1. Current Status Snapshot

- **December 14 Library slideshow:** Play/Pause/Replay is available for the loaded Library sequence. It advances every five seconds after image loading, stops at the end and pauses for interactions, image failures or tab hiding. The next product milestone remains Phase 7D.

- **December 13 Classic Booth extension:** Off, Sunglasses, and Cowboy Hat controls now use optional local MediaPipe tracking and Three.js GLBs. Captured composites preserve accessories during color edits and export. Simulated camera checks cover desktop/mobile layouts and mocked share/upload payloads. Chrome and Firefox fixtures and physical-camera startup pass. Safari, mobile hardware, and physical head-turn fit remain unverified. Evidence is in `context/classic-booth-accessories/CRITIQUE.md`.

- **Completed Core Phases:** Phases 1–7C (Auth/Clerk JIT Sync, Photo Vault + HEIC/Thumbnails + Search + 30-Day Trash & Auto-Purge, Customizable Albums, Live Camera Photo Booth + TikTok-style Meme Challenge, Non-Destructive Canvas2D Studio Editor + Resize + Target-KB Compressor, Single EXIF-Stripped Download, Streaming `.zip` Batch Export, Web Share API).
- **Completed UI/UX Overhauls:** Cozy Kawaii Stationery system applied & audited across `HomePage`, `PhotoGrid`, `UploadDropzone`, `AlbumsView`, `PhotoBoothView`, and the full **Meme Challenge** overhaul (camera-dominant desktop split, docked mobile reference above unobstructed camera, 4-tab non-destructive deck, 2-tab review sidebar, all P0/P1/P2 reliability fixes).
- **Knowledge Base Hardening:** Unified `knowledge-base/` Single Source of Truth + universal AI routers (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, Cursor, Copilot) + automated `npm run kb:verify` CI gate.

---

## 2. Next Milestone — Phase 7D (`SHR-01`: Expiring / PIN-Protected Share Links)

The PostgreSQL `share_links` table is already provisioned in `apps/server/src/db/migrations/001_init.sql`, but the application layer is **not yet implemented**:

<!-- kb:allow-planned-paths:start -->
1. **Shared Contracts (`packages/shared/src/`):** Add `shares.js` Joi schemas + `API_ENDPOINTS` entries for `/shares` and public `/shares/public/:token` (or `/s/:token`).
2. **Server Module (`apps/server/src/modules/shares/`):**
   - Authenticated CRUD: create link (photo or album, optional PIN hash, expiry timestamp, `allowDownload`, `stripExif` default `true`), list links per target, revoke link.
   - Public unlock & media proxy endpoints enforcing expiration, revocation, `allowDownload`, server-side `stripExif`, and brute-force rate limiting (install `express-rate-limit` when implementing Phase 7D).
<!-- kb:allow-planned-paths:end -->
3. **Client UI (`apps/client/src/`):**
   - Share Link management modal in `PhotoLightbox.jsx` and `AlbumsView.jsx`.
   - Public `/s/:token` route in `App.jsx` (outside `ProtectedHome`) with PIN unlock form and EXIF-stripped viewing/download.
4. **Tests & KB Sync:** Unit + Supertest + RTL tests, then update `knowledge-base/01-project-overview.md`, `knowledge-base/02-tech-stack-and-anti-patterns.md`, `knowledge-base/03-architecture-and-file-map.md`, `knowledge-base/04-api-and-shared-contracts.md`, and `knowledge-base/08-current-state-and-roadmap.md` + run `npm run kb:verify`.

---

## 3. Active Blockers & Open Pre-Beta Decisions

- **Live Automated Browser Screenshots:** Blocked on host until Chrome remote debugging (`chrome://inspect/#remote-debugging` generating `DevToolsActivePort`) is enabled and a Clerk session is signed in.
- **Open Pre-Beta Decisions (`TBD` before public launch):**
  - Exact monthly budget cap for Render, Clerk SMS MFA, and Cloudinary during beta.
  - Exact target beta launch date.
  - Formal Philippine Data Privacy Act (RA 10173) / GDPR privacy policy text and automated account deletion scope.
  - Optional cleanup of legacy unused `@aws-sdk/client-s3` & `@aws-sdk/s3-request-presigner` from `apps/server/package.json`.
  - Cross-browser launch smoke tests (optional Playwright setup).

---

## 4. PhotoStudio 2.0 — Together Booth (planned)

The [PhotoStudio 2.0 PRD](../docs/PRD-PhotoStudio-v2.0.md) describes a private photo session for two people on separate devices. Both see themselves in one live scene with their real backgrounds removed. Phase 7D remains the next milestone. Joining a live room and viewing a saved photo use separate invitations.

1. **Validate the experience** — Test hand alignment across the center of the frame, on-device background removal, capture timing, mobile performance and relay costs on separate networks.
2. **First release (`TOG-01`–`TOG-12`)** — Plan for private invitations, optional voice, a shared scene, synchronized photos and strips, mutual approval, independent saves and recovery from interruptions.
3. **Later work** — Add guided poses and matching effects (`TOG-13`–`TOG-14`). Explore shared collections (`TOG-15`) separately.
