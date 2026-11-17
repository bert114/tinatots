# Product Requirements Document (PRD): Photo Management, Photo Booth & Studio Editor App

**Version:** 1.0  
**Date:** November 16, 2026  
**Status:** Draft  

---

## 1. Executive Summary

### 1.1 Product Vision
A secure, all-in-one photo management, photo booth, and creative image-editing application. Users can capture photos with live filters, organize memories into customizable albums, locate images by date and metadata, perform rich edits (adjustments, resizing, KB-targeted compression, layered photo/design overlays, and emojis), and securely download or share their creations—all protected by phone-number-based Two-Factor Authentication (2FA).

### 1.2 Target Audience
- **Everyday Users:** Capturing, filtering, organizing, and sharing personal or event photos.
- **Content Creators & Social Media Users:** Designing quick graphics, adding emojis/overlays, resizing aspect ratios, and sharing directly to platforms.
- **Students & Professionals:** Needing quick photo resizing and exact KB-level image compression for portals, forms, and document submissions.

---

## 2. Requirement Traceability Matrix

| # | Original Request Item | PRD Section | Requirement ID(s) |
|---|---|---|---|
| 1 | Authentication 2 factor using number | Section 3.1 | `AUTH-01` – `AUTH-04` |
| 2 | CRUD image | Section 3.2 | `IMG-01` – `IMG-05` |
| 3 | Added an extra editing picture | Section 3.5.1 | `EDIT-01` – `EDIT-03` |
| 4 | Photo booth / filter | Section 3.4 | `BOOTH-01` – `BOOTH-03` |
| 5 | Can create album / customize like date and rename | Section 3.3 | `ALB-01` – `ALB-04` |
| 6 | Filter date and info | Section 3.2.2, 3.3.2 | `SRCH-01` – `SRCH-03` |
| 7 | Ma download (Download) | Section 3.6.1 | `EXP-01` – `EXP-02` |
| 8 | Compress the image into KB | Section 3.5.4 | `COMP-01` – `COMP-03` |
| 9 | Photo image (Core viewer & capture) | Section 3.2, 3.4 | `IMG-02`, `BOOTH-01` |
| 10 | Share image into | Section 3.6.2 | `SHR-01` – `SHR-03` |
| 11 | Can edit sa picture like adding a photo and design | Section 3.5.2 | `DES-01` – `DES-03` |
| 12 | Edit size of the photo | Section 3.5.3 | `SIZE-01` – `SIZE-02` |
| 13 | User can edit photo like adding emoji | Section 3.5.2 | `EMOJI-01` – `EMOJI-02` |

---

## 3. Functional Requirements

### 3.1 Authentication & Phone Number 2FA (`AUTH`)

#### `AUTH-01`: Account Registration & Login
- Users can sign up and log in using email/username + password alongside a verified mobile phone number (with country code selector, E.164 format).
- Phone number uniqueness and format validation are enforced before OTP dispatch.

#### `AUTH-02`: Phone Number Two-Factor Authentication (SMS OTP)
- **Enrollment:** Users verify their mobile number during registration or in security settings by entering a 6-digit One-Time Password (OTP) sent via SMS.
- **Login Challenge:** After primary credential verification, the user must enter a 6-digit SMS OTP sent to their registered phone number to complete login.
- **OTP Rules:**
  - Expiration window: 5 minutes.
  - Resend cooldown: 60 seconds (max 5 resends per hour).
  - Brute-force protection: Lock OTP attempts after 5 consecutive failures for 15 minutes.

#### `AUTH-03`: Trusted Devices & Recovery
- Optional "Trust this device for 30 days" toggle on 2FA verification.
- Single-use backup recovery codes generated upon 2FA activation in case the user loses access to their phone number.

#### `AUTH-04`: Phone Number Update
- Changing the registered 2FA phone number requires re-authenticating and verifying both the existing session and an OTP sent to the new number.

---

### 3.2 Photo Image Management & CRUD (`IMG` & `SRCH`)

#### `IMG-01`: Create / Upload Image
- Support single and batch uploads via drag-and-drop, file picker, or direct camera capture.
- Supported input formats: `JPEG`, `PNG`, `WebP`, `HEIC/HEIF` (auto-converted if needed for browser compatibility).
- Display upload progress bars, file validation (max upload size, valid MIME type), and error retry options.

#### `IMG-02`: Read / View Photo Image
- Responsive gallery grid view (thumbnail view with lazy loading) and full-screen Lightbox / Photo Viewer.
- Viewer supports pinch/scroll zoom, pan, next/previous navigation, slideshow mode, and toggleable Info Sidebar.

