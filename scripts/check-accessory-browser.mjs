/* global window, document, requestAnimationFrame */
import { chromium, firefox, webkit } from '../.impeccable/browser-tools/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const browserName = process.env.ACCESSORY_BROWSER || 'chromium';
const software = process.env.ACCESSORY_RENDERER !== 'default';
const browser = await ({ chromium, firefox, webkit })[browserName].launch(browserName === 'chromium' ? {executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:software ? ['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'] : ['--enable-webgl']} : {headless:true});
let page;
try {
page = await browser.newPage({viewport:{width:1280,height:800}});
const optionalRequests=[];
page.on('request',request=>{if(request.url().includes('/accessories/')||request.url().includes('/accessory-renderer')) optionalRequests.push(request.url());});
await page.addInitScript(()=>{
  window.trackingTimes=[];
  const Original=window.Worker;
  window.Worker=class extends Original {
    constructor(...args) { super(...args); this.times=new Map(); this.addEventListener('message',({data})=>{if(data.faces && this.times.has(data.id)) window.trackingTimes.push(performance.now()-this.times.get(data.id)); this.times.delete(data.id);}); }
    postMessage(data,...args) {if(data.id) this.times.set(data.id,performance.now()); return super.postMessage(data,...args);}
  };
});
async function sampleFrames() { return page.evaluate(()=>new Promise(resolve=>{let count=0;const start=performance.now();function step(){count++;if(performance.now()-start>=1000)resolve(count*1000/(performance.now()-start));else requestAnimationFrame(step);}requestAnimationFrame(step);})); }
page.on('dialog', dialog=>dialog.accept());
page.setDefaultTimeout(15000);
page.on('pageerror', error=>console.log('PAGE ERROR',error.message));
page.on('console', msg=>{if(msg.type()==='error')console.log('CONSOLE',msg.text().slice(0,300));});
await page.route('**/@clerk_react.js*',route=>route.fulfill({contentType:'application/javascript',body:'export const useAuth=()=>({getToken:async()=>null,isLoaded:true,isSignedIn:false});'}));
await page.goto('http://127.0.0.1:5173/accessory-check.html');
const baselineFps=await sampleFrames();
if(optionalRequests.length) throw new Error('Accessories loaded while Off');
await page.getByRole('button',{name:'Filters',exact:true}).click();
await page.getByRole('button',{name:'Sunglasses',exact:true}).click();
await page.getByText('Accessory ready',{exact:true}).waitFor({timeout:60000});
const effectFps=await sampleFrames();
await page.evaluate(()=>window.fixtureState.visible=false);
await page.getByText('Move your face into view.',{exact:true}).waitFor();
await page.evaluate(()=>window.fixtureState.visible=true);
await page.getByText('Accessory ready',{exact:true}).waitFor();
await page.screenshot({path:'context/classic-booth-accessories/screenshots/sunglasses-desktop.png'});
await page.keyboard.press('Escape');
await page.getByRole('button',{name:'Capture Photo',exact:true}).click();
await page.getByAltText('Photo Booth capture preview',{exact:true}).waitFor();
await page.screenshot({path:'context/classic-booth-accessories/screenshots/captured-desktop.png'});
console.log('Captured accessory preview',await page.getByAltText('Photo Booth capture preview',{exact:true}).getAttribute('src'));
const download=page.waitForEvent('download');
await page.getByRole('button',{name:'Download',exact:true}).click();
await (await download).saveAs('context/classic-booth-accessories/screenshots/sunglasses-export.jpg');
await page.getByRole('button',{name:'B&W',exact:true}).click();
await page.getByRole('button',{name:'Download',exact:true}).waitFor({state:'visible'});
const bw=page.waitForEvent('download');
await page.getByRole('button',{name:'Download',exact:true}).click();
await (await bw).saveAs('context/classic-booth-accessories/screenshots/sunglasses-bw-export.jpg');
await page.reload();
await page.getByRole('button',{name:'Filters',exact:true}).click();
await page.getByRole('button',{name:'Cowboy Hat',exact:true}).click();
await page.getByText('Accessory ready',{exact:true}).waitFor({timeout:60000});
await page.screenshot({path:'context/classic-booth-accessories/screenshots/hat-desktop.png'});
await page.setViewportSize({width:390,height:844});
await page.screenshot({path:'context/classic-booth-accessories/screenshots/hat-mobile.png'});
await page.keyboard.press('Escape');
await page.getByRole('button',{name:'Capture Photo',exact:true}).click();
await page.getByAltText('Photo Booth capture preview',{exact:true}).waitFor();
await page.screenshot({path:'context/classic-booth-accessories/screenshots/hat-mobile-review.png'});
const hat=page.waitForEvent('download');
await page.getByRole('button',{name:'Download',exact:true}).click();
await (await hat).saveAs('context/classic-booth-accessories/screenshots/hat-export.jpg');
await page.evaluate(()=>{
  navigator.canShare=()=>true;
  navigator.share=async ({files})=>{window.sharedBytes=Array.from(new Uint8Array(await files[0].arrayBuffer()));};
});
await page.getByRole('button',{name:'Share',exact:true}).click();
await page.waitForFunction(()=>window.sharedBytes?.length>0);
const shared=Buffer.from(await page.evaluate(()=>window.sharedBytes));
if(!shared.equals(fs.readFileSync('context/classic-booth-accessories/screenshots/hat-export.jpg'))) throw new Error('Share file differed from downloaded capture');
let upload;
await page.route('**/api/photos/presign-batch',async route=>{
 const file=route.request().postDataJSON().files[0];
 await route.fulfill({json:{items:[{photoId:'fixture-photo',filename:file.filename,mimeType:file.mimeType,sizeBytes:file.sizeBytes,objectKey:'fixture/photo.jpg',uploadUrl:'http://127.0.0.1:5173/fixture-upload',method:'PUT',headers:{},fields:{},expiresAt:'2099-01-01T00:00:00.000Z'}]}});
});
await page.route('**/fixture-upload',async route=>{ upload=route.request().postDataBuffer(); await route.fulfill({status:200,body:''}); });
await page.route('**/api/photos/fixture-photo/complete',route=>route.fulfill({json:{photo:{id:'fixture-photo',filename:'fixture.jpg',mimeType:'image/jpeg',sizeBytes:shared.length,editedBytes:0,width:640,height:480,capturedAt:null,caption:null,tags:[],isTrashed:false,trashedAt:null,createdAt:'2026-12-13T00:00:00.000Z',updatedAt:'2026-12-13T00:00:00.000Z',thumbnailUrl:null,viewUrl:null},user:{id:'fixture',email:null,username:null,storageUsedBytes:shared.length,storageQuotaBytes:5368709120,createdAt:'2026-12-13T00:00:00.000Z'}}}));
await page.getByRole('button',{name:'Save to Library',exact:true}).click();
await page.waitForFunction(()=>document.body.textContent.includes('Saved to'));
if(!upload?.equals(shared)) throw new Error('Library upload differed from downloaded capture');
console.log('Share and mocked Library upload match the accessory download byte-for-byte');
fs.writeFileSync(`context/classic-booth-accessories/screenshots/${browserName}-${software ? 'software' : 'default'}-result.json`,JSON.stringify({browser:await browser.version(),device:`headless ${browserName}, ${software ? 'software' : 'default'} graphics, NASA portrait canvas stream`,baselineFps,effectFps,trackingRoundTripMs:await page.evaluate(()=>window.trackingTimes),checked:['no accessory requests while Off','real worker inference','face loss and return','both GLBs','desktop and mobile controls','captured composite','color change and download','mocked native share bytes','mocked Library upload bytes'],physicalCamera:false},null,2));
} catch (error) {
  fs.writeFileSync(`context/classic-booth-accessories/screenshots/${browserName}-error.json`, JSON.stringify({ error: error.message, visibleText: await page?.locator('body').innerText() }, null, 2));
  throw error;
} finally { await browser.close(); }
