# Product Requirements Document: PhotoStudio MVP

## Executive Summary

**Product:** PhotoStudio  
**Version:** MVP (1.0)  
**Document Status:** Draft — Ready for Technical Design  
**Last Updated:** November 17, 2026  

### Product Vision
PhotoStudio is a secure, non-destructive **Responsive Web App / PWA** combining cloud photo management, a live-filter Photo Booth, customizable albums, date and EXIF/metadata search, a layered Studio Editor (adjustments, overlays, designs, emojis, pixel resizing, and exact target-KB compression), batch `.zip` downloads, and private link/app sharing—all protected by phone-number SMS Two-Factor Authentication (2FA).

### Success Criteria
- **Launch Goal (Assumption):** Ship a working, secure MVP to **50–100 beta users** within **4–8 weeks**.
- **Activation (Assumption):** `≥ 70%` of registered users complete SMS 2FA enrollment and upload or capture `≥ 1` photo.
- **Engagement (Assumption):** `≥ 3` edits, KB compressions, or exports/shares per active user per week.
- **Retention (Assumption):** `≥ 30%` 30-day user retention.

---

## Problem Statement

### Problem Definition
Users who capture event photos, organize personal memories, create quick social graphics, or prepare images for strict upload portals currently juggle disconnected apps: one for camera booth strips, another for cloud albums, another for sticker/text/overlay design, and separate untrusted online tools for `≤ Target KB` compression—often without SMS 2FA protection or EXIF GPS privacy controls.

### Impact Analysis
- **User Impact:** Eliminates multi-app friction by keeping capture, non-destructive layered editing, exact-KB export, and privacy-safe sharing in one unified workspace.
- **Market Impact:** *Unverified — external research (`research-PhotoStudio.md`) was not provided; market sizing and competitor claims remain assumptions pending verification.*
- **Business Impact:** Establishes a freemium-ready SaaS foundation (`5 GB` per-user storage quota) designed to control media storage and SMS verification unit costs from day one.

---

## Target Audience

### Primary Persona: Everyday Organizer & Event Sharer ("Maya")
**Demographics (Assumption):**
- Age 18–45, smartphone- and laptop-first user in Philippines (`+63`) or global markets, moderate technical comfort.

**Psychographics (Assumption):**
- Values fast, fun photo booth moments, clean chronological/event albums, and privacy control before sharing family or event photos online.

**Jobs to Be Done:**
1. **Functional:** Capture live-filter/strip photos, organize them into dated custom albums, search by date/metadata, and export or share safely.
2. **Emotional:** Feel confident that personal photos are protected by 2FA and won't leak GPS location metadata or lose their original versions.
3. **Social:** Share fun booth strips, emoji-decorated edits, and album links directly to Messenger, WhatsApp, Viber, Instagram, or web links.

**Current Solutions & Pain Points:**
| Current Solution | Pain Points | Our Advantage |
|-----------------|-------------|---------------|
| Separate web photo-booth sites *(assumption)* | No cloud album storage, limited post-capture layered editing | Instant save from Photo Booth straight into cloud albums or Studio Editor |
| Generic cloud galleries *(assumption)* | Weak creative overlays/emojis and no exact target-KB compressor | Built-in layered Studio Editor + `≤ Target KB` optimizer |
| One-off online KB compressors *(assumption)* | Privacy risk, ad clutter, destroys originals, no batch/album context | Non-destructive `EditProject` state + verified EXIF GPS stripping |

### Secondary Personas
- **Content Creators & Social Media Users:** Need quick aspect-ratio presets (`1:1`, `9:16`, `16:9`), picture-in-picture photo overlays, shapes, text boxes, and emojis.
- **Students & Professionals:** Need exact pixel resizing (`Width × Height`), ID/Passport aspect presets, and strict `≤ Target KB` (`50 KB`, `100 KB`, `200 KB`, `500 KB`, or custom) compression for forms and portals.

---

## User Stories

### Epic: Secure All-in-One Photo Booth, Studio & Vault