#### `IMG-03`: Update Image Details & Versions
- Users can rename an image, edit its caption/description, add/remove tags, and assign or move it between albums.
- When saving edits from the photo editor, users can choose:
  - **Save as Copy** (creates a new photo entry while keeping the original untouched).
  - **Overwrite / Update** (saves a new version while optionally preserving "Revert to Original" history).

#### `IMG-04`: Delete & Trash Recovery
- **Soft Delete:** Deleting an image moves it to a "Trash / Recently Deleted" folder for 30 days.
- **Restore / Permanent Delete:** Users can restore items from Trash or permanently delete them immediately (freeing storage quota).

#### `SRCH-01`: Date Filtering
- Filter gallery images and albums by:
  - Preset ranges (Today, Last 7 Days, Last 30 Days, This Month, This Year).
  - Custom Date Picker (Single Date or Start Date – End Date range).
  - Option to filter by **Capture/Custom Date** vs. **Upload Date**.

#### `SRCH-02`: Image Info & Metadata Filtering
- Filter and sort images by image properties/info:
  - File name / keyword search (title, caption, tags).
  - File format (`JPG`, `PNG`, `WebP`).
  - File size range (e.g., `< 100 KB`, `100 KB – 1 MB`, `> 1 MB`).
  - Dimensions / orientation (Portrait, Landscape, Square).
  - Album membership or "Unassigned".

#### `SRCH-03`: Image Info Inspector Panel
- Displays detailed metadata for any selected image:
  - File name, file size (formatted in KB/MB), pixel dimensions (`W × H`), aspect ratio, MIME format.
  - Created/taken date, last modified date, assigned album(s).
  - Camera/EXIF metadata (device model, ISO, aperture, focal length, if present).

---

### 3.3 Album Management & Customization (`ALB`)

#### `ALB-01`: Create Album
- Users can create a new album from the main Albums view or directly while selecting photos.
- Required field: Album Name. Optional fields: Description, Event/Custom Date, Cover Photo.

#### `ALB-02`: Customize Album (Rename, Date, Cover, Order)
- **Rename:** Edit album title and description at any time.
- **Custom Date:** Set or modify an album's display/event date (e.g., for past trips or events, independent of upload date).
- **Cover Photo:** Select any image inside the album (or upload one) as the album cover thumbnail.
- **Sorting:** Sort photos inside an album by Date Taken, Date Added, Name, File Size, or Manual Drag-and-Drop order.

#### `ALB-03`: Manage Album Contents
- Add existing photos to one or more albums, or remove photos from an album without deleting the photo from the user's library.

#### `ALB-04`: Delete Album
- Deleting an album prompts the user with two clear choices:
  1. Delete album only (keep photos in the main library).
  2. Delete album and move contained photos to Trash.

---

### 3.4 Photo Booth & Live Filters (`BOOTH`)

#### `BOOTH-01`: Live Camera Photo Booth
- Access device camera (front/rear camera switcher on mobile/tablets, webcam on desktop) with graceful permission handling.
- **Photo Booth Controls:**
  - Countdown timer (`Off`, `3s`, `5s`, `10s`).
  - Mirror / flip preview toggle.
  - Single-shot mode and **Multi-Shot Strip / Grid Mode** (e.g., 3-photo vertical strip or 4-photo 2×2 collage with configurable intervals between shots).
  - Customizable Photo Booth frame templates (classic strip, Polaroid frame, themed borders).

#### `BOOTH-02`: Live & Post-Capture Filters
- Real-time filter preview in Photo Booth and applicable in the Image Editor.
- Built-in filter presets: *Original, Vivid, Warm, Cool, Vintage, Retro Film, B&W, Sepia, High Contrast, Soft Glow*.
- Filter intensity slider (`0%` to `100%`).

#### `BOOTH-03`: Instant Save or Edit
- After capturing in Photo Booth, users can immediately retake, download, share, save to an album, or open directly in the Photo Editor.

---

### 3.5 Photo Editor Suite (`EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`)

#### 3.5.1 Extra Picture Editing (`EDIT`)
- **`EDIT-01` Adjustments:** Sliders for Brightness, Contrast, Saturation, Exposure, Highlights, Shadows, Warmth/Temperature, Sharpness, and Vignette.
- **`EDIT-02` Transform:** Freeform and aspect-locked Crop, Rotate (90° steps + fine angle slider `-45°` to `+45°`), Flip Horizontal/Vertical.
- **`EDIT-03` Canvas History:** Multi-step Undo / Redo stack, "Before / After" press-and-hold comparison button, and "Reset All Edits".

