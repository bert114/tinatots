# Design Context — PhotoStudio Library Page

## Target & Locked Scope

**Target Page:** Authenticated **Library Page** (`/` when signed in; `/library` direct route), hosted by `HomePage` with `view="library"`.

### Locked Editable Scope (Implementation & Refinement)
- `apps/client/src/components/home/HomePage.jsx` *(workspace shell + Library/Trash header/deck, popover shelf, filter chips, batch selection bar, upload status banners, pagination bar, scenic footer, page drag-and-drop overlay)*
- `apps/client/src/components/gallery/library.css` *(Blossom workspace shell & Library styling)*
- `apps/client/src/components/gallery/PhotoGrid.jsx` *(photo contact sheet, photo cards, loading skeletons, error state, empty states, selection checkboxes, Edited/Trash badges)*
- `apps/client/src/components/gallery/QuotaBadge.jsx` *(both `variant="deck"` for Library/Trash and `variant="inline"` for Albums/Booth header)*
- `apps/client/src/components/gallery/PhotoFilterBar.jsx` *(Search & Filter shelf interior)*
- `apps/client/src/components/gallery/UploadDropzone.jsx` *(Upload shelf dropzone + zebra-striped batch upload queue)*
- `apps/client/src/components/gallery/PhotoGallery.test.jsx` *(update ONLY if intentional copy/DOM adjustments require it; keep all functional, API, and ARIA tests intact)*

### Strictly Frozen / Out of Scope (DO NOT MODIFY)
- **Completed Public Landing Page (FROZEN):**
  - `apps/client/src/components/landing/LandingPage.jsx`
  - `apps/client/src/components/landing/landing.css`
  - `apps/client/src/components/landing/LandingPage.test.jsx`
  - `apps/client/src/components/landing/StorybookIllustrations.jsx` *(READ-ONLY — Library may import any existing exported SVG from it, including the newer capybara mascots, or define lightweight Library-local SVGs under `components/gallery/`, without editing the landing illustration file)*
- **Shared Modals, Sibling Views, Global Styles & Backend:**
  - `apps/client/src/components/gallery/PhotoLightbox.jsx` *(shared full-screen viewer across Library, Albums, Trash)*
  - `apps/client/src/components/gallery/use-photo-upload-queue.js`
  - `apps/client/src/components/albums/AlbumsView.jsx`
  - `apps/client/src/components/booth/*`
  - `apps/client/src/components/editor/StudioEditorModal.jsx`
  - `apps/client/src/components/auth/ClerkAuthViews.jsx`
  - `apps/client/src/storybook.css`, `apps/client/src/index.css`, `apps/client/src/App.jsx`, `apps/client/src/App.test.jsx`, `apps/client/src/lib/*`, `apps/server/*`, `packages/shared/*`

---

## User Intent

Elevate the authenticated **PhotoStudio Library Page** to the same distinctive, high-craft consumer product standard already achieved by the completed Landing Page ("The Photographer's Desk Spread") — putting the user's real photographs front and center on desktop, tablet, and mobile while maintaining seamless brand continuity with the **Cozy Kawaii Stationery / Blossom Storybook** visual world and preserving 100% of existing Library, Trash, Albums, and Photo Booth functionality.

---

## Current Design & Measured Baseline Geometry

Rendered baselines captured in `context/library/screenshots/` using real fixture data (`12` of `74` photos loaded, `1.42 GB / 5.00 GB` = `28%`, 2 albums, `Edited` badges, plus empty and interactive states):

- **Shell & Navigation:** Sticky left Sunset rail (`#F3CC97`, `104px` on `>=768px`, `80px` on `360–767px`, `68px` on `<360px`) with a `2.5px` `#C43670` right border. Contains a top camera favicon squircle (`bs-rail-brand`) and 4 vertical `SquircleIcon` tabs (`library`, `albums`, `booth`, `trash`). Right side is a Champagne (`#FBF4EB`) canvas with a sticky `66px` desktop / `62px` mobile top header (`<h1>PhotoStudio</h1>` on left, Clerk `<UserButton />` on right).
- **Two-Card Top Planner Deck (`isPlannerDeckView` — Library & Trash):**
  - Left (`bs-ribbon`): Wavy Sunset/Champagne card with `SquirrelMascot`, `TwinBudsSticker`, `FloatingPetalsTop`, and `SpiralSun` inside lower-right. Holds `<h2>Library</h2>`, count pill (`12 of 74 photos` desktop / `12/74` mobile), and 3 action buttons (`select`, `filter`, solid Raspberry `upload`).
  - Right (`QuotaBadge variant="deck"`): Wavy Blush/Champagne card (`292px` fixed on `>=768px`) with perched `FoxMascot`, `Storage` header + `28%` pill, 4 wide capsule-shaped vertical progress slots (`48px` tall), and `1.42 GB / 5.00 GB` readout.
