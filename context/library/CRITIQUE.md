# PhotoStudio Library Page — Design Critique Log

## Cycle 1 Inspection (`cycle1-1280x800`, `cycle1-768x1024`, `cycle1-390x844`, `cycle1-320x640`, interactive & empty states)

### Verified Cycle 1 Wins
- **Massive Above-the-Fold Photo Gain:**
  - Desktop `1280×800`: `firstPhotoTop = 140px` (down from `298px` baseline — `17.5%` chrome vs `37.3%`, nearly 3 full rows visible above the fold).
  - Tablet `768×1024`: `firstPhotoTop = 248px` (down from `344px` baseline; zero wrap in title/actions row; 3 crisp columns).
  - Mobile `390×844`: `firstPhotoTop = 214px` (down from `374px` baseline; full width restored with fixed bottom Sunset tab bar; 3 full rows visible).
  - Small mobile `320×640`: `firstPhotoTop = 210px` (down from `426px` baseline; icon-only `44×44` select/filter + labeled upload fit on 1 row; `overflowX = 0`, `smallTargets = []`).
- **Critical Bugs Eliminated:**
  - Double-active `booth` rail bug fixed (`activeTabs: ["tab-library"]`; all inactive tabs share identical neutral styling).
  - Sticky rail cutoff fixed completely (`cycle1-1280x800-full.png`: rail stretches to full document bottom `1242px`).
  - Mobile batch bar `16px` bottom bleed fixed (`bottomBleed: 0px` in `cycle1-390x844-select.png`), bottom nav hides cleanly when selecting, and 2+ full rows stay visible above the tray.
  - Zero nested borders in `Search & Filter` popover (balanced 3-column `date by / from / to` grid) and desktop Batch Selection Bar.
  - Zero stray `#9B2656` computed colors (`stray9b2656: false`); `Fredoka` + `Nunito` loaded; `brokenImgs = []`; `smallTargets = []`; `MeterCapybaraCamera` and `FooterCapybaraCameraScene` deliver seamless Landing Page brand continuity.

### Actionable Findings to Refine (Cycle 1 -> Cycle 2)

1. **Desktop Storage Quota Meter Truncation + RTL Text Node Split (`Major` — `cycle1-1280x800.png` & `PhotoGallery.test.jsx`):**
   - Inside the `244px` desktop meter card, `"Storage · 1.42 GB / 5.00 GB"` truncates to `"Stora... · 1.42 GB / 5.00 ..."`.
   - Including `"· "` inside the `{usageLabel}` span caused 3 RTL tests querying exact `"0 B / 5.00 GB"` / `"2.0 KB / 5.00 GB"` to fail.
   - **Fix:** Separate `<span aria-hidden="true">·</span>` from `<span>{usageLabel}</span>`; widen desktop `.bs-deck-quota` / `.bs-meter-card` to `292px` (`272px` at `1024–1199px`) with `shrink-0` on readout spans so zero characters ever truncate.

2. **Full-Page Screenshot Ghost Photo Caption Bar (`Major` — `cycle1-1280x800-full.png`):**
   - Headless Chrome's `captureBeyondViewport` full-page rasterizer painted `.bs-photo-meta` faintly over thumbnails despite `opacity: 0`.
   - **Fix:** Apply `clip-path: inset(100% 0 0 0)` at rest on desktop `.bs-photo-meta` (and `clip-path: inset(0 0 0 0)` on `:hover` / `:focus-visible`) so hidden metadata bars never rasterize at rest while staying 100% present in the accessibility tree for screen readers and RTL tests.

3. **Horizontal 4-Segment Quota Ruler Legibility (`Moderate` — all viewports):**
   - At `28%`, the unfilled 3rd and 4th quarters blend into plain Champagne with no visible tick boundaries, and pale `#F9C6D8` segment 2 reads faintly.
   - **Fix:** Increase track height to `12px`, add crisp quarter-slot framing (`border: 1.5px solid rgba(196, 54, 112, 0.35)` unfilled, solid `1.5px solid #C43670` filled) so all 4 quarters read unmistakably as a graduated stationery ruler.

4. **Mobile Empty State Footer Peek & Bottom Clearance Seam (`Moderate` — `cycle1-390x844-empty.png` & `cycle1-390x844-full.png`):**
   - On `390×844` empty state, footer treetops and clouds peek above the fixed bottom bar (`footer.y = 700px < 844px`); on `1280×800` empty state `footer.y = 788px`.
   - On `390×844` full page, the small right cloud (`bs-footer-cloud-b`) slightly touches the Capybara's balanced blossom-yuzu fruit, and `.bs-canvas` bottom padding leaves a Champagne strip beneath the Sunset ground bar.
   - **Fix:** Raise `.bs-empty-stage` min-height so empty-state footers sit strictly below the fold (`y >= 800px` desktop, `y >= 844px` mobile); hide `.bs-footer-cloud-b` below `640px` for clean mobile sky clearance; move mobile bottom-nav clearance into `.bs-footer-ground` so the Sunset ground bar extends cleanly down behind the bottom bar.

5. **Popover Die-Cut Halo Separation (`Minor–Moderate` — `filters`, `upload`):**
   - Add a crisp flat `0 0 0 3px #FBF4EB` Champagne die-cut outer halo alongside `0 4px 0 #6B1B3D` on `.bs-shelf-card` so floating popovers separate razor-cleanly from dark `#1E1E20` photo mattes underneath without any blur.

6. **Tablet `firstPhotoTop` & Mobile Batch Tray Compactness (`Minor` — `768×1024`, `390×844-select`):**
   - Tighten tablet nav strip + main top padding slightly to bring `768×1024` `firstPhotoTop` from `248px` down to `<= 238px`.
   - Trim vertical padding inside `.bs-batch-bar` on mobile so height drops from `234px` to `<= 218px`, revealing even more of Row 3 while selecting.
