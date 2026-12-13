# AGENTS.md — PhotoStudio

Read [workflow/agent-instructions.md](workflow/agent-instructions.md) before starting work. It contains the complete, binding execution modes, guardrails, protected areas, completion criteria, design workflow, model budgets, and resumption instructions. All paths are relative to the repository root.

## Knowledge base

In Standard Execution Mode, start at [knowledge-base/INDEX.md](knowledge-base/INDEX.md) and read only the relevant linked files. Isolated Creative Direction Mode uses only the supplied context package and screenshots, as specified in the full instructions.

Live source code takes precedence over the knowledge base, then DESIGN.md and the PRD. The Tech Design is a historical blueprint. Verify packages, routes, columns, and feature status before using them.

## Working rules

- Preserve the locked scope and unrelated working-tree changes.
- Use plain ESM JavaScript, Joi, and parameterized raw SQL through pg.Pool.
- Preserve Canvas2D, TanStack Query, Clerk authentication and JIT synchronization, and Cloudinary Free Tier storage.
- Follow all quota, transaction, media privacy, and proxy guardrails in the full instructions.
- Keep secrets, environment files, private logs, and production data out of commits and unapproved transmissions.
- Continue authorized implementation, affected checks, and scoped fixes without repeated approval.
- Require authorization for production Clerk changes, live Cloudinary mutations, Render deployment, production migrations, destructive data operations, and access changes.

## Commands and completion

- **npm run dev** starts Express on port 4000 and Vite on port 5173. Live Clerk UI needs VITE_CLERK_PUBLISHABLE_KEY.
- **npm test** runs shared, server, and client tests without live Clerk or PostgreSQL calls.
- **npm run lint** runs ESLint across workspaces.
- **npm run build** builds the client PWA.
- **npm run kb:verify** checks knowledge base parity.
- **npm run db:migrate -w apps/server** requires a reachable database. Production migrations need authorization.
- Complete requested behavior, run affected tests, lint and build, fix scoped failures, and update project documentation after meaningful milestones. Report actual evidence and blockers.