**Primary User Story:**  
"As an everyday user, I want to capture or upload photos behind SMS-2FA protection, organize them into custom-dated albums, edit/resize/compress them non-destructively, and download or share them without EXIF GPS leaks so that my memories and portal uploads stay organized, creative, and private."

**Acceptance Criteria:**
- [ ] User can register, verify mobile number via 6-digit SMS OTP, and sign in with 2FA protection (`AUTH-01`, `AUTH-02`).
- [ ] User can upload (`≤ 20 MB`, up to `25` files/batch) or capture via Photo Booth and view photos in a `< 1s` thumbnail gallery (`IMG-01`, `IMG-02`, `BOOTH-01`).
- [ ] User can perform non-destructive edits, resize, compress strictly `≤ Target KB`, save to custom albums, download (`.zip` or single), and share safely (`EDIT-01`–`SHR-03`).

### Supporting User Stories
1. **Secure Account & Recovery (`AUTH`):** "As a privacy-conscious user, I want SMS OTP 2FA, single-use backup codes, and secure phone-number updates so that my private photos stay protected even if my password leaks."
   - AC: OTP expires in 5 min, 60s resend cooldown (max 5/hr), 15-min lockout after 5 consecutive failures; backup codes generated on activation (`AUTH-02`–`AUTH-04`).
2. **Photo Management & Filtering (`IMG`, `SRCH`, `ALB`):** "As a user with hundreds of photos, I want to filter by capture/upload date, format, file size, and keywords and organize photos into custom-dated albums so that I can locate any photo quickly."
   - AC: Date presets + custom range picker, metadata/EXIF inspector panel, 30-day soft-delete Trash with restore/permanent delete, and safe album deletion choices (`IMG-03`, `IMG-04`, `SRCH-01`–`SRCH-03`, `ALB-01`–`ALB-04`).
3. **Photo Booth & Creative Editor (`BOOTH`, `EDIT`, `DES`, `EMOJI`):** "As a social media creator, I want real-time camera filters, multi-shot booth strips, picture-in-picture overlays, text/shapes, and searchable emojis at `60 fps` so that I can craft shareable visuals fast."
   - AC: Front/rear/webcam switching, countdown (`Off`/`3s`/`5s`/`10s`), mirror toggle, 10 filter presets (`0%–100%` intensity), layer ordering, and multi-step Undo/Redo + Before/After comparison.
4. **Exact Resizing & Target-KB Compression (`SIZE`, `COMP`):** "As a student/professional submitting portal documents, I want to resize images by exact pixels or aspect presets and compress them strictly `≤ Target KB` with a live quality preview so that my upload never gets rejected."
   - AC: Aspect-locked pixel/percentage resize, presets (`1:1`, `9:16`, `16:9`, `4:3`, ID/Passport), iterative `JPEG`/`WebP` optimization strictly `≤ Target KB` within `1–3s` (`≤ 15 MB` input), and side-by-side size/quality check.
5. **Export & Privacy-First Sharing (`EXP`, `SHR`):** "As a user sharing event albums, I want batch `.zip` downloads, revocable expiring/PIN share links, native OS Share Sheet integration, and EXIF GPS stripping so that sharing is convenient and safe."
   - AC: Single/batch `.zip` export, share link controls (public vs. password/PIN, expiry, download toggle, revoke), Web Share API/clipboard support, and verified EXIF GPS removal on export/share.

---

## Functional Requirements

### Core Features (MVP — P0)

#### Feature 1: Phone-Number 2FA & Account Security (`AUTH-01`, `AUTH-02`, `AUTH-03` backup codes, `AUTH-04`)
- **Description:** Email/username + password registration and login paired with E.164 mobile verification and 6-digit SMS OTP via a unified `SmsService` adapter supporting **Semaphore** (`+63`) and **Twilio** (global E.164). Includes single-use backup recovery codes and re-authenticated phone number changes.
- **User Value:** Protects personal and private media libraries against credential stuffing and unauthorized access.
- **Business Value:** Prevents abuse and limits SMS pumping / toll-fraud exposure via strict rate limits.
- **Acceptance Criteria:**
  - [ ] E.164 phone format and uniqueness validated before OTP dispatch.
  - [ ] OTP valid for 5 minutes; 60s resend cooldown (max 5/hr); 15-minute lock after 5 failed attempts.
  - [ ] Single-use hashed backup recovery codes generated on 2FA activation; phone updates require active session re-auth + OTP to new number.
