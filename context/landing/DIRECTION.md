# PhotoStudio Landing Page: Creative Direction

## 1. Creative Thesis and Narrative Flow

**Thesis: "The Photographer's Desk Spread."** The current page copies a phone launcher: a clock, app icons, a battery and a to-do list. The new page should look like an open stationery planner lying on a desk, with real photo prints, a taped booth strip, a size stamp and a perched mascot. Visitors should see photographs before they read any widget labels. The kawaii world stays as the frame, and the photos become the content.

**Section arc (5 sections, one idea each):**

| # | Section | Visitor learns | Anchor |
|---|---|---|---|
| 0 | **Binder header** (Sunset band) | "This is PhotoStudio. I can sign in or create an account." | — |
| 1 | **Hero desk spread** | "A private photo vault with a booth and an editor. Free 5 GB." | `#top` |
| 2 | **Feature spread** (4 stationery cards, all visible, no switching) | Vault → Albums → Booth & Meme Challenge → Studio Editor | `#vault #albums #booth #editor` |
| 3 | **Quota and privacy spread** | How the 5 GB is counted, and what's private by default | `#privacy` |
| 4 | **Closing CTA and scenic footer** | One last invitation, then the woodland ground bar | — |

Remove these: the left rail, the 4-tile icon switcher, the spotlight card and its pagination dots, the two wavy decorative pills, the checkbox checklist and the clickable battery.

---

## 2. Responsive Architecture

**Rail decision: remove the vertical rail at every breakpoint.** Its Sunset identity moves into a horizontal top band, the binder header, with a 2.5px #C43670 bottom rule. This fixes the duplicated navigation, the double-selected state and the 278px squeeze at 390px.

| | Desktop ≥1024 | Tablet 640–1023 | Mobile <640 |
|---|---|---|---|
| Container | max 1120px, 12-col, 24px gutter, 40px side padding | 8-col, 20px gutter, 32px padding | 1-col, 16px padding (358px content at 390) |
| Header (static, not sticky) | 72px: brand mark (left) · text anchors vault / albums / booth / editor (center) · "sign in" outline pill + "create account" primary pill (right) | 64px: brand · "sign in" + "create account" pills (no anchors) | 56px: brand · "sign in" outline pill only |
| Hero | Text cols 1–5, desk spread cols 6–12, vertically centered | Text stacked above the spread; spread max 560px wide, centered | Text, then CTAs side by side (2 × 171px), then spread at 240px tall |
| Features | Asymmetric bento: row 1 Vault (7) + Albums (5); row 2 Booth (5) + Editor (7) | 2×2, equal columns | Stacked, same order |
| Quota / privacy | Meter card (7) + privacy card (5) | Stacked | Stacked |
| Section gap | 96px | 72px | 56px |

**Fold targets:**
- **1280×800:** the header, h1, tagline, body, both CTAs and the full desk spread with at least one photo, the booth strip and the KB stamp. The top edge of the feature cards should peek in at about 760px.
- **390×844:** the header (56) + h1 + tagline + a shortened body + the CTA row ends at about 430px. The desk spread (240px) is fully visible by about 690px, so no mascot gets sliced at the fold.

Nav anchors are plain links with **no active state** (no scrollspy). This removes any ambiguous "selected" signal.

---

## 3. Hero and CTA Hierarchy

**Copy (verified against built features only):**
- `<h1>PhotoStudio</h1>`
- Tagline (`<p>`, display style): **"your private photo vault, booth & editor"**
- Body, desktop and tablet: *"Upload up to 25 photos at a time, sort them into albums, shoot meme booth strips, and edit to the exact pixel size or file size you need. 5 GB free, with EXIF and GPS stripped on download."*
- Body, mobile (shortened): *"Upload, organize, shoot booth strips and edit to exact sizes. 5 GB free and private."*
- Meta line under the CTAs: *"JPEG, PNG, WebP & HEIC · installs as an app"*

**CTA rules:**

| Location | Primary → /sign-up | Secondary → /sign-in |
|---|---|---|
| Header | "create account" (≥640 only) | "sign in" |
| Hero | **"start free"**: the only link on the page with this accessible name | "sign in" outline pill |
| Closing | "create free account" | "sign in" |
| Footer ground bar | — (none) | — (none) |

There must be **exactly one** "start free" link. Duplicates could break a `getByRole` assertion in `App.test.jsx`.

