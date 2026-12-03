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

### `PhotoBoothView.jsx` & Meme Challenge (`apps/client/src/components/booth/`)
- Supports `Classic Booth` and `Meme Challenge` modes (`/booth?mode=meme`) sharing one warm `getUserMedia` stream across mode switches.
- **Layout Proportions:** Desktop `lg:grid-cols-[minmax(0,1fr)_344px]` with camera-dominant split stage (`sm:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:grid-cols-[minmax(0,0.78fr)_minmax(0,1.22fr)]`). Mobile (`<sm`) docks `MemeReferenceStage` (`76×76` thumb + title + pose cue + `Roll`) cleanly **above** the unobstructed camera.
- **Meme Deck (`MemePickerPanel.jsx`):** 4 equal single-row tabs (`Built-in` | `Uploads` | `Library` [`Recent Photos` / `Albums`] | `My Mix`), **non-destructive tab browsing** (switching tabs never wipes the staged meme; explicit `Use Pool` or tapping a tile switches pool), 6s `Undo` toast on upload removal, sticky single-scroll mobile sheet (`#meme-deck-drawer`) guarded against desktop `>=1024px` `aria-modal` lockout.
- **Meme Review (`MemeReviewControls.jsx`):** Lives in 2-tab Review sidebar (`Frame & Layout` | `Filters`) beside a clean Save/Export/Retake/Album deck; post-save edits arm `hasUnsavedMemeEditsAfterSave` discard guards.
- **Canvas & Compositor (`meme-compositor.js`):** Every Cloudinary image load MUST set `crossOrigin = "anonymous"`. `grid_2x2` outputs `1600×1176` (`345×345` `1:1` slots, `slotRadius: 14`); `vertical_strip` widens 1-shot slots to `936×774`.

### `AlbumsView.jsx` & `StudioEditorModal.jsx`
- `AlbumsView.jsx` uses `useDialogFocusTrap` (`apps/client/src/lib/use-dialog-focus-trap.js`) with `inert` background handling, `Tab` trapping, and trigger-ref focus return on `AddPhotosModal` (infinite paginated `limit: 60`) and `DeleteAlbumDialog`.
- `StudioEditorModal.jsx` renders non-destructive adjustments, layers (`text`, `emoji`, `shape`, `photo`), Undo/Redo, Before/After compare, pixel/aspect resizing, and `target-kb.js` iterative compression in native Canvas2D.