- **Dependencies:** Semaphore & Twilio accounts/credentials; `User` and `OtpChallenge` database tables.
- **Estimated Effort:** Medium (M)

#### Feature 2: Photo Library CRUD, Metadata Search & Trash (`IMG-01`–`IMG-04`, `SRCH-01`–`SRCH-03`)
- **Description:** Single and batch uploads (`JPEG`, `PNG`, `WebP`, `HEIC/HEIF`, max `20 MB`/file, `25` files/batch) into a `5 GB`/user quota; lazy-loaded gallery grid + lightbox viewer (zoom, pan, next/prev, info sidebar); Save as Copy vs. Overwrite/Revert; 30-day soft-delete Trash; date (Capture vs. Upload) and metadata filtering + EXIF inspector.
- **User Value:** Centralized, reliable library where originals are never accidentally lost and files are easy to find.
- **Business Value:** Enforces storage quota accounting cleanly across originals, edits, and trashed items (excluding system thumbnails).
- **Acceptance Criteria:**
  - [ ] Supports drag-and-drop, file picker, and direct camera upload with validation, progress bars, and retry.
  - [ ] Thumbnails render in `< 1s` via CDN; `HEIC/HEIF` converts automatically when browser lacks native support.
  - [ ] Filterable by preset/custom date ranges, filename/caption/tags, format, size bucket, orientation, and album membership.
  - [ ] Soft-deleted items move to 30-day Trash with Restore and Permanent Delete (immediately reclaiming quota).
- **Dependencies:** Object storage + CDN, server `sharp` worker for HEIC/thumbnails, `Photo` entity.
- **Estimated Effort:** Large (L)

#### Feature 3: Customizable Albums (`ALB-01`–`ALB-04`)
- **Description:** Create, rename, and customize albums with event/custom dates (independent of upload date), descriptions, cover photos, and standard sorting (Date Taken, Date Added, Name, File Size). Safely delete albums with explicit choice to keep photos in library or move them to Trash.
- **User Value:** Organizes trips and events accurately regardless of when files were uploaded.
- **Business Value:** Increases user stickiness and drives multi-photo album sharing/ZIP exports.
- **Acceptance Criteria:**
  - [ ] Users can create albums from Albums view or from multi-selected photos.
  - [ ] Users can edit title, description, custom event date, and cover photo at any time.
  - [ ] Album deletion prompts: (1) Delete album only (keep photos), or (2) Delete album and move photos to Trash.
- **Dependencies:** `Album` and `AlbumPhoto` entities, Feature 2.
- **Estimated Effort:** Small–Medium (S–M)

#### Feature 4: Live Camera Photo Booth & Filters (`BOOTH-01`, `BOOTH-02`, `BOOTH-03`)
- **Description:** Browser camera integration (`getUserMedia`) with front/rear/webcam switching, graceful permission errors, countdown timer (`Off`, `3s`, `5s`, `10s`), mirror/flip toggle, single-shot capture, and 10 real-time filter presets (*Original, Vivid, Warm, Cool, Vintage, Retro Film, B&W, Sepia, High Contrast, Soft Glow*) with `0%–100%` intensity slider. Instant post-capture retake, download, share, album save, or open in Studio Editor.
- **User Value:** Delivers fun, instant photo-booth captures directly in the browser without installing a separate app.
- **Business Value:** Drives top-of-funnel engagement and immediate "aha!" value on first visit.
- **Acceptance Criteria:**
  - [ ] Graceful UI fallback if camera permission is denied or device lacks a camera.
  - [ ] Real-time filter preview and intensity slider render smoothly without blocking UI interactions.
  - [ ] Captured photo can be saved to an album, downloaded, shared, or opened in the Studio Editor in 1 click.
