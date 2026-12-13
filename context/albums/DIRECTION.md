# PhotoStudio Albums — Creative Direction

> **Target:** `/albums` (Albums Index) and `/albums/:albumId` (Album Detail)
> **Status:** Grounded against `context/albums/CONTEXT.md`, source-derived previews in `context/albums/screenshots/`, `DESIGN.md`, `storybook.css`, completed Library (`library.css` / `HomePage.jsx`), `AlbumsView.jsx`, and `AlbumsView.test.jsx`.
> **Downstream Input:** Implementation plan (`context/albums/PLAN.md`) and three refinement cycles (designated for Codex GPT per `context/albums/CONTEXT.md`).

---

## 1. Creative Thesis: "The Keepsake Folio Shelf"

Landing established *"The Photographer's Desk Spread"* and Library established *"The Desk, After Hours"* — a calm `#1E1E20` matte contact sheet framed by Champagne paper (`#FBF4EB`), Sunset binder bands (`#F3CC97`), Blush surfaces (`#FBD9E5`), and `2.5px` Raspberry Rose (`#C43670`) inked borders. Albums completes that physical workspace as **the shelf of keepsake photo folios sitting right beside the contact sheet**.

- **`/albums` is the folio shelf.** Each album reads like a bound photo book with a generous `4:3` cover photograph isolated inside a neutral `#1E1E20` matte, a crisp Champagne paper body, and a clearly structured bottom stamp separating title, optional notes, photo count, and event/creation date.
- **`/albums/:albumId` is opening that folio flat on the desk.** Opening an album drops the cover chrome immediately into a borderless editorial title page (title, count, stamped date, concise description, inline sort) over a curated `4:3` matte print gallery. Unlike Library's high-density 4-column `1:1` vault grid, Album Detail gives photographs slightly wider editorial breathing room (`4:3` prints, 3 columns on desktop) so curated stories feel intentional rather than like a file browser.
- **Hierarchy invariant:** Photographs lead above the fold on every viewport from `1280px` down to `320px`. Stationery warmth belongs on structural containers, date stamps, menus, and empty states—never covering user photos, never duplicating shell chrome, and never introducing blurry shadows or glassmorphism.

---

## 2. Responsive Architecture

Albums renders inside the completed `HomePage.jsx` shell (sticky Sunset top header + `196px` full-height Sunset left rail at `>=1024px`, sticky horizontal tab strip at `640–1023px`, fixed Sunset bottom tab bar at `<640px`, and the compact `.bs-ribbon[data-compact="true"]` strip directly above `AlbumsView`).

### Breakpoint Matrix

| Breakpoint | Content Width (`bs-main`) | Index Toolbar Layout | Index Grid (Cols / Gap) | Detail Header & Actions | Detail Grid (Cols / Gap) |
|---|---|---|---|---|---|
| **Desktop `>=1024px`** (`1280×800`) | Fluid up to `1120px`, `16px 28px` padding (`~1028px` at `1280px`) | **Single row:** Search (`flex-1 max-w-[360px]`) left; Sort + `New Album` pill right | `3` cols / `16px` (`~332px` folios) | **Row 1:** `Back to Albums` left; `Add Photos`, `Select`, `⋯` right. **Row 2:** Title page left; `Sort photos by` bottom-right | `3` cols / `16px` (`~332px` prints) |
| **Tablet `768–1023px`** (`768×1024`) | Full width, `10px 20px` padding (`728px` at `768px`) | **Single row:** Search (`flex-1`) left; Sort + `New Album` right | `3` cols / `14px` (`~233px` folios) | Same 2-tier layout as desktop; actions stay `flex-nowrap` on Row 1 | `3` cols / `12px` (`~234px` prints) |
| **Small Tablet `640–767px`** | Full width, `10px 20px` padding | **Single row:** Search (`flex-1`) + Sort + `New Album` | `2` cols / `14px` | Same 2-tier layout | `3` cols / `12px` |
| **Mobile `375–639px`** (`390×844`) | Full width, `12px 14px` padding (`362px` at `390px`) | **2 compact rows:** Row 1 = full-width Search (`44px`); Row 2 = Sort (`flex-1`) + `New Album` (`shrink-0`) | `2` cols / `10px` (`~176px` folios) | **Row 1:** `Back to Albums` left + `⋯` right (flex, never absolute). **Row 2:** Title + meta + clamped desc. **Row 3:** `Add Photos` + `Select` + compact `Sort` on one row | `2` cols / `10px` (`~176px` prints) |
| **Narrow Mobile `320–374px`** (`320×640`) | Full width, `10px 12px` padding (`296px` at `320px`) | Same 2-row stack; Sort (`flex-1 min-w-0`) + `New Album` (`shrink-0`, compact padding `px-3`) fit in `296px` | `2` cols / `8px` (`144px` folios) | Same 3-row stack; Row 3 fits in `296px`: `Add Photos` (`~100px`) + `Select` (`~66px`) + compact `Sort` (`~114px`) + `6px` gaps = `292px` | `2` cols / `8px` (`144px` prints) |

### Above-the-Fold First Content Row (`y`) Targets

| Viewport | Index First Folio Row `y` | Index Visible Above Fold | Detail First Photo Row `y` | Detail Visible Above Fold |
|---|---|---|---|---|
| **Desktop `1280×800`** | `<= 220px` | `>= 2` full rows (6 folios) | `<= 270px` | `>= 1.5` rows (3–6 prints) |
| **Tablet `768×1024`** | `<= 270px` | `>= 2.5` rows | `<= 320px` | `>= 2` rows |
| **Mobile `390×844`** | `<= 255px` | `>= 2` full rows (4 folios) | `<= 320px` | `>= 1.5` rows (2–4 prints) |
| **Narrow `320×640`** | `<= 250px` | `1` full row (2 folios) + Row 2 peek | `<= 310px` | `1` full row (2 prints) cleanly above bottom tab bar |

