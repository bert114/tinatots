# HOMEPAGE-CONTEXT — Silent Single-File Execution Mode

> **Use this file as the sole reference when editing the HomePage.** It inlines all rules, design tokens, and component contracts so the AI does not waste tokens reading other files or explaining its steps.

---

## 1. Strict AI Execution Rules (Token-Saver & Silent Mode)

1. **Single-File Scope:** ONLY read and edit `apps/client/src/components/home/HomePage.jsx`. Do not edit `index.css`, child components, hooks, tests, or docs.
2. **Zero Codebase Exploration:** Do **NOT** run `grep`, `rg`, directory listings, or `read_file` on any other file (`AGENTS.md`, `MEMORY.md`, `PRD.md`, `DESIGN.md`, `index.css`, child components, or test files). Everything needed is inlined below.
3. **Silent Execution:** Output **no** intro text, **no** narration between tool calls, **no** step-by-step commentary, and **no** code snippets in chat. Read `HomePage.jsx` (targeted line ranges if only part changes), apply edits directly, and finish.
4. **Minimal Final Reply:** Reply in **at most 3 short bullet points** stating what changed in `HomePage.jsx` and any check result (if run).
5. **Self-Contained Styling:** Write all visual updates directly in `HomePage.jsx` using Tailwind utility & arbitrary-value classes (e.g., `bg-[#FBF4EB]`, `bg-[#FBD9E5]`, `border-2 border-[#C43670]`, `text-[#6B1B3D]`, `shadow-[0_2px_0_#C43670]`) so `apps/client/src/index.css` never needs to be opened or modified.

---

## 2. Inlined Design Tokens (Cozy Kawaii Stationery)

Use these exact hex tokens directly in `HomePage.jsx` Tailwind classes—do not read `DESIGN.md`:

| Role | Hex | Tailwind Arbitrary Examples |
| --- | --- | --- |
| **Canvas (Champagne)** | `#FBF4EB` | `bg-[#FBF4EB]`, `text-[#FBF4EB]` (on `#C43670` CTAs only) |
| **Rail / Soft Card (Blush)** | `#FBD9E5` | `bg-[#FBD9E5]`, `hover:bg-[#FBD9E5]` |
| **Secondary Pastel (Cherry Blossom)** | `#FBD9E5` *(deeper contrast tint `#FBC2D6`)* | `bg-[#FBC2D6]` |
| **Highlight Pink (Tickle Me Pink)** | `#F283AF` | `bg-[#F283AF]`, `hover:bg-[#F283AF]`, `border-[#F283AF]` |
| **Outlines / Primary CTA / Headings (Raspberry Rose)** | `#C43670` | `border-[#C43670]`, `bg-[#C43670]`, `text-[#C43670]`, `shadow-[0_2px_0_#C43670]`, `outline-[#C43670]` |
| **Warm Accent (Sunset)** | `#F3CC97` | `bg-[#F3CC97]` |
| **Body Ink (Deep Berry)** | `#6B1B3D` | `text-[#6B1B3D]` (required for `12px–14px` text on pink/sunset fills) |
| **Muted Ink (Muted Mauve)** | `#9B5672` | `text-[#9B5672]` (timestamps, counters, captions on `#FBF4EB`) |

### Visual Guardrails
- **Flat Sticker Elevation:** Use `border-2 border-[#C43670]` + optional `shadow-[0_2px_0_#C43670]` (0 blur). **Never** use `#000000`, `#FFFFFF`, blurry drop shadows, `backdrop-blur`, glassmorphism, or neon/sky-blue glows.
- **Contrast:** Never place `#FFFFFF` or `#FBF4EB` text on `#FBD9E5`, `#FBC2D6`, `#F283AF`, or `#F3CC97` (pair with `#6B1B3D`). Only `#C43670` buttons take `#FBF4EB` text.
- **Typography:** Rounded friendly labels (`lowercase` or gentle title case on rail/tabs), `tabular-nums` on counts/quotas.
- **Photo Neutrality:** Keep `PhotoLightbox` and `StudioEditorModal` backdrops neutral (those live in child components—do not alter them).

---

## 3. Inlined `HomePage.jsx` Contract & Preserved Selectors

Do **not** read child component files to check props—preserve these exact interfaces:

- **Export Signature:**
  `export function HomePage({ view = null, user = null, isMeLoading = false, isMeError = false })`
- **Tabs (`VIEW_TABS`):** `library` (`/library`), `albums` (`/albums`), `booth` (`/booth`), `trash` (`/trash`)
- **Child Components & Props:**
  - `<QuotaBadge user={user} isLoading={isMeLoading} isError={isMeError} />`
  - `<UserButton />`
  - `<UploadDropzone pendingFilesBatch={pendingDropBatch} onPendingFilesHandled={() => setPendingDropBatch(null)} />`
  - `<PhotoFilterBar filters={filters} onChange={updateScopedFilters} onClear={() => updateScopedFilters(DEFAULT_PHOTO_FILTERS)} />`
  - `<PhotoBoothView albums={albumsQuery.data?.albums ?? []} />`
  - `<AlbumsView onSelectPhoto={setSelectedPhoto} />`
  - `<PhotoGrid photos={...} isLoading={...} error={...} onRetry={...} isRetrying={...} onSelectPhoto={setSelectedPhoto} onUploadClick={...} onOpenBooth={...} mode={activeView} hasActiveFilters={isFiltered} onClearFilters={...} selectionMode={!isTrashView && isSelecting} selectedPhotoIds={selectedPhotoIds} onToggleSelectPhoto={togglePhotoSelection} />`
  - `<PhotoLightbox ... />` and `<StudioEditorModal ... />` (keep all existing mutation/state props intact)
- **Required DOM / ARIA Attributes (do not remove or rename):**
  - `role="tablist"` with `aria-label="Gallery view"`
  - Tab buttons: `id={`tab-${tab.id}`}`, `role="tab"`, `aria-selected={isSelectedTab}`, `aria-controls={`panel-${tab.id}`}`
  - Tab panel: `id={`panel-${activeView}`}`, `role="tabpanel"`, `aria-labelledby={`tab-${activeView}`}`
  - Shelf popover: `id="gallery-shelf-panel"`, `aria-label="Upload photos panel"` or `"Search and filter photos panel"`
  - Active filter bar: `role="region" aria-label="Active filters"`
  - Batch bar: `role="region" aria-label="Batch selection actions"`
  - Drag overlay: `role="region" aria-label="Drop photos to upload"`

---

## 4. Quick Prompt Snippet (Optional)

> Follow `HOMEPAGE-CONTEXT.md`. Stay silent, do not read any other files, and only edit `apps/client/src/components/home/HomePage.jsx`: `<your task>`
