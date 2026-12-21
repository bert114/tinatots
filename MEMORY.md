# Memory — PhotoStudio Active Handoff

> Thin live-state pointer synced with [knowledge-base/08-current-state-and-roadmap.md](knowledge-base/08-current-state-and-roadmap.md) and [knowledge-base/decisions/ADR-LOG.md](knowledge-base/decisions/ADR-LOG.md). Start at [knowledge-base/INDEX.md](knowledge-base/INDEX.md) for full verified ground truth.

## Workflow update — December 21, 2026

Library now follows the approved Welcome-derived photo contact sheet direction. The heading and joined actions lead, storage sits below, and Library photo cards show persistent caption-or-filename strips. Fixture screenshots are at `context/library/screenshots/implementation-{1280,390}.png`. Welcome remains the visual reference.

The user uses Codex in VS Code and Antigravity IDE. Global context compression and model routing rules favor the cheapest capable model, with expensive models reserved for high-value decisions or a documented failed cheaper attempt. The design loop remains paused; no separate model handoff is required. Existing project guidance and current source remain the task context.

Albums now surface personal covers first, with matching event tabs and paper colors on detail. The capybara notebook appears when the collection is empty. The visual direction and reference captures live in `context/albums/`.

Photo Booth follows the approved Welcome-inspired setup, capture and print review direction in `context/booth/DIRECTION.md`. Setup uses an open Champagne page and review pairs a matte print with grouped edit tools.

## Current handoff — December 19, 2026

- **Origin-based FLIP surface motion** — Rebuilt `apps/client/src/lib/surface-motion.js` and updated `motion.css`, `index.css`, and `albums.css` around four rules: never linear (`cubic-bezier(0.22, 1, 0.36, 1)` enter, `cubic-bezier(0.32, 0, 0.67, 0)` exit), `200–280ms` arrivals, true button-origin launch via measured DOM FLIP vectors / anchored `transform-origin`, and faster `145–180ms` exact-reverse exits before unmount (across overlays, menus, `.album-form`, `.album-search-inline`, Lightbox info drawer, Booth review drawer, capture drawers, and mobile disclosures). Only `public-page` uses `document.startViewTransition` (`:root` crossfade + scroll reset). Covered by `apps/client/src/lib/surface-motion.test.js`.
- **Meme Challenge 2-second Shuffle mix** — Replaced the old `520ms` roulette spin and linear `animate-spin` icon with a `2000ms` 14-step decelerating card-deck mix (`65ms → 280ms`) in `PhotoBoothView.jsx`, `BoothFullscreenCaptureStage.jsx`, `MemeReferenceStage.jsx`, and `motion.css`, including preloaded reel images, layered incoming/outgoing/underlay cards, a `280ms` settle pop, and a fix so pinned multi-shot queues visibly mix before committing to the focused slot (with immediate reduced-motion resolution).

- Library opens **Edit booth print** for Booth-generated filenames. Users can preview Strip, Film or Instant frames on Cream, Blush or Midnight paper and save a separate Library copy. Standard Meme Challenge exports support photos alone or paired references from the flattened original. Studio tools remain available.

- **Together Booth invite repair** — The same link opens the lobby for its signed-in owner and accepts one guest after approval. Room requests use the same-origin proxy. Reloading restores the original pair with media off. Chrome verification used isolated sessions, simulated cameras and test identities. See [TOGETHER-BOOTH-REPORT.md](TOGETHER-BOOTH-REPORT.md) for checks and remaining physical device QA.

- **Booth photos and props** — Meme Challenge defaults to Cat Reactions (seven Solo, four Duo). Main Lab adds 40 public reactions from two supplied ZIPs, shared by Solo and Duo with Taglish captions and English pose tips. Select a collection in setup or the camera pose drawer. The client bundles `apps/client/public/memes/manifest.json` for startup and fallback, then requests the live catalog. Landing and Classic previews use cats. Choose one optional prop in Classic setup or change it in the camera's Filters & Props drawer.
- **Mascot** — The camera-holding capybara appears in the public and signed-in headers and on both Clerk access screens. It stays outside the camera and photo output.

