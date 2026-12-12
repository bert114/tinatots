# Design Context

## Target
**Public Landing Page** (`/` when unauthenticated; `/welcome` always-public preview).

- **Locked Scope (editable during implementation):**
  - `apps/client/src/components/landing/LandingPage.jsx`
  - `apps/client/src/components/landing/landing.css`
  - `apps/client/src/components/landing/StorybookIllustrations.jsx` *(additive or landing-only edits; all shared exports must remain backwards-compatible)*
  - `apps/client/src/components/landing/LandingPage.test.jsx` *(update only where intentional copy/structure changes require it)*
- **Out of Scope:** Authenticated workspace (`HomePage`, `Library`, `Albums`, `PhotoBooth`, `StudioEditor`), Clerk auth screens (`/sign-in`, `/sign-up`), shared `storybook.css` / `index.css` tokens affecting other views, backend/API, and `App.jsx` routing.

## User Intent
Elevate the PhotoStudio public landing page to distinctive, high-craft consumer web app quality — making the product's photography value unmistakable within 3 seconds on both desktop and mobile while faithfully expressing the **Cozy Kawaii Stationery / Blossom Storybook** visual world and preserving all existing routing, accessibility, and test contracts.

## Current Design
Rendered baseline captured in `context/landing/screenshots/welcome-1280.png` (desktop) and `context/landing/screenshots/welcome-390.png` (mobile):

- **Layout:** Persistent left Sunset navigation rail (`80px` mobile, `104px` tablet/desktop) separated by a `2.5px` Raspberry Rose rule + Champagne main canvas (`max-width: 1080px` desktop, `680px` mobile/tablet).
- **Hero (`HeroNotchCard`):** Dynamic SVG rounded card with a two-tone Sunset/Champagne wave top and a bottom-right swept notch (`66%` width, `50%` height) holding a floating `SpiralSun`; `SquirrelMascot`, `TwinBudsSticker`, and `FloatingPetalsTop` perch on the top border. Contains `<h1>PhotoStudio</h1>`, `"Your private 5 GB photo vault"`, and a solid `#C43670` `"Create free account"` pill (`/sign-up`). Paired on desktop with decorative `TreesAndSunVignette`.
- **Interactive Bento Row:**
  - **2×2 (mobile) / 4×1 (desktop) Squircle Grid:** Switches a single-line spotlight card (`#bl-spotlight`). Paginated across 2 slides (`Vault & Privacy` and `Create & Export`) via bottom-right pagination dots (`1 / 2 · vault & privacy`).
  - **Dual Wavy `PillWidget`s:** `"start free"` (`/sign-up`, flower + bunny icons) and `"sign in"` (`/sign-in`, tulips + ringed planet icons).
  - **`SegmentedMeter` ("5 GB ready"):** `FoxMascot` perched on a 4-capsule horizontal gauge (`Originals`, `Edited copies`, `Trash`, `Thumbnails`) with click-to-reveal breakdown note (`#bl-meter-note`).
  - **`StripedChecklist`:** Alternating Blush/Champagne rows with toggleable checkboxes (`GPS stripped`, `5 GB quota`, `HEIC batches`, `30-day trash` on Slide 1) and `PeekingChecklistCritters` footer.
- **Scenic Footer:** `FooterTreesLeft`, drifting `PuffyCloud`s, `TwinBudsSticker`, and `ReadingBunnyScene` sitting atop a Sunset ground bar with product metadata and `Sign in` / `Create account` pills.

## Design Direction
Extracted from root `DESIGN.md`, `design_direction.md`, `design_direction_visual_guidelines.md`, and `knowledge-base/06-design-system-and-ui.md`:

- **Aesthetic:** *Cozy Kawaii Stationery (Blush & Raspberry Rose)* — warm printed paper, Sunset binder rails, die-cut vinyl stickers, perched woodland mascots, and uniform `2.5px` inked outlines.
- **Canonical 8-Token Palette (strict — zero `#000000` or `#FFFFFF` in chrome):**
  - Canvas: **Champagne** `#FBF4EB` (`--primitive-champagne`) — page canvas, card interiors, inverse CTA text strictly on `#C43670`.
  - Soft Surface: **Blush** `#FBD9E5` (`--primitive-blush`) — secondary panels, odd stripes.
  - Layered Tint: **Cherry Blossom** `#F9C6D8` / `#FBC2D6` — hover tints, deeper pastel bands.
  - Playful Accent: **Tickle Me Pink** `#F283AF` (`--primitive-tickle-pink`) — interactive highlights, active states, waves (never small light text on top).
  - Primary Ink / Outline / CTA: **Raspberry Rose** `#C43670` (`--primitive-raspberry-rose`) — universal `2.5px` borders, display titles, primary CTA fills, focus indicators.
  - Active Highlight / Rail: **Sunset** `#F3CC97` (`--primitive-sunset`) — left rail, warm header bands, active highlight fills.
  - Body Ink (WCAG AA mandatory): **Deep Berry** `#6B1B3D` (`--primitive-berry-ink`) — small body copy (`12px–14px`) on Blush (`8.74:1`), Sunset, Cherry Blossom, and Tickle Me Pink.
  - Muted Ink: **Muted Mauve** `#9B5672` (`--primitive-mauve-muted`) — secondary captions on Champagne (`4.85:1`; never small text on Blush).
  - **Photo Neutrality Stage:** Matte dark `#1E1E20` (`--color-photo-matte`) **strictly** behind photographic previews, live camera/booth strips, and editor frames so photos never pick up a pink color cast.
