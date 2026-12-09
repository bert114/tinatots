# PhotoStudio Design Direction — Cozy Kawaii Stationery (Blush & Raspberry Rose)

> **Reference Aesthetic:** Hand-drawn kawaii stationery / Japanese-Korean planner & sticker-sheet interface dressed in a **Champagne, Blush, Tickle Me Pink, Raspberry Rose, and Sunset** palette.
> **Knowledge Base Link:** For extended WCAG AA contrast ratios and component/ARIA contracts across `HomePage`, `PhotoBoothView`, `AlbumsView`, and `StudioEditorModal`, see [knowledge-base/06-design-system-and-ui.md](knowledge-base/06-design-system-and-ui.md).

---

## Reference files

Use [Blossom Storybook](design_direction.md) for colors and tokens and the [woodland guidelines](design_direction_visual_guidelines.md) for layout, illustration placement, and interaction. Shared client tokens live in `apps/client/src/storybook.css`. Clerk forms use a Sunset bookplate and a Champagne form panel. Studio Editor uses a Sunset toolbar, Blush inspector, and neutral matte image stage.

## 1. Overview & Aesthetic Direction

This design direction blends **structured modular widget geometry** with **warm, tactile pastel-and-berry stationery**. Rather than stark dark-mode chrome or glossy SaaS minimalism, the interface feels like an illustrated desk planner brought to life:

- **Tone & Personality:** Bright, playful, nostalgic, gentle, and approachable.
- **Visual Metaphor:** Printed Champagne paper (`#FBF4EB`), Sunset binder rails (`#F3CC97`), golden Sunset sticky notes (`#F3CC97`), die-cut vinyl stickers, and crisp Raspberry Rose ink outlines (`#C43670`).
- **Structural Contrast:** Clean, organized bento/widget alignment keeps density scannable, while organic curves, alternating list stripes, and peeking character accents add charm without sacrificing clarity.

---

## 2. Color Palette & Semantic Tokens

Every surface and ink tone comes directly from the reference swatch card. **Pure black (`#000000`) and pure white (`#FFFFFF`) are avoided** in favor of Raspberry Rose (`#C43670`) / Deep Berry Ink (`#6B1B3D`) and Champagne (`#FBF4EB`) so edges feel soft, inked, and cohesive.

| Swatch Name | Hex | CSS Variable | Usage |
| --- | --- | --- | --- |
| **Champagne** | `#FBF4EB` | `--bg-canvas` | Primary page canvas, highlighted card interiors, light text on Raspberry Rose CTAs |
| **Blush** | `#FBD9E5` | `--bg-blush` | Soft card surfaces, light zebra stripes |
| **Cherry Blossom** | `#FBD9E5` *(optional deeper tint `#FBC2D6` for layered contrast)* | `--bg-cherry-blossom` | Secondary pastel surfaces, zebra-stripe contrast bands, soft tags |
| **Tickle Me Pink** | `#F283AF` | `--accent-pink` | Playful interactive highlights, active tiles, decorative waves, mid-high gauge segment |
| **Raspberry Rose** | `#C43670` | `--ink-primary` / `--accent-raspberry` | Signature `2px–2.5px` outlines, headings, display numerals, primary CTA fills, active indicators |
| **Sunset** | `#F3CC97` | `--accent-sunset` | Warm golden contrast accent, secondary pills, highlight tiles, low-mid gauge segment |

### Derived Accessibility Helpers

Derived directly from Raspberry Rose (`#C43670`) so small body copy (`12px–14px`) maintains WCAG AA/AAA readability across pastel pink and sunset fills:

| Helper Name | Hex | CSS Variable | Usage |
| --- | --- | --- | --- |
| **Deep Berry Ink** | `#6B1B3D` | `--ink-body` | Small body text (`12px–14px`) on Blush (`#FBD9E5`), Cherry Blossom, Tickle Me Pink (`#F283AF`), and Sunset (`#F3CC97`) |
| **Muted Mauve Ink** | `#9B5672` | `--ink-muted` | Secondary metadata, timestamps, helper labels, and captions on Champagne (`#FBF4EB`) |

### Accessibility & Contrast Rules

