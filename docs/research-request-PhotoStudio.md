## Deep Research Request: PhotoStudio

<context>
I need comprehensive technical research on architecting and building **PhotoStudio** (Photo Management, Photo Booth & Studio Editor App) as a **Startup / Indie SaaS or Portfolio MVP** (target timeline: 4–8 weeks MVP [suggested default]; budget: free tier + pay-as-you-go SMS/object storage [suggested default]).

**Product Vision:**
An all-in-one, non-destructive **Responsive Web App / PWA** combining cloud photo management, a live-filter WebRTC/Canvas Photo Booth (single shot + multi-shot strips/collages), customizable albums (event dates, covers, drag-and-drop sorting), date & EXIF/metadata search, a layered Studio Editor (adjustments, crop/rotate, picture-in-picture photo overlays, shapes/text/frames, searchable emojis, pixel/aspect-ratio resizing, and exact target-KB compression), batch `.zip` downloads, and expiring/PIN-protected sharing—secured by phone-number SMS Two-Factor Authentication (2FA).

**Target Audience:**
- Everyday users capturing, filtering, organizing, and sharing personal/event photos
- Content creators & social media users designing quick graphics, overlays, emojis, and aspect ratios
- Students & professionals needing quick pixel resizing and exact `≤ Target KB` image compression for portals, forms, and ID/document submissions

**Technical Context:**
- **User Level:** B (Developer)
- **Target Platform:** Responsive Web App / PWA (React + Vite + TypeScript + Express.js/Node.js + PostgreSQL — PERN stack + HTML5 Canvas/WebGL), supporting desktop, tablet, and mobile viewports with touch gestures, camera access, and Web Share API.
- **Confirmed Stack & Constraints:**
  - **Processing Architecture (Hybrid):** Client-side HTML5 Canvas/WebGL/WASM (React + Vite PWA) for `60 fps` live Photo Booth filters, Studio Editor layers, and instant KB-compression previews; server-side Express.js/Node.js workers (`sharp` + `heic-convert` + streaming `archiver` ZIP) for thumbnails, HEIC/HEIF decoding fallback, verified EXIF GPS stripping, and batch `.zip` downloads.
  - **SMS 2FA:** **Semaphore** (for Philippines `+63` traffic) and **Twilio** (for global E.164 coverage and toll-fraud protection), abstracted behind a unified `SmsService` adapter.
  - **Auth & Security Rules:** Email/username + password (`bcrypt`/`Argon2`), 6-digit SMS OTP (`SHA-256`/`HMAC`, 5-min expiry, 60s resend cooldown, max 5 resends/hr, 15-min lock after 5 failures), 30-day trusted device option, single-use backup recovery codes, re-auth + OTP on phone change, HTTPS/TLS, signed short-lived URLs for private media, and SMS pumping / toll-fraud rate limiting.
  - **Storage & Quotas:** `20 MB` max per image upload (up to `25` files per batch) and `5 GB` storage quota per user (counting originals, edited outputs, and 30-day Trash items; excluding system-generated thumbnails).
  - **Performance Targets:** `< 1s` thumbnail load via progressive/lazy loading + CDN, `60 fps` canvas editor interactions, `1–3s` KB compression for standard photos (`≤ 15 MB`).
  - **Core Data Entities:** `User`, `OtpChallenge`, `Album`, `Photo`, `AlbumPhoto`, `EditProject` (non-destructive `adjustments_json` + `layers_json`), `ShareLink` (password/PIN, `allow_download`, `strip_exif`, `expires_at`, `revoked_at`).
- **Compliance / Privacy:** Stripping sensitive EXIF location/GPS metadata on export/public share links; non-destructive editing preserving originals; 30-day soft-delete Trash recovery.
</context>