- **Dependencies:** Browser `MediaDevices.getUserMedia`, Canvas/WebGL filter pipeline.
- **Estimated Effort:** Medium–Large (M–L)

#### Feature 5: Non-Destructive Studio Editor, Resizer & Target-KB Compressor (`EDIT-01`–`EDIT-03`, `DES-01`–`DES-03`, `EMOJI-01`–`EMOJI-02`, `SIZE-01`–`SIZE-02`, `COMP-01`–`COMP-03`)
- **Description:** Client-side `60 fps` canvas editor supporting 9 color/tone adjustments, free/aspect-locked crop, 90° and fine-angle (`-45°` to `+45°`) rotation, flip, multi-step Undo/Redo, Before/After hold compare, PiP photo overlays (opacity, rounding, shadow/border), shapes/frames/text boxes, layer stack controls, searchable categorized emojis, exact pixel/percentage resizing with presets (`1:1`, `9:16`, `16:9`, `4:3`, ID/Passport), and iterative `≤ Target KB` compression (`50/100/200/500 KB` or custom) in `JPEG`/`WebP` with live side-by-side size/quality preview.
- **User Value:** Replaces both casual graphic editors and external KB-compression sites while keeping original photos intact via `EditProject`.
- **Business Value:** Strongest differentiator for students, professionals, and social creators.
- **Acceptance Criteria:**
  - [ ] Dragging overlays/emojis and scrubbing adjustment sliders maintain `60 fps` client-side responsiveness.
  - [ ] `EditProject` persists `adjustments_json` and `layers_json` non-destructively (Save as Copy or Overwrite with Revert).
  - [ ] Target-KB engine outputs a file strictly `≤ Target KB` in `JPEG` or `WebP` (with transparency fill warning for `PNG`) within `1–3s` for photos `≤ 15 MB`.
- **Dependencies:** HTML5 Canvas/WebGL/WASM image pipeline, `EditProject` entity.
- **Estimated Effort:** Extra Large (XL)

#### Feature 6: Download, Batch ZIP & Privacy-Safe Sharing (`EXP-01`–`EXP-02`, `SHR-01`–`SHR-03`)
- **Description:** Single-photo download (Original, Edited, or Quick-Export format/KB), multi-select/album **Download All** streaming `.zip`, revocable `ShareLink` URLs (public or password/PIN protected, expiration options, download toggle), Web Share API / platform quick-share / copy image/link, and EXIF GPS metadata stripping on export/share.
- **User Value:** Effortless, privacy-preserving distribution of individual photos or whole event albums.
- **Business Value:** Viral sharing loop via clean branded share pages.
- **Acceptance Criteria:**
  - [ ] Multi-file/album downloads stream a valid `.zip` with progress feedback without crashing server memory.
  - [ ] `ShareLink` enforces password/PIN, expiration timestamp, revocation, and `allow_download` rules server-side.
  - [ ] When `strip_exif` is enabled, exported/shared files contain zero GPS/location EXIF tags (verified server-side for downloads/links).
- **Dependencies:** Server streaming ZIP worker, `sharp` EXIF stripper, `ShareLink` entity, signed storage URLs.
- **Estimated Effort:** Medium–Large (M–L)

### Should Have (P1 — Post-Core MVP Polish)
- **Multi-Shot Photo Booth Strips & Themed Frames (`BOOTH-01`):** 3-photo vertical strip, 4-photo `2×2` collage with shot intervals, and classic/Polaroid frame templates *(deferred from P0 only if schedule tightens)*.
- **Trusted Device 30-Day Toggle (`AUTH-03`):** "Trust this device for 30 days" cookie/token to reduce SMS OTP frequency and SMS cost.
- **Manual Drag-and-Drop Album Reordering (`ALB-02`):** Custom drag ordering via `AlbumPhoto.position`.

### Could Have (P2 — Nice to Have)
- **Gallery Lightbox Slideshow Mode (`IMG-02`):** Automated timed slideshow playback in full-screen viewer.
- **Multi-Photo Collage Editor Templates (`DES-02`):** Pre-built multi-slot grid templates inside the Studio Editor.

