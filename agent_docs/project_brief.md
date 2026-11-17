# Project Brief

## Product

- **One-line vision:** A secure, non-destructive PERN PWA for live-filter photo booth capture, custom albums, layered studio editing, exact target-KB compression, and privacy-safe sharing protected by SMS 2FA.
- **Target users:** Everyday users organizing/sharing event photos (primary), content creators & social media users, and students/professionals needing exact KB compression and pixel resizing for portals.
- **Primary user outcome:** Capture or upload photos behind SMS-2FA protection, organize them into custom-dated albums, edit/resize/compress them non-destructively (`≤ Target KB`), and download or share them without leaking EXIF GPS metadata.

## Scope

- **Must ship (P0):**
  - Account registration/login & SMS OTP 2FA via `SmsService` (Semaphore `+63` / Twilio E.164) with single-use backup recovery codes (`AUTH-01`–`AUTH-04`)
  - Photo CRUD, `< 1s` thumbnail gallery & lightbox, date (Capture vs. Upload) & metadata/EXIF search, and 30-day Trash (`20 MB`/file, `25` batch max, `5 GB`/user quota) (`IMG-01`–`IMG-04`, `SRCH-01`–`SRCH-03`)
  - Customizable albums with custom event dates, covers (with automatic fallback), sorting, and safe deletion (`ALB-01`–`ALB-04`)
  - Live Camera Photo Booth with countdown (`Off`/`3s`/`5s`/`10s`), mirror toggle, and 10 real-time filter presets (`0%–100%` intensity) (`BOOTH-01`–`BOOTH-03`)
  - Non-destructive Studio Editor at `60 fps`: adjustments, transforms, PiP photo overlays, shapes/frames/text, searchable emojis, pixel/preset resizing, and `1–3s` `≤ Target KB` compression (`50/100/200/500 KB` or custom) in `JPEG`/`WebP` (`EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`)
  - Single & streaming `.zip` batch download, revocable expiring/PIN `share_links`, Web Share API, and server-verified EXIF GPS stripping (`EXP-01`–`EXP-02`, `SHR-01`–`SHR-03`)
- **Deferred polish (P1 / P2):**
  - Multi-shot Photo Booth strips/collages & themed frames (P1)
  - 30-day trusted device 2FA toggle (P1)
  - Manual drag-and-drop album photo reordering (P1)
  - Gallery lightbox slideshow mode (P2)
  - Multi-photo collage editor templates (P2)
- **Not in v1:**
  - Native iOS/Android app store builds
  - AI image generation, auto-tagging, or background removal
  - Video capture, storage, and editing
  - Enterprise SSO / SAML
  - Integrated paid billing / subscription gateway

## Principles

- Solve the P0 user story before adding P1/P2 polish.
- Preserve original uploaded images (`edit_projects` JSON state + explicit Save as Copy vs. Overwrite/Revert).
- Never trust client-only validation for storage quotas, file MIME/magic bytes, 2FA state, share-link permissions, or EXIF GPS removal.
- Verify user-visible canvas, camera, and responsive behavior in a real browser viewport.

## AI Position

*Not applicable — AI is not part of the PhotoStudio product (used strictly for coding assistance during development).*
