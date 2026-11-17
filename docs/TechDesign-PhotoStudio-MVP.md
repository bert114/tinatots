# Technical Design Document: PhotoStudio MVP

## Executive Summary

**System:** PhotoStudio  
**Version:** MVP 1.0  
**Architecture Pattern:** PERN Modular Monolith (React Vite PWA + Express.js/Node.js API & Media Worker + PostgreSQL with `pg` Pool)  
**Hosting Target:** Render (Singapore region) + Cloudflare R2 Object Storage  
**Estimated Effort:** 4–8 weeks (solo developer / small team with AI coding assistance)  

---

## Architecture Overview

### High-Level Architecture

```mermaid
graph TB
    subgraph "Client Layer (React + Vite PWA on Render Static Site)"
        A1[Gallery, Albums & Share UI]
        A2[Live Camera Photo Booth - getUserMedia + WebGL Filters]
        A3[Studio Editor - Konva 60fps Canvas + WASM Target-KB]
    end

    subgraph "Application Layer (Express.js + Node.js on Render Web Service)"
        B1[Auth & 2FA Controller - Argon2id, Sessions, Rate Limit]
        B2[Photo/Album/Share API - Joi + pg Pool SQL]
        B3[Media & Export Worker - heic-convert + sharp + archiver ZIP]
        B4[SmsService Adapter]
    end

    subgraph "Data & Storage Layer"
        C1[(Render Managed PostgreSQL)]
        C2[(Cloudflare R2 - S3 Presigned Media + CORS)]
    end

    subgraph "External Services"
        D1[Semaphore SMS API - +63]
        D2[Twilio SMS API - Global E.164]
    end

    A1 & A2 & A3 -->|Same-Origin Proxy /api/* + Cookies| B1 & B2 & B3
    A1 & A3 -->|Direct Presigned PUT/GET with CORS| C2
    B1 & B2 & B3 -->|pg.Pool Parameterized SQL| C1
    B2 & B3 -->|AWS SDK S3 Presign & Streams| C2
    B4 --> D1 & D2
```

### Major Architectural Decisions (With Alternatives & Trade-Offs)

#### 1. Application Architecture & Hosting: PERN on Render vs. Alternatives
| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **PERN on Render** (React Vite Static Site + Express Web Service + Render PostgreSQL) | Persistent Node runtime handles `sharp`/`heic-convert` processing and multi-file streaming `.zip` without serverless timeouts; unified plain JavaScript (ESM) codebase with Joi validation; free static hosting with `/api/*` proxy rewrite | Render Web Service free tier spins down on inactivity (cold-start latency); local disk is ephemeral so external object storage is mandatory; free Postgres expires after trial window | **Recommended** |
| Serverless Frontend/API + Separate Worker Host | Fast edge static delivery | Splits backend logic across two hosts; serverless functions hit payload/timeout limits on `25 × 20 MB` ZIP exports | Rejected (higher operational split) |
| Single VPS (Docker Compose) | Full OS control; predictable monthly flat rate | Manual SSL, OS patching, PostgreSQL backups, and zero-downtime deploy setup slow down MVP launch | Rejected (more DevOps overhead) |

- **Justification:** An Express.js + Node.js server natively streams S3/R2 objects into `archiver` `.zip` responses and runs native `libvips`/`sharp` bindings for thumbnailing and EXIF GPS verification without needing a separate microservice queue for 50–200 concurrent MVP users.
- **Trade-Offs:** On Render's free Web Service plan, idle spin-down can add cold-start latency to the first API request, and entry-tier RAM limits require strict streaming (never buffering whole `20 MB` files or `25`-file ZIPs in RAM). Upgrade the Web Service to a paid always-on instance before beta launch if cold starts hurt UX.

#### 2. Frontend Canvas & Photo Booth Filters: `react-konva` + Canvas/WebGL vs. Alternatives
| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **`react-konva` (Konva.js) + Custom WebGL/Canvas Booth Filters + Zustand** | Declarative React bindings (`Stage`, `Layer`, `Transformer`) for PiP overlays, text, shapes, emojis, and layer z-ordering; clean JSON state mapping to `edit_projects`; solid touch drag/pinch support at `60 fps` | Requires custom WebGL/2D shader pass for real-time 10-filter Photo Booth camera previews | **Recommended** |
| `Fabric.js` | Built-in rich freehand drawing and SVG filters | Imperative object lifecycle fights React state synchronization and undo/redo serialization | Rejected (harder React sync) |
| `PixiJS` | Maximum raw WebGL throughput | Game-engine abstractions; text editing, accessibility, and DOM/transform handles require much more boilerplate | Rejected (overkill for 2D editor) |

- **Justification:** `react-konva` maps cleanly to `edit_projects.layers_json` (photo overlays, geometric shapes, text boxes, emojis, transform coordinates) while keeping React + Zustand undo/redo stacks clean and testable.
- **Trade-Offs:** Large high-MP camera photos (e.g., 12–20 MP) must be downsampled to a working preview resolution in the Konva viewport for `60 fps` editing, then re-rendered at full target output dimensions on export.

#### 3. Target-KB Compression Engine: Client WASM (`@jsquash/*`) + Server `sharp` Fallback
| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Client WASM (`@jsquash/jpeg`, `@jsquash/webp`) + Server `sharp` fallback** | Instant interactive side-by-side preview (`COMP-03`) without uploading every slider/KB guess; offloads CPU from Render Web Service; deterministic binary search hits `≤ Target KB` accurately | Adds a lazy-loaded WASM asset payload; Web Workers required so UI thread never freezes | **Recommended** |
| Browser `HTMLCanvasElement.toBlob` only | Zero extra bundle size | Inconsistent JPEG/WebP encoder efficiency across Safari/Firefox/Chrome; Safari lacks consistent `image/webp` encoding support | Rejected (cross-browser gaps) |
| Server-only `sharp` compression | Fast native C++ `libvips` | Every KB target preview round-trips up to `15–20 MB` over the network, hurting `1–3s` latency and burning bandwidth | Rejected (poor UX & server load) |

- **Justification:** Running `@jsquash/*` inside a dedicated browser **Web Worker** lets PhotoStudio perform binary-search quality + optional dimension downscaling client-side in `1–3 seconds` for photos `≤ 15 MB` while maintaining `60 fps` UI responsiveness.
- **Trade-Offs:** Client WASM binaries must be code-split and loaded lazily only when opening the Studio Editor / Export compressor modal.

