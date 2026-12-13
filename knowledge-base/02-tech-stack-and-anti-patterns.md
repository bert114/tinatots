# 02 — Verified Tech Stack & Anti-Hallucination Trap List

> Every package listed below is verified directly against `package.json`, `packages/shared/package.json`, `apps/server/package.json`, and `apps/client/package.json`, and enforced mechanically by `npm run kb:verify`.

---

## 1. Runtime & Language Rules

- **Node.js:** `22` LTS (see `.github/workflows/ci-cd.yml`)
- **Language:** Plain JavaScript ESM (`"type": "module"`, `.js` / `.jsx`) across **all** workspaces — zero build-time type compiler.
- **Validation:** `joi` (`^18.3.2`) at API request/response, query/param, and env var boundaries.
- **CSS:** Tailwind CSS v4 via `@tailwindcss/vite` (`apps/client/src/index.css`).

---

## 2. Verified Installed Dependencies

<!-- kb:installed-packages:start -->
### `packages/shared` (`packages/shared/package.json`)
| Package | Version | Role |
| --- | --- | --- |
| `joi` | `^18.3.2` | Shared request/response DTO & constants validation schemas |

### `apps/server` (`apps/server/package.json`)
| Package | Version | Role |
| --- | --- | --- |
| `@photostudio/shared` | `*` | Local workspace constants, endpoints, and Joi schemas |
| `express` | `^5.1.0` | HTTP server & modular routing |
| `pg` | `^8.16.0` | PostgreSQL `pg.Pool` raw parameterized SQL + transactions |
| `@clerk/express` | `^2.1.91` | Clerk JWT middleware (`clerkMiddleware`, `getAuth`, `clerkClient`) |
| `joi` | `^18.3.2` | Boundary validation for env vars, params, query, and body |
| `sharp` | `^0.35.5` | `400px` WebP thumbnails, orientation normalize, EXIF GPS stripping |
| `heic-convert` | `^2.1.0` | Pure-JS HEIC/HEIF -> PNG fallback decode before `sharp` |
| `file-type` | `^22.3.0` | Server-side magic-byte MIME verification |
| `archiver` | `^8.0.0` | Streaming `.zip` export (`ZipArchive` ESM named export, `zlib level 1`) |
| `helmet` | `^8.1.0` | Security headers (`frameguard: deny`, `no-referrer`) |
| `cors` | `^2.8.5` | Origin whitelist (`APP_ORIGINS`, `credentials: true`) |
| `cookie-parser` | `^1.4.7` | Cookie parsing middleware |
| `dotenv` | `^16.4.7` | Loads root `.env` in `apps/server/src/config/env.js` |
| `pino` | `^9.7.0` | Structured JSON logger with secret redaction |
| `pino-http` | `^10.5.0` | Express request logging middleware |
| `@aws-sdk/client-s3` | `^3.1170.0` | **LEGACY UNUSED** — leftover from pre-Cloudinary migration; zero imports in `apps/server/src/` |
| `@aws-sdk/s3-request-presigner` | `^3.1170.0` | **LEGACY UNUSED** — leftover from pre-Cloudinary migration; zero imports in `apps/server/src/` |

### `apps/client` (`apps/client/package.json`)
| Package | Version | Role |
| --- | --- | --- |
| `@photostudio/shared` | `*` | Shared endpoints, constants, and Joi response schemas |
| `react` | `^19.1.0` | UI runtime |
| `react-dom` | `^19.1.0` | DOM renderer |
| `react-router` | `^8.5.1` | SPA routing (`/library`, `/albums/:albumId`, `/booth`, `/trash`, `/sign-in/*`) |
| `@clerk/react` | `^6.18.9` | Clerk auth views, `useAuth`, `<UserButton />` |
| `@tanstack/react-query` | `^5.76.0` | Server state caching, queries, mutations, invalidation |
| `axios` | `^1.21.1` | API client (`api-client.js`) & external multipart Cloudinary upload |
| `@mediapipe/tasks-vision` | `^1.4.0` | Optional local face landmark detection in a worker |
| `three` | `^0.187.0` | Optional GLB accessory rendering over the Booth camera |
| `lucide-react` | `^0.511.0` | UI icon set |
<!-- kb:installed-packages:end -->

### Key Tooling & DevDependencies
- **Root (`package.json`):** `eslint` (`^9.39.0`), `@eslint/js`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`, `concurrently`.
- **Client (`apps/client/package.json`):** `vite` (`^6.3.5`), `@vitejs/plugin-react`, `tailwindcss` (`^4.1.7`), `@tailwindcss/vite`, `vite-plugin-pwa` (`^0.21.2`), `vitest` (`^5.1.0`), `jsdom` (`^26.1.0`), `@testing-library/react`, `@testing-library/jest-dom`.
- **Server & Shared:** `vitest` (`^5.1.0`), `supertest` (`^7.1.0`).

---

<!-- kb:allow-banned-terms:start -->
## 3. DOES NOT USE — Hallucination Trap Table

Older blueprints (`docs/TechDesign-PhotoStudio-MVP.md`) mentioned libraries that were **never installed** or were **superseded**. **NEVER** import, configure, or cite these as active stack:

| Hallucinated / Superseded Item | Reality in PhotoStudio |
| --- | --- |
| **TypeScript** (`.ts`, `.tsx`, `tsc`, `tsconfig.json`) | **Not used.** Plain ESM `.js` / `.jsx` + Joi runtime schemas only. |
| **Prisma / Drizzle / Sequelize / TypeORM** | **Not used.** Raw parameterized SQL (`$1, $2`) via `pg.Pool` and `apps/server/src/db/migrations/001_init.sql`. |
| **`react-konva` / `konva`** | **Not installed.** Studio Editor (`StudioEditorModal.jsx`) and Meme Challenge (`meme-compositor.js`) render via native React + HTML5 Canvas2D. |
| **`zustand` / Redux / Jotai** | **Not installed.** Uses React local/lifted state + TanStack Query + Clerk `useAuth` + IndexedDB (`meme-deck-storage.js`). |
| **`shadcn/ui` / Radix primitives** | **Not installed.** Custom Cozy Kawaii Stationery Tailwind v4 components with custom focus-trap (`use-dialog-focus-trap.js`). |
| **`@jsquash/jpeg`, `@jsquash/webp`, `compress.worker.js`** | **Not installed.** `apps/client/src/lib/target-kb.js` runs iterative binary-search quality + `0.85x` downscale fallback via HTML5 `canvas.toBlob`. |
| **Cloudflare R2 (`R2_SECRET_ACCESS_KEY`, `r2-storage.js`)** | **Retired.** Active object storage is **Cloudinary Free Tier** (`cloudinary-storage.js`, `CLOUDINARY_*` env vars). |
| **`https://photostudio-server.onrender.com`** | **Wrong host.** Live Render production origin in `render.yaml` & `.env.example` is `https://tinatots.onrender.com`. |
| **`apps/server/src/routes/index.js`** | **Does not exist.** Express API router registry is `apps/server/src/modules/index.js`. |
| **`sharp().keepMetadata(false)`** | **Wrong API.** In `sharp` `0.35`, metadata is stripped by **omitting** `.keepMetadata()` (`apps/server/src/services/media/image-processor.js`). |
| **`express-rate-limit`** | **Not installed yet.** Planned for Phase 7D public `/api/shares/:token` PIN unlock endpoints. |
| **Playwright (`npx playwright test`)** | **Not installed yet.** All automated tests run via Vitest (`npm test`). |
<!-- kb:allow-banned-terms:end -->
