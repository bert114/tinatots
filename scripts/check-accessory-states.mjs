/* global window, document, HTMLCanvasElement, getComputedStyle */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from '../.impeccable/browser-tools/node_modules/playwright/index.mjs';

const directory = process.env.ACCESSORY_OUTPUT_DIR || 'context/classic-booth-accessories/screenshots/states';
fs.mkdirSync(directory, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(20000);
  page.on('dialog', dialog => dialog.accept());
  await page.route('**/@clerk_react.js*', route => route.fulfill({ contentType: 'application/javascript', body: 'export const useAuth=()=>({getToken:async()=>null,isLoaded:true,isSignedIn:false});' }));
  await page.addInitScript(() => {
    window.accessoryStateChecks = { workers: 0, frames: 0, maxFaces: 0 };
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(...args) {
        super(...args); this.active = true; window.accessoryStateChecks.workers++;
        this.addEventListener('message', ({ data }) => {
          if (data.faces) { window.accessoryStateChecks.frames++; window.accessoryStateChecks.maxFaces = Math.max(window.accessoryStateChecks.maxFaces, data.faces.length); }
        });
      }
      terminate() { if (this.active) { window.accessoryStateChecks.workers--; this.active = false; } super.terminate(); }
    };
  });
  const ready = () => page.getByText('Accessory ready', { exact: true }).waitFor();
  const frames = async () => {
    const count = await page.evaluate(() => window.accessoryStateChecks.frames);
    await page.waitForFunction(start => window.accessoryStateChecks.frames >= start + 8, count);
  };
  let releaseLoad;
  const heldLoad = new Promise(resolve => { releaseLoad = resolve; });
  await page.route('**/accessories/sunglasses.glb', async route => {
    await heldLoad; await route.continue();
  });
  await page.goto(new URL('/accessory-check.html', process.env.ACCESSORY_BASE_URL || 'http://127.0.0.1:5173').href);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const loading = page.waitForRequest('**/accessories/sunglasses.glb');
  await page.getByRole('button', { name: 'Sunglasses', exact: true }).click();
  await loading;
  await page.getByRole('button', { name: 'Cowboy Hat', exact: true }).click(); await ready();
  releaseLoad();
  await frames(); await ready();
  assert.equal(await page.locator('video + canvas').evaluate(canvas => canvas.getContext('webgl2').isContextLost()), false);
  await page.unroute('**/accessories/sunglasses.glb');
  await page.getByRole('button', { name: 'Sunglasses', exact: true }).click(); await ready();
  await page.keyboard.press('Escape');
  await page.evaluate(() => { window.fixtureState.people = [{ x: 40, y: 70, size: 270, crop: true }, { x: 350, y: 80, size: 230, crop: true }]; });
  await frames();
  await page.screenshot({ path: `${directory}/two-faces-diagnostic.png` });
  console.log('Detector state', await page.evaluate(() => window.accessoryStateChecks));
  await page.waitForFunction(() => window.accessoryStateChecks.maxFaces >= 2);
  await page.screenshot({ path: `${directory}/two-faces-first-prominent.png` });
  await page.evaluate(() => { window.fixtureState.people = [{ x: 40, y: 80, size: 230, crop: true }, { x: 300, y: 60, size: 300, crop: true }]; });
  await frames(); await ready();
  await page.screenshot({ path: `${directory}/two-faces-second-prominent.png` });
  await page.evaluate(() => { window.fixtureState.people = [{ x: 170, y: 60, size: 300, angle: .1, crop: true }]; });
  await frames(); await ready();
  await page.screenshot({ path: `${directory}/simulated-tilt.png` });
  await page.getByRole('button', { name: 'Mirror: On', exact: true }).click();
  assert.equal(await page.locator('video').evaluate(video => video.style.transform), 'none');
  await page.getByRole('button', { name: 'Capture Photo', exact: true }).click();
  const preview = page.getByAltText('Photo Booth capture preview', { exact: true }); await preview.waitFor();
  await page.waitForFunction(() => window.accessoryStateChecks.workers === 0);
  const composite = await preview.getAttribute('src');
  await page.getByText('Photo filters', { exact: true }).click();
  const compare = page.locator('[data-compare-original="true"]');
  await compare.focus(); await page.keyboard.down('Space');
  assert.match(await preview.getAttribute('src'), /^data:image\/jpeg/);
  await page.keyboard.up('Space');
  assert.equal(await preview.getAttribute('src'), composite);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-shutter-flash]')).opacity === '0');
  await page.screenshot({ path: `${directory}/unmirrored-review.png` });
  await page.getByRole('button', { name: /Zoom.*view full-size preview/ }).click();
  await page.getByRole('dialog').waitFor(); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Retake', exact: true }).click();
  await page.getByRole('button', { name: 'Discard & Retake', exact: true }).click(); await ready();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('button', { name: 'Off', exact: true }).click();
  await page.waitForFunction(() => window.accessoryStateChecks.workers === 0);
  await page.route('**/accessories/cowboy-hat.glb', route => route.fulfill({ status: 404, body: '' }));
  await page.getByRole('button', { name: 'Cowboy Hat', exact: true }).click();
  await page.getByRole('button', { name: 'Retry accessory', exact: true }).waitFor();
  await page.unroute('**/accessories/cowboy-hat.glb');
  await page.getByRole('button', { name: 'Retry accessory', exact: true }).click(); await ready();
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) { return type === 'webgl2' ? null : native.call(this, type, ...args); };
  });
  await page.reload();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('button', { name: 'Sunglasses', exact: true }).click();
  await page.getByRole('button', { name: 'Retry accessory', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Off', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Capture Photo', exact: true }).click(); await preview.waitFor();
  fs.writeFileSync(`${directory}/result.json`, JSON.stringify({ browser: await browser.version(), simulatedCamera: true, passed: ['rapid switching with an old model load pending', 'two detected faces with changed prominence', 'simulated roll and scale', 'mirror off capture', 'keyboard compare with accessory and Original color', 'zoom and escape', 'retake reacquisition', 'workers stop in review and Off', 'model load failure and retry', 'ordinary capture without WebGL 2'] }, null, 2));
  console.log('Accessory state checks passed');
} finally { await browser.close(); }
