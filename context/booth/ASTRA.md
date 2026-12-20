# PhotoStudio Booth UI

Use $impeccable for the requested UI change on the signed-in /booth page. Follow AGENTS.md. Keep the design loop paused. Use Live only if requested.

From apps/client, target src/components/booth/PhotoBoothView.jsx with Impeccable context once per session. This selects the existing Booth brief, client PRODUCT.md and root DESIGN.md. Preserve Blossom, clear control groups, keyboard access and smooth transitions that respect reduced motion.

Keep reads small. After required guidance, use rg to locate the requested label or selector. Read only the matching component section and relevant styles. Expand only to resolve a specific dependency. Avoid dumping PhotoBoothView.jsx or shared CSS.

Start in apps/client/src/components/booth/ and pick the relevant entry:

- Opening screen, mode choices or timer → BoothSetupWizard.jsx. Pose selection → BoothSetupPicPicker.jsx.
- Camera stage → BoothFullscreenCaptureStage.jsx. Meme reference or review → MemeReferenceStage.jsx or MemeReviewControls.jsx.
- Together → TogetherHostLobby.jsx or TogetherStagePanel.jsx.
- Stage switching and review layout → PhotoBoothView.jsx. Shared .bs-setup-* and .bs-booth-* rules live in ../gallery/library.css. Scope edits to Booth.

Keep camera startup user-initiated. Preserve capture, retake, unsaved work and export behavior. Inspect the affected state on mobile and desktop before and after. Run affected tests and required project checks. Summarize changes and verification gaps briefly.