#### 4. Object Storage: Cloudflare R2 vs. Alternatives
| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Cloudflare R2** (S3-compatible API) | Zero bandwidth egress fees (critical for image galleries and multi-file `.zip` downloads); generous free tier; works seamlessly with AWS SDK v3 presigned URLs | Requires Cloudflare account setup alongside Render and explicit R2 CORS policy for canvas access | **Recommended** |
| AWS S3 + CloudFront | Industry-standard mature ecosystem | Per-GB egress costs grow quickly on gallery browsing and batch `.zip` downloads | Rejected (egress cost risk) |
| Render Persistent Disk | No external storage vendor needed | Attached only to a single Web Service instance; no native presigned browser uploads; prevents horizontal scaling | Rejected (scaling & upload bottleneck) |

- **Justification:** Because Render web service disks are ephemeral and photo apps are egress-heavy (thumbnails, lightbox loads, batch `.zip` exports), Cloudflare R2 eliminates egress surprises while enabling direct browser-to-R2 presigned `PUT` uploads so `20 MB × 25` batches do not bottleneck the Express server.
- **Trade-Offs:** Direct presigned uploads mean the browser uploads the raw file directly to R2 (`pending` status in PostgreSQL), and Express must verify magic bytes, dimensions, quota, and generate thumbnails/strip EXIF before marking the `photos` record `ready`.

#### 5. Database & Data Access: Render Managed PostgreSQL + `node-postgres` (`pg` Pool) vs. Alternatives
| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Render Managed PostgreSQL + `node-postgres` (`pg` Pool) + Raw SQL Migrations** | Zero ORM binary/engine memory overhead on Render; direct control over composite indexes, `COALESCE` cover-photo subqueries, `FILTER` aggregates, and `BEGIN`/`COMMIT` transactions; pairs cleanly with Joi boundary validation | Requires writing parameterized SQL queries (`$1, $2`) and maintaining `.sql` migration files | **Recommended** |
| Prisma ORM | Auto-generated client types | Heavy Rust query engine footprint on starter RAM; `BigInt` JSON serialization quirks; less direct control over complex SQL expressions | Rejected (unnecessary ORM overhead) |
| Drizzle ORM | Lightweight SQL-like query builder | Extra abstraction layer over straightforward parameterized SQL queries | Rejected (prefer direct `pg` Pool) |

- **Justification:** Co-locating Render Managed PostgreSQL in Singapore with the Express service and querying via a singleton `pg.Pool` keeps memory overhead minimal and gives full control over atomic quota updates (`BEGIN` / `COMMIT`), `JSONB` columns, and filtered aggregations.
- **Trade-Offs:** All SQL queries must strictly use parameterized placeholders (`$1, $2, ...`)—never string interpolation—and `BIGINT` columns (`storage_used_bytes`, `storage_quota_bytes`) returned as strings by `pg` must be mapped to JS `Number` in the repository/DTO layer.

