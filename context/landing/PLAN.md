# PhotoStudio Public Landing Page — Implementation Plan

**Source Creative Direction:** `context/landing/DIRECTION.md`  
**Locked Editable Scope:**
- `apps/client/src/components/landing/StorybookIllustrations.jsx`
- `apps/client/src/components/landing/LandingPage.jsx`
- `apps/client/src/components/landing/landing.css`
- `apps/client/src/components/landing/LandingPage.test.jsx`

---

## 1. Visual & Structural Architecture

Replace the vertical Sunset navigation rail and launcher-widget grid with **"The Photographer's Desk Spread"**: a 5-section editorial stationery flow on Champagne (`#FBF4EB`) framed by a static Sunset (`#F3CC97`) binder header and scenic woodland footer.

### Breakpoint Matrix
- **Desktop (`>=1024px`)**: `max-width: 1120px`, 12-col CSS Grid, `24px` gutter, `40px` horizontal padding, `96px` section spacing.
  - Header (`72px` static): brand (`VaultFrameIcon` 28px + `PhotoStudio`) left · plain anchor links (`vault`, `albums`, `booth`, `editor` — no active/scrollspy state) center · `sign in` outline pill + `create account` primary pill right.
  - Hero: copy & CTAs in cols `1–5`, Desk Spread centerpiece in cols `6–12`, vertically centered within `±24px`. First viewport (`1280×800`) frames full header, hero copy, both CTAs, full open-notebook spread, and top edge of Feature Spread peeking around `760px`.
  - Feature Spread: asymmetric bento — Row 1 `private vault` (7 cols, Champagne) + `albums` (5 cols, Blush); Row 2 `photo booth & meme challenge` (5 cols, Blush) + `studio editor` (7 cols, Champagne).
  - Quota & Privacy Spread: `how your 5 GB is counted` meter card (7 cols, Champagne) + `private by default` stamped card (5 cols, Blush).
- **Tablet (`640px–1023px`)**: 8-col container, `20px` gutter, `32px` padding, `72px` section spacing.
  - Header (`64px`): brand + `sign in` and `create account` pills (anchors hidden).
  - Hero: copy stacked above Desk Spread (`max-width: 560px`, centered).
  - Feature Spread: 2×2 equal columns (`repeat(2, minmax(0, 1fr))`).
  - Quota & Privacy Spread: stacked.
- **Mobile (`<640px`)**: 1-col stack, `16px` padding (`358px` content width at `390px`), `56px` section spacing.
  - Header (`56px`): brand + `sign in` outline pill only.
  - Hero: h1 (`40px`), tagline (`20px`), shortened body copy, side-by-side CTAs (`2 × equal width`, single-line at `390px` and `320px`), meta line, compact Blush squircle Desk Spread (`<=240px` tall) fully visible above the `844px` fold with no sliced mascot.
  - Feature Spread & Quota/Privacy Spread: stacked in order.

---

## 2. Section-by-Section Component Plan

### Section 0: Binder Header (`<header>` + `<nav aria-label="Primary sections">`)
- Sunset `#F3CC97` background, `2.5px solid #C43670` bottom rule.
- Brand mark (`VaultFrameIcon` 28px + `PhotoStudio` in Fredoka 700 `#C43670`).
- Desktop anchors: `#vault`, `#albums`, `#booth`, `#editor` (Nunito 700, `#6B1B3D`, `min-height: 44px`, no selected state).
- Auth links: `sign in` (`/sign-in`, outline pill) + `create account` (`/sign-up`, primary pill, `>=640px` only).
- Focus rings on Sunset use `3px solid #6B1B3D` (`outline-offset: 3px`).

### Section 1: Hero Desk Spread (`<section id="top">`)
- **Left Copy Column:**
  - `<h1>PhotoStudio</h1>` (Fredoka 700 `#C43670`, 64/52/40px, line-height 1.0).
  - Tagline: `your private photo vault, booth & editor` (Fredoka 600 `#6B1B3D`, 26/24/20px).
  - Body (desktop/tablet): `"Upload up to 25 photos at a time, sort them into albums, shoot meme booth strips, and edit to the exact pixel size or file size you need. 5 GB free, with EXIF and GPS stripped on download."`
  - Body (mobile `<640px`): `"Upload, organize, shoot booth strips and edit to exact sizes. 5 GB free and private."`
  - CTA Row:
    - Primary: `<Link to="/sign-up">start free</Link>` — **sole** link with accessible name `start free` (52px tall, `#C43670` fill, `#FBF4EB` text, `0 2px 0 #6B1B3D` shadow).
    - Secondary: `<Link to="/sign-in">sign in</Link>` (52px tall, `#FBF4EB` fill, `2.5px #C43670` border, `#C43670` text, `0 2px 0 #C43670` shadow).
  - Meta: `JPEG, PNG, WebP & HEIC · installs as an app` (Muted Mauve `#9B5672` on Champagne, 14px, Nunito 700).
