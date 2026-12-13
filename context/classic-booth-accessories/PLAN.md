# Classic Booth 3D accessories

**Approved by user · Local gates and camera startup passed; Safari/mobile and physical head-turn fit remain open**

## What the user will see

In Classic Booth, open **Filters → Accessories** and choose **Off**, **Sunglasses**, or **Cowboy Hat**. Off is the default. One accessory can be combined with any existing color preset. The intensity slider controls color only. Keep the current drawer, keyboard controls, and camera layout.

The selected accessory follows the most prominent visible face. If tracking is lost, hide the accessory and show “Move your face into view.” Resume automatically when a face returns. Keep the shutter available. If the shot has no reliable fit, show “No accessory applied” in Review with the existing Retake option. If the effect fails to load, offer Retry and Off while the regular camera remains usable.

Selection happens before capture. Review keeps the captured fit while color settings change. Compare Original temporarily hides both effects. Retake keeps the selection and starts fresh tracking. Meme Challenge and Studio Editor stay outside this release.

## Implementation after approval

1. **Check the assets first.** Use the CC0 [sunglasses](https://grab3d.com/models/props/sunglasses/) and [cowboy hat](https://grab3d.com/models/props/cowboy-hat/) as candidates. Both listings offer Blender source and web-ready GLB files. Check the downloaded files, license records, materials, orientation, size, and fit on a sample face. Serve the GLBs locally and record their provenance. Use Blender for adjustments if needed.
2. **Start tracking only on selection.** Load [MediaPipe Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web) and [Three.js](https://threejs.org/docs/pages/WebGLRenderer.html) on demand. Host the model and runtime with the app. Process camera frames in a worker with one frame in flight, skipping outdated frames. Keep face geometry in memory only. Stop processing on Off, review, camera change, or exit. Clear stale results and release resources.
3. **Choose one face consistently.** Compare detected faces within the visible camera crop. Rank by visible face area, using proximity to center to break an initial tie. When sizes are close, keep the current face until another is clearly larger for several frames. Smooth the selected pose and reset smoothing on a switch. Never blend positions between two people.
4. **Fit each model separately.** Align the glasses bridge with the nose and size the frames from the eyes and temples. Estimate the hat position from the forehead, face width, and head angle. Check turns for arms showing through cheeks and the brim covering the eyes. Use a transparent WebGL layer aligned with the camera crop and mirror setting. Fall back to ordinary Booth capture if WebGL 2 is unavailable.
5. **Preserve the shot.** At shutter time, validate placement against the frozen camera frame. Keep the raw frame for comparison and a separate full-resolution composite for review and export. Apply color to the composite exactly once. Reuse it for zoom, filter changes, download, share, and Library save. A late tracking result must never change a captured photo.
6. **Document the exception.** Approval includes a narrow change to the MVP's no-AI scope for optional, on-device face tracking. Document it in the PRD, the historical Tech Design as an amendment, the knowledge base, and project memory. No face identification, tracking uploads, new API, or database changes.

## Verification and evidence

| Scenario | Pass condition |
| --- | --- |
| One face moves closer, turns, or tilts | Glasses stay over the eyes and the hat follows the forehead. Compare marked frames at the start, middle, and end of each movement. |
| Two people, similar sizes, then one moves closer | Only one person wears the accessory. Reordering detections or small size changes cause no flicker. A clearly larger face takes over. |
| Face leaves, camera flips, or user rapidly changes selection | No floating model or stale result. The correct effect returns when tracking resumes. |
| Mirror on and off, portrait and landscape, countdown | Check preview against the captured image for shifts, double mirroring, and stale poses. |
| Switch color after capture, compare, zoom, download, share, and save | Decode the exported image and inspect the file sent to mocked share and Library handlers. The accessory appears once in the same location. Compare shows the clean original. |
| Off, failed asset load, unsupported graphics, and exit | Regular capture works. Check network requests and worker activity for unnecessary downloads, leaked frames, and continued tracking. |

Run geometry and component tests with controlled inputs. Exercise the real detector and GLBs with a repeatable camera fixture in a browser. Inspect desktop and mobile screenshots, keyboard focus, and status announcements. Measure frame rate and tracking delay with effects off and on, recording the device and browser. Report simulated camera, physical camera, mocked saves, and authenticated checks separately.

Run affected Booth and Meme Challenge tests, lint, production build, and knowledge base verification. Inspect the production service worker to confirm optional model files stay out of initial downloads. Fix failures in scope and record any unverified cases.

## Main code paths

- [PhotoBoothView.jsx](../../apps/client/src/components/booth/PhotoBoothView.jsx) owns the live video, Classic capture, review, and export refresh.
- [booth-filters.js](../../apps/client/src/lib/booth-filters.js) owns crop, mirror, color processing, and encoding. Keep Canvas2D as the final compositor.
- Isolate tracking, model fitting, and rendering in new client modules. Limit related changes to Booth controls and tests, local assets, client dependencies and lockfile, PWA configuration as needed, and the documentation above.
