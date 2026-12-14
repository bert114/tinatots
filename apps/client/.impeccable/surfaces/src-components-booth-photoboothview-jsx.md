---
version: 1
slug: "src-components-booth-photoboothview-jsx"
primary_target: "src/components/booth/PhotoBoothView.jsx"
related_targets: ["src/components/booth/BoothSetupWizard.jsx","src/components/booth/BoothSetupPicPicker.jsx","src/components/booth/BoothFullscreenCaptureStage.jsx","src/components/booth/MemeReferenceStage.jsx","src/components/booth/MemePickerPanel.jsx","src/components/booth/MemeReviewControls.jsx"]
---

# Surface Brief — Photo Booth

**Scope.** The signed-in `/booth` page, from setup through capture and review. `/booth` opens in Classic Booth by default. `/booth?mode=meme` opens in Meme Challenge.

**Visitor mode.** Operate. The user sets up a shot, frames it, and decides what to keep or share.

**Audience and job.** Someone capturing a portrait or event photo can use Classic Booth for a single shot. Someone recreating a pose, alone or with a partner, can use Meme Challenge to make a shot or strip. Both workflows serve people using phone and desktop cameras.

## Current workflow

1. **Setup.** Explain the mode choice, then let the user select a countdown. Meme Challenge also guides users through players, shots, and reference poses. Keep the camera off on entry. Guided setup starts it through **Open Camera**. The quick-start button starts capture directly with the last setup or current defaults.
2. **Capture.** Give the live camera the full stage in Classic Booth. In Meme Challenge, keep the pose reference visible alongside the camera. Stack the two panes on phones and place them side by side on wider screens. Keep the shutter, timer, and camera state easy to locate.
3. **Review.** Keep Save to Library and retake visible. Put optional album settings and styling behind labeled disclosures. Show the captured photo or assembled strip before the user commits to a save. Support retake, comparison where available, Save to Library and album selection, download, native file sharing, and the handoff to Studio Editor. Confirm before leaving a capture or edits that would be lost.

## Constraints to preserve

- Maintain separate Classic Booth and Meme Challenge workflows. Classic Booth accessories are optional, track one prominent face on-device, and stay in the captured output. Keep the clean original available for comparison and ordinary capture available when tracking is unavailable.
- Keep camera permission and startup states clear. Preserve retry and the option to upload instead when the camera is unavailable.
- Follow the established Blossom controls and neutral camera, reference, and review stages. Keep countdown announcements, keyboard capture, visible focus, and focus return for drawers. Follow the [UI contracts](../../../../knowledge-base/06-design-system-and-ui.md) and [design system](../../../../DESIGN.md).

## Evidence and open verification

The [accessory verification record](../../../../context/classic-booth-accessories/CRITIQUE.md) includes desktop and mobile viewport tests using simulated cameras, plus a physical webcam startup check. [Mobile review fixture](../../../../context/classic-booth-accessories/screenshots/hat-mobile-review.png). Physical mobile cameras, Safari on Apple hardware, and accessory fit during real head turns still need verification.
