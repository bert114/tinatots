# Astra context for Photo Booth

Use Welcome as the visual reference for the signed-in Photo Booth at `/booth`. The target includes the mode chooser and guided setup, live capture, and review. Library is a supporting comparison. Keep Welcome read-only and limit this handoff to evidence and constraints for a later direction.

## Reference screenshots

These are viewport captures of the current Vite client in Chrome on December 21, 2026. Welcome shows its public call to action. Booth and Library use local Clerk and API fixtures. Library has eight sample photos drawn from existing landing assets. The green pattern and numbers in the camera and review images are Chrome's synthetic camera feed. The 390px captures use desktop Chrome at a narrow viewport, so keyboard shortcut hints reflect that environment. All listed captures fit horizontally. Live authentication, physical cameras, two-device rooms, and production saves were outside this capture pass.

| Surface | Desktop · 1280×800 | Mobile · 390×844 |
| --- | --- | --- |
| Welcome · `/welcome` | [Desktop](screenshots/reference-welcome-1280.png) | [Mobile](screenshots/reference-welcome-390.png) |
| Booth · camera-off mode setup | [Desktop](screenshots/current-booth-setup-1280.png) | [Mobile](screenshots/current-booth-setup-390.png) |
| Booth · Classic live capture | [Desktop](screenshots/current-booth-classic-camera-1280.png) | [Mobile](screenshots/current-booth-classic-camera-390.png) |
| Booth · Classic review after one shot | [Desktop](screenshots/current-booth-classic-review-1280.png) | [Mobile](screenshots/current-booth-classic-review-390.png) |
| Booth · Meme Challenge live capture | [Desktop](screenshots/current-booth-meme-camera-1280.png) | [Mobile](screenshots/current-booth-meme-camera-390.png) |
| Library · supporting comparison | [Desktop](screenshots/comparison-library-1280.png) | [Mobile](screenshots/comparison-library-390.png) |

## Welcome visual identity

- **Color and typography.** Champagne is the page, Sunset the header, and Blush the paper accent. Raspberry Rose carries the large rounded Fredoka titles, outlines, and primary actions. Deep Berry Nunito carries copy and controls. The palette belongs to the surrounding surfaces. Photo frames use a dark neutral matte.
- **Layout and spacing.** A centered container caps at 1120px with 16px inner gutters. On desktop, a short copy block and its CTAs sit alongside a larger notebook spread, with a clear gap before the feature cards. Phones lead with title, copy, and actions, then the notebook and stacked features. Both layouts use space to separate jobs and keep photos prominent.
- **Borders, shadows, and shape.** The visual language is flat stationery. A crisp Raspberry stroke, broad paper corners, smaller print corners, and a short hard downward shadow give cards and buttons the feel of printed pieces. Overlap supplies depth in the hero.
- **Buttons and components.** A Raspberry-filled pill with Champagne text marks the primary action. An outlined Champagne pill is secondary. Hero buttons are 52px high and the compact header button is 44px. Feature cards combine a small line icon, Fredoka title, photo sample, and useful copy.
- **Illustration and mood.** The camera capybara, notebook spiral, tape, petals, sun doodle, and stamp make it feel like a personal photo planner. The portraits and photo strip carry the story. The notebook and most marks frame the photos, leaving the subjects clear.

## Current Booth observations

- **Setup already shares the palette and craft.** The Sunset workspace shell, Fredoka titles, matte sample photos, selected-state check, and Raspberry action pill all belong to the same family. The welcome hero's hierarchy is expansive. Booth opens with a Blush header band, a separate stepper band, a prompt, nested mode cards, and a footer inside one outlined panel. Explore where that density helps orientation and where the title and photo choices compete. The desktop Classic and Meme tiles are peers. Together occupies a compact full-width invitation below them with its existing preview badge. On phones, the mode cards turn into horizontal photo-and-copy rows with the next action above navigation.
- **Capture is image-first.** Classic fills the stage with the camera. Meme uses side-by-side camera and reference panes on desktop and stacked panes on phones. Champagne controls, Sunset active states, a Raspberry shutter, and dark neutral matte preserve the brand cues. Standalone navigation pills, the joined settings tray, and the Meme pose controls use several silhouettes in a tight space. Their grouping is worth examining while keeping the reference readable and the shutter prominent.
- **Review reintroduces paper around the image.** The preview, print-like matte, and Raspberry Save to Library action provide continuity. Desktop has a large preview and a side column with metadata, album and export actions, and a visible filter grid. On mobile, the photo comes first, disclosures sit underneath, and Retake and Save anchor the bottom. Multiple pink panels, separators, and button groups make optional controls visually competitive with the main action. Review their hierarchy with the captured photo visible.

