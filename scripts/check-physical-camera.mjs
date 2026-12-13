/* global document, window, requestAnimationFrame */
import { chromium } from '../.impeccable/browser-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const result = { simulated: false, imagesSaved: false, browser: await browser.version() };
try {
  const context = await browser.newContext({ permissions: ['camera'], viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.cameraTrackingSamples = [];
    const Original = window.Worker;
    window.Worker = class extends Original {
      constructor(...args) {
        super(...args); this.times = new Map();
        this.addEventListener('message', ({ data }) => {
          if (data.faces && this.times.has(data.id)) window.cameraTrackingSamples.push(performance.now() - this.times.get(data.id));
          this.times.delete(data.id);
        });
      }
      postMessage(data, ...args) { if (data.type === 'detect') this.times.set(data.id, performance.now()); return super.postMessage(data, ...args); }
    };
  });
  await page.route('**/@clerk_react.js*', route => route.fulfill({ contentType: 'application/javascript', body: 'export const useAuth=()=>({getToken:async()=>null,isLoaded:true,isSignedIn:false});' }));
  await page.goto('http://127.0.0.1:5173/accessory-check.html?camera=real');
  await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0, { timeout: 20000 });
  result.camera = await page.locator('video').evaluate(video => ({ width: video.videoWidth, height: video.videoHeight, trackLive: video.srcObject?.getVideoTracks()[0]?.readyState === 'live' }));
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('button', { name: 'Sunglasses', exact: true }).click();
  await page.getByText(/Accessory ready|Move your face into view\.|Accessory unavailable/).last().waitFor({ timeout: 30000 });
  await page.waitForFunction(() => !document.body.textContent.includes('Loading accessory...'), { timeout: 30000 });
  result.trackingStatus = await page.locator('span[role="status"]').allTextContents();
  await page.waitForFunction(() => window.cameraTrackingSamples.length >= 20, { timeout: 10000 });
  result.tracking = await page.evaluate(() => {
    const values = window.cameraTrackingSamples.slice(3).sort((a,b)=>a-b);
    return { sampleCount: values.length, medianMs: values[Math.floor(values.length / 2)], maxMs: values[values.length - 1] };
  });
  result.videoFramesPerSecond = await page.evaluate(() => new Promise(resolve => {
    const video = document.querySelector('video'), start = performance.now(), frames = video.getVideoPlaybackQuality().totalVideoFrames;
    function sample() { if (performance.now() - start >= 1500) resolve((video.getVideoPlaybackQuality().totalVideoFrames - frames) * 1000 / (performance.now() - start)); else requestAnimationFrame(sample); }
    requestAnimationFrame(sample);
  }));
  await page.getByRole('button', { name: 'Off', exact: true }).click();
  await page.evaluate(() => document.querySelector('video')?.srcObject?.getTracks().forEach(track => track.stop()));
  result.cameraStopped = true;
} catch (error) { result.error = error.message; }
finally {
  await browser.close();
  fs.writeFileSync('context/classic-booth-accessories/screenshots/physical-camera-result.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
}
