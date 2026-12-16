# Together Booth invite verification

**December 16, 2026 · Passed locally**

The host and one guest opened the exact same copied invitation URL in separate Chrome sessions. Both saw **Room locked (2/2)** after approval, received video from each other and reached photo review. A third session could not enter. The flow passed with both a signed-out guest and a guest using a separate test account.

## How to join

1. Sign in as the host, open **Photo Booth → Together Booth** and choose **Create private invite link**.
2. Choose **Copy link** and send the URL to one person. Keep the lobby open or reopen that same link while signed in as the host.
3. The guest opens the link, enters their name and chooses **Request to join**. No account is required.
4. The host chooses **Accept** within 15 minutes of creating the invite. Both people should see the two-person lock. Each can start a private preview and choose when to share.

Use a shared HTTPS site for two devices. A link beginning with `localhost` only reaches the computer that created it. A returning guest needs the same browser profile and its session cookie. After admission, the URL cannot admit a replacement guest.

## What failed and what changed

| Observed failure | Repair |
| --- | --- |
| In a cross-site test, the host approved the guest, but Chrome had no guest cookie. The guest saw the room as unavailable. | Together requests now use the app's same-origin `/api` proxy. The guest cookie retains its HttpOnly, SameSite=Lax and production Secure settings. Private responses use `no-store`. |
| Refreshing cleared the pending request, sent the admitted guest to a full room or returned the host to setup. | The invite page checks the current session. It recognizes the owner and loads the room through the authenticated host endpoint. The host tab remembers only the room ID. The original guest can resume a pending or approved request. |
| Host camera actions returned HTTP 401. | The client removes the boolean Axios authentication flag that was replacing the Clerk Bearer header with Basic authentication. |
| Private preview failed while loading the camera runtime. | The app uses the main-thread MediaPipe loader and now includes the [local segmentation model and source record](apps/client/public/together/README.md). |
| Refreshing during video sharing left the old sharing state on screen. | Rejoining resets that person's camera, microphone and consent. The peers reconnect after fresh consent. Early ICE candidates wait for the remote description. |

## Verification

The [browser check](scripts/check-together-invite.mjs) ran the app and Express room service locally with Chrome 158.0.8127.109. It used isolated browser contexts, a 1280×800 host viewport, a 390×844 guest viewport, simulated cameras, test identities and an in-memory user fixture. It captured the copy action in a test clipboard. The room API, cookies, polling, WebRTC and background-removal runtime ran in the browser and local server.

| Check | Observed result |
| --- | --- |
| One URL opened by host, guest and third browser | Host retained controls. Only the approved guest received the stage. No media permission request during admission. |
| Reload before and after approval | Pending request and both room roles recovered. No duplicate admission. |
| Shared state | The guest saw the host's Sunset Beach scene. The host saw the guest's Half Heart pose. |
| Media and capture | Both received WebRTC video, reconnected after guest refresh and fresh consent, marked Ready and reached review. |
| Guest exit | The host saw the room end, the guest cookie cleared and reopening the link showed the ended state. The server rejected a final in-flight signaling poll with HTTP 409 after closure, as intended. |
| Built app | A separate local check served `apps/client/dist` with external browser requests and service workers blocked. Public entry, server approval, reload, simulated preview and exit passed. The built model hash matched the source file. |
| Privacy | A synthetic invite token was redacted from the Express request log, including the referring URL. The screenshots contain no invite token or camera image. |

Local screenshots are available in `test-results/together-invite/host.png` and `test-results/together-invite/guest.png`. The check regenerates these ignored files.

### Repeat the browser checks

Run from the repository root with workspace dependencies, Chrome and Playwright available. The script can use the existing local Playwright installation in `.impeccable/browser-tools`. It starts and closes its own local servers.

```sh
node scripts/check-together-invite.mjs --media
node scripts/check-together-invite.mjs --media --signed-in-guest
```

### Repository checks

- **Focused tests** passed all 65 cases across shared contracts, Together API, client and API client tests.
- **Full suite** passed all 315 tests on rerun with `npm test` (24 shared, 85 server, 206 client). The first run overlapped a build and caught the separate Classic Booth 150 ms shutter flash after it returned to idle. The test passed in isolation and in the full rerun without changes to Classic Booth. JSDOM printed XHR, canvas and navigation diagnostics.
- **Lint and build** passed with the existing focus-trap hook warning and Vite's bundle-size advisory.
- **Knowledge base and diff** passed `npm run kb:verify` across 18 documents and routers and `git diff --check`. Git reported a Windows line-ending conversion notice.

## Remaining limits

No deployment or live Clerk sign-in was performed. Physical cameras, audio, Safari, separate networks, TURN relay behavior, shutter timing across devices and Library saves were outside this local check. Rooms live in one Express process. Both clients must reach it, and a restart clears rooms. Create a fresh invite after a restart.
