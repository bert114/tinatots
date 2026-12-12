# PhotoStudio Landing Page — Design Critique Log

## Cycle 1 Inspection (`cycle1-1280x800`, `cycle1-768x1024`, `cycle1-390x844`, `cycle1-320x640`)

### Verified Baseline Passes
- **3-Second Read:** All 4 viewports (`1280×800`, `768×1024`, `390×844`, `320×640`) display `<h1>PhotoStudio</h1>`, tagline, `start free`, framed portrait print, 3/4-shot booth strip, and `≤ 100 KB` stamp cleanly above the fold.
- **Desktop Hero Balance:** `heroVerticalDelta = 0px` (within `±24px` target); Feature Spread heading (`y=622`) and first card (`y=695`) peek naturally into the `800px` viewport.
- **Contracts & Tokens:** `overflowX = 0` at `320px` and `390px`; `brokenImgs = []`; `checkboxCount = 0`; `bodyColor = rgb(107, 27, 61)` (`#6B1B3D`); `Fredoka` and `Nunito` fonts loaded; all visible interactive targets `>=44×44px`; hero CTAs stay single-line side-by-side at `390px` and `320px`.
- **Scenic Footer:** Full tree canopies and `ReadingBunnyScene` sit grounded squarely on the Sunset ground bar with zero clipping.

### Actionable Findings to Refine (Cycle 1 -> Cycle 2)

1. **Hero Desk Spread Composition & Overlap (`Major` — `1280×800`, `768×1024`):**
   - On desktop and tablet, a wide empty Champagne gap separates the Sunset notebook spine from the 4-shot booth strip; `DIRECTION.md` specifies the booth strip overlapping the spine.
   - The 4-shot strip (`433px` tall) overhangs the `396px` notebook excessively, and `SpiralSun` is bisected by the top-right notebook border.
   - **Fix:** Pull the booth strip left so its upper-left edge overlaps the Sunset binder spine, tighten strip frame geometry so overhang stays subtle (~6–10px), and move `SpiralSun` slightly up-and-out (`top: -18px; right: -16px`) so it floats cleanly as a corner sticker.

2. **Desktop Header Anchor Centering (`Moderate` — `1280×800`):**
   - Anchor links (`vault`, `albums`, `booth`, `editor`) cluster next to the brand mark on the left instead of centering cleanly between brand and auth pills.
   - **Fix:** Use a 3-column desktop grid (`1fr auto 1fr`) in `.bl-header-inner` so the 4 anchors sit optically centered.

3. **Row 2 Bento Vertical Balance — Photo Booth Card Void (`Major` — `1280×800`):**
   - `photo booth & meme challenge` (5 cols) has a short horizontal 3-shot strip (~135px tall), leaving ~180px of empty Blush space above its chips next to the taller `studio editor` card (7 cols).
   - **Fix:** Elevate the Booth preview into a richer framed strip showcase (two layered strips — a main upright 3-shot booth strip in a warm frame theme with a subtle tilted second strip peeking behind it + `LiveFilterSunIcon` corner badge) and tighten the Studio Editor preview aspect ratio to `16 / 9`, harmonizing Row 2 visual density.

4. **Quota Meter Legend Wrapping & Fox Alignment (`Moderate` — `1280×800`, `768×1024`):**
   - Equal `repeat(4, 1fr)` legend columns force `uploads in progress · 15 min` to wrap awkwardly onto 3 narrow lines, and the `12px` dashed circular swatch for `Trash · 30 days` looks ragged.
   - `align-items: flex-end` on `.bl-meter-head` drops the heading lower than `private by default` across the row.
   - **Fix:** Align card headings evenly at the top, seat `FoxMascot` perched neatly onto the right end of the ruler track, switch desktop/tablet legend to natural-width flex rows so labels stay single-line, upgrade swatches to crisp `14×14px` rounded squares (with a clean SVG hatched swatch for Trash), and pair the dashed thumbnail chip with the footnote cleanly.