---

## Out of Scope (Not in MVP)
- **Native Mobile App Store Builds (iOS/Android):** Excluded to avoid maintaining separate native codebases; PWA delivers cross-device mobile/desktop coverage first.
- **AI Image Generation, Auto-Tagging, or Background Removal:** Excluded from MVP to keep processing deterministic, zero-inference-cost, and free of model latency/safety complexity.
- **Video Capture, Storage & Editing:** Excluded due to substantially higher storage/transcoding bandwidth and `5 GB` quota economics.
- **Enterprise SSO / SAML & Multi-Tenant Admin Consoles:** Excluded; consumer/prosumer E.164 phone 2FA is the MVP target.
- **Integrated Paid Billing / Subscription Gateway:** Excluded from v1; quota enforcement (`5 GB`) ships first, with monetization hooks deferred until beta validation.

---

## Non-Functional Requirements

### Performance
- **Gallery Thumbnails:** `< 1s` initial viewport thumbnail load via progressive/lazy loading and CDN caching.
- **Editor Canvas:** `60 fps` interactive manipulation (sliders, layer dragging, emoji scaling/rotation) client-side.
- **KB Compression:** `1–3 seconds` for standard photos (`≤ 15 MB`).
- **Page Load:** `< 3 seconds` initial interactive app shell load on standard broadband/4G *(assumption)*.

### Security
- **Authentication:** `bcrypt` or `Argon2` password hashing; `SHA-256`/`HMAC` hashed short-lived OTPs; single-use hashed backup codes.
- **Authorization & Media Access:** Signed, short-lived URLs for private media; server-side ownership checks on `Photo`, `Album`, `EditProject`, and `ShareLink` enforcement (PIN/expiry/revocation).
- **Transport & Upload Safety:** HTTPS/TLS everywhere; MIME-type & magic-byte validation (`≤ 20 MB`/file, `≤ 25` files/batch); server-side EXIF GPS stripping (`SHR-03`).
- **SMS Anti-Abuse:** Per-IP and per-phone rate limiting, 60s cooldown, max 5 resends/hr, 5-attempt 15-min lockout, and toll-fraud/SMS-pumping safeguards.
- **AI/Tool Permissions:** Not applicable — no AI product tools or agents run in the MVP.

### AI / Automation Requirements
- **AI Surface:** **None** in the product (AI is used strictly for developer coding assistance).
- **Provider Strategy:** No product AI provider.
- **Output Contract:** Not applicable (deterministic image processing and JSON `EditProject` state).
- **Action Permissions / Data Retention / Cost Ceiling / Fallback / Eval Set:** Not applicable for MVP; any future post-MVP AI feature must undergo a separate privacy, retention, and cost review before implementation.

### Usability
- **Accessibility:** `WCAG 2.1 AA` baseline (keyboard navigation, ARIA labels on editor controls, sufficient color contrast).
- **Browser Support:** Latest 2 major versions of Chrome, Safari, Firefox, and Edge.
- **Mobile Support:** Responsive mobile-first touch gestures (pinch-zoom, drag, rotate) on iOS 14+ and Android 10+; graceful fallback where Web Share API (`navigator.share({ files })`) or `HEIC` decoding differs across browsers.
- **Design System:** Tailwind CSS + `shadcn/ui` *(confirmed default)*.

### Scalability
- **MVP Concurrency (Assumption):** `50–200` concurrent users (`100` initial beta users target) with horizontal stateless Next.js routes and decoupled media/ZIP workers.
- **Storage Quotas:** `5 GB`/user hard cap (originals + edited outputs + 30-day Trash; thumbnails excluded), `20 MB`/image, `25` files/batch.
- **Geographic Distribution:** Philippines (`+63` via Semaphore) + global users (via Twilio) + CDN-backed media delivery.

---

## Quality Standards

*Engineering quality standards (type safety, testing, code rules) are defined later in AGENTS.md (Part 4), not in this document.*

---

## UI/UX Requirements

