# 07 — Conventions, Gotchas, Security Checklist & Testing Playbook

> This chapter contains the detailed conventions, security checks and commands behind the [review checklist](../REVIEW-CHECKLIST.md) and [testing guide](../agent_docs/testing.md).

---

## 1. Code Conventions

- **ESM JavaScript only:** `.js` for utilities/server/shared, `.jsx` for React components; zero TypeScript.
- **Naming:** `kebab-case.js` for modules/routes/services/libs, `PascalCase.jsx` for React components, `snake_case` in PostgreSQL mapped to `camelCase` in JSON DTOs, `UPPER_SNAKE_CASE` for env vars and exported constants.
- **ESLint 9 Flat Config (`eslint.config.js`):** Enforces `no-unused-vars` (`^_` ignore pattern), React 19 `jsx-runtime`, `react-hooks`, and `react-refresh`. Node globals apply to `packages/shared`, `apps/server`, `scripts/`, and `eslint.config.js`.
- **Dependency Injection (Server):** Add new server services/repos to `app.locals.deps` inside `apps/server/src/app.js` so Supertest integration tests run offline without external Clerk, Cloudinary, or PostgreSQL calls.

---

## 2. 11 High-Risk Gotchas (Read Before Editing)

1. **No ORM (`pg.Pool` only):** Always use `$1, $2` parameterized placeholders and `withTransaction(client => ...)` for multi-statement mutations — never string interpolation.
2. **`BIGINT` comes back as strings from `pg`:** Always cast `users.storage_used_bytes` and `users.storage_quota_bytes` via `Number(...)` in DTO mappers.
3. **Quota math (Pending + Overwrite):** `presign-batch` must count active `pending` rows (`15 min` TTL); `overwrite` saves update quota by `newEditedBytes - oldPhoto.edited_bytes`; thumbnails are excluded.
4. **`sharp` lacks `libheif`:** Decode `image/heic` / `image/heif` via `heic-convert` to PNG before passing to `sharp`.
5. **`sharp` EXIF stripping:** Omit `.keepMetadata()` (with `.rotate()`) to strip EXIF/IPTC/GPS metadata cleanly.
6. **Cloudinary Canvas CORS tainting:** Every client `<img>` / `new Image()` drawn to `<canvas>` from Cloudinary URLs MUST set `crossOrigin = "anonymous"` or `toBlob()` throws a security error.
7. **Streaming `.zip` memory safety:** Stream Cloudinary objects sequentially (`concurrency 1–2`, `zlib level 1`) into `archiver` — never buffer full batches in RAM.
8. **Render same-origin `/api/*` proxy:** Keep `/api/* -> https://tinatots.onrender.com/api/:splat` ordered **before** `/* -> /index.html` in `render.yaml`.
9. **Clerk Auth & JIT `users` sync:** Always read `getAuth(req).userId` from `requireClerkAuth` + `ensureLocalUser` — never trust client `userId`.
10. **JSDOM testing caveats:** JSDOM defaults `window.innerWidth = 1024` (tests exercising the mobile `<lg` `#meme-deck-drawer` must set `window.innerWidth = 390` temporarily), and `MemeChallenge.test.jsx` mocks `window.matchMedia` to `{ matches: true }` for reduced-motion roulette.
11. **Windows PowerShell 5.1 & Workspace Vitest:** Use `;` instead of `&&` in PowerShell 5.1, and always invoke targeted client tests via `npm test -w apps/client -- <file>` (never bare `npx vitest` from repo root).

---

## 3. Verified Commands

| Task | Exact Command | Notes |
| --- | --- | --- |
| Start local dev servers | `npm run dev` | Express `:4000` + Vite `:5173` (needs `VITE_CLERK_PUBLISHABLE_KEY` in `.env` for live Clerk UI) |
| Run SQL migrations | `npm run db:migrate -w apps/server` | Idempotent; requires reachable PostgreSQL `DATABASE_URL` |
| Run all tests | `npm test` | Vitest across `packages/shared`, `apps/server`, `apps/client` (no live DB/Clerk required) |
| Targeted workspace test | `npm test -w apps/client -- src/components/booth/MemeChallenge.test.jsx` | Fastest feedback loop |
| Lint entire repo | `npm run lint` | `eslint .` |
| Build client PWA | `npm run build` | `vite build` + Workbox SW in `apps/client/dist` |
| Verify Knowledge Base | `npm run kb:verify` | `node scripts/verify-kb.mjs` (runs in CI) |

---

## 4. Security & Pre-Merge Review Checklist

- [ ] Diff is strictly scoped; no secrets (`CLERK_SECRET_KEY`, `CLOUDINARY_API_SECRET`, `.env`) or private logs exposed.
- [ ] All request bodies, query params (`req.validatedQuery`), URL params, and env vars validated via **Joi**.
- [ ] All SQL uses `$1, $2` parameterized `pg.Pool` queries; multi-table/quota mutations wrapped in `withTransaction`.
- [ ] Protected routes (`/api/auth/me`, `/api/photos`, `/api/albums`, `/api/exports`) tested logged-out (`401`).
- [ ] Upload limits enforced server-side (`file-type` magic bytes, `<= 20 MB`/file, `<= 25`/batch, `5 GB` quota with pending/overwrite math).
- [ ] `stripExif = true` default verified on downloads and streaming `.zip` exports.
- [ ] `npm run lint`, `npm run kb:verify`, relevant `npm test` suites, and `npm run build` pass (with exact output reported).
- [ ] Any architectural, package, route, table, or env var change is reflected in `knowledge-base/`.

---

## 5. Known Pre-Existing Issues

- **Local `db:migrate` auth:** Fails against local `localhost:5432` unless `.env` contains valid PostgreSQL credentials (CI tests idempotent migrations against Postgres 17 cleanly).
- **`npm audit` dev-only advisories:** `workbox-build` transitive `glob`/`minimatch` reports moderate dev-only advisories; production dependencies (`npm audit --omit=dev`) have 0 vulnerabilities.
- **Flaky test race:** `apps/client/src/components/albums/AlbumsView.test.jsx` (`fresh.jpg`) occasionally races when the full client suite runs concurrently; unrelated to Photo Booth/Gallery changes.
- **Host browser inspection:** Automated Chrome DevTools checks require `chrome://inspect/#remote-debugging` (`DevToolsActivePort`) enabled on the host and an active Clerk login session.
