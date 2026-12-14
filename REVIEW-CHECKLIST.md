# PhotoStudio review checklist

Use the applicable sections during implementation and again before handoff.
See the [testing guide](agent_docs/testing.md) for commands and example flows.

## Scope and behavior

- [ ] The diff addresses the requested outcome, preserves unrelated work and respects [protected operations](workflow/agent-instructions.md).
- [ ] Verify the main user flow, a failure or cancellation path and recovery. Add a regression test for a fixed bug when practical.
- [ ] For UI changes, check desktop and mobile layouts, keyboard access, visible focus, labels, contrast and loading, empty and error states.
- [ ] No credentials, private images, environment files, personal logs or production exports appear in the diff or evidence.

## Identity, API and storage

- [ ] Validate inputs with Joi. Verify signed-out requests to protected endpoints return 401 and other users cannot read or change the owner's resources.
- [ ] Derive identity from Clerk through `requireClerkAuth` and `ensureLocalUser`. Preserve existing storage usage on synchronization.
- [ ] Parameterize SQL and use a transaction for related writes. Check rollback and numeric conversion of quota fields.
- [ ] Verify upload type by file bytes, enforce [shared limits](packages/shared/src/constants.js) and test both sides of the relevant boundary.
- [ ] Count active pending uploads and Trash toward quota, exclude thumbnails and charge only the edited-byte delta on overwrite.

## Photos and camera

- [ ] Verify HEIC/HEIF conversion, orientation, preservation of originals and GPS removal from default downloads and ZIP entries.
- [ ] Check canvas export with cross-origin media, output dimensions and actual file size for target-KB exports.
- [ ] Verify camera denial, retake and release on exit. Keep Classic Booth effects separate from Meme Challenge.
- [ ] For accessories, check Off, face loss, multiple faces, switching and unavailable tracking. Keep landmarks local and ensure ordinary capture still works.

## Evidence

- [ ] Run affected tests, lint and build. Run the full suite for cross-workspace changes and KB verification for documentation or contract changes.
- [ ] Review the final diff, fix scoped failures and rerun the affected checks.
- [ ] Update [project memory](MEMORY.md) and [knowledge base](knowledge-base/INDEX.md) where needed.
- [ ] Report results, warnings and gaps. Distinguish mocks, simulated cameras, physical devices and authenticated sessions.