- **Champagne + Raspberry Rose:** Raspberry Rose (`#C43670`) passes WCAG AA on Champagne (`#FBF4EB`) for headings, outlines, and UI labels, and Champagne (`#FBF4EB`) light text passes WCAG AA on solid Raspberry Rose (`#C43670`) CTA buttons.
- **No Light Text on Pastels:** Never place `#FFFFFF` or Champagne (`#FBF4EB`) text over Blush (`#FBD9E5`), Cherry Blossom, Tickle Me Pink (`#F283AF`), or Sunset (`#F3CC97`). Always pair those fills with Deep Berry Ink (`#6B1B3D`) for small text and `#C43670` for bold headings/icons.

---

## 3. Typography

Typography mirrors rounded marker lettering on stationery—friendly, legible, and unhurried.

- **Primary UI & Display Family:** Rounded geometric/humanist sans-serif such as `Fredoka`, `Nunito`, or `Quicksand` (with system rounded fallbacks).
- **Optional Playful Accent:** Handwritten print font such as `Gaegu` or `Patrick Hand` reserved sparingly for empty-state titles, sticker captions, or onboarding callouts.
- **Casing & Rhythm:**
  - Use **lowercase** or gentle title case for navigation rail labels and chip captions (`calendar`, `folder`, `camera`, `library`, `albums`).
  - Give large display numerals (clocks, quota totals, countdown timers) generous letter-spacing (`0.04em–0.08em`) in bold Raspberry Rose (`#C43670`) ink.
  - Enforce `font-variant-numeric: tabular-nums` on storage quotas (`2.4 GB / 5.0 GB`), dates, file sizes, and pixel dimensions so counters align cleanly.

---

## 4. Borders, Shapes & Surface Grammar

Surfaces behave like flat, inked paper cutouts rather than floating glass panes.

- **Signature Raspberry Rose Outlines:** Apply a uniform `2px–2.5px solid #C43670` border around widgets, squircle tiles, pill buttons, progress tracks, and the vertical rail divider.
- **Flat Illustration Elevation:**
  - **No blurry drop shadows, no glassmorphism (`backdrop-filter`), and no neon glows.**
  - Rely on crisp Raspberry Rose outlines for separation. Where tactile depth is helpful (buttons, active stickers), use a hard, 0-blur sticker offset shadow (`box-shadow: 0 2px 0 #C43670`).
- **Interior Fills & Patterns:**
  - **Two-Tone Wavy Fills:** Large hero cards and horizontal pills can split internally with a gentle Champagne/Blush or Tickle Me Pink/Sunset wave behind the label.
  - **Zebra-Striped Lists:** Checklists, metadata rows, and queue cards alternate horizontal bands (e.g., `#FBD9E5` Blush / `#FBF4EB` Champagne, or `#FBC2D6` deeper Cherry Blossom tint / `#FBD9E5` Blush) inside a rounded `#C43670` frame.
- **Corner Radii:**
  - Squircle icon tiles: `14px–18px`
  - Widget & inspector cards: `20px–28px`
  - Action pills & filter chips: `9999px` (full pill)
  - Occasional asymmetric/organic corner cuts (e.g., scalloped or swept bottom-right curve on hero banners) for storybook character.

---

## 5. Layout & Spatial Architecture

- **Two-Zone Shell:**
  - **Left Navigation Rail:** Fixed-width Sunset (`#F3CC97`) sidebar separated from the main canvas by a solid `2px–2.5px` Raspberry Rose (`#C43670`) vertical rule. Contains vertically stacked squircle icon tiles (`48px–56px`) with centered lowercase labels directly underneath.
  - **Main Canvas:** Champagne (`#FBF4EB`) workspace arranged as a breathable modular bento/widget board with generous Champagne negative space (`16px–24px` gutters).
- **Signature Widget Patterns:**
  - **Segmented Capsule Gauge:** Horizontal pill-shaped track enclosing 4 vertical rounded-capsule segments stepping from Sunset (`#F3CC97`) → Blush (`#FBD9E5`) → Tickle Me Pink (`#F283AF`) → Raspberry Rose (`#C43670`).
  - **Striped Card Container:** Rounded rectangle with a solid Tickle Me Pink (`#F283AF`) or Sunset (`#F3CC97`) header band and full-bleed alternating row stripes down to a decorative footer.
  - **Pagination Dots:** Minimalist circular indicators (`#C43670` active, `#FBD9E5` inactive with `#C43670` ring) with zero extra chrome.

