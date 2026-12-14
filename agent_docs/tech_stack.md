# PhotoStudio tech stack

Use Node.js 22 and npm workspaces from the repository root. Run `npm ci` for a clean checkout
and `npm run dev` to start Express on port 4000 and Vite on port 5173. Use
[.env.example](../.env.example) for configuration names. The live sign-in UI needs
`VITE_CLERK_PUBLISHABLE_KEY`. Never put server secrets in client variables.

## Where to work

| Area | Starting point | Conventions |
| --- | --- | --- |
| Shared contracts | [Shared exports](../packages/shared/src/index.js) | Joi schemas, API paths and limits shared by client and server. |
| Client | [React routes](../apps/client/src/App.jsx) and [API facade](../apps/client/src/lib/api.js) | React, Vite PWA, React Router, TanStack Query, Axios and Tailwind v4. Reuse [design tokens](../DESIGN.md). |
| Server | [Express app](../apps/server/src/app.js) and [module router](../apps/server/src/modules/index.js) | Inject services through `app.locals.deps`. Validate requests and scope access to the authenticated local user. |
| Database | [PostgreSQL pool](../apps/server/src/db/pool.js) and [migrations](../apps/server/src/db/migrations) | Use raw SQL with positional parameters. Group related writes with `withTransaction`. Convert quota values with `Number` in response objects. |
| Hosting | [Render config](../render.yaml) | Preserve the API rewrite before the SPA fallback. |

Use plain ESM JavaScript throughout. Follow the [API contracts](../knowledge-base/04-api-and-shared-contracts.md)
when changing an endpoint, including the shared schema, server handler and client caller.

## Photo processing

- Cloudinary stores media. Decode HEIC/HEIF with `heic-convert` before `sharp`. Strip metadata on default exports and stream ZIP entries sequentially through `archiver`.
- Use Canvas2D for Studio Editor and Booth output. Set `crossOrigin = "anonymous"` before setting a Cloudinary image source for canvas use.
- Classic Booth optionally runs MediaPipe face tracking in a worker and renders local GLB accessories with Three.js. The [runtime sync script](../scripts/sync-accessory-runtime.mjs) runs before development and build.

The [Tech Design](../docs/TechDesign-PhotoStudio-MVP.md) records the original blueprint.
Check the [package inventory](../knowledge-base/02-tech-stack-and-anti-patterns.md),
[file map](../knowledge-base/03-architecture-and-file-map.md) and
[storage rules](../knowledge-base/05-database-and-storage.md) against live source before changing architecture.