- **Typography:** Self-hosted `Fredoka` (`--font-display`, weights 500–700) for display/widget headers + `Nunito` (`--font-sans`, weights 400–900) for body/UI. Lowercase or gentle title case (no shouty all-caps). `tabular-nums` on quotas/numbers.
- **Elevation & Shapes:** Flat sticker depth only — zero blur shadows, zero glassmorphism, zero neon/indigo gradients. Hard offset shadows `0 2px 0 #C43670` (cards/pills) and `0 2px 0 #6B1B3D` (primary `#C43670` CTAs) with tactile `translateY(2px)` press collapse (`prefers-reduced-motion` safe). Concentric radii (`22px–24px` outer panels, `14px–16px` inner tiles, `9999px` pills); avoid nested `border-2` inside `border-2`.

## References
- **Screenshots (current rendered landing page — verified against HEAD `92b28e06`):**
  - `context/landing/screenshots/welcome-1280.png` (Desktop `1280px` above-the-fold)
  - `context/landing/screenshots/welcome-390.png` (Mobile `390px` above-the-fold)
  - *Sibling workspace tone references (read-only):* `test-results/blossom-preview/library-390.png`, `test-results/blossom-preview/sign-in-768.png`
  - *Note on capture coverage:* Live Chrome remote debugging (`DevToolsActivePort`) is currently disabled on the host, so Slide 2, tablet (`768px`), and full-page footer renders were audited via source + existing viewport baselines (`welcome-1280.png`, `welcome-390.png`).
- **Curated External Reference Patterns (for inspiration, not copying):**
  1. **Hobonichi Techo & Japanese Stationery Craft (MUUUUU / Kakimori):** Open-notebook editorial spread rhythm (*Mihiraki*), generous negative space (*Ma*), tactile tabbed/stamped framing, and analog photo-album warmth.
  2. **Playdate (Panic) & Animal Crossing NookPhone UI:** Unapologetic playful charm paired with crisp functional clarity — chunky bordered controls, tactile press physics, and immediate above-the-fold explanation of what the product *does*.
  3. **Lapse / Dispo / Modern Consumer Photo App Heroes:** Showing real photographic artifacts (framed prints, photo booth 3-shot/4-shot strips, album covers, before/after or target-KB proof) above or immediately near the fold so visitors understand the product visually within 3 seconds instead of reading abstract feature labels.
  4. **San-X (Rilakkuma / Sumikko Gurashi) & Neko Atsume:** Mascots physically inhabiting edges (perching on ledges, peeking over frames) without crowding content or disguising non-photo utilities as the main product.

## Current Issues
Synthesized from direct visual inspection of `welcome-1280.png` and `welcome-390.png` plus CSS/JSX audit:

1. **Zero Visual Proof of Photography / Core Product (Major):** The page mimics a generic kawaii phone-launcher widget board (clock + app grid + battery + to-do list) so literally that there is **no visual depiction of photos, albums, Meme Challenge strips, live booth filters, or the Studio Editor**. A visitor cannot tell at a glance what makes PhotoStudio compelling beyond `"Your private 5 GB photo vault"`.
2. **Duplicate Navigation & Broken Active-State Signal (Major):**
   - The left rail repeats the same 4 sections (`library`, `albums`, `booth`, `editor`) as the center squircle grid (`vault`, `albums`, `booth`, `editor`) — even using inconsistent naming (`library` vs `vault`).
   - Because `booth` uses `variant="pink"` by default while the selected state *also* sets fill to Tickle Me Pink (`--color-accent-primary`), both `vault/library` AND `booth` appear highlighted simultaneously in `welcome-1280.png` and `welcome-390.png`.
