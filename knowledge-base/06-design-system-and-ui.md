# 06 — Design System & UI Component Contracts

> Synced with root [DESIGN.md](../DESIGN.md) (binding Cozy Kawaii Stationery aesthetic) and verified against `apps/client/src/components/`.

---

## 1. Aesthetic Direction — Cozy Kawaii Stationery (Blush & Raspberry Rose)

- Library opens **Edit booth print** for Booth-generated filenames. Users can preview Strip, Film or Instant frames on Cream, Blush or Midnight paper and save a separate Library copy. Standard Meme Challenge exports support photos alone or paired references from the flattened original. Studio tools remain available.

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
- The shared workspace header and landing page brand use the decorative camera-holding capybara. Sign-in and sign-up reuse it on the bookplate. Keep it clear of full-screen camera and photo content.
- Export signature: `HomePage({ view = null, user = null, isMeLoading = false, isMeError = false })`.
- Preserved navigation tablist: `role="tablist"` (`aria-label="Gallery view"`), tabs `library`, `albums`, `booth`, `trash` (`id="tab-<id>"`, `aria-controls="panel-<id>"`, panel `id="panel-<id>"`).
- Keeps `.gallery-popover-layer` / `.gallery-popover-notch` / `.gallery-popover-content` classes defined in `apps/client/src/index.css`.
- Mobile booth chrome hides empty `.gallery-dock-bay` (`hidden sm:flex`) to reclaim vertical space above the live camera.

### `PhotoBoothView.jsx`, `BoothSetupWizard.jsx`, `BoothFullscreenCaptureStage.jsx` & Meme Challenge (`apps/client/src/components/booth/`)

- **Built-in poses** — Setup and capture offer Cat Reactions (default), Main Lab and All collections. Cat Reactions starts with Tearful Thumbs Up for Solo (seven photos) and The Side-Eye for Duo (four photos with separate P1 and P2 hints). Main Lab has 40 public reactions with Taglish titles and captions and one shared English instruction for both players. All collections contains 47 Solo or 44 Duo references. Main Lab selections survive player changes and setup restoration. Retired collections fall back to the matching cats. The bundled fallback and runtime catalog share `apps/client/public/memes/manifest.json`.

The [Photo Booth surface brief](../apps/client/.impeccable/surfaces/src-components-booth-photoboothview-jsx.md) records the existing setup, capture, and review flow for Impeccable.

- **Guided setup** in `BoothSetupWizard.jsx` opens with the camera off. Classic Booth has **Mode > Props > Timer**. Meme Challenge has **Mode > Players > Shots > Poses > Timer**. The Champagne setup uses a Raspberry Fredoka heading, matte photo examples and a connected stepper that marks the current step, and completed steps act as links back to earlier choices. Selecting an option stays on the current step. Advancing moves focus to the new heading and returns the user to the top of the setup panel.
  - **Mode** offers Classic Booth, Meme Challenge and Together Booth. The secondary shortcut opens the camera immediately or restores a saved setup. Classic **Props** offers No prop, Sunglasses or Cowboy Hat.
  - **Together Booth** creates a private link for one guest with a 15-minute approval window. The same URL returns the signed-in owner to their lobby. A guest can request entry without signing in. The original guest browser can reload while waiting or after approval. Both screens show the two-person lock after acceptance. Returning to a live room requires fresh camera and sharing choices.
  - **Players** offers Solo or Duo with an optional P1 and P2 framing guide. **Shots** previews 1 Shot, 3-Strip and 4-Strip. Changing player count preserves library and custom photos. Changes that remove incompatible poses or trim the queue offer Undo.
  - **Poses** uses `BoothSetupPicPicker.jsx`. The keyboard-accessible tab list offers Built-in, Library, Uploads and My Mix. The picker shows six uncropped thumbnails per page, with hearts for My Mix and a numbered tray for reordering, removing and replacing poses. Shuffle can fill empty slots without replacing selected poses. The footer keeps Back, selection progress and the next action available on long lists.
  - **Timer** offers Off, 3s, 5s and 10s. Strips require a countdown. The visible summary lets users review their choices before **Open Camera**. Returning from capture opens Timer for either mode. Back to camera restores the previous session if the user cancels setup edits.