---

## 6. Iconography & Illustration Language

- **Sticker-Style Icons:** Custom or consistently styled line-and-fill icons using `2px–2.5px` `#C43670` strokes and flat swatch fills (`#FBF4EB`, `#FBD9E5`, `#F283AF`, `#F3CC97`), framed inside rounded squircle containers.
- **Kawaii Stationery Motifs:** Cozy characters and desk accents—bunnies, paperclips, sparkles, blossoms, tiny hearts, stars, and puff clouds—drawn in matching `#C43670` line weight and colored strictly from the 6 swatches.
- **Placement Discipline:** Illustrations act as **perched or peeking accents** (resting on top of a header card, peeking from a footer strip, or anchoring empty states). They must never obscure interactive controls, clip text, or crowd dense photo grids.

---

## 7. Interaction & Motion

Interactions feel like pressing paper tabs or placing stickers on a page:

- **Tactile Press Feedback:** Interactive tiles and pills depress slightly (`translateY(1px–2px)`) while collapsing any hard `2px` bottom sticker shadow (`0 0 0 #C43670`), accompanied by a gentle pastel fill shift (e.g., `#FBD9E5` → `#F283AF` or `#F3CC97`).
- **Timing:** Snappy, crisp ease-out transitions (`150ms–200ms cubic-bezier(0.16, 1, 0.3, 1)`). Avoid sluggish fades or bouncy spring overshoot on utility controls.
- **Focus Visibility:** High-contrast Raspberry Rose focus rings (`outline: 2px solid #C43670; outline-offset: 2px`) on all keyboard-navigable tabs, cards, and inputs.
- **Reduced Motion:** Respect `@media (prefers-reduced-motion: reduce)` by disabling transform animations and keeping state feedback instant.

---

## 8. Applying to PhotoStudio (Component Mapping & Guardrails)

### Component Mapping

| Reference Pattern | PhotoStudio Surface / Feature |
| --- | --- |
| **Left Sunset Rail (`#F3CC97`)** | Primary navigation (`Library`, `Albums`, `Photo Booth`, `Trash`, `Account`) |
| **4-Segment Swatch Gauge** | `5 GB` Storage Quota Bar (`#F3CC97` Sunset → `#FBD9E5` Blush → `#F283AF` Tickle Me Pink → `#C43670` Raspberry Rose as usage climbs) |
| **Striped List Card** | Lightbox Info Inspector, Upload Batch Queue, Share Link & Export Settings rows |
| **Two-Tone Pill Chips** | Search filter bar chips (format, orientation, date mode, album sort) & quick actions |
| **Squircle Sticker Tiles** | Album cover shortcuts, Photo Booth filter/countdown toggles, tool tabs |
| **Stationery Illustrations** | Empty states (empty library, empty album, empty 30-day trash) & Sign-In welcome card |

### Photo Color-Neutrality Guardrail

> [!IMPORTANT]
> **Never tint or pink-wash user photographs.** While the surrounding application shell uses Champagne (`#FBF4EB`), Blush (`#FBD9E5`), and Raspberry Rose (`#C43670`), **the Photo Lightbox image stage and Studio Editor image backdrop must remain neutral matte charcoal/gray** (e.g., `#1E1E20` / `#2A2A2D`) so users judge exposure, white balance, and filter presets accurately without pink/warm color-cast illusion.

### Do / Don't Checklist

- **Do** use `#C43670` Raspberry Rose borders (`2.5px`), Champagne `#FBF4EB` backgrounds, and `#F3CC97` Sunset navigation rails.
- **Do** pair Deep Berry Ink (`#6B1B3D`) with pastel pink/sunset fills for small text, and keep `#FBF4EB` light text strictly on `#C43670` Raspberry Rose CTAs.
- **Do** isolate the Lightbox viewer and Studio Editor canvas on a neutral matte backdrop.
- **Don't** use pure `#000000` black, pure `#FFFFFF` white, blurry drop shadows, glassmorphism, or neon/indigo gradients.
- **Don't** place light text on Blush, Cherry Blossom, Tickle Me Pink, or Sunset surfaces, or let decorative illustrations overlap buttons or photo thumbnails.