3. **Competing, Semantically Vague CTAs (Major):** Three auth CTA clusters compete above the fold (`Create free account` in hero, two decorative `PillWidget`s `"start free"` and `"sign in"` with unrelated flower/bunny/tulip/planet icons, and `"sign in"` in the left rail), plus another pair in the footer.
4. **Core Features Hidden Behind Low-Affordance Clicks (Major):**
   - Flagship differentiators — **Live Camera Photo Booth (10 filters)**, **Solo/Duo Meme Challenge strips**, **Non-Destructive Studio Editor**, **Exact Pixel Resize & `<= Target KB` compression**, and **EXIF/GPS-stripped `.zip` export** — are buried inside a single-line spotlight box or hidden behind Slide 2 (`1 / 2 · vault & privacy`).
   - The pagination dots sit under the right-hand checklist, visually detached from the left-hand feature grid they switch.
5. **Unnatural "To-Do List" & Unlabeled "Battery" Metaphors (Moderate–Major):**
   - `StripedChecklist` leaves `"5 GB quota"`, `"HEIC batches"`, and `"30-day trash"` *unchecked* by default and lets visitors uncheck `"GPS stripped"`, reading like a leftover to-do template rather than product proof.
   - `SegmentedMeter` ("5 GB ready") uses tiny `12px` heading text (dwarfed by `"Vault checklist"` next to it), omits visible segment labels, and has no clear affordance signaling that the 4 bars are clickable.
6. **Desktop Balance & Mobile Width Squeeze (Major):**
   - Desktop (`welcome-1280.png`): Wide empty Sunset void to the right of `"PhotoStudio"` in the hero; awkward negative space in the lower hero and disconnected 3-column bento alignments; footer tree/cloud tips peek awkwardly at the bottom edge of `1280×800`.
   - Mobile (`welcome-390.png`): Fixed `80px` left rail consumes `20.5%` of viewport width just to duplicate in-page controls, squeezing the canvas to `278px`, wrapping `"Create free account"` onto two cramped lines inside the 66% hero notch, hiding the scenic art, and slicing `FoxMascot` at the fold.
7. **Token & Elevation Drift vs. `DESIGN.md` (Moderate):**
   - `landing.css` renders small `12px–14px` text in `--color-ink-strong` (`#9B2656`) instead of canonical Deep Berry `--color-ink-body` (`#6B1B3D`), reducing contrast on Blush (`#FBD9E5`) and Sunset (`#F3CC97`).
   - Missing signature flat sticker offset shadows (`0 2px 0 #C43670` / `0 2px 0 #6B1B3D`) and tactile `translateY(2px)` press physics used across the rest of PhotoStudio.

## Component Map
All files live under `apps/client/src/components/landing/`:

- `LandingPage.jsx`: Exports `LandingPage` (default + named) and reusable primitives (`StorybookCard`, `SquircleIcon`, `PillWidget`, `StripedChecklist`, `SegmentedMeter`), plus internal `HeroNotchCard`, `SLIDES` data, `QUOTA_SEGMENTS`, and `RAIL_ITEMS`.
- `landing.css`: Scoped under `.blossom-landing`, consumes shared tokens from `apps/client/src/storybook.css` (imported via `apps/client/src/index.css`). Controls sticky rail, CSS Grid layout (`<360px`, `<640px`, `640–1023px`, `768px+`, `1024px+`), hero notch sizing, meter, checklist, scenic footer, and `prefers-reduced-motion`.
- `StorybookIllustrations.jsx`: Inline `2.5px`-stroke SVG sticker sheet (`vector-effect: non-scaling-stroke`).
  - **Shared outside landing (MUST stay exported & visually intact):** `ReadingBunnyScene` (`ClerkAuthViews`, `PhotoGrid`, `HomePage`), `SquirrelMascot`, `TwinBudsSticker`, `TrashBinIcon`, `CheckmarkSvg` (`PhotoGrid`, `PhotoLightbox`, `HomePage`), `PeekingChecklistCritters` (`PhotoLightbox`, `UploadDropzone`), `FoxMascot` (`QuotaBadge`), `AlbumFolderIcon`, `BoothCameraIcon`, `FloatingPetalsTop`, `FooterTreesLeft`, `PuffyCloud`, `SpiralSun`, `VaultFrameIcon` (`HomePage`).
  - **Landing-only SVGs (safe to refine or replace):** `PillBunnyMascot`, `TreesAndSunVignette`, `EditorDialIcon`, `MailSignInIcon`, `MemeStripIcon`, `TargetKbIcon`, `LiveFilterSunIcon`, `ZipBoxIcon`, `FlowerShutterIcon`, `RingedGlobeIcon`, `BlossomClusterIcon`.
- `LandingPage.test.jsx`: RTL unit tests verifying landmarks, heading, auth links, no "share link" copy, and interactive widget behavior.