- **Photo Contact Sheet (`PhotoGrid`):** CSS Grid (`.studio-contact-sheet` in read-only `storybook.css` is `2` cols `<640px`, `3` cols `640–1023px`, `4` cols `>=1024px`, though `PhotoGrid` can define its own grid class in `library.css`). Each card (`bs-photo-card`) is a `2.5px` Raspberry-bordered `22px`-radius card with a `1:1` `aspect-square` `object-cover` thumbnail separated by a `2.5px` horizontal rule from a permanent Champagne footer showing raw `filename` and `sizeBytes`.
- **Interactive Shelves & Overlays:**
  - **Search & Filter Popover (`#gallery-shelf-panel`):** Anchored with `.gallery-popover-notch` under `filter`. Blush card with Sunset header, keyword search input, 3 selects (`format`, `size`, `orientation`), and a nested bordered Champagne card holding `date by`, `from`, `to`.
  - **Upload Popover (`#gallery-shelf-panel`):** Anchored under `upload`. Blush card with Sunset header, dashed Champagne dropzone well (`Select Photos`), and zebra-striped upload queue card with `PeekingChecklistCritters` footer.
  - **Batch Selection Bar:** Static Blush card above the grid on `>=768px`; fixed bottom drawer (`max-h-[56dvh]`) on `<768px` with `X / 25 selected`, `Select All (up to 25)`, `Clear`, album `<select>` + `Add to Album`, bordered GPS/EXIF checkbox + `Download ZIP` group, and `Move to Trash`.
- **Pagination & Scenic Footer:** Full-width Blush pill bar (`•• Showing 12 of 74 photos` + `Load more photos`) followed by a `112px`/`146px` illustrated woodland scene (`FooterTreesLeft`, `PuffyCloud`, `TwinBudsSticker`, `ReadingBunnyScene`) over a Sunset ground bar (`PhotoStudio · private 5 GB vault` | `GPS stripped on export · 30-day trash`).

### Verified Baseline Pixel Audit
| Viewport | Rail Width | Canvas Width | Header H | Deck Bottom | First Photo Top (`y`) | % Viewport Before Photos | Grid Cols | Overflow X | Targets `<44px` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Desktop `1280×800`** | `104px` | `1166px` | `66px` | `278px` | `298px` | **37.3%** | `4` | `0` | `0` |
| **Tablet `768×1024`** | `104px` | `654px` | `66px` | `324px` | `344px` | **33.6%** | `3` | `0` | `0` |
| **Mobile `390×844`** | `80px` | `310px` | `62px` | `358px` | `374px` | **44.3%** | `2` | `0` | `0` |
| **Small `320×640`** | `68px` | `252px` | `62px` | `410px` | `426px` | **66.6%** | `2` | `0` | `0` |

---

## Global Design Direction (Reused from `DESIGN.md` + Completed Landing Continuity)

