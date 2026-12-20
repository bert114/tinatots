# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary — Everyday Organizers & Event Sharers ("Maya"):** Age 18–45, smartphone- and laptop-first users (Philippines `+63` and global markets) with moderate technical comfort. They capture event photos, organize personal memories into custom-dated albums, and want privacy protection before sharing photos online.
- **Secondary — Content Creators & Social Media Users:** Creators needing quick aspect-ratio presets (`1:1`, `9:16`, `16:9`), picture-in-picture photo overlays, shapes/frames, text boxes, and searchable emojis.
- **Secondary — Students & Professionals:** Users preparing uploads for forms and strict portals who need exact pixel resizing (`Width × Height`), ID/Passport aspect presets, and strict `≤ Target KB` compression (`50 KB`, `100 KB`, `200 KB`, `500 KB`, or custom).

## Product Purpose

PhotoStudio is a responsive, installable web app for capturing, organizing, editing, and sharing photos. A user can take a picture in Photo Booth or upload one, find it later by date or metadata, collect it in an event album, and export an edited version while keeping the original available.

The approved MVP plan targets a beta of 50–100 users within a 4–8-week launch window. Its success targets are at least 70% SMS two-factor authentication and first-photo activation, at least three edits, compressions, or exports per active user per week, and at least 30% retention at 30 days.

## Positioning

- **Capture through export.** Photo Booth, event albums, and layered editing share one workspace. The editor offers pixel and file-size targets for JPEG and WebP files destined for upload portals.
- **Control over originals and exports.** Save as Copy, Overwrite, and Revert are explicit choices. Account access uses Clerk with SMS two-factor authentication. Single and batch downloads strip EXIF GPS metadata by default.

## Operating Context

- **Environments & Devices:** Targets modern desktop, tablet, and mobile browsers, including the latest two major versions of Chrome, Safari, Firefox, and Edge. The app can also be installed as a PWA.
- **Core Workflows:**
  - **Authentication & Recovery:** Clerk registration, sign-in, SMS OTP MFA, backup recovery codes (`/sign-in`, `/sign-up`), `<UserButton />` profile/phone management, and Just-In-Time (JIT) local PostgreSQL `users` quota sync.
  - **Photo Vault & Search:** Drag-and-drop/picker/camera upload (`JPEG`, `PNG`, `WebP`, `HEIC/HEIF`), thumbnail gallery, Lightbox with EXIF Inspector, filters by capture or upload date, metadata and keyword search, and 30-day Trash (Restore / Permanent Delete). The Library lightbox can play loaded photos in their current order, pause during interaction or when the tab is hidden, and replay from the start.
  - **Albums:** Custom event dates independent of upload date, descriptions, cover selection with non-trashed fallback, sorting (`Date Taken`, `Date Added`, `Name`, `File Size`), and safe deletion (keep photos or move to Trash).
  - **Photo Booth Workflow.** The camera stays off when the user enters Booth. The user chooses when to start capture and can review the result before saving or sharing.
  - **Classic Booth:** Front, rear, or webcam capture with a countdown (Off, 3, 5, or 10 seconds), mirror toggle, and 10 live filter presets. Users can choose Sunglasses, Cowboy Hat, or Off. Optional on-device tracking places one accessory on the most prominent face. Face landmarks stay in memory, and comparison shows the clean original.
  - **Meme Challenge:** Solo or Duo reference poses and 1-, 3-, or 4-shot strips with three frame themes. Reference decks can use built-in images, uploads, Library photos, Albums, or My Mix. Booth captures can be retaken, downloaded, shared, saved to an album, or opened in Studio Editor.
  - **Together Booth (PhotoStudio 2.0):** A host and one guest use an invite link to join a private, temporary room from separate devices. The live stage combines on-device background cutouts in a shared scene, with coordinated capture, retakes, and mutual approval before either person keeps the result. Voice chat needs separate permission. Each person can download an approved image; signed-in participants can save their own Library copy. Physical-device and separate-network peer checks remain open.
  - **Studio Editor:** Color and tone adjustments, crop/rotate/flip, Undo/Redo, Before/After comparison, photo overlays, shapes, frames, text, searchable emoji, pixel/percentage/aspect resizing, and a target file-size preview.
  - **Export & Sharing:** Single and streaming ZIP downloads, native file sharing with clipboard or download fallback, and EXIF GPS removal on downloads by default. Owners can create and revoke expiring public photo or album links, optionally require a PIN, and control downloading and metadata stripping. Recipients open `/s/:token` and can unlock a PIN-protected link.

## Capabilities and Constraints

