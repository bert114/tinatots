# PhotoStudio Library design direction

## Keep the photo contact sheet

Opening Library should feel like turning the page of Welcome’s photo notebook. The first thing you recognize is your own photography. The Sunset binding, rounded ink lettering, paper labels and a small illustrated detail tell you where you are. Keep the workspace compact enough to find a photo or start an upload immediately.

Use [Welcome on desktop](screenshots/reference-2026-12-21-welcome-1280.png) and [Welcome on mobile](screenshots/reference-2026-12-21-welcome-390.png) for the visual language. Compare the photo library feature card, the pill buttons and the storage ruler. The [desktop Library](screenshots/implementation-1280.png) and [mobile Library](screenshots/implementation-390.png) fixtures already show persistent captions and a separate storage line. Preserve both.

## Compose the first screen

**Desktop at 1280 × 800.** Keep the compact Sunset header, camera capybara wordmark and left navigation. Center the content within the remaining canvas, with a maximum inner width of 1088px. Align the heading, storage ruler and first photo to one left edge. Align Upload to the last photo’s right edge.

- Begin 16px below the header. Set Library in Raspberry Fredoka at 32px, weight 700. Place the small Blush count pill 8px beside it. Vertically center this group against the joined actions on the right.
- Put storage directly below the title, with 8px of separation. Keep the ruler about 340px wide. Leave the space below the actions open. Use 24px between the ruler and the first row of photos.
- Show four equal columns with 16px gaps. At this size the first row should start around 195px from the viewport top. Two rows of four labeled photos should fit in the sample view. Keep the whole heading area on Champagne without an enclosing panel.

**Mobile at 390 × 844.** Keep the slim header and fixed bottom tabs. Use 16px side insets. Stack the 26px title and count together on one line, the full-width action group on the next, then the full-width storage ruler. Allow 8–12px between groups and 16px before the first photo. Keep two equal columns with a 12px gap. The first row should begin near 216px, with two complete rows and a glimpse of the third above the tabs.

**Between sizes.** Use three columns from 640px and four from 1024px. Let the actions move below the heading whenever they would crowd the count. At 320px keep two columns, reduce outer insets to 12px and gaps to 8px. Reserve bottom space for the fixed tabs and safe area so the last caption can scroll fully into view.

## Bring Welcome’s details into the controls

1. **Round the joined actions into one pill.** Retain Select, Filter and Upload in that order. Change the squared outer corners to fully rounded ends. Use a single Raspberry outline, straight internal dividers and one hard 2px bottom shadow. Keep Sunset for Select and Filter with Berry labels. Give Upload the rightmost 40% of the group, Raspberry fill and Champagne text. Use 52px height, bold 14px Nunito and consistent line icons. Center each icon and label together. On press, depress the active segment without shifting its neighbors. Show active filters with a count and active selection with a check and selected count.
2. **Make storage read like Welcome’s ruler.** Keep the storage icon, label, used amount, limit and right-aligned percentage on one line where space allows. Use 12px bold Berry numerals with tabular spacing. Give the slim track a rounded Raspberry outline, three fine division marks and a continuous Raspberry fill proportional to actual usage. At 28% it should pass the first division slightly. Remove the nested outlines that make the four segments look empty. Welcome’s colored category example is illustrative. Library must reflect the available usage data accurately.
3. **Simplify the photo edges.** Keep the square crop and permanent Champagne label. Each print gets one 2.5px Raspberry outline, 16px outer corners, a hard 2px Raspberry offset and a 6px neutral matte around the image. Use 8px inner image corners. End the matte at the label so no dark stripe runs beneath the text. Keep a consistent 32px label area with 8px horizontal padding and 14px bold Berry Nunito. Show the saved caption first, falling back to filename. Truncate one line with an ellipsis and keep the full value accessible. Preserve the original aspect ratio in the viewer.
4. **Keep illustration at the edges.** Retain the header mascot and existing scenic footer. Use the camera capybara beside a single blank, taped print in the empty state. Keep the populated grid quiet. Omit the Welcome hero, oversized notebook, repeated stickers, tilted thumbnails, album date tabs and decorative waves.

## Keep the workspace usable

- Filter and Upload open directly beneath the controls, aligned with the grid. Keep their relationship to the triggering button visible. Preserve existing search, filter, upload progress, error recovery and dismissal behavior. Return focus to the trigger on close.
- Selection keeps the grid in place. Show a filled Raspberry circle with a Champagne check at the top left of each selected print and change its label paper to Blush. Use a separate 3px Berry focus ring with a 2px gap so a focused photo is recognizable even when selected. Keep the selected count and batch actions reachable above the mobile tabs. Keep all images at full color.
- For an empty Library, keep the title and storage line. Replace the grid with the illustrated print, the heading “Your library is empty” and a single Upload pill. Hide the joined group until the first photo arrives. For filtered results with no matches, keep the toolbar and show “No matching photos” with Clear filters. Loading placeholders follow the final print dimensions. Show a short error with Retry when loading fails.
- Keep existing navigation, photo opening, viewer controls and keyboard behavior. Maintain visible focus, at least 44 × 44px targets and reduced-motion support. Never tint user photos. Keep shared Welcome, Albums and Trash surfaces unchanged.

## Visual specification

Reuse the existing Blossom tokens. Champagne #FBF4EB is the page and label paper. Sunset #F3CC97 binds the shell and secondary actions. Blush #FBD9E5 marks counts and quiet state surfaces. Raspberry Rose #C43670 carries headings, outlines and primary actions. Deep Berry #6B1B3D carries small text. Reserve Tickle Me Pink #F283AF for brief emphasis and #1E1E20 for photo backing. Use Fredoka for headings and Nunito for controls and metadata. Keep shadows crisp with zero blur. Use the existing 4, 8, 12, 16 and 24px spacing steps.

## Visual acceptance

- Compare Welcome and Library side by side at 1280px and 390px. The same wordmark, paper color, rounded headings, ink weight and tactile buttons connect the pages. Photos occupy the largest area of the populated Library.
- With the eight-photo fixture, verify the row visibility described above. The title, ruler and first print share an edge. The joined pill has no doubled seams. Upload is identifiable at a glance.
- Check 320px, 390px, 768px and 1280px for clipping, wrapped action labels and horizontal scrolling. Scroll to the last photo and confirm that the tabs cover neither its label nor its actions at the end of the scroll.
- Check a caption, a long filename and a missing caption without hover. All labels align. Verify the ruler at 0%, 28% and 100%. Confirm that selection, focus and active filters remain distinguishable without color alone.
- Compare populated, empty, filtered, loading and error views. Opening a panel retains the heading and action group. Closing it restores the original reading order. With reduced motion enabled, every state remains understandable without movement.