- **Right Desk Spread (`aria-hidden="true"`):**
  - Desktop/Tablet: `NotebookSpreadSvg` frame (Blush left page, Champagne right page, Sunset spine with 4 binder rings, `2.5px #C43670` outline, `24px` radius, `0 2px 0 #C43670` shadow).
    - Left page: Framed portrait `/memes/duo-half-heart.jpg` on `#1E1E20` matte (`8px` padding, `16px` outer / `8px` inner radius, rotated `-3deg`), held at top by `WashiTapeSvg` (`tone="blossom"`).
    - Right page: 4-shot `BoothStrip` on `#1E1E20` matte (rotated `+4deg`, settles to `+2deg` on hover, overlaps spine slightly) using `/memes/solo-side-eye.jpg`, `/memes/solo-shocked-gasp.jpg`, `/memes/solo-smug-sip.jpg`, and `/memes/solo-chaos-smile.jpg` with 4 distinct subtle CSS filter looks (clean, warm film, cool studio, crisp mono).
    - Lower-right corner of strip: `SizeStampSvg` (`≤ 100 KB`, Raspberry ink on Champagne, rotated `-8deg`).
    - Perched mascots/stickers: `SquirrelMascot` on top-left notebook edge, `SpiralSun` (56px) top-right corner, `FloatingPetalsTop` drifting gently (12s) above.
  - Mobile (`<640px`): Blush squircle (`border: 2.5px solid #C43670`, `border-radius: 24px`, `0 2px 0 #C43670`), overlapping framed print + compact 3-frame booth strip on `#1E1E20` matte + `SizeStampSvg` + perched `SquirrelMascot` and `SpiralSun`, constrained to `<=240px` height.
  - All hero `<img>` elements carry `alt=""`, explicit `width` & `height`, and `loading="eager"`.

### Section 2: Feature Spread (`one cozy desk for every photo`)
4 always-visible stationery cards (no tabs, no switching, no nested borders inside cards):
1. **`#vault` — `private vault`** (Champagne, `VaultFrameIcon`):
   - Preview: 3×2 mini photo grid on `#1E1E20` matte (6 local `/memes/*.jpg`, `loading="lazy"`).
   - Body: `"Batch upload up to 25 photos, 20 MB each, HEIC included. Search by capture or upload date, EXIF, keyword, format and orientation."`
   - Static chips (`<span>`): `25 per batch`, `20 MB each`.
2. **`#albums` — `albums`** (Blush, `AlbumFolderIcon`):
   - Preview: Stacked folio with Sunset date tab reading `picnic day` above a `#1E1E20` matte cover photo (`/memes/duo-sunshine-deadpan.jpg`).
   - Body: `"Give each album an event date and a custom cover, sort it your way, and download the whole album as a .zip."`
   - Static chips: `custom cover`, `album .zip` (`ZipBoxIcon`).
3. **`#booth` — `photo booth & meme challenge`** (Blush, `BoothCameraIcon`):
   - Preview: 3-shot strip in a warm Cozy Kawaii frame holding 3 matte-mounted booth shots (`/memes/solo-side-eye.jpg`, `/memes/duo-whisper-gossip.jpg`, `/memes/solo-shocked-gasp.jpg`) + decorative `LiveFilterSunIcon` sticker chip.
   - Body: `"Live camera with 10 filters, countdown, mirror and camera switch, saved straight to an album. Play Solo or Duo meme challenges as 1-, 3- or 4-shot strips in 3 frame themes."`
   - Static chips: `10 live filters` (`LiveFilterSunIcon`), `solo · duo`, `1 · 3 · 4 shots` (`MemeStripIcon`).
4. **`#editor` — `studio editor`** (Champagne, `EditorDialIcon`):
   - Preview: Single portrait (`/memes/duo-caught-looking.jpg`) on `#1E1E20` matte with overlaid cross-fading `"before"` (flat neutral grade) vs `"after"` (warm studio-adjusted grade + subtle framed crop feel, 200ms opacity transition) controlled by a 2-segment `<button aria-pressed>` toggle (`before` / `after`, each `min-height: 44px`). Pressed: `#C43670` fill + `#FBF4EB` text. Unpressed: `#FBF4EB` fill + `#C43670` text.
   - Body: `"Adjust, transform, and add text, shape, photo and emoji layers with undo and redo. Resize to exact pixels, or compress to 50, 100, 200 or 500 KB or a custom target. Save a copy, overwrite or revert."`
   - Static chips: `50` `100` `200` `500 KB` (`TargetKbIcon`).

