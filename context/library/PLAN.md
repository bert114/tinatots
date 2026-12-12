# PhotoStudio Library Page — Implementation Plan

## Scope (Locked)
- **Editable Files:**
  - `apps/client/src/components/home/HomePage.jsx`
  - `apps/client/src/components/gallery/library.css`
  - `apps/client/src/components/gallery/PhotoGrid.jsx`
  - `apps/client/src/components/gallery/QuotaBadge.jsx`
  - `apps/client/src/components/gallery/PhotoFilterBar.jsx`
  - `apps/client/src/components/gallery/UploadDropzone.jsx`
  - `apps/client/src/components/gallery/PhotoGallery.test.jsx` *(only if strictly required; goal is zero test modifications by preserving all contracts)*
- **Read-Only / Frozen:** `LandingPage.jsx`, `landing.css`, `LandingPage.test.jsx`, `StorybookIllustrations.jsx`, `PhotoLightbox.jsx`, `AlbumsView.jsx`, `PhotoBoothView.jsx`, `StudioEditorModal.jsx`, `storybook.css`, `index.css`, backend, shared packages.

---

## Component-by-Component Plan

### 1. `apps/client/src/components/home/HomePage.jsx`
- **Imports:** Switch Library footer mascot from `ReadingBunnyScene` to `FooterCapybaraCameraScene` (read-only export from `StorybookIllustrations.jsx`); remove unused `SquirrelMascot`, `FloatingPetalsTop`, `SpiralSun`.
- **Shell Structure (`.blossom-shell`):**
  - Change top-level `.blossom-shell` to vertical column (`flex-direction: column`) with:
    1. `<header ref={headerRef} className="bs-header">` — Full-width sticky Sunset (`#F3CC97`) binder bar (`56px` desktop/tablet, `52px` mobile) with `VaultFrameIcon` + `<h1>PhotoStudio</h1>` on left, and `QuotaBadge variant="inline"` (Albums/Booth only) + `<UserButton />` on right.
    2. `<div className="bs-workspace">` — Flex row on `>=1024px`, flex column on `<1024px`:
       - `<nav ref={railRef} className="bs-rail" aria-label="Workspace navigation" data-hidden-mobile={isSelectionBarOpen ? 'true' : 'false'}>` containing ONE `role="tablist"` (`aria-label="Gallery view"`) with 4 `<button role="tab">` tabs (`Library`, `Albums`, `Photo Booth`, `Trash`). Remove `.bs-rail-brand` duplicate icon and remove per-tab `data-tone` active-color clash. Inside `<nav>`, wrap the tablist in `.bs-rail-sticky` so the outer `<nav>` stretches full document height (`align-self: stretch`) on desktop (zero sticky cutoff!) while tabs stay pinned on scroll.
       - `<div className="bs-canvas">` holding `<main>` + `<footer>`.
  - Sync `--app-header-height` from `headerRef` plus `railRef` height ONLY when in tablet horizontal strip mode (`640–1023px`, detected via computed height / horizontal layout) so `PhotoBoothView.jsx` sticks cleanly beneath both header and tablet nav strip.
- **Command Deck (`!isBoothView`):**
  - Remove `mt-5 sm:mt-11 md:mt-14` mascot dead zone and remove the 4 cluttered ribbon SVGs (`SquirrelMascot`, `TwinBudsSticker`, `FloatingPetalsTop`, `SpiralSun`).
  - For `Library` / `Trash` (`isPlannerDeckView`): render borderless `.bs-command-deck` grid:
    - Title + Count pill (`<h2 ref={ribbonHeadingRef}>`, count pill, optional `Updating…` chip).
    - Action cluster (`.bs-deck-actions`): `select`/`done`, `filter` (+ count dot), `upload` (+ upload status badge). On `<360px`, hide `select`/`filter` text labels visually (`bs-action-label-collapsible`) while keeping exact `aria-label` names and `44×44` tap targets.
    - Single `<QuotaBadge variant="deck" />` slotted cleanly on the right of the single desktop row (`>=1024px`) and full-width on row below for `<1024px`.
  - For `Albums`: keep compact `.bs-ribbon[data-compact="true"]` cleanly styled with flat `0 2px 0 #C43670` sticker elevation.
- **Connected Popover Shelf (`#gallery-shelf-panel`):**
  - Keep `#gallery-shelf-panel`, `data-state`, `--popover-anchor-x`, `--popover-top`, `.gallery-popover-notch`, and `.gallery-popover-content` intact.
  - Give `.bs-shelf-card` strong flat sticker elevation (`box-shadow: 0 4px 0 #6B1B3D`) and refine `.bs-shelf-header` + notch alignment.
- **Batch Selection Bar:**
  - Move mobile fixed positioning cleanly out of `space-y-4` bottom-margin interference (`className="bs-batch-bar !my-0 ..."`).
  - Desktop (`>=768px`): Sticky elevated Blush bar (`top: calc(var(--app-header-height) + 8px)`, `0 3px 0 #C43670`, ZERO nested bordered box around GPS + `Download ZIP`).
  - Mobile (`<768px`): Flush bottom-docked compact bar (`bottom: 0; left: 0; right: 0`, `0px` bottom bleed, compact 2-row action grid + slim GPS toggle, `max-height` compact so `>70%` of photo grid stays visible; hides `<640px` bottom nav bar while active).
- **Toasts, Banners, Pagination & Scenic Footer:**
  - Purge all `#9B2656` classes (replace with `#6B1B3D`).
  - Add flat sticker shadows (`0 2px 0` / `0 3px 0`) on chips, banners, toast, pagination bar.
  - Render `FooterCapybaraCameraScene` in `.bs-footer-scene` with unclipped `FooterTreesLeft` (`left: 8px`) and ensure `.bs-empty-stage` / `<main>` keeps the footer strictly below the fold on empty states.

