# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary — Everyday Organizers & Event Sharers ("Maya"):** Age 18–45, smartphone- and laptop-first users (Philippines `+63` and global markets) with moderate technical comfort. They capture event photos, organize personal memories into custom-dated albums, and want privacy protection before sharing photos online.
- **Secondary — Content Creators & Social Media Users:** Creators needing quick aspect-ratio presets (`1:1`, `9:16`, `16:9`), picture-in-picture photo overlays, shapes/frames, text boxes, and searchable emojis.
- **Secondary — Students & Professionals:** Users preparing uploads for forms and strict portals who need exact pixel resizing (`Width × Height`), ID/Passport aspect presets, and strict `≤ Target KB` compression (`50 KB`, `100 KB`, `200 KB`, `500 KB`, or custom).

## Product Purpose

PhotoStudio is a secure, non-destructive Responsive Web App / PWA combining cloud photo management, a live-filter Photo Booth (Classic + Solo/Duo Meme Challenge), customizable albums, date and EXIF/metadata search, a layered Canvas2D Studio Editor (`≤ Target KB` compressor & pixel resizing), batch `.zip` downloads, and privacy-safe sharing behind phone-number SMS Two-Factor Authentication (2FA).

It exists to replace disconnected, ad-cluttered, or privacy-risky tools (separate camera-booth websites, generic cloud galleries, graphic overlay apps, and one-off online KB compressors) with one unified workspace where originals stay intact and EXIF GPS location data is stripped on export.

MVP success targets launching to 50–100 beta users within 4–8 weeks with `≥ 70%` SMS 2FA + first-photo activation, `≥ 3` edits/compressions/exports per active user per week, and `≥ 30%` 30-day retention.

## Positioning

- **End-to-end non-destructive studio + portal utility:** Moves seamlessly from live-filter Photo Booth capture or batch upload into custom-dated albums, layered editing (`edit_projects`), exact `≤ Target KB` optimization in `1–3s` (`JPEG`/`WebP`), and streaming `.zip` or expiring/PIN sharing without losing original files.
- **Privacy and security by construction:** Clerk-managed SMS OTP 2FA, server-verified EXIF GPS stripping by default on export/share, and explicit Save as Copy vs. Overwrite/Revert flows.
- **Deterministic processing (zero product AI):** Deliberately avoids AI generation, auto-tagging, or background removal in MVP to keep edits predictable, fast, and free of model-inference cost or latency.

## Operating Context

- **Environments & Devices:** Modern desktop, tablet, and mobile browsers (latest 2 major versions of Chrome, Safari, Firefox, Edge) plus installable PWA mode (`vite-plugin-pwa`), supporting touch gestures on iOS 14+ and Android 10+.
- **Core Workflows:**
  - **Authentication & Recovery:** Clerk registration, sign-in, SMS OTP MFA, backup recovery codes (`/sign-in`, `/sign-up`), `<UserButton />` profile/phone management, and Just-In-Time (JIT) local PostgreSQL `users` quota sync.
  - **Photo Vault & Search:** Drag-and-drop/picker/camera upload (`JPEG`, `PNG`, `WebP`, `HEIC/HEIF`), thumbnail gallery, Lightbox viewer with EXIF Inspector, Capture vs. Upload date/metadata/keyword filtering, and 30-day Trash (Restore / Permanent Delete).
  - **Albums:** Custom event dates independent of upload date, descriptions, cover selection with non-trashed fallback, sorting (`Date Taken`, `Date Added`, `Name`, `File Size`), and safe deletion (keep photos or move to Trash).
  - **Photo Booth & Meme Challenge:** Browser `getUserMedia` camera switching (front/rear/webcam), countdown (`Off`, `3s`, `5s`, `10s`), mirror toggle, 10 real-time filter presets (`0%–100%` intensity), and Solo/Duo Meme Challenge (1/3/4-shot strips, 3 frame themes, Built-in/Uploads/Library/Albums/My Mix decks) with immediate retake, download, share, album save, or Studio Editor handoff.
  - **Studio Editor & Export:** Native Canvas2D editor with 9 color/tone adjustments, crop/rotate/flip, Undo/Redo, Before/After compare, PiP photo overlays, shapes/frames/text, layer ordering, searchable categorized emojis, pixel/percentage/aspect resizing, `≤ Target KB` compression preview, single/streaming `.zip` downloads, Web Share API / clipboard fallback, and planned revocable expiring/PIN `share_links` (`/s/:token`, Phase 7D).

## Capabilities and Constraints

