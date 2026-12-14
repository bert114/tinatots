/* global window, document */
import { chromium } from '../.impeccable/browser-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';

// Source preview with generated images. Requires local Vite and the existing QA Playwright install.
const base = process.env.SLIDESHOW_URL || 'http://localhost:5173';
const out = 'test-results/slideshow';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
});
const results = [];
try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', (error) => { errors.push(error.message); console.error(error.message); });
    await page.route('**/slideshow-check.html', (route) => route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
      <body><div id="root"></div><script type="module">
        import RefreshRuntime from '/@react-refresh';
        RefreshRuntime.injectIntoGlobalHook(window);
        window.$RefreshReg$ = () => {};
        window.$RefreshSig$ = () => (type) => type;
        window.__vite_plugin_react_preamble_installed__ = true;
      </script><script type="module">
        import React from '/node_modules/.vite/deps/react.js';
        import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
        import { PhotoLightbox } from '/src/components/gallery/PhotoLightbox.jsx';
        import '/src/index.css';
        const photos = ['#729EBA','#C9A06E','#829E7C'].map((color, i) => ({
          id: String(i), filename: 'Landscape '+(i+1)+'.svg', width: 800, height: 600,
          viewUrl: 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="'+color+'"/><circle cx="610" cy="140" r="65" fill="#F3CC97"/><path d="M0 600V450L260 200L480 450L620 340L800 510V600" fill="#244738"/></svg>'),
          mimeType: 'image/svg+xml', sizeBytes: 1000,
        }));
        function Preview(){
          const [photo,setPhoto]=React.useState(photos[0]);
          return React.createElement(PhotoLightbox,{photo,photos,activeIndex:photos.indexOf(photo),
            slideshowEnabled:true,onNavigate:setPhoto,onClose:()=>setPhoto(null),
            onOpenEditor:()=>{},onDownload:()=>{},onShare:()=>{}});
        }
        ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Preview));
      </script></body></html>`,
    }));
    await page.goto(base + '/slideshow-check.html');
    const play = page.getByRole('button', { name: 'Play slideshow' });
    await play.waitFor();
    await play.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Pause slideshow' }).waitFor();
    await page.getByRole('dialog', { name: 'Landscape 2.svg' }).waitFor({ timeout: 8000 });
    await page.getByRole('button', { name: 'Pause slideshow' }).click();
    await page.waitForTimeout(5100);
    assert.equal(await page.getByRole('dialog').getAttribute('aria-label'), 'Landscape 2.svg');
    await play.click();
    await page.getByRole('button', { name: 'Replay slideshow' }).waitFor({ timeout: 8000 });
    assert.equal(await page.getByRole('dialog').getAttribute('aria-label'), 'Landscape 3.svg');
    const button = await page.getByRole('button', { name: 'Replay slideshow' }).boundingBox();
    assert.ok(button.width >= 44 && button.height >= 44);
    assert.ok(button.x >= 0 && button.x + button.width <= viewport.width);
    for (const action of await page.getByRole('button').all()) {
      const box = await action.boundingBox();
      if (box) assert.ok(box.x >= 0 && box.x + box.width <= viewport.width, 'Action fits viewport');
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    await page.screenshot({ path: out + '/' + viewport.width + '-replay.png' });
    await page.getByRole('button', { name: 'Replay slideshow' }).click();
    await page.getByRole('dialog', { name: 'Landscape 1.svg' }).waitFor();
    await page.getByRole('button', { name: 'Pause slideshow' }).click();
    await page.getByRole('button', { name: 'Info', exact: true }).click();
    assert.equal(await play.isDisabled(), true);
    await page.screenshot({ path: out + '/' + viewport.width + '-info.png' });
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert.deepEqual(errors, []);
    results.push({ viewport, passed: true, source: 'Generated-image component preview, no authentication' });
    await page.close();
  }
  fs.writeFileSync(out + '/results.json', JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