**Shell & Duplicate Heading Resolution:**
- `HomePage.jsx` renders the compact `.bs-ribbon[data-compact="true"]` showing `Albums`, the live count badge (`3 albums`, `1 of 2 albums`, `12 photos`, or `Loading…`), and `upload`.
- Inside `AlbumsView.jsx`, keep `<h2 className="sr-only">Albums</h2>` on `/albums` so the visual heading `"Albums"` appears **once** (in `.bs-ribbon`) while preserving the `h2 -> h3` heading hierarchy and `AlbumsView.test.jsx` queries.
- Tighten `.bs-ribbon[data-compact="true"]` slightly in `library.css` (`padding: 0.5rem 0.875rem; border-radius: 16px;`)—strictly scoped to `[data-compact="true"]` so Library and Trash `.bs-command-deck` remain untouched. No markup edits to `HomePage.jsx` are required unless authenticated capture reveals a demonstrated Albums-only shell defect.

---

## 3. Albums Index (`/albums`)

### 3.1 Toolbar (Search, Sort, New Album)

- Anchored directly under `.bs-ribbon` with `.album-index-tools` (bottom border `2px dashed rgba(196, 54, 112, 0.35)` or existing `var(--card-border)` rule; keep vertical padding compact `8px–12px` so photos rise high).
- **Search (`aria-label="Search albums"`):**
  - Champagne `#FBF4EB` input (`min-h-11`, `rounded-[14px]`, `2.5px` border on focus / `2px #C43670` at rest), leading `Search` icon (`#C43670`), `type="search"` (native clear on supported browsers plus explicit `44×44` clear `×` button when `indexSearch` is non-empty, or keep clean padding if native clear is used).
  - Placeholder `"Search albums..."` in **Muted Mauve `#9B5672`** (distinct from typed `#6B1B3D` Deep Berry text; WCAG AA `4.85:1` on Champagne).
  - Filters client-side on both `album.title` and `album.description`. Keep `HomePage`'s count pill synced (`X of Y albums`) via `onIndexSummaryChange`.
- **Sort (`aria-label="Sort albums by"`):**
  - Styled `<select>` (`appearance-none`, `min-h-11`, `text-base sm:text-sm`, `shadow-[0_2px_0_#C43670]`) supporting the 4 existing options: **Newest**, **Event Date**, **Name A–Z**, **Most Photos**.
  - Hide both Search and Sort when `albums.length === 0`.
- **New Album (`aria-expanded={isNewAlbumOpen}`):**
  - Full-pill primary Raspberry Rose CTA (`#C43670` fill, `#FBF4EB` ink, `shadow-[0_2px_0_#6B1B3D]`, `text-sm font-bold`, `rounded-full`). When expanded, shifts to active Tickle Me Pink `#F283AF` with `#6B1B3D` ink so its toggle state is unmistakable.
  - Placed on the far right on `>=640px` and paired beside Sort on Row 2 for `<640px`. Never add a duplicate `"+ New Album"` tile inside the cover grid.

### 3.2 Album Cover Folio Cards

Each card in the grid is a single `<button type="button">` (preserving keyboard access, tactile press physics, and `AlbumsView.test.jsx` assertions):

```
┌───────────────────────────┐
│ ┌───────────────────────┐ │  Outer shell: #FBF4EB Champagne, 2.5px #C43670,
│ │   #1E1E20 matte       │ │  rounded-[20px] (16px mobile), shadow 0 2px 0 #C43670
│ │   4:3 cover photo     │ │  Inner matte: p-1.5 (p-1 mobile), rounded-[12px]
│ │   (object-center-20%) │ │  Photo: rounded-[8px], object-cover
│ └───────────────────────┘ │
│  Kyoto Autumn             │  h3: Fredoka/Nunito 800, 15px→16px, line-clamp-2
│  Shrines, tea houses, ... │  desc (sm+ only): 14px, line-clamp-2, #6B1B3D
│  - - - - - - - - - - - -  │  1.5px dashed #C43670/35 stationery divider
│  12 photos  Event: Nov 10 │  mt-auto footer: count + Sunset Event stamp / Mauve Created
└───────────────────────────┘
```

- **Cover Ratio & Framing (`4:3` instead of `16:9`):** Upgrade cover thumbnails from `aspect-video` (`16:9`) to **`aspect-[4/3]`** with `object-cover object-[center_20%]` (`crossOrigin="anonymous"`, `loading="lazy"`, `motion-reduce:transform-none`). This eliminates forehead/eye cropping on portrait covers (visible on `Family Weekend` in `source-preview/1280x800.png`), harmonizes with the `4:3` detail gallery, and gives balanced proportions in 2-column mobile grids.
- **No-Cover Fallback:** Keep the uniform `#1E1E20` matte stage (`aspect-[4/3]`) with a centered read-only `AlbumFolderIcon` (`40px`, from `StorybookIllustrations.jsx`) and subtle Champagne micro-caption `"No cover yet"` (never a jarring blank box or mismatched aspect height).
- **Metadata Hierarchy:**
  1. **Title (`<h3>`):** `title={album.title}`, `line-clamp-2 break-words`, `text-[15px] leading-5 sm:text-base sm:leading-[22px] font-extrabold text-[#6B1B3D]`.
  2. **Description (`<p>`):** `hidden sm:block`, `title={album.description}`, `line-clamp-2 break-words text-sm leading-5 font-medium text-[#6B1B3D]` (kept in DOM for screen readers & tests; hidden visually `<640px` so mobile 2-column cards stay clean and even).
  3. **Folio Footer (`mt-auto`):** Separated by `1.5px dashed rgba(196, 54, 112, 0.35)` so footer rows align horizontally across sibling cards.
     - **Photo count:** `{n} photo` / `{n} photos`, `text-xs sm:text-[13px] font-bold tabular-nums text-[#6B1B3D]`.
     - **Date stamp:** Distinguish intentional event dates from creation timestamps visually:
       - **`Event: {date}`** (`album.customDate`): compact Sunset `#F3CC97` inline stamp pill (`rounded-full border border-[#C43670] px-2 py-0.5 text-xs font-bold tabular-nums text-[#6B1B3D]`).
       - **`Created: {date}`** (fallback): quiet `text-xs font-semibold tabular-nums text-[#9B5672]` sitting directly on Champagne `#FBF4EB` (`4.85:1` WCAG AA; compliant with the test rule prohibiting `#9B5672` on Blush/Sunset).
     - On `<640px` (`144–176px` card widths), stack count above date stamp so neither truncates or overflows at `320px`.