#### 3.5.2 Design, Photo Overlays & Emojis (`DES` & `EMOJI`)
- **`DES-01` Add Photo Overlay (Picture-in-Picture / Layering):**
  - Insert another image from the user's library or local device onto the current canvas as a movable layer.
  - Supports resizing, rotating, opacity adjustment, corner rounding, and drop shadow/border options.
- **`DES-02` Graphic Design Elements & Frames:**
  - Add decorative frames/borders, background templates, geometric shapes (rectangles, circles, arrows, badges), and customizable text boxes (font family, color, alignment, stroke/background highlight).
  - Collage / multi-photo layout templates.
- **`DES-03` Layer Management:**
  - Layer stack controls to reorder elements (Bring Forward, Send Backward, Bring to Front, Send to Back), duplicate, lock, or delete individual layers.
- **`EMOJI-01` Emoji Picker:**
  - Built-in categorized & searchable emoji picker (Smileys, Hearts, Objects, Symbols, Celebration, etc.).
- **`EMOJI-02` Emoji Manipulation on Canvas:**
  - Users can insert one or multiple emojis onto any photo, drag to position, pinch/handle-drag to resize, rotate freely, adjust opacity, and delete.

#### 3.5.3 Edit Photo Size (`SIZE`)
- **`SIZE-01` Dimension Resizing:**
  - Resize image by exact **Pixels (`Width × Height`)** or **Percentage (`10% – 200%`)**.
  - Aspect Ratio Lock toggle (enabled by default to prevent distortion; unlockable for custom stretching/fitting).
- **`SIZE-02` Size Presets:**
  - Quick presets for common targets: *Original, Square (1:1 - 1080×1080), Story/Reel (9:16 - 1080×1920), Widescreen (16:9 - 1920×1080), Print/4:3, Standard ID / Passport aspect ratios*.
  - Live display of new output dimensions before applying.

#### 3.5.4 Compress Image into KB (`COMP`)
- **`COMP-01` Target KB Compression:**
  - Users can specify a target file size in **Kilobytes (KB)** via quick presets (`50 KB`, `100 KB`, `200 KB`, `500 KB`) or a custom numeric KB input field.
- **`COMP-02` Automatic Optimization Engine:**
  - System iteratively adjusts output compression quality (and optionally scales down dimensions if quality floor is reached and user opts in) to produce a file strictly `≤ Target KB`.
  - Supported output formats for KB compression: `JPEG` and `WebP` (with warning if source is `PNG` with transparency, offering white/custom background fill or WebP lossy).
- **`COMP-03` Real-Time Size & Quality Preview:**
  - Side-by-side preview showing **Original Size (KB/MB)** vs. **Compressed Size (KB)**, percentage saved, and visual quality check before downloading or saving.

---

### 3.6 Download & Sharing (`EXP` & `SHR`)

#### `EXP-01`: Single Image Download
- Download any photo directly to the user's device.
- Options at download time: Download Original, Download Current Edited Version, or Quick-Export (choose format `JPG`/`PNG`/`WebP` or compressed KB target).

#### `EXP-02`: Batch & Album Download
- Select multiple photos in the gallery or select an entire album and click **Download All**.
- Packages multiple files into a single `.zip` archive named after the album (or timestamp) with progress indicator.

#### `SHR-01`: Share via Link
- Generate a unique, secure shareable URL for a single photo or an entire album.
- Link permissions:
  - Access control: Public link vs. Password/PIN protected.
  - Expiration date (e.g., 24 hours, 7 days, Never).
  - Toggle "Allow viewers to download".
- Ability to revoke any active share link at any time.

#### `SHR-02`: Share Directly Into Apps / Platforms
- Native OS Share Sheet integration (Web Share API on mobile/supported browsers, native share sheet on mobile apps) to share directly into installed apps (Messenger, WhatsApp, Viber, Instagram, Email, etc.).
- Quick-share action buttons for major platforms & "Copy Image to Clipboard" / "Copy Share Link".

#### `SHR-03`: Privacy & Clean Export
- Option to strip sensitive EXIF location/GPS metadata before generating a public share link or exporting.

---

## 4. Key User Flows

### 4.1 2FA Phone Number Login Flow
```mermaid
flowchart LR
    A["Enter Username/Email & Password"] --> B{"Credentials Valid?"}
    B -- No --> A
    B -- Yes --> C{"Trusted Device?"}
    C -- Yes --> G["Access Dashboard / Gallery"]
    C -- No --> D["Send 6-Digit SMS OTP to Phone"]
    D --> E["User Enters OTP"]
    E --> F{"OTP Valid & Not Expired?"}
    F -- "No (< 5 attempts)" --> E
    F -- "No (5 failures)" --> H["Lock Account 15 mins"]
    F -- Yes --> G
```