- **Fullscreen 50/50 Split Capture Stage (`BoothFullscreenCaptureStage.jsx` + `MemeReferenceStage.jsx`):** Entering capture mounts a true full-viewport overlay (`fixed inset-0 z-40 h-dvh w-screen`, locking `document.body` scroll) while keeping `<canvas ref={rawCanvasRef} />`, `<canvas ref={canvasRef} />`, and the shutter flash mounted at the top level of `PhotoBoothView`.
  - **Meme Challenge 50/50 Split:** Responsive 2-pane split (`grid-rows-2` top/bottom 50/50 on `<md`, `md:grid-cols-2 md:grid-rows-1` side-by-side 50/50 on `>=768px`) separated by a crisp `2px` `#C43670` divider. Reference pane (`MemeReferenceStage.jsx`) displays the unobstructed, uncropped reference (`object-contain` on `#1E1E20`), strictly three visibly labeled top controls (`← Setup`, `Pose: <Title> ↔`, and direct `Exit` back to Library), and a single bottom pose/Duo role tip pill (`data-pose-tip="true"`, rendering `p1Hint · p2Hint` in Duo mode or `poseTip`). Camera pane (`object-cover`) owns all visibly labeled camera controls (`Timer`, `Mirror`, `Filters`, `Flip` when multi-cam, and `Options`) — zero icon-only mystery buttons — plus `top-16` Duo `P1`/`P2` badges, an enlarged countdown ring (`h-24 w-24 sm:h-28 sm:w-28`), and a scrimmed bottom-left `lg+` privacy pill (`bg-[#1E1E20]/90`).
  - **Classic Booth Fullscreen:** 100% full-viewport live camera preview (`object-cover` on `#1E1E20`) with visibly labeled `← Setup`, `Exit`, `Timer`, `Mirror`, `Flip`, `Filters`, and responsive floating shutter.
  - **Hoisted Focus-Trapped Overlays & Mobile Top-Half Docking:** `#booth-timer-popover`, `#meme-session-setup-popover`, `#booth-filters-drawer`, and `#meme-deck-drawer` render outside `cameraPane`'s `overflow-hidden` using `useDialogFocusTrap` (`aria-modal="true"`, Escape-to-close + focus restore). On `<md` Meme Split capture, `#booth-filters-drawer`, `#booth-timer-popover`, and `#meme-session-setup-popover` dock to the **top half** (`top-0 max-h-[50dvh]`) with a transparent camera backdrop so the bottom live camera stays 100% visible while tuning filters or options (Classic Booth mobile docks filters in a compact `max-h-[44dvh]` bottom sheet). `#meme-deck-drawer` shows `Editing Shot #N of M` with `#1..#M` slot pills for multi-shot strips and embeds `MemePickerPanel` with canonical `Built-in` | `Library` | `Uploads` | `My Mix` tab order, `object-contain` thumbnails, zero nested desktop scroll traps, dismissible `uploadErrors`, and a `<select>` album chooser when `albums.length > 4`.
  - **Bottom Pose/Shot Queue Dock & Single-Source Strip Status:** Floating capsule displays `#1..#N` shot-order pills with a visibly labeled `Roll` button above the shutter; `countdownHudElement` serves as the single authoritative strip status banner during intermission/pause (`stageStatusPill` is reserved strictly for `Connecting camera` / `Camera offline`).
  - **Capture → Review Exit:** Finishing a shot or strip exits fullscreen automatically into the normal PhotoStudio shell **Review & Save** view; `Retake`, `Retake All`, `Take Another`, or `Retake #N` re-enters fullscreen capture reusing the warm `getUserMedia` stream.