#### 6. Authentication & SMS 2FA: Custom HTTP-Only Session + `SmsService` Adapter
| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Custom Auth (`Argon2id` + HTTP-only Session Cookies + `SmsService` Adapter)** | Full control over **Semaphore (`+63`)** + **Twilio (global E.164)** routing, 5-min OTP TTL, 60s cooldown, 5/hr resend limit, 5-fail 15-min lockout, and 30-day trusted device tokens | Must implement and thoroughly test auth/CSRF/lockout flows ourselves | **Recommended** |
| Clerk / Auth0 / Supabase Auth | Fast standard login UI | Does not natively route Philippines `+63` traffic through Semaphore while keeping unified E.164 fallback on Twilio; per-MAU SMS add-on pricing | Rejected (doesn't match `SmsService` requirement) |

- **Justification:** Directly satisfies `AUTH-01`–`AUTH-04` of `PRD-PhotoStudio-MVP.md` while avoiding vendor lock-in and per-MAU fees.
- **Trade-Offs:** Requires disciplined security testing on login, OTP hashing (`HMAC-SHA256`), cookie flags (`HttpOnly`, `Secure`, `SameSite=Lax` via Render Static Site `/api/*` rewrite), and anti-SMS-pumping guards.

### Tech Stack Summary

#### Frontend (`apps/client`)
- **Framework:** React 19 + Vite + JavaScript (ESM/JSX) + `vite-plugin-pwa`
- **Routing & Data Fetching:** React Router v7 + TanStack Query
- **Styling & UI:** Tailwind CSS + `shadcn/ui` + Lucide icons (`WCAG 2.1 AA` focus/contrast compliance)
- **Canvas, Filters & Compression:** `react-konva` (`konva`) + Canvas/WebGL filter pipeline + `@jsquash/jpeg` & `@jsquash/webp` in a Web Worker + `emoji-mart` (or local categorized Unicode emoji dataset)
- **State Management:** Zustand (editor layers, undo/redo history, upload queue)
- **Testing:** Vitest + React Testing Library + Playwright (E.164/E2E)

#### Backend (`apps/server`)
- **Runtime & Framework:** Node.js (LTS 22+) + Express.js + JavaScript (ESM)
- **Database & Validation:** PostgreSQL + `pg` (`pg.Pool` parameterized SQL + sequential `.sql` migration runner) + Joi (`joi`)
- **Auth & Security:** `argon2` (`Argon2id`), Node `crypto` (`HMAC-SHA256` OTPs/tokens), `helmet`, `cors`, `express-rate-limit`, `cookie-parser`, `libphonenumber-js` (E.164 validation)
- **Media & Export Processing:** `sharp` (thumbnails, EXIF parsing & verified GPS stripping), `heic-convert` (`.heic/.heif` decode fallback before `sharp`, since prebuilt `sharp` binaries exclude `libheif`), `archiver` (streaming `.zip`), `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (Cloudflare R2)
- **SMS Adapter:** Custom `SmsService` (`SemaphoreProvider` + `TwilioProvider` + `MockConsoleProvider` for dev/CI)
- **Testing:** Vitest + Supertest

#### Infrastructure & DevOps
- **Hosting:** Render (Static Site for `apps/client` with `/api/*` proxy rewrite, Web Service for `apps/server`, Managed PostgreSQL in Singapore)
- **Storage:** Cloudflare R2 (private bucket + CORS policy + short-lived presigned URLs)
- **CI/CD & Repo:** GitHub Flow + GitHub Actions (lint, unit/integration tests, Playwright smoke, client Vite build check)
- **Monitoring:** Sentry (frontend + Express error tracking) + structured JSON logs (`pino`)

### AI/LLM Integration
- **Not applicable in product scope.** Per `PRD-PhotoStudio-MVP.md`, PhotoStudio uses deterministic image processing, filters, and search with **zero product AI features** in MVP. AI tools are used strictly for developer coding assistance.

---

## Component Design

### Monorepo Project Structure (PERN with `pg` Pool)

```text
photostudio/
├── package.json                  # npm workspaces root scripts (dev, test, lint, build)
├── render.yaml                   # Render Blueprint (Static Site, Web Service, Managed Postgres)
├── .github/workflows/ci.yml      # GitHub Actions CI pipeline
├── apps/
│   ├── client/                   # React + Vite + JavaScript (ESM/JSX) PWA
│   │   ├── public/
│   │   ├── src/
│   │   │   ├── app/              # Router, AuthProvider, QueryClient, PWA registration
│   │   │   ├── components/
│   │   │   │   ├── ui/           # shadcn/ui primitives
│   │   │   │   ├── layout/       # AppShell, Navbar, Responsive drawers
│   │   │   │   ├── auth/         # Login, Signup, OTP challenge, Backup codes
│   │   │   │   ├── gallery/      # Grid, Lightbox, EXIF Inspector, Date/Meta filters, Trash
│   │   │   │   ├── albums/       # Album grid, Custom date/cover modal, Album detail
│   │   │   │   ├── booth/        # Live camera, countdown, mirror, WebGL filters, post-capture
│   │   │   │   ├── editor/       # Konva Stage, Adjustments, Overlays, Shapes/Text, Emoji picker, Resizer
│   │   │   │   ├── export/       # Target-KB preview modal, Batch ZIP progress, ShareLink modal
│   │   │   │   └── share/        # Public / PIN-gated ShareView page
│   │   │   ├── workers/
│   │   │   │   └── compress.worker.js   # Web Worker running @jsquash binary-search KB compression
│   │   │   ├── lib/              # apiClient, konvaSerializer, exifClient, webShare, quotaHelpers
│   │   │   └── stores/           # Zustand editor history & upload queue stores
│   │   └── vite.config.js        # Vite + vite-plugin-pwa config
│   └── server/                   # Express.js + Node.js + pg Pool backend (ESM JS)
│       └── src/
│           ├── config/           # env validation (Joi), R2 client, cors, security config
│           ├── db/
│           │   ├── pool.js       # pg.Pool singleton, query helper & withTransaction(client => ...)
│           │   ├── migrate.js    # SQL migration runner tracking schema_migrations table
│           │   ├── migrations/
│           │   │   └── 001_init.sql  # Core PostgreSQL DDL schema & indexes
│           │   └── repositories/ # Parameterized SQL data-access modules (users, photos, albums, etc.)
│           ├── middleware/       # authGuard, rateLimiter, errorHandler, validateRequest
│           ├── routes/           # auth, photos, albums, edits, exports, shares, health
│           ├── services/
│           │   ├── auth/         # password hashing, session/trusted-device tokens, OTP logic
│           │   ├── sms/          # SmsService interface, SemaphoreProvider, TwilioProvider, MockProvider
│           │   ├── storage/      # Cloudflare R2 presign, stream get/put, quota accounting
│           │   ├── media/        # heic-convert fallback, sharp thumbnailing, magic-byte check, EXIF GPS strip
│           │   ├── zip/          # Streaming archiver pipeline for batch/album ZIP
│           │   └── cleanup/      # 30-day Trash expiration & 1-hr pending-upload GC sweeper
│           ├── utils/            # pino logger, crypto helpers, E.164 phone parser
│           └── server.js         # Express app & graceful pool shutdown
└── packages/
    └── shared/                   # Shared constants & Joi schemas (EditProject JSON, API DTOs)
```

### Database Connection Pool & Transaction Helper (`apps/server/src/db/pool.js`)

```javascript
import { Pool } from 'pg';
import { env } from '../config/env.js';

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

export async function query(text, params) {
  return pool.query(text, params);
}

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
```

### Database Schema (`apps/server/src/db/migrations/001_init.sql`)

All `size_bytes` and `edited_bytes` columns on `photos` use `INTEGER` (since max upload size is `20 MB` = `20,971,520` bytes, well within 32-bit `INTEGER`). Per-user quota totals (`storage_used_bytes` and `storage_quota_bytes` = `5,368,709,120` bytes for `5 GB`) use `BIGINT` in PostgreSQL and are converted via `Number(row.storage_used_bytes)` in the User DTO mapper so `res.json()` never encounters raw `BigInt` serialization issues.

```sql
-- apps/server/src/db/migrations/001_init.sql

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  phone_number TEXT UNIQUE NOT NULL, -- E.164 format e.g. +639171234567
  is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  storage_used_bytes BIGINT NOT NULL DEFAULT 0, -- Originals + edited outputs + trashed items; excludes thumbnails
  storage_quota_bytes BIGINT NOT NULL DEFAULT 5368709120, -- 5 GB default
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL, -- 'enroll' | 'login' | 'phone_change'
  phone_number TEXT NOT NULL,
  code_hash TEXT NOT NULL, -- HMAC-SHA256(code, OTP_SECRET)
  attempt_count INTEGER NOT NULL DEFAULT 0,
  resend_count INTEGER NOT NULL DEFAULT 1,
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL, -- +5 minutes
  locked_until TIMESTAMPTZ, -- +15 minutes after 5 failed attempts
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_otp_challenges_user_purpose ON otp_challenges(user_id, purpose, created_at DESC);
CREATE INDEX idx_otp_challenges_phone ON otp_challenges(phone_number, created_at DESC);

CREATE TABLE IF NOT EXISTS backup_codes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_backup_codes_user_unused ON backup_codes(user_id, used_at);

CREATE TABLE IF NOT EXISTS trusted_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL, -- +30 days
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_trusted_devices_user_expiry ON trusted_devices(user_id, expires_at);

CREATE TABLE IF NOT EXISTS albums (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  custom_date TIMESTAMPTZ, -- Event/custom date independent of upload date
  cover_photo_id TEXT,
  sort_preference TEXT NOT NULL DEFAULT 'date_taken_desc',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_albums_user_date ON albums(user_id, custom_date DESC);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'ready'
  original_key TEXT NOT NULL,
  edited_key TEXT,
  thumbnail_key TEXT, -- Excluded from storage_used_bytes quota
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL, -- Original file size in bytes (max 20 MB = 20,971,520)
  edited_bytes INTEGER NOT NULL DEFAULT 0, -- Overwritten/edited output bytes
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  captured_at TIMESTAMPTZ,
  exif_json JSONB,
  tags TEXT[] NOT NULL DEFAULT '{}',
  caption TEXT,
  is_trashed BOOLEAN NOT NULL DEFAULT FALSE,
  trashed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_photos_user_trashed_created ON photos(user_id, is_trashed, created_at DESC);
CREATE INDEX idx_photos_user_trashed_captured ON photos(user_id, is_trashed, captured_at DESC);
CREATE INDEX idx_photos_user_mime_size ON photos(user_id, mime_type, size_bytes);
CREATE INDEX idx_photos_pending_cleanup ON photos(status, created_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS album_photos (
  album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  photo_id TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (album_id, photo_id)
);

CREATE INDEX idx_album_photos_position ON album_photos(album_id, position ASC);

CREATE TABLE IF NOT EXISTS edit_projects (
  id TEXT PRIMARY KEY,
  photo_id TEXT UNIQUE NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  adjustments_json JSONB NOT NULL,
  layers_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS share_links (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL, -- 'photo' | 'album'
  target_id TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  allow_download BOOLEAN NOT NULL DEFAULT TRUE,
  strip_exif BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_share_links_user_target ON share_links(user_id, target_type, target_id);
```

---

## Feature Implementation

### Feature 1: Phone-Number SMS 2FA & Account Security (`AUTH-01`–`AUTH-04`)

#### API Design
```text
POST /api/auth/register              # Create user (pending phone verify) + dispatch enroll OTP
POST /api/auth/login                 # Verify password; issue session (if P1 trusted) or pre-auth OTP challenge
POST /api/auth/otp/verify            # Verify 6-digit SMS OTP -> issue HTTP-only session cookie (+ optional backup codes)
POST /api/auth/otp/resend            # Resend OTP (enforces 60s cooldown & max 5/hour)
POST /api/auth/otp/backup-recover    # Authenticate using single-use backup code
POST /api/auth/phone/request-change  # Require active session + password re-auth -> send OTP to new E.164 phone
POST /api/auth/phone/confirm-change  # Verify OTP -> update phone_number
POST /api/auth/logout                # Clear session cookie
GET  /api/auth/me                    # Return current user + quota usage (storageUsedBytes & storageQuotaBytes serialized as Number)
```

#### Business Logic (`SmsService` & OTP Rules)
- **Unified `SmsService` Adapter:**
  - Normalize phone numbers with `libphonenumber-js` to strict E.164 format (`+639...`, `+1...`).
  - Route `+63` numbers to **Semaphore** (`POST https://api.semaphore.co/api/v4/messages` or OTP endpoint) and non-`+63` numbers to **Twilio** (with automatic fallback configuration option if primary provider returns 5xx).
  - **Optional `SEMAPHORE_SENDER_NAME` Fallback:** `SEMAPHORE_SENDER_NAME` is optional in the Joi environment schema. If omitted or blank during local testing/beta while telco Sender ID approval is pending, `SemaphoreProvider` omits the `sendername` body parameter so Semaphore defaults to its shared `SEMAPHORE` sender ID without blocking live `+63` OTP delivery.
- **Brute-Force & Anti-Pumping Safeguards:**
  - Generate 6-digit OTP via `crypto.randomInt(100000, 1000000)` and store only `HMAC-SHA256(otp, OTP_SECRET)` in `otp_challenges.code_hash`.
  - Enforce `expires_at = NOW() + INTERVAL '5 minutes'`, `resendCooldown = 60s`, `maxResends = 5/hour`.
  - On 5 consecutive invalid attempts, set `locked_until = NOW() + INTERVAL '15 minutes'` and reject attempts until expired.
  - Pair IP + phone-number rate limiting with optional Cloudflare Turnstile on signup/OTP request if bot traffic spikes.

### Feature 2: Photo Upload, Gallery, Search & 30-Day Trash (`IMG-01`–`IMG-04`, `SRCH-01`–`SRCH-03`)

#### API Design
```text
POST   /api/photos/presign-batch    # Validate count <= 25, size <= 20MB/file, remaining 5GB quota (including active pending) -> return R2 PUT URLs
POST   /api/photos/:id/complete     # Verify R2 magic bytes, decode HEIC via heic-convert if needed, generate thumbnail, parse EXIF
GET    /api/photos                  # Filter by dateMode (captured|uploaded), from, to, q, format, sizeBucket, orientation, albumId, trashed
GET    /api/photos/:id              # Return metadata + short-lived signed R2 URLs (thumbnail, original/edited)
PATCH  /api/photos/:id              # Update filename, caption, tags, captured_at
DELETE /api/photos/:id              # Soft-delete to Trash (is_trashed=true, trashed_at=NOW())
POST   /api/photos/:id/restore      # Restore from Trash
DELETE /api/photos/:id/permanent    # Delete R2 objects + DB row inside pg transaction & decrement storage_used_bytes
```

#### Business Logic (Quota Reservation & Media Processing Pipeline)
1. **Direct Presigned Upload with Pending Quota Reservation (`POST /api/photos/presign-batch`):**
   - Validates batch count `<= 25`, individual file size `<= 20 MB`, and allowed MIME (`image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`).
   - Queries the user's effective reserved usage to prevent multi-tab quota bypass:
     ```sql
     SELECT u.storage_used_bytes,
            u.storage_quota_bytes,
            COALESCE(SUM(p.size_bytes) FILTER (
              WHERE p.status = 'pending' AND p.created_at > NOW() - INTERVAL '15 minutes'
            ), 0) AS pending_bytes
     FROM users u
     LEFT JOIN photos p ON p.user_id = u.id
     WHERE u.id = $1
     GROUP BY u.id;
     ```
   - Verifies `(Number(storage_used_bytes) + Number(pending_bytes) + batchTotalBytes) <= Number(storage_quota_bytes)` (`5 GB`), inserts `photos` rows in `status = 'pending'`, and returns presigned R2 `PUT` URLs.
2. **Post-Upload Verification & HEIC Decoding (`POST /api/photos/:id/complete`):**
   - Express streams the uploaded object from R2 and verifies real file magic bytes (`file-type`), rejecting polyglot/invalid files.
   - **HEIC Decoding Without Custom `libvips` Builds:** Because standard prebuilt `sharp` binaries on Node exclude `libheif` due to patent licensing, if the verified magic bytes are `image/heic` or `image/heif`, `apps/server` decodes the buffer first using `heic-convert` (or `libheif-js` WASM) into a standard JPEG/PNG buffer before passing it to `sharp` (or accepts client-side `heic2any` conversion prior to upload).
   - Extracts sanitized EXIF fields into `exif_json`, generates a progressive WebP thumbnail (`~400px` wide) for `< 1s` gallery loads, and commits `status = 'ready'` + increments `users.storage_used_bytes` atomically inside `withTransaction(client => ...)`.
3. **30-Day Trash & Pending Upload Auto-Purge:**
   - Scheduled cleanup job purges (a) trashed photos where `trashed_at < NOW() - INTERVAL '30 days'` (deleting R2 objects and decrementing `storage_used_bytes` inside a `pg` transaction), and (b) abandoned `status = 'pending'` records where `created_at < NOW() - INTERVAL '1 hour'` (deleting any partial R2 objects).

### Feature 3: Customizable Albums (`ALB-01`–`ALB-04`)

#### API Design
```text
GET    /api/albums                  # List user albums with photo count & signed cover thumbnail URL (with automatic fallback)
POST   /api/albums                  # Create album (title, optional description, customDate, coverPhotoId, photoIds[])
GET    /api/albums/:id              # Get album details + sorted photos
PATCH  /api/albums/:id              # Rename, edit custom_date, set cover_photo_id, update sort_preference
POST   /api/albums/:id/photos       # Add existing photos to album
DELETE /api/albums/:id/photos       # Remove photo from album (keeps photo in library)
PUT    /api/albums/:id/reorder      # Persist manual drag-and-drop position order (P1)
DELETE /api/albums/:id?mode=album_only|with_photos_trash
```

#### Business Logic (Album Cover Fallback)
- If `albums.cover_photo_id` is `NULL` or references a photo where `is_trashed = TRUE` (or deleted), the `GET /api/albums` SQL query automatically falls back via `COALESCE` to the first non-trashed photo in `album_photos`:
  ```sql
  COALESCE(
    (SELECT p.thumbnail_key FROM photos p WHERE p.id = a.cover_photo_id AND p.is_trashed = FALSE AND p.status = 'ready'),
    (SELECT p2.thumbnail_key FROM album_photos ap
     JOIN photos p2 ON p2.id = ap.photo_id
     WHERE ap.album_id = a.id AND p2.is_trashed = FALSE AND p2.status = 'ready'
     ORDER BY ap.position ASC, ap.added_at DESC LIMIT 1)
  ) AS effective_cover_thumbnail_key
  ```

### Feature 4: Live Camera Photo Booth & Filters (`BOOTH-01`–`BOOTH-03`)
- **Client Flow (No Backend Round-Trip During Capture):**
  1. Request camera stream via `navigator.mediaDevices.getUserMedia({ video: { facingMode } })` with graceful UI state when permission is denied or no webcam exists.
  2. Render video feed onto an HTML5 `<canvas>` / WebGL filter shader applying the 10 presets (*Original, Vivid, Warm, Cool, Vintage, Retro Film, B&W, Sepia, High Contrast, Soft Glow*) scaled by intensity (`0–100%`) and optional horizontal CSS/canvas mirroring.
  3. Trigger `Off / 3s / 5s / 10s` countdown, capture `ImageData`/Blob (single shot in P0; 3-photo strip / 4-photo `2×2` grid frames in P1), then immediately offer **Retake**, **Download**, **Web Share**, **Save to Album** (via presigned R2 upload), or **Open in Studio Editor**.

### Feature 5: Non-Destructive Studio Editor, Resizer & Target-KB Compressor (`EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`)

#### API Design
```text
GET  /api/photos/:id/editor         # Load edit_projects (adjustments_json, layers_json) + signed working image URL
PUT  /api/photos/:id/editor         # UPSERT non-destructive edit_projects JSONB state
POST /api/photos/:id/save-version   # Save rendered output either as "copy" (new photo row) or "overwrite" (update edited_key & delta quota)
```

#### Client Editor, Canvas CORS & Target-KB Algorithm
- **60 fps Canvas (`react-konva` + Zustand) & R2 Canvas Tainting Prevention:**
  - All client-side `Image` / Konva image loaders fetching presigned R2 URLs set `img.crossOrigin = "anonymous"` (paired with the Cloudflare R2 CORS policy) so the HTML5 `<canvas>` is never tainted when calling `toBlob()`, `toDataURL()`, or `getImageData()` for the Target-KB worker.
  - Base image layer applies non-destructive color/tone adjustments (`EDIT-01`) and crop/rotate/flip (`EDIT-02`).
  - Vector/overlay layers (`DES-01`–`DES-03`, `EMOJI-01`–`EMOJI-02`) store PiP photos, geometric shapes, text boxes, and emojis with z-order, lock, opacity, corner radius, and shadow attributes.
  - Undo/Redo stack (`EDIT-03`) pushes immutable JSON snapshots in Zustand; "Before / After" toggle temporarily hides `adjustments_json` + `layers_json` in one render pass.
- **Overwrite Quota Delta (`POST /api/photos/:id/save-version`):**
  - When saving in `"overwrite"` mode, `withTransaction` calculates `deltaBytes = newEditedBytes - oldPhoto.edited_bytes`, updates `photos.edited_bytes = $1, edited_key = $2`, and updates `users.storage_used_bytes = storage_used_bytes + $3` so overwritten edits never double-count against the `5 GB` quota.
- **Target-KB Compression (`COMP-01`–`COMP-03`) in Web Worker (`compress.worker.ts`):**
  1. Render final flattened canvas at target pixel/aspect dimensions (`SIZE-01`, `SIZE-02`).
  2. Encode via `@jsquash/jpeg` or `@jsquash/webp` (if source has alpha transparency and target format is `JPEG`, warn user and apply white/chosen background fill or switch to lossy `WebP`).
  3. Run binary search across quality `[95 .. 15]` (max 7 iterations) to find the highest quality whose byte length is `<= targetKb * 1024`.
  4. If even quality `15` exceeds `targetKb * 1024` and the user enabled auto-scale fallback, iteratively scale dimensions by `0.85x` and repeat quality search until `<= targetKb * 1024`.
  5. Return compressed Blob + exact KB readout for instant side-by-side preview (`COMP-03`) within `1–3s` (`≤ 15 MB`).

### Feature 6: Single/Batch ZIP Downloads & Privacy-Safe Sharing (`EXP-01`–`EXP-02`, `SHR-01`–`SHR-03`)

#### API Design
```text
GET  /api/photos/:id/download?version=original|edited&stripExif=true|false
POST /api/exports/zip               # Body: { albumId? , photoIds?, stripExif: true } -> streams application/zip directly
POST /api/shares                    # Create share_links row (targetType, targetId, password?, expiresIn, allowDownload, stripExif)
GET  /api/shares                    # List active user share links
DELETE /api/shares/:id              # Revoke share_links row (sets revoked_at = NOW())
GET  /api/public/shares/:token      # Fetch public share metadata (returns passwordRequired if protected)
POST /api/public/shares/:token/unlock # Verify PIN/password -> issue short-lived share-view cookie/token
GET  /api/public/shares/:token/media/:photoId # Stream signed/EXIF-stripped image
```

#### Streaming ZIP & EXIF Privacy Logic
- **Streaming `.zip` (`POST /api/exports/zip`):** Express verifies ownership of every requested photo/album via parameterized SQL, sets `Content-Type: application/zip` and `Content-Disposition: attachment`, pipes R2 object streams sequentially (concurrency `1–2` to stay under Render Web Service RAM limits) through `sharp().rotate().keepMetadata(false)` when `stripExif=true` (preserving orientation while stripping GPS/EXIF), and appends each stream to `archiver('zip', { zlib: { level: 1 } })`.
- **Web Share API (`SHR-02`):** On client, check `navigator.canShare?.({ files: [file] })` for native OS Share Sheet integration (WhatsApp, Messenger, Viber, Instagram); gracefully fall back to **Copy Image to Clipboard** (`ClipboardItem`), **Copy Share Link**, or direct download on unsupported desktop browsers.

---

## Security Implementation

### Authentication, Authorization & Session Security
- **Same-Origin Cookie Delivery on Render (`SameSite=Lax`):** Because `.onrender.com` is on the Public Suffix List, browsers treat separate `.onrender.com` subdomains as cross-site. To ensure `HttpOnly; Secure; SameSite=Lax` session cookies work reliably on all XHR/`fetch` requests without third-party cookie blocking, `photostudio-client` (Render Static Site) configures a proxy rewrite rule `/api/* -> https://photostudio-server.onrender.com/api/:splat` before the `/* -> /index.html` SPA fallback. All browser API calls use relative `/api/...` paths on the same origin.
- **Pre-Auth State:** Password login returns a narrow, scoped `preAuthToken` (`purpose: "2fa_pending"`) that can only call `/api/auth/otp/verify` and `/api/auth/otp/resend`—never photo/album routes.
- **Route Guards:** Every private endpoint enforces `req.user.id === resource.user_id`; `share_links` public endpoints validate `revoked_at IS NULL`, `expires_at > NOW()`, optional Argon2id PIN verification, and `allow_download` enforcement.
- **Logged-Out Guard Testing:** Automated Supertest integration tests assert `401 Unauthorized` on all `/api/photos`, `/api/albums`, `/api/exports`, and `/api/shares` routes without valid 2FA-verified cookies.

### Security Headers, R2 CORS & Input Hardening
- **Express Middleware (`helmet`):** Enforce `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, strict `Referrer-Policy: no-referrer` (prevents leaking `/s/[token]` share URLs via HTTP `Referer`), and `Content-Security-Policy` allowing R2 presigned endpoints and `blob:`/`wasm-unsafe-eval` for Canvas/WASM.
- **Cloudflare R2 Bucket CORS Policy:** Configure the R2 bucket CORS rules to allow `AllowedMethods: ["GET", "PUT", "HEAD"]`, `AllowedOrigins: [APP_ORIGIN, "http://localhost:5173"]`, `AllowedHeaders: ["*"]`, and `ExposeHeaders: ["ETag"]` so direct browser uploads and `crossOrigin="anonymous"` Konva canvas loads succeed without tainting.
- **Upload Validation:** Verify magic bytes server-side (`JPEG`/`PNG`/`WebP`/`HEIC`) and enforce pixel dimension sanity caps (`sharp({ limitInputPixels: ... })`) to mitigate decompression bombs.
- **EXIF GPS Stripping (`SHR-03`):** Always performed server-side via `sharp` for `share_links` downloads/views and `.zip` exports when `strip_exif=true`, and client-side re-encoded during Canvas/WASM export.

---

## Performance Optimization

### Caching & Delivery Strategy
- **Static Assets & PWA Shell:** Immutable hashed JS/CSS/WASM assets cached 1 year by browser/Render CDN (`Cache-Control: public, max-age=31536000, immutable`).
- **Thumbnails (`< 1s` target):** Generated eagerly as progressive WebP (`~400px`) on upload completion; served via short-lived signed R2 URLs with `Cache-Control: private, max-age=3600` for smooth scrolling.
- **Frontend Gallery:** Virtualized/lazy-loaded grid (`loading="lazy"` + intersection observer) + TanStack Query caching.

### PERN Bottleneck Controls
- **No Buffer-All Uploads/ZIPs:** Direct browser-to-R2 presigned PUT bypasses Express ingress for `20 MB × 25` batches; sequential R2-to-`archiver` streaming (`zlib level: 1`) prevents OOM crashes on Render's starter RAM tier.
- **Web Worker Offloading:** `@jsquash/*` target-KB binary search runs off the main thread so sliders and Konva dragging stay smooth at `60 fps`.
- **Database Indexes:** Composite PostgreSQL indexes on `(user_id, is_trashed, created_at DESC)`, `(user_id, is_trashed, captured_at DESC)`, and `(user_id, mime_type, size_bytes)` keep `SRCH-01`/`SRCH-02` queries fast.

---

## Development Workflow

### AI-Assisted Development Strategy
- **Primary Tool:** **Google Antigravity** with repo-owned `AGENTS.md` and `docs/` context.
- **Execution Loop:** Plan feature against `PRD-PhotoStudio-MVP.md` → implement scoped slice in `packages/shared`, `apps/server`, and `apps/client` → run ESLint, Vitest, and Playwright verification before committing.

### Git Workflow
- **GitHub Flow:** Short-lived feature branches (`feat/auth-sms-2fa`, `feat/studio-kb-compress`) off `main` with PR checks required before merge; conventional commit messages (`feat:`, `fix:`, `chore:`, `test:`).

### Pre-Commit Hooks & CI/CD Pipeline
- **Local Pre-Commit (Husky + lint-staged):** Run ESLint + Prettier on staged files.
- **CI (GitHub Actions on PR & `main`):**
  1. Install dependencies (`npm ci`)
  2. `npm run lint` (`apps/client`, `apps/server`, `packages/shared`)
  3. `npm run db:migrate -w apps/server` + `npm test` (Vitest unit + Supertest server tests against ephemeral test Postgres)
  4. `npm run build`
  5. Run Playwright E2E smoke tests (`SmsService` mocked via `MockConsoleProvider` in CI)
- **CD (Render Auto-Deploy):** Merging to `main` after passing CI triggers Render Blueprint auto-deploy for `apps/client` (Static Site) and `apps/server` (Web Service with `npm run db:migrate -w apps/server` pre-deploy command).

---

## Testing Strategy

### Coverage Targets & Stack
- **Unit Tests (Vitest):** Target-KB binary search convergence (`≤ Target KB`), `EditProject` JSON serialization, E.164 validation, OTP expiry/cooldown/lockout math, and `SmsService` routing (`+63` → Semaphore, global → Twilio).
- **API Integration Tests (Vitest + Supertest):** Logged-out `401` guards, 5-failure OTP 15-minute lockout, `5 GB` quota enforcement (including pending reservation and overwrite deltas), `25`-file batch limit, Trash restore/permanent purge quota math, EXIF GPS stripping verification (assert zero GPS tags on stripped output), and `share_links` PIN/expiry/revocation enforcement.
- **E2E Tests (Playwright):** Critical user journeys in Chromium/WebKit viewports: Signup/2FA mock OTP login → Upload/Booth mock stream → Studio overlay/emoji/resize/KB compress → Album creation → ShareLink PIN unlock.

### Visual Verification Loop
1. Implement UI component (`shadcn/ui` + Tailwind + Konva stage).
2. Run local Vite + Express dev servers (`npm run dev`).
3. Verify desktop (`1280×800`) and mobile (`390×844`) viewports in browser / Playwright screenshots for canvas clipping, touch handle sizes, and WCAG contrast.
4. Fix visual or responsive regressions before merging.

---

## Deployment

### Render Infrastructure Blueprint (`render.yaml`)
Provisioned via a Render Blueprint (`render.yaml`) in the **Singapore** region (`singapore` on Render):
1. **`photostudio-client` (Static Site):**
   - Builds `apps/client` (`npm run build -w apps/client`) and publishes `apps/client/dist`.
   - Configures route rules in exact order:
     1. Proxy Rewrite: `/api/*` $\rightarrow$ `https://photostudio-server.onrender.com/api/:splat` (ensures same-origin `/api` requests and `SameSite=Lax` cookie compatibility).
     2. SPA Fallback Rewrite: `/*` $\rightarrow$ `/index.html`.
2. **`photostudio-server` (Web Service — Node.js):**
   - Installs root workspace dependencies, runs `npm run db:migrate -w apps/server` as pre-deploy command, starts `node apps/server/src/server.js`, and exposes `/api/health`.
3. **`photostudio-db` (Render Managed PostgreSQL):**
   - Private internal connection string injected into `photostudio-server` (`DATABASE_URL`).

### Environment Configuration
| Variable | Service | Required | Purpose |
|----------|---------|----------|---------|
| `NODE_ENV`, `PORT` | `server` | Yes | Runtime mode and HTTP bind port |
| `DATABASE_URL` | `server` | Yes | Render Managed PostgreSQL connection string for `pg.Pool` |
| `APP_ORIGIN` | `server` | Yes | Whitelisted frontend origin for CORS & share URLs |
| `SESSION_SECRET`, `OTP_SECRET` | `server` | Yes | High-entropy secrets for cookies & HMAC-SHA256 OTP hashes |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | `server` | Yes | Cloudflare R2 S3-compatible credentials |
| `SMS_PROVIDER_MODE` | `server` | Yes | `live` or `mock` (dev/CI) |
| `SEMAPHORE_API_KEY` | `server` | Yes (in live mode) | Philippines `+63` SMS OTP provider API key |
| `SEMAPHORE_SENDER_NAME` | `server` | Optional | Custom Semaphore Sender ID; if blank/omitted, defaults to shared `SEMAPHORE` sender ID |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | `server` | Yes (in live mode) | Global E.164 SMS OTP provider |
| `SENTRY_DSN` | `server`, `client` | Optional | Error tracking |
| `VITE_API_URL` | `client` | Optional | Defaults to `/api` (same-origin proxy); overridable for local dev |

---

## Monitoring & Observability

### Metrics & Logging
- **Structured Logging (`pino`):** JSON logs with request ID, route, latency, status code, and error stack; **strict redaction** of `password`, OTP codes, session cookies, phone numbers (mask last 4 digits), and `share_links` tokens/PINs.
- **Key Alerts:** SMS failure rate / abnormal hourly OTP volume spikes (anti-pumping alert), R2 upload/presign failures, Express memory usage near Render tier ceiling during `.zip` streams, and `5xx` rate in Sentry.

---

## Cost Analysis

| Service | Role | Expected MVP Cost Profile | Verify At |
|---------|------|---------------------------|-----------|
| **Render Static Site** | React Vite PWA hosting + CDN + `/api/*` proxy | Free tier available for static sites | `render.com/pricing` |
| **Render Web Service** | Express.js API + `sharp`/`heic-convert` + streaming ZIP | Free tier spins down when idle; Starter paid tier recommended for always-on beta | `render.com/pricing` |
| **Render PostgreSQL** | Managed PostgreSQL database (`pg` Pool) | Free tier has expiration limit; Starter paid tier required for persistent beta | `render.com/pricing` |
| **Cloudflare R2** | `5 GB`/user photo storage + zero-egress delivery | Generous free tier storage/ops, then pay-per-GB stored with zero egress fees | `developers.cloudflare.com/r2/pricing` |
| **Semaphore** | `+63` Philippines SMS OTP | Pay-per-SMS credit packages (no monthly base fee) | `semaphore.co` |
| **Twilio** | Global E.164 SMS OTP | Pay-per-SMS by destination country + virtual number rental | `twilio.com/en-us/pricing/messaging` |
| **GitHub Actions & Sentry** | CI pipeline & error monitoring | Free developer tiers available for low MVP volume | `github.com/pricing`, `sentry.io/pricing` |

---

## Risk Mitigation

| Risk | Probability | Impact | Mitigation |
|------|------------|--------|------------|
| **SMS pumping / toll fraud drains Semaphore/Twilio credits** | Medium | High | Strict IP + phone rate limits, 60s resend cooldown, 5/hr resend cap, 15-min lockout after 5 bad OTPs, geo-allowlist in Twilio, optional Cloudflare Turnstile on signup |
| **Render free-tier Web Service cold starts & Postgres expiration** | High | Medium | Move `photostudio-server` and `photostudio-db` to Render Starter tiers (or Neon/Supabase Postgres) before external beta |
| **Out-of-memory crash during `25 × 20 MB` batch `.zip` export** | Medium | High | Stream R2 → `sharp` → `archiver` with concurrency `1–2` and `zlib level: 1`; never buffer full files or ZIPs in memory |
| **iOS Safari PWA quirks (`getUserMedia`, `HEIC`, `Web Share`)** | High | Medium | Feature-detect `navigator.canShare({ files })` with link/clipboard/download fallbacks; decode `HEIC` via `heic-convert` + `sharp`; test WebKit camera orientation early |
| **Target-KB quality floor exceeded on very small KB targets (e.g., `50 KB` on 12 MP photo)** | Medium | Medium | Implement opt-in progressive dimension downscaling fallback (`0.85x`) after quality floor is hit; show clear side-by-side preview before save/download |

---

## Migration & Scaling Path

### Phase 1: MVP (0–1K users / 50–100 beta target)
- Single Render Web Service + Render PostgreSQL (`pg.Pool`) + Cloudflare R2 handles expected beta load (`50–200` concurrent users).
- Enforce `5 GB`/user quota (including pending upload reservation) and 30-day Trash auto-purge to bound R2 storage growth.

### Phase 2: Growth (1K–10K users)
- Add Upstash Redis for distributed rate limiting, OTP throttling, and short-lived share/album query caching.
- Offload heavy batch `.zip` and `HEIC` jobs into a dedicated Render Background Worker + queue (e.g., BullMQ) if API latency rises under concurrent exports.

### Phase 3: Scale (10K+ users)
- Introduce Cloudflare CDN/Workers image resizing or custom signed R2 domain, PostgreSQL read replicas, and automated storage-tier billing hooks.

---

## Open Questions

- **TBD — Exact Monthly Cost Ceiling:** What is the exact monthly dollar limit for Render Starter upgrades (always-on API + non-expiring Postgres) and SMS credits during beta?
- **TBD — Exact Launch Date:** Which target date inside the 4–8 week MVP window is fixed for beta launch?
- **TBD — Data Privacy Compliance Scope:** Are formal Privacy Policy / Terms and automated account-deletion workflows required at beta launch under the Philippine Data Privacy Act or GDPR?

---

## Documentation Requirements

- [ ] OpenAPI / REST contract or Joi `packages/shared` endpoint documentation
- [ ] PostgreSQL DDL & migration notes (`apps/server/src/db/migrations/001_init.sql`)
- [ ] Render + Cloudflare R2 (including CORS policy) + Semaphore/Twilio environment runbook
- [ ] Security & privacy policy notes (EXIF GPS stripping, 2FA recovery, Philippine DPA / GDPR data deletion)

---
*Version: 1.0*  
*Last Updated: November 17, 2026*  
*Technical Lead: Project Developer*

---
## Handoff Context
<!-- Summary for the next workflow step. Keep this block with the saved document. -->
- Stage: techdesign
- App name: PhotoStudio
- User level: B  (A = vibe coder, B = developer, C = in-between)
- Target platform: Responsive Web App / PWA (React + Vite + JavaScript ESM)
- Budget: Free tier + pay-as-you-go SMS (Semaphore/Twilio), Cloudflare R2, and Render (exact ceiling TBD)
- Timeline: 4-8 weeks MVP (exact launch date TBD)
- AI in product scope: no
- Chosen stack: PERN — React 19 + Vite + JavaScript (ESM/JSX) PWA + Tailwind CSS + shadcn/ui + react-konva + @jsquash/* WASM + Zustand (Render Static Site with /api/* proxy rewrite) | Node.js + Express.js + JavaScript (ESM) + Joi + node-postgres (pg Pool + raw SQL migrations) + sharp + heic-convert + archiver + SmsService (Render Web Service, Singapore) | Render Managed PostgreSQL | Cloudflare R2 object storage (with CORS)
- AI coding tool: Google Antigravity
- Constraints: Hybrid client Canvas/WebGL/WASM + Express/Node sharp, heic-convert & streaming ZIP; Semaphore (+63, optional SEMAPHORE_SENDER_NAME fallback) and Twilio (E.164) behind SmsService adapter; 20 MB/image (25 batch max); 5 GB/user quota (originals + edits + active pending + 30-day Trash, excluding thumbnails); <1s thumbnails; 60 fps canvas; 1-3s KB compression (<=15 MB); Argon2id + HMAC-SHA256 OTP + signed URLs + EXIF GPS stripping; WCAG 2.1 AA; Render ephemeral disk requires R2 storage; plain JavaScript ESM + Joi validation (no TypeScript)
- Decisions: User level B; PERN modular monolith architecture (apps/client React Vite PWA + apps/server Express.js persistent server + PostgreSQL with pg Pool + Cloudflare R2) in plain JS + Joi; Render hosting in Singapore with /api/* Static Site proxy rewrite for SameSite=Lax cookies; Cloudflare R2 with CORS policy + crossOrigin=anonymous canvas loading; node-postgres (pg Pool) with parameterized SQL and 001_init.sql migration (no Prisma); heic-convert fallback before sharp; react-konva + @jsquash/* WASM worker; custom HTTP-only session auth + SmsService; GitHub Flow + GitHub Actions + Vitest + Playwright; P0 core vs P1/P2 deferred per PRD
- Open questions: Exact monthly Render/SMS cost ceiling; exact beta launch date; Philippine Data Privacy Act / GDPR compliance scope
- Research status: baseline architecture & vendor parameters established
- Source files: docs/PRD-PhotoStudio-MVP.md → docs/TechDesign-PhotoStudio-MVP.md
---

```json
{
  "schemaVersion": 1,
  "documentType": "techdesign",
  "appName": "PhotoStudio",
  "stack": {
    "frontend": "React + Vite + JavaScript (ESM/JSX) PWA (react-konva, @jsquash/* WASM, Zustand, Joi)",
    "backend": "Node.js + Express.js + JavaScript (ESM) (Joi, pg Pool, sharp, heic-convert, archiver, SmsService)",
    "database": "PostgreSQL (Render Managed) + node-postgres (pg Pool & SQL migrations)",
    "auth": "Custom HTTP-only sessions + Argon2id + SMS 2FA (Semaphore + Twilio)",
    "styling": "Tailwind CSS + shadcn/ui",
    "storage": "Cloudflare R2 (S3-compatible presigned URLs + CORS)",
    "deployment": "Render (Static Site with /api/* proxy + Web Service + Managed PostgreSQL, Singapore)"
  },
  "commands": {
    "setup": "npm install",
    "dev": "npm run dev",
    "test": "npm test",
    "typecheck": "",
    "lint": "npm run lint",
    "build": "npm run build"
  },
  "aiScope": "none"
}
```