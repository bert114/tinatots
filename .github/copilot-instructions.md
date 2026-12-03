# GitHub Copilot Instructions — PhotoStudio

Start at `knowledge-base/INDEX.md` — the mechanically verified Single Source of Truth for PhotoStudio (`npm run kb:verify`).

## Key References
- Product & Built vs. Planned status: `knowledge-base/01-project-overview.md`
- Verified dependencies & DOES NOT USE list: `knowledge-base/02-tech-stack-and-anti-patterns.md`
- File map & architecture: `knowledge-base/03-architecture-and-file-map.md`
- Live REST API (22 endpoints) & Joi schemas: `knowledge-base/04-api-and-shared-contracts.md`
- PostgreSQL tables (`001_init.sql`), Cloudinary storage & env vars: `knowledge-base/05-database-and-storage.md`
- Cozy Kawaii Stationery design system: `knowledge-base/06-design-system-and-ui.md` + `DESIGN.md`
- Conventions, gotchas & test commands: `knowledge-base/07-conventions-gotchas-testing.md`
- Current state & roadmap: `knowledge-base/08-current-state-and-roadmap.md`

## Strict Stack & Anti-Hallucination Rules
- Plain ESM JavaScript (`.js`/`.jsx`) with Joi validation and raw parameterized `pg.Pool` SQL (`withTransaction` for multi-statement mutations).
- Storage is **Cloudinary Free Tier** (`cloudinary-storage.js`); auth/SMS-2FA is **Clerk** (`@clerk/react` + `@clerk/express`) with JIT local `users` quota sync.
- Studio Editor & Photo Booth Meme Challenge render with React 19 + native HTML5 Canvas2D + Tailwind CSS v4 (zero unverified external canvas/state/UI frameworks).
- Follow `AGENTS.md` protected-area and completion rules.
- Validate changes with `npm run lint`, `npm run kb:verify`, `npm test`, and `npm run build`.
