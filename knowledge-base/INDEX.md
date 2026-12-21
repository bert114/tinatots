# PhotoStudio Knowledge Base — Single Source of Truth

> **Every AI coding agent and chat assistant MUST start here.** This directory is the mechanically verified, code-synced knowledge base for PhotoStudio (`npm run kb:verify` enforces accuracy in CI).

---

## 1. Ground-Truth Hierarchy (Zero-Hallucination Policy)

When sources disagree, follow this strict precedence order:

1. **Live Source Code & Configs** (`packages/shared/src`, `apps/server/src`, `apps/client/src`, `package.json`, `001_init.sql`, `render.yaml`, `.env.example`)
2. **`knowledge-base/*.md`** (this folder — verified against code by `scripts/verify-kb.mjs`)
3. **`DESIGN.md` & `docs/PRD-PhotoStudio-MVP.md`** (binding visual palette & approved MVP requirements)
4. **`docs/TechDesign-PhotoStudio-MVP.md`** (historical Nov 17 blueprint — some storage/canvas details were superseded during implementation; check `02-tech-stack-and-anti-patterns.md` first)

### Non-Negotiable Anti-Hallucination Rules

1. **Never assume a library is installed** without checking `knowledge-base/02-tech-stack-and-anti-patterns.md` or `package.json`.
2. **Never invent file paths, API endpoints, DB columns, or env vars.** Verify them in `03`, `04`, or `05` (or read the target source file directly).
3. **Never confuse planned features with built features.** Check the Built vs. Planned matrix in `01-project-overview.md` before assuming an endpoint or view exists (for example, `share_links` SQL table exists, but `/api/shares` and `/s/:token` are **not built yet**).
4. **Keep the Knowledge Base synced:** Whenever you add/remove packages, routes, DB tables, env vars, major UI contracts, or complete a phase, update the matching `knowledge-base/` doc and run `npm run kb:verify`.

---

## 2. Task-Based Reading Router (Read ONLY What You Need)

| If your task touches… | Read first |
| --- | --- |
| **Quick orientation / Web AI chat paste** | [AI-BOOTSTRAP.md](AI-BOOTSTRAP.md) |
| **Product scope, personas, built vs. planned features** | [01-project-overview.md](01-project-overview.md) |
| **Packages, stack versions, "DOES NOT USE" trap list** | [02-tech-stack-and-anti-patterns.md](02-tech-stack-and-anti-patterns.md) |
| **File map, Express DI, client routes, Vite/Render proxy** | [03-architecture-and-file-map.md](03-architecture-and-file-map.md) |
| **REST endpoints, Joi schemas, Axios client API** | [04-api-and-shared-contracts.md](04-api-and-shared-contracts.md) |
| **PostgreSQL tables, quota math, Cloudinary, HEIC/sharp, env vars** | [05-database-and-storage.md](05-database-and-storage.md) |
| **Cozy Kawaii Stationery UI, WCAG contrast, view contracts** | [06-design-system-and-ui.md](06-design-system-and-ui.md) + [DESIGN.md](../DESIGN.md) |
| **Conventions, gotchas, security checklist, test/build commands** | [07-conventions-gotchas-testing.md](07-conventions-gotchas-testing.md) |
| **Current sprint state, blockers, next milestone (`Phase 7D`)** | [08-current-state-and-roadmap.md](08-current-state-and-roadmap.md) |
| **Why past architecture choices were made (ADRs)** | [decisions/ADR-LOG.md](decisions/ADR-LOG.md) |

---

## 3. Universal AI Discovery Map

Codex starts at [AGENTS.md](../AGENTS.md). For the current handoff, read [MEMORY.md](../MEMORY.md).
Personal context compression and model routing apply through the user's global Codex and Antigravity rules; project rules here retain priority.
The [project brief](../agent_docs/project_brief.md), [tech stack](../agent_docs/tech_stack.md),
[testing guide](../agent_docs/testing.md) and [review checklist](../REVIEW-CHECKLIST.md)
summarize common tasks. Keep detailed contracts and feature status in the numbered chapters above.

All major AI assistants automatically load this knowledge base through thin root router files:

| AI Tool / Platform | Auto-Loaded Entrypoint |
| --- | --- |
| Antigravity / Codex / OpenCode / Windsurf | [AGENTS.md](../AGENTS.md) |
| Gemini CLI / Antigravity | [GEMINI.md](../GEMINI.md) |
| Claude Code | [CLAUDE.md](../CLAUDE.md) |
| Cursor | [.cursor/rules/photostudio.mdc](../.cursor/rules/photostudio.mdc) |
| GitHub Copilot | [.github/copilot-instructions.md](../.github/copilot-instructions.md) |
| ChatGPT / Claude.ai / Gemini Web | Paste [AI-BOOTSTRAP.md](AI-BOOTSTRAP.md) |

---

## 4. Verification Command

```bash
npm run kb:verify
```

Runs `scripts/verify-kb.mjs` to validate required KB/router files, repo file paths, `package.json` dependencies, live API routes, SQL tables, `.env.example` keys, and zero banned stale terms. Also runs automatically in `.github/workflows/ci-cd.yml`.
