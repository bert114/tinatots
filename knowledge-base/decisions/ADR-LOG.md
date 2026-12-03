# Architecture Decision Records (ADR Log)

> Distilled, chronological record of binding architectural decisions migrated from legacy `MEMORY.md`. Only active decisions are listed as authoritative; superseded choices are explicitly tagged.

---

## ADR-001 (2026-11-17) — Plain JavaScript (ESM), Joi & Raw `pg.Pool` SQL
- **Decision:** Use plain ESM JavaScript (`.js`/`.jsx`) across `packages/shared`, `apps/server`, and `apps/client` with `joi` boundary validation and `node-postgres` (`pg.Pool`) raw parameterized SQL migrations (`001_init.sql`).
- **Why:** Fast iteration without TypeScript build/config overhead or ORM abstraction drift over PostgreSQL locking (`FOR UPDATE`, `SKIP LOCKED`, `BIGINT` quota deltas).

## ADR-002 (2026-11-17) — Clerk Auth & SMS 2FA + JIT PostgreSQL `users` Sync
- **Decision:** Delegate authentication, passwords, SMS OTP MFA, and recovery codes to Clerk (`@clerk/react` + `@clerk/express`), maintaining a local PostgreSQL `users` table synced Just-In-Time (`ensureLocalUser`) for `5 GB` storage quota accounting.
- **Why:** Eliminates custom auth/OTP/SMS carrier security surface while preserving transactional quota enforcement in PostgreSQL.

## ADR-003 (2026-11-17) — Hybrid Modular Express 5 Server + `app.locals.deps` DI
- **Decision:** Organize `apps/server/src/modules/<feature>/` (`routes`, `controller`, `service`, `queries`, `tests`) alongside shared `config/`, `db/`, `middleware/`, `services/`, and wire dependencies through `app.locals.deps` inside `createApp(options)`.
- **Why:** Keeps business logic modular and enables fast offline Supertest integration tests without live PostgreSQL, Clerk, or Cloudinary calls.

## ADR-004 (2026-11-23) — Dev-Only Redacted Error Diagnostics
- **Decision:** `apps/server/src/middleware/error-handler.js` exposes structured `debug` trigger/origin/hint/cause fields strictly when `NODE_ENV === 'development'` (with secret redaction) and returns safe minimal `{ error: { code, message } }` in production.

## ADR-005 (2026-11-26) — Cloudinary Free Tier Replaces Cloudflare R2
- **Decision:** Replaced planned R2 storage with **Cloudinary Free Tier** (`apps/server/src/services/storage/cloudinary-storage.js`) using signed direct browser `POST multipart/form-data` uploads and CDN delivery URLs.
- **Note:** `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` remain unused in `apps/server/package.json` pending cleanup.

## ADR-006 (2026-11-26) — Native Canvas2D Studio Editor & Iterative Target-KB Compression
- **Decision:** Implemented `StudioEditorModal.jsx` and `apps/client/src/lib/target-kb.js` using pure React + HTML5 Canvas2D (adjustments, layers, emojis, pixel/aspect resize, binary-search quality + `0.85x` downscale `canvas.toBlob` compression) instead of heavier external canvas/WASM bundles.
- **Why:** Zero extra bundle dependencies, deterministic output, and clean Vitest/JSDOM testability.

## ADR-007 (2026-11-26) — Streaming `.zip` Exports, EXIF GPS Stripping & 30-Day Retention Purge
- **Decision:** Stream batch `.zip` downloads sequentially via `archiver` (`zlib level 1`) through `sharp` (omitting `.keepMetadata()` to strip EXIF/GPS while rotating orientation), paired with `retention-cleanup.js` (`FOR UPDATE SKIP LOCKED`) for 30-day Trash and >60m pending upload cleanup, plus Web Share API (`web-share.js`).

## ADR-008 (2026-11-27 → 2026-12-02) — Cozy Kawaii Stationery Design System
- **Decision:** Locked the 8-token **Cozy Kawaii Stationery** palette (`DESIGN.md`: `#FBF4EB`, `#FBD9E5`, `#FBC2D6`, `#F283AF`, `#C43670`, `#F3CC97`, `#6B1B3D`, `#9B5672`) across `HomePage`, `PhotoGrid`, `UploadDropzone`, `AlbumsView`, and `PhotoBoothView`, keeping neutral matte `#1E1E20` behind all photo/camera/editor surfaces.

## ADR-009 (2026-12-02) — Photo Booth Meme Challenge & Full Reliability Overhaul
- **Decision:** Added TikTok-style Solo/Duo Meme Challenge (1/3/4-shot Roulette/Same strips, 11 photo memes + 20 SVG cards, IndexedDB upload deck storage, Library/Album/My Mix scopes, deterministic `meme-compositor.js`), followed by a full UI/UX & reliability overhaul (camera-dominant desktop split, unobstructed mobile docked reference, 4-tab non-destructive deck browsing, 2-tab Review sidebar, desktop `aria-modal` lockout guard, mid-strip error recovery, native uncropped capture + `1:1` Duo `grid_2x2` slots).

## ADR-010 (2026-12-04) — Unified `knowledge-base/` & Mechanical `kb:verify` CI Gate
- **Decision:** Consolidated fragmented/drifting legacy docs (`PRD.md`, `HOMEPAGE-CONTEXT.md`, `REVIEW-CHECKLIST.md`, `agent_docs/*`) into `knowledge-base/` as Single Source of Truth, removed the redundant legacy duplicates, added thin universal AI discovery routers (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, Cursor, Copilot, `AI-BOOTSTRAP.md`), and enforced code-doc parity via `scripts/verify-kb.mjs` (`npm run kb:verify`) in CI.
