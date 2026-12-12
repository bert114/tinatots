# PhotoStudio Library Page: Creative Direction

> **Origin:** Creative Direction authored by Claude Opus 5.5 and reconciled against `context/library/CONTEXT.md`, `DESIGN.md`, `PhotoGallery.test.jsx`, `App.test.jsx`, and the completed Landing Page (`mascots2-*`) before Cycle 1 implementation.

---

## 1. Creative Thesis & Workspace Philosophy

**Thesis: "The Desk, After Hours."** The Landing Page ("The Photographer's Desk Spread") is the photographer's desk laid out for a visitor, with stickers, scenery, and capybara mascots. The Library is the exact same desk once the visitor opens their vault and the daily work begins. The Cozy Kawaii Stationery world stays intact—Champagne paper (`#FBF4EB`), Sunset binder bands (`#F3CC97`), Blush surfaces (`#FBD9E5`), crisp `2.5px` `#C43670` strokes, and zen Capybara charm—but steps politely to the structural edges. The center of the desk becomes a **calm photographic contact sheet**: real photos framed on a neutral `#1E1E20` matte, lined up in a crisp grid.

**Three Governing Principles**
1. **Photos are the loudest pixels.** Chrome stays slim, quiet, and utility-focused above the fold. No decorative mascot gap or bloated card steals viewport height from real photographs.
2. **Stationery & Capybaras belong at the edges.** Zen Capybara illustrations (`StorybookIllustrations.jsx` read-only exports) anchor empty states, the upload queue footer, and the grounded scenic footer—never taking up a vertical slot inside the command deck, rail, or photo grid.
3. **One flat sticker language.** Every interactive surface uses `DESIGN.md`'s flat inked sticker grammar: `2.5px #C43670` outlines, zero-blur offset shadows (`0 2px 0 #C43670` on secondary surfaces, `0 2px 0 #6B1B3D` on primary Raspberry CTAs, `0 4px 0 #6B1B3D` on elevated popovers), tactile `translateY(2px)` press collapse, and zero blurry shadows or glassmorphism.

---

## 2. Responsive Shell & Navigation Architecture (`>=1024px`, `640–1023px`, `<640px`)

**Structural Non-Negotiables:**
- Keep **one** `role="tablist"` (`aria-label="Gallery view"`) DOM element with unchanged `id="tab-*"`, `aria-controls="panel-*"`, roving arrow keys, and shared hosting of `Library`, `Albums`, `Photo Booth`, and `Trash`. Restyle per breakpoint via CSS only.
- **Brand Mark Continuity (Single Instance):** Render `VaultFrameIcon` + `<h1>PhotoStudio</h1>` **once** in the top Sunset (`#F3CC97`) binder header—matching the completed Landing Page header seamlessly—and delete the duplicate camera icon box from the navigation rail.
- **Fix Double-Active `booth` Bug:** Remove per-tab resting fill overrides (`data-tone='pink'`). All 4 tabs share identical resting, hover, and active states:
  - **Rest:** Transparent/subtle warm surface, `#6B1B3D` Deep Berry label, crisp Champagne `#FBF4EB` icon tile (`2px #C43670` stroke).
  - **Hover (fine pointer):** Champagne `#FBF4EB` fill, `2.5px #C43670` stroke, `0 2px 0 #C43670` offset shadow.
  - **Active (`aria-selected="true"`):** Solid Raspberry Rose `#C43670` pill/row fill, Champagne `#FBF4EB` label, crisp Champagne icon badge so icon strokes stay vivid, and `0 2px 0 #6B1B3D` shadow.
- **Fix Sticky Rail Cutoff:** On `>=1024px`, `<nav className="bs-rail">` stretches the full height of `.blossom-shell` (`align-self: stretch; height: auto`) so the Sunset `#F3CC97` background and `2.5px #C43670` divider run seamlessly to the bottom of the document; an inner `.bs-rail-sticky` wrapper stays pinned at `position: sticky; top: var(--app-header-height)`.