### 2. `apps/client/src/components/gallery/QuotaBadge.jsx`
- Remove `FoxMascot` perched overhead.
- Replace vertical 4-oval `.bs-vmeter-track` with a crisp horizontal 4-segment ruler track (`.bs-hmeter-track`, `10px` tall, `border: 2px solid #C43670`, Champagne interior, 4 progressive segments `#F3CC97` → `#F9C6D8` → `#F283AF` → `#C43670`, zero faux-glossy `::after` overlay).
- Support `variant="deck"` (compact stationery card in desktop deck, slim full-width strip on tablet/mobile) and `variant="inline"` (header pill on Albums/Booth).
- Preserve exact accessible/test contracts: `role="progressbar"`, `aria-label="Storage quota"`, `aria-valuenow`, `aria-valuetext`, `Storage` / `Storage high` / `Storage full`, `X / 5.00 GB`, `Unable to sync storage` + `Retry`.

### 3. `apps/client/src/components/gallery/PhotoGrid.jsx`
- Use `.bs-photo-grid` (4 cols desktop, 3 cols tablet `640–1023px`, 2 cols mobile `<640px`, matching loading skeleton grid).
- Render `.bs-photo-card` with visible `#1E1E20` neutral photo matte (`bs-photo-matte`, `5px` desktop / `4px` mobile), `object-cover object-[center_20%]`, `crossOrigin="anonymous"`, `loading="lazy"`.
- Render filename + size in `.bs-photo-meta` (always in DOM for a11y & RTL tests; reveals as a crisp flat Champagne stationery footer tab on desktop hover/focus; visually hidden `sr-only` on touch / `<640px`).
- Refine `Edited` badge (`1.5px` stroke, quiet Champagne pill), Trash days pill (Sunset, escalates to `#C43670` with `#FBF4EB` ink at `<=3 days`), and selection checkbox (`26px` rounded square + selected card outer ring).
- Upgrade Empty States inside `.bs-empty-stage` (`max-w-[520px] mx-auto`):
  - Empty Library: `MeterCapybaraCamera` (`116px`), `Your gallery is empty`, `Upload Photos` + `Open Photo Booth` sticker pills (purge `#9B2656`).
  - No Filter Matches: `VaultFrameIcon` sticker badge, `No photos match your filters`, `Clear Filters`.
  - Empty Trash: `CapybaraMascot` (`96px`), `Trash is empty`, 30-day copy.

### 4. `apps/client/src/components/gallery/PhotoFilterBar.jsx`
- Remove nested bordered Champagne date-range card (`border-[2.5px] bg-[#FBF4EB]`).
- Use balanced `grid-cols-1 sm:grid-cols-3` for `format` / `size` / `orientation` AND balanced `grid-cols-1 sm:grid-cols-3` for `date by` / `from` / `to` separated by a subtle dashed divider.
- Place `Clear Filters` cleanly in a right-aligned action row when `isFiltered`.
- Replace `#9B2656` helper text with `#6B1B3D`.

### 5. `apps/client/src/components/gallery/UploadDropzone.jsx`
- Preserve exact drag-depth test contract (`'Upload JPEG, PNG, WebP, or HEIC photos'`, `border-dashed`, `bg-[#F3CC97]` when dragging).
- Purge all `#9B2656` classes (replace with `#6B1B3D`).
- Add tactile `0 2px 0` sticker shadows on primary `Select Photos` and queue controls.
- Replace `PeekingChecklistCritters` with `PeekingCapybaraCritters` in `.bs-striped-footer`.
- Straighten progress bar track (`h-2.5 rounded-full border-2 border-[#C43670]`).

### 6. `apps/client/src/components/gallery/library.css`
- Implement full responsive shell (`.bs-header`, `.bs-workspace`, `.bs-rail` across `<640px` bottom bar / `640–1023px` tablet strip / `>=1024px` full-height sticky rail, `.bs-canvas`), flat sticker shadow physics (`--bs-shadow-card`, `--bs-shadow-primary`, `--bs-shadow-popover`), `.bs-command-deck`, `.bs-hmeter-*`, `.bs-photo-grid`, `.bs-photo-card` + `.bs-photo-matte` + `.bs-photo-meta`, `.bs-batch-bar`, `.bs-toast-fixed`, `.bs-empty-stage`, unclipped `.bs-footer`, and full `prefers-reduced-motion: reduce` support.
- Preserve all utility classes imported by `PhotoLightbox.jsx` (`.bs-input`, `.bs-font-display`, `.bs-press`, `.bs-press-pill`, `.bs-focus`, `.bs-striped-footer`, `.bs-sticker-svg`, `.bs-check-wiggle`).
- Purge all `--color-ink-strong` / `#9B2656` usage in `library.css`.

---

## Verification & Capture Plan
- Copy & upgrade `capture-library.mjs` into conversation scratch to capture all 12 Library screenshots (`1280×800`, `1280×800-full`, `1280×800-filters`, `1280×800-upload`, `1280×800-select`, `768×1024`, `390×844`, `390×844-full`, `390×844-select`, `320×640`, `1280×800-empty`, `390×844-empty`) plus extra audit checks (no `#9B2656` computed colors, single active tab check, batch bar bottom gap = `0px`, empty state footer top `>= 800px`, reduced-motion check, hover photo card check).
- Run up to 3 visual inspection -> critique -> refinement cycles, logging findings in `context/library/CRITIQUE.md`.
- Run `npm test`, `npm run lint`, and `npm run build` after changes and verify zero failures.