5. **Mobile Hero Spread Framing & Stamp Placement (`Moderate` — `390×844`, `320×640`):**
   - `WashiTape` touches the Blush squircle's top border, `SpiralSun` overlaps the top-right corner stroke, and `SizeStamp` overlaps the woman's mug/face in the 3rd booth frame.
   - On `320×640`, the meta line wraps a single orphan word (`app`).
   - **Fix:** Give `.bl-notebook-stage` mobile `padding-top: 20px` and slightly trimmer print width so `WashiTape` sits cleanly inside the squircle; lift `SpiralSun` above the top-right corner; nudge `SizeStamp` slightly down-right (`60–62px`) to clear faces; add `text-wrap: balance` to `.bl-hero-meta`.

6. **Closing CTA Responsive Balance (`Minor` — `768×1024`, `390×844`) & Privacy Critters Seam (`Minor`):**
   - On tablet `768×1024`, the closing CTA buttons wrap onto two rows next to `TwinBudsSticker`; on mobile, `TwinBudsSticker` sits orphaned above the buttons.
   - `PeekingChecklistCritters` has a subtle `1px` seam above the Privacy card top border.
   - **Fix:** Keep `.bl-closing-card` stacked cleanly on tablet and side-by-side on desktop (`>=1024px`) with `TwinBudsSticker` anchored cleanly beside the buttons; seat `PeekingChecklistCritters` flush at `top: -28px`.

7. **Capture Script Verification Fix:**
   - Fix `capture.mjs` to capture viewport-relative `#editor` `before`/`after` states cleanly, filter hidden responsive links (`offsetParent !== null`), and kill child `vite preview` process trees cleanly on Windows.

---

## Cycle 2 Inspection (`cycle2-1280x800`, `cycle2-768x1024`, `cycle2-390x844`, `cycle2-320x640`, `cycle2-editor-before/after`)

### Improvements Confirmed
- Desktop header anchors (`vault`, `albums`, `booth`, `editor`) sit cleanly centered between the brand mark and auth pills; `<nav>` remains mounted and accessible at every breakpoint.
- Row 2 Feature Bento (`photo booth & meme challenge` + `studio editor`) now has matched vertical fill and zero empty pink void; `cycle2-editor-after.png` vs `cycle2-editor-before.png` confirms clear visual differentiation and crisp `aria-pressed` state swap.
- Mobile (`390×844` & `320×640`): `WashiTape` sits comfortably inside the Blush squircle, `SpiralSun` floats cleanly above the top-right corner, `SizeStamp` clears faces and the mug, and `320px` meta wraps evenly without a lone orphan word.
- `smallTargets = []` across all 4 viewports; `FoxMascot` sits neatly atop the right end of the ruler; `PeekingChecklistCritters` sits flush on the Privacy card top border.

### Final Polish Findings (Cycle 2 -> Cycle 3)

1. **Open Notebook Right-Page Balance (`Minor` — `1280×800`, `768×1024`):**
   - Pulling the booth strip onto the spine opened ~110px of plain ruled paper on the far right of the notebook.
   - **Fix:** Nudge the booth strip ~18px right so its left edge still overlaps the Sunset spine cleanly while centering better across the right page, and add subtle Hobonichi-style printed planner header/date corner rules inside `NotebookSpreadSvg`.
2. **Tablet Booth `LiveFilterSunIcon` Overlap (`Minor` — `768×1024`):**
   - At `768px`, the top-right corner of the tilted booth strip slightly touches the `LiveFilterSunIcon` badge.
   - **Fix:** Scale the paired strips slightly at `640–1023px` (`100px / 114px`) and give `.bl-booth-filter-badge` `z-index: 4` with crisp spacing so it clears the strip completely.
3. **Desktop Quota Legend Single-Row Fit (`Minor` — `1280×800`):**
   - On `1280px`, `Trash · 30 days` wraps onto a second line by ~12px (while all 4 items already sit cleanly on 1 line at `768px`).
   - **Fix:** Tighten desktop legend column gap (`gap: 8px 14px`) so all 4 segment labels sit cleanly on one single row beneath the ruler, and keep `.bl-meter-extra` consistently stacked.
