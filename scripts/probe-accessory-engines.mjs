/* global document, Image, Worker, createImageBitmap, location, OffscreenCanvas */
import fs from 'node:fs';
import { chromium, webkit } from '../.impeccable/browser-tools/node_modules/playwright/index.mjs';
const name = process.env.ACCESSORY_BROWSER || 'chromium';
const browser = await ({ chromium, webkit })[name].launch(name === 'chromium' ? { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true } : { headless: true });
try {
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5173/accessories/LICENSE.txt');
  const result = await page.evaluate(async portraitUrl => {
    const image = new Image(); image.src = portraitUrl; await image.decode();
    const input = document.createElement('canvas'); input.width = 640; input.height = 480;
    const ctx = input.getContext('2d'); ctx.fillStyle='#333'; ctx.fillRect(0,0,640,480);
    ctx.drawImage(image,-30,20,420,420); ctx.drawImage(image,290,30,380,380);
    const support = { canvasStream: typeof input.captureStream, webgl2: Boolean(document.createElement('canvas').getContext('webgl2')), offscreen: typeof OffscreenCanvas };
    const worker = new Worker('/src/lib/accessory-tracker.worker.js?worker_file&type=module', { type:'module' });
    const request = data => new Promise((resolve, reject) => { const timeout=setTimeout(()=>reject(new Error('Worker timeout')),20000); worker.onmessage=({data})=>{clearTimeout(timeout); resolve(data);}; worker.onerror=error=>{clearTimeout(timeout);reject(new Error(error.message));}; worker.postMessage(data,data.bitmap?[data.bitmap]:[]); });
    try {
      const init = await request({ type:'init', id:1, base:location.origin+'/accessories' });
      const snapshot = await request({ type:'snapshot', id:2, bitmap:await createImageBitmap(input) });
      const faces = snapshot.faces || [];
      if (faces.length) {
        const canvas = document.createElement('canvas');
        const { createAccessoryRenderer } = await import('/src/lib/accessory-renderer.js');
        const renderer=await createAccessoryRenderer(canvas,'sunglasses'); renderer.draw(faces[0],640,480,false);
        ctx.drawImage(canvas,0,0);
        const blob=await new Promise(resolve=>input.toBlob(resolve,'image/jpeg'));
        renderer.dispose();
        return {support, initialized: init.ready, faceCount:faces.length, exportType:blob.type, exportBytes:blob.size};
      }
      return {support, init, error:snapshot.error, faceCount:faces.length};
    } finally { worker.terminate(); }
  }, '/@fs/' + process.cwd().replaceAll('\\', '/') + '/context/classic-booth-accessories/astronaut.png');
  console.log(JSON.stringify(result));
  fs.writeFileSync(`context/classic-booth-accessories/screenshots/${name}-engine-result.json`,JSON.stringify({browser:await browser.version(),simulatedStillImage:true,...result},null,2));
} finally { await browser.close(); }
