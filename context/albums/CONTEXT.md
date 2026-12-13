# PhotoStudio Albums design context

## Target and scope

The authenticated Albums experience has two routes. `/albums` shows the index, search, sort, creation form, and album covers. `/albums/:albumId` shows album detail, photo actions, sorting, selection, editing, and export. Both routes render through `ProtectedHome` in `App.jsx`, `HomePage.jsx`, and `AlbumsView.jsx`.

Implementation may edit `apps/client/src/components/albums/AlbumsView.jsx` and `apps/client/src/components/albums/AlbumsView.test.jsx` for intentional contract changes. Album-specific rules may be added to `apps/client/src/components/gallery/library.css` only when required by the shared shell. Shell markup in `HomePage.jsx` is a dependency and may change only for a demonstrated Albums-specific defect that cannot be corrected inside `AlbumsView.jsx`. Keep such edits conditional on Albums.

The public landing files are frozen. Keep `LandingPage.jsx`, `landing.css`, `LandingPage.test.jsx`, and `StorybookIllustrations.jsx` read-only. `App.jsx`, `PhotoGrid.jsx`, `PhotoLightbox.jsx`, `QuotaBadge.jsx`, `UploadDropzone.jsx`, `StudioEditorModal.jsx`, backend, and shared contracts are read-only dependencies during this design pass. Preserve existing unrelated working-tree changes, including the completed Library toolbar.

## Product and visual system

Reuse the global `DESIGN.md` and existing `storybook.css` tokens. The shared workspace uses Champagne `#FBF4EB`, Blush `#FBD9E5`, Sunset `#F3CC97`, Raspberry Rose `#C43670`, Deep Berry `#6B1B3D`, Fredoka headings, and Nunito body text. Photo stages use the neutral `#1E1E20` matte. Keep existing photos color accurate, focus visible, controls at least 44×44px, and motion safe under reduced-motion preferences.

The Albums index already uses `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` with 16:9 cover previews. Album detail uses `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` with 4:3 photos. The shared shell provides the header, navigation tabs, Albums ribbon, upload shelf, and lightbox/editor hosting.

## Existing behavior and contracts

- Index supports New Album, title and description search, sort, cover cards, loading, retry, no matches, and empty creation.
- Album detail supports Back to Albums, Add Photos from Library or device, Select, album menu, Edit Details, ZIP export with GPS/camera-info stripping, deletion with explicit keep-photos versus move-photos-to-Trash choice, photo overflow actions, cover selection, sort, undo removal, batch actions, and empty album recovery.
- `AlbumsView` uses TanStack Query, `useApiClient`, and the existing Albums REST facade. Its props connect route selection, lightbox, upload, Trash navigation, active album metadata, and index summary to `HomePage`.
- Preserve `role="tablist"`, `tab-albums`, `aria-controls="panel-albums"`, `panel-albums`, accessible action names, menu semantics, dialog focus handling, keyboard Escape behavior, selection limits, and existing test assertions.
- The API exposes album list, create, detail, update, add/remove photos, and delete operations. Keep these workflows and their error states intact.

## Screenshot set and evidence limits

The direct `/albums` captures are `screenshots/auth-loading-1280x800.png` and `screenshots/auth-loading-390x844.png`. They show the Clerk loader because the screenshot browser has no authenticated session. They do not show Albums and must never be treated as an Albums visual baseline.

The source-derived index previews are `screenshots/source-preview/1280x800.png`, `768x1024.png`, `390x844.png`, and `320x640.png`. The detail previews are `screenshots/detail-preview/1280x800.png` and `390x844.png`. They use current CSS and representative markup copied from the current components. Their photos come from existing landing assets. They show layout proportions and styling, while interactive behavior and actual user data remain unverified. The temporary preview pages were removed after capture.

Before design approval, obtain authenticated captures of both routes at desktop and mobile widths. Add empty, creation, menu, selection, and photo picker states if the intended changes touch those surfaces. A direction can use the source-derived images as provisional evidence while marking screenshot-dependent observations accordingly.

## Observed issues and design opportunities

- The index repeats “Albums” in the shared ribbon and the index toolbar. This is visible in the source-derived desktop and mobile previews.
- On mobile, index search and sort occupy separate rows. The first album cover begins around the lower half of a 390×844 viewport. The 320×640 view reveals only part of the first cover.
- Index cards render one per row below 640px. Covers dominate mobile vertical space, while descriptions and count chips compete for a narrow caption area.
- Album detail places Back, Add Photos, Select, and the album menu in a wrapping action band before a second large album header. In the mobile source-derived preview, the first photo starts near the bottom edge.
- The detail header repeats the cover image above the photo grid. This is a measurable space cost in the source-derived preview.
- The Album actions menu uses a 320px fixed width. Check its fit within a 320px viewport and safe margins during implementation.
- `AlbumsView.jsx` uses many direct Tailwind classes. Use existing tokens and avoid styling drift when improving the page.

These observations describe rendered source-derived previews and source code. Authenticated browser verification remains pending.

## External visual references

- Apple Photos documents album-cover and list presentation as ways to scan collections. Use this for cover versus metadata hierarchy, while keeping PhotoStudio's existing actions and design identity. [Apple Photos guide](https://support.apple.com/en-gb/guide/iphone/iphc0fc668ab/27/ios/27)
- Adobe Lightroom documents Albums and photo grid views, including cover selection. Use it for index-to-detail continuity and photo prominence. [Lightroom workspace](https://helpx.adobe.com/lightroom/web/get-set-up/learn-the-basics/tour-the-workspace.html)
- Google Photos documents title and cover changes within an album. Use it to check that editing and cover actions remain discoverable. [Google Photos Help](https://support.google.com/photos/answer/6128849?hl=en-en)

## Three-cycle acceptance

Cycle 1 addresses index/detail structure and responsive geometry. Cycle 2 addresses card craft, tool grouping, forms, menus, empty/error states, and visual continuity. Cycle 3 checks screenshots, focus, reduced motion, 320px fit, long text, and test regressions. Stop once acceptance criteria pass or after three cycles. Record every actual check and every remaining limitation.

Use Codex GPT for the Albums implementation and all three refinement cycles. This Albums-specific model choice supersedes the preferred implementation and refinement models in `workflow/design-loop.md`. Keep the separate creative direction in `context/albums/DIRECTION.md` as the input to the implementation plan.

Use `npm test`, `npm run lint`, and `npm run build` for affected code. Run `npm run kb:verify` if a major UI contract or documented behavior changes.
