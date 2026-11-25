// Browser check for Live Chat browser notifications (#312) with no live API or
// Worker. Notification, PushManager and the service worker container are
// faked, so no real push service is needed. A last step registers the real
// /sw.js in Chrome to prove it parses and activates. Start the dev server with
// the Worker origin this script intercepts:
//   VITE_LIVE_CHAT_URL=http://127.0.0.1:8799 npm run dev -- --port 3030 --strictPort
//   ECORIDE_QA_URL=http://127.0.0.1:3030 node scripts/test-live-chat-push.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer';

const baseUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3030';
const workerOrigin = process.env.ECORIDE_QA_LIVE_CHAT_URL ?? 'http://127.0.0.1:8799';
const output = process.env.ECORIDE_QA_OUTPUT ?? '/tmp/ecoride-live-chat-push-qa';
await mkdir(output, { recursive: true });

const superAdmin = { id: 'qa', email: 'qa@example.test', role: 'admin', accountContext: 'admin', adminRole: 'super_admin', adminRoles: ['super_admin'] };
const directory = [
  { id: 'qa', name: 'QA Admin', role: 'super_admin' },
  { id: 'a1', name: 'Chikondi Banda', role: 'admin' },
  { id: 'a2', name: 'Thoko Phiri', role: 'admin' },
];
const PUBLIC_KEY = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const OLD_KEY = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/qa-browser';
const keyBytes = key => [...Buffer.from(key, 'base64url')];
// A browser that already opted in with the Worker's current key.
const optedIn = { mode: 'supported', permission: 'granted', answer: 'granted', registered: true, subscribed: true, key: keyBytes(PUBLIC_KEY) };
const today = (hours, minutes) => { const date = new Date(); date.setHours(hours, minutes, 0, 0); return date.toISOString(); };
const message = (id, conversationId, senderId, body, createdAt) => ({ id, conversationId, senderId, body, createdAt });
const conversation = (id, other, last) => ({ id, kind: 'direct', participantIds: ['qa', other], lastMessage: last, unreadCount: 0, updatedAt: last.createdAt });
const conversations = [
  conversation('c1', 'a1', message('m1', 'c1', 'a1', 'Can you check the Blantyre payout batch before noon?', today(8, 29))),
  conversation('c2', 'a2', message('m2', 'c2', 'qa', 'Thanks, the driver has been reactivated.', today(7, 2))),
];

