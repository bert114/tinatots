# Tech Stack

Last verified: Unverified (planned stack from `docs/TechDesign-PhotoStudio-MVP.md`; commands not yet executed)

## Stack

| Area | Choice | Notes |
|------|--------|-------|
| Frontend (`apps/web`) | React 19 + Vite + TypeScript + `vite-plugin-pwa` | SPA/PWA with React Router v7, TanStack Query, `react-konva`, Canvas/WebGL filters, `@jsquash/jpeg` & `@jsquash/webp` Web Worker, Zustand |
| Backend (`apps/api`) | Node.js 22 LTS + Express.js + TypeScript | Persistent server handling REST API, `SmsService`, `heic-convert` + `sharp` media pipeline, and streaming `archiver` `.zip` exports |
| Database | Render Managed PostgreSQL + `node-postgres` (`pg.Pool`) | Parameterized SQL (`$1, $2`), `withTransaction` helper, sequential `.sql` migrations (`001_init.sql`); **no Prisma** |
| Storage | Cloudflare R2 (`@aws-sdk/client-s3`) | Private bucket with CORS policy + presigned `PUT`/`GET` URLs (`20 MB`/file, `25` batch, `5 GB`/user quota) |
| Auth & 2FA | Custom HTTP-only sessions + `argon2` (`Argon2id`) + `HMAC-SHA256` OTPs | `SmsService` routes `+63` to Semaphore (with optional `SEMAPHORE_SENDER_NAME` fallback) and global E.164 to Twilio (`MockConsoleProvider` in dev/CI) |
| Styling | Tailwind CSS + `shadcn/ui` + Lucide icons | Responsive mobile/tablet/desktop layout meeting `WCAG 2.1 AA` |
| Deployment | Render (Singapore region) | `photostudio-web` Static Site (with `/api/*` proxy rewrite to API for `SameSite=Lax` cookies), `photostudio-api` Web Service, `photostudio-db` Postgres |

## Commands

*(All commands below are **planned / unverified** until the monorepo is scaffolded in Phase 1.)*

- Setup: `npm install`
- Database migrate: `npm run db:migrate -w apps/api`
- Dev: `SMS_PROVIDER_MODE=mock npm run dev`
- Test: `SMS_PROVIDER_MODE=mock npm test`
- Typecheck: `npm run typecheck`
- Lint/format: `npm run lint`
- Build: `npm run build`
- Browser/device check: `npx playwright test` (or manual check at `http://localhost:5173` in `1280×800` desktop and `390×844` mobile viewports)

## AI Runtime

*Not applicable — PhotoStudio has no product AI runtime (`aiScope: "none"`).*

## Important Patterns

- **Data fetching:** Relative `/api/...` requests via TanStack Query (`credentials: 'include'`); proxied in dev via Vite `server.proxy` and in production via Render Static Site `/api/*` rewrite.
- **State management:** TanStack Query for server state; Zustand for Studio Editor layer stack, Undo/Redo snapshots, and batch upload progress.
- **Forms/validation:** Shared Zod schemas in `packages/shared` validated on both client forms and Express request middleware (`validateRequest`).
- **Error handling:** Centralized Express `errorHandler` returning structured `{ error: { code, message } }` JSON without leaking SQL or stack traces.
- **Logging/monitoring:** `pino` structured JSON logs with strict redaction of passwords, OTP codes, cookies, phone numbers (mask last 4 digits), and share tokens/PINs; optional Sentry integration.