| Breakpoint | Top Header (`--app-header-height`) | Navigation (`role="tablist"`) | Content Column |
|---|---|---|---|
| **Desktop `>=1024px`** | Full-width sticky Sunset `#F3CC97` binder header (`56px`): `VaultFrameIcon` + `<h1>PhotoStudio</h1>` left; `QuotaBadge inline` (Albums/Booth only) + `<UserButton />` right. | Left Sunset rail (`196px` wide, full document height, inner sticky tabs): 4 stacked horizontal rows (`48px` tall, `32×32` icon badge + lowercase label, `10px` gap). | Fluid Champagne canvas, centered `max-width: 1120px`, padding `16px 28px`. |
| **Tablet `640–1023px`** | Full-width sticky Sunset header (`56px`). | Left rail disappears; `<nav>` becomes a sticky horizontal segmented strip (`52px` tall, Champagne `#FBF4EB` with `2.5px #C43670` bottom border) directly under header; 4 equal-width segments with icon + label (`>=44px` height). `--app-header-height` includes both header + strip so `PhotoBoothView` sticks cleanly beneath. | Full width, centered `max-width: 1120px`, padding `14px 20px`. |
| **Mobile `<640px`** | Full-width sticky Sunset header (`52px`). | Left rail disappears (`--rail-width: 0px`), freeing 100% of mobile width (`+80px` at `390px`, `+68px` at `320px`). `<nav>` becomes a fixed bottom Sunset tab bar (`60px + env(safe-area-inset-bottom)`, `2.5px #C43670` top border, 4 equal columns with icon + `11px` label). Hidden & `inert` while mobile batch selection bar is active. | Full width, padding `12px 14px`, bottom clearance `calc(76px + env(safe-area-inset-bottom))`. |

### Above-the-Fold First Photo Row (`y`) Targets
| Viewport | Baseline `y` | Target `y` | Visible Photo Rows Above Fold |
|---|---|---|---|
| **Desktop `1280×800`** | `298px` (37.3%) | **`<= 180px`** (target `~148–164px`, strictly `<= 216px`) | `>= 2` full rows |
| **Tablet `768×1024`** | `344px` (33.6%) | **`<= 240px`** (strictly `<= 248px`) | `>= 3` rows |
| **Mobile `390×844`** | `374px` (44.3%) | **`<= 225px`** (strictly `<= 236px`) | `>= 2.5` rows |
| **Small `320×640`** | `426px` (66.6%) | **`<= 212px`** | `>= 1.5` rows |

---

## 3. Top Command Deck & Storage Quota Meter Direction

**Deck Philosophy:** Eliminate the `80px` empty mascot dead zone (`mt-14`) and the heavy two-card wavy boxed deck completely. The Library / Trash Command Deck sits cleanly on the Champagne canvas as a crisp, breathable workspace bar with zero decorative mascots competing with controls.

- **Single DOM Instance Rule:** Mount **one** `<QuotaBadge />` at any time (in the Command Deck for `Library`/`Trash` as `variant="deck"`, and in the top header for `Albums`/`Photo Booth` as `variant="inline"`) so screen readers and single-match RTL queries (`0 B / 5.00 GB`, `Storage full`, `Unable to sync storage`) remain unique.
- **Deck Anatomy:**
  - **Title Block:** `<h2 ref={ribbonHeadingRef}>Library</h2>` (or `Trash`) in Fredoka `700` (`clamp(24px, 2vw + 16px, 30px)` `#6B1B3D`) paired with a crisp Champagne count pill (`12 of 74 photos` desktop/tablet, `12/74` compact mobile, `2px #C43670` border, `tabular-nums`) and `Updating…` status chip when refetching.
  - **Storage Quota Meter (`variant="deck"`):** Replaces the clunky `48px` vertical oval capsules and faux-glossy `::after` shines with a **crisp horizontal 4-segment ruler** harmonized with the completed Landing Page:
    - Track: `10px` tall horizontal pill/rounded track (`border: 2px solid #C43670`, Champagne `#FBF4EB` interior) divided into 4 horizontal segments stepping Sunset `#F3CC97` → Cherry Blossom `#F9C6D8` → Tickle Me Pink `#F283AF` → Raspberry Rose `#C43670`.
    - Readout row above track: status icon + label (`Storage` / `Storage high` at `>=80%` / `Storage full` at `>=95%`), formatted usage (`1.42 GB / 5.00 GB`, `tabular-nums`), and percentage pill (`28%`).
    - **`>=80%` Warning:** Sunset `#F3CC97` container accent, `AlertTriangle` icon, `Storage high` label, diagonal hatch texture on active warning bar.
    - **`>=95%` Critical:** Cherry Blossom `#F9C6D8` container accent, `Storage full` label, solid Deep Berry `#6B1B3D` / Raspberry `#C43670` bar, Raspberry fill + Champagne `#FBF4EB` percentage badge.
    - **Error (`Unable to sync storage`):** Dashed `2px #C43670` track with zero fill, `Unable to sync storage` in `#6B1B3D`, and a `44×44px` `Retry` sticker button.
  - **Action Cluster:** `select` / `done` (secondary sticker), `filter` (secondary sticker + active-count badge when filtered), `upload` (primary `#C43670` pill with `#FBF4EB` label and `0 2px 0 #6B1B3D` shadow). All `>=44×44px` tap targets.
