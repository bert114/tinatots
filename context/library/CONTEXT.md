# Astra context: Welcome identity → Library

**Task:** Prepare a design direction for the authenticated Library using the public Welcome page as the visual reference. This is context only. Do not implement, redesign, start Impeccable Live, or edit Welcome. The project design loop remains paused. Use this document and its four screenshots first; inspect source only to resolve a specific question. Current source outranks older context packages.

## Fresh visual evidence (December 21, 2026)

Captured from the current Vite source in headless Chrome at matching `1280×800` and `390×844` viewports, full page, with reduced motion. Fonts and images were decoded before capture. There was no horizontal overflow. Library uses a **local fixture**: mocked Clerk sign-in and API responses, eight sample photos using existing local `/landing/hero-strip-*.jpg` assets, and `1.42 GB / 5 GB` storage. These screenshots establish rendered layout and styling, not live authentication, real Library data, or production upload behavior.

| Page | Desktop | Mobile |
| --- | --- | --- |
| Welcome `/welcome` | [reference-2026-12-21-welcome-1280.png](screenshots/reference-2026-12-21-welcome-1280.png) | [reference-2026-12-21-welcome-390.png](screenshots/reference-2026-12-21-welcome-390.png) |
| Library `/library` | [reference-2026-12-21-library-1280.png](screenshots/reference-2026-12-21-library-1280.png) | [reference-2026-12-21-library-390.png](screenshots/reference-2026-12-21-library-390.png) |

## Welcome visual identity

- **Color and type:** Champagne paper `#FBF4EB`, Sunset binder band `#F3CC97`, Blush cards `#FBD9E5`, Raspberry Rose outlines/headings/buttons `#C43670`, Deep Berry text `#6B1B3D`, and neutral photo matte `#1E1E20`. Self-hosted Fredoka provides rounded, weighty display headings; Nunito keeps body and controls soft and legible. Hero title is large Raspberry Fredoka; secondary headline and body use Berry ink.
- **Layout and spacing:** A centered `1120px` content column, generous hero split between concise copy and a notebook/photo arrangement, then distinct feature and privacy sections. Cards have clear internal spacing and alternating Champagne/Blush surfaces. Mobile becomes a single column: headline and two CTAs lead into the illustrated photo composition, then stacked feature cards.
- **Borders, shadows, shapes:** Crisp `2.5px` Raspberry lines, broad rounded cards (`~22px`), smaller rounded photo frames, full pill buttons, and short zero-blur offset shadows. Layering comes from flat stickers, tape, stamps, and overlapping prints rather than glass or soft glow.
- **Buttons and components:** Raspberry primary pill with Champagne text; Champagne outlined secondary pill. Controls have a lifted/pressed sticker feel. Feature cards combine a compact line icon, Fredoka title, photographic proof, and brief useful copy. The quota graphic reads as a horizontal four-segment ruler.
- **Illustrations and personality:** Camera capybara, little trees/clouds/mushrooms, petals, spiral sun, washi tape, and a target-KB stamp inhabit card and page edges. The mood is a warm, playful printed photo planner. Real photos remain the main proof of the product; decoration supports them.

## Current Library versus Welcome

The Library **already shares** the palette, fonts, Raspberry borders, Sunset header, capybara footer, matte photo frames, and horizontal quota concept. Preserve that continuity. The differences below are visible in the fresh screenshots and are candidates for Astra's direction, not preapproved changes.

1. **Hierarchy and breathing room:** Welcome uses a deliberate headline → image → grouped features rhythm. On desktop, Library puts heading/count, storage, and three joined actions into one tight strip directly above the contact sheet. On mobile, the same controls stack into a compact title, joined button bar, and meter before photos. The page feels more utilitarian even though its photography is strong.
2. **Control language:** Welcome's main actions are distinct rounded pills with clear primary and secondary roles. Library's `select`/`filter`/`upload` controls form one rectangular segmented bar; Upload has primary color but shares the same silhouette. This is the clearest component-shape difference. Keep the actions easy to reach and visibly grouped; decide deliberately whether the segmented form serves the daily workflow better.
   The joined Select/Filter strip and wider Upload were previously accepted for Library; treat their grouping as a constraint unless the user approves a new direction.
3. **Photograph context:** Welcome frames photos as layered prints and labeled feature examples. Library uses a uniform, edge-to-edge square contact sheet. It gives photos priority, but captions are visually hidden on mobile and shown on desktop only on hover/focus (`.bs-photo-meta`), leaving little visible context for related images. Consider grouping/scanability without shrinking the photos or inventing metadata.
4. **Illustration placement:** Welcome's capybara and stationery marks appear near meaningful content throughout the page. Library has a small header mascot and a scenic footer, with little personality between the controls and photos. Avoid decorative clutter in the photo grid; any added illustration should explain a state or anchor a section.
5. **Small-screen composition:** The fixed bottom navigation overlays the full-page screenshot at its viewport position, while Welcome has no persistent workspace navigation. Treat this as a functional Library constraint, not a defect. Keep photo content and controls clear above the nav; verify on an actual mobile viewport before changing spacing.

## Source map and existing tokens

- **Read-only reference:** `apps/client/src/components/landing/LandingPage.jsx`, `landing/landing.css`, `landing/StorybookIllustrations.jsx`; local hero images in `apps/client/public/landing/`.
- **Target:** `apps/client/src/components/home/HomePage.jsx` (Library branch and shell), `apps/client/src/components/gallery/library.css` (`.bs-command-deck`, `.bs-deck-actions--joined`, `.bs-photo-grid`, `.bs-photo-card`, mobile rail), `PhotoGrid.jsx`, `QuotaBadge.jsx`, `PhotoFilterBar.jsx`, and `UploadDropzone.jsx`. `apps/client/src/App.jsx` maps `/welcome` and protected `/library`.
- **Tokens:** `apps/client/src/storybook.css` holds primitives and semantic tokens: `--color-bg-canvas`, `--color-bg-rail`, `--color-surface-blush`, `--color-ink-primary`, `--color-ink-body`, `--color-border-ink`, `--color-photo-matte`; `--primitive-stroke-ink: 2.5px`, radii `6/16/22px` plus pill, spacing `4/8/12/16/20/24/32/48px`. `apps/client/src/index.css` loads Fredoka and Nunito. Library-specific shadow and layout variables live in `.blossom-shell` in `library.css`.
- **Reusable project guidance:** `DESIGN.md` and `knowledge-base/06-design-system-and-ui.md` define the visual and accessibility contracts. `knowledge-base/INDEX.md` gives source precedence. The older `context/library/{ASTRA,DIRECTION,CRITIQUE}.md` files describe earlier review cycles and may be stale; do not treat their baseline measurements as current.

## Implementation constraints for any later approved work

Keep Welcome read-only. Preserve Clerk protection, Library/Trash/Albums/Booth navigation, uploads, search/filter, selection, quota, photo opening, loading/empty/error states, and responsive behavior. Use the existing tokens and neutral photo matte. Maintain readable Berry text on pastels, visible keyboard focus, at least `44px` touch targets, reduced-motion behavior, and no horizontal overflow. Avoid changing shared routes, backend contracts, or user photo data for a visual direction. **Stop at direction for review; implement only after the user asks.**
