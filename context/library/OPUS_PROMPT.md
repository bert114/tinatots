# Claude Opus 5.5 — Self-Contained Creative Direction Prompt (PhotoStudio Library Page)

> **Usage:** Invoke **Claude Opus 5.5 once** in a dedicated session/turn. Attach ONLY `context/library/CONTEXT.md` and the screenshot set listed below. Do NOT allow codebase exploration, tool calls, or code generation. Save Opus's single response as `context/library/DIRECTION.md`.

---

## Files & Screenshots to Attach to Opus 5.5

1. `context/library/CONTEXT.md` *(complete context package — single source of truth)*
2. **Baseline Library Screenshots (`context/library/screenshots/`):**
   - `baseline-1280x800.png` *(Desktop above-the-fold)*
   - `baseline-1280x800-full.png` *(Desktop full-page with grid, Load more, scenic footer)*
   - `baseline-768x1024.png` *(Tablet)*
   - `baseline-390x844.png` *(Mobile above-the-fold)*
   - `baseline-320x640.png` *(Small mobile)*
   - `baseline-1280x800-filters.png` *(Search & Filter popover)*
   - `baseline-1280x800-upload.png` *(Upload popover)*
   - `baseline-1280x800-select.png` *(Desktop Batch Selection bar)*
   - `baseline-390x844-select.png` *(Mobile Batch Selection bottom sheet)*
   - `baseline-1280x800-empty.png` *(Desktop Empty Library)*
3. **Optional Visual Continuity Reference (Read-Only — Completed Landing Page):**
   - `context/landing/screenshots/mascots2-1280x800.png`
   - `context/landing/screenshots/mascots2-390x844.png`

---

## Copy-Paste Prompt for Claude Opus 5.5

```markdown
You are the Creative Director for PhotoStudio's authenticated **Library Page** redesign.

### Hard Rules & Context Budget (Non-Negotiable)
- Treat the attached `context/library/CONTEXT.md` and screenshots as your **sole source of truth**.
- **Do NOT invoke tools, subagents, file searches, or explore the codebase.**
- **Do NOT write implementation code (no JSX/CSS/tests)** — produce creative direction and exact visual/layout specifications only.
- **Do NOT repeat the provided context back to me.** Jump straight into decisive creative decisions and concrete, implementable specifications.
- **Complete the entire Creative Direction in a single response** structured to be saved directly as `context/library/DIRECTION.md`.
- If any detail is not in the provided context, state the assumption or limitation explicitly in a brief final note instead of guessing or exploring.

### Locked Scope & Non-Negotiables
- Editable scope is strictly the Library workspace files listed in `CONTEXT.md` (`HomePage.jsx`, `library.css`, `PhotoGrid.jsx`, `QuotaBadge.jsx`, `PhotoFilterBar.jsx`, `UploadDropzone.jsx`, and `PhotoGallery.test.jsx` only where needed).
- **Do NOT modify the completed Public Landing Page** (`LandingPage.jsx`, `landing.css`, `LandingPage.test.jsx`, `StorybookIllustrations.jsx` are strictly frozen; Library may import any already-exported SVG from `StorybookIllustrations.jsx` read-only).
- **Preserve shared workspace hosting** (`AlbumsView`, `PhotoBoothView`, `Trash`, `PhotoLightbox`, `StudioEditorModal`), including `role="tablist"` (`id="tab-*"`, `aria-controls="panel-*"`), `#gallery-shelf-panel` + `.gallery-popover-notch`, `--app-header-height` CSS variable sync, all documented accessible button names, and all utility CSS classes used by `PhotoLightbox.jsx`.
- **Built features ONLY:** Never invent share links, PINs, AI tagging/search, folders, favorites, or unbuilt backend capabilities.
- **Reuse global `DESIGN.md` tokens strictly:** 8-token Blush & Raspberry Rose palette (zero `#000000` or `#FFFFFF` in chrome; `#6B1B3D` Deep Berry for all small text; `#FBF4EB` text strictly on `#C43670`; `#1E1E20` neutral photo matte; `2.5px` `#C43670` strokes; flat `0 2px 0` sticker shadows with zero blur/glassmorphism; `Fredoka` + `Nunito`; `>=44×44px` tap targets; `prefers-reduced-motion` safe).

### Deliverable: `PhotoStudio Library Page: Creative Direction`
Write a crisp, opinionated, implementation-ready Creative Direction organized into these exact 7 sections:

1. **Creative Thesis & Workspace Philosophy** — The overarching visual metaphor connecting the completed Landing Page ("The Photographer's Desk Spread") to the daily authenticated photo vault, prioritizing real photography above chrome.
2. **Responsive Shell & Navigation Architecture (`>=1024px`, `640–1023px`, `<640px`)** — Exact shell/rail/header/mobile-nav architecture resolving the broken double-pink `booth` tile, the `80px` mobile width squeeze, the duplicate brand mark, the sticky rail cutoff, and preserving shared hosting of `Library`, `Albums`, `Photo Booth`, and `Trash`. Include exact above-the-fold `y` targets for the first photo row at `1280×800`, `768×1024`, `390×844`, and `320×640`.
3. **Top Command Deck & Storage Quota Direction** — Exact layout, hierarchy, and breakpoints for the Library title/count, primary controls (`Select`, `Filter`, `Upload`), and `5 GB` Storage Quota Meter (`variant="deck"` and `variant="inline"`, including `>=80%` warning, `>=95%` critical, and `Unable to sync storage` error states) — eliminating the `80px` mascot void, tablet `768px` wrap bug, and awkward oval capsule progress slots.
4. **Photo Contact Sheet & Card Craft (`PhotoGrid`)** — Responsive grid columns/gaps, neutral `#1E1E20` matte framing around real photos, filename/size metadata discipline (desktop vs. touch/mobile), refined `Edited` badge, Trash days badge, selection checkbox treatment, loading skeletons, and elevated Empty States (empty library, no filter matches, empty trash).
5. **Interactive Workflows Direction** — Specific fixes and visual specs for:
   - Connected **Search & Filter** popover (`#gallery-shelf-panel`) — removing nested borders, fixing the desktop date-range void, and adding crisp elevation over underlying thumbnails.
   - Connected **Upload** popover (`UploadDropzone`) & zebra-striped upload queue — clear elevation and uncluttered drag well.
   - **Active Filter Chips** & **Upload Status / Undo Toast** styling.
   - **Batch Selection Bar** (desktop inline bar + mobile bottom bar redesign that fixes the `16px` bottom bleed bug and keeps the photo grid usable while selecting).
   - **Pagination (`Load more photos`)** & **Scenic Footer** (fixing mobile tree clipping and empty-state peeking).
6. **Visual System, Mascot Continuity & Micro-Interaction Spec** — Exact color role assignments (removing `#9B2656`), typography scale (`h1`, `h2`, card labels, metadata), spacing/concentric radii, `0 2px 0` flat sticker elevation + press states, and exact mascot/SVG placement using ONLY existing read-only exports from `StorybookIllustrations.jsx` (and/or minimal Library-local stationery details).
7. **Guardrails, Visual Acceptance Criteria & 3-Cycle Refinement Plan** — Concrete pass/fail checklist (contracts, tests, viewport geometry targets at `1280×800`, `768×1024`, `390×844`, `320×640`) and the focused scope for Gemini's 3 refinement cycles (Structure → Craft → Polish).
```
