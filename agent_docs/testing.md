# Testing PhotoStudio

Run commands from the repository root. Start with the smallest suite that exercises the change.
The workspace tests use Vitest and can run without live Clerk, PostgreSQL or Cloudinary access.

| Check | Command |
| --- | --- |
| Shared limits | `npm test -w packages/shared -- src/constants.test.js` |
| Photo API | `npm test -w apps/server -- src/modules/photos/photos.test.js` |
| Booth interaction | `npm test -w apps/client -- src/components/booth/MemeChallenge.test.jsx` |
| Accessory selection and tracking | `npm test -w apps/client -- accessory` |
| All workspaces in sequence | `npm test` |
| ESLint | `npm run lint` |
| Production PWA | `npm run build` |
| Knowledge base and instruction links | `npm run kb:verify` |

Use Supertest with injected dependencies for API behavior and React Testing Library with
JSDOM for component interactions. For schema changes, [CI](../.github/workflows/ci-cd.yml)
runs `npm run db:migrate -w apps/server` twice against disposable PostgreSQL 17.
Verify the target is a test database before running migrations locally.

## User flows to exercise

- **Authentication** — Check the signed-out landing page and protected API responses. With an authorized test session, verify local user synchronization retains quota usage.
- **Library and albums** — Upload a supported sample, search by date, set an album cover, move the photo to Trash and restore it. Check cover fallback and storage usage.
- **Camera** — Try permission denial and recovery. In Classic Booth, select each accessory, move out of frame and return, then capture, compare, retake and export. Check that a second face does not receive a duplicate accessory. Verify Meme Challenge independently.
- **Editor and export** — Resize and compress a sample. Measure bytes and dimensions. Confirm copy, overwrite and revert preserve the original. Inspect exported files and ZIP entries for GPS metadata.

For UI work, run `npm run dev` and check narrow and wide layouts, for example 390×844 and
1280×800. Test keyboard navigation and focus restoration. Label evidence with browser,
viewport, camera source and authentication state. A simulated stream cannot verify physical
head tracking. See the [accessory test record](../context/classic-booth-accessories/CRITIQUE.md).

Finish with the [review checklist](../REVIEW-CHECKLIST.md). Record exact checks, failures and
unverified cases. The [testing playbook](../knowledge-base/07-conventions-gotchas-testing.md)
covers workspace command syntax, mocks and known issues.