- **Aesthetic:** *Cozy Kawaii Stationery (Blush & Raspberry Rose)* — warm printed Champagne paper, Sunset binder bands/rails, die-cut vinyl stickers, crisp `2.5px` Raspberry Rose ink outlines, and calm **#1E1E20 neutral matte stages** around real photographs.
- **Canonical 8-Token Palette (strict — zero `#000000` or `#FFFFFF` in chrome):**
  - **Champagne** `#FBF4EB` (`--color-bg-canvas`) — primary workspace canvas, card interiors, inverse CTA text strictly on `#C43670`.
  - **Blush** `#FBD9E5` (`--color-surface-blush`) — soft surfaces, odd zebra stripes, filter/selection decks.
  - **Cherry Blossom** `#F9C6D8` / `#FBC2D6` (`--color-surface-blossom`) — hover tints, subtle danger/trash buttons paired with `#6B1B3D`.
  - **Tickle Me Pink** `#F283AF` (`--color-accent-primary`) — playful accents, active indicators, waves (never small light text on top).
  - **Raspberry Rose** `#C43670` (`--color-ink-primary` / `--color-border-ink`) — universal `2.5px` ink strokes, display headings, primary CTA fills, focus rings.
  - **Sunset** `#F3CC97` (`--color-bg-rail` / `--color-surface-warm`) — navigation rail/binder bands, warm highlights, active toggles (always paired with `#6B1B3D`).
  - **Deep Berry Ink** `#6B1B3D` (`--color-ink-body`) — mandatory for ALL small body/UI text (`12px–14px`) on Blush (`8.74:1`), Cherry Blossom, Tickle Me Pink, and Sunset. Replace stray `#9B2656` helper/placeholder ink!
  - **Muted Mauve** `#9B5672` (`--color-ink-muted`) — secondary metadata on Champagne only (`4.85:1`; never small text on Blush).
  - **Photo Matte** `#1E1E20` (`--color-photo-matte`) — neutral dark frame behind real photographs so user photos never suffer pink/warm color-cast illusion.
- **Typography:** Self-hosted `Fredoka` (`500–700`, `--font-display`) for brand/section headings + `Nunito` (`400–900`, `--font-sans`) for UI/body. Lowercase or gentle title case (no all-caps). `tabular-nums` on every count, byte size, percentage, and date.
- **Elevation & Press Physics (harmonize with Completed Landing Page):**
  - Flat sticker depth ONLY — zero blurry drop shadows, zero `backdrop-filter` glassmorphism, zero linear/radial gradients (two-tone flat waves allowed sparingly).
  - Hard zero-blur sticker offset shadows: `0 2px 0 #C43670` on cards, chips, and secondary buttons; `0 2px 0 #6B1B3D` on primary Raspberry `#C43670` CTAs; tactile hover lift (`translateY(-1px)` / `0 3px 0`) and active press collapse (`translateY(2px)` / `box-shadow: none`, `120–160ms`, disabled under `prefers-reduced-motion`).
  - Concentric radii: outer containers `22px–24px`, inner frames/tiles `14px–16px`, photos `8px–10px`, pills `9999px`. **Never nest bordered containers inside bordered containers.**
- **Brand Continuity with Completed Landing Page (`context/landing/screenshots/mascots2-1280x800.png`):**
  - The completed Landing Page established **PhotoStudio's zen Capybara + Camera mascot world** (`CapybaraMascot`, `MeterCapybaraCamera`, `PeekingCapybaraCritters`, `FooterCapybaraCameraScene` — all already exported from read-only `StorybookIllustrations.jsx`), **`VaultFrameIcon`** as the brand mark, crisp **`#1E1E20` matte framing** around photographs, and a clean **horizontal 4-segment quota ruler** aesthetic. Library should feel like stepping seamlessly inside the same desk planner after clicking "start free".

---

## Visual References & Captured Screenshots

### Baseline Screenshots (in `context/library/screenshots/`)
- **Core Layouts:** `baseline-1280x800.png` (Desktop above-the-fold), `baseline-1280x800-full.png` (Desktop full-page), `baseline-768x1024.png` (Tablet), `baseline-390x844.png` (Mobile above-the-fold), `baseline-390x844-full.png` (Mobile full-page), `baseline-320x640.png` (Small mobile).
- **Interactive & Empty States:** `baseline-1280x800-filters.png`, `baseline-1280x800-upload.png`, `baseline-1280x800-select.png`, `baseline-390x844-select.png`, `baseline-1280x800-empty.png`, `baseline-390x844-empty.png`.
- **Visual Continuity Reference (Completed Landing Page — read-only):** `context/landing/screenshots/mascots2-1280x800.png`, `context/landing/screenshots/mascots2-390x844.png`.