- **Photo Booth guidance** — The connected stepper guides Classic Booth through Mode, Props and Timer. Meme Challenge separates Mode, Players, Shots, Poses and Timer. Both keep quick start and let users revisit completed steps without opening the camera. The camera shutter names the action, and review puts saving ahead of optional album, frame, and filter controls.

- **Impeccable product context** — [PRODUCT.md](apps/client/PRODUCT.md) records the approved audiences, current Library and Classic Booth behavior, and the planned Phase 7D share links. Keep visual details in [DESIGN.md](DESIGN.md).
- **Booth surface context** — The [Photo Booth surface brief](apps/client/.impeccable/surfaces/src-components-booth-photoboothview-jsx.md) records the current setup, capture, and review flow for Classic Booth and Meme Challenge, together with camera privacy and verification constraints.

- **Albums design** — Albums now use Welcome’s folder tabs, capybara and 4:3 cover frames. The accepted Impeccable Live variants join the Albums title and Blush toolbar and reveal the search field to the left of a fixed magnifying-glass button. Escape restores focus and reduced motion opens the field immediately. The New Album form sits in the page so it can scroll on phones.

- **Library slideshow** — Approved and implemented Play/Pause/Replay for loaded Library photos, with five seconds after loading and a stop at the end. Playback pauses for user interaction, unavailable images and hidden tabs. Verification uses timing tests and generated-image browser previews. The design loop remains paused.
- **Slideshow checks** — Full suite passed 217 tests, including 10 slideshow cases. Chromium previews passed at 1280×800 and 390×844 with keyboard activation, real-time advancement, pause, replay, Info and Escape. Screenshots and browser results are under `test-results/slideshow`. These are generated-image component previews without a live Clerk session. Lint has the existing focus-trap warning and the build retains its chunk-size advisory.

- **Workflow preference** — Use Codex directly, including for UI changes. Keep the design loop and Gemini/Claude handoffs paused until explicitly requested. Continue normal testing and verification.
- **Coding assistant** — Codex reads [AGENTS.md](AGENTS.md). Use the [project brief](agent_docs/project_brief.md), [stack guide](agent_docs/tech_stack.md), [testing guide](agent_docs/testing.md) and [review checklist](REVIEW-CHECKLIST.md) alongside the verified knowledge base.
- **Progress** — Phases 1–7C and the Classic Booth accessory extension are implemented. The [accessory test record](context/classic-booth-accessories/CRITIQUE.md) distinguishes simulated camera coverage from physical camera startup.
- **Decisions** — Keep optional tracking on-device, apply the selected accessory to one prominent face and preserve clean original comparison. Keep Meme Challenge separate. Use the [PRD](docs/PRD-PhotoStudio-MVP.md) for requirements and check the [historical Tech Design](docs/TechDesign-PhotoStudio-MVP.md) against live source.
- **Next verification** — On available hardware, check Safari and a physical mobile camera. Confirm placement during real head turns, face loss and recovery, then compare the saved image with the preview. Record the device and browser in the test record.
- **Next product milestone** — Phase 7D (`SHR-01`) **Slices 1–3 Implemented**: `packages/shared/src/shares.js`, `apps/server/src/modules/shares/` (`/api/shares` CRUD + public `/api/shares/public/:token` info/unlock with 5-attempt rate limiting + EXIF-stripped media proxy), `api.shares.*` client facade, `ShareLinkModal.jsx` wired into `PhotoLightbox.jsx` (`HomePage.jsx`) and `AlbumsView.jsx`, and public `/s/:token` viewer (`PublicShareView.jsx` in `App.jsx`). Next launch items remain pre-beta checks & v2 hardware QA; see the [roadmap](knowledge-base/08-current-state-and-roadmap.md).
- **PhotoStudio 2.0 (Together Booth Slices 1–12)** — Implemented `TOG-01`–`TOG-14`, live WebRTC peer wiring, clock-offset shutter sync (`captureDeltaMs`), signed-in guest independent Library saves, post-exit approved keepsake retention, and direct own-slot pointer drag, pinch & keyboard arrow framing across `packages/shared/src/together.js`, `apps/server/src/modules/together/`, `apps/client/src/lib/{together-scene,together-cutout,together-webrtc,together-voice,together-clock}.js`, and `apps/client/src/components/booth/{TogetherHostLobby,TogetherGuestView,TogetherStagePanel}.jsx`. The local `selfie_segmenter.tflite` model is bundled. Remaining v2 work includes physical cross-network TURN and `< 150 ms` capture timing QA and `TOG-15` shared collections. See the [Together Booth PRD](docs/PRD-PhotoStudio-v2.0.md) and [roadmap](knowledge-base/08-current-state-and-roadmap.md).

