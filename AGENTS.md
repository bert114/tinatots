# PhotoStudio instructions for Codex

Use the active IDE agent directly for planning, implementation, UI work and verification.
The design loop is paused until the user explicitly requests it. Do not start or resume
the loop or prepare mandatory handoff packages. Model selection within the active IDE
follows the user's global context and routing rules; do not start a separate model handoff.
Keep normal tests, UI checks and fixes in scope.

Read the [full project instructions](workflow/agent-instructions.md) for guardrails,
protected operations and completion criteria.

## Start here

In Standard Execution Mode, start with the [knowledge base index](knowledge-base/INDEX.md).
Read [project memory](MEMORY.md) for the current handoff and only the guides relevant to the task.

| Question | Read |
| --- | --- |
| Who uses the product and what has shipped? | [Project brief](agent_docs/project_brief.md) and [approved PRD](docs/PRD-PhotoStudio-MVP.md) |
| Where does the change belong? | [Tech stack](agent_docs/tech_stack.md) and [historical Tech Design](docs/TechDesign-PhotoStudio-MVP.md) |
| How should the interface behave? | [Design system](DESIGN.md) and [UI contracts](knowledge-base/06-design-system-and-ui.md) |
| How do I verify and hand off work? | [Testing guide](agent_docs/testing.md) and [review checklist](REVIEW-CHECKLIST.md) |

For current behavior, trust live code and configuration first, then the knowledge base,
then DESIGN.md and the PRD. Check historical Tech Design choices against current source.
Confirm packages, routes, schemas and feature status before relying on them.

## Working rules

- Keep the requested scope and preserve unrelated changes. Resume existing work from its last verified state.
- Use plain ESM JavaScript, Joi and parameterized SQL through `pg.Pool`. Use `withTransaction` for multi-statement mutations.
- Preserve Clerk authentication and local user synchronization, TanStack Query, Canvas2D, the existing Booth modes and Cloudinary Free Tier storage.
- Follow the full instructions for ownership, quota accounting, media privacy and Render proxy order.
- Keep secrets, environment files, private logs and production data out of commits and unapproved transmissions.
- Obtain authorization before changing live Clerk production settings, mutating live Cloudinary data, deploying to Render, migrating production databases, performing destructive data operations or changing access.
- Continue authorized local implementation, verification and fixes without repeated approval. Respect explicit review or approval checkpoints.

## Finish the task

From the repository root, use `npm run dev` for local development. Run affected tests,
`npm run lint` and `npm run build`. Use `npm test` for the full suite. Run `npm run kb:verify`
after documentation, architecture, dependency, route, schema or environment changes.

Review the diff using the [checklist](REVIEW-CHECKLIST.md). Update the relevant knowledge base
pages and [MEMORY.md](MEMORY.md) at meaningful milestones. Report changes, checks actually run,
remaining failures and any unverified behavior.
