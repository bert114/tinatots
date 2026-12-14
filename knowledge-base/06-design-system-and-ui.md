# 06 — Design System & UI Component Contracts

> Synced with root [DESIGN.md](../DESIGN.md) (binding Cozy Kawaii Stationery aesthetic) and verified against `apps/client/src/components/`.

---

## 1. Aesthetic Direction — Cozy Kawaii Stationery (Blush & Raspberry Rose)

PhotoStudio uses a **printed stationery & sticker-sheet** aesthetic — warm Champagne paper, Blush planner cards, Sunset highlight pills, and crisp Raspberry Rose ink outlines — while keeping real photographs and live camera feeds on neutral matte charcoal (`#1E1E20`).

The landing page, workspace, auth views, and editor share Blossom tokens from `apps/client/src/storybook.css`. The persistent rail uses Sunset, panels use Champagne or Blush, and photo stages use neutral matte. The editor inspector stacks below the image on smaller screens and sits beside it on desktop.

### Canonical 8-Token Palette

| Role | Name | Hex | Verified Usage & WCAG AA Rules |
| --- | --- | --- | --- |
| Canvas | Champagne | `#FBF4EB` | Page background, elevated card interiors, light text **strictly on `#C43670`** solid CTAs |
| Soft Surface | Blush | `#FBD9E5` | Control decks, inspectors, card frames |
| Layered Tint / Danger Fill | Cherry Blossom | `#FBC2D6` | Hover tints, zebra contrast bands, destructive action button fill (`DESTRUCTIVE_BTN`) paired with `#6B1B3D` ink |
| Playful Accent | Tickle Me Pink | `#F283AF` | Hover fills on primary CTAs, completed strip steps, accent waves (pair text/icons with `#6B1B3D`) |
| Primary Ink / Outline / CTA | Raspberry Rose | `#C43670` | Signature `2.5px` sticker borders, primary CTA fills, display headings, focus rings |
| Active Highlight | Sunset | `#F3CC97` | Navigation rail, active toggle/tab/selected filter & preset fills (always paired with `#6B1B3D` ink) |
| Body Ink | Deep Berry | `#6B1B3D` | Mandatory for small text (`12px–14px`) on Blush (`#FBD9E5`, `8.74:1`), Cherry Blossom (`#FBC2D6`), Pink (`#F283AF`), and Sunset (`#F3CC97`) |
| Muted Ink / Secondary Border | Muted Mauve | `#9B5672` | Secondary captions on Champagne (`#FBF4EB`, `4.85:1` AA text pass) and `>=3.0:1` WCAG 1.4.11 non-text borders on `#FBD9E5` (`4.08:1` — **never** small text on Blush!) |

### Non-Negotiable Visual Guardrails
1. **No `#000000` or `#FFFFFF`** in chrome surfaces; no blurry drop shadows, glassmorphism, or `backdrop-blur`.
2. **Flat Sticker Elevation:** `border-2 border-[#C43670]` + zero-blur offset shadow `shadow-[0_2px_0_#C43670]` (primary CTAs: `shadow-[0_2px_0_#6B1B3D]`) with tactile press physics (`active:translate-y-[2px] active:shadow-none`, disabled under `motion-reduce:`).
3. **Concentric Radii:** Outer panels `rounded-[24px]`, inner groups/cards `rounded-[16px]` or `rounded-[14px]`, pills `rounded-full`. Avoid redundant nested `border-2` cards inside `border-2` containers.
4. **Photo Neutrality:** Matte dark `#1E1E20` sits **strictly** behind photo thumbnails (`PhotoGrid`), live camera & reference preview (`PhotoBoothView`, `MemeReferenceStage`), `PhotoLightbox`, and `StudioEditorModal` canvas so colors render accurately.
5. **Typography & Touch Targets:** Self-hosted variable `Nunito` (`apps/client/public/fonts/`), `tabular-nums` on counts/quotas/timers, minimum `44×44px` (`min-h-11 min-w-11`) interactive tap targets.

---

## 2. Preserved Component & Accessibility Contracts

### `HomePage.jsx` (`apps/client/src/components/home/HomePage.jsx`)
- Export signature: `HomePage({ view = null, user = null, isMeLoading = false, isMeError = false })`.
- Preserved navigation tablist: `role="tablist"` (`aria-label="Gallery view"`), tabs `library`, `albums`, `booth`, `trash` (`id="tab-<id>"`, `aria-controls="panel-<id>"`, panel `id="panel-<id>"`).
- Keeps `.gallery-popover-layer` / `.gallery-popover-notch` / `.gallery-popover-content` classes defined in `apps/client/src/index.css`.
- Mobile booth chrome hides empty `.gallery-dock-bay` (`hidden sm:flex`) to reclaim vertical space above the live camera.

