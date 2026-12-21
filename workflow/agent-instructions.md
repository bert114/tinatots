> All paths in these instructions are relative to the repository root.

# AGENTS.md — PhotoStudio

## Execution Modes (Read First)

**Current preference until the user explicitly opts back in** — Use the active IDE agent in Standard
Execution Mode for all tasks, including UI design and refinement. The design loop is paused.
Skip Isolated Creative Direction Mode and the sections from Design Workflow through
Workflow Resumption below. Do not require context packages, separate model handoffs or scheduled
refinement cycles. Follow DESIGN.md and verify the affected behavior directly.

### Standard Execution Mode (Default)

Used for context preparation, research, planning,
implementation, testing, debugging, and visual refinement.

- Tools, subagents, and file searches are permitted.
- Read only relevant files and dependencies.
- Preserve the locked target scope.
- Follow the Knowledge Base and Critical Guardrails.
- Continue through implementation and verification.

### Isolated Creative Direction Mode

Applies ONLY to a dedicated creative direction invocation,
normally performed by Claude Opus.

- Use only the supplied context package and screenshots.
- Do not invoke tools or subagents.
- Do not search or explore the codebase.
- Do not write implementation code.
- Do not independently repeat completed research.
- Return one complete creative direction document.
- If required attachments are missing, report the
  missing inputs and stop.

The Knowledge Base reading requirement does not apply
during Isolated Creative Direction Mode.

These restrictions must NEVER be applied to context
preparation, implementation, testing, or refinement.

## Knowledge Base (Read First — Zero-Hallucination Rule)

In Standard Execution Mode, start at
`knowledge-base/INDEX.md` and read ONLY the files
relevant to your task:

- Product scope & Built vs. Planned status:
  `knowledge-base/01-project-overview.md`
- Verified installed packages & DOES NOT USE trap list:
  `knowledge-base/02-tech-stack-and-anti-patterns.md`
- File map, Express DI, client routes & Render proxy:
  `knowledge-base/03-architecture-and-file-map.md`
- 22 live REST endpoints, Joi schemas & Axios facade:
  `knowledge-base/04-api-and-shared-contracts.md`
- PostgreSQL schema, quota math, Cloudinary,
  HEIC/sharp & env vars:
  `knowledge-base/05-database-and-storage.md`
- Cozy Kawaii Stationery design tokens,
  WCAG AA contrast & UI contracts:
  `knowledge-base/06-design-system-and-ui.md`
  + `DESIGN.md`
- Conventions, gotchas, security checklist & testing:
  `knowledge-base/07-conventions-gotchas-testing.md`
- Active sprint status, blockers & next milestone:
  `knowledge-base/08-current-state-and-roadmap.md`
  + `MEMORY.md`

Precedence:
Live source code > knowledge-base/ >
DESIGN.md & docs/PRD-PhotoStudio-MVP.md.

Never assume a library, route, or column exists
without verifying it in the knowledge base or code.

## Commands

- `npm run dev` — Runs Express (port 4000) and
  Vite (port 5173). Requires
  VITE_CLERK_PUBLISHABLE_KEY for live Clerk UI.

- `npm test` — Runs Vitest unit, RTL, and Supertest
  suites without live Clerk or PostgreSQL calls.

- `npm run lint` — Runs ESLint 9 across workspaces.

- `npm run build` — Builds the production Vite PWA
  at apps/client/dist.

- `npm run kb:verify` — Verifies knowledge base parity
  against live source, packages, endpoints, SQL
  tables, environment examples, and stale claims.

- `npm run db:migrate -w apps/server` — Runs
  idempotent SQL migrations via pg.Pool.
  Requires a reachable DATABASE_URL.

## Critical Guardrails

See knowledge-base/07-conventions-gotchas-testing.md
for complete details.

- Plain ESM JavaScript + Joi + pg.Pool raw SQL only.
  No TypeScript or ORM.

- Always use $1, $2 placeholders and
  withTransaction(client => ...) for multi-statement
  mutations.

- Native HTML5 Canvas2D + Tailwind v4.
  Preserve Studio Editor and Photo Booth Meme
  Challenge architecture, TanStack Query, and custom
  Cozy Kawaii Stationery components.

- Cast users.storage_used_bytes and
  users.storage_quota_bytes using Number(...) in DTOs.

- Include active 15-minute pending uploads in the
  5 GB quota.

- Update overwrite quota by delta:
  newEditedBytes - oldPhoto.edited_bytes.

- Exclude thumbnails from quota.

- Decode HEIC/HEIF via heic-convert before sharp.

- Omit .keepMetadata() on sharp to strip EXIF/GPS.

- Set img.crossOrigin = "anonymous" for Cloudinary
  canvas loads.

- Stream batch ZIP sequentially through archiver
  using zlib level 1.

- Preserve Cloudinary Free Tier storage architecture.

