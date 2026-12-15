# PhotoStudio 2.0 — Together Booth

**Product requirements document · December 15, 2026 · Planned, pending implementation**

**Two cameras. One frame. No matter the distance.**

Together Booth lets two people in different places pose for a photo together. Each opens a camera on their own device. Both see themselves in the same live scene, with their real backgrounds removed. They can lean toward each other, line up their hands to make a heart and keep the moment they both like.

This document extends the [approved PhotoStudio MVP](PRD-PhotoStudio-MVP.md) for the responsive web app and PWA. Version 2.0 describes a proposed product release. The existing Classic Booth and single-camera Meme Challenge Duo experience stay unchanged.

## Who this is for

**Primary audience** — Partners in a long-distance relationship who want to share an everyday moment and take a photo together. Friends and family living apart can use the same experience.

> As someone in a long-distance relationship, I want to see us posing together before the shutter goes off, so we can make each other laugh, adjust the pose and choose a photo that feels like us.

**The defining test** — One partner forms half a heart with their hand in front of a phone camera. The other, using a laptop, moves their hand until their fingertips meet on screen. Both see the same heart across the center of the scene. The saved photo preserves that alignment, with no divider, camera tiles or room backgrounds.

## From invitation to keepsake

1. **Invite.** A signed-in host opens Photo Booth, selects **Together Booth** and sends a private link to one person. The guest can request entry without creating an account. The host sees the request and accepts or declines it.
2. **Preview privately.** Each person opens their own camera, checks the background removal and chooses when to share. Show who will see them. Each microphone stays muted until its owner turns it on.
3. **Pose together.** The host selects a scene and a single photo or three-photo strip. Each person can move, resize or mirror their own image. Both see the same left and right positions, even across portrait and landscape screens.
4. **Count down.** Each person taps **Ready**. Once both are ready, the same countdown appears on both devices. Run a fresh countdown before each shot in a strip. Either person can cancel.
5. **Choose together.** Both review the same photo or strip. Either can request a retake. Each selects **Keep** to approve the exact result on screen.
6. **Keep a copy.** After both approve, each can download the finished image. Each signed-in participant can also save a private copy to their own Library. Either can leave at any time.

## Functional requirements

P0 defines the first release. P1 adds creative choices. P2 covers future exploration.

| ID | Priority | Required behavior |
| --- | --- | --- |
| TOG-01 | P0 | Limit a private room to one host and one approved participant. Prevent a third device from entering or receiving media. |
| TOG-02 | P0 | Let the host revoke an unused invitation. Expire it after 15 minutes or consume it on admission. Opening a link alone grants no camera or Library access. |
| TOG-03 | P0 | Connect two cameras over separate networks. Show whether each camera is off, previewing privately, sharing or reconnecting. |
| TOG-04 | P0 | Remove each person's background on their device before sending live images or stills. Pause sharing if processing fails. Never switch to the raw camera feed. |
| TOG-05 | P0 | Place both people on one continuous background in the live preview and final image. Allow them to meet and overlap across the center. Fit the whole composition on both screens. |
| TOG-06 | P0 | Give each person controls to move, scale, mirror and reset their own image. Synchronize changes so both see the same framing and orientation. |
| TOG-07 | P0 | Offer optional voice chat with a visible mute control. Request microphone access separately. Keep photo capture available if either person declines. |
| TOG-08 | P0 | Start only when both cameras are sharing and both people are ready. Cancel on either person's request, lost connection or a scene or framing change. Require fresh readiness after cancellation. |
| TOG-09 | P0 | Capture one still or three timed stills in a vertical strip. Pair the two contributions for each shot and preserve their order. Reject an incomplete pair. |
| TOG-10 | P0 | Let either person retake one shot or restart. Clear both approvals whenever the result changes. Keep in-app export and saving disabled until both approve the same result. |
| TOG-11 | P0 | Offer both people the same finished file without GPS metadata. Save only on request, under the requesting account's ownership and quota. A failed save must leave download and the other person's save available. |
| TOG-12 | P0 | Pause on interruption and allow only the original pair to reconnect. Require explicit resumption before sending media again. End the room on deliberate exit and release both cameras and microphones. |
| TOG-13 | P1 | Offer optional shared pose prompts. Let either person skip a prompt. Keep guidance out of the output. |
| TOG-14 | P1 | Add coordinated filters, props and themed frames that both participants can preview before capture. |
| TOG-15 | P2 | Explore a shared collection of approved photos and anniversary memories. Define access and removal rights separately before enabling shared storage. |

## Scene and interaction design

