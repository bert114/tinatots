---
version: 1
slug: "src-components-home-homepage-jsx"
primary_target: "src/components/home/HomePage.jsx"
related_targets: ["src/components/gallery/library.css","src/components/gallery/PhotoGrid.jsx","src/components/gallery/QuotaBadge.jsx","src/components/gallery/PhotoFilterBar.jsx","src/components/gallery/UploadDropzone.jsx","src/components/gallery/PhotoLightbox.jsx"]
---

# Surface Brief — PhotoStudio Library & Workspace Shell

- **Scope:** Authenticated Library workspace shell (`HomePage.jsx`, `library.css`), `QuotaBadge.jsx`, `PhotoGrid.jsx`, `PhotoFilterBar.jsx`, `UploadDropzone.jsx`, and `PhotoLightbox.jsx` (covering `/`, `/library`, and `/trash`).
- **Visitor Mode:** Operate (authenticated personal photo vault for browsing, uploading, filtering, batch-managing, and exporting photos).
- **Audience & Job:** Returning everyday organizers ("Maya"), creators, and students managing a private 5 GB photo library on phone and laptop.
- **Constraints:** WCAG 2.1 AA contrast (`#6B1B3D` Deep Berry small text on pastel/sunset/pink fills, never on `#E06B9A`), strict neutral matte `#1E1E20` behind photo thumbnails and Lightbox viewer, universal `2.5px` solid `#C43670` ink outlines, minimum `44×44px` touch targets, no pure `#000000`/`#FFFFFF` in chrome, no blurry drop shadows or glassmorphism, preserve all ARIA tablist/popover/test contracts, `prefers-reduced-motion: reduce` support.
- **User-Confirmed Decisions:** Blossom Storybook palette (`design_direction.md`), balanced storybook desk-planner composition with photos primary above the fold, full pass covering Library, Trash, filter/upload shelves, Lightbox, and open critique fixes.

## Direction contract

- **THESIS:** Frame PhotoStudio's authenticated Library as the living desk-planner twin of the Blossom Storybook landing page—warm stationery chrome holding crisp, color-accurate photos on matte `#1E1E20`—refusing the sterile full-width SaaS navbar, hairline gray borders, and icon-only toolbar defaults.
- **OWN-WORLD:** Asymmetric two-zone layout: persistent `Sunset #F3CC97` left navigation rail (`80px` mobile / `104px` tablet, `SquircleIcon` tiles `52px`/`64px` with `Tickle Me Pink #F283AF` selected highlight ring) divided by a `2.5px solid #C43670` ink rule from a `Champagne #FBF4EB` desk-planner canvas (`max-w-[1080px]`). Universal `2.5px` `Raspberry Rose #C43670` strokes, zero blur shadows, flat two-tone wave fills, zebra-striped lists (`#FBD9E5`/`#FBF4EB`), self-hosted `Fredoka` display paired with `Nunito` body, `Deep Berry #6B1B3D` accessible ink, and `StorybookIllustrations` mascots perched optically on widget ledges (`pointer-events: none`, `aria-hidden="true"`).
- **STORY:** Returning users immediately recognize their vault belongs to the same cozy world as the landing page, verify their remaining 5 GB storage in one glance via the 4-bar vertical capsule gauge, scan true-color photographs unobstructed above the fold, and upload, search/filter, batch-export (with GPS stripping), or manage Trash safely with irreversible warnings and fixed-viewport Undo toasts.
- **FIRST VIEWPORT:** Compact sticky top utility bar (`PhotoStudio` `h1` larger than `h2` at every breakpoint + `<UserButton />`). Directly below inside `max-w-[1080px]`, a two-column desk-planner top deck: left wavy `Library` card with perched `SquirrelMascot`, `TwinBudsSticker`, photo count pill, and three always-labeled lowercase tactile actions (`select`, `filter`, `upload` primary capsule); right `<SegmentedMeter />` storage card with peeking `FoxMascot` and 4 vertical high-contrast capsule bars. Immediately beneath, the `2/3/4`-column sticker-framed matte `#1E1E20` photo grid fills the remaining viewport, closing at scroll end with a grounded illustrated woodland-blossom footer.
- **FORM:** Balanced two-zone asymmetric desk-planner inside an established pinned world; `seed: none (pinned)` — "in library make it is the same direction referencing to therse md files design_direction_visual_guidelines.md design_direction.md" and confirmed answer #2 "Balanced storybook desk-planner — photos stay primary below a wavy/notched Library hero card with perched squirrel, vertical 4-bar storage meter, visible lowercase action labels, and scenic footer".
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