## Earlier project history

- **Latest completed work:**
  - Unified the Blossom theme across the landing page, workspace, Clerk account screens, and Studio Editor. Shared tokens, responsive layouts, and neutral photo stages are documented in `knowledge-base/06-design-system-and-ui.md`.
  0. (`2026-12-08`) Added the public **Blossom Storybook landing page** (`apps/client/src/components/landing/`) and applied the same design direction (`design_direction.md` tokens + `design_direction_visual_guidelines.md` structure) across the Library workspace shell (`HomePage.jsx`, `gallery/library.css`, `PhotoGrid.jsx`, `PhotoFilterBar.jsx`, `QuotaBadge.jsx`, `UploadDropzone.jsx`): persistent `Sunset #F3CC97` left `SquircleIcon` rail, flat `2.5px` `#C43670` sticker outlines without hard offset shadows, wavy toolbar ribbon with perched squirrel mascot, replaced dark `zinc`/`sky` inputs in `PhotoFilterBar`, and added a compact scenic ground footer. `/` uses `<ProtectedHome publicFallback={<LandingPage />} />` so signed-in tab navigation keeps `HomePage` mounted; `/welcome` always previews the landing page.
  1. Redesigned Step 4 (`BoothSetupPicPicker.jsx`) into a responsive **5-up square photo preview grid** (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-5` on `#1E1E20` matte stages, source tabs with counts, 5-per-page pagination with `Previous` / `Page X of Y` / `Next`, direct `1`–`4` numbered corner badges, and no extra summary strip) paired with the dedicated selected-order **Preview** step (`BoothSetupWizard.jsx`).
  2. Installed `blader/humanizer` (`v4.0.0`) locally at `C:\Users\pwt\.gemini\config\skills\humanizer\SKILL.md` and applied its full anti-AI-writing pass (§1–§26) across all Photo Booth UI screens and built-in meme packs, captions, and pose tips in plain, friendly everyday English.
  3. Decluttered and streamlined the full **Photo Booth & Meme Challenge** journey from setup stepper through fullscreen 50/50 split capture and `#meme-deck-drawer`: eliminated the redundant standalone `Pic Source` step via inline source tabs (`Built-in` | `Library` | `Uploads` | `My Mix`), replaced wrapping summary chips with a single-line breadcrumb trail, flattened resting option cards, removed redundant/overlapping floating badges on the 50/50 capture stage, consolidated active filter readout onto the `Filters` button and session options into one compact icon popover, and simplified deck tiles with corner heart toggles.
  4. Built the unified, mechanically verified `knowledge-base/` Single Source of Truth + universal AI routers (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursor/rules/photostudio.mdc`, `.github/copilot-instructions.md`, `knowledge-base/AI-BOOTSTRAP.md`) + `npm run kb:verify` CI gate.
  5. Completed full Photo Booth **Meme Challenge** UI/UX, responsive (`360px`–`1440px`), and P0/P1/P2 reliability overhaul (`PhotoBoothView.jsx`, `MemeReferenceStage.jsx`, `MemePickerPanel.jsx`, `MemeReviewControls.jsx`, `HomePage.jsx`, `meme-compositor.js`, `meme-presets.js`).
  6. Completed Cozy Kawaii Stationery overhauls across `HomePage`, `PhotoGrid`, `UploadDropzone`, `AlbumsView`, and `PhotoBoothView`.
- **Testing constraints** — Authenticated browser checks need a signed-in Clerk session. Keep live credentials in local configuration and out of commits, logs and screenshots.

## Completed Milestones Checklist

- [x] PERN ESM monorepo scaffold (`packages/shared`, `apps/server`, `apps/client` in plain JS + Joi)
- [x] PostgreSQL schema & idempotent migration runner (`apps/server/src/db/migrations/001_init.sql` + `pg.Pool`)
- [x] Clerk Auth & SMS 2FA + JIT PostgreSQL `users` `5 GB` quota sync (`AUTH-01`–`AUTH-04`)
- [x] Batch Cloudinary Upload, HEIC/`sharp` `400px` WebP Thumbnails, Gallery Grid, Lightbox & Soft-Delete (`IMG-01`–`IMG-02`)
- [x] 30-Day Trash View, Restore, Permanent Delete & Scheduled Auto-Purge (`IMG-04`)
- [x] Metadata Editing, EXIF Inspector & Date/Keyword/Format/Size/Orientation Search (`IMG-03`, `SRCH-01`–`SRCH-03`)
- [x] Customizable Albums with Event Dates, Cover Fallback, Sorting, Manual `ALB-02` Custom Photo Order (`PUT /api/albums/:id/photos/order`), Delete Modes & `/albums/:albumId` Deep Links (`ALB-01`–`ALB-04`)
- [x] Live Camera Photo Booth (10 Filters) + Solo/Duo Meme Challenge (1/3/4-Shot Strips, Frames, Custom/Library/Album/Mix Decks) (`BOOTH-01`–`BOOTH-03`)
- [x] Studio Editor (Canvas2D adjustments, `DES-02` multi-photo collage templates, layers, emojis, pixel resize, `<= Target KB` compression, Copy/Overwrite/Revert) (`EDIT`, `DES`, `EMOJI`, `SIZE`, `COMP`)
- [x] Single EXIF-Stripped Download, Streaming `.zip` Batch Export & Web Share API (`EXP-01`–`EXP-02`, `SHR-02`–`SHR-03`)
- [x] Unified `knowledge-base/` Single Source of Truth + `npm run kb:verify` CI gate
- [x] Classic Booth local face tracking for Sunglasses and Cowboy Hat
- [x] Codex setup with linked project guides and an implementation review checklist
- [x] Phase 7D: Expiring / PIN-Protected `ShareLink`s (`/api/shares`) & Public `/s/:token` Viewer (`SHR-01`)
- [ ] Pre-beta launch checks (privacy policy text, budget cap, cross-browser QA)

## Full Decision History & Details

- Active roadmap & open decisions: `knowledge-base/08-current-state-and-roadmap.md`
- Architecture Decision Records (ADR-001 through ADR-010): `knowledge-base/decisions/ADR-LOG.md`
- Known issues & testing playbook: `knowledge-base/07-conventions-gotchas-testing.md`

## December 13, 2026 accessory implementation

Classic Booth accessories are implemented in local tracking and rendering modules. The user approved optional on-device ML face landmarks and locally hosted CC0 Blender-authored GLBs. See context/classic-booth-accessories/PLAN.md and CRITIQUE.md for scope and verification evidence.

## December 13, 2026 accessory follow-up

Video tracking, capture mode isolation, capability fallback, accessory-only comparison, and rapid-switch resource cleanup are verified locally. The Gallery test query optimization fixes its default timeout. All 207 tests, lint, build, and KB verification pass. Full agent instructions remain in workflow/agent-instructions.md, reached through AGENTS.md. Chrome and Firefox camera fixtures pass. The integrated camera was started and stopped without saving images. Safari, physical mobile hardware, and visual fit during actual head turns remain open.

## December 14, 2026 accessory fit

Sunglasses and Cowboy Hat use placement anchors calibrated to the existing Blender GLBs. The same full-frame landmarks drive live and captured fitting, with crop and mirroring applied at composition. Synthetic pose tests cover turns, tilt and distance changes. See the [accessory test record](context/classic-booth-accessories/CRITIQUE.md) for browser coverage and remaining physical camera checks.

## December 20, 2026 interface copy

Applied the Stop Slop copy review across the welcome page, account screens, Library, Trash, Albums, Booth, Together Booth, public shares, and editing surfaces. The UI guide records the audience and where to put limits, permissions, and recovery steps.