### Design Principles
1. **Canvas-First Clarity:** Keep editing tools collapsible and touch-friendly so the photo canvas remains the focal point on both mobile and desktop.
2. **Non-Destructive Confidence:** Always clarify "Save as Copy" vs. "Overwrite" and keep "Before / After" and "Revert to Original" one tap away.
3. **Privacy Visible by Default:** Surface clear EXIF GPS strip toggles, share-link expiry/PIN badges, and 2FA status indicators.

### Information Architecture
```
├── Landing / Marketing Entry
├── Authentication
│   ├── Sign Up (Email/Username + Password + E.164 Phone)
│   ├── Sign In + 6-Digit SMS OTP Challenge (+ Backup Code Recovery)
│   └── Security Settings (Update Phone, Recovery Codes, Trusted Devices)
├── Gallery & Library
│   ├── All Photos Grid + Date/Metadata Filter Bar
│   ├── Lightbox Viewer + EXIF Info Inspector Sidebar
│   └── 30-Day Trash (Restore / Permanent Delete)
├── Albums
│   ├── Albums Overview (Cover, Custom Event Date, Count)
│   └── Album Detail (Sort, Add/Remove, Batch ZIP, Share Album)
├── Photo Booth
│   └── Live Camera (Countdown, Mirror, Live Filters, Single / Multi-Shot Strip, Instant Save/Edit)
├── Photo Studio Editor
│   ├── Adjustments & Filters + Transform (Crop/Rotate/Flip)
│   ├── Overlays, Designs, Text & Emoji Picker + Layer Stack
│   └── Resize (Pixels / Presets) + Target-KB Compressor (Preview & Export)
└── Public / PIN Share View (`/s/[token]`)
```

### Key User Flows

#### Flow 1: 2FA Phone Number Login
1. User enters email/username & password → 2. Server validates credentials → 3. Decision: if valid 30-day trusted device (P1), go to Gallery; otherwise dispatch 6-digit SMS OTP via `SmsService` → 4. User enters OTP (`< 5` attempts within 5 min) → 5. Authenticated Gallery access (or 15-min lockout on 5 failures).

#### Flow 2: Photo Booth → Studio Edit → Target-KB Export / Share
1. User opens Photo Booth (or uploads photo `≤ 20 MB`) → 2. Applies live filter/countdown and captures (or selects existing photo) → 3. Opens Studio Editor for adjustments, overlays/designs/emojis, and resizing → 4. Decision: if portal submission needed, runs `≤ Target KB` compressor (`JPEG`/`WebP`) and checks side-by-side preview; otherwise saves to custom-dated Album (`Save as Copy` or `Overwrite`) → 5. Downloads image/batch `.zip` or generates `ShareLink` (with optional PIN, expiry, and EXIF GPS stripping).

---

## Success Metrics

| Category | Metric | Target *(Assumptions)* | Measurement |
|----------|--------|------------------------|-------------|
| Activation | Signup → 2FA verified + `≥ 1` photo uploaded/captured | `≥ 70%` | Auth & `Photo` creation events |
| Engagement | Edits, KB compressions, or exports/shares per active user/week | `≥ 3` | Client/server export & `EditProject` events |
| Retention | 30-day returning active users | `≥ 30%` | Cohort login/session tracking |
| Revenue | Paid conversion *(post-MVP; not in v1)* | `N/A` in v1 (cost-per-user monitored) | Storage GB/user + SMS OTP spend/user |

---

## Constraints & Assumptions

### Constraints
- **Budget:** Free tier + pay-as-you-go SMS and object storage *(unverified assumption; Semaphore/Twilio & cloud pricing must be verified against current official docs)*.
- **Timeline:** 4–8 weeks MVP *(unverified assumption)*.
- **Resources:** Solo developer / small team building with AI coding assistance *(assumption)*.
- **Technical:** Responsive Web App / PWA (React / Next.js + HTML5 Canvas/WebGL/WASM + `sharp`/streaming ZIP workers); Semaphore (`+63`) & Twilio (E.164); `20 MB`/image (`25` batch), `5 GB`/user quota.
- **Compliance:** Must handle mobile phone numbers and personal photos responsibly (GDPR / Philippine Data Privacy Act considerations; exact legal review TBD).