### Section 3: Quota & Privacy Spread (`your 5 GB, counted plainly`)
- **Meter Card (`how your 5 GB is counted`, Champagne):**
  - `FoxMascot` perched fully visible above the right end of the ruler bar.
  - `QuotaRuler` (`role="img"` with full breakdown `aria-label`, `28px` tall pill track, `2.5px solid #C43670` border, `9999px` radius, non-interactive): 4 illustrative segments (`originals` `#C43670`, `edited copies` `#F283AF`, `uploads in progress · 15 min` `#F3CC97`, `Trash · 30 days` Blush with crisp inline-SVG diagonal hatch pattern — zero CSS gradients).
  - Legend labels (`#6B1B3D`, `14px`, Nunito 700) positioned cleanly beneath the bar.
  - Dashed-border chip: `400px thumbnails · never counted`.
  - Footnote: `"Overwriting an edit only adds the size difference."`
- **Privacy Card (`private by default`, Blush):**
  - `PeekingChecklistCritters` anchored on the top edge of the card.
  - Stamped `<ul>` (zero `<input type="checkbox">` elements) with Raspberry `CheckmarkSvg` stamp circles:
    - `Clerk sign-in with SMS 2-step verification`
    - `EXIF & GPS stripped on download by default`
    - `Batch .zip of up to 25 photos`
    - `Send with your device's share menu`
    - `Trash empties itself after 30 days`

### Section 4: Closing CTA & Scenic Footer
- **Closing CTA section (inside `<main>`):**
  - `TwinBudsSticker` beside display heading (`ready for a calmer photo desk?`), short verified subtitle (`5 GB private storage, free to start — installs right on your home screen.`), and `create free account` (`/sign-up`) + `sign in` (`/sign-in`) pills.
- **Scenic Footer (`<footer>`):**
  - Full-height woodland scene (`FooterTreesLeft`, two drifting `PuffyCloud`s, `ReadingBunnyScene`) grounded solidly on the Sunset ground bar with full canopy visible.
  - Sunset `#F3CC97` ground bar with `2.5px solid #C43670` top rule and metadata text only (`PhotoStudio · private 5 GB vault · Clerk SMS 2-step verification · installable PWA`) in `#6B1B3D` — zero duplicate CTA links.

---

## 3. Illustration Asset Updates (`StorybookIllustrations.jsx`)
- **Keep exported & unchanged:** `SquirrelMascot`, `FoxMascot`, `PeekingChecklistCritters`, `ReadingBunnyScene`, `FloatingPetalsTop`, `TwinBudsSticker`, `SpiralSun`, `FooterTreesLeft`, `PuffyCloud`, `VaultFrameIcon`, `AlbumFolderIcon`, `BoothCameraIcon`, `TrashBinIcon`, `CheckmarkSvg`.
- **Keep & reuse on landing:** `EditorDialIcon`, `MemeStripIcon`, `TargetKbIcon`, `LiveFilterSunIcon`, `ZipBoxIcon`.
- **Remove unused landing-only SVGs (verified 0 external imports):** `PillBunnyMascot`, `TreesAndSunVignette`, `MailSignInIcon`, `FlowerShutterIcon`, `RingedGlobeIcon`, `BlossomClusterIcon`.
- **Add new landing SVGs:** `NotebookSpreadSvg`, `WashiTapeSvg`, `SizeStampSvg`.

---

## 4. Verification & 3-Cycle Visual Loop Plan
1. Update `LandingPage.test.jsx` to verify landmarks, `<h1>PhotoStudio</h1>`, exact single `'start free'` → `/sign-up` link, `/sign-in` links, `0` checkboxes, all 4 feature `<h3>`s, interactive before/after `aria-pressed` toggle, and zero matches for `/share ?link|\bAI\b|PIN/`.
2. Run `npm test`, `npm run lint`, and `npm run build`.
3. Capture real rendered screenshots via headless Chrome against local Vite `/welcome` at `1280×800`, `768×1024`, `390×844`, and `320×640` (viewport + full-page + before/after state), plus DOM geometry audit.
4. Execute up to 3 inspect → `context/landing/CRITIQUE.md` → refine cycles until every acceptance check in `DIRECTION.md` §7 passes.
