# AGENTS.md — PhotoStudio

## Knowledge Base (Read First — Zero-Hallucination Rule)

**Canonical Single Source of Truth:** Start at `knowledge-base/INDEX.md` and read ONLY the files relevant to your task:

- Product scope & Built vs. Planned status: `knowledge-base/01-project-overview.md`
- Verified installed packages & **DOES NOT USE** trap list: `knowledge-base/02-tech-stack-and-anti-patterns.md`
- File map, Express DI, client routes & Render proxy: `knowledge-base/03-architecture-and-file-map.md`
- 22 live REST endpoints, Joi schemas & Axios facade: `knowledge-base/04-api-and-shared-contracts.md`
- PostgreSQL schema (`001_init.sql`), quota math, Cloudinary, HEIC/sharp & env vars: `knowledge-base/05-database-and-storage.md`
- Cozy Kawaii Stationery design tokens, WCAG AA contrast & UI contracts: `knowledge-base/06-design-system-and-ui.md` + `DESIGN.md`
- Conventions, gotchas, security checklist & testing playbook: `knowledge-base/07-conventions-gotchas-testing.md`
- Active sprint status, blockers & next milestone (`Phase 7D`): `knowledge-base/08-current-state-and-roadmap.md` + `MEMORY.md`

**Precedence:** Live source code > `knowledge-base/` > `DESIGN.md` & `docs/PRD-PhotoStudio-MVP.md`. Never assume a library, route, or column exists without verifying it in `knowledge-base/` or code.

## Commands

- `npm run dev` — Runs Express (`apps/server`, `:4000`) + Vite (`apps/client`, `:5173`). Requires `VITE_CLERK_PUBLISHABLE_KEY` in `.env` for live Clerk UI.
- `npm test` — Runs Vitest unit, RTL, and Supertest suites across `packages/shared`, `apps/server`, and `apps/client` without live Clerk or PostgreSQL calls.
- `npm run lint` — Runs ESLint 9 across workspaces.
- `npm run build` — Builds production Vite PWA (`apps/client/dist`).
- `npm run kb:verify` — Verifies `knowledge-base/` parity against live source files, `package.json`, endpoints, SQL tables, `.env.example`, and bans stale claims.
- `npm run db:migrate -w apps/server` — Runs idempotent `.sql` migrations (`apps/server/src/db/migrations/001_init.sql`) via `pg.Pool`. Requires reachable `.env` `DATABASE_URL`.

## Critical Guardrails (Summary — Details in `knowledge-base/07-conventions-gotchas-testing.md`)

- **Plain ESM JavaScript + Joi + `pg.Pool` raw SQL only:** No TypeScript, no ORM. Always use `$1, $2` placeholders and `withTransaction(client => ...)` for multi-statement mutations.
- **Native HTML5 Canvas2D + Tailwind v4:** Studio Editor and Photo Booth Meme Challenge use native Canvas2D (`StudioEditorModal.jsx`, `target-kb.js`, `meme-compositor.js`), TanStack Query, and custom Cozy Kawaii Stationery Tailwind components.
- **`BIGINT` -> `Number(...)`:** Cast `users.storage_used_bytes` and `users.storage_quota_bytes` with `Number(...)` in DTOs.
- **Quota & Media Pipeline:** Include active `15 min` `pending` uploads in the `5 GB` cap; update `overwrite` quota by delta (`newEditedBytes - oldPhoto.edited_bytes`); exclude thumbnails; decode `HEIC/HEIF` via `heic-convert` before `sharp`; omit `.keepMetadata()` on `sharp` to strip EXIF/GPS; set `img.crossOrigin = "anonymous"` for Cloudinary canvas loads; stream batch `.zip` sequentially via `archiver` (`zlib level 1`).
- **Cloudinary & Render Proxy:** Storage uses **Cloudinary Free Tier** (`cloudinary-storage.js`). In `render.yaml`, keep `/api/* -> https://tinatots.onrender.com/api/:splat` before `/* -> /index.html`.
- **Clerk Auth + JIT `users` Sync:** Always read `getAuth(req).userId` from `requireClerkAuth` + `ensureLocalUser`; never store `password_hash` or trust client `userId`.

## Protected Areas

Keep secrets (`CLERK_SECRET_KEY`, `CLOUDINARY_API_SECRET`), `.env`, private logs, and production data out of commits and unapproved transmissions. Preserve unrelated working-tree changes.

Within requested scope, continue through local implementation, affected checks, and fixes without repeated approval. Before any live Clerk production setting change, live Cloudinary mutation, Render deployment, production DB migration, destructive data operation, or access change, confirm user authorization.

## Done Means

Complete requested behavior, run affected checks (`npm test`, `npm run lint`, `npm run build`, and `npm run kb:verify` when architecture/packages/routes/schema/docs change), and fix failures caused by the change. Update `knowledge-base/` and `MEMORY.md` after meaningful milestones, and report actual checks and concrete blockers honestly.

## Design Workflow

For UI design, redesign, and visual improvement tasks,
execute `workflows/design-loop.md`.

Follow every stage in order.

Automatically execute the visual feedback loop without
requiring approval between refinement cycles.

Stop only when the acceptance criteria are met,
the iteration limit is reached, or a blocker prevents
further progress.



## Context and Token Budget

- Treat the provided context as the source of truth.
- Do not invoke tools, subagents, or file searches.
- Do not independently verify completed research.
- Do not repeat the provided context in your output.
- Focus only on creative decisions and design improvements.
- Keep the output concise and actionable.
- Complete the task in a single response.
- If information is missing, state the limitation
  instead of exploring the codebase.