- **Hover & Press Physics:** Fine-pointer hover lifts `translateY(-2px)` with `0 4px 0 #C43670` flat shadow and gentle Blush `#FBD9E5` footer tint (keep `#9B5672` date text `#6B1B3D` on hover so contrast stays AA+!); `:active` presses `translateY(2px)` + `shadow-none`.

### 3.3 Inline Album Creation (`aria-label="Create album"`)

- **Behavior preserved:** Collapsed by default when `albums.length > 0`; auto-opened when `albums.length === 0`.
- **Non-empty inline drawer layout:** Full-width up to `max-w-[760px]` Blush `#FBD9E5` stationery card (`rounded-[22px]`, `border-[2.5px] border-[#C43670]`, `shadow-[0_4px_0_#6B1B3D]`), topped by a Sunset `#F3CC97` `.bs-shelf-header` bar (`AlbumFolderIcon` badge + `"New Album"` heading + `44×44` `"Close new album form"` button).
- **Compact 2-column form grid (`sm:grid-cols-2`):** Row 1 pairs `Album Title` (required, `maxLength={120}`) beside `Event Date (optional)`. Row 2 spans `Description (optional)` (`maxLength={500}`). Bottom footer row aligns `Choose Photos (optional)` / `Selected Photos (N)` + `Clear selected` on the left and full-pill primary `Create Album` on the right (`w-full sm:w-auto`). This halves vertical height on desktop so the album shelf remains visible underneath.
- **Post-create feedback:** Preserves `DismissibleStatus` (`Created album "{title}".` + `Open Album` quick-action button).

### 3.4 Index Loading, Error, Empty, and No-Matches States

| State | Visual & Structural Specification |
|---|---|
| **Loading** | `role="status" aria-label="Loading albums"`. Renders skeleton folio cards in the exact index grid (`grid-cols-2 md:grid-cols-3`, 6 desktop / 4 mobile), Champagne `2.5px #C43670` shell, `aspect-[4/3]` Blush pulse inner (`motion-reduce:animate-none`), two placeholder bars below. Zero shimmer gradients. |
| **Error** | `role="alert"` Cherry Blossom `#F9C6D8` card (`rounded-[22px]`, `2.5px #C43670`, `shadow-[0_2px_0_#C43670]`), `AlertCircle`, message, and Champagne `Retry` sticker pill. |
| **Empty (`albums.length === 0`)** | Auto-opened centered Blush folio card (`max-w-[560px] mx-auto`) with a warm hero header hosting `StationeryAlbumIllustration variant="index"` (`stroke="#C43670"`), `<h3>No albums yet</h3>`, concise subtitle, and the inline creation fields below. If manually collapsed, shows a centered empty card with `StationeryAlbumIllustration variant="index"` and primary `Create First Album` pill. |
| **No Search Matches** | Centered Blush stationery card (`max-w-[480px] mx-auto`) with compact `44px` `AlbumFolderIcon` (no oversized mascot), `<h3>No matching albums</h3>`, `"Try a different title or description keyword."`, and Champagne `Clear search` sticker pill. |

---

## 4. Album Detail (`/albums/:albumId`)

### 4.1 Header ("The Opened Folio Title Page")

**Remove the boxed Blush cover-repeat card completely.** Replace it with a clean, borderless editorial title page directly on the Champagne canvas—matching Library's borderless `.bs-command-deck` restraint and eliminating the `~140px` mobile cover-duplication cost seen in `detail-preview/390x844.png`.

**Desktop & Tablet (`>=640px`) Layout:**
```
[ ← Back to Albums ]                                  [ + Add Photos ▾ ]  [ Select ]  [ ⋯ ]

Kyoto Autumn
12 photos  ·  [ Event: Nov 10, 2026 ]
Shrines, tea houses, and red maple leaves across Arashiyama.         Sort [ Date Taken ▾ ]
- - - - - - - - - - - - - - 2px dashed #C43670/35 ("page fold") - - - - - - - - - - - - - -
```

**Mobile (`<640px`, including `320px`) Layout:**
```
[ ← Back to Albums ]                                                                  [ ⋯ ]

Kyoto Autumn
12 photos · [ Event: Nov 10, 2026 ]
Shrines, tea houses, and red maple leaves... Show more

[ Add Photos ]  [ Select ]  [ Date Taken ▾ ]
- - - - - - - - - - - - - - 2px dashed #C43670/35 ("page fold") - - - - - - - - - - - - - -
```

- **Row 1 (Navigation & Overflow):** `Back to Albums` (Champagne secondary sticker, `min-h-11`, `ArrowLeft` icon). On `<640px`, place `⋯` (`aria-label="Album menu"`) on the right of Row 1 via normal `flex items-center justify-between`—eliminating `max-sm:absolute` so it can never overlap `Back to Albums` at `320px`.
- **Title Page Copy:**
  - `<h2>{album.title}</h2>`: `Fredoka`, `text-[26px] leading-8 sm:text-[30px] sm:leading-[36px] font-bold break-words text-[#6B1B3D]`.
  - Metadata row: `{photos.length} photo(s)` (`tabular-nums font-bold text-[#6B1B3D]`) · `Event: {date}` in a Sunset `#F3CC97` inline pill (`border border-[#C43670]`) or `Created: {date}` in `#9B5672` on Champagne.
  - Description (optional): `max-w-[68ch] text-sm leading-5 font-semibold break-words text-[#6B1B3D]`. On `<640px` when `length > 80`, clamp to 2 lines with an inline `min-h-11` `"Show more"` / `"Show less"` toggle (`aria-expanded`).
