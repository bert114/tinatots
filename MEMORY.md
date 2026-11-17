# Memory

Update this after major decisions, completed phases, or bugs that future agents need to know about. Keep it short. This shared project handoff is separate from a coding tool's private automatic memory.

## Current State

- Current task: Setup complete — ready to propose and scaffold the PERN monorepo (`package.json`, `packages/shared`, `apps/api`, `apps/web`).
- Current phase: Phase 0 (Agent Setup Complete) → Phase 1 (Foundation & Monorepo Scaffold).
- Next step: Propose the smallest useful first build step (workspace scaffold + shared Zod types + PostgreSQL `pg.Pool` & `001_init.sql` migration + `/api/health`) and wait for user approval before implementing.
- Blocked by: none (awaiting user authorization to start Phase 1 implementation).

## Decisions

- 2026-11-17 Approved `docs/PRD-PhotoStudio-MVP.md` and `docs/TechDesign-PhotoStudio-MVP.md` for PhotoStudio MVP (User level B — Developer).
- 2026-11-17 Selected PERN stack: React 19 + Vite + TypeScript PWA (`apps/web`), Express.js + Node.js 22 + TypeScript (`apps/api`), and Render Managed PostgreSQL queried via `node-postgres` (`pg.Pool` + raw SQL migrations in `001_init.sql`, no Prisma).
- 2026-11-17 Selected Cloudflare R2 for presigned media storage (`20 MB`/file, `25` batch max, `5 GB`/user quota) and Render (Singapore) for hosting with `/api/*` Static Site proxy rewrite for `SameSite=Lax` cookies.
- 2026-11-17 Selected `react-konva` + Zustand for `60 fps` layered editing, `@jsquash/jpeg` & `@jsquash/webp` in a Web Worker for `1–3s` `≤ Target KB` compression, and `heic-convert` + `sharp` + `archiver` on the server for HEIC fallback, thumbnails, EXIF GPS stripping, and streaming `.zip` downloads.
- 2026-11-17 Selected unified `SmsService` adapter (`SemaphoreProvider` for `+63` with optional `SEMAPHORE_SENDER_NAME` fallback, `TwilioProvider` for global E.164, `MockConsoleProvider` for local/CI).

## AI / Tooling Decisions

- 2026-11-17 Product AI scope is **none** (deterministic image editing, compression, and search only). AI is used strictly for development assistance in Google Antigravity.

## Open Decisions (Non-Blocking for Initial Scaffold)

- Exact monthly dollar ceiling for Render Starter services and SMS credits during beta (`TBD` — decide before live beta launch).
- Exact beta launch target date within the 4–8 week MVP window (`TBD`).
- Formal Philippine Data Privacy Act (RA 10173) / GDPR privacy policy text and automated account deletion scope (`TBD` before public beta).

## Known Issues

- Repository code has not been scaffolded yet; all build/test/lint/migrate commands in `agent_docs/tech_stack.md` and `agent_docs/testing.md` are planned and unverified until Phase 1 scaffolding runs.

## Completed

- [ ] Initial PERN monorepo scaffold (`package.json`, `packages/shared`, `apps/api`, `apps/web`)
- [ ] Core PostgreSQL schema & migration runner (`001_init.sql` + `pg.Pool`)
- [ ] Auth & SMS 2FA (`AUTH-01`–`AUTH-04` with `SmsService`, backup codes, rate limits)
- [ ] Photo CRUD, R2 presigned upload, HEIC/`sharp` thumbnails, Search & 30-day Trash (`IMG`, `SRCH`)
- [ ] Customizable Albums (`ALB-01`–`ALB-04`)
- [ ] Live Camera Photo Booth & real-time filters (`BOOTH-01`–`BOOTH-03`)
- [ ] Studio Editor: adjustments, overlays, shapes/text, emojis, resize & `≤ Target KB` WASM compressor (`EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`)
- [ ] Single/streaming `.zip` downloads, `ShareLink` (PIN/expiry/revoke), Web Share API & EXIF GPS stripping (`EXP`, `SHR`)
- [ ] Launch & cross-browser checks