- **Quotas & File Limits:** `20 MB` max per image upload, `25` files max per batch, and `5 GB` (`5,368,709,120` bytes) storage quota per user (covering originals, edited outputs, active 15-minute pending uploads, and 30-day Trash; system thumbnails excluded).
- **Public Sharing:** Phase 7D's share API, owner controls, and public `/s/:token` viewer are implemented. Links can expire or be revoked; PIN unlock is rate limited. The owner can choose whether recipients may download and whether shared media has EXIF removed.
- **Performance & Media Constraints:**
  - The browser renders the editing preview and estimates compressed size. Saving a version encodes the JPEG or WebP on the server. To approach the size target, encoding may reduce pixel dimensions and can return a larger file if no attempt fits. The approved performance target is 1–3 seconds for images up to 15 MB. JPEG fills transparent areas with white, and WebP can preserve transparency.
  - Server-side `heic-convert` + `sharp` fallback for `HEIC/HEIF` decoding, `400px` WebP thumbnails, and EXIF GPS metadata stripping; sequential streaming `archiver` `.zip` exports to stay within Render starter RAM limits.
- **Processing Scope:** Optional local tracking for Classic Booth accessories is the approved machine-learning use in v1. Editing, sizing, compression, and export use deterministic image processing.
- **Out of Scope (v1 MVP):** Native iOS/Android App Store builds, AI image generation/auto-tagging/background removal, video capture/storage/editing, enterprise SSO/SAML, and integrated paid billing. Together Booth is a separate PhotoStudio 2.0 extension with on-device background removal; its cross-device behavior still needs physical-device verification.
- **Explicitly Undecided Open Decisions:**
  - Exact monthly dollar ceiling for Render, Clerk SMS MFA, and Cloudinary during beta (`TBD`).
  - Exact target beta launch date within the 4–8 week MVP window (`TBD`).
  - Formal Philippine Data Privacy Act (RA 10173) / GDPR privacy policy text and automated account-deletion scope before public beta (`TBD`).

## Brand Commitments

- **Product Name:** PhotoStudio (`PhotoStudio — Photo Vault, Booth & Studio Editor`).
- **Existing Assets:** [public/favicon.svg](public/favicon.svg) and [public/pwa-icon.svg](public/pwa-icon.svg).
- **Visual Identity:** Keep PhotoStudio’s established Blossom identity as documented in [DESIGN.md](../../DESIGN.md) and the [UI contracts](../../knowledge-base/06-design-system-and-ui.md).

## Evidence on Hand

- Mechanically verified Knowledge Base in [knowledge-base/INDEX.md](../../knowledge-base/INDEX.md), plus approved baseline [docs/PRD-PhotoStudio-MVP.md](../../docs/PRD-PhotoStudio-MVP.md), [DESIGN.md](../../DESIGN.md), and [MEMORY.md](../../MEMORY.md).
- The [verified feature matrix](../../knowledge-base/01-project-overview.md) lists implemented capabilities and points to their source. The [Classic Booth accessory test record](../../context/classic-booth-accessories/CRITIQUE.md) distinguishes simulated camera coverage from pending physical camera and Safari checks.
- The [Together Booth local verification report](../../TOGETHER-BOOTH-REPORT.md) covers a simulated two-browser invite flow; it does not establish production or physical-device performance.
- **Evidence gaps:** The project has no approved customer testimonials, user quotes, case studies, press coverage, pricing plans, or measured beta results to cite.

## Product Principles

1. **Non-Destructive Confidence:** Never risk a user's original memory—keep `edit_projects` reversible, distinguish Save as Copy from Overwrite/Revert clearly, and back deletes with a 30-day Trash.
2. **Privacy Visible by Default:** Show account protection and whether downloads remove location metadata. Keep accessory tracking on-device.
3. **Canvas-First Utility:** Keep tools collapsible and responsive so the photo remains primary across mobile touchscreens and desktop viewports.
4. **Deterministic Precision:** Show the actual dimensions and file size so users can verify that an export meets their portal requirements.
5. **Server-Enforced Trust:** Check identity, ownership, file type, and quotas on the server. Apply the requested EXIF removal to single and batch downloads.

## Accessibility & Inclusion

- **Standard:** `WCAG 2.1 AA` baseline (keyboard navigation, ARIA labels on editor and booth controls, and accessible color contrast).
- **Device & Capability Inclusion:** Target touch gestures (pinch-zoom, drag, rotate) on iOS 14+ and Android 10+. Handle missing cameras and denied permissions, convert HEIC on the server where needed, and offer clipboard or download when native file sharing is unavailable.