- **Action Cluster:**
  - **`Add Photos`** (single primary full-pill `#C43670` CTA, `aria-haspopup="menu"`): opens `"Add photos options"` (`From Library`, `Upload from Device`).
  - **`Select` / `Done`** (secondary sticker, `aria-pressed={isSelecting}`, shifts to Sunset `#F3CC97` when active): hidden when `photos.length === 0`.
  - **`Sort photos by`** (`Date Taken`, `Date Added`, `Name A–Z`, `File Size`): sits bottom-right of the title page on `>=640px` (eliminating the redundant `"Gallery"` subheading row!) and joins Row 3 beside `Add Photos` + `Select` on `<640px`. Hidden when `isSelecting` is active or `photos.length === 0`.
  - **`Album menu` (`⋯`, `44×44`):** Houses `Edit Details` / `Hide Edit Details`, a rounded Blush (`rounded-[12px]`) ZIP export section showing `{count} photos · {totalSize}`, the `Remove location (GPS) & camera info` checkbox, and Sunset `Download All (.zip)` item, followed by a `1.5px dashed #C43670/35` divider and `Delete Album`.

### 4.2 Photo Gallery & Print Cards

- **Grid:** `grid-cols-2 gap-2.5` (`8px` at `<390px`) `<640px` → `grid-cols-3 gap-3` `640–1023px` → `grid-cols-3 gap-4` `>=1024px`.
- **Print Card (`<article>`):**
  - Outer shell: Champagne `#FBF4EB` paper, `2.5px solid #C43670`, `rounded-[16px]` mobile / `rounded-[20px]` desktop, flat `0 2px 0 #C43670` shadow.
  - **Photo Stage:** `aspect-[4/3]` inside `#1E1E20` neutral photo matte (`p-1` mobile / `p-1.5` desktop, concentric `rounded-[10px]` matte / `rounded-[6px]` image). Image uses `object-cover object-[center_20%]`, `crossOrigin="anonymous"`, `loading="lazy"`, subtle `1.02` hover scale on fine pointers (`motion-reduce:transform-none`). Clicking opens `PhotoLightbox` (or toggles selection when `isSelecting`).
  - **Zero resting clutter on photos:** Keep the photograph unobstructed at rest. Only transient `Removing…` (`role="status"` top-left while a removal mutation is pending) or the Selection Mode checkbox (`26×26px` rounded square top-right) ever sits inside the matte corner.
  - **Print Footer Strip:**
    - Left column (`min-w-0 flex-1`):
      - Filename: `truncate text-sm font-extrabold text-[#6B1B3D]` with `title={photo.filename}`.
      - Metadata: `{photoDate} · {formatBytes(photo.sizeBytes)}` (`text-xs font-semibold tabular-nums text-[#9B5672]` on Champagne `#FBF4EB`; switches to `#6B1B3D` when the selected card shell turns Sunset `#F3CC97`!).
      - Status indicators (inline below metadata when present, max 2): **`Cover`** (Sunset `#F3CC97` fill, `1.5px #C43670` border, `#6B1B3D`, `11px` bold pill) and **`Edited`** (Champagne `#FBF4EB` fill, `1.5px #C43670` border, `#6B1B3D`, `11px` bold pill — exact visual parity with Library).
    - Right slot: `44×44` `⋯` photo overflow trigger (`aria-label="Photo actions for {photo.filename}"`, hidden during Select mode). Opens `Set as Cover` (or read-only `Current Cover` indicator) and `Remove from Album`.

### 4.3 Selection Mode & Batch Selection Bar

- **Entering/Exiting:** Toggle via `Select` / `Done` button, or press `Escape` (when no modal, menu, or `Edit Details` form is open).
- **Selected Print Card State (redundant non-color cues):**
  1. Card shell fills Sunset `#F3CC97` with `#C43670` outer ring (`box-shadow: 0 0 0 2px #C43670, 0 3px 0 #6B1B3D`).
  2. Top-right `26×26px` rounded-square checkbox (`rounded-[8px]`, `border-2 border-[#C43670]`, matching Library!) fills `#C43670` with Champagne `#FBF4EB` check icon (unselected: `#FBF4EB` empty square) + subtle `bs-check-wiggle` animation (`motion-reduce:animate-none`).
  3. Card button carries `aria-pressed={isSelected}`.
- **Batch Selection Bar (`role="region" aria-label="Album batch selection actions"`):**
  - **Desktop & Tablet (`>=640px`):** Sticky elevated Blush bar (`position: sticky; top: calc(var(--app-header-height, 56px) + 8px); z-index: 18`, `rounded-[18px]`, `border-[2.5px] border-[#C43670]`, `shadow-[0_3px_0_#C43670]`). **Eliminate the nested bordered box** around the GPS checkbox: keep the selection count pill (`{n} selected · {bytes}`), `Select All ({total})`, and `Clear` cleanly grouped, separated by a `1.5px dashed #C43670/40` divider from the inline `Remove location (GPS) & camera info` checkbox, `Download Selected (.zip)` (Champagne sticker, disabled when `0` or `>25`), and `Remove Selected` (**strictly Deep Berry `bg-[#6B1B3D] text-[#FBF4EB]`**, distinct from `#C43670`!).
  - **Mobile (`<640px`):** Sticky compact Blush `<details>` disclosure bar pinned below the top Sunset header (`position: sticky; top: calc(var(--app-top-bar-height, 52px) + 6px); z-index: 20`, `shadow-[0_3px_0_#6B1B3D]`). Using a top sticky bar instead of `fixed bottom-0` prevents collision with `HomePage.jsx`'s fixed bottom Sunset tab bar while keeping `>80%` of the gallery visible! Collapsed `<summary>` displays `{n} selected` + `Actions ▾`; expanding reveals a crisp 2-column action grid (`Select All ({total})`, `Clear`, full-width GPS checkbox, `Download Selected (.zip)`, `Remove Selected`).
  - **25-Photo ZIP Cap Notice:** When `selectedPhotoIds.length > 25`, display the inline Champagne `role="status"` notice explaining ZIP is limited to 25 photos while keeping `Remove Selected` enabled for all selected items.