<instructions>
### Research Objectives:
1. Validate and select the optimal client-side Canvas/WebGL/WASM libraries for `60 fps` multi-layer editing, live camera Photo Booth filters, and deterministic target-KB (`≤ Target KB`) JPEG/WebP compression in React + Vite (TypeScript).
2. Design a cost-efficient, low-latency media pipeline (object storage, thumbnailing, signed URLs, HEIC decoding, EXIF GPS stripping, and streaming `.zip` downloads) sized for `5 GB`/user and `20 MB`/image limits on a PERN stack (Render + Cloudflare R2).
3. Evaluate Semaphore (`+63`) and Twilio (global E.164) SMS OTP integration patterns, pricing, delivery reliability, and anti-SMS-pumping/toll-fraud controls behind a unified `SmsService` adapter.
4. Assess cross-browser constraints (iOS Safari, Android Chrome, desktop) for `getUserMedia` camera switching/mirroring, HEIC uploads, and Web Share API file sharing.
5. Identify UI component/design-system patterns and lightweight competitor gaps without expanding MVP scope into AI generation.

### Specific Questions:
1. **Canvas, Live Booth & Target-KB Compression Stack:** Comparing Fabric.js, Konva (`react-konva`), PixiJS, and custom Canvas/WebGL shaders in a React + Vite PWA, which best supports `60 fps` interactive layers (PiP image overlays, shapes, text, emojis, undo/redo, JSON serialization for `EditProject`) alongside live `getUserMedia` filter previews? For exact `≤ Target KB` compression (`50 KB`, `100 KB`, `200 KB`, `500 KB`, or custom KB) in `1–3s`, what WASM codecs (e.g., `@jsquash/*` / libwebp / mozjpeg) and binary-search quality/dimension-scaling algorithms work best client-side vs. server-side (`sharp`)?
2. **Media Storage, Signed URLs, HEIC & Streaming ZIP:** Comparing Cloudflare R2, AWS S3 + CloudFront, Backblaze B2, and Supabase Storage for `5 GB`/user quotas with `20 MB` uploads and `25`-file batches, what are current storage/egress/operation costs and recommended architecture for direct presigned uploads, `< 1s` thumbnails, server-side HEIC decoding (`heic-convert` + `sharp`), verified EXIF GPS stripping, and memory-safe streaming `.zip` generation (`archiver` on an Express.js/Node.js Render Web Service)?
3. **SMS 2FA (`Semaphore` + `Twilio`) & Security:** What are the current pricing, sender-ID/registration rules, latency, and API failure modes for Semaphore (`+63`) and Twilio Verify/Programmable Messaging? How should the `SmsService` adapter, `OtpChallenge` hashing (`HMAC-SHA256`), trusted-device tokens, and anti-SMS-pumping protections (IP/phone velocity limits, Turnstile/CAPTCHA triggers, geo-permissions) be implemented?
4. **Cross-Browser PWA Capabilities (`getUserMedia`, Web Share API, Touch):** What known limitations exist on iOS Safari PWA vs. Android Chrome vs. desktop for front/rear camera switching (`facingMode`), mirrored previews, multi-shot canvas capture, `navigator.share({ files })`, and clipboard image copy (`ClipboardItem`)? What graceful fallbacks are required?
5. **UI Architecture & Competitor Baseline:** Which React + Vite UI libraries and touch-friendly canvas/inspector layouts work best for mobile + desktop photo editing? Briefly, what existing tools overlap (photo vault + photo booth + sticker/overlay editor + KB compressor) and where do they fall short?

### Scope Definition:
- **Include:**
  - Responsive Web App / PWA on PERN stack (React + Vite + TypeScript frontend, Express.js + Node.js backend, PostgreSQL with `pg` Pool)
  - Hybrid client Canvas/WebGL/WASM + server `sharp`/streaming ZIP workers
  - SMS 2FA (Semaphore `+63` + Twilio E.164), trusted devices, backup codes
  - `20 MB`/image (`25` batch max), `5 GB`/user quota, `EditProject` non-destructive JSON schema, 30-day Trash, expiring/PIN `ShareLink`
  - Deterministic (no-AI) photo editing, filters, overlays, resizing, and KB compression
- **Exclude:**
  - Native iOS/Android app store builds (React Native / Flutter / Swift / Kotlin)
  - AI image generation, AI background removal, or AI photo manipulation in MVP
  - Video capture/editing
  - Enterprise SSO/SAML
- **Depth Requirements:**
  - Market Analysis: **Surface**
  - Technical Architecture: **Comprehensive**
  - Competitor Analysis: **Surface**
  - Implementation Options: **Comprehensive**
  - Cost Analysis: **Deep** (SMS OTP per-verification costs + storage/bandwidth/worker costs at 100 / 1,000 / 10,000 users)

