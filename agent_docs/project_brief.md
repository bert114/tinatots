# PhotoStudio project brief

PhotoStudio is a responsive web app and installable PWA. People can capture an event,
organize photos, edit a copy and share the result while keeping the original available.
Account access uses Clerk with SMS two-factor authentication.

## Who uses it

| User | A successful outcome |
| --- | --- |
| Event organizer | Find photos by date or metadata, collect them in an album and download a batch without GPS metadata. |
| Creator | Capture a filtered portrait or a Meme Challenge strip and finish it with text, shapes or emoji. |
| Student or professional | Resize a photo to the required dimensions and export within a strict file-size limit. |

## Current scope

- The Library supports uploads, search, metadata, a lightbox and 30-day Trash. Albums have dates, covers and sorting.
- Classic Booth offers live filters and optional Sunglasses or Cowboy Hat on the most prominent face. Detection runs on-device. Meme Challenge supports solo and duo strips.
- Studio Editor supports layered edits, pixel resizing, target-KB compression, saving a copy, overwriting an edit and reverting.
- Single downloads, streaming ZIP export and native Web Share are available. Expiring or PIN-protected public links are planned for Phase 7D. The database table alone does not provide a share API or viewer.

## Product decisions

Preserve originals, remove location metadata from exports by default and respect the
[shared upload and storage limits](../packages/shared/src/constants.js). Keep face landmarks
in memory. The approved machine learning scope covers only optional Classic Booth tracking.
The product excludes image generation, automated tagging and background removal from v1.

Use the [PRD](../docs/PRD-PhotoStudio-MVP.md) for user stories and acceptance criteria,
the [feature matrix](../knowledge-base/01-project-overview.md) for implementation status
and the [roadmap](../knowledge-base/08-current-state-and-roadmap.md) for outstanding work.
