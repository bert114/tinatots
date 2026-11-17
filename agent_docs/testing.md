# Testing

## Required Before Completion

- [ ] Relevant unit and API integration tests pass.
- [ ] Typecheck (`npm run typecheck`) and build (`npm run build`) pass across `packages/shared`, `apps/api`, and `apps/web`.
- [ ] User-visible changes are checked in a browser (`1280×800` desktop and `390×844` mobile viewports) when applicable.
- [ ] No tests were skipped or weakened without human approval.
- [ ] Evidence (commands run and actual output) is reported in the final response.

## Commands

*(All commands below are **planned / unverified** until Phase 1 scaffolding is completed.)*

- All unit & API tests: `SMS_PROVIDER_MODE=mock npm test`
- Single test file: `npx vitest run <path-to-test-file>`
- Database migration (test/local): `npm run db:migrate -w apps/api`
- Typecheck: `npm run typecheck`
- Lint/format: `npm run lint`
- Build: `npm run build`
- Browser/E2E check: `npx playwright test`

## What To Test

| Change type | Minimum check |
|-------------|---------------|
| Pure logic (Target-KB binary search, E.164 phone parsing, OTP cooldown/lockout math, Konva JSON serializer) | Vitest unit test |
| API & SQL flows (`pg.Pool` transactions, `5 GB` quota + pending reservation + overwrite delta, 30-day Trash purge, `share_links` PIN/expiry/revoke, EXIF GPS stripping) | Vitest + Supertest integration test |
| UI behavior (Photo Booth live filters, Konva drag/resize/rotate, emoji picker, side-by-side KB preview, gallery filters) | Browser viewport check (`1280×800` & `390×844`) + Playwright smoke test |
| Auth, 2FA, & route guards | Logged-out + `preAuthToken` `401` checks on `/api/photos`, `/api/albums`, `/api/exports`, `/api/shares` |

## Concrete User Flows To Verify

1. **2FA Registration & Login (`AUTH-01`–`AUTH-04`):** Register with E.164 phone → verify 6-digit OTP (via `MockConsoleProvider`) → test 60s resend cooldown and 5-failure 15-min lockout → test single-use backup code login.
2. **Upload, Quota & HEIC/Thumbnails (`IMG-01`–`IMG-04`, `SRCH-01`–`SRCH-03`):** Presign batch (`≤ 25` files, `≤ 20 MB`/file, `≤ 5 GB` quota including active `pending`) → complete upload (`heic-convert` + `sharp` thumbnail + EXIF parse) → filter by Capture vs. Upload date and metadata → soft-delete to Trash, restore, and permanently delete (verifying `storage_used_bytes` decrements).
3. **Albums (`ALB-01`–`ALB-04`):** Create album with custom event date & cover photo → test automatic cover fallback when cover photo is trashed → delete album (`album_only` vs. `with_photos_trash`).
4. **Photo Booth & Studio Editor (`BOOTH`, `EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`):** Capture with live filter → add PiP overlay, shape, text, and emoji on Konva stage → resize pixels/aspect preset → run Web Worker Target-KB compressor (`50/100/200/500 KB`) and assert output byte size is strictly `≤ Target KB` → save as Copy vs. Overwrite.
5. **Download & Privacy Share (`EXP`, `SHR`):** Stream multi-photo `.zip` export → create PIN-protected expiring `ShareLink` with `strip_exif = true` → verify downloaded/shared image contains zero GPS EXIF tags.

## AI Checks

*Not applicable — PhotoStudio does not include AI/LLM product features.*
