# 06 — Design System & UI Component Contracts

> Synced with root [DESIGN.md](../DESIGN.md) (binding Cozy Kawaii Stationery aesthetic) and verified against `apps/client/src/components/`.

---

## 1. Aesthetic Direction — Cozy Kawaii Stationery (Blush & Raspberry Rose)

PhotoStudio uses a **printed stationery & sticker-sheet** aesthetic — warm Champagne paper, Blush planner cards, Sunset highlight pills, and crisp Raspberry Rose ink outlines — while keeping real photographs and live camera feeds on neutral matte charcoal (`#1E1E20`).

### Canonical 8-Token Palette

| Role | Name | Hex | Verified Usage & WCAG AA Rules |
| --- | --- | --- | --- |
| Canvas | Champagne | `#FBF4EB` | Page background, elevated card interiors, light text **strictly on `#C43670`** solid CTAs |
| Soft Surface | Blush | `#FBD9E5` | Sidebars, control decks, planner rails, card frames |
| Layered Tint / Danger Fill | Cherry Blossom | `#FBC2D6` | Hover tints, zebra contrast bands, destructive action button fill (`DESTRUCTIVE_BTN`) paired with `#6B1B3D` ink |
| Playful Accent | Tickle Me Pink | `#F283AF` | Hover fills on primary CTAs, completed strip steps, accent waves (pair text/icons with `#6B1B3D`) |
| Primary Ink / Outline / CTA | Raspberry Rose | `#C43670` | Signature `2px` sticker borders, primary CTA fills, display headings, focus rings |
| Active Highlight | Sunset | `#F3CC97` | Active toggle/tab/selected filter & preset fills (always paired with `#6B1B3D` ink) |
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
- **Guided Pre-Capture Setup (`BoothSetupWizard.jsx` + `BoothSetupPicPicker.jsx`):** `PhotoBoothView` defaults to `initialStage = 'setup'` with the camera kept **off** (`getUserMedia` gated until capture). Walks users through one clear choice per screen with a slim progress bar, dedicated single-line scrollable breadcrumb strip, flat resting option cards (Sunset `#F3CC97` when active), and a single clean bottom bar: `Booth Mode` (`Classic Booth` | `Meme Challenge`) → `Players` (`Solo` | `Duo`, Meme only) → `Duo Split Guide` (Meme Duo only) → `Shots` (`1 Shot` | `3-Strip` | `4-Strip`, Meme only) → `Pick Photo(s)` (**paginated 5-up square photo preview grid:** `Selected: X/Y` inline status + `Clear`, top-right `Fill random` / `Pick random` pill, full-width 4-tab source pill bar with counts `Built-in` | `Library` | `Uploads` | `My Mix`, left-aligned sub-filter toggle, and a responsive `2`/`3`/`5`-column square thumbnail grid on `#1E1E20` matte stages paginated at **5 items per page** with `Previous` / `Page X of Y` / `Next` controls and direct `1`–`4` numbered corner badges on selected items + tap-to-unselect auto-renumbering) → `Preview` (**dedicated selected-order preview step shown after clicking Next:** renders the chosen poses `1`–`4` on `#1E1E20` matte cards before Timer) → `Countdown Timer` (`Off` | `3s` | `5s` | `10s`). Locks chosen pics in exact shot order (`plannedMemeQueue` → `buildMemeChallengeQueue(..., { pinnedQueue })`) with persisted `Skip` / `Use last setup` (`booth-setup-storage.js`) and `Edit Setup` re-entry.
- **Fullscreen 50/50 Split Capture Stage (`BoothFullscreenCaptureStage.jsx` + `MemeReferenceStage.jsx`):** Entering capture mounts a true full-viewport overlay (`fixed inset-0 z-40 h-dvh w-screen`, locking `document.body` scroll) that covers the entire window edge-to-edge while keeping `<canvas ref={rawCanvasRef} />`, `<canvas ref={canvasRef} />`, and the shutter flash mounted at the top level of `PhotoBoothView`.
  - **Meme Challenge 50/50 Split:** Responsive 2-pane split (`grid-rows-2` top/bottom 50/50 on `<md`, `md:grid-cols-2 md:grid-rows-1` side-by-side 50/50 on `>=768px`) separated by a crisp `#C43670` divider. Reference pane (`MemeReferenceStage.jsx`) displays the unobstructed, uncropped reference (`object-contain` on neutral matte charcoal `#1E1E20`) with minimal floating `← Setup` and `Pose: <Title> ↔` / `● Reference: <Title> ↔` pills (plus `Tap Pose to change` on `<md` 1-shot idle); camera pane fills 50% with `object-cover`, `● Your Camera`, and a compact single-row top-right cluster (`Timer` popover, Mirror, Flip lens when multi-cam, unified `Filters` pill that displays active filter name/intensity when filtered, and compact icon-only `Session Options` popover).
  - **Classic Booth Fullscreen:** 100% full-viewport live camera preview (`object-cover` on `#1E1E20`) with matching minimal floating `← Setup`, `● Your Camera`, `Timer`, Mirror, Flip lens, `Filters`, and responsive floating shutter (circular on mobile, pill CTA on desktop).
  - **Bottom Pose/Shot Queue Dock & Overlay Drawers:** Single clean floating capsule displays quick pose/shot-order pills (`#1`, `#2`, `#3`… with live slot swapping or 1-shot quick-switch + integrated borderless `Roll` icon) above the shutter. `Filters` opens `#booth-filters-drawer` (docked left on desktop with transparent backdrop so the live camera remains visible) and tapping the `Pose` pill opens `#meme-deck-drawer` (`MemePickerPanel` with active set count in the drawer header, compact heart `My Mix` toggles, upload-first dropzone, non-destructive tab browsing across `Built-in` | `Uploads` | `Library` | `My Mix` with explicit `Use this set` activation, 6s `Undo` toast, and focus-trapped dialog).
  - **Capture → Review Exit:** Finishing a shot or strip exits fullscreen automatically into the normal PhotoStudio shell **Review & Save** view (`MemeReviewControls.jsx` + Save/Export/Retake/Album deck); `Retake`, `Take Another`, or `Retake #N` re-enters fullscreen capture reusing the warm `getUserMedia` stream.
- **Meme Review (`MemeReviewControls.jsx`):** Lives in 2-tab Review sidebar (`Frame & Layout` | `Filters`) beside a clean Save/Export/Retake/Album deck; post-save edits arm `hasUnsavedMemeEditsAfterSave` discard guards.
- **Canvas & Compositor (`meme-compositor.js`):** Every Cloudinary image load MUST set `crossOrigin = "anonymous"`. `grid_2x2` outputs `1600×1176` (`345×345` `1:1` slots, `slotRadius: 14`); `vertical_strip` widens 1-shot slots to `936×774`.

### `AlbumsView.jsx` & `StudioEditorModal.jsx`
- `AlbumsView.jsx` uses `useDialogFocusTrap` (`apps/client/src/lib/use-dialog-focus-trap.js`) with `inert` background handling, `Tab` trapping, and trigger-ref focus return on `AddPhotosModal` (infinite paginated `limit: 60`) and `DeleteAlbumDialog`.
- `StudioEditorModal.jsx` renders non-destructive adjustments, layers (`text`, `emoji`, `shape`, `photo`), Undo/Redo, Before/After compare, pixel/aspect resizing, and `target-kb.js` iterative compression in native Canvas2D.
