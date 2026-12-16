/* global window, document */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { once } from 'node:events';
import { createServer } from 'vite';
import './sync-accessory-runtime.mjs';

const { chromium } = await import('playwright').catch(() =>
  import('../.impeccable/browser-tools/node_modules/playwright/index.mjs')
);

// Isolated local run. Use a different site for the configured API to exercise cookie handling.
const origin = 'http://localhost:5179';
const out = 'test-results/together-invite';
process.env.NODE_ENV = 'test';
process.env.APP_ORIGIN = origin;
process.env.VITE_CLERK_PUBLISHABLE_KEY = 'test-only';
process.env.VITE_TOGETHER_ICE_SERVERS = '[{"urls":"stun:127.0.0.1:3478"}]';
const { createApp } = await import('../apps/server/src/app.js');
const host = {
  id: 'user_host', username: 'Maya', storage_used_bytes: '0',
  storage_quota_bytes: '5368709120', created_at: new Date(),
};
const app = createApp({
  nodeEnv: 'production', // Include the real Secure flag on the localhost guest cookie.
  authMiddleware: (_req, _res, next) => next(),
  getAuthFn: (req) => {
    const auth = req.headers.authorization;
    if (auth === 'Bearer fixture-host') return { userId: host.id };
    return { userId: auth === 'Bearer fixture-guest' ? 'user_guest' : null };
  },
  usersRepo: { findById: async () => host, ensureUser: async () => host },
  photoService: { listPhotos: async () => ({ total: 0, photos: [] }) },
  albumService: { listAlbums: async () => ({ albums: [] }) },
  canFetchClerkProfile: false,
});
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const target = `http://127.0.0.1:${server.address().port}`;
process.env.VITE_DEV_API_URL = target + '/api';
let vite;
let browser;
try {
  vite = await createServer({
    root: path.resolve('apps/client'),
    cacheDir: path.resolve('node_modules/.vite-together-check'),
    server: {
      host: 'localhost', port: 5179, strictPort: true, proxy: { '/api': { target } },
      hmr: false, watch: null,
    },
    plugins: [{
      name: 'test-clerk',
      enforce: 'pre',
      resolveId(id) { if (id === '@clerk/react') return '\0test-clerk'; },
      load(id) {
        if (id !== '\0test-clerk') return;
        return `
          const role = window.fixtureAccount;
          const getToken = async () => role ? 'fixture-' + role : null;
          export const useAuth = () => ({ isLoaded: true, isSignedIn: Boolean(role),
            userId: role ? 'user_' + role : null, getToken });
          export const ClerkProvider = ({ children }) => children;
          export const UserButton = () => null, SignIn = () => null, SignUp = () => null;
        `;
      },
    }],
  });
  await vite.listen();
  browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errors = [];
  let leaving = false;
  async function openPage(width, height, account = null) {
    const context = await browser.newContext({ viewport: { width, height } });
    await context.addInitScript((role) => {
      window.fixtureAccount = role;
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (value) => { window.copied = value; } },
      });
      const getMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      window.mediaRequests = 0;
      navigator.mediaDevices.getUserMedia = (options) => {
        window.mediaRequests++;
        return getMedia(options);
      };
    }, account);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.setDefaultNavigationTimeout(45000);
    page.on('pageerror', e => { errors.push(e.message); console.log('Page error', e.message); });
    page.on('response', res => {
      const url = new URL(res.url());
      if (!url.pathname.startsWith('/api/together/')) return;
      if (url.origin !== origin) errors.push('Cross-site Together request');
      if (res.status() >= 400) {
        const op = url.pathname.split('/').at(-1);
        const endpoint = ['participant', 'signals', 'interrupt', 'status'].includes(op) ? op : 'room';
        if (leaving && res.status() === 409 && ['signals', 'interrupt'].includes(endpoint)) {
          console.log('Closed room rejected a final', endpoint, 'request');
        } else {
          errors.push(`${res.status()} on ${endpoint}`);
        }
      }
    });
    return page;
  }
  const signedInGuest = process.argv.includes('--signed-in-guest');
  const maya = await openPage(1280, 800, 'host');
  const alex = await openPage(390, 844, signedInGuest ? 'guest' : null);
  await maya.goto(origin + '/booth');
  await maya.locator('[data-setup-option="mode:together"]').click();
  await maya.getByLabel(/Your name shown/).fill('Maya');
  await maya.locator('[data-together-create-room]').click();
  await maya.locator('[data-together-copy-invite]').click();
  const link = await maya.evaluate(() => window.copied);
  assert.ok(link && link === await maya.locator('[data-together-invite-url]').inputValue());
  assert.equal(new URL(link).origin, origin);
  await Promise.all([maya.goto(link), alex.goto(link)]);
  await maya.locator('[data-together-room-status="waiting_for_guest"]').waitFor();
  assert.ok(await maya.locator('[data-together-invite-url]').inputValue() === link);
  await alex.getByLabel('Your name').fill('Alex');
  await alex.getByLabel('Your name').press('Enter');
  await alex.locator('[data-together-guest-state="pending"]').waitFor();
  await alex.reload();
  await alex.locator('[data-together-guest-state="pending"]').waitFor();
  await maya.reload();
  await maya.getByRole('button', { name: 'Accept Alex' }).click();
  await maya.locator('[data-together-room-status="active"]').waitFor();
  const cookie = (await alex.context().cookies()).find(c => c.name === 'photostudio_together_guest');
  assert.ok(cookie?.httpOnly && cookie.secure && cookie.path === '/api/together' && cookie.sameSite === 'Lax');
  await alex.locator('[data-together-guest-state="approved"]').waitFor();
  for (const page of [maya, alex]) {
    await page.getByText('Room locked (2/2)').waitFor();
    assert.equal(await page.evaluate(() => window.mediaRequests), 0);
    await page.locator('[data-together-stage-panel]').waitFor();
  }
  console.log('Same link opened by owner and', signedInGuest ? 'signed-in' : 'signed-out', 'guest. Pair admitted with media off.');
  await alex.reload();
  await alex.locator('[data-together-guest-state="approved"]').waitFor();
  console.log('Guest restored');
  await maya.goto(origin + '/booth?mode=together');
  await maya.locator('[data-together-room-status="active"]').waitFor();
  console.log('Host restored');
  await maya.locator('[data-together-scene-option="sunset_beach"]').click();
  await alex.locator('[data-together-active-scene="sunset_beach"]').waitFor();
  await alex.locator('[data-together-pose-option="half_heart"]').click();
  await maya.getByText(/Make half a heart each/).waitFor();
  const third = await openPage(390, 844);
  await third.goto(link);
  await third.getByText('Room already full').waitFor();
  assert.equal(await third.locator('[data-together-stage-panel]').count(), 0);
  console.log('Stage updates synced, third user blocked');
  await fs.mkdir(out, { recursive: true });
  for (const [role, page] of [['host', maya], ['guest', alex]]) {
    await page.screenshot({ path: out + '/' + role + '.png', fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
  }
  if (process.argv.includes('--media')) {
    for (const page of [maya, alex]) {
      await page.locator('[data-together-start-preview]').click();
      await page.locator('[data-together-share-cutout], [data-together-cutout-paused]').first().waitFor({ timeout: 30000 });
      assert.equal(await page.locator('[data-together-cutout-paused]').count(), 0, 'Private preview failed');
      await page.locator('[data-together-share-cutout]').click();
    }
    async function checkVideo() {
      for (const page of [maya, alex]) {
        await page.locator('[data-together-peer-state="connected"]').waitFor({ timeout: 30000 });
        await page.waitForFunction(() => document.querySelectorAll('[data-together-stage-panel] video')[1].videoWidth > 0);
      }
    }
    await checkVideo();
    console.log('Both peers connected and receiving video');
    await alex.reload();
    await alex.locator('[data-together-guest-state="approved"]').waitFor();
    assert.equal(await alex.evaluate(() => window.mediaRequests), 0);
    await alex.locator('[data-together-start-preview]').waitFor();
    console.log('Reload after sharing returned the guest with media off');
    await maya.locator('[data-together-slot-status="guest"]').filter({ hasText: 'Camera off' }).waitFor();
    await alex.locator('[data-together-start-preview]').click();
    await alex.locator('[data-together-share-cutout]').click();
    await checkVideo();
    console.log('Video restored after fresh consent');
    for (const page of [maya, alex]) await page.locator('[data-together-ready-toggle]').click();
    for (const page of [maya, alex]) await page.locator('[data-together-review-panel]').waitFor();
    console.log('Both users reached photo review');
  }
  leaving = true;
  await alex.locator('[data-together-guest-leave]').click();
  await alex.locator('[data-together-guest-state="left"]').waitFor();
  await maya.locator('[data-together-room-status="ended"]').waitFor();
  assert.equal((await alex.context().cookies()).some(c => c.name === cookie.name), false);
  await alex.reload();
  await alex.locator('[data-together-guest-state="ended"]').waitFor();
  console.log('Room ended, guest cookie cleared, link cannot admit another guest');
  assert.deepEqual(errors, []);
  console.log('PASS', browser.version());
} finally {
  await browser?.close();
  await vite?.close();
  server.close();
}