**Pill specs:**
- Primary: #C43670 fill, #FBF4EB text, Nunito 800 17px, 52px tall, 28px horizontal padding, 9999px radius, shadow `0 2px 0 #6B1B3D`.
- Secondary: #FBF4EB fill, 2.5px #C43670 border, #C43670 text, shadow `0 2px 0 #C43670`.

**Hero centerpiece, the "desk spread"** (a landing-only SVG frame plus HTML images):
- **Notebook frame:** a two-page open notebook. Blush left page, Champagne right page, Sunset spine with 4 binder rings, 2.5px #C43670 outline, 24px radius.
- **Left page:** a framed print. A single photo sits on a #1E1E20 matte, rotated −3°, held by a Cherry Blossom zig-zag washi strip.
- **Right page:** a 4-shot booth strip on #1E1E20 matte, rotated +4°, overlapping the spine. Each frame shows the photo with a different subtle CSS filter.
- **Size stamp:** a round "≤ 100 KB" stamp, Raspberry ink on Champagne, rotated −8°, pinned to the strip's lower corner.
- **Mascots and stickers:** CapybaraMascot (landing-only) perches on the notebook's top edge (left). SpiralSun is a corner sticker (top right). FloatingPetalsTop drifts above.
- **Mobile:** drop the notebook pages and keep the print and the strip overlapping on a Blush squircle, with the stamp. Max height 240px.

---

## 4. Feature and Quota Showcase

**Feature spread.** The section heading is **"one cozy desk for every photo"**. The four cards are always visible and contain no interactive switching. Each card has the same structure: icon and h3 title, then a preview on a #1E1E20 matte, then 2–3 lines of body text, then static fact chips (`<span>`, not buttons, with no hover styles).