4. **`320×640` Stamp Fold Margin (`Minor` — `320×640`):**
   - `heroStamp.bottom` sits at `642px` (`2px` below `640px`).
   - **Fix:** Trim mobile hero top padding by `4px` and hero grid gap by `4px` (`padding-top: 16px`, `gap: 40px`) so even the bottom curve of the stamp sits comfortably inside `640px`.

---

## Cycle 3 Final Inspection (`cycle3-1280x800`, `cycle3-768x1024`, `cycle3-390x844`, `cycle3-320x640`)

### Acceptance Criteria Check — ALL PASSED
- **3-Second Test:** First viewport shows `<h1>PhotoStudio</h1>`, tagline, `start free`, framed portrait print, booth strip, and `≤ 100 KB` stamp at `1280×800`, `768×1024`, `390×844`, and `320×640` (`heroStamp.bottom = 634px <= 640px`).
- **Desktop Balance:** `heroVerticalDelta = 0px` (`<= ±24px`), centered binder-header anchors, balanced right-page notebook composition with subtle Hobonichi planner corner details, balanced Row 1 & Row 2 Feature Bento density, Feature Spread peeking into `1280×800`.
- **Tablet & Mobile Craft:** Zero horizontal overflow (`overflowX = 0` at `320px` and `390px`), side-by-side single-line hero CTAs, `LiveFilterSunIcon` completely clear of the Booth strip at `768px`, no sliced mascots, fully grounded woodland footer canopy.
- **Accessibility & Contracts:** `<nav>`, `<main>`, `<footer>`, `<h1>PhotoStudio</h1>`, exact single `'start free'` → `/sign-up`, all visible interactive targets `>= 44×44px` (`smallTargets = []`), `checkboxCount = 0`, `bodyColor = rgb(107, 27, 61)` (`#6B1B3D`), `prefers-reduced-motion: reduce` disables all ambient animations (`petalsAnimation: "none"`, `cloudAnimation: "none"`), zero forbidden copy.

**Status:** Acceptance criteria met after 3 cycles.

---

## Targeted Mascot Refinement — Capybara (`capy1` -> `capy2`)

### Cycle 1 Inspection (`capy1-capybara-closeup.png`, `capy1-1280x800.png`, `capy1-390x844.png`, `capy1-320x640.png`)
- **Findings:**
  1. Separate circular head outline + round darker nose patch read slightly hamster/pig-like instead of a blocky-snouted capybara.
  2. Balanced fruit leaf sat slightly too close to the far ear, creating a 3-bump silhouette cluster.
  3. Belly stroke sat ~1px above the notebook's top Raspberry Rose border.
- **Refinements applied for Cycle 2:**
  1. Unified the body and blocky flat-topped snout into one continuous capybara loaf silhouette with a subtle jaw crease and crisp almond nose + serene inverted-Y smile.
  2. Shifted both tiny rounded ears back behind the crown so the balanced pink blossom-yuzu fruit sits cleanly centered on the flat forehead.
  3. Nudged `.bl-spread-capybara` down 2px (`-26px` desktop/tablet, `-37px` mobile) so paws and belly seat flush onto the notebook top stroke.

### Cycle 2 Final Inspection (`capy2-capybara-closeup.png`, `capy2-1280x800.png`, `capy2-768x1024.png`, `capy2-390x844.png`, `capy2-320x640.png`)
- **Result: PASSED (2 / 2 cycles).**
- Continuous flat-snouted capybara loaf silhouette reads immediately as a cute zen capybara at both desktop (`108px`) and mobile (`84px`) scales.
- Back-set rounded ears sit cleanly behind the balanced pink blossom-yuzu topper with zero line crowding.
- Paws and belly seat flush onto the notebook/squircle top `2.5px` `#C43670` border across all 4 viewports; shared `SquirrelMascot` export remains untouched; zero unrelated components modified.

---

## Targeted Hero Photography Replacement (`hero1` -> `hero2`)