let subscribeFailure = null;
const workerRequests = [];
const errors = [];
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept', 'Access-Control-Allow-Methods': 'GET, POST, DELETE' };
const json = (request, status, body) => request.respond({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
const endpointRejected = { error: { code: 'bad_request', message: 'endpoint must be on a known browser push service.', field: 'endpoint' } };

const browser = await puppeteer.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.evaluateOnNewDocument((endpoint) => {
    const seed = JSON.parse(sessionStorage.getItem('qa-seed') || 'null');
    if (seed) {
      localStorage.setItem('ecoride_admin_token', 'qa-token');
      localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
      localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z');
      localStorage.setItem('ecoride_admin_user', JSON.stringify(seed.user));
      localStorage.setItem('admin_theme', seed.theme);
    }
    const RealWebSocket = window.WebSocket;
    window.WebSocket = new Proxy(RealWebSocket, {
      construct(target, args) {
        if (!String(args[0]).endsWith('/ws')) return new target(...args);
        const socket = { readyState: 0, send() {}, close() { this.readyState = 3; this.onclose?.({ code: 1000 }); } };
        setTimeout(() => { socket.readyState = 1; socket.onopen?.({}); }, 50);
        return socket;
      },
    });

    // Record every snackbar, so one that auto-dismisses during a slow load is still seen.
    window.__snackbars = [];
    new MutationObserver(() => {
      document.querySelectorAll('[data-action-snackbar]').forEach(node => {
        const entry = `${node.dataset.actionSnackbar}|${node.textContent}`;
        if (!window.__snackbars.includes(entry)) window.__snackbars.push(entry);
      });
    }).observe(document, { childList: true, subtree: true, characterData: true });

    // Fake browser push state, kept in sessionStorage so it survives reloads.
    const config = JSON.parse(sessionStorage.getItem('qa-push') || 'null');
    if (!config) return;
    const save = () => sessionStorage.setItem('qa-push', JSON.stringify(config));
    const log = (entry) => {
      const calls = JSON.parse(sessionStorage.getItem('qa-push-calls') || '[]');
      calls.push(entry);
      sessionStorage.setItem('qa-push-calls', JSON.stringify(calls));
    };
    if (config.mode === 'unsupported') {
      delete window.PushManager;
      return;
    }
    window.Notification = class {
      static get permission() { return config.permission; }
      static async requestPermission() {
        log('requestPermission');
        config.permission = config.answer;
        save();
        return config.answer;
      }
    };
    const subscription = () => ({
      endpoint,
      options: { applicationServerKey: new Uint8Array(config.key ?? []).buffer },
      toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh: 'BQA-qa', auth: 'qa-auth' } }),
      unsubscribe: async () => { log('unsubscribe'); config.subscribed = false; save(); return true; },
    });
    const registration = {
      pushManager: {
        getSubscription: async () => (config.subscribed ? subscription() : null),
        subscribe: async (options) => {
          log(`subscribe:userVisibleOnly=${options.userVisibleOnly}:keyBytes=${options.applicationServerKey.length}`);
          config.key = [...options.applicationServerKey];
          config.subscribed = true;
          save();
          return subscription();
        },
      },
    };
    const container = new EventTarget();
    container.register = async (url, options) => { log(`register:${url}:${options.scope}`); config.registered = true; save(); return registration; };
    Object.defineProperty(container, 'ready', { get: () => Promise.resolve(registration) });
    container.getRegistration = async () => (config.registered ? registration : undefined);
    container.startMessages = () => {};
    window.__fakeServiceWorker = container;
    Object.defineProperty(Navigator.prototype, 'serviceWorker', { configurable: true, get: () => container });
  }, ENDPOINT);

  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin === workerOrigin) {
      const method = request.method();
      if (method === 'OPTIONS') return request.respond({ status: 204, headers: cors });
      const body = request.postData() ? JSON.parse(request.postData()) : undefined;
      workerRequests.push({ method, path: url.pathname, body, authorization: request.headers().authorization });
      if (method === 'GET' && url.pathname === '/conversations') return json(request, 200, { conversations });
      const match = url.pathname.match(/^\/conversations\/([^/]+)\/(messages|read)$/);
      if (match && method === 'GET') return json(request, 200, { messages: conversations.find(item => item.id === match[1]) ? [conversations.find(item => item.id === match[1]).lastMessage] : [], nextCursor: null });
      if (match && method === 'POST') return json(request, 200, { conversationId: match[1], lastReadMessageId: body.messageId, unreadCount: 0 });
      // C6 base calls /push/public-key; main (after #324) calls /push/vapid-public-key.
      if (method === 'GET' && /^\/push\/(vapid-)?public-key$/.test(url.pathname)) return json(request, 200, { publicKey: PUBLIC_KEY });
      if (url.pathname === '/push/subscriptions') {
        if (method === 'POST') return subscribeFailure ? json(request, subscribeFailure.status, subscribeFailure.body) : json(request, 200, { subscribed: true });
        if (method === 'DELETE') return json(request, 200, { subscribed: false });
      }
      return request.abort();
    }
    if (url.pathname.startsWith('/api/')) {
      let body = [];
      if (request.method() !== 'GET') {
        if (url.pathname.endsWith('/admin/live-chat/session')) body = { accessToken: 'chat-token', expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() };
        else return request.abort();
      } else if (url.pathname.endsWith('/admin/me')) body = superAdmin;
      else if (url.pathname.endsWith('/admin/live-chat/directory')) body = directory;
      else if (url.pathname.endsWith('/unread-count')) body = { count: 0 };
      else if (url.pathname.includes('summary')) body = {};
      return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (url.pathname.startsWith('/hubs') || !['localhost', '127.0.0.1'].includes(url.hostname)) return request.abort();
    return request.continue();
  });

  const seed = async (push, theme = 'light') => {
    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
    await page.evaluate((user, pushConfig, themeName) => {
      sessionStorage.setItem('qa-seed', JSON.stringify({ user, theme: themeName }));
      sessionStorage.removeItem('qa-push-calls');
      if (pushConfig) sessionStorage.setItem('qa-push', JSON.stringify(pushConfig));
      else sessionStorage.removeItem('qa-push');
    }, superAdmin, push, theme);
    workerRequests.length = 0;
  };
  const open = async (path = '/live-chat') => {
    await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Skip guide')?.click());
    await page.waitForSelector('#live-chat-conversations');
  };
  const headerButtons = () => page.$$eval('button.btn-secondary, button.btn-primary', nodes => nodes.map(node => node.textContent.trim()).filter(text => text.includes('notifications') || text === 'New conversation'));
  const waitForButton = label => page.waitForFunction(text => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === text && !button.disabled), {}, label);
  const clickButton = label => page.evaluate(text => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === text).click(), label);
  const calls = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('qa-push-calls') || '[]'));
  const snackbar = async tone => {
    const handle = await page.waitForFunction(prefix => window.__snackbars.find(entry => entry.startsWith(prefix)), {}, `${tone}|`);
    return (await handle.jsonValue()).slice(tone.length + 1);
  };
  // Forget seen snackbars; the app replaces the visible one with the next.
  const dismissSnackbar = () => page.evaluate(() => { window.__snackbars = []; });
  const pushRequests = () => workerRequests.filter(entry => entry.path.startsWith('/push/'));
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  console.log('Load: no prompt, no registration, no push calls until a click.');
  await page.setViewport({ width: 1440, height: 1000 });
  await seed({ mode: 'supported', permission: 'default', answer: 'granted' });
  await open();
  await waitForButton('Turn on notifications');
  assert.deepEqual(await headerButtons(), ['Turn on notifications', 'New conversation'], 'opt-in control sits before the primary action');
  assert.deepEqual(await calls(), [], 'nothing requested or registered on load');
  assert.deepEqual(pushRequests(), [], 'no push calls on load');
  const shape = await page.evaluate(() => { const button = [...document.querySelectorAll('button')].find(node => node.textContent.trim() === 'Turn on notifications'); return { className: button.className, parentBorder: getComputedStyle(button.parentElement).borderTopWidth }; });
  assert.equal(shape.className, 'btn-secondary', 'uses the shared secondary button class');
  assert.equal(shape.parentBorder, '0px', 'no boxed wrapper');
  await page.screenshot({ path: `${output}/live-chat-push-off-desktop.png` });

  console.log('Opt in: permission, register /sw.js, subscribe, POST to the Worker.');
  await clickButton('Turn on notifications');
  assert.match(await snackbar('success'), /Notifications on/);
  await waitForButton('Turn off notifications');
  assert.deepEqual(await calls(), ['requestPermission', 'register:/sw.js:/', 'subscribe:userVisibleOnly=true:keyBytes=65']);
  const post = pushRequests().find(entry => entry.method === 'POST');
  assert.deepEqual(post?.body, { endpoint: ENDPOINT, keys: { p256dh: 'BQA-qa', auth: 'qa-auth' }, expirationTime: null });
  assert.ok(pushRequests().some(entry => entry.method === 'GET' && /public-key$/.test(entry.path)), 'public key fetched from the Worker');
  await page.screenshot({ path: `${output}/live-chat-push-on-desktop.png` });

  console.log('Reload: the existing subscription is re-sent once, no prompt.');
  await page.evaluate(() => sessionStorage.removeItem('qa-push-calls'));
  workerRequests.length = 0;
  await open();
  await waitForButton('Turn off notifications');
  await page.waitForFunction(() => true);
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(pushRequests().filter(entry => entry.method === 'POST' && entry.path === '/push/subscriptions').length, 1, 're-POST on every Live Chat load');
  assert.deepEqual(pushRequests().find(entry => entry.method === 'POST').body.endpoint, ENDPOINT);
  assert.deepEqual(await calls(), [], 'no prompt, register or subscribe on reload');

  console.log('Notification click message routes the open tab without a reload.');
  await page.evaluate(() => { window.__sameDocument = true; });
  await page.evaluate(() => window.__fakeServiceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'live-chat.open', path: '/live-chat?c=c2' } })));
  await page.waitForFunction(() => location.search === '?c=c2');
  assert.equal(await page.evaluate(() => window.__sameDocument), true, 'routed in place');
  await page.evaluate(() => window.__fakeServiceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'live-chat.open', path: '//evil.test/live-chat' } })));
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(await page.evaluate(() => location.href), `${baseUrl}/live-chat?c=c2`, 'foreign paths are ignored');

  console.log('Opt out: DELETE the endpoint and unsubscribe the browser.');
  await clickButton('Turn off notifications');
  assert.match(await snackbar('success'), /Notifications off/);
  await waitForButton('Turn on notifications');
  assert.deepEqual(pushRequests().find(entry => entry.method === 'DELETE')?.body, { endpoint: ENDPOINT });
  assert.deepEqual(await calls(), ['unsubscribe']);
  await dismissSnackbar();

  console.log('Worker rejects the endpoint on opt-in: app copy in the snackbar, control stays off.');
  subscribeFailure = { status: 400, body: endpointRejected };
  await clickButton('Turn on notifications');
  const rejected = await snackbar('error');
  assert.match(rejected, /Notifications not available/);
  assert.match(rejected, /push service is not supported/);
  assert.ok(!rejected.includes('endpoint must be'), 'raw Worker text not shown');
  await waitForButton('Turn on notifications');
  assert.ok((await calls()).includes('unsubscribe'), 'browser subscription dropped again');
  await page.screenshot({ path: `${output}/live-chat-push-endpoint-rejected-desktop.png` });

  console.log('Worker rejects the endpoint on the load re-sync.');
  await seed(optedIn);
  await open();
  const resyncRejected = await snackbar('error');
  assert.match(resyncRejected, /Notifications not available/);
  await waitForButton('Turn on notifications');
  assert.deepEqual(await calls(), ['unsubscribe']);

  console.log('A transient re-sync failure stays quiet.');
  subscribeFailure = { status: 503, body: { error: { code: 'internal_error', message: 'Try again.' } } };
  await seed(optedIn);
  await open();
  await waitForButton('Turn off notifications');
  await new Promise(resolve => setTimeout(resolve, 400));
  assert.deepEqual(await page.evaluate(() => window.__snackbars), [], 'no snackbar for a transient failure');
  subscribeFailure = null;

  console.log('Re-sync replaces a subscription made with an older VAPID key.');
  await seed({ ...optedIn, key: keyBytes(OLD_KEY) });
  await open();
  await waitForButton('Turn off notifications');
  await page.waitForFunction(() => JSON.parse(sessionStorage.getItem('qa-push-calls') || '[]').length >= 2);
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.deepEqual(await calls(), ['unsubscribe', 'subscribe:userVisibleOnly=true:keyBytes=65'], 'old-key subscription replaced without a prompt');
  assert.equal(pushRequests().filter(entry => entry.method === 'POST').length, 1, 'the new subscription is posted once');

  const inlineNotice = () => page.$eval('[data-inline-notice]', node => ({ tone: node.dataset.inlineNotice, role: node.getAttribute('role'), text: node.textContent, radius: getComputedStyle(node).borderTopLeftRadius, background: getComputedStyle(node).backgroundColor }));
  console.log('Refused prompt: an inline notice replaces the button, no toast.');
  await seed({ mode: 'supported', permission: 'default', answer: 'denied' });
  await open();
  assert.equal(await page.$('[data-inline-notice]'), null, 'no notice before the admin is asked');
  await clickButton('Turn on notifications');
  await page.waitForSelector('[data-inline-notice="warning"]');
  const blocked = await inlineNotice();
  assert.match(blocked.text, /Notifications are blocked/);
  assert.match(blocked.text, /site settings/);
  assert.equal(blocked.role, 'status');
  assert.equal(blocked.radius, '0px', 'plain text, no box');
  assert.ok(['rgba(0, 0, 0, 0)', 'transparent'].includes(blocked.background), 'no tint');
  assert.deepEqual(await headerButtons(), ['New conversation'], 'no dead button while blocked');
  assert.deepEqual(await page.evaluate(() => window.__snackbars), [], 'no toast for a refused prompt');
  assert.deepEqual(await calls(), ['requestPermission'], 'nothing registered after a refusal');

  console.log('Blocked before the page loads: notice at once, no prompt.');
  await seed({ mode: 'supported', permission: 'denied', answer: 'denied' });
  await open();
  await page.waitForSelector('[data-inline-notice="warning"]');
  assert.deepEqual(await calls(), []);
  await page.screenshot({ path: `${output}/live-chat-push-blocked-desktop.png` });

  console.log('Unsupported browser: an inline notice, no control.');
  await seed({ mode: 'unsupported' });
  await open();
  await page.waitForSelector('[data-inline-notice="info"]');
  const unsupported = await inlineNotice();
  assert.match(unsupported.text, /not available in this browser/);
  assert.match(unsupported.text, /Chrome, Edge or Firefox/);
  assert.deepEqual(await headerButtons(), ['New conversation']);
  await page.screenshot({ path: `${output}/live-chat-push-unsupported-desktop.png` });

  console.log('Logout: the Worker row is deleted with the chat token and the browser unsubscribes.');
  await seed(optedIn);
  await open();
  await waitForButton('Turn off notifications');
  await page.evaluate(() => sessionStorage.removeItem('qa-push-calls'));
  await page.evaluate(() => { history.pushState({}, '', '/account'); dispatchEvent(new PopStateEvent('popstate')); });
  await waitForButton('Logout');
  workerRequests.length = 0;
  await clickButton('Logout');
  await page.waitForFunction(() => location.pathname === '/login');
  await page.waitForFunction(() => JSON.parse(sessionStorage.getItem('qa-push-calls') || '[]').includes('unsubscribe'));
  const logoutDelete = pushRequests().find(entry => entry.method === 'DELETE');
  assert.deepEqual(logoutDelete?.body, { endpoint: ENDPOINT }, 'Worker row deleted at logout');
  assert.equal(logoutDelete.authorization, 'Bearer chat-token', 'sent with the chat token read before sign-out');
  assert.equal(await page.evaluate(() => localStorage.getItem('ecoride_admin_token')), null, 'sign-out still completed');

  console.log('Dark theme and mobile screenshots.');
  await seed(optedIn, 'dark');
  await open();
  await waitForButton('Turn off notifications');
  await page.screenshot({ path: `${output}/live-chat-push-on-desktop-dark.png` });
  await seed({ mode: 'supported', permission: 'default', answer: 'granted' });
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await open();
  await waitForButton('Turn on notifications');
  assert.ok(await noOverflow(), 'no horizontal overflow on a phone');
  await page.screenshot({ path: `${output}/live-chat-push-off-mobile.png` });
  await clickButton('Turn on notifications');
  await snackbar('success');
  await waitForButton('Turn off notifications');
  assert.ok(await noOverflow());
  await page.screenshot({ path: `${output}/live-chat-push-on-mobile.png` });
  await seed({ mode: 'supported', permission: 'denied', answer: 'denied' });
  await open();
  await page.waitForSelector('[data-inline-notice="warning"]');
  assert.ok(await noOverflow());
  await page.screenshot({ path: `${output}/live-chat-push-blocked-mobile.png` });

  console.log('Real /sw.js: served with JavaScript, registers and activates in Chrome.');
  const real = await browser.newPage();
  real.on('pageerror', error => errors.push(error.message));
  const response = await real.goto(`${baseUrl}/sw.js`);
  assert.equal(response.status(), 200);
  assert.match(response.headers()['content-type'] ?? '', /javascript/);
  const state = await real.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    const ready = await navigator.serviceWorker.ready;
    const worker = ready.active;
    if (worker.state !== 'activated') await new Promise(resolve => worker.addEventListener('statechange', () => worker.state === 'activated' && resolve()));
    const result = { scope: registration.scope, state: worker.state, script: worker.scriptURL };
    await registration.unregister();
    return result;
  });
  assert.equal(state.state, 'activated');
  assert.equal(state.scope, `${baseUrl}/`);
  assert.equal(state.script, `${baseUrl}/sw.js`);
  await real.close();

  assert.deepEqual(errors, []);
  console.log(`PASS: no prompt on load, opt-in registers /sw.js and posts the subscription, re-POST on load, old-key replacement, click routing, opt-out DELETE, endpoint rejection copy on opt-in and re-sync, quiet transient failure, blocked and unsupported inline notices, logout clean-up, dark and mobile, real sw.js activates. Screenshots: ${output}`);
} finally { await browser.close(); }
