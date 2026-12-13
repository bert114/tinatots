# PhotoStudio Albums — Implementation Plan

> **Target:** `/albums` (Albums Index) and `/albums/:albumId` (Album Detail)
> **Creative Direction:** `context/albums/DIRECTION.md` (*"The Keepsake Folio Shelf"*)
> **Context & Scope:** `context/albums/CONTEXT.md`

---

## 1. Locked Scope & Read-Only Guardrails

- **Editable Files:**
  - `apps/client/src/components/albums/AlbumsView.jsx`
  - `apps/client/src/components/gallery/library.css` *(Albums-scoped rules only)*
  - `apps/client/src/components/albums/AlbumsView.test.jsx` *(only if needed for intentional contract updates or new regression coverage; goal is preserving all 13 existing tests)*
- **Read-Only / Frozen:**
  - `LandingPage.jsx`, `landing.css`, `LandingPage.test.jsx`, `StorybookIllustrations.jsx`
  - `App.jsx`, `HomePage.jsx` *(preserved untouched unless live capture proves an Albums-only shell defect)*, `PhotoGrid.jsx`, `PhotoLightbox.jsx`, `QuotaBadge.jsx`, `UploadDropzone.jsx`, `StudioEditorModal.jsx`
  - `apps/client/src/storybook.css`, `apps/client/src/index.css`
  - Backend (`apps/server/*`) and `packages/shared/*`
  - All unrelated working-tree changes, including the completed Library toolbar (`.bs-deck-actions--joined`).

---

## 2. Direction Validation & Technical Resolutions

Validated `context/albums/DIRECTION.md` against live source code (`AlbumsView.jsx`, `HomePage.jsx`, `library.css`, `storybook.css`, `index.css`, `AlbumsView.test.jsx`) and resolved four technical nuances before coding:

1. **Unlayered `storybook.css` Precedence:**
   - `storybook.css` (read-only, unlayered) defines `.album-index-tools { padding-block: 0.75rem; border-bottom: var(--card-border); }` and `.blossom-shell [role="tabpanel"] :is(h2, h3) { font-family: var(--primitive-font-display); }`.
   - **Resolution:** Use `.bs-album-index-tools` in `library.css` for compact vertical padding and the `2px dashed` stationery divider so it does not lose to unlayered `.album-index-tools`. Add an unlayered `.blossom-shell .bs-album-folio-title { font-family: var(--primitive-font-sans); }` override alongside existing unlayered overrides at the bottom of `library.css` so Folio card titles render in crisp `Nunito` 800 while Display titles (`Detail <h2>`, Drawer/Modal/Empty `<h3>`) stay in `Fredoka`.
2. **Inline Creation Drawer Replacing Fixed `.album-new-dock`:**
   - `.album-new-dock` (`index.css`) uses `position: fixed; bottom: 1.25rem`, overlapping the fixed mobile bottom tab bar and covering the album shelf.
   - **Resolution:** Render the non-empty `Create album` form inline below `.bs-album-index-tools` (`max-w-[760px]`, Sunset `.bs-shelf-header`, compact `sm:grid-cols-2` form grid) using `.bs-album-drawer`.
3. **Single-DOM Responsive Detail Header (`.bs-album-detail-header`):**
   - Replaces `max-sm:absolute` on `Album menu` (`⋯`) and removes duplicate `Sort photos by` renders via CSS Grid `grid-template-areas`:
     - `<640px`: Row 1 `back` left + `overflow` (`⋯`) right; Row 2 `title` full-width; Row 3 `actions` (`Add Photos` + `Select`) + `sort` (`Sort photos by` filling remaining `1fr` — fits within `296px` at `320px`).
     - `>=640px`: Row 1 `back` left + `actions` + `overflow` right; Row 2 `title` (title + inline count/date stamp + description) left + `sort` bottom-right (`title` spans full width when `data-has-sort="false"`).
4. **Test-Asserted Utility & WCAG Contrast Contracts (`AlbumsView.test.jsx`):**
   - Preserve exact utility substrings tested by RTL: `bg-[#1E1E20]`, `text-[#6B1B3D]`, `bg-[#6B1B3D]` (never `bg-[#C43670]` on destructive actions), `focus-visible:outline-[#C43670]`, `motion-reduce:animate-none`, `motion-reduce:transform-none`, `motion-reduce:active:translate-y-0`, `active:translate-y-[2px]`, `active:shadow-none`, `appearance-none`, `shadow-[0_2px_0_#C43670]`, `text-base`, `sm:text-sm`, `text-[26px]`, `break-words`, `line-clamp-2`, `text-sm`, and `svg [stroke="#C43670"]`.
   - Enforce `#9B5672` strictly on Champagne `#FBF4EB`: keep `bg-[#FBF4EB]` on Folio and Print shells, move fine-pointer hover Blush footer tint into CSS (`.bs-album-folio:hover`), and switch `.bs-album-date-muted` to `#6B1B3D` on hover and on Sunset selected Print cards.
   - Preserve `isCompactSelection` for mobile `<details>` batch disclosure so jsdom tests verify collapsed `<details>` behavior cleanly.