- **Responsive Deck Breakpoints:**
  - **`>=1024px` (Desktop):** Single crisp horizontal row (`56–60px` tall): Title + Count pill on left; sleek compact horizontal Quota Meter (`248px` wide) + Action Cluster (`select`, `filter`, `upload`) on right. Zero wrap, zero wasted vertical space.
  - **`640–1023px` (Tablet — fixes 768px wrap bug):** Clean 2-tier stack: Row 1 (`44px`, `flex-nowrap`) holds Title + Count pill on left and `select` / `filter` / `upload` on right (labels visible, zero wrap); Row 2 (`42px`) holds the full-width slim horizontal Quota Meter strip.
  - **`<640px` (Mobile):** Clean compact 3-part stack (`~124px` total): Row 1 (`32px`) Title + compact Count pill; Row 2 (`44px`) Action Cluster (`select`, `filter`, `upload` single row — at `<360px`, `select` and `filter` become crisp `44×44` icon-only stickers preserving exact `aria-label` names while `upload` keeps its label); Row 3 (`40px`) slim full-width horizontal Quota Meter strip so usage and error/Retry states never truncate.
- **Albums Compact Ribbon:** Keep `Albums` view's compact top ribbon clean and harmonious (`Albums` + count + `upload` pill) using the same refreshed sticker system.

---

## 4. Photo Contact Sheet & Card Craft (`PhotoGrid.jsx`)

- **Grid Columns & Gaps (dedicated `.bs-photo-grid` in `library.css`):**
  - `>=1280px`: `repeat(4, minmax(0, 1fr))` (`gap: 16px`, giving ~245px generous gallery print cards — or `repeat(auto-fill, minmax(220px, 1fr))` yielding 4 crisp prints inside `1120px` max-width).
  - `1024–1279px`: `4` columns, `gap: 14px`.
  - `640–1023px`: `3` columns, `gap: 12px`.
  - `<640px`: `2` columns, `gap: 10px` (`390px`) / `8px` (`320px`).
- **Framed Matte Print Card (`.bs-photo-card`):**
  - Outer sticker frame: `2.5px solid #C43670`, `border-radius: 16px`, Champagne `#FBF4EB` paper shell, `box-shadow: 0 2px 0 #C43670`.
  - **Visible `#1E1E20` Neutral Photo Matte:** `5px` (`4px` mobile) `#1E1E20` charcoal matte surround inside the card framing a `1:1` photo stage with concentric inner radius (`10px` matte frame / `7px` photo radius), `object-fit: cover; object-position: center 20%`, `crossOrigin="anonymous"`, `loading="lazy"`. Photographs stay cleanly isolated from pink borders with zero color-cast illusion.
  - **Metadata Restraint (Eliminates File-Explorer Noise while Preserving DOM/Test Contracts):**
    - Keep `photo.filename` and `formatBytes(photo.sizeBytes)` rendered inside the card button so screen readers and all `PhotoGallery.test.jsx` assertions (`getByText(filename)`, `getByRole('button', { name: /filename/i })`) remain 100% intact.
    - **Visual treatment on Desktop (`@media (hover: hover) and (pointer: fine)`):** At rest, the photo card is a pure, uncluttered matte print. On `:hover` or `:focus-visible`, a crisp flat Champagne `#FBF4EB` stationery caption bar (`border-top: 2px solid #C43670`, `#6B1B3D` bold filename + `#9B5672` tabular size) glides cleanly up at the bottom edge of the frame (`140ms ease-out`, instant under `prefers-reduced-motion`).
    - **Visual treatment on Touch / `<640px`:** Visually hidden (`sr-only` / zero height) so mobile 2-column thumbnails stay spacious, calm, and jewel-like; filename/details open cleanly in `PhotoLightbox`.
  - **Hover & Press Physics:** Fine-pointer hover lifts `translateY(-2px)` with `0 4px 0 #C43670` flat sticker shadow; active press collapses `translateY(2px)` with `box-shadow: none`.
