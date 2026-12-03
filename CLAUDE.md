# CLAUDE.md — PhotoStudio Instructions for Claude Code

Start at `knowledge-base/INDEX.md` before proposing plans or editing files. `knowledge-base/` is the mechanically verified Single Source of Truth for this repository (`npm run kb:verify`).

## Mandatory Ground-Truth Rules

1. **Read task-relevant KB docs first:**
   - Architecture & file map: `knowledge-base/03-architecture-and-file-map.md`
   - Installed packages & **DOES NOT USE** trap list: `knowledge-base/02-tech-stack-and-anti-patterns.md`
   - Live REST API (22 routes) & shared Joi schemas: `knowledge-base/04-api-and-shared-contracts.md`
   - PostgreSQL schema (`001_init.sql`), quota math, Cloudinary & env vars: `knowledge-base/05-database-and-storage.md`
   - Cozy Kawaii Stationery design tokens & UI contracts: `knowledge-base/06-design-system-and-ui.md` + `DESIGN.md`
   - Gotchas, security checklist & commands: `knowledge-base/07-conventions-gotchas-testing.md`
   - Current state & next milestone (`Phase 7D`): `knowledge-base/08-current-state-and-roadmap.md`
2. **Never hallucinate stack or features:**
   - Plain ESM JavaScript (`.js`/`.jsx`) + Joi + `pg.Pool` raw SQL + Cloudinary + Clerk + React 19 + Tailwind v4 + native HTML5 Canvas2D.
   - Check `knowledge-base/02-tech-stack-and-anti-patterns.md` before suggesting any new dependency.
   - `/api/shares` and `/s/:token` (`SHR-01`) are **not built yet** (planned for Phase 7D).
3. **Verify before reporting done:**
   - Run relevant Vitest suites (`npm test -w <workspace> -- <file>` or `npm test`), `npm run lint`, `npm run build`, and `npm run kb:verify`.
   - Keep secrets (`CLERK_SECRET_KEY`, `CLOUDINARY_API_SECRET`, `.env`) strictly out of commits and responses.
   - See `AGENTS.md` for full protected-area and completion policies.
