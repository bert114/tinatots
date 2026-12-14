# Classic Booth accessory verification

Resumed local implementation and verification on December 13, 2026. All automated gates now pass. Physical camera startup was checked without saving camera images. Safari and mobile hardware validation remain open.

## Changes during follow-up

- Use MediaPipe video tracking between frames and independent image detection for frozen captures. Serialize worker operations and keep timestamps increasing across snapshots.
- Resize the WebGL canvas only when dimensions change. Limit live rendering to 960 pixels wide while preserving full capture resolution.
- Give each accessory, camera session, and retry its own canvas lifetime. Cancelled model loads release their resources without creating a context on the active canvas. Bitmap textures are closed during cleanup. The browser runner confirms the active context survives a delayed old model load during rapid switching.
- Make Hold to compare available with an accessory and the Original color preset. Keyboard comparison restores the original image and then the captured composite.
- Detect missing worker, bitmap, or OffscreenCanvas support before downloading accessory assets. Show a clear fallback message and keep ordinary photo capture available.
- Cache the Gallery selection buttons in its regression test instead of repeating 26 full-document accessible-name searches. The original default timeout remains in place.
- Preserve the complete former AGENTS.md in workflow/agent-instructions.md. AGENTS.md now requires that file and acts as a short router, satisfying the existing verification rule without discarding instructions.

## Final automated checks

- npm test passed all 207 tests, comprising 18 shared, 69 server, and 120 client tests. The Gallery timeout is resolved. JSDOM still emits non-fatal navigation and mocked-network diagnostics.
- npm run lint passed with one existing focus-trap ref warning.
- npm run build passed, including PWA generation. Existing large-chunk warnings remain.
- npm run kb:verify passed all 18 active documents and routers.
- The production service worker excludes accessory models, runtime files, and optional SDK/rendering chunks from precaching. The source-only camera fixtures are absent from the production entry points.

## Browser and camera evidence

The Chrome and Firefox runners use the real PhotoBoothView component, real MediaPipe inference, and locally hosted GLBs. The NASA reference portrait is drawn to a simulated canvas camera stream. Clerk and Library upload endpoints are stubbed. No production upload takes place.

Both browsers passed model loading, face loss and return, accessory switching, desktop and mobile viewport captures, color edits, downloads, and byte-for-byte comparison of the downloaded hat image against mocked native Share and Library upload payloads. No accessory requests occurred while Off.

The additional Chrome state runner passed two detected faces with changed prominence, simulated roll and scale, unmirrored capture, keyboard comparison with Original color, zoom and Escape, retake, worker shutdown in Review and Off, failed-model Retry, and ordinary capture without WebGL 2. The screenshots in states/ were inspected. They show the accessory on the larger detected face before and after the change. Simulated roll is a rotated reference portrait and does not establish physical head-turn fitting.

The integrated webcam opened at 640 by 480. The tracker returned results and the camera was stopped afterward. No webcam images were saved. See physical-camera-result.json for metadata and timing. The latest short sample measured roughly 10 video frames per second and a 23.5ms median worker round trip. This verifies startup and processing, without establishing fit through real head movements.

## Short timing samples

| Browser with default graphics | UI frames per second, Off | UI frames per second, accessory | Median worker round trip in ms |
| --- | --- | --- | --- |
| Chrome 158.0.8127.109 | 46.5 | 60.6 | 49.2 |
| Firefox 162.0 | 31.6 | 60.6 | 44.0 |

These are short headless samples with a 15fps portrait camera stream. UI animation frames and camera frames measure different things. The JSON files include startup and capture round trips. The earlier forced-software measurements remain in performance-before.json and browser-result.json. Those runs were slower and should not be compared as an isolated measurement of the code changes.

## Remaining limits

The Windows WebKit 27.2 build reports no canvas captureStream or OffscreenCanvas API. It cannot run the simulated video fixture or the worker tracker. webkit-error.json and webkit-engine-result.json record the limitation. No Safari compatibility claim is made from this build. The capability fallback has dedicated unit coverage, and the Chrome browser runner verifies ordinary capture when graphics are unavailable.

Safari on Apple hardware, physical mobile devices, and visual fit during real head turns remain unverified. Hat placement estimates the top of the head from the forehead and face width. Small or distant faces can fall below the detector's confidence threshold. A brim can extend beyond the visible camera crop when a head is near an edge.

## Reproduction and artifacts

- Start the client dev server, then run scripts/check-accessory-browser.mjs with Node. Set ACCESSORY_BROWSER to firefox for the Firefox run and ACCESSORY_RENDERER to default for normal graphics. The default runner uses software graphics for repeatability.
- scripts/check-accessory-states.mjs exercises additional states with a simulated camera. It records screenshots and result.json in states/.
- scripts/check-physical-camera.mjs opens the physical webcam briefly, records metadata only, and stops the camera. Use it deliberately when a physical camera check is intended.
- scripts/probe-accessory-engines.mjs records lower-level browser capability diagnostics.
- The runner dependencies live separately under .impeccable/browser-tools. They are installed with npm install --prefix .impeccable/browser-tools --no-save --package-lock=false playwright. Firefox and WebKit binaries can be installed with that package's Playwright CLI.
- Root screenshot files show the latest Chrome simulated-camera run. The firefox/ directory preserves the Firefox screenshots. states/ holds the focused state checks.

## December 14 placement follow-up

The pose tests use synthetic landmarks rotated in 3D through 45° left and right and 25° up and down. They also cover roll, distance changes and smoothing. The capture tests pass the same full frame to the fitter for mirrored and unmirrored photos before applying the portrait crop.

Chrome 158 and Firefox 162 passed the simulated camera export checks at desktop and mobile widths. The downloaded Cowboy Hat photo matched the mocked Share and Library uploads byte for byte. Chrome also passed the separate state runner for multiple faces, accessory switching, retry, unmirrored capture, keyboard comparison, retake and the fallback without WebGL 2. Before-and-after captures were reviewed against the existing fixture images. Both Blender model hashes matched their pre-change values.

Run the same browser scripts with `ACCESSORY_BASE_URL` set to the active Vite URL and `ACCESSORY_OUTPUT_DIR` set to a new folder to preserve older screenshots. The browser portrait tests show roll and distance changes. Visual fit during real left and right turns and compatibility on physical mobile devices and Safari still need a person and the target hardware.