---

## 3. Component & CSS Implementation Plan

### A. `apps/client/src/components/gallery/library.css` (Albums-Scoped Additions)
- **Compact Albums Shell Rhythm (strictly scoped):**
  - `.bs-ribbon[data-compact="true"]`: tighten padding (`0.375rem 0.75rem` mobile, `0.4375rem 0.875rem` desktop/tablet) and radius (`16px`).
  - `.bs-main:has(#panel-albums)`: tighten top padding and vertical gap (`8px 14px 18px` mobile, `8px 12px 18px` at `<=389px`, `10px 20px 24px` tablet, `12px 28px 28px` desktop; `gap: 8px` mobile / `10px` tablet+desktop) so above-the-fold `y` targets pass across `1280×800`, `768×1024`, `390×844`, and `320×640` without affecting Library or Trash.
- **Albums Component Grammar (`@layer components`):**
  - `.bs-album-index-tools`: 2-row compact mobile grid (`Search` full-width Row 1; `Sort` `1fr` + `New Album` `auto` Row 2) → single-row `flex` on `>=640px`, dashed bottom border `2px dashed rgba(196, 54, 112, 0.35)`.
  - `.bs-album-grid`: `2` cols `<768px` (`8px` gap `<390px`, `10px` `390–639px`, `14px` `640–767px`) → `3` cols `>=768px` (`14px` `768–1023px`, `16px` `>=1024px`).
  - `.bs-album-folio`: Champagne paper `#FBF4EB`, `2.5px solid #C43670`, `rounded-[16px]` mobile / `rounded-[20px]` desktop, flat `0 2px 0 #C43670`, fine-pointer hover lift (`translateY(-2px)`, `0 4px 0 #C43670`, Blush footer tint + `#6B1B3D` muted-date contrast promotion).
  - `.bs-album-matte`: `#1E1E20` neutral photo matte (`aspect-ratio: 4 / 3`, `p-1` mobile / `p-1.5` desktop, concentric `10px`/`12px` radius, inner image `6px`/`8px` radius, `object-cover object-[center_20%]`).
  - `.bs-album-folio-footer`: `mt-auto`, `border-top: 1.5px dashed rgba(196, 54, 112, 0.35)`, stacks vertically on `<640px` and aligns horizontally on `>=640px`.
  - `.bs-album-detail-header`: CSS Grid areas layout with `2px dashed rgba(196, 54, 112, 0.35)` bottom fold rule.
  - `.bs-album-print-grid`: `2` cols `<640px` (`8px` `<390px`, `10px` `390–639px`) → `3` cols `>=640px` (`12px` `640–1023px`, `16px` `>=1024px`).
  - `.bs-album-print`: Champagne shell, `2.5px #C43670`, `0 2px 0 #C43670`; `[data-selected="true"]` switches to Sunset `#F3CC97` with `0 0 0 2px #C43670, 0 3px 0 #6B1B3D`.
  - `.bs-album-menu`: Champagne popover (`2.5px #C43670`, `rounded-[18px]`, `0 4px 0 #6B1B3D`, `0 0 0 3px #FBF4EB` die-cut halo).
  - `.bs-album-batch-bar`: Sticky top disclosure on `<640px` (`top: calc(var(--app-top-bar-height, 52px) + 6px); z-index: 20; box-shadow: 0 3px 0 #6B1B3D`) and sticky elevated bar on `>=640px` (`top: calc(var(--app-header-height, 56px) + 8px); z-index: 18; box-shadow: 0 3px 0 #C43670`), zero nested border around GPS toggle.
  - `.bs-album-drawer` / `.bs-album-modal-card`: Blush `#FBD9E5`, `2.5px #C43670`, `0 4px 0 #6B1B3D`, Sunset `.bs-shelf-header` top strip.
  - `.bs-album-veil`: `background: rgba(42, 22, 32, 0.45)` (zero `backdrop-filter`).
  - Full `@media (prefers-reduced-motion: reduce)` freeze on all `.bs-album-*` hover lifts, transforms, image zoom, and transitions.