### Curated External Reference Patterns (Inspiration Only — Never Copy)
1. **Ente Photos & Apple Photos (Photography-First Personal Vaults):** Photos appear immediately near the top of the viewport on both desktop and mobile; chrome stays slim, calm, and utility-focused until the user invokes Search, Upload, or Select; selection mode transforms controls cleanly without hijacking half the screen.
2. **Cosmos & Analog Contact Sheets (Curated Print Gallery Feel):** Framing user photos with calm negative space and dark matte separation makes personal snapshots feel like curated prints rather than a sterile file manager; metadata stays quiet and subordinate to the image.
3. **Hobonichi Techo & Japanese Stationery Archives (`1101.com`, Traveler's Company):** Tactile binder dividers/index tabs, crisp stamped status badges, unbleached warm paper canvas, and disciplined restraint — playful charm sits at structural edges and never competes with the catalog items themselves.
4. **PhotoStudio Completed Landing Page (`mascots2-*`):** Seamless continuity in palette discipline, `0 2px 0` flat sticker shadows, `#1E1E20` photo mattes, `VaultFrameIcon` identity, and zen capybara charm.

---

## Current Design Issues (Verified from Screenshots & Code Audit)

1. **Broken Double-Active Signal in Left Rail (`Major` — all viewports):**
   - `library` is active (`#F283AF` Tickle Me Pink fill + Champagne inset ring), while `booth` has default `tone: 'pink'` which ALSO renders `#F283AF` at rest. In every baseline screenshot, BOTH `library` and `booth` look selected simultaneously.
2. **Severe Mobile Width Squeeze & Above-the-Fold Chrome Bloat (`Major` — `390×844` & `320×640`):**
   - The `80px` (`390px`) / `68px` (`320px`) left rail steals `20.5%–21.3%` of mobile width, squeezing the gallery into `286px` (`390px`) or `228px` (`320px`), wrapping `upload` onto row 2 at `320px`, and truncating filenames to 11–13 characters.
   - Stacked header (`62px`) + mascot headroom (`36px`) + `Library` card (`116–168px`) + `Storage` card (`132px`) pushes the first photograph down to `y = 374px` (**44.3%** of `390×844`) and `y = 426px` (**66.6%** of `320×640`)!
3. **Desktop Top-of-Page Dead Space & Unbalanced Header/Deck Split (`Major` — `1280×800`):**
   - `bs-header` is an almost empty `66px` Champagne strip (`PhotoStudio` left, `M` right) duplicating the brand camera box already in the left rail.
   - Below it, `md:mt-14` + `sm:py-6` creates an `80px` empty Champagne gap solely for perched mascots, followed by two `132px` cards — pushing the first row of photos down to `y = 298px` (**37.3%** of the viewport) and showing only ~1.6 rows of photos above the fold.
4. **Tablet (`768×1024`) Ribbon Cramping & Equal-Width Deck Bug (`Major` — `baseline-768x1024.png`):**
   - Hardcoding `grid-template-columns: minmax(0, 1fr) 292px` at `768px` squeezes the `Library` ribbon to `302px`, forcing `upload` onto a second row and stretching both cards to `178px` tall with huge vertical voids inside `Storage`.
5. **Mobile Batch Selection Sheet Visual Bug & Grid Occlusion (`Major` — `baseline-390x844-select.png`):**
   - `<main className="space-y-4">` injects `margin-bottom: 16px` onto the `position: fixed; bottom: 0;` mobile batch bar (since it isn't `:last-child`), lifting it `16px` off the bottom edge so Row 2 photos awkwardly bleed underneath the bottom of the sheet!
   - Furthermore, the sheet stacks 5 tall rows (`~400px`, ~48% of the screen), covering almost the entire mobile photo grid while the user is actively trying to tap photos to select them.
6. **Mascot, Elevation & Visual Discontinuity vs. Completed Landing Page (`Moderate–Major`):**
   - Library still uses the older Squirrel + Fox + Reading Bunny cast (plus **4 competing SVGs** crammed onto the single Library card: `SquirrelMascot`, `TwinBudsSticker`, `FloatingPetalsTop`, `SpiralSun`) rather than PhotoStudio's cohesive Capybara + Camera identity from the completed Landing Page.
   - Library cards/buttons completely omit the `0 2px 0 #C43670` / `0 2px 0 #6B1B3D` flat sticker offset shadows defined in `DESIGN.md §4` and perfected on the Landing Page.
   - `QuotaBadge variant="deck"` uses clunky wide pill slots (`48px` tall) where partial fill (`28%`) renders as a thin pink bottom sliver with a faux-glossy `::after` highlight inside an oval capsule, reading clumsier than a crisp horizontal 4-segment ruler.
7. **Popover & Batch Bar Nested-Border Clutter + Missing Elevation (`Moderate–Major` — `filters`, `upload`, `select`):**
   - Both Filter and Upload popovers float directly over thumbnails with zero hard sticker shadow or edge separation, visually colliding with underlying photos (`baseline-1280x800-upload.png`).
   - `PhotoFilterBar` nests a `2.5px` bordered Champagne date-range box (with 55% empty void on desktop) inside the `2.5px` bordered Blush shelf; Desktop Batch Bar nests a bordered GPS+ZIP box inside the bordered Blush batch card.
8. **Photo Card Presentation, Noise & Matte Discipline (`Moderate`):**
   - Photos sit flush against bright `2.5px` `#C43670` pink borders (`#1E1E20` matte is completely hidden behind full-bleed `object-cover`), violating the spirit of neutral matte photo separation.
   - Permanent chunky filename + byte-size footer strips underneath every single thumbnail add repetitive file-explorer clutter (and stack onto 2 cramped lines on mobile).
   - Bright Champagne `Edited` badge with thick `2.5px` Raspberry stroke sits heavily over subjects' foreheads/corners.
9. **Sticky Rail Cutoff & Clipped Footer Trees (`Moderate` — full-page & empty states):**
   - In `baseline-1280x800-full.png` and `baseline-390x844-full.png`, the `100dvh` Sunset rail stops partway down the document and creates an awkward empty Champagne notch left of the Sunset footer bar; `bs-footer-trees` (`left: -20px`) clips the left tree canopy on mobile.
   - In `baseline-1280x800-empty.png`, the empty-state card is overly wide (`1032px`) with sparse interior density and footer treetops awkwardly peeking at `y = 785px`.
10. **Typography & Token Drift (`Minor–Moderate`):**
    - `h1` (`24px` / `20px`) and `h2` (`22px` / `18px`) lack clear hierarchy; `#9B2656` is used for input placeholders and secondary text (`(ZIP only)`, capture-date helper) instead of canonical `#6B1B3D` / `#9B5672` (on Champagne).

---

## Component & Shared-Shell Dependency Map

- **`HomePage.jsx`** *(Editable, shared shell host for all 4 views)*:
  - Must continue hosting `Library` (`view="library"`), `Trash` (`view="trash"`), `AlbumsView` (`view="albums"`), and `PhotoBoothView` (`view="booth"`), plus `PhotoLightbox` and `StudioEditorModal`.
  - Sets `--app-header-height` CSS custom property via `headerRef` onto `shellRootRef` — **REQUIRED by `PhotoBoothView.jsx` (out of scope)!**
  - Renders `QuotaBadge variant="inline"` in header when on `Albums` or `Photo Booth`; renders compact `.bs-ribbon[data-compact="true"]` on `Albums` (`Albums` + count + `Upload`); hides top deck and scenic footer on `Photo Booth`.
  - Shares `isPlannerDeckView` (`!isBoothView && !isAlbumsView`) between `Library` and `Trash` (so Trash inherits the refined Library shell, keeping its 30-day retention note and Restore / Delete Permanently batch actions).
- **`library.css`** *(Editable)*:
  - **Utility classes imported by out-of-scope `PhotoLightbox.jsx` (MUST keep working):** `.bs-input`, `.bs-font-display`, `.bs-press`, `.bs-press-pill`, `.bs-focus`, `.bs-striped-footer`, `.bs-sticker-svg`, `.bs-check-wiggle`.
  - `.gallery-popover-layer`, `.gallery-popover-notch`, `.gallery-popover-content` live in read-only `index.css` and are overridden/styled in `library.css`.
- **`PhotoGrid.jsx`** *(Editable)*: Used for Library and Trash photo grids. Must preserve `crossOrigin="anonymous"`, `loading="lazy"`, `aria-pressed` in selection mode, `Edited` badge (`editedBytes > 0`), Trash remaining-days badge, loading skeletons, error state with `Retry`, and 3 empty states (`Your gallery is empty` with `Upload Photos` + `Open Photo Booth`; `No photos match your filters` with `Clear Filters`; `Trash is empty`).
- **`QuotaBadge.jsx`** *(Editable)*: `variant="deck"` (Library/Trash) and `variant="inline"` (Albums/Booth header). Must preserve `role="progressbar"` (`aria-label="Storage quota"`, `aria-valuenow`, `aria-valuetext`), formatted usage string (`X / 5.00 GB`), `Unable to sync storage` + `Retry` error state, and `>=80%` warning / `>=95%` critical states.
- **`PhotoFilterBar.jsx`** *(Editable)*: Must preserve `role="search"`, accessible labels (`Search photos`, `Filter by format`, `Filter by file size`, `Filter by orientation`, `Date filter mode`, `From date`, `To date`), and `Clear Filters`.
- **`UploadDropzone.jsx`** *(Editable)*: Must preserve `aria-label="Upload photos"` file input, `Select Photos` button, drag-and-drop well, album target banner, error alerts (`Retry Album Add`, `View Trash`), and batch queue (`Upload queue`, `Cancel`, `Retry Failed`, `Clear`).
- **Read-only SVG Assets already exported from `StorybookIllustrations.jsx`:**
  - Icons: `VaultFrameIcon`, `AlbumFolderIcon`, `BoothCameraIcon`, `TrashBinIcon`, `CheckmarkSvg`, `EditorDialIcon`, `ZipBoxIcon`, `TargetKbIcon`, `LiveFilterSunIcon`, `MemeStripIcon`.
  - Capybara mascots (matching Landing Page): `CapybaraMascot`, `MeterCapybaraCamera`, `PeekingCapybaraCritters`, `FooterCapybaraCameraScene`.
  - Classic woodland mascots/scenery: `SquirrelMascot`, `FoxMascot`, `PeekingChecklistCritters`, `ReadingBunnyScene`, `FooterTreesLeft`, `PuffyCloud`, `TwinBudsSticker`, `FloatingPetalsTop`, `SpiralSun`, `WashiTapeSvg`, `SizeStampSvg`.

---

## Hard Constraints & Non-Negotiable Contracts

1. **Built Features ONLY (Zero-Hallucination Copy/UI Rule):**
   - Do **NOT** invent or depict unbuilt features: no share links / expiring links / PIN locks (`Phase 7D`), no AI tagging / smart search / auto-enhance, no folders/sub-albums inside Library, no star/favorites button, no timeline scrubber or map view that lacks backend support, no grid density toggle unless strictly client-side CSS (and keep scope lean).
   - Library's real API (`GET /api/photos`) returns paginated photos (`limit: 60`, `offset`, `total`) with `filename`, `mimeType`, `sizeBytes`, `editedBytes`, `width`, `height`, `capturedAt`, `caption`, `tags`, `isTrashed`, `trashedAt`, `createdAt`, `thumbnailUrl`, `viewUrl`, filtered by `q`, `dateMode`, `from`, `to`, `format`, `sizeBucket`, `orientation`.
2. **Preserved ARIA, Routing & Test Contracts (`App.test.jsx` & `PhotoGallery.test.jsx`):**
   - `<h1>PhotoStudio</h1>` must remain present.
   - Navigation tablist: `role="tablist"` (`aria-label="Gallery view"`) with 4 `<button role="tab">` elements (`Library`, `Albums`, `Photo Booth`, `Trash`), `id="tab-<id>"`, `aria-selected`, `aria-controls="panel-<id>"`, roving arrow-key navigation, and matching `<section id="panel-<id>" role="tabpanel" aria-labelledby="tab-<id>">`.
   - Connected popover shelf: `#gallery-shelf-panel` with `data-state="open"|"closing"` and `.gallery-popover-notch` child, toggled by `Search & Filter` and `Upload` buttons.
   - Accessible button/control names preserved: `Select` / `Done`, `Search & Filter`, `Upload`, `Upload Photos`, `Open Photo Booth`, `Clear Filters`, `Clear all`, `Select All (up to 25)`, `Add to Album`, `Download ZIP`, `Move to Trash`, `Remove location (GPS) & camera info`, `Restore Selected`, `Delete Permanently`, `Delete Forever`, `Load more photos`, `Retry`.
   - Status copy preserved: `Your gallery is empty`, `Trash is empty`, `No photos match your filters`, `Unable to sync storage`, `Edited`, `X days left`, `0 B / 5.00 GB` format (`formatBytes(used) / formatBytes(quota)`).
   - Keep `--app-header-height` CSS variable synced on `shellRootRef` for `PhotoBoothView`.
3. **Accessibility & Visual System:**
   - Minimum `44×44px` tap targets on every visible interactive element across `320px`–`1440px`.
   - Zero `#000000` or `#FFFFFF` in UI chrome; `#6B1B3D` for all small body/label text; `#FBF4EB` light text strictly on `#C43670`; `#1E1E20` neutral photo matte; zero blurry shadows, zero glassmorphism; full `prefers-reduced-motion: reduce` support.
4. **Scope Lock:**
   - Zero edits to the Landing Page (`LandingPage.jsx`, `landing.css`, `LandingPage.test.jsx`, `StorybookIllustrations.jsx`) or out-of-scope views/modals/backend.

---

## Expected Output

Produce a **single, concrete, actionable Creative Direction** for the PhotoStudio Library Page (saved as `context/library/DIRECTION.md` by the user/orchestrator — do NOT explore the codebase or write code) covering:

1. **Creative Thesis & Workspace Philosophy:** How the Library transforms from a chrome-heavy launcher shell into a **photography-first Blossom Storybook Desk Archive** that feels unmistakably continuous with the completed Landing Page while maximizing photo visibility and daily utility speed.
2. **Responsive Shell & Navigation Architecture (`>=1024px`, `640–1023px`, `<640px`):** Explicit navigation decision for Desktop, Tablet, and Mobile (resolving the `booth` double-active rail bug, the `80px` mobile width squeeze, the duplicate brand mark, the sticky rail cutoff, and preserving shared hosting of `Albums`, `Photo Booth`, `Trash`, `role="tablist"`, and `--app-header-height`). Include exact above-the-fold `y` targets for the first photo row at `1280×800`, `768×1024`, `390×844`, and `320×640`.
3. **Library Header, Action Bar & Storage Quota Meter Direction:** Unifying or streamlining the top header, `Library` heading + count, primary actions (`Select`, `Filter`, `Upload`), and the `5 GB` Storage Meter (resolving the `80px` mascot void, tablet `768px` wrap bug, and clunky oval vertical meter bars; clearly specifying both `deck`/Library and `inline`/Albums-Booth quota states + warning/critical/error states).
4. **Photo Contact Sheet & Card Craft (`PhotoGrid`):** Grid density across breakpoints, neutral `#1E1E20` matte photo framing, metadata restraint (filename/size presentation on desktop hover/focus vs. touch/mobile without cluttering thumbnails), refined `Edited` / Trash days / selection checkbox treatment, loading skeletons, and elevated Empty States (empty library, no filter matches, empty trash).
5. **Interactive Workflows Direction (Search & Filter Shelf, Upload Shelf, Batch Selection Bar, Pagination & Footer):** Eliminating nested-border stacks and popover bleed onto photos (hard sticker elevation + clean visual separation), fixing the desktop filter date-range void, redesigning the mobile Batch Selection bar so users can still clearly see and tap photos without bottom-edge bleed, and refining the `Load more` bar + scenic woodland/capybara footer.
6. **Visual System, Mascot Continuity & Micro-Interaction Spec:** Exact token assignments (purging stray `#9B2656`), typography scale (`h1`/`h2`/metadata), `0 2px 0` flat sticker elevation & press physics, concentric radii, and disciplined mascot placement using existing read-only `StorybookIllustrations.jsx` exports (e.g., capybara continuity without cluttering functional controls).
7. **Guardrails & Visual Acceptance Criteria (3-Cycle Loop Checklist):** Concrete pass/fail checks for Gemini's planning, implementation, and 3-cycle screenshot → critique → refinement verification across `1280×800`, `768×1024`, `390×844`, and `320×640` (populated, filters open, upload open, batch select desktop & mobile, and empty states).