- **Refined Badges (top-left of matte, `8px` inset):**
  - **`Edited`:** Quiet stamped Champagne `#FBF4EB` pill (`1.5px solid #C43670`, `22px` height, `Nunito 700 11px` gentle title case `#6B1B3D`, compact `px-2`).
  - **Trash days (`X days left`):** Sunset `#F3CC97` pill with `1.5px #C43670` stroke and `#6B1B3D` tabular ink; escalates to `#C43670` fill + `#FBF4EB` ink when `<= 3 days` remain.
- **Selection Checkbox (top-right, `8px` inset):**
  - Crisp `26×26px` rounded square (`border: 2px solid #C43670`, `border-radius: 8px`). Unselected: Champagne `#FBF4EB`. Selected: Raspberry Rose `#C43670` fill with Champagne check (or Sunset `#F3CC97` + `CheckmarkSvg` with `bs-check-wiggle`). Selected cards display an unmistakable `#C43670` outer ring (`box-shadow: 0 0 0 3px #C43670, 0 3px 0 #6B1B3D`) and warm Sunset outer border trim.
- **Loading Skeletons:** Match the exact `.bs-photo-grid` columns and `1:1` matte card geometry with Blush-tint interior pulse (`motion-reduce:animate-none`).
- **Elevated Empty States (Centered, `max-width: 520px`, Zero Footer Peek Above Fold):**
  - **Empty Library (`Your gallery is empty`):** `MeterCapybaraCamera` (`116px` tall — zen capybara photographer with retro camera, read-only export!), `<h3>Your gallery is empty</h3>`, clear subtitle, primary `Upload Photos` + secondary `Open Photo Booth` sticker pills (`0 2px 0` shadows).
  - **No Filter Matches (`No photos match your filters`):** Compact `VaultFrameIcon` sticker badge (`56px`, no heavy mascot), `<h3>No photos match your filters</h3>`, and `Clear Filters` sticker pill.
  - **Empty Trash (`Trash is empty`):** `CapybaraMascot` (`96px` wide, peaceful zen loaf) + `TrashBinIcon` accent, `<h3>Trash is empty</h3>`, 30-day retention note.

---

## 5. Interactive Workflows Direction

- **Connected Search & Filter Popover (`#gallery-shelf-panel` + `.gallery-popover-notch`):**
  - Elevated Blush `#FBD9E5` card (`2.5px #C43670` border, `20px` radius, **`box-shadow: 0 4px 0 #6B1B3D`** flat sticker elevation so it separates cleanly from underlying thumbnails).
  - **Zero nested bordered cards:** Remove the nested `2.5px` bordered Champagne date-range box completely! Separate the file-attribute row and date-range row with a clean `1.5px dashed #C43670/40` divider.
  - **Fix desktop date-range void:** Use a balanced 3-column grid (`grid-cols-1 sm:grid-cols-3`) for `date by` / `from` / `to` matching the 3-column `format` / `size` / `orientation` row above it—zero empty 55% gap! Place `Clear Filters` cleanly in a right-aligned footer row when `isFiltered`.
  - Replace stray `#9B2656` placeholder and capture-date helper ink with `#9B5672` (placeholders on Champagne) and `#6B1B3D` (helper copy on Blush).
- **Connected Upload Popover (`UploadDropzone.jsx`):**
  - Same `#gallery-shelf-panel` elevation (`0 4px 0 #6B1B3D`).
  - Clean dashed Champagne drop well (`border-dashed`, `bg-[#F3CC97]` when `isDragging && !isUploading` to preserve exact drag-depth test contract) with clear `Select Photos` Raspberry CTA (`0 2px 0 #6B1B3D`).
  - Zebra-striped Upload Queue (`odd:bg-[#FBD9E5] even:bg-[#FBF4EB]`) with straight `8px` progress bar, canonical `#6B1B3D` / `#C43670` status badges (zero `#9B2656`), and **`PeekingCapybaraCritters`** in `.bs-striped-footer`.