### `PhotoBoothView.jsx`, `BoothSetupWizard.jsx`, `BoothFullscreenCaptureStage.jsx` & Meme Challenge (`apps/client/src/components/booth/`)
- **Guided Pre-Capture Setup (`BoothSetupWizard.jsx` + `BoothSetupPicPicker.jsx`):** `PhotoBoothView` defaults to `initialStage = 'setup'` with the camera kept **off** (`getUserMedia` gated until the user explicitly clicks **`Open Camera`**). Uses forward-only step lists via `getBoothSetupSteps({ mode })` (`['mode', 'timer']` for **Classic Booth** — 2 steps; `['mode', 'poses', 'timer']` for **Meme Challenge** Solo or Duo — 3 steps), selecting options in place with zero mixed auto-advance:
  1. `Mode & Players` (`Classic Booth` | `Meme Challenge`, revealing inline `Solo` | `Duo` + inline `Show P1 | P2 framing guide` toggle with `DuoGuideMiniPreview` before advancing; Step 1-only full-width non-truncated `Use last setup` / `Skip` shortcut via `booth-setup-storage.js`).
  2. `Shots & Poses` (Meme only: inline `1 Shot` | `3-Strip` | `4-Strip` segmented control above `BoothSetupPicPicker`, which provides a persistent numbered `#1`–`#4` selected poses tray with `←`/`→` reorder, `×` remove, and explicit tap-slot-to-replace that never silently overwrites full slots; canonical roving-focus ARIA `tablist` with `data-tab-id`, `aria-controls`, and `role="tabpanel"` ordered `Built-in` | `Library` | `Uploads` | `My Mix` with 1-line tab context cues; Heart `My Mix` toggles on every tile; compact `<select>` album chooser; optional upload naming, `Save set as album`, and dismissible `uploadErrors`; and an orphan-free **6-per-page** `grid-cols-2 sm:grid-cols-3` matte `#1E1E20` `object-contain` thumbnail grid).
  3. `Timer & Ready` (`Off` | `3s` | `5s` | `10s` with `Off` disabled for multi-shot strips, compact editable session summary with 1-click `Edit mode` / `Edit poses` jumps, and one explicit **`Open Camera`** CTA). `← Setup` re-entry opens directly on `'timer'` (`initialStepId="timer"`) without wiping `plannedMemeQueue`; switching `Solo ↔ Duo` preserves custom/library photos and provides a 1-click `Undo` notice when opposite-player built-in poses are cleared.
- **Fullscreen 50/50 Split Capture Stage (`BoothFullscreenCaptureStage.jsx` + `MemeReferenceStage.jsx`):** Entering capture mounts a true full-viewport overlay (`fixed inset-0 z-40 h-dvh w-screen`, locking `document.body` scroll) while keeping `<canvas ref={rawCanvasRef} />`, `<canvas ref={canvasRef} />`, and the shutter flash mounted at the top level of `PhotoBoothView`.
  - **Meme Challenge 50/50 Split:** Responsive 2-pane split (`grid-rows-2` top/bottom 50/50 on `<md`, `md:grid-cols-2 md:grid-rows-1` side-by-side 50/50 on `>=768px`) separated by a crisp `2px` `#C43670` divider. Reference pane (`MemeReferenceStage.jsx`) displays the unobstructed, uncropped reference (`object-contain` on `#1E1E20`), strictly three visibly labeled top controls (`← Setup`, `Pose: <Title> ↔`, and direct `Exit` back to Library), and a single bottom pose/Duo role tip pill (`data-pose-tip="true"`, rendering `p1Hint · p2Hint` in Duo mode or `poseTip`). Camera pane (`object-cover`) owns all visibly labeled camera controls (`Timer`, `Mirror`, `Filters`, `Flip` when multi-cam, and `Options`) — zero icon-only mystery buttons — plus `top-16` Duo `P1`/`P2` badges, an enlarged countdown ring (`h-24 w-24 sm:h-28 sm:w-28`), and a scrimmed bottom-left `lg+` privacy pill (`bg-[#1E1E20]/90`).
  - **Classic Booth Fullscreen:** 100% full-viewport live camera preview (`object-cover` on `#1E1E20`) with visibly labeled `← Setup`, `Exit`, `Timer`, `Mirror`, `Flip`, `Filters`, and responsive floating shutter.
  - **Hoisted Focus-Trapped Overlays & Mobile Top-Half Docking:** `#booth-timer-popover`, `#meme-session-setup-popover`, `#booth-filters-drawer`, and `#meme-deck-drawer` render outside `cameraPane`'s `overflow-hidden` using `useDialogFocusTrap` (`aria-modal="true"`, Escape-to-close + focus restore). On `<md` Meme Split capture, `#booth-filters-drawer`, `#booth-timer-popover`, and `#meme-session-setup-popover` dock to the **top half** (`top-0 max-h-[50dvh]`) with a transparent camera backdrop so the bottom live camera stays 100% visible while tuning filters or options (Classic Booth mobile docks filters in a compact `max-h-[44dvh]` bottom sheet). `#meme-deck-drawer` shows `Editing Shot #N of M` with `#1..#M` slot pills for multi-shot strips and embeds `MemePickerPanel` with canonical `Built-in` | `Library` | `Uploads` | `My Mix` tab order, `object-contain` thumbnails, zero nested desktop scroll traps, dismissible `uploadErrors`, and a `<select>` album chooser when `albums.length > 4`.
  - **Bottom Pose/Shot Queue Dock & Single-Source Strip Status:** Floating capsule displays `#1..#N` shot-order pills with a visibly labeled `Roll` button above the shutter; `countdownHudElement` serves as the single authoritative strip status banner during intermission/pause (`stageStatusPill` is reserved strictly for `Connecting camera` / `Camera offline`).
  - **Capture → Review Exit:** Finishing a shot or strip exits fullscreen automatically into the normal PhotoStudio shell **Review & Save** view; `Retake`, `Retake All`, `Take Another`, or `Retake #N` re-enters fullscreen capture reusing the warm `getUserMedia` stream.