- **Review and save.** The preview carries an attached Champagne specs strip. On phones, Album and Filters are disclosures below the print, with Retake and Save anchored below the scrolling tools. Desktop tools share one Blush column beside the print. Album selection and creation expand under Album options. Photo filters and Meme frame controls open on demand via keyboard-accessible disclosures. Preserve the post-save edit and discard guards.
- **Canvas & Compositor (`meme-compositor.js` + `meme-presets.js`):** Every Cloudinary image load MUST set `crossOrigin = "anonymous"`. `buildMemeCardSvg` leaves the top-left corner clear so compositor `MEME` / `#1 MEME` pills never collide with baked SVG text. `grid_2x2` outputs `1600×1176` (`345×345` `1:1` slots, `slotRadius: 14`); `vertical_strip` widens 1-shot slots to `936×774`.

### `AlbumsView.jsx` & `StudioEditorModal.jsx`
- `AlbumsView.jsx` uses `useDialogFocusTrap` (`apps/client/src/lib/use-dialog-focus-trap.js`) with `inert` background handling, `Tab` trapping, and trigger-ref focus return on `AddPhotosModal` (infinite paginated `limit: 60`) and `DeleteAlbumDialog`.
- `StudioEditorModal.jsx` uses Canvas2D for the editing preview and provides adjustments, layers (`text`, `emoji`, `shape`, `photo`), Undo/Redo, Before/After comparison, and pixel/aspect resizing. The target-KB preview estimates size through `target-kb.js`. Saving a version runs actual JPEG or WebP encoding on the server.

## Classic Booth accessories

The Classic Booth card shows two unfiltered cat photos. Setup offers No prop, Sunglasses and Cowboy Hat before the camera opens. The live Filters & Props drawer shares the same single selection. Props default to off and stay local to the current session. Status text announces loading, tracking loss and errors above the mobile controls. Retry and Off provide recovery. Review keeps the captured fit while color changes remain available. Compare Original hides both color and accessories.

Hold to compare also appears when an accessory is selected with the Original color preset. Missing worker, bitmap, or OffscreenCanvas support produces an early unsupported-browser message while ordinary capture remains available.

Sunglasses mount at the eye line and use the nose bridge for depth. The Cowboy Hat mounts above the forehead and sits back over the head. Live tracking smooths position, rotation and scale. Capture fits the accessory to the full frozen camera frame, then applies the same centered crop and mirror as the photo.

## Library slideshow

Library uses a Raspberry Fredoka heading, a joined Select/Filter/Upload control, and a compact four-segment storage ruler above its contact sheet. Each loaded Library photo keeps a square neutral-matte preview with a persistent Champagne caption strip. The strip shows the saved caption or filename on desktop and mobile. Trash retains its existing photo-card treatment.


The lightbox shows Play, Pause or Replay when Library navigation contains at least two photos. Playback starts paused and waits five seconds after each image loads. It stops at the last loaded photo. Info, manual navigation, edits, exports, image errors and hidden tabs pause playback. Closing removes its timer. Mobile titles and action controls wrap onto separate rows. No extra pages are fetched for playback.

## Albums

Albums use Raspberry type, alternating Blush and Champagne folios, and Sunset event tabs from Welcome. The index shows two columns on phones and tablets and three on desktop. The capybara notebook introduces the empty collection. Search opens to the left of its trigger on larger screens and uses a full row beneath the controls on phones. Escape closes search and returns focus to its trigger. Reduced motion opens the field immediately. Event tabs sit above neutral 4:3 covers, with an illustrated placeholder for albums without a cover. Detail repeats the folio color and event tab between back navigation and photo actions. Print captions and menus sit outside the matte. The New Album form opens below its toolbar, and the photo picker and deletion confirmation retain their modal keyboard and focus behavior.

## Surface Motion & Origin Transitions