### Assumptions
- Client devices running modern Chrome/Safari/Firefox/Edge can sustain `60 fps` Canvas/WebGL editing and `1–3s` WASM KB-compression for photos `≤ 15 MB` without offloading every preview to the server.
- Separating server-side `sharp` HEIC decoding and streaming `.zip` generation onto an appropriate Node/worker runtime avoids serverless timeout/memory limits.
- Most everyday and student users can stay within `5 GB` per user during beta without paid tiers.

### Open Questions
- **TBD — Exact Monthly Cost Ceiling:** What is the exact monthly dollar ceiling for SMS OTPs (Semaphore/Twilio) and object storage/CDN during beta?
- **TBD — Exact Target Launch Date:** Is there a hard calendar deadline within the 4–8 week MVP window?
- **TBD — Canvas & WASM Library Selection:** Which Canvas/WebGL library (e.g., Konva, Fabric.js, PixiJS) and WASM encoder (`@jsquash/*` vs. `sharp` fallback) best meet `60 fps` + `1–3s` target-KB compression on mid-range mobile devices? *(Deferred to Part 3 Technical Design or external research.)*
- **TBD — Hosting & Worker Runtime:** Where will streaming `.zip` and `sharp`/HEIC workers run if standard serverless functions have payload/timeout limits? *(Deferred to Part 3 Technical Design.)*
- **TBD — Data Privacy Compliance Scope:** Are formal Privacy Policy / Terms and data-deletion workflows required at beta launch under the Philippine Data Privacy Act or GDPR?

### Dependencies
- **SMS Gateways:** Semaphore API (`+63` sender registration/approval) and Twilio account (Verify/Messaging + geo-permissions). *(Note: Last-verified status — current pricing, sender-ID approval lead times, and quotas were not externally verified; check official Semaphore and Twilio docs before implementation.)*
- **Cloud Object Storage & CDN:** S3/R2-compatible storage + signed URLs + CDN thumbnail delivery. *(Note: Current egress/storage pricing must be verified against official vendor docs.)*
- **Browser APIs:** `MediaDevices.getUserMedia`, WebGL/Canvas/WASM, and Web Share API (`navigator.share`).

---

## MVP Definition of Done

### Feature Complete
- [ ] All P0 features (`AUTH`, `IMG`, `SRCH`, `ALB`, `BOOTH` core, `EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`, `EXP`, `SHR`) implemented
- [ ] All acceptance criteria met with zero placeholder content
- [ ] Code review completed

### Quality Assurance
- [ ] Critical-path tests passing (2FA OTP rules/lockout, upload/quota limits, target-KB `≤ Target KB`, EXIF GPS stripping, share-link permissions)
- [ ] Manual cross-browser testing completed (desktop + iOS Safari + Android Chrome camera/share/touch)
- [ ] Performance benchmarks met (`< 1s` thumbnails, `60 fps` canvas, `1–3s` KB compression)

### Documentation
- [ ] API & `SmsService` adapter documentation complete
- [ ] Basic user help / privacy notes drafted
- [ ] Deployment & environment variable guide created

### Release Ready
- [ ] Staging environment validated with real Semaphore/Twilio sandbox or test numbers
- [ ] Monitoring/alerting configured (especially SMS spend & storage quota alerts)
- [ ] Rollback plan documented
- [ ] Beta launch checklist verified (50–100 beta user capacity)

---
*PRD Version: 1.0*  
*Next Review: Upon Technical Design completion (Part 3)*  
*Owner: Project Developer*  
*Stakeholders: Project Developer, Beta Users*