| Card | Icon | Preview | Body | Static chips |
|---|---|---|---|---|
| **private vault** | VaultFrameIcon | 3×2 mini photo grid | "Batch upload up to 25 photos, 20 MB each, HEIC included. Search by capture or upload date, EXIF, keyword, format and orientation." | `25 per batch` · `20 MB each` |
| **albums** | AlbumFolderIcon | Stacked folio with a cover photo and a Sunset date tab reading "picnic day" | "Give each album an event date and a custom cover, sort it your way, and download the whole album as a .zip." | `custom cover` · `album .zip` (ZipBoxIcon) |
| **photo booth & meme challenge** | BoothCameraIcon | 3-shot strip in a frame theme, plus a LiveFilterSunIcon chip | "Live camera with 10 filters, countdown, mirror and camera switch, saved straight to an album. Play Solo or Duo meme challenges as 1-, 3- or 4-shot strips in 3 frame themes." | `10 live filters` · `solo · duo` · `1 · 3 · 4 shots` |
| **studio editor** | EditorDialIcon | One photo with a **before / after** toggle (the page's only feature interaction) | "Adjust, transform, and add text, shape, photo and emoji layers with undo and redo. Resize to exact pixels, or compress to 50, 100, 200 or 500 KB or a custom target. Save a copy, overwrite or revert." | `50` `100` `200` `500 KB` (TargetKbIcon) |

**Before / after toggle:** a 2-segment control built from two `<button aria-pressed>` elements, each 44px tall. Pressed state is a #C43670 fill with #FBF4EB text. Unpressed is Champagne with #C43670 text. The photo cross-fades between the plain image and the filtered "after" (200ms, or instant under reduced motion). Since only one segment can be pressed at a time, the state is never ambiguous.

**Quota and privacy spread.** The section heading is **"your 5 GB, counted plainly"**.

**Meter card, "how your 5 GB is counted":**
- A horizontal ruler bar 28px tall with a 2.5px border and a 9999px radius. It has 4 labelled segments: `originals` (#C43670), `edited copies` (#F283AF), `uploads in progress · 15 min` (#F3CC97), and `Trash · 30 days` (Blush with diagonal stripes).
- Labels sit below each segment in #6B1B3D, 14px.
- The segment proportions are illustrative and show no numbers. The meter is `role="img"` with an aria-label listing what counts.
- Beside the bar is a dashed-border chip: `400px thumbnails · never counted`.
- Footnote: *"Overwriting an edit only adds the size difference."*
- MeterCapybaraCamera (landing-only cute capybara holding a camera taking a photo) sits **fully visible** on the bar's right end. Nothing on the meter is clickable.

**Privacy card, "private by default":** a stamped list. Use `<ul>` with Raspberry stamp-tick SVGs (CheckmarkSvg). Do **not** use checkbox inputs.
- Clerk sign-in with SMS 2-step verification
- EXIF & GPS stripped on download by default
- Batch .zip of up to 25 photos
- Send with your device's share menu
- Trash empties itself after 30 days

PeekingCapybaraCritters (toadstool, tiny bud, and peeking capybara with a balanced fruit) peek over the card's top edge.

**Forbidden copy:** share links, link expiry, PINs, and any mention of AI.

---

## 5. Visual System Specification

**Color assignments:**

| Role | Token |
|---|---|
| Page canvas | #FBF4EB |
| Header and footer ground bar | #F3CC97, with a 2.5px #C43670 rule |
| Card surfaces | Alternate #FBF4EB and #FBD9E5 (Vault and Editor on Champagne; Albums and Booth on Blush) |
| Display titles and strokes | #C43670 |
| All body and small text | #6B1B3D (including text on Sunset and Blush). Replace every #9B2656. |
| Secondary meta | #9B5672, only on Champagne and at ≥14px |
| Photo stage | #1E1E20 matte, 8px padding inside the 2.5px #C43670 frame |
| Decoration only | #F283AF, #F9C6D8 (no small text on top) |

**Typography** (lowercase / gentle case, no all-caps):

| Element | Desktop / Tablet / Mobile | Style |
|---|---|---|
| h1 | 64 / 52 / 40px, line-height 1.0 | Fredoka 700, #C43670 |
| Tagline | 26 / 24 / 20px | Fredoka 600, #6B1B3D |
| Section h2 | 36 / 32 / 28px | Fredoka 600, #C43670 |
| Card h3 | 22 / 22 / 20px | Fredoka 600, #C43670 |
| Body | 17 / 17 / 16px, line-height 1.55, max 60ch | Nunito 500 |
| Chips and meta | 14px | Nunito 700–800; `tabular-nums` on every number (5 GB, 25, 20 MB, KB values) |

**Spacing and shape:**
- 8pt spacing scale. Card padding is 24px (20px on mobile). Card internal gap is 16px.
- Concentric radii: outer cards 24px → preview frames 16px → photos 8px → chips and pills 9999px.
- Never nest a bordered element inside another bordered element. Previews use the matte with no second border.

**Elevation and motion:**
- Cards and secondary pills: `0 2px 0 #C43670`. Primary CTA: `0 2px 0 #6B1B3D`.
- Hover: `translateY(-1px)` with a 3px offset. Active: `translateY(2px)` with the shadow collapsed to 0. Duration is 120ms.
- Focus: 3px solid #C43670 outline with a 3px offset. Use #6B1B3D on the Sunset header.
- Ambient motion is limited to the petal drift (12s) and the booth strip settling from 4° to 2° on hover.
- Under `prefers-reduced-motion`, everything is static and only color changes remain.
- No blurred shadows, no glass effects, no gradients other than the existing wave shapes.

---

## 6. Illustration and Asset Direction

**Shared SVGs (keep and re-anchor; do not edit their exports):**

| Asset | Anchor |
|---|---|
| SpiralSun | Hero corner sticker, 56px |
| FloatingPetalsTop | Above the hero spread |
| VaultFrameIcon, AlbumFolderIcon, BoothCameraIcon | Card title icons, 32px. VaultFrameIcon also serves as the brand mark at 28px. |
| CheckmarkSvg | Privacy stamp ticks |
| TwinBudsSticker | Beside the closing CTA |
| FooterTreesLeft, PuffyCloud | Footer scene, grounded on the bar with the full canopy visible (no peeking treetops) |

Not rendered on the landing page: TrashBinIcon, SquirrelMascot, FoxMascot, PeekingChecklistCritters, ReadingBunnyScene. All stay exported and unchanged for shared authenticated views.

**Landing-only SVGs:**
- **Reuse** as card or chip icons: EditorDialIcon, TargetKbIcon, MemeStripIcon, LiveFilterSunIcon, ZipBoxIcon.
- **Stop rendering**: TreesAndSunVignette, PillBunnyMascot, FlowerShutterIcon, RingedGlobeIcon, BlossomClusterIcon, MailSignInIcon. Delete them only if no imports remain.

**New lightweight additions:**
- `CapybaraMascot`: landing-only cute loafing capybara perched on the hero notebook's top-left edge (Sunset coat, blocky snout, tiny rounded ears, calm zen eyes, balanced pink blossom-yuzu fruit, 2.5px Raspberry Rose outline).
- `MeterCapybaraCamera`: landing-only cute seated capybara perched on the right end of the 5 GB quota ruler, holding a kawaii camera taking a picture with a pink flash sparkle.
- `PeekingCapybaraCritters`: landing-only toadstool, tiny bud, and peeking flat-topped capybara with balanced blossom-yuzu perched flush along the Privacy card top border.
- `FooterCapybaraCameraScene`: landing-only cute capybara sitting on the woodland tree stump, holding a retro camera toward the trees with flash sparkles.
- `NotebookSpread`: an SVG frame with pages, a spine and rings.
- `WashiTape`: a zig-zag strip in Cherry Blossom or Sunset.
- `SizeStamp`: a round stamp showing "≤ 100 KB".
- `BoothStrip`: HTML that composes 3 or 4 matte-framed images.
- `QuotaRuler`: HTML or SVG.

**Photos:**
- Hero desk spread uses custom EXIF-stripped local photos under `apps/client/public/landing/` (`hero-main.jpg` for the main framed print, `hero-strip-1.jpg`..`hero-strip-4.jpg` for the hero booth strip).
- Feature Spread previews continue using existing images from `apps/client/public/memes/`.
- No external images and no new packages.
- Set explicit width and height on every image. Hero images use eager loading; everything below the fold uses `loading="lazy"`.
- The compositions are decorative: wrap them in `aria-hidden` and give the images `alt=""`, since the copy already carries the meaning.

---

## 7. Guardrails and Visual Acceptance Criteria

**Contracts (any failure blocks the work):**
- [ ] `<h1>PhotoStudio</h1>`, plus `<nav>`, `<main>` and `<footer>` landmarks.
- [ ] Exactly one link named "start free" → `/sign-up`. At least one link → `/sign-in`.
- [ ] Every interactive target is at least 44×44px. Focus rings are visible. Tab order runs header → hero CTAs → toggle → closing CTAs.
- [ ] No #000 or #FFF in chrome. All small text is #6B1B3D. #FBF4EB text appears only on #C43670.
- [ ] Every photo sits on a #1E1E20 matte.
- [ ] No checkbox inputs, no pagination dots, no rail, and no element shows a "selected" state except the pressed before/after segment.
- [ ] No copy mentions share links, expiry, PINs or AI.
- [ ] Shared SVG exports are unchanged, and edits stay within the 4 files in scope.

**Tests (`LandingPage.test.jsx`):**
- Landmarks and the h1.
- The "start free" href and the sign-in href.
- `queryAllByRole('checkbox')` returns 0.
- All 4 feature h3s are present.
- The before/after `aria-pressed` toggle works.
- A regex check finds no matches for `/share ?link|\bAI\b|PIN/`.
- Run `npm test`, `npm run lint` and `npm run build`. Run `kb:verify` only if docs are touched.

**3-second test:** screenshots at 1280×800, 768×1024, 390×844 and 320×640.
- [ ] The first viewport shows the h1, the tagline, "start free" and at least one real photo plus the booth strip, at every size.
- [ ] No horizontal overflow at 320px. The CTAs stay on one line each at 390px, side by side.
- [ ] No mascot is cut off by the fold or a container edge. The footer canopy is fully grounded.
- [ ] Desktop hero: there is no empty void. The text and the spread are vertically balanced within ±24px.

**3-cycle loop:**
1. **Structure:** remove the rail, build the header, hero grid, bento spans and section rhythm. Critique the layout balance and fold targets.
2. **Craft:** add the desk spread, matte frames, washi tape, stamp, quota ruler and mascot anchors. Critique the 3-second read and the overlaps.
3. **Polish:** tune tokens, contrast, shadows and press states, the reduced-motion path, and the 320px edge case. Stop when every box above is checked, or report the remaining blockers.

**What I couldn't check:** I worked only from this brief and the two screenshots. I haven't confirmed the filenames under `/memes/`, the exact assertions in `App.test.jsx`, or whether the in-app filter names match any CSS approximation. That's why the strip is left unlabelled and the copy only says "10 live filters".