## Library inconsistencies relative to Welcome

Library retains the shared type, palette, ink borders, and matte frames. Its dense square contact sheet and tighter title–storage–grid rhythm feel more utilitarian than Welcome's spaced feature cards and layered prints. Select, Filter, and Upload share one joined pill, while Welcome gives its primary and secondary actions individual silhouettes. The persistent caption or filename strip is present on both sizes, with long text truncated on narrow cards. Keep this as a distinction between a browsing workspace and an introduction. The approved Library grouping, grid, and fixed mobile navigation are outside the Booth target.

## Source map and existing tokens

| Area | Relevant paths |
| --- | --- |
| Welcome reference | `apps/client/src/components/landing/LandingPage.jsx`, `landing/landing.css`, `landing/StorybookIllustrations.jsx`, and `apps/client/public/landing/` |
| Booth entry and workspace | `apps/client/src/App.jsx` maps `/welcome`, `/library`, and protected `/booth`. `apps/client/src/components/home/HomePage.jsx` supplies the shell and selects the initial Booth mode. Shared shell styles live in `apps/client/src/components/gallery/library.css`. |
| Booth setup and capture | Under `apps/client/src/components/booth/` use `PhotoBoothView.jsx` for orchestration, `BoothSetupWizard.jsx` for guided setup, `BoothSetupPicPicker.jsx` for the pose picker, and `BoothFullscreenCaptureStage.jsx` and `MemeReferenceStage.jsx` for the live panes. |
| Booth review and mode boundaries | `PhotoBoothView.jsx`, `booth-review.css`, and `MemeReviewControls.jsx` own the principal review UI. `TogetherHostLobby.jsx`, `TogetherGuestView.jsx`, and `TogetherStagePanel.jsx` own the two-device flow. |
| Library comparison | `HomePage.jsx`, `gallery/PhotoGrid.jsx`, `gallery/QuotaBadge.jsx`, and `gallery/library.css`. |

`apps/client/src/storybook.css` defines the shared primitives and semantic aliases. `apps/client/src/index.css` loads Fredoka and Nunito.

| Token | Value |
| --- | --- |
| `--color-bg-canvas`, `--color-surface-card`, `--color-ink-inverse` | Champagne `#FBF4EB` |
| `--color-bg-rail`, `--color-surface-warm` | Sunset `#F3CC97` |
| `--color-surface-blush` | Blush `#FBD9E5` |
| `--color-ink-primary`, `--color-border-ink` | Raspberry Rose `#C43670` |
| `--color-ink-body`, `--color-photo-matte` | Deep Berry `#6B1B3D`, neutral matte `#1E1E20` |
| Ink, corners, spacing | `--primitive-stroke-ink` is 2.5px. Shared radii are 6, 16, 22px and pill. The spacing scale includes 4, 8, 12, 16, 20, 24, 32, and 48px. Welcome's tactile edge uses a hard 2px downward offset. |

## Constraints for later work

- Preserve the camera-off entry, quick start, and step navigation. Classic uses Mode → Props → Timer. Meme uses Mode → Players → Shots → Poses → Timer. Together has its own permission and invite flow.
- Preserve live framing, the neutral matte, reference visibility, countdown and shutter behavior, mirror, camera switching where available, filters and props, pose order, and Shuffle. Keep surrounding UI styling outside the captured pixels and preserve intentional photo effects.
- Keep the captured result visible during review. Preserve Save to Library, album assignment, retake, download, share, Studio handoff, comparison where available, and existing discard confirmations. Keep camera permission, loading, retry, and fallback states usable.
- Maintain visible keyboard focus, drawer focus return, meaningful labels, at least 44×44px interactive targets, legible text contrast, reduced-motion behavior, and safe clearance for fixed mobile navigation and review actions. Preserve existing protected routes, output and storage behavior, and accessory assets.

Use [DESIGN.md](../../DESIGN.md), the [Booth UI contracts](../../knowledge-base/06-design-system-and-ui.md#photoboothviewjsx-boothsetupwizardjsx--boothfullscreencapturestagejsx--meme-challenge-appsclientsrccomponentsbooth), and the [existing Booth surface brief](../../apps/client/.impeccable/surfaces/src-components-booth-photoboothview-jsx.md) for any implementation questions after direction is approved.