### 4.4 Detail Feedback, Loading, Error, and Empty States

- **Active ZIP Export Banner:** Sunset `#F3CC97` `role="status"` banner (`border-[2.5px] border-[#C43670]`, `shadow-[0_2px_0_#C43670]`) displaying spinner + `Zipping {count} photo(s) ({bytes})…` (`tabular-nums`) and Deep Berry `Cancel ZIP` button.
- **Undo Removal Banner:** Champagne `DismissibleStatus` (`role="status"`) displaying `"Removed from album — original stays in Library"` (or plural batch copy) + Sunset `Undo` button (`RotateCcw` icon) restoring photos back into the album.
- **Loading State:** `role="status" aria-label="Loading album details"` showing lightweight borderless title/meta skeleton bars + matching `4:3` matte print skeletons (`motion-reduce:animate-none`). Cold deep links keep `HomePage`'s count pill at `"Loading…"` (never flashing `"0 photos"`).
- **Error State:** `role="alert"` Cherry Blossom `#F9C6D8` card with `AlertCircle`, message, and `Retry` button (`Back to Albums` stays reachable above).
- **Empty Album (`photos.length === 0`):** Centered Blush folio card (`max-w-[520px] mx-auto`, `rounded-[24px]`, `border-[2.5px] border-[#C43670]`, `shadow-[0_2px_0_#C43670]`) anchored by `StationeryAlbumIllustration variant="empty-album"`, `<h3>This album has no photos yet</h3>`, album-titled subtitle, primary full-pill `Add from Library`, and secondary `Upload to Album`.

---

## 5. Components and Interactions

### 5.1 Menus & Viewport-Safe Anchoring

All popover menus share one elevated stationery grammar: Champagne `#FBF4EB` surface, `border-[2.5px] border-[#C43670]`, `rounded-[18px]`, `shadow-[0_4px_0_#6B1B3D]`, `p-1.5`, items `min-h-11 rounded-[12px]`.

| Menu | Trigger | Alignment & `320px` Width Guard | Contents |
|---|---|---|---|
| **Add Photos Menu** | `Add Photos` | **`left-0 sm:left-auto sm:right-0`**, `w-[min(14rem,calc(100vw-24px))]` *(fixes mobile left-edge clipping when trigger sits on the left of Row 3!)* | `From Library`, `Upload from Device` |
| **Album Actions Menu** | `Album menu` (`⋯`) | **`right-0`**, **`w-[min(18rem,calc(100vw-24px))]`**, `max-h-[70dvh] overflow-y-auto` *(replaces 320px fixed width; guarantees `12px` safe margin at `320px`)* | `Edit Details` / `Hide Edit Details`; rounded (`rounded-[12px]`) Blush ZIP block (count · bytes, GPS checkbox, Sunset `Download All (.zip)`); dashed divider; `Delete Album` |
| **Photo Overflow Menu** | `Photo actions for {name}` | Alternating on `<640px`: `left-0 right-auto` for even-index left column, `right-0` for odd-index right column & `>=640px`; `w-[min(13rem,calc(100vw-24px))]` | `Set as Cover` (or read-only `Current Cover`), `Remove from Album` |

### 5.2 Forms & Modals

- **`AlbumSettingsForm` (`Edit Details`):** Blush card (`rounded-[22px]`, `2.5px #C43670`, `shadow-[0_4px_0_#6B1B3D]`) with a Sunset `#F3CC97` `.bs-shelf-header` bar (`Edit Details` + `44×44` close button). Preserves dirty-state tracking across background `album.updatedAt` refreshes (sort/cover changes), `Escape`/close discard guard (`Keep Editing` / `Discard Changes`), whitespace-trimmed dirty detection, and auto-close on save.
- **`AddPhotosModal` (`role="dialog" aria-modal="true"`):**
  - Backdrop: warm translucent Deep Berry veil `bg-[#2A1620]/45` (zero `backdrop-blur`, replacing washed-out `bg-[#FBF4EB]/90` so the modal clearly lifts off the Champagne canvas).
  - Card: `max-w-[880px] max-h-[85dvh] rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBD9E5] shadow-[0_4px_0_#6B1B3D]`. Header bar in Sunset `#F3CC97` (`title`, `X selected · Showing Y of Z`, `44×44` close button).
  - Selectable photo grid: `grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3`; each card frames its `1:1` thumbnail in `#1E1E20` matte (`p-1`, `object-cover object-[center_20%]`), `26×26px` rounded-square checkbox top-right, truncated `text-sm` filename (`title={photo.filename}`), and `date · size`. Preserves Search, `Load more`, empty-library (`Upload Photos`), all-already-added, and no-match states.
- **`DeleteAlbumDialog` (`role="dialog" aria-modal="true"`):**
  - Same `bg-[#2A1620]/45` non-blurred backdrop, `max-w-lg rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBD9E5] shadow-[0_4px_0_#6B1B3D]`.
  - Safe row: `Cancel` (initial focus, Champagne) + `Delete Album Only (Keep Photos)` (Sunset `#F3CC97`).
  - Destructive zone (only when `photoCount > 0`): dashed `2px #6B1B3D` Champagne callout noting 30-day Trash retention + full-width **`Delete Album & Move Photos to Trash`** (**`bg-[#6B1B3D] text-[#FBF4EB]`**, never `bg-[#C43670]`).