---
## Handoff Context
<!-- Machine-readable summary for the next workflow step. Do not delete; the next prompt in the workflow reads this block. -->
- Stage: prd
- App name: PhotoStudio
- User level: B  (A = vibe coder, B = developer, C = in-between)
- Target platform: Responsive Web App / PWA (React / Next.js + HTML5 Canvas/WebGL)
- Budget: Free tier + pay-as-you-go SMS and object storage (unverified assumption; exact ceiling TBD)
- Timeline: 4-8 weeks MVP (unverified assumption; exact launch date TBD)
- AI in product scope: no
- Research status: not provided (external research not supplied; market/pricing claims marked as assumptions pending official doc verification)
- Constraints: Hybrid client Canvas/WebGL/WASM + server sharp/streaming ZIP; Semaphore (+63) and Twilio (E.164) behind SmsService adapter; 20 MB/image (25 batch max); 5 GB/user quota (originals + edits + 30-day Trash, excluding thumbnails); <1s thumbnails; 60 fps canvas; 1-3s KB compression (<=15 MB); bcrypt/Argon2 + SHA-256/HMAC OTP + signed URLs + EXIF GPS stripping; WCAG 2.1 AA
- Decisions: User level B; P0 core features (SMS 2FA + backup codes, Photo CRUD/Search/Trash, Custom Albums, Live Photo Booth + 10 filters, Layered Studio Editor + Emojis + Resize + <=Target KB Compressor, Single/ZIP Download + Expiring/PIN Share + EXIF GPS strip); P1 deferred polish (multi-shot booth strips/frames, 30-day trusted device toggle, manual drag-and-drop album reorder); P2 (slideshow, collage templates); Out of scope (native apps, AI image features, video, enterprise SSO, paid billing); UI stack Tailwind CSS + shadcn/ui; free/freemium-ready beta (50-100 users)
- Open questions: Exact monthly SMS/storage budget ceiling; exact launch date; Canvas/WebGL & WASM library selection (Konva vs Fabric vs PixiJS, @jsquash vs sharp); streaming ZIP/sharp worker hosting runtime; Philippine Data Privacy Act / GDPR compliance scope; current Semaphore/Twilio/object-storage pricing verification
- Source files: PRD.md (initial draft) → docs/PRD-PhotoStudio-MVP.md
---

```json
{
  "schemaVersion": 1,
  "documentType": "prd",
  "appName": "PhotoStudio",
  "oneLiner": "A secure, non-destructive PWA for live-filter photo booth capture, custom albums, layered studio editing, exact target-KB compression, and privacy-safe sharing protected by SMS 2FA.",
  "targetUsers": "Everyday users (primary), content creators & social media users, and students/professionals needing exact KB compression and resizing.",
  "phase": "Foundation",
  "mustHave": [
    "Account auth & SMS OTP 2FA via SmsService (Semaphore +63 / Twilio E.164) with backup recovery codes",
    "Photo CRUD, gallery/lightbox, date & metadata/EXIF search, and 30-day Trash (20 MB/file, 25 batch, 5 GB/user)",
    "Customizable albums with custom event dates, covers, sorting, and safe deletion",
    "Live Camera Photo Booth with countdown, mirror toggle, and 10 real-time filter presets",
    "Non-destructive Studio Editor (adjustments, transforms, PiP photo overlays, shapes/text, searchable emojis, pixel/preset resizing, and <= Target KB compression)",
    "Single & streaming ZIP batch download, revocable expiring/PIN ShareLinks, Web Share API, and EXIF GPS stripping"
  ],
  "niceToHave": [
    "Multi-shot Photo Booth strips/collages & themed frames (P1)",
    "30-day trusted device 2FA toggle (P1)",
    "Manual drag-and-drop album photo reordering (P1)",
    "Gallery lightbox slideshow mode (P2)",
    "Multi-photo collage editor templates (P2)"
  ],
  "notInMvp": [
    "Native iOS/Android app store builds",
    "AI image generation, auto-tagging, or background removal",
    "Video capture, storage, and editing",
    "Enterprise SSO / SAML",
    "Integrated paid billing / subscription gateway"
  ],
  "successMetrics": [
    "Launch goal: 50-100 beta users within 4-8 weeks (assumption)",
    "Activation: >= 70% of signups verify SMS 2FA and upload/capture >= 1 photo (assumption)",
    "Engagement: >= 3 edits, KB compressions, or exports/shares per active user/week (assumption)",
    "Retention: >= 30% 30-day user retention (assumption)"
  ]
}
```