### 4.2 Photo Booth, Creative Edit & Export/Share Flow
```mermaid
flowchart TD
    A["Open Photo Booth or Upload Photo"] --> B["Apply Live Filter / Multi-Shot Strip"]
    B --> C["Open in Photo Studio Editor"]
    C --> D["Adjustments, Filters, Crop/Rotate"]
    C --> E["Add Photo Overlay, Designs, Text & Emojis"]
    C --> F["Resize Dimensions (W x H)"]
    D & E & F --> G{"Export / Save Choice"}
    G --> H["Compress to Target KB"]
    G --> I["Save to Custom Album (Date & Name)"]
    G --> J["Download (Image / ZIP)"]
    G --> K["Share (Link / Social / Messaging Apps)"]
```

---

## 5. High-Level Data Model

| Entity | Key Fields |
|---|---|
| **User** | `id`, `email`, `password_hash`, `phone_number` (E.164), `is_phone_verified`, `two_factor_enabled`, `backup_codes_hash`, `created_at` |
| **OtpChallenge** | `id`, `user_id`, `phone_number`, `code_hash`, `expires_at`, `attempt_count`, `verified_at` |
| **Album** | `id`, `user_id`, `title`, `description`, `custom_date`, `cover_photo_id`, `sort_preference`, `created_at`, `updated_at` |
| **Photo** | `id`, `user_id`, `original_url`, `edited_url`, `thumbnail_url`, `filename`, `mime_type`, `size_bytes`, `width`, `height`, `captured_at`, `exif_json`, `tags`, `is_trashed`, `trashed_at`, `created_at` |
| **AlbumPhoto** | `album_id`, `photo_id`, `position`, `added_at` |
| **EditProject** | `id`, `photo_id`, `adjustments_json`, `layers_json` (overlay photos, shapes, text, emojis), `updated_at` |
| **ShareLink** | `id`, `user_id`, `target_type` (`photo`/`album`), `target_id`, `token`, `password_hash`, `allow_download`, `strip_exif`, `expires_at`, `revoked_at` |

---

## 6. Non-Functional Requirements

1. **Security & Privacy:**
   - Encrypt OTPs and passwords at rest (bcrypt/Argon2 for passwords, SHA-256/HMAC for short-lived OTPs).
   - Enforce HTTPS/TLS for all API and media traffic; use signed, short-lived URLs for private media access.
   - Rate-limit SMS OTP endpoints to prevent SMS pumping / toll fraud.
2. **Performance:**
   - Gallery thumbnails load in `< 1s` via progressive/lazy loading and CDN-cached thumbnails.
   - Canvas editor interactions (dragging emojis, overlays, sliders) run at `60 fps` client-side (HTML5 Canvas / WebGL / native canvas).
   - KB compression completes within `1–3 seconds` for standard photos (`≤ 15 MB`).
3. **Compatibility & Responsiveness:**
   - Responsive UI across desktop, tablet, and mobile viewports; touch gestures supported for pinch-zoom and sticker/emoji placement.
4. **Reliability:**
   - Non-destructive editing project state prevents accidental permanent loss of original uploaded images.

---

## 7. Confirmed Architectural & Technical Decisions

1. **Target Platform:** **Responsive Web App / PWA** (PERN stack: React + Vite + TypeScript frontend, Express.js + Node.js backend, PostgreSQL + HTML5 Canvas/WebGL), supporting desktop, tablet, and mobile browsers with touch gestures, camera access, and Web Share API.
2. **SMS Provider for 2FA:** **Semaphore** (for Philippines `+63` traffic) / **Twilio** (for global E.164 coverage and toll-fraud protection), abstracted behind a unified `SmsService` adapter.
3. **Processing Architecture:** **Hybrid** — client-side HTML5 Canvas/WebGL/WASM for `60 fps` live Photo Booth filters, Studio Editor layers, and instant KB-compression previews; server-side workers (`sharp`/streaming ZIP) for CDN thumbnails, HEIC decoding fallback, verified EXIF GPS stripping, and batch `.zip` downloads.
4. **Storage Limits:** **20 MB max per image upload** (up to 25 files per batch) and **5 GB storage quota per user** (counting originals, edited outputs, and trashed items; excluding system-generated thumbnails).
