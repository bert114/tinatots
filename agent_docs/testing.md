# Testing

## Required Before Completion

- [ ] Relevant unit and server integration tests pass.
- [ ] Lint (`npm run lint`) and client build (`npm run build`) pass.
- [ ] User-visible changes are checked in a browser (`1280×800` desktop and `390×844` mobile viewports) when applicable.
- [ ] No tests were skipped or weakened without human approval.
- [ ] Evidence (commands run and actual output) is reported in the final response.

## Commands

- All unit & server tests: `npm test` *(verified)*
- Single test file: `npx vitest run <path-to-test-file>`
- Database migration (test/local): `npm run db:migrate -w apps/server` *(requires `.env` `DATABASE_URL`)*
- Lint/format: `npm run lint` *(verified)*
- Build: `npm run build` *(verified)*
- Browser/E2E check: `npx playwright test` *(planned — not yet configured)*

## What To Test

| Change type | Minimum check |
|-------------|---------------|
| Pure logic (Target-KB binary search, `mapUserRowToDto` BIGINT mapping, Konva JSON serializer) | Vitest unit test |
| API & SQL flows (`pg.Pool` transactions, Clerk JIT `ensureUser`, `5 GB` quota + pending reservation + overwrite delta, 30-day Trash purge, `share_links` PIN/expiry/revoke, EXIF GPS stripping) | Vitest + Supertest integration test |
| UI behavior (Clerk auth redirect/Dashboard, Photo Booth live filters, Konva drag/resize/rotate, emoji picker, side-by-side KB preview, gallery filters) | Browser viewport check (`1280×800` & `390×844`) + Playwright smoke test |
| Auth & route guards | Logged-out / missing Clerk session `401` checks on `/api/auth/me`, `/api/photos`, `/api/albums`, `/api/exports`, `/api/shares` |

## Concrete User Flows To Verify

1. **Clerk Auth & JIT Quota Sync (`AUTH-01`–`AUTH-04`):** Unauthenticated `/` redirects to Clerk `/sign-in` → sign in / complete Clerk SMS 2FA → `GET /api/auth/me` with Clerk Bearer JWT provisions PostgreSQL `users` row and renders `0 / 5.00 GB` quota bar → `<UserButton />` sign-out clears session (`401` on `/api/auth/me`).
2. **Upload, Quota & HEIC/Thumbnails (`IMG-01`–`IMG-04`, `SRCH-01`–`SRCH-03`):** Presign batch (`≤ 25` files, `≤ 20 MB`/file, `≤ 5 GB` quota including active `pending`) → complete upload (`heic-convert` + `sharp` thumbnail + EXIF parse) → filter by Capture vs. Upload date and metadata → soft-delete to Trash, restore, and permanently delete (verifying `storage_used_bytes` decrements).
3. **Albums (`ALB-01`–`ALB-04`):** Create album with custom event date & cover photo → test automatic cover fallback when cover photo is trashed → delete album (`album_only` vs. `with_photos_trash`).
4. **Photo Booth & Studio Editor (`BOOTH`, `EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`):** Capture with live filter → add PiP overlay, shape, text, and emoji on Konva stage → resize pixels/aspect preset → run Web Worker Target-KB compressor (`50/100/200/500 KB`) and assert output byte size is strictly `≤ Target KB` → save as Copy vs. Overwrite.
5. **Download & Privacy Share (`EXP`, `SHR`):** Stream multi-photo `.zip` export → create PIN-protected expiring `ShareLink` with `strip_exif = true` → verify downloaded/shared image contains zero GPS EXIF tags.

## AI Checks

*Not applicable — PhotoStudio does not include AI/LLM product features.*