### Cycle 1 Inspection (`hero1-1280x800.png`, `hero1-768x1024.png`, `hero1-390x844.png`, `hero1-320x640.png`)
- **Verified Passes:** All 5 EXIF-stripped custom hero photos load with `brokenImgs = []`, `overflowX = 0`, `heroVerticalDelta = 0px`, intact `CapybaraMascot`, and clean `WashiTapeSvg` / `SizeStampSvg` clearance.
- **Findings for Cycle 2:**
  1. `hero-strip-1.jpg` indoor exposure reads slightly dim against the bright stationery spread.
  2. `hero-strip-3.jpg` showed subtle vertical seams where the portrait frame met its blurred side fill, with eyes sitting close to the top edge.
  3. `hero-main.jpg` benefits from a gentle `+4%` brightness lift so the subject's face pops against the shaded palm under the arch.
- **Refinements applied for Cycle 2:** Lifted `hero-strip-1.jpg` exposure (`+16%`) and `hero-main.jpg` (`+4%`), started `hero-strip-3.jpg` cleanly below the video-call PiP (`y=116`), and applied a 12% alpha edge feather so side transitions blend seamlessly.

### Cycle 2 Final Inspection (`hero2-1280x800.png`, `hero2-768x1024.png`, `hero2-390x844.png`, `hero2-320x640.png`)
- **Result: PASSED (2 / 2 cycles).**
- `hero-main.jpg`, `hero-strip-1.jpg`, `hero-strip-2.jpg`, `hero-strip-3.jpg`, and `hero-strip-4.jpg` render crisply with balanced exposure, zero EXIF/GPS metadata, zero screenshot bezels or video-call PiP artifacts, and smooth feathered transitions on frame 3.
- `CapybaraMascot`, `#1E1E20` mattes, `WashiTapeSvg`, `SizeStampSvg`, and all Feature/Quota/Footer sections remain intact (`brokenImgs = []`, `overflowX = 0`, `smallTargets = []`).

---

## Targeted Mascot Refinement — All Landing Cat & Bunny Mascots -> Capybaras + Camera (`mascots1` -> `mascots2`)

### Cycle 1 Inspection (`mascots1-meter-closeup.png`, `mascots1-privacy-closeup.png`, `mascots1-footer-closeup.png`, `mascots1-1280x800-full.png`, `mascots1-390x844-full.png`)
- **Findings:**
  1. `MeterCapybaraCamera` hovered ~2px above the quota bar's top Raspberry Rose border and its top flash ray slightly touched the pink star.
  2. `PeekingCapybaraCritters` dipped ~1.5px below the Privacy card's top border.
  3. `FooterCapybaraCameraScene`'s camera viewfinder slightly kissed the capybara's chin and the far ear sat close to the balanced blossom-yuzu.
- **Refinements applied for Cycle 2:**
  1. Seated `MeterCapybaraCamera` flush onto the quota ruler with tucked front paws (`top: -8px` mobile / `-10px` desktop) and cleanly separated flash rays.
  2. Raised `PeekingCapybaraCritters` by `2px` (`top: -36px`) and broadened the flat capybara crown so stems and chin sit flush on the top stroke.
  3. Shifted `FooterCapybaraCameraScene`'s camera down `3px` for clear chin separation and shifted the far ear right by `5px` clear of the fruit.

### Cycle 2 Final Inspection (`mascots2-meter-closeup.png`, `mascots2-privacy-closeup.png`, `mascots2-footer-closeup.png`, `mascots2-1280x800-full.png`, `mascots2-390x844-full.png`)
- **Result: PASSED (2 / 2 cycles).**
- `MeterCapybaraCamera` sits flush on the quota ruler with tucked front paws, crisp camera, and cleanly spaced flash rays.
- `PeekingCapybaraCritters` seats flush along the Privacy card top border with zero interior overhang.
- `FooterCapybaraCameraScene` frames the camera cleanly below the chin with clear separation between the far ear and the balanced blossom-yuzu fruit.
- All shared exports (`SquirrelMascot`, `FoxMascot`, `PeekingChecklistCritters`, `ReadingBunnyScene`) remain untouched; `111/111` client tests, ESLint, and Vite build pass cleanly.