- **Active Filter Chips & Status/Undo Toast:**
  - Filter chips: tactile `min-h-11` pills (`border: 2px solid #C43670`, Blush/Cherry Blossom surface, `0 2px 0 #C43670` shadow) with `Clear all` secondary pill.
  - Action / Undo Toast: floating bottom card (`bottom: 16px` desktop; sits cleanly above mobile bottom nav or batch bar on mobile), Blush surface, `2.5px #C43670` stroke, `0 3px 0 #6B1B3D` flat shadow, Sunset `Undo` pill, `44×44` close button.
- **Batch Selection Bar (Desktop + Mobile Redesign):**
  - **Desktop (`>=768px`):** Sticky elevated Blush bar (`position: sticky; top: calc(var(--app-header-height) + 8px); z-index: 18`, `2.5px #C43670`, `18px` radius, `0 3px 0 #C43670` shadow). **Remove the nested bordered box** around the GPS/EXIF checkbox + `Download ZIP` button; align all actions cleanly in one uncluttered action row with a subtle dashed hairline divider between summary row and actions.
  - **Mobile (`<768px` — fixes 16px bottom bleed & grid occlusion):**
    - Render outside `<main>`'s `space-y-*` margin (or explicit `margin: 0`) so it sits **100% flush** at `bottom: 0; left: 0; right: 0` with `0px` bleed underneath!
    - Hide the `<640px` bottom navigation tab bar while selection mode is open so there is only ONE bottom bar.
    - Compact layout (`~196–212px` max height instead of `400px`): slim Sunset header strip (`X / 25 selected` + `Select All (up to 25)` + `Clear`), 1-row Album `<select>` + `Add to Album`, 1-row `Download ZIP` + `Move to Trash` side-by-side, and slim inline GPS/EXIF checkbox underneath—keeping >70% of the mobile photo grid visible and tappable!
- **Pagination (`Load more photos`) & Grounded Scenic Footer:**
  - Pagination: centered Blush/Champagne stationery bar with progress dots, `Showing X of Y photos`, and tactile `Load more photos` pill (`0 2px 0 #C43670`). When all photos are loaded (`visiblePhotos.length > 0 && !hasNextPage && !isFetchNextPageError`), show a quiet subtle end line (`Showing all X photos`).
  - Scenic Footer: Use `FooterTreesLeft` (shifted cleanly inside `left: 8px` with `height` tuned so canopy never clips on `320px`/`390px`!), `PuffyCloud`, `TwinBudsSticker`, and **`FooterCapybaraCameraScene`** (matching the completed Landing Page!) grounded cleanly on the Sunset ground bar. Give `.bs-empty-stage` / `<main>` generous flex growth (`min-height: calc(100dvh - var(--app-header-height))`) so the scenic footer stays **below the fold** on empty states (zero awkward treetop peeking at `y = 785px`).

---

## 6. Visual System, Mascot Continuity & Micro-Interaction Spec

- **Canonical Palette (Purge `#9B2656` completely; zero `#000000` / `#FFFFFF` in chrome):**
  - Canvas / Card paper: `#FBF4EB` (`--color-bg-canvas`)
  - Soft surface / Popovers / Batch bar: `#FBD9E5` (`--color-surface-blush`)
  - Secondary hover / Destructive pill base: `#F9C6D8` (`--color-surface-blossom`)
  - Playful accent / Active segment 3: `#F283AF` (`--color-accent-primary`)
  - Universal `2.5px` strokes, primary CTAs, active tab fill: `#C43670` (`--color-ink-primary`)
  - Header, Desktop rail, Mobile bottom bar, warm highlights: `#F3CC97` (`--color-bg-rail`)
  - All small text, dark primary hover (`#C43670` → `#6B1B3D`), critical quota fill, primary shadows: `#6B1B3D` (`--color-ink-body`)
  - Muted metadata strictly on Champagne `#FBF4EB`: `#9B5672` (`--color-ink-muted`, `4.85:1`)
  - Neutral photo matte stage: `#1E1E20` (`--color-photo-matte`)
- **Typography:** Self-hosted `Fredoka` (`500–700`) for brand/headings (`h1` `20–22px`, `h2` `24–30px`, `h3` `18–20px`) + `Nunito` (`400–900`) for UI/body; gentle title case or lowercase (no all-caps); `tabular-nums` on every counter, file size, percentage, and date.
- **Flat Sticker Physics:**
  - Rest: `0 2px 0 #C43670` (secondary/cards), `0 2px 0 #6B1B3D` (primary CTAs), `0 4px 0 #6B1B3D` (popovers).
  - Hover (fine pointer): `translateY(-1px)` + `0 3px 0` (`-2px` + `0 4px 0` on photo cards).
  - Press (`:active`): `translateY(2px)` + `box-shadow: 0 0 0 transparent` (`120ms ease`).
  - Focus: `3px solid #6B1B3D` (or `#C43670` on matte), `2–3px` offset.
  - Reduced motion (`prefers-reduced-motion: reduce`): zero transforms/animations, instant state feedback.