### 5.3 Buttons, Motion, Focus & Accessibility States

| State / Control | Exact Specification |
|---|---|
| **Primary CTA** (`New Album`, `Add Photos`, `Create Album`, `Save Album`, `Add N Photos`, `Add from Library`) | `rounded-full border-2 border-[#C43670] bg-[#C43670] text-[#FBF4EB] shadow-[0_2px_0_#6B1B3D]`. Hover (fine pointer): `bg-[#6B1B3D] border-[#6B1B3D] translateY(-1px) shadow-[0_3px_0_#6B1B3D]` *(or `#F283AF` + `#6B1B3D` if keeping soft pastel shift; `#6B1B3D` matches Library `upload` hover!)*. Active: `translateY(2px) shadow-none`. |
| **Secondary Sticker** (`Back to Albums`, `Select`, `Choose Photos`, `Cancel`, `Retry`, `Download Selected`) | `rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] shadow-[0_2px_0_#C43670]`. Hover: `bg-[#FBD9E5] translateY(-1px) shadow-[0_3px_0_#C43670]`. Active: `translateY(2px) shadow-none`. |
| **Warm Action** (`Delete Album Only`, `Download All (.zip)`, `Undo`, active `Select`) | `bg-[#F3CC97] text-[#6B1B3D] border-2 border-[#C43670] shadow-[0_2px_0_#C43670]`. |
| **Destructive Action** (`Remove Selected`, `Delete Album & Move Photos to Trash`, `Discard Changes`, `Cancel ZIP`) | `bg-[#6B1B3D] text-[#FBF4EB] border-2 border-[#6B1B3D] shadow-[0_2px_0_#C43670]` — strictly separated from positive `#C43670` CTAs. |
| **Focus Visible** | Retain `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]` across `AlbumsView` controls (explicitly verified in `AlbumsView.test.jsx`), never `outline-none` without replacement. |
| **Keyboard `Escape` Precedence** | 1) Modal dialog (`useDialogFocusTrap` + `inert` background + focus restoration to trigger) → 2) Open popover menu (`setOpenMenu(null)`) → 3) `Edit Details` discard guard / close → 4) In-album `Select` mode exit. |
| **Reduced Motion** | `@media (prefers-reduced-motion: reduce)` and `motion-reduce:*` disable all hover lifts, press translates, image zoom scales, spinner/pulse animations, and chevron rotations. |
| **Touch Targets** | Every button, select, input, checkbox label, and disclosure summary strictly `>= 44×44px` (`min-h-11 min-w-11`). |

---

## 6. Visual Specifications

### 6.1 Canonical Color Token Map (Reuse `storybook.css` — Zero New Hex Values)

| Semantic Role | CSS Variable (`storybook.css`) | Hex | Strict Usage Rules |
|---|---|---|---|
| Workspace / Card Paper | `--color-bg-canvas` | `#FBF4EB` | Page canvas, folio/print card shells, inputs, menus, inverse text **only** on `#C43670` or `#6B1B3D` |
| Soft Panel Surface | `--color-surface-blush` | `#FBD9E5` | Inline forms, modals, batch bar, empty cards, loading pulses, menu ZIP block |
| Soft Danger / Hover Tint | `--color-surface-blossom` | `#F9C6D8` *(legacy `#FBC2D6` permitted where existing)* | Error alerts, subtle hover tints (pair strictly with `#6B1B3D`) |
| Warm Stationery Accent | `--color-surface-warm` / `--color-bg-rail` | `#F3CC97` | Modal/drawer header strips, `Event:` & `Cover` stamps, active `Select`, `Undo`, `Delete Album Only` |
| Playful Active Highlight | `--color-accent-primary` | `#F283AF` | Active menu/button toggles (pair strictly with `#6B1B3D`; never light text on top) |
| Ink Outlines & Primary CTA | `--color-ink-primary` / `--color-border-ink` | `#C43670` | `2px–2.5px` strokes, primary CTAs, icons, focus rings, card shadows |
| Primary Body & Danger Fill | `--color-ink-body` | `#6B1B3D` | **Mandatory** for all small text (`12–14px`) on Blush, Cherry Blossom, Sunset, and Tickle Me Pink (`>= 8.7:1` on Blush); destructive button fills; elevated shadows |
| Muted Secondary Metadata | `--color-ink-muted` | `#9B5672` | Placeholders, `Created:` dates, and `date · size` captions **strictly on Champagne `#FBF4EB` only** (`4.85:1` WCAG AA) |
| Neutral Photo Matte | `--color-photo-matte` | `#1E1E20` | Surround inside every album cover, detail photo print, and picker thumbnail |
| Modal Veil | `--primitive-plum-950` at 45% | `rgba(42, 22, 32, 0.45)` | Non-blurred modal backdrop |

**Banned in Albums chrome:** `#000000`, `#FFFFFF`, `#9B2656`, Tailwind gray/zinc/sky/emerald/rose/amber palettes, CSS gradients, blurry `box-shadow`, and `backdrop-filter`.

### 6.2 Typography Scale (`Fredoka` + `Nunito`)

| Element | Font Family | Size / Line-Height | Weight & Style |
|---|---|---|---|
| Detail Album Title (`<h2>`) | `Fredoka` | `26px / 32px` (`<640px`), `30px / 36px` (`>=640px`) | `700`, `#6B1B3D`, `break-words` |
| Modal / Empty / Drawer Heading (`<h3>`) | `Fredoka` | `18px / 24px` (modal/empty), `16px / 22px` (drawer) | `700`, `#6B1B3D`, `break-words` |
| Index Folio Card Title (`<h3>`) | `Nunito` | `15px / 20px` (`<640px`), `16px / 22px` (`>=640px`, `sm:text-base`) | `800`, `#6B1B3D`, `line-clamp-2` |
| Body / Description / Filename / Controls | `Nunito` | `14px / 20px` (`text-sm`) | `500–700`, `#6B1B3D` |
| Text Inputs & Selects | `Nunito` | `16px / 22px` (`<640px`, prevents iOS auto-zoom), `14px / 20px` (`sm:text-sm`) | `600–700`, `#6B1B3D` |
| Metadata, Counts, Dates, Byte Sizes | `Nunito` | `12px–13px / 16px–18px` | `600–700`, `tabular-nums` mandatory |
| `Cover` & `Edited` Badges | `Nunito` | `11px / 14px` | `800`, `#6B1B3D`, gentle title case (no all-caps) |

