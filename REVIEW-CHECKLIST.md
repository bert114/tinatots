# Review Checklist

Do not mark work complete until the relevant checks pass.

## Basic Checks

- [ ] Diff is focused on the requested task.
- [ ] No unrelated files were rewritten.
- [ ] No secrets, tokens (`CLERK_SECRET_KEY`, `R2_SECRET_ACCESS_KEY`), private logs, or production exports were exposed.
- [ ] Protected actions, if taken, were covered by the user's authorization as defined in `AGENTS.md`.
- [ ] Lint, tests, and build passed or failures are explained.
- [ ] UI changes were checked in desktop (`1280×800`) and mobile (`390×844`) viewports when applicable.

## Security & PhotoStudio Domain Checks

- [ ] Dependencies audited (`npm audit` or equivalent) — no unaddressed high-severity findings.
- [ ] All user input is validated and sanitized at the boundary with Joi (forms, API payloads, URL params).
- [ ] All SQL queries use parameterized `$1, $2` placeholders via `pg.Pool` (zero string interpolation); multi-step quota/photo writes use `withTransaction`.
- [ ] Auth-protected routes (`/api/auth/me`, `/api/photos`, `/api/albums`, `/api/exports`, `/api/shares`) were tested while logged out / without a Clerk session (must return `401`).
- [ ] Local `users` quota provisioning (`ensureLocalUser`) uses `getAuth(req).userId` from Clerk JWT verification and preserves `storage_used_bytes`.
- [ ] Upload & storage safeguards enforced: magic-byte verification (`file-type`), `≤ 20 MB`/file, `≤ 25` files/batch, and `5 GB` user quota accounting (including active `pending` uploads and accurate overwrite byte deltas; excluding thumbnails).
- [ ] Privacy & export checks: `strip_exif = true` verified to remove all GPS/location EXIF metadata via `sharp`; `share_links` enforces PIN, expiration, revocation, and `allow_download` server-side.
- [ ] Rate limiting (`express-rate-limit`) active on public share-link PIN unlock endpoints.

## AI Checks

*Not applicable — PhotoStudio has no AI/LLM product features, MCP servers, or user-facing model calls in MVP.*

## Final Evidence

The final response should include:

- Files changed
- Commands run
- Test/build/browser results
- Remaining risks or open items