## Constraints
- **Built Features ONLY (Zero-Hallucination Copy Rule):** Copy and previews may showcase **ONLY** built v1 features:
  - Clerk auth + SMS 2FA, private `5 GB` vault (originals, edited copies, active 15-min pending uploads & 30-day Trash count; `400px` WebP thumbnails never count; overwrites only add delta).
  - Batch upload up to 25 files (`20 MB` max each; JPEG, PNG, WebP, HEIC/HEIF), capture vs. upload date / EXIF / keyword / format / orientation search.
  - Customizable Albums (event dates, custom cover, sorting, album `.zip` download).
  - Live Camera Photo Booth (10 live filters, countdown, mirror, camera switch, save straight to album) + Solo/Duo Meme Challenge (`1`, `3`, or `4`-shot strips, 3 frame themes, built-in/library/uploads/My Mix decks).
  - Non-destructive Canvas2D Studio Editor (adjustments, transform, text/shape/photo/emoji layers, Undo/Redo, Before/After, exact pixel/aspect resize, strict `<= Target KB` compression: `50 / 100 / 200 / 500 KB` or custom, Save Copy / Overwrite / Revert).
  - Single download & streaming batch `.zip` (up to 25) with EXIF/GPS stripped by default, Web Share API, 30-day Trash auto-purge, installable PWA, deterministic editing (**no AI**).
  - **FORBIDDEN:** Do **not** mention or imply expiring/PIN-protected `ShareLink`s (`/s/:token` — Phase 7D, unbuilt) or AI editing/tagging.
- **Preserved App & Accessibility Contracts:**
  - Keep `<h1>PhotoStudio</h1>` and semantic landmarks (`<nav>`, `<main>`, `<footer>`).
  - Keep `/sign-up` and `/sign-in` routes working; note `apps/client/src/App.test.jsx` (outside locked scope) explicitly asserts `getByRole('heading', { level: 1, name: 'PhotoStudio' })` and a link with accessible name `'start free'` pointing to `'/sign-up'` — preserve a `'start free'` `/sign-up` link!
  - Minimum `44×44px` interactive targets, WCAG 2.1 AA contrast (`#6B1B3D` Deep Berry for small copy on pastels; `#FBF4EB` strictly on `#C43670`), keyboard focus rings, and `prefers-reduced-motion` support.
- **Visual System Guardrails:** No `#000000`/`#FFFFFF` chrome, no blurry drop shadows, no glassmorphism, no new external npm dependencies or remote hotlinked stock images (use inline SVG compositions, CSS stationery geometry, and/or existing local assets under `apps/client/public/memes/` framed on `#1E1E20` matte if photographic samples are shown).
- **Locked Scope:** Do not alter unrelated pages, global shell CSS, or shared illustration exports used by authenticated views.

## Expected Output
Produce a **single, concrete, actionable Creative Direction** for the PhotoStudio Landing Page (do not explore the codebase or write implementation code) covering:

1. **Creative Thesis & Narrative Flow:** How the page transforms from a generic launcher grid into an unmistakable, conversion-focused **Blossom Storybook PhotoStudio** experience (including a clear section-by-section narrative arc from Hero to Footer).
2. **Responsive Architecture (Desktop `>=1024px`, Tablet `640–1023px`, Mobile `<640px`):** Exact layout structure, rail/header decision (resolving desktop duplication and mobile width squeeze), above-the-fold framing, and vertical pacing.
3. **Hero & CTA Hierarchy:** Headline, value proposition framing, primary vs. secondary CTA roles (preserving `'start free'` → `/sign-up` and `/sign-in`), and hero visual centerpiece (showing real PhotoStudio photography/strip/editor craft without breaking Cozy Kawaii Stationery).
4. **Interactive Feature & Quota Showcase Direction:** How to surface all core built features (Vault, Albums, Photo Booth + Meme Challenge strips, Studio Editor + Target-KB, EXIF-stripped `.zip` export, 5 GB Quota rules) cleanly without confusing active states, detached pagination dots, or misleading unchecked to-do checkboxes.
5. **Visual System Specification:** Exact token usage (`#6B1B3D` Deep Berry body ink, `#C43670` `2.5px` strokes, flat `0 2px 0` sticker shadows, `#1E1E20` matte photo frames, typography scale, spacing rhythm, and micro-interaction rules).
6. **Illustration & Visual Asset Direction:** Which existing `StorybookIllustrations.jsx` mascots/scenery stay, where they anchor, and what lightweight new inline SVG / framed photo-strip / stationery UI previews should be composed.
7. **Implementation Guardrails & Visual Acceptance Criteria:** Concrete pass/fail checks for Gemini's planning, implementation, and 3-cycle screenshot → critique → refinement loop.
