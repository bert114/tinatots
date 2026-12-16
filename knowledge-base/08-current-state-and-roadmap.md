# 08 — Current Project State & Roadmap

> Last verified: `2026-12-04`. Update this file (and thin root [MEMORY.md](../MEMORY.md)) whenever a phase completes or active priorities shift.

---

## 1. Current Status Snapshot

- **December 14 Library slideshow:** Play/Pause/Replay is available for the loaded Library sequence. It advances every five seconds after image loading, stops at the end and pauses for interactions, image failures or tab hiding. The next product milestone remains Phase 7D.

- **December 13 Classic Booth extension:** Off, Sunglasses, and Cowboy Hat controls now use optional local MediaPipe tracking and Three.js GLBs. Captured composites preserve accessories during color edits and export. Simulated camera checks cover desktop/mobile layouts and mocked share/upload payloads. Chrome and Firefox fixtures and physical-camera startup pass. Safari, mobile hardware, and physical head-turn fit remain unverified. Evidence is in `context/classic-booth-accessories/CRITIQUE.md`.

- **Completed Core Phases:** Phases 1–7D (`Auth/Clerk JIT Sync`, `Photo Vault + HEIC/Thumbnails + Search + 30-Day Trash & Auto-Purge`, `Customizable Albums + Manual ALB-02 Drag/Menu Reordering`, `Live Camera Photo Booth + TikTok-style Meme Challenge`, `Non-Destructive Canvas2D Studio Editor + DES-02 Multi-Photo Collage Templates + Resize + Target-KB Compressor`, `Single EXIF-Stripped Download`, `Streaming .zip Batch Export`, `Web Share API`, `Share Links + /s/:token Viewer`).
- **Completed UI/UX Overhauls:** Cozy Kawaii Stationery system applied & audited across `HomePage`, `PhotoGrid`, `UploadDropzone`, `AlbumsView`, `PhotoBoothView`, and the full **Meme Challenge** overhaul (camera-dominant desktop split, docked mobile reference above unobstructed camera, 4-tab non-destructive deck, 2-tab review sidebar, all P0/P1/P2 reliability fixes).
- **Knowledge Base Hardening:** Unified `knowledge-base/` Single Source of Truth + universal AI routers (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, Cursor, Copilot) + automated `npm run kb:verify` CI gate.

---

## 2. Phase 7D (`SHR-01`: Expiring / PIN-Protected Share Links) — Implemented

The PostgreSQL `share_links` table is provisioned in `apps/server/src/db/migrations/001_init.sql`, and **Slices 1–3 are implemented end-to-end:**

1. **Shared & Backend (`packages/shared/src/shares.js`, `apps/server/src/modules/shares/`):** `POST/GET/DELETE /api/shares`, public `GET /api/shares/public/:token`, `POST /api/shares/public/:token/unlock` (5/15m PIN rate limit + HMAC HttpOnly cookie), and `GET /api/shares/public/:token/photos/:photoId/media` (EXIF-stripped media proxy).
2. **Client UI & Routes (`apps/client/src/`):**
   - `api.shares.*` client facade in `apps/client/src/lib/api.js`.
   - `ShareLinkModal` (`apps/client/src/components/shares/ShareLinkModal.jsx`) wired into `PhotoLightbox.jsx` (via `HomePage.jsx`) and `AlbumsView.jsx` for creating, copying, and revoking expiring/PIN-protected links with `allowDownload` and `stripExif` toggles.
   - Public `/s/:token` route (`apps/client/src/components/shares/PublicShareView.jsx` in `App.jsx` outside `ProtectedHome`) with PIN unlock handling (`401`/`429`), expired/revoked (`410`) states, and EXIF-stripped proxy viewing/download.
3. **Tests:** Covered by `packages/shared/src/shares.test.js`, `apps/server/src/modules/shares/shares.{queries,}.test.js`, and `apps/client/src/components/shares/ShareLinks.test.jsx`.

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

## 4. PhotoStudio 2.0 — Together Booth (in progress)

The [PhotoStudio 2.0 PRD](../docs/PRD-PhotoStudio-v2.0.md) describes a private photo session for two people on separate devices. Both see themselves in one live scene with their real backgrounds removed. Phase 7D remains the next MVP milestone, and joining a live room uses separate invitations from saved-photo share links.

1. **Slices 1–12 implemented (`TOG-01`–`TOG-14`, live peer, clock sync, keepsake & direct slot gestures)** — Private ephemeral rooms, 15-minute single-use invite links, host revoke/accept/decline/end controls, public `/together/:token` guest gate, 6 shared scenes (`1`/`3`-shot format), coordinated filters/props/themed frames synced across preview and export, optional shared pose prompts (select/skip/hide kept out of saved photo), private preview consent gate, synchronized own-slot button + direct pointer-drag/pinch/keyboard arrow framing (`applyPointerDragToTransform`, `applyPinchScaleToTransform`), NTP-midpoint clock-offset shutter sync + per-shot `captureDeltaMs` measurement (`GET /api/together/time` + `together-clock.js`), synchronized countdown & cancellation, ordered paired capture, per-shot/full retake, versioned mutual approval (`Keep`), GPS-free Canvas2D download, independent host/signed-in-guest Library saves with non-blocking failure fallback, post-exit approved keepsake download retention (pre-approval discarded), fail-closed on-device cutout segmentation + media-track cleanup, ephemeral WebRTC signaling relay, configurable `VITE_TOGETHER_ICE_SERVERS` STUN/TURN peer controller wired into live stage cutout/audio rendering, separate-permission optional voice chat (`together-voice.js` + audio track cleanup), and automatic disconnect + explicit-resume recovery (`packages/shared/src/together.js`, `apps/server/src/modules/together/`, `apps/client/src/lib/{together-scene,together-cutout,together-webrtc,together-voice,together-clock}.js`, `apps/client/src/components/booth/{TogetherHostLobby,TogetherGuestView,TogetherStagePanel}.jsx`).
2. **Invite recovery** — The owner and one guest can open the same URL. Same-origin requests preserve the guest session, and a reload restores the room with media off. Private preview uses [the bundled model](../apps/client/public/together/README.md). See the [local two-browser report](../TOGETHER-BOOTH-REPORT.md).
3. **Next v2 work** — Verify live WebRTC video, audio and TURN traversal on physical devices, validate capture timing across separate networks and explore shared collections (`TOG-15`).