- **Shared Utility Preservation:** Keep `.bs-input`, `.bs-font-display`, `.bs-press`, `.bs-press-pill`, `.bs-focus`, `.bs-striped-footer`, `.bs-sticker-svg`, `.bs-check-wiggle` working for out-of-scope `PhotoLightbox.jsx`.

---

## 7. Guardrails, Visual Acceptance Criteria & 3-Cycle Refinement Plan

### Contract & Accessibility Checklist
- [ ] Single `role="tablist"` (`aria-label="Gallery view"`), unchanged `id="tab-*"` / `aria-controls="panel-*"`; `Albums`, `Photo Booth`, `Trash`, `PhotoLightbox`, and `StudioEditorModal` work cleanly.
- [ ] `<h1>PhotoStudio</h1>` present; `--app-header-height` synced on `shellRootRef`; `#gallery-shelf-panel` + `.gallery-popover-notch` preserved.
- [ ] All documented accessible button/label/status copy strings preserved; zero invented unbuilt features.
- [ ] Zero edits to frozen Landing Page files (`LandingPage.jsx`, `landing.css`, `LandingPage.test.jsx`, `StorybookIllustrations.jsx`) or out-of-scope views/backend.
- [ ] Zero `#9B2656`, `#000000`, `#FFFFFF` in Library chrome; WCAG AA contrast verified; `>=44×44px` tap targets (`smallTargets = []`); `overflowX = 0` across `320px–1280px`; `prefers-reduced-motion` safe.
- [ ] `npm test`, `npm run lint`, and `npm run build` pass cleanly.

### Viewport Geometry Acceptance
- **`1280×800`:** Sunset header `56px` + full-height `196px` Sunset left rail (zero cutoff in full-page), single active tab indicator (zero double-pink `booth`), first photo row `y <= 180px` (`>= 2` full rows), zero mascot void in deck.
- **`768×1024`:** Sticky horizontal segmented nav strip (`52px`), zero wrap in deck title/actions row, full-width slim quota strip, first photo row `y <= 240px`, 3 columns.
- **`390×844`:** Zero left rail, fixed bottom Sunset tab bar, first photo row `y <= 225px`, 2 clean matte-framed columns, mobile selection bar flush to bottom (`0px` bleed) and compact (`<= 230px` tall) with grid clearly visible.
- **`320×640`:** `overflowX = 0`, `smallTargets = []`, icon-only `select`/`filter` (`44×44`) + labeled `upload` on 1 row, first photo row `y <= 212px`, unclipped footer trees.
- **Interactive & Empty States:** Elevated popovers (`0 4px 0 #6B1B3D`) with zero nested borders and balanced 3-col date row; empty states show Capybara continuity with footer strictly below the fold (`y >= 800px` on desktop).

### 3-Cycle Refinement Loop
1. **Cycle 1 (Structure & Architecture):** Full responsive shell (`>=1024px` full-height rail, `640–1023px` tablet strip, `<640px` bottom bar), unified Sunset binder header with `VaultFrameIcon` + `<h1>PhotoStudio</h1>`, streamlined Command Deck + horizontal 4-segment `QuotaBadge`, `.bs-photo-grid` with `#1E1E20` matte cards, fixed mobile Batch Selection Bar (`0px` bleed, compact height), and Capybara empty states + unclipped scenic footer.
2. **Cycle 2 (Craft & Elevation):** Refine exact visual proportions, hover/focus metadata bar, popover elevation & 3-col filter alignment, badge polish, quota warning/critical/error polish, `#9B2656` purge verification, and all Cycle 1 screenshot critique findings.
3. **Cycle 3 (Final Polish & Full Verification):** Micro-alignment, `320px` + `390px` + `768px` + `1280px` edge polish, `prefers-reduced-motion` verification, full re-capture & side-by-side visual sign-off, `npm test`, `npm run lint`, `npm run build`.