### 6.3 Spacing, Borders, Concentric Radii, Elevation & Token Consolidation

- **CSS Consolidation (Addresses Tailwind drift noted in `CONTEXT.md`):** Add a compact, Albums-scoped `.bs-album-*` section inside `@layer components` in `apps/client/src/components/gallery/library.css` (e.g., `.bs-album-grid`, `.bs-album-folio`, `.bs-album-print-grid`, `.bs-album-print`, `.bs-album-matte`, `.bs-album-menu`, `.bs-album-batch-bar`, `.bs-album-fold-rule`) referencing `storybook.css` custom properties so `AlbumsView.jsx` stops repeating raw hex/border/shadow Tailwind strings while keeping all test-asserted utility classes (`bg-[#1E1E20]`, `text-[#6B1B3D]`, `bg-[#6B1B3D]`, `focus-visible:outline-[#C43670]`, `motion-reduce:*`, `active:translate-y-[2px]`, `active:shadow-none`, `appearance-none`, `shadow-[0_2px_0_#C43670]`) intact.
- **Borders:** `2.5px solid var(--color-border-ink)` (`--card-border`) on folio cards, print cards, drawers, modals, and menus; `2px solid #C43670` on inputs, selects, and secondary buttons; `1.5px` on compact badges and dashed stationery dividers (`1.5px–2px dashed rgba(196, 54, 112, 0.35)`). Never nest a bordered card inside a bordered card (exception: intentional dashed danger callout in `DeleteAlbumDialog` and discard guard in `AlbumSettingsForm`).
- **Concentric Radii:** Modals & empty cards `24px` → drawers `22px` → folio/print cards `20px` (`16px` mobile) → menus/controls `18px` / `14px` → `#1E1E20` photo mattes `12px` (`10px` mobile) → inner photos `8px` (`6px` mobile) → primary CTAs & badges `9999px`. Zero `0px` corners on interior blocks (round the Album menu ZIP block to `12px`).
- **Flat Sticker Elevation (Zero Blur):**
  - Rest cards & secondary buttons: `0 2px 0 #C43670` (`--bs-shadow-card`)
  - Primary CTAs: `0 2px 0 #6B1B3D` (`--bs-shadow-primary`)
  - Fine-pointer hover cards / sticky batch bar: `0 4px 0 #C43670` / `0 3px 0 #C43670`
  - Elevated popovers, menus, drawers, modals: `0 4px 0 #6B1B3D` (`--bs-shadow-popover`)

### 6.4 Illustration Placement

- **Empty Albums Index (`No albums yet`):** `StationeryAlbumIllustration variant="index"` (`112×96px`, `aria-hidden="true"`, `stroke="#C43670"`).
- **Empty Album Detail (`This album has no photos yet`):** `StationeryAlbumIllustration variant="empty-album"` (`112×96px`, `aria-hidden="true"`).
- **No-Cover Album Folio & No Search Matches:** Read-only `AlbumFolderIcon` imported from `StorybookIllustrations.jsx` (`40–44px`, `aria-hidden="true"`).
- **Zero illustrations** on populated index grids, detail headers, toolbars, or overlapping photographs.

---

## 7. Design Guardrails

### Must Remain Unchanged
- **Frozen / Read-Only Files:** `LandingPage.jsx`, `landing.css`, `LandingPage.test.jsx`, `StorybookIllustrations.jsx`, `App.jsx`, `PhotoGrid.jsx`, `PhotoLightbox.jsx`, `QuotaBadge.jsx`, `UploadDropzone.jsx`, `StudioEditorModal.jsx`, `storybook.css`, backend routes, and `packages/shared`.
- **Completed Library Experience:** Preserve `.bs-command-deck`, `.bs-deck-actions--joined`, `.bs-photo-grid`, `.bs-batch-bar`, and all unrelated working-tree changes in `HomePage.jsx` and `library.css`.
- **Routes, Shell & Test Contracts:** `/albums` and `/albums/:albumId` routing; `role="tablist"`, `tab-albums`, `aria-controls="panel-albums"`, `panel-albums`; `HomePage` callbacks (`onSelectAlbum`, `onSelectPhoto`, `onUploadToAlbum`, `onViewTrash`, `onActiveAlbumChange`, `onIndexSummaryChange`); all existing accessible labels, menu/dialog roles, dirty-form guard, ZIP abort/EXIF toggle, 25-photo ZIP cap (with unlimited batch removal), undo removal, delete keep-vs-Trash modal, and cold deep-link `Loading…` state.

### Must Avoid
- Adding unsupported features (share links, collaborators, drag-and-drop reordering, tags on albums, AI descriptions, smart albums, per-album cover cropper, index-card kebab menus).
- Repeating `"Albums"` visibly twice on `/albums`, or re-introducing a duplicate cover thumbnail card above the detail gallery.
- Using `position: absolute` on mobile header controls, fixed `320px` menu widths, or `right-0` on left-anchored mobile menus (`Add Photos`).
- Placing `#9B5672` text on Blush, Cherry Blossom, or Sunset surfaces; placing `#FBF4EB` text on pastels; using `#C43670` for destructive actions (`Remove Selected`, `Delete Album & Move Photos to Trash`).
- Generic SaaS/AI patterns: gradients, glassmorphism, blurry drop shadows, tilted polaroid piles on populated grids, emoji UI chrome, kicker labels over headings, or sharp `0px` corners inside rounded containers.

