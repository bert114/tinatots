# Albums design direction — from the cover to the first page

Welcome shows a notebook filled with personal photos. On Albums, the user's own covers should carry that idea. Make the index a shelf of dated folios. Opening one reveals the same date tab and album name above a page of prints. The family resemblance comes from the paper, lettering and treatment of photographs. The layout follows the two jobs people came to do: find an album, then work with its photos.

## Albums index

**Give the first row of covers the space now occupied by the notebook illustration.** In the desktop reference, the notebook repeats a photo visible in the first folio, while the covers themselves begin around 400px from the top. Move the notebook and capybara to the empty collection, where they can introduce the first New Album action. On a populated index, the first personal image a visitor sees should be a cover they can open.

- Keep the Sunset shell, storage indicator, desktop rail and fixed mobile navigation. Center the album content in the available workspace, capped at 1120px. Use 16px outer gutters on mobile.
- Set **Albums** in Raspberry Fredoka, 48px on desktop and 36px on mobile. Place the collection total alongside it in smaller Deep Berry Nunito. Keep the title line on the Champagne canvas.
- Below the title, put **New Album** at the left and group sort and search at the right. Use individual controls with an 8px gap inside the group. Remove the mobile toolbar's enclosing pink panel and its second outline. When search opens, anchor its control at the right. At phone widths, let the field take a full row while active. Keep a clear way to close it and return focus to its trigger.
- Leave 16px between the toolbar and the shelf on mobile, 24px on desktop. At the reference sizes, use three equal columns on desktop with 24px gaps and two on mobile with 12px gaps. Align the first tab, first cover and first title in each row. An incomplete row starts at the left and keeps its column widths.
- Keep the folio construction visible in the references. Use alternating Blush and Champagne paper, an attached Sunset event-date tab, a neutral 4:3 cover, then the album name and photo count. Keep the optional description between name and count on desktop and on the detail page. Omit it from mobile shelf cards. Allow two lines for long card titles and show the full name on detail. Omit an unavailable event date while keeping neighboring covers aligned.
- Give an album without a cover the same 4:3 opening, with Champagne paper, a dashed outline, the folder-heart and “No cover yet.” Its name and count stay in their usual places. An empty album is still an album the user can open.

## Album detail

**Make the heading read like the inside of the cover.** In the current mobile view, two rows of controls appear before “Kyoto Autumn.” Put the album identity between navigation and photo actions so the user can confirm which album they opened before adding or selecting photos.

1. Place **Back to Albums** above the title panel, with the album overflow menu at the opposite edge. Keep album-level options here, including export and the existing deletion choices.
2. Set the same Sunset event tab into the upper-left edge of the paper panel, aligned with its text. Repeat the selected folio's paper color, Raspberry edge and album lettering. Below the tab, show the full album name, count and optional description in that order. Use 36px Fredoka on desktop and 28px on mobile. Size the panel to its contents with 16px internal padding. Remove the decorative tape at the opposite corner. The date tab is the identifying detail.
3. Group **Add Photos**, **Select** and the photo sort below the panel, aligned with the first print. Keep Add Photos as the filled pill and preserve its upload and add choices. In selection mode, show the selected count and existing selection actions in this same area. Make selected prints identifiable with a checkmark as well as an outline.
4. Keep the three-column desktop track and two-column mobile grid. Prints sit on Champagne with a dark matte. Keep filenames visible below each print, followed by date and size, and the **Cover** marker where applicable. Reserve a separate 44px target for the photo menu beside the caption. Let metadata wrap without moving the menu over the image. Leave room below the last row for the fixed mobile navigation.

Library's persistent captions are a good precedent for these prints. Its dense contact sheet and joined command bar serve a different browsing rhythm. Albums should give the event tab, cover and name enough space to be read as one object.

## Component finish and states

| Element | Treatment |
| --- | --- |
| Paper and ink | Champagne #FBF4EB canvas, Sunset #F3CC97 shell and tabs, Blush #FBD9E5 paper. Raspberry #C43670 for display type, outlines and primary actions. Deep Berry #6B1B3D for names in small text, descriptions, dates and counts. Use Nunito for controls and metadata. |
| Folios and prints | Use Welcome's 2.5px ink stroke, 22px outer folio corners and hard 2px downward edge. Give print frames 16px corners and images 6px corners. Keep images upright and color-accurate against #1E1E20. Place labels on paper outside the image. |
| Actions and focus | Filled Raspberry pill with Champagne text for the primary action. Outlined Champagne for secondary actions. All interactive targets are at least 44×44px. Use a visible offset focus ring that clears the card edge. Keep the focus order consistent with the reading order. |
| Empty, filtered and pending | Use the notebook once in the empty collection, with New Album close by. For an empty album, retain its title and show Add Photos beside the empty photo area. For zero search matches, keep the query visible and provide a clear-search action. Loading placeholders reserve the size of the cards they replace. Keep errors and their existing recovery actions in the affected area. |
| Motion | Let a pressed pill settle onto its hard edge. Keep photos still during browsing. Under reduced motion, communicate press, focus and selection through static outlines and marks. |

## Visual acceptance criteria

Compare with the prepared 1280×800 and 390×844 captures, using the same three albums and two-photo detail. Measure vertical positions from the viewport top with the workspace header visible.

- **Desktop index:** The three 4:3 cover openings start within the first 280px of the viewport, versus roughly 400px today. “Kyoto Autumn,” “Summer Weekend” and the coverless “Family Prints” share one row. Each title and count is visible without hover.
- **Mobile index:** The first two cover openings start within the first 245px, versus roughly 300px today. The title, count and resting toolbar fit above them. Opening search, entering a query and closing it leaves every control reachable without sideways scrolling.
- **Index to detail:** Opening “Kyoto Autumn” carries its name, paper color and event-date tab into the title panel. Back navigation is above it, photo actions below it. With the reference content at 390px, both first-row prints, filenames and photo menus are visible above the bottom navigation.
- **Photo fidelity and states:** Compare the same face on Welcome, its folio cover and the detail print. Skin tones stay consistent. Tabs, text and decorations stay outside the photo. The no-cover tile retains its footprint, the current cover has a visible label, and a selected photo has a visible checkmark.
- **Reachability:** At both sizes, tab through creation, sort, search, album opening, adding photos, selection and both menu levels. Focus stays visible, captions remain readable during focus and selection, and the final control scrolls clear of the fixed navigation. Reduced motion preserves each state cue.