- **Quotas & File Limits:** `20 MB` max per image upload, `25` files max per batch, and `5 GB` (`5,368,709,120` bytes) storage quota per user (covering originals, edited outputs, active 15-minute pending uploads, and 30-day Trash; system thumbnails excluded).
- **Performance & Media Constraints:**
  - Client-side Canvas2D editing and iterative `≤ Target KB` compression (`apps/client/src/lib/target-kb.js`) for images `≤ 15 MB` (`JPEG`/`WebP`, with white/custom fill or WebP warning when source PNG has transparency).
  - Server-side `heic-convert` + `sharp` fallback for `HEIC/HEIF` decoding, `400px` WebP thumbnails, and EXIF GPS metadata stripping; sequential streaming `archiver` `.zip` exports to stay within Render starter RAM limits.
- **Technical Stack & Integrations:** Plain JavaScript (ESM) monorepo (`apps/client` React 19 + Vite PWA + Tailwind CSS v4 + React Query; `apps/server` Express + `node-postgres` `pg.Pool`; `packages/shared` Joi schemas), Clerk Auth/MFA, Cloudinary Free Tier signed direct uploads & CDN delivery, PostgreSQL, and Render hosting with same-origin `/api/*` proxy.
- **Out of Scope (MVP):** Native iOS/Android App Store builds, AI image generation/auto-tagging/background removal, video capture/storage/editing, enterprise SSO/SAML, and integrated paid billing.
- **Explicitly Undecided Open Decisions:**
  - Exact monthly dollar ceiling for Render, Clerk SMS MFA, and Cloudinary during beta (`TBD`).
  - Exact target beta launch date within the 4–8 week MVP window (`TBD`).
  - Formal Philippine Data Privacy Act (RA 10173) / GDPR privacy policy text and automated account-deletion scope before public beta (`TBD`).

## Brand Commitments

- **Product Name:** PhotoStudio (`PhotoStudio — Photo Vault, Booth & Studio Editor`).
- **Existing Assets:** [public/favicon.svg](public/favicon.svg) and [public/pwa-icon.svg](public/pwa-icon.svg).
- **Voice & Brand Guardrails:** Locked to the **Cozy Kawaii Stationery (Blush & Raspberry Rose)** visual system in [DESIGN.md](../../DESIGN.md) and [knowledge-base/06-design-system-and-ui.md](../../knowledge-base/06-design-system-and-ui.md) (Champagne `#FBF4EB`, Blush `#FBD9E5`, Raspberry Rose `#C43670`, Sunset `#F3CC97`, Deep Berry `#6B1B3D`, flat `2px` sticker borders, neutral matte `#1E1E20` behind photos/camera/editor), upholding canvas-first clarity, non-destructive confidence, and visible privacy controls.

## Evidence on Hand

- Mechanically verified Knowledge Base in [knowledge-base/INDEX.md](../../knowledge-base/INDEX.md), plus approved baseline [docs/PRD-PhotoStudio-MVP.md](../../docs/PRD-PhotoStudio-MVP.md), [DESIGN.md](../../DESIGN.md), and [MEMORY.md](../../MEMORY.md).
- Implemented React client views and tests under `apps/client/src/` covering Clerk auth, Gallery/Search/Lightbox/Trash, Albums, Photo Booth, Studio Editor, Target-KB compressor, EXIF-stripped single & `.zip` downloads, and Web Share API fallback (with `ShareLink` `/s/:token` viewer and cross-browser QA still pending).
- **Absences not to fabricate:** No customer testimonials, user quotes, case studies, press coverage, pricing plans, or live beta metrics exist yet; future surfaces must not invent them.

## Product Principles

1. **Non-Destructive Confidence:** Never risk a user's original memory—keep `edit_projects` reversible, distinguish Save as Copy from Overwrite/Revert clearly, and back deletes with a 30-day Trash.
2. **Privacy Visible by Default:** Make SMS 2FA protection, EXIF GPS stripping toggles, and share-link expiry/PIN rules explicit and verifiable rather than buried.
3. **Canvas-First Utility:** Keep tools collapsible and responsive so the photo remains primary across mobile touchscreens and desktop viewports.
4. **Deterministic Precision:** Guarantee exact pixel dimensions, verified `≤ Target KB` outputs, and accurate storage-quota math without AI guesswork.
5. **Server-Enforced Trust:** Enforce storage quotas, magic-byte file checks, Clerk JWT auth, share-link rules, and EXIF GPS stripping on the server regardless of client state.

## Accessibility & Inclusion

- **Standard:** `WCAG 2.1 AA` baseline (keyboard navigation, ARIA labels on editor and booth controls, and accessible color contrast).
- **Device & Capability Inclusion:** Mobile-first touch gestures (pinch-zoom, drag, rotate) on iOS 14+ and Android 10+, plus graceful fallbacks when camera access is denied/missing, `HEIC` requires server conversion, or `navigator.share({ files })` falls back to clipboard/download.