---

## 8. Acceptance Criteria (Three-Cycle Refinement Loop)

### Evidence Discipline (Mandatory on Every Capture)
- **`[SOURCE PREVIEW]`**: Static HTML/CSS preview derived from component markup with landing photo assets (e.g., `context/albums/screenshots/source-preview/*` and `detail-preview/*`). Valid **only** for provisional layout geometry, token parity, and `320px` fit checks.
- **`[AUTH CAPTURE]`**: Live rendered app in an authenticated Clerk browser session on `/albums` and `/albums/:albumId` with real API/Cloudinary imagery and interactive state transitions. **Required before final design sign-off.**
- `screenshots/auth-loading-1280x800.png` and `screenshots/auth-loading-390x844.png` show only the unauthenticated Clerk loader and must **never** be cited as Albums baselines.

### Cycle 1 — Structure & Responsive Layout
1. **No Duplicate Chrome:** Only one visible `"Albums"` heading renders on `/albums` (`h2.sr-only` preserved for a11y); detail header contains zero repeated cover thumbnail card and zero standalone `"Gallery"` row.
2. **Above-the-Fold Geometry:** Measured `y` of first folio row and first detail photo row meet §2 targets across `1280×800`, `768×1024`, `390×844`, and `320×640`.
3. **Grid & `320px` Fit:** Index renders `2` cols `<768px` / `3` cols `>=768px` with `4:3` matte covers; detail renders `2` cols `<640px` / `3` cols `>=640px` with `4:3` matte prints. Zero horizontal overflow (`scrollWidth <= clientWidth`) at `320px`, and mobile Detail Row 1 (`Back` + `⋯`) and Row 3 (`Add Photos` + `Select` + `Sort`) fit without absolute-position collision or wrapping.
4. **Menu & Batch Bar Geometry:** `Album menu` (`w-[min(18rem,calc(100vw-24px))]`), `Add Photos` menu (`left-0 sm:right-0`), alternating left/right `Photo actions` menus, and sticky mobile `<details>` batch bar stay strictly within the `320px` viewport without colliding with the bottom tab bar.
5. **Functional Parity:** `npm test` (including full `AlbumsView.test.jsx`) and `npm run lint` pass with zero regressions.

### Cycle 2 — Visual Craft & Component Styling
1. **Token Consolidation:** `.bs-album-*` rules live in `@layer components` of `library.css` using `storybook.css` tokens; zero `#000000`, `#FFFFFF`, `#9B2656`, legacy dark classes, gradients, blurry shadows, or `backdrop-blur`.
2. **Folio & Print Craft:** Every album cover, detail photo, and picker thumbnail sits inside a `#1E1E20` matte (`object-cover object-[center_20%]`) with concentric radii and flat `0 2px 0` / `0 4px 0` sticker shadows matching Library.
3. **Typography & Metadata Hierarchy:** Search placeholder renders `#9B5672` on Champagne; `Event:` date stamps use Sunset `#F3CC97` vs `Created:` in `#9B5672` on Champagne; `Cover` and `Edited` badges sit cleanly in the print footer without obstructing photos; Album menu ZIP block has `12px` rounded corners.
4. **Drawers, Modals & States:** `Create album` (compact 2-col desktop), `Edit Details` (Sunset header strip), `AddPhotosModal`, and `DeleteAlbumDialog` use `#2A1620/45` non-blurred backdrops and `0 4px 0 #6B1B3D` flat elevation; empty, loading, error, no-match, ZIP progress, and Undo states match §3–§5.
5. **Zero Unrelated Regressions:** Library and Landing remain visually and functionally unchanged.

### Cycle 3 — Polish, Responsiveness & Accessibility Sign-Off
1. **`[AUTH CAPTURE]` Verification:** Authenticated browser captures inspected across `1280×800`, `768×1024`, `390×844`, and `320×640` for `/albums`, `/albums/:albumId`, and touched interactive states (empty index, New Album form, Album menu, Add Photos menu, photo overflow menu, Edit Details, Selection mode + batch bar, AddPhotosModal, DeleteAlbumDialog).
2. **Edge-Case Stress Check:** 60-character unbroken album title & filename (`break-words` / `truncate` + `title` tooltip), `0` photos, `1` photo singular copy, `>25` photos batch selection (ZIP disabled with status notice, `Remove Selected` enabled), and portrait/landscape/wide aspect ratios verified cleanly.
3. **Accessibility & Contrast:** WCAG AA contrast verified (`>= 4.5:1` text, `>= 3:1` borders/UI; zero `#9B5672` on Blush/Sunset/Cherry); `smallTargets = []` (`>= 44×44px` on all controls at `320px`); full keyboard Tab + `Escape` precedence chain + dialog focus trap / `inert` / focus restoration verified; `prefers-reduced-motion: reduce` freezes all motion.
4. **Build & Repo Checks:** `npm test`, `npm run lint`, and `npm run build` pass cleanly (plus `npm run kb:verify` if any documented UI contract changes). Every actual check and any remaining limitation (e.g., unavailable authenticated session) is recorded honestly in `CRITIQUE.md`.

---

### Assumptions & Limitations (Brief)
- **Preview vs. Working-Tree Delta:** The source-derived screenshots in `context/albums/screenshots/` were captured from an earlier markup baseline; the current working tree already contains partial edits in `AlbumsView.jsx` / `AlbumsView.test.jsx` alongside the completed Library toolbar in `library.css` / `HomePage.jsx`. Implementation should build directly on the current working tree while preserving all unrelated Library changes.
- **Provisional Visual Evidence:** All layout critiques in this document are grounded in source code and `[SOURCE PREVIEW]` renders using landing assets. Live user data, Cloudinary image loading, and Clerk-hosted interactive flows remain unverified until `[AUTH CAPTURE]` inspection in Cycle 3.