- **Sticky Mobile Review & Distilled Action Deck (`PhotoBoothView.jsx` + `MemeReviewControls.jsx`):** On `<lg`, the composite preview is sticky (`sticky top-2 z-20`, `max-h-[38dvh]`) with `boothNotice` immediately beneath it and the 2-tab `Frame & Layout` | `Filters` inspector directly below so tweaks stay visible live; on `lg+`, CSS Grid places Preview + Notice + Action Deck on the left and a sticky `344px` inspector on the right. Hides the `"Original"` filter pill when unfiltered, shows an explicit `Updating preview…` busy badge (`aria-busy`) during async recompositing, uses `"Badges & Captions: On/Off"` with contextual helper text and `object-contain` `Retake #N` thumbnails, and distills Review into three calm rows: Primary (`Save to Library` with album target / `Save New Copy` + grouped `Download | Share`), Album (`<select>` + `Add to Album` / `In Album` + `New Album`), and Secondary (`Retake All` / `Retake` / `Take Another`, `Edit in Studio` / `Save & Edit in Studio`, `View in Library`). Post-save edits arm `hasUnsavedMemeEditsAfterSave` discard guards.
- **Canvas & Compositor (`meme-compositor.js` + `meme-presets.js`):** Every Cloudinary image load MUST set `crossOrigin = "anonymous"`. `buildMemeCardSvg` leaves the top-left corner clear so compositor `MEME` / `#1 MEME` pills never collide with baked SVG text. `grid_2x2` outputs `1600×1176` (`345×345` `1:1` slots, `slotRadius: 14`); `vertical_strip` widens 1-shot slots to `936×774`.

### `AlbumsView.jsx` & `StudioEditorModal.jsx`
- `AlbumsView.jsx` uses `useDialogFocusTrap` (`apps/client/src/lib/use-dialog-focus-trap.js`) with `inert` background handling, `Tab` trapping, and trigger-ref focus return on `AddPhotosModal` (infinite paginated `limit: 60`) and `DeleteAlbumDialog`.
- `StudioEditorModal.jsx` renders non-destructive adjustments, layers (`text`, `emoji`, `shape`, `photo`), Undo/Redo, Before/After compare, pixel/aspect resizing, and `target-kb.js` iterative compression in native Canvas2D.

## Classic Booth accessories

The existing Filters drawer includes an Accessories fieldset with Off, Sunglasses, and Cowboy Hat. One accessory is selected before capture. Status text announces loading, tracking loss, and errors. Retry and Off provide recovery. Review keeps the captured fit while color changes remain available. Compare Original hides both color and accessories.

Hold to compare also appears when an accessory is selected with the Original color preset. Missing worker, bitmap, or OffscreenCanvas support produces an early unsupported-browser message while ordinary capture remains available.

Sunglasses mount at the eye line and use the nose bridge for depth. The Cowboy Hat mounts above the forehead and sits back over the head. Live tracking smooths position, rotation and scale. Capture fits the accessory to the full frozen camera frame, then applies the same centered crop and mirror as the photo.

## Library slideshow

The lightbox shows Play, Pause or Replay when Library navigation contains at least two photos. Playback starts paused and waits five seconds after each image loads. It stops at the last loaded photo. Info, manual navigation, edits, exports, image errors and hidden tabs pause playback. Closing removes its timer. Mobile titles and action controls wrap onto separate rows. No extra pages are fetched for playback.

## Albums

Albums borrow the folder tabs and capybara from Welcome. The index joins the heading and its controls in one section above two columns on phones and tablets and three on desktop. The search field opens leftward from the magnifying-glass button and receives focus. On phones, the field uses the space occupied by Sort and New Album until search closes. Escape closes the field and returns focus to the button. Reduced motion opens the field immediately. Date tabs sit above 4:3 covers on neutral matte, with an illustrated placeholder for albums without a cover. Detail pages group photo sort with album actions and use matching frames at the same breakpoints. The New Album form opens in the page below its toolbar so it can scroll above mobile navigation. Add Photos and Delete Album retain their modal keyboard and focus behavior.