- In render.yaml, keep
  /api/* -> https://tinatots.onrender.com/api/:splat
  before /* -> /index.html.

- Preserve Clerk Auth and JIT users synchronization.

- Always read getAuth(req).userId through
  requireClerkAuth and ensureLocalUser.

- Never store password_hash or trust client userId.

## Protected Areas

Keep secrets, .env files, private logs, and production
data out of commits and unapproved transmissions.

Preserve unrelated working-tree changes.

Within the requested scope, continue through local
implementation, affected checks, and fixes without
repeated approval.

Require user authorization before:

- Live Clerk production setting changes.
- Live Cloudinary mutations.
- Render deployments.
- Production database migrations.
- Destructive data operations.
- Access changes.

## Done Means

- Complete the requested behavior.
- Run affected tests, lint, and build checks.
- Run npm run kb:verify when architecture, packages,
  routes, schema, or documentation changes.
- Fix failures caused by the implementation.
- Update knowledge-base/ and MEMORY.md after
  meaningful milestones.
- Report actual checks and concrete blockers honestly.

## Design Workflow (paused)

Only when the user explicitly requests the design loop, follow `workflow/design-loop.md`.

Reuse the global DESIGN.md and existing design system.

Keep a separate context package for each target:

    context/<target>/
        TARGET.yaml
        CONTEXT.md
        OPUS_PROMPT.md
        DIRECTION.md
        PLAN.md
        CRITIQUE.md
        screenshots/

### Phase 1 — Target Locking and Context Preparation

Preferred model: Gemini Neon

- Identify the requested page or component.
- Discover relevant files and dependencies.
- Create an explicit editable file list.
- Preserve unrelated pages and shared functionality.
- Research relevant design references.
- Capture baseline screenshots.
- Extract relevant design tokens and UI contracts.
- Create TARGET.yaml, CONTEXT.md, and OPUS_PROMPT.md.

Tools, browser automation, and file searches are allowed.

The prepared context must be self-contained.

Do not invoke Opus until all required inputs are ready.

### Phase 2 — Creative Direction

Preferred model: Claude Opus

- Use Isolated Creative Direction Mode.
- Maximum one dedicated invocation per design task.
- Supply only the prepared context, prompt, and
  relevant screenshots.
- Do not provide unnecessary conversation history
  or unrestricted repository access.
- Save the creative direction as DIRECTION.md.

If automatic model routing is unavailable, stop at
the handoff and provide instructions for manual execution.

Do not generate speculative direction when required
context or screenshots are missing.

### Phase 3 — Validation and Implementation

Preferred model: Gemini Neon

- Validate DIRECTION.md against CONTEXT.md,
  DESIGN.md, source code, and locked scope.
- Resolve conflicts with existing product contracts.
- Preserve confirmed functionality.
- Create PLAN.md.
- Proceed directly to implementation.
- Do not stop after producing the plan.

Tools, subagents, and relevant file searches are allowed.

### Phase 4 — Visual Feedback Loop

Preferred model: Gemini Neon

Automatically execute:

1. Render the application.
2. Capture current screenshots.
3. Critique the rendered interface against DIRECTION.md.
4. Identify actionable design and usability issues.
5. Refine the implementation if needed.
6. Capture new screenshots and verify improvements.

Maximum refinement cycles: 3.

Use scripted workflow control when supported.

Stop early if all acceptance criteria pass.

Do not request approval between ordinary refinement
cycles within the locked scope.

Never invoke Claude Opus during this loop without
explicit user approval.

Label source-derived previews, simulated camera
captures, and authenticated browser captures accurately.

Do not claim visual verification without actual
screenshot evidence.

### Phase 5 — Final Verification

- Inspect the final rendered interface.
- Verify responsive layouts.
- Verify accessibility and interaction states.
- Run affected tests, lint, and build checks.
- Check for regressions outside the locked target.
- Update project documentation where appropriate.
- Report completed cycles, evidence, and remaining issues.

Stop when acceptance criteria pass, the refinement
limit is reached, or a genuine blocker prevents progress.

## Targeted Refinement Workflow (paused)

For small changes to an already completed design:

- Reuse the existing CONTEXT.md and DIRECTION.md.
- Lock the scope to the affected component.
- Do not restart the full design workflow.
- Do not repeat research unnecessarily.
- Use Gemini exclusively unless requested otherwise.
- Implement, capture, critique, and refine.
- Maximum two refinement cycles.
- Update the relevant design direction if necessary.

## Context and Token Budget

### General Rules

- Load only relevant files.
- Reuse previously prepared context.
- Avoid unnecessary repository-wide exploration.
- Avoid repeating completed research.
- Keep outputs concise and actionable.
- Preserve completed design decisions.

### Opus Budget

- Maximum one Opus invocation per full design task.
- Reserve Opus for creative direction.
- Never use Opus for routine file exploration,
  implementation, testing, or refinement.
- Require user approval for additional invocations.

### Gemini Budget

- Tools and file searches are permitted within scope.
- Reuse existing plans, context, and creative direction.
- Do not repeat completed workflow stages unnecessarily.
- Use fresh screenshot evidence for every refinement.

## Workflow Resumption (paused)

When resuming a previously started design workflow:

- Detect existing context and direction files.
- Identify the last completed phase.
- Continue from the next incomplete phase.
- Do not restart completed phases unnecessarily.
- Do not invoke Opus again if DIRECTION.md exists.
- Validate existing artifacts before using them.
- Continue automatically through implementation
  and verification when authorized.