Follow the [Blossom design system](../DESIGN.md). Give the shared image the most space. Keep connection status, camera and microphone state, **Cancel** and **Leave** easy to find. Keep controls, labels, countdowns and framing guides out of the saved photo.

**Background collection** — Cozy Café, Sunset Beach, Cherry Blossom Garden, Romantic Evening Sky, Classic Photo Studio and Cozy Living Room. Each scene needs room for two people to meet in the center.

| Optional activity | Prompt shown to both people |
| --- | --- |
| Half Heart | “Make half a heart each. Bring your fingertips together.” |
| Virtual Hug | “Reach toward each other and wrap your arms around the middle.” |
| Lean on Me | “Line up your shoulders and lean in.” |
| Copy My Pose | “Take turns making a face. Can the other person match it?” |
| Silly Together | “Try to surprise each other on the last count.” |

Meet the existing WCAG 2.1 AA target. Provide keyboard and button alternatives to dragging and pinching, visible focus, readable contrast and reduced motion. Announce joining, readiness, countdown, disconnection and approval changes. The full flow must work without voice or sound.

## Privacy, ownership and recovery

- **Before sharing**, explain that the other person will receive live images with the background removed and any audio the participant enables. Let each person inspect the cutout privately. Explain that the other device could still take a screenshot or make a recording outside PhotoStudio.
- **If the camera is unavailable or background removal stops**, show the affected person how to retry. Replace their image with a paused state for the partner. Block capture until both are visible again. Offer an exit if the device cannot support the shared scene.
- **On disconnection**, stop outgoing media, cancel any countdown and discard incomplete shots. Keep completed shots in memory only while the same session can resume. If the room ends before mutual approval, discard the pending result. If it ends after approval, let each person keep the approved file already delivered to their device.
- **On retake or exit**, discard superseded images and temporary cutouts. Never record or persist live video, voice, raw camera frames or rejected photos. Exclude media and invitation secrets from logs and analytics.
- **On save**, use existing [upload and quota limits](../packages/shared/src/constants.js), Clerk identity and private Cloudinary storage. A guest can download the jointly approved result without access to the host's account. Each Library copy belongs to its owner. Deleting one copy leaves the other intact.

## Proposed technical approach

Use WebRTC for live media, with room signaling and STUN/TURN connectivity. Evaluate on-device person segmentation separately from Classic Booth's existing face tracking. Use Canvas2D to compose both cutouts against a shared scene with fixed image coordinates across screen sizes.

Schedule a common shutter time and capture each processed still locally. Combine the two corresponding stills once and deliver the same rendered file to both devices for review. Keep approval tied to that version of the result. Validate segmentation quality around hands and hair, mobile performance, network recovery and relay costs before committing to a production design.

Room invitations serve only to join a live session. They are separate from the planned Phase 7D links for viewing saved photos and albums. Group calls, video recording, background generation and automatic shared albums are outside the initial release.

## Acceptance and beta measures

Verify the following on physical phone-to-phone, phone-to-desktop and desktop-to-desktop pairs across separate networks. Include mobile Safari and Android Chrome. Record devices, browsers, lighting and network conditions with test results.

| Scenario | Pass condition |
| --- | --- |
| Join and consent | A person who is declined, uses an expired, revoked or consumed link, or tries to join a full room receives no media. Neither device sends video or audio before consent. |
| Pose together | Both participants can complete Half Heart across the center, including after mirroring or rotating a phone. The saved result matches the framing on both screens. |
| Capture timing | Under normal connected conditions, the two local capture times for each shot are at most 150 ms apart after accounting for clock offset. Record the measured difference for each shot. |
| Review and save | A single approval leaves export disabled. Retaking the middle shot preserves the other two and resets approval. After both approve, downloads are identical and contain no GPS metadata. |
| Interrupt and recover | Test denied permissions, segmentation failure, countdown cancellation, a network drop and exit. No raw feed, partial image or stale approval is used. Devices release media on exit. |
| Ownership and accessibility | Guests can download only the approved result. Test a full Library, independent saves and deletion. Complete a session without voice, with keyboard controls and with a screen reader. |

**Beta targets**

- **Completion ≥ 80%** — Of beta pairs who attempt a session, at least 80% reach mutual approval of one photo or strip. Count each pair once, including attempts that fail during setup.
- **Connection ≥ 80%** — Ask each beta participant, “Did taking a photo together make you feel closer to the other person?” At least 80% of respondents answer yes. Report the response count and invitation count alongside the percentage.

These are proposed release targets. No results have been measured yet.
