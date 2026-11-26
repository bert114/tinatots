# Tech Stack

Last verified: 2026-11-17 (Phase 1 commands verified locally; live PostgreSQL `db:migrate` pending `.env` `DATABASE_URL`; R2/SMS/Playwright not yet added)

## Stack

| Area | Choice | Notes |
|------|--------|-------|
| Frontend (`apps/client`) | React 19 + Vite + JavaScript (ESM/JSX) + `vite-plugin-pwa` | SPA/PWA with React Router, TanStack Query, `@clerk/react`, `react-konva`, Canvas/WebGL filters, `@jsquash/jpeg` & `@jsquash/webp` Web Worker, Zustand |
| Backend (`apps/server`) | Node.js 22+ LTS + Express.js + JavaScript (ESM) | Persistent server handling REST API, Joi validation, `@clerk/express`, `heic-convert` + `sharp` media pipeline, and streaming `archiver` `.zip` exports |
| Database | Render Managed PostgreSQL + `node-postgres` (`pg.Pool`) | Parameterized SQL (`$1, $2`), `withTransaction` helper, sequential `.sql` migrations (`001_init.sql`); **no Prisma** |
| Storage | Cloudinary Free Tier (`cloudinary-storage.js`) | Signed `POST` `multipart/form-data` direct browser uploads + CDN delivery URLs (`20 MB`/file, `25` batch, `5 GB`/user quota) |
| Auth & 2FA | Clerk (`@clerk/react` + `@clerk/express`) + JIT PostgreSQL `users` sync | Clerk manages login, SMS OTP MFA, backup codes, and `<UserButton />`; `requireClerkAuth` verifies JWTs and `ensureLocalUser` syncs `users.storage_used_bytes` / `storage_quota_bytes` |
| Styling | Tailwind CSS + `shadcn/ui` + Lucide icons | Responsive mobile/tablet/desktop layout meeting `WCAG 2.1 AA` |
| Deployment | Render (Singapore region) | `photostudio-client` Static Site (with `/api/*` proxy rewrite to server), `photostudio-server` Web Service, `photostudio-db` Postgres |

## Commands

- Setup: `npm install` *(verified)*
- Database migrate: `npm run db:migrate -w apps/server` *(runner unit-tested; live DB run requires `.env` `DATABASE_URL`)*
- Dev: `npm run dev` *(runs `apps/server` & `apps/client`; requires `VITE_CLERK_PUBLISHABLE_KEY` in `.env` for live Clerk UI)*
- Test: `npm test` *(verified — Vitest across `shared`, `server`, `client` with mocked Clerk helpers)*
- Lint/format: `npm run lint` *(verified — ESLint across `.js`/`.jsx`)*
- Build: `npm run build` *(verified — Vite PWA build for `apps/client`)*
- Browser/device check: `npx playwright test` *(planned — Playwright not installed yet)* or manual browser check at `http://localhost:5173` (`1280×800` desktop & `390×844` mobile)

## AI Runtime

*Not applicable — PhotoStudio has no product AI runtime (`aiScope: "none"`).*

## Important Patterns

- **Data fetching:** Relative `/api/...` requests via TanStack Query (`credentials: 'include'` + Clerk `Authorization: Bearer <token>`); proxied in dev via Vite `server.proxy` and in production via Render Static Site `/api/*` rewrite.
- **State management:** TanStack Query for server state; Clerk `useAuth` for auth session state; Zustand for Studio Editor layer stack, Undo/Redo snapshots, and batch upload progress.
- **Forms/validation:** Shared Joi schemas in `packages/shared` validated on Express boundaries and client API/form boundaries.
- **Error handling:** Centralized Express `errorHandler` returning structured `{ error: { code, message } }` JSON without leaking SQL or stack traces.
- **Logging/monitoring:** `pino` structured JSON logs with strict redaction of authorization headers, passwords, cookies, and share tokens/PINs; optional Sentry integration.