- `apps/client/src/lib/surface-motion.js` (`changeSurface`, `isSurfaceTransitionManaged`, `EASE_ENTER`, `EASE_EXIT`) and `apps/client/src/motion.css` enforce four rules across the app:
  1. **Never linear:** Every CSS and WAAPI arrival (including reduced-motion fades) uses `cubic-bezier(0.22, 1, 0.36, 1)`; every departure uses `cubic-bezier(0.32, 0, 0.67, 0)`.
  2. **Short 200–300ms arrivals:** All entrances sit in `200–280ms` (`workspace`/`album-page`/`album-search`/`capture-drawer`/`review-drawer`/`info` `240ms`, `album-form` `250ms`, overlays `260ms`, `menu` `220ms`, `setup`/`photo-swap` `230ms`, `tools`/`review-tab` `220ms`).
  3. **From the button:** Overlays (`dialog`, `help`, `zoom`, `print`, `studio`), `[role="menu"]` dropdowns, `.album-form`, and desktop Booth capture drawers (`#booth-filters-drawer`, `#meme-deck-drawer`) measure the clicked trigger rect before commit and launch directly from it using straight-line radial-clamped WAAPI FLIP vectors (`translate3d` + uniform `scale`) or anchored `transform-origin`. Menu items preserve parent `[aria-haspopup="menu"]` fallback on close.
  4. **Leave faster along the reverse path:** Every closable surface plays its exact symmetric reverse exit (`145–180ms`, `EASE_EXIT`, `fill: 'forwards'`) before unmounting, including `album-search` reverse clip-path wipe and Booth mobile disclosure height collapses. Rapid clicks cancel in-flight animations cleanly via `activeChange.finish()`, and `jsdom` (no `Element.prototype.animate`) commits synchronously.
- **View Transitions scope:** Only `public-page` route swaps (`/welcome` ↔ `/sign-in` ↔ `/sign-up`) use `document.startViewTransition` (`:root` crossfade `240ms` in / `160ms` out + scroll reset). Workspace `<main>` and `<footer>` animate together in `[data-workspace-stage]` (with `.bs-toast-fixed` outside it); `isSurfaceTransitionManaged()` prevents double-animating managed navigations while letting `popstate` animate. Live booth capture and countdown states stay outside View Transitions.
- **Zero-JS local polish & reduced motion:** `html { scrollbar-gutter: stable; }` prevents horizontal jumps; mobile Booth Review disclosures open via `@starting-style` height transitions (`interpolate-size: allow-keywords`). `ShareLinkModal` uses a flat `#2A1620/75` scrim with no `backdrop-blur`. Under `prefers-reduced-motion: reduce`, spatial movement disables in favor of non-linear opacity fades (`140–160ms` enter, `100–115ms` exit).
- **Meme Challenge 2-second Shuffle mix:** Triggering Shuffle in `PhotoBoothView.jsx` runs a 14-step decelerating (`65ms → 280ms`, `2000ms` total) card-deck mix inside `MemeReferenceStage.jsx` with alternating GPU `transform`/`opacity` incoming cards (`cubic-bezier(0.22, 1, 0.36, 1)`), faster outgoing tossed cards (`0.78×` beat duration, `cubic-bezier(0.32, 0, 0.67, 0)`), a fanned underlay card, and a `280ms` settle pop. The Shuffle button icon uses a non-linear wiggle (`meme-shuffle-icon-active`, zero `linear` `animate-spin`). Multi-shot pinned queues display the live mixing card in the stage before committing the rolled pose to the focused slot, and `prefers-reduced-motion: reduce` resolves immediately without timers or card motion.

## Interface copy

Use the same feature names on the welcome page and in the app. Write for people organizing event photos, taking booth shots, or preparing an image for an upload. Put limits, permission details, and recovery steps next to the action they affect. Keep accessible names and live status messages when trimming visible copy.
