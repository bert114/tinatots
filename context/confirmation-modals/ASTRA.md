# PhotoStudio confirmation modals

Use `/impeccable` (`$impeccable`) to design and refine confirmation modals across the client. Follow `AGENTS.md` and keep the design loop paused. Preserve the Blossom identity.

## Impeccable context (token-saving)

- From `apps/client`, run `impeccable context` once per session with `--target src/components/gallery/ShareLinkModal.jsx` (or the modal component being edited). This loads `apps/client/PRODUCT.md`, root `DESIGN.md`, and the relevant surface brief in one pass — do not re-read full docs unless a specific section is needed.
- Read `reference/craft-floor.md` immediately before any UI edit. Treat confirmation modals as **Operate** mode: precision, scannability, restraint, and Blossom tokens over decorative flair.
- Verify rendered desktop and mobile states (e.g., via `impeccable shot` or browser check) and batch fixes.

## Goal

Replace browser confirmation boxes and inline confirmation prompts with a consistent, accessible in-app modal. Cover the signed-in pages and public flows where confirmation is needed. Preserve each action's existing meaning, safety checks, and result.

## Efficient discovery

Search for `window.confirm`, `window.alert`, `role="alertdialog"`, `confirming`, `confirm*`, destructive button labels, and existing modal components in `apps/client/src`. Inspect only matching components and their nearby state and handlers. Map every confirmation before editing. Do not read whole page files unless the local dependency requires it.

The Booth already has inline confirmations in `PhotoBoothView.jsx` for retake and strip cancel, and in `BoothSetupPicPicker.jsx` and `MemePickerPanel.jsx` for clearing uploads. `ShareLinkModal.jsx` and `StudioEditorModal.jsx` show existing modal patterns. Check Library, Albums, Trash, editor, shares, and Together Booth for further cases using targeted search.

## Interaction contract

- Open a centered modal above a dim backdrop with a plain title, specific consequence, and two clearly labeled actions. Use the Blossom colors and responsive sizes.
- Focus the safe action when it opens. Trap focus while open. Escape and the safe action close it. Restore focus to the trigger when it closes.
- Use `role="alertdialog"`, `aria-modal="true"`, and title and description references for destructive confirmations. Keep ordinary informational dialogs as `role="dialog"`.
- Make the destructive button explicit, such as `Delete photo`, `Discard edits`, or `Clear uploads`. Disable repeat submission while an action runs. Show errors and recovery without losing the pending context.
- Preserve keyboard operation, screen reader announcements, mobile safe areas, and reduced motion behavior. Keep the underlying page inert while the modal is open.
- Keep confirmation for actions that discard work, delete data, or change access. Do not add confirmation to routine navigation or reversible selection.

## Verification

Check each affected flow, cancellation, Escape, focus return, loading, failure, and success. Inspect mobile and desktop rendering. Run affected tests, lint, and build. Report any flow that could not be exercised with a real account or device.