### B. `apps/client/src/components/albums/AlbumsView.jsx`
1. **Imports:** Import read-only `AlbumFolderIcon` from `../landing/StorybookIllustrations` for no-cover folio fallback, non-empty `New Album` drawer badge, and `No matching albums` card.
2. **Albums Index (`/albums`):**
   - Preserve `<h2 className="sr-only">Albums</h2>`.
   - Upgrade `.bs-album-index-tools`: Search input with `#C43670` icon and `#9B5672` placeholder on Champagne (`4.85:1` AA) + explicit `44×44` clear button when non-empty; `Sort albums by` select; full-pill primary `New Album` button (`#C43670` rest, `#6B1B3D` hover, `#F283AF` + `#6B1B3D` when expanded). Hide Search & Sort when `albums.length === 0`.
   - Upgrade inline `Create album` form: non-empty uses `.bs-album-drawer` (`max-w-[760px]`) with Sunset `.bs-shelf-header` (`AlbumFolderIcon` + `New Album` + `44×44` Close) and `sm:grid-cols-2` Row 1 (`Album Title` + `Event Date`) + full-width `Description` + aligned footer (`Choose Photos` / `Clear selected` left, full-pill `Create Album` right). Empty index (`albums.length === 0`) centers `max-w-[560px]` Blush folio card with `StationeryAlbumIllustration variant="index"` + `"No albums yet"`.
   - Upgrade Album Folio cards: `aspect-[4/3]` `#1E1E20` matte (`object-cover object-[center_20%]`), `AlbumFolderIcon` + `"No cover yet"` fallback, `Nunito` 800 title (`line-clamp-2 break-words`), `hidden sm:block` 2-line description (`text-[#6B1B3D]`), dashed `mt-auto` footer with count + Sunset `Event:` pill or Mauve `Created:` stamp.
   - Upgrade Loading (6 desktop / 4 mobile `4:3` skeleton folios), Error (`#F9C6D8` Cherry Blossom alert + Champagne `Retry`), Empty collapsed (`Create First Album` full pill), and No-Matches (`44px` `AlbumFolderIcon` + `Clear search`).
3. **Album Detail (`/albums/:albumId`):**
   - Implement borderless `.bs-album-detail-header` CSS Grid: `Back to Albums` secondary sticker, `Add Photos` full-pill primary CTA (`Add photos options` menu anchored `left-0 sm:left-auto sm:right-0`, `w-[min(14rem,calc(100vw-24px))]`), `Select`/`Done` sticker (Sunset when active), `Sort photos by` (single select in DOM, bottom-right `>=640px`, Row 3 `<640px`), and `Album menu` (`⋯`, `w-[min(18rem,calc(100vw-24px))]`, `max-h-[70dvh]`, `rounded-[12px]` Blush ZIP block, dashed divider, `Delete Album`).
   - Title page: `Fredoka` `<h2>` (`text-[26px] leading-8 sm:text-[30px] sm:leading-[36px] font-bold break-words`), count + Sunset `Event:` pill or Mauve `Created:` stamp, clamped description (`max-sm:line-clamp-2`) with `min-h-11` `Show more`/`Show less` toggle (`> 80` chars).
   - Upgrade `4:3` Matte Print cards: unobstructed image at rest (`object-cover object-[center_20%]`), `26×26px` rounded-square selection checkbox (`rounded-[8px]`, `#C43670` checked fill + `#FBF4EB` check + `bs-check-wiggle`), `Removing…` transient pill, footer filename (`title={photo.filename}`), `#9B5672` date·size (switching to `#6B1B3D` when selected Sunset), `11px` `Cover` (Sunset + `1.5px #C43670`) and `Edited` (Champagne + `1.5px #C43670`) pills, alternating left/right `Photo actions` overflow menu (`w-[min(13rem,calc(100vw-24px))]`).
   - Upgrade Sticky Batch Selection Bar: eliminate nested bordered GPS box on desktop (`1.5px dashed` divider between selection group and export/remove group), sticky compact `<details>` disclosure on mobile pinned below top Sunset bar (never colliding with bottom nav), strict `bg-[#6B1B3D] text-[#FBF4EB]` on `Remove Selected`, inline 25-photo ZIP cap notice.
   - Upgrade `Edit Details` (`AlbumSettingsForm`), `AddPhotosModal`, and `DeleteAlbumDialog`: Sunset `.bs-shelf-header`, `#2A1620/45` non-blurred backdrop, `0 4px 0 #6B1B3D` flat card elevation, `26×26px` rounded-square picker checkbox inside `#1E1E20` matte (`object-[center_20%]`), and strict Deep Berry `#6B1B3D` destructive CTA.

---

## 4. Three-Cycle Visual Refinement & Verification Plan

- **Cycle 1 — Structure & Responsive Geometry:** Implement full CSS + `AlbumsView.jsx` upgrade, verify `AlbumsView.test.jsx` + `npm run lint`, render and capture `1280×800`, `768×1024`, `390×844`, and `320×640` for Index & Detail + interactive states, measure first-row `y`, `scrollWidth <= clientWidth`, and `>= 44×44px` targets, and write Cycle 1 findings in `context/albums/CRITIQUE.md`.
- **Cycle 2 — Visual Craft & Component Refinement:** Resolve all major/moderate visual or spacing issues from Cycle 1 critique across Index, Detail, drawers, menus, batch bar, modals, and empty/loading/error states; re-capture and update `CRITIQUE.md`.
- **Cycle 3 — Edge Cases, Accessibility & Sign-Off:** Stress-test long unbroken titles/filenames, `0`/`1`/`>25` photo states, `320px` menus/disclosure, contrast & reduced-motion audit, attempt live `[AUTH CAPTURE]` on `/albums` and `/albums/:albumId` (labeling `[AUTH CAPTURE]` vs `[SOURCE PREVIEW]` accurately), run full `npm test`, `npm run lint`, `npm run build`, and record final verification in `CRITIQUE.md`.
