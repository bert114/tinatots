# Astra context: Welcome identity → Albums

**Task:** Give design direction for the authenticated Albums index (`/albums`) and detail (`/albums/:albumId`), using Welcome as the visual reference. Include only a brief comparison with Library. This is context only. Keep Welcome read-only and the project design loop paused. Current source takes priority over older direction files.

## Screenshots and evidence

Captured on December 21, 2026 from the current Vite client at matching desktop (1280×800) and mobile (390×844) viewports. The existing `test-results/welcome-albums-check.mjs` fixture supplied a local signed-in user, mocked API data, and local landing photos. These show rendered components and CSS, but do not establish live Clerk, production data, or upload behavior. The Welcome capture shows its signed-in CTA state. Library captures use a separate fixture with eight sample photos and sample storage. Older `source-preview` images in this folder predate the current Albums layout.

| Surface | Desktop | Mobile |
| --- | --- | --- |
| Welcome reference | [1280](screenshots/reference-welcome-1280.png) | [390](screenshots/reference-welcome-390.png) |
| Albums index | [1280](screenshots/current-albums-1280.png) | [390](screenshots/current-albums-390.png) |
| Album detail | [1280](screenshots/current-detail-1280.png) | [390](screenshots/current-detail-390.png) |
| Library comparison | [1280](screenshots/current-library-1280.png) | [390](screenshots/current-library-390.png) |

## Welcome visual identity

- **Color and type:** Champagne `#FBF4EB` canvas, Sunset `#F3CC97` header, Blush `#FBD9E5` cards, Raspberry Rose `#C43670` headings, borders, and primary controls, Deep Berry `#6B1B3D` body copy, and `#1E1E20` matte behind photos. Rounded Fredoka display type contrasts with readable Nunito body and control text. The large Raspberry title and short Berry subheading establish hierarchy.
- **Layout and spacing:** A centered content column capped at `1120px`; a roomy copy/illustration hero, then feature cards and privacy sections with generous vertical space. Mobile stacks heading and CTA before the photo notebook. Card interiors have comfortable padding, while photos occupy most of each demonstration card.
- **Borders, shadows, and shapes:** Crisp `2.5px` Raspberry outlines, large rounded paper cards (`22–24px`), `16px` preview frames, smaller photo corners, and pill CTAs. Hard `0 2px 0` offset shadows supply depth without blur. Overlapping prints, tape, tabs, and stamps form the paper metaphor.
- **Buttons and components:** Raspberry filled primary pills with Champagne text; outlined Champagne secondary pills. Welcome buttons are `52px` high. Feature cards pair an icon, concise heading, photo example, and useful copy. The quota display is a segmented horizontal ruler.
- **Illustration and mood:** Camera capybara, notebook spiral, washi tape, petals, clouds, trees, and a target-size stamp create a warm photo-planner personality. Illustration frames the photos without tinting or covering them.

## Current Albums and Library observations

Albums already carries Welcome's Raspberry Fredoka titles, Sunset shell, notebook/capybara intro, Blush folio cards, event tabs, and matte `4:3` covers. Its mobile index has two columns and a compact New Album / sort / search toolbar. Detail uses a paper title panel and a two-column mobile photo grid. These are current behavior to evaluate, not instructions to replace.

The design questions for Astra concern emphasis and continuity. At desktop size, the Albums intro occupies substantial room before the first folio row. On mobile, the first two covers begin around `y=300`; the Library grid starts around `y=216`. Welcome spends more space on storytelling and separates sections more clearly. Consider whether Albums' illustration earns its area and whether index-to-detail retains enough folio identity when the notebook disappears. Keep album names, dates, photo counts, and actions scannable.

Library's earlier inconsistency with Welcome was sparse visible photo context: captions appeared only on desktop hover/focus. **The current Library captures show that this is addressed** with persistent caption/filename strips. Its remaining visual difference is a dense contact sheet and rectangular joined Select/Filter/Upload control, while Welcome uses spacious feature cards and individual pills. The Library control grouping was previously accepted for a daily workspace; treat it as context, not an Albums requirement. Mobile fixed navigation is functional workspace chrome.

## Source map and existing tokens

- **Read-only Welcome:** `apps/client/src/components/landing/LandingPage.jsx`, `landing/landing.css`, `landing/StorybookIllustrations.jsx`, and `apps/client/public/landing/`.
- **Albums target:** `apps/client/src/components/albums/AlbumsView.jsx` and `albums.css`. `apps/client/src/components/home/HomePage.jsx` supplies navigation, header, shell, and Albums data; `apps/client/src/components/gallery/library.css` styles the shell. `apps/client/src/App.jsx` maps `/welcome`, `/albums`, and `/albums/:albumId`.
- **Library comparison:** the Library branch of `HomePage.jsx`, `apps/client/src/components/gallery/PhotoGrid.jsx`, `QuotaBadge.jsx`, and `library.css`.
- **Tokens:** `apps/client/src/storybook.css` defines `--color-bg-canvas`, `--color-bg-rail`, `--color-surface-blush`, `--color-ink-primary`, `--color-ink-body`, `--color-border-ink`, `--color-photo-matte`, `--primitive-stroke-ink: 2.5px`, radii `6/16/22px` plus pill, and spacing `4/8/12/16/20/24/32/48px`. `apps/client/src/index.css` loads Fredoka and Nunito. Welcome component rules live in `landing.css`; Albums rules live in `albums.css`.
- **Guidance:** `DESIGN.md` and `knowledge-base/06-design-system-and-ui.md` define palette, contrast, photo neutrality, focus, and responsive contracts. Use `knowledge-base/INDEX.md` for source precedence. `context/albums/DIRECTION.md` and `PLAN.md` record earlier decisions; verify claims against current screenshots.

## Constraints for later work

Keep Welcome untouched. Preserve Clerk protection, search/sort/create, album detail, photo actions, selection, upload/add, export, deletion choices, empty/loading/error states, and keyboard focus behavior. Keep photos color accurate on neutral matte, controls at least `44×44px`, visible focus, readable Berry text on pastels, reduced-motion support, and no horizontal overflow. Do not infer backend or data changes from this visual brief. Stop with direction for review; implementation requires a later request.