### Sources Priority (1 = highest, 7 = lowest):
1. Technical documentation
2. GitHub repositories
3. Case studies
4. User forums/Reddit
5. Competitor analysis
6. Industry reports
7. Academic papers/Research

### Required Analysis:
- Technical architecture patterns (React + Vite PWA + Express.js/Node.js modular monolith on Render, presigned upload/download flow, hybrid client/server media pipeline)
- Performance benchmarks / empirical limits for Canvas/WebGL libraries, WASM image encoders, and `sharp` HEIC/ZIP workers
- Security considerations: SMS pumping / toll fraud, OTP brute-force protection, signed media URL authorization, EXIF GPS stripping verification, ZIP-bomb / polyglot image upload validation, and password-protected `ShareLink` enforcement
- Scalability & cost optimization with current cloud storage, egress, worker compute, and SMS pricing
- Development velocity estimates with AI-assisted coding (note: product itself is no-AI; only briefly note optional post-MVP AI enhancements if relevant, clearly separated from MVP scope)
- UI/Design system recommendations for responsive desktop/mobile studio editor + gallery layouts (touch-friendly sliders, layer panels, lightbox, and booth controls)
</instructions>

<output_format>
- Provide detailed technical findings with concrete TypeScript/architecture examples where helpful
- Include architecture diagrams (in Mermaid.js) for the hybrid media pipeline, 2FA `SmsService` flow, and streaming ZIP/share-link flow
- **Cite sources with URLs and access dates** for each major finding, benchmark, browser-support claim, and pricing figure
- Use tables for comparisons (Canvas libraries, WASM codecs, object storage + egress pricing, Semaphore vs. Twilio, browser API support matrix)
- **Explicitly note where sources disagree** or data is uncertain (e.g., iOS Safari PWA quirks, HEIC licensing/support in prebuilt `sharp` binaries, serverless timeout/memory limits for streaming ZIP)
- Include pros/cons for each major recommendation
- Keep AI out of the MVP architecture (no-AI deterministic solution); only add a brief, clearly labeled "Optional Post-MVP AI Note" if warranted
- Produce findings as `research-PhotoStudio.md` (final project path: `docs/research-PhotoStudio.md`), separate from this research request.
- Begin the findings with **Research status: Researched with sources / Partial research / Not researched — unverified hypotheses**, choosing the status that reflects work actually performed.
- If browsing is unavailable, say so. Offer clearly labeled hypotheses and unanswered questions; do not invent citations, access dates, current prices, or research results. Record any decisions still requiring sourced research.
- End the findings with this filled Handoff Context so Part 2 works in a fresh chat. Preserve user-provided constraints and distinguish agreed decisions from research recommendations.
- After the saved findings, outside the document, tell the user: "Save research-PhotoStudio.md. Next, paste the complete part2-prd-mvp.md prompt into a chat and attach these findings. You may use a new chat; no earlier conversation is required."

Use this Handoff Context at the end of the findings:

```
## Handoff Context
<!-- Machine-readable summary for the next workflow step. Do not delete; the next prompt in the workflow reads this block. -->
- Stage: research
- App name: PhotoStudio
- User level: B  (A = vibe coder, B = developer, C = in-between)
- Target platform: Responsive Web App / PWA (React + Vite + TypeScript + Express.js/Node.js + PostgreSQL)
- Budget: Free tier + pay-as-you-go SMS and object storage (suggested default; verify exact target)
- Timeline: 4-8 weeks MVP (suggested default; verify exact target)
- AI in product scope: no (AI-assisted development only)
- Research status: [actual research status and limitations]
- Constraints: Hybrid client Canvas/WebGL/WASM + server sharp/streaming ZIP; Semaphore (+63) and Twilio (E.164) behind SmsService adapter; 20 MB/image (25 batch max); 5 GB/user quota; <1s thumbnails; 60 fps canvas; 1-3s KB compression; bcrypt/Argon2 + SHA-256/HMAC OTP + signed URLs + EXIF GPS stripping
- Decisions: [agreed decisions from PRD.md; label research recommendations separately]
- Open questions: [unresolved questions or none]
- Source files: research-request-PhotoStudio.md → docs/research-PhotoStudio.md
```
</output_format>
