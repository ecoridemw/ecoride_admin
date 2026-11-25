// Browser check for the Live Chat page shell (#310) with no live API or Worker.
// Start the dev server with the Worker origin this script intercepts:
//   VITE_LIVE_CHAT_URL=http://127.0.0.1:8799 npm run dev -- --port 3030 --strictPort
//   ECORIDE_QA_URL=http://127.0.0.1:3030 node scripts/test-live-chat-shell.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer';

const baseUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3030';
const workerOrigin = process.env.ECORIDE_QA_LIVE_CHAT_URL ?? 'http://127.0.0.1:8799';
const output = process.env.ECORIDE_QA_OUTPUT ?? '/tmp/ecoride-live-chat-shell-qa';
await mkdir(output, { recursive: true });

const superAdmin = { id: 'qa', email: 'qa@example.test', role: 'admin', accountContext: 'admin', adminRole: 'super_admin', adminRoles: ['super_admin'] };
const directory = [
  { id: 'qa', name: 'QA Admin', role: 'super_admin' },
  { id: 'a1', name: 'Chikondi Banda', role: 'admin' },
  { id: 'a2', name: 'Thoko Phiri', role: 'admin' },
  { id: 'a3', name: 'Mphatso Gondwe', role: 'super_admin' },
  { id: 'a4', name: 'Kondwani Mwale', role: 'admin' },
];
const today = (hours, minutes) => { const date = new Date(); date.setHours(hours, minutes, 0, 0); return date.toISOString(); };
const message = (id, conversationId, senderId, body, createdAt) => ({ id, conversationId, senderId, body, createdAt });
const conversation = (id, other, unreadCount, last) => ({ id, kind: 'direct', participantIds: ['qa', other], lastMessage: last, unreadCount, updatedAt: last?.createdAt ?? '2026-11-20T08:00:00Z' });
const baseConversations = () => [
  conversation('c1', 'a1', 2, message('m1', 'c1', 'a1', 'Can you check the Blantyre payout batch before noon?', today(8, 29))),
  conversation('c2', 'a2', 0, message('m2', 'c2', 'qa', 'Thanks, the driver has been reactivated.', today(7, 2))),
  conversation('c3', 'a3', 1, message('m3', 'c3', 'a3', 'Fare dispute 4512 needs a second approval.', '2026-11-24T14:10:00Z')),
  conversation('c4', 'a4', 0, message('m4', 'c4', 'a4', 'Promotion code is live for Lilongwe riders.', '2026-11-23T09:45:00Z')),
  conversation('c5', 'gone', 0, null),
];

let conversations = baseConversations();
let workerStatus = 200;
let directoryStatus = 200;
const workerRequests = [];
const apiWrites = [];
const errors = [];
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept', 'Access-Control-Allow-Methods': 'GET, POST, DELETE' };

const browser = await puppeteer.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  let user = superAdmin;
  let theme = 'light';
  await page.evaluateOnNewDocument(() => {
    // Synchronous seed: the app reads storage before the first render.
    const seed = JSON.parse(sessionStorage.getItem('qa-seed') || 'null');
    if (seed) {
      localStorage.setItem('ecoride_admin_token', 'qa-token');
      localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
      localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z');
      localStorage.setItem('ecoride_admin_user', JSON.stringify(seed.user));
      localStorage.setItem('admin_theme', seed.theme);
    }
    // The Worker socket is faked: it opens at once and lets the script push
    // frames. Other sockets (Vite HMR) keep the real implementation.
    window.__liveChatSockets = [];
    const RealWebSocket = window.WebSocket;
    window.WebSocket = new Proxy(RealWebSocket, {
      construct(target, args) {
        const [url, protocols] = args;
        if (!String(url).endsWith('/ws')) return new target(...args);
        const socket = { url, protocols, readyState: 0, send() {}, close() { this.readyState = 3; this.onclose?.({}); } };
        window.__liveChatSockets.push(socket);
        setTimeout(() => { socket.readyState = 1; socket.onopen?.({}); }, 50);
        return socket;
      },
    });
  });
  const seed = async (nextUser, nextTheme = 'light') => {
    user = nextUser;
    theme = nextTheme;
    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(value => sessionStorage.setItem('qa-seed', JSON.stringify(value)), { user, theme });
  };

  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin === workerOrigin) {
      workerRequests.push({ method: request.method(), path: url.pathname, auth: request.headers().authorization });
      if (request.method() === 'GET' && url.pathname === '/conversations') {
        const body = workerStatus === 200 ? { conversations } : { error: { code: 'internal_error', message: 'Live Chat is unavailable.' } };
        return request.respond({ status: workerStatus, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
      }
      if (request.method() === 'OPTIONS') return request.respond({ status: 204, headers: cors });
      return request.abort();
    }
    if (url.pathname.startsWith('/api/')) {
      let body = [];
      if (request.method() !== 'GET') {
        if (url.pathname.endsWith('/admin/live-chat/session')) body = { accessToken: 'chat-token', expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() };
        else { apiWrites.push(url.pathname); return request.abort(); }
      } else if (url.pathname.endsWith('/admin/me')) body = user;
      else if (url.pathname.endsWith('/admin/live-chat/directory')) { if (directoryStatus !== 200) return request.respond({ status: directoryStatus, contentType: 'application/json', body: '{}' }); body = directory; }
      else if (url.pathname.endsWith('/unread-count')) body = { count: 0 };
      else if (url.pathname.includes('summary')) body = {};
      return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (url.pathname.startsWith('/hubs') || !['localhost', '127.0.0.1'].includes(url.hostname)) return request.abort();
    return request.continue();
  });

  const openLiveChat = async (path = '/live-chat') => {
    await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Skip guide')?.click());
  };
  const rowNames = () => page.$$eval('#live-chat-conversations > li', rows => rows.map(row => row.querySelector('button > span > span > span').textContent.trim()));
  const countPill = () => page.$eval('#live-chat-conversations-title + span', node => node.textContent.trim());
  const sidebarItems = () => page.$$eval('nav a', links => links.map(link => link.textContent.trim()));
  const clickFilter = name => page.evaluate(text => [...document.querySelectorAll('[aria-label="Conversation filter"] [role="tab"]')].find(tab => tab.textContent.trim() === text).click(), name);
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  console.log('Desktop: list, sidebar placement and badge, filter, selection.');
  await page.setViewport({ width: 1440, height: 1000 });
  await seed(superAdmin);
  await openLiveChat();
  await page.waitForSelector('#live-chat-conversations > li');
  assert.deepEqual(await rowNames(), ['Chikondi Banda', 'Thoko Phiri', 'Mphatso Gondwe', 'Kondwani Mwale', 'Former admin'], 'newest first, names from the directory');
  const items = await sidebarItems();
  assert.equal(items[0], 'Dashboard');
  assert.equal(items[1], 'Live Chat3', 'Live Chat sits directly below Dashboard with the unread total');
  assert.equal(await countPill(), '5');
  assert.equal(await page.$eval('#live-chat-conversations > li:nth-child(1) time', node => node.textContent.trim()), '08:29', 'today shows HH:mm');
  assert.equal(await page.$eval('#live-chat-conversations > li:nth-child(3) time', node => node.textContent.trim()), '24-11-2026', 'older shows DD-MM-YYYY');
  assert.ok(await page.$eval('#live-chat-conversations > li:nth-child(2)', node => node.textContent.includes('You: Thanks')), 'own last message is prefixed');
  assert.ok(await page.$eval('#live-chat-conversations > li:nth-child(5)', node => node.textContent.includes('No messages yet')));
  assert.equal(await page.$$eval('#live-chat-conversations .sr-only', nodes => nodes.map(node => node.textContent.trim())).then(list => list.join('|')), '2 unread|1 unread');
  assert.ok(await page.evaluate(() => document.body.textContent.includes('No conversation selected')));
  assert.ok(workerRequests.some(entry => entry.path === '/conversations' && entry.auth === 'Bearer chat-token'), 'Worker is called with the chat token');
  assert.deepEqual(await page.evaluate(() => window.__liveChatSockets.map(socket => socket.protocols)), [['ecoride-live-chat.v1', 'chat-token']], 'provider opens one socket, token in the subprotocol');
  await page.screenshot({ path: `${output}/live-chat-desktop.png` });

  // Keyboard focus on a row draws the ring (focus-visible).
  await page.keyboard.press('Shift');
  await page.focus('#live-chat-conversations > li:nth-child(1) button');
  assert.notEqual(await page.$eval('#live-chat-conversations > li:nth-child(1) button', node => getComputedStyle(node).boxShadow), 'none', 'keyboard focus is visible');

  await clickFilter('Unread');
  await page.waitForFunction(() => document.querySelectorAll('#live-chat-conversations > li').length === 2);
  assert.deepEqual(await rowNames(), ['Chikondi Banda', 'Mphatso Gondwe']);
  assert.equal(await countPill(), '2');
  assert.ok(page.url().endsWith('/live-chat?filter=unread'));
  await clickFilter('All');
  await page.waitForFunction(() => document.querySelectorAll('#live-chat-conversations > li').length === 5);

  await page.click('#live-chat-conversations > li:nth-child(3) button');
  await page.waitForFunction(() => location.search.includes('conversation=c3'));
  await page.waitForSelector('#live-chat-conversations button[aria-current="true"]', { timeout: 5000 });
  assert.equal(await page.$eval('#live-chat-conversations > li:nth-child(3) button', node => node.getAttribute('aria-current')), 'true');
  assert.ok(await page.$eval('[aria-label="Conversation"]', node => node.textContent.includes('Mphatso Gondwe') && node.textContent.includes('Last message 24-11-2026')));
  await page.screenshot({ path: `${output}/live-chat-desktop-selected.png` });

  console.log('Realtime: a socket event reloads the list and the sidebar badge.');
  conversations = [conversation('c6', 'a2', 4, message('m9', 'c6', 'a2', 'New rider complaint escalated from support.', today(23, 58))), ...conversations];
  await page.evaluate(() => {
    const socket = window.__liveChatSockets.at(-1);
    socket.onmessage?.({ data: JSON.stringify({ type: 'message.created', message: { id: 'm9', conversationId: 'c6', senderId: 'a2', body: 'New rider complaint escalated from support.', createdAt: new Date().toISOString() } }) });
  });
  await page.waitForFunction(() => document.querySelectorAll('#live-chat-conversations > li').length === 6);
  assert.equal((await sidebarItems())[1], 'Live Chat7');

  console.log('Dark theme screenshot.');
  conversations = baseConversations();
  await seed(superAdmin, 'dark');
  await openLiveChat();
  await page.waitForSelector('#live-chat-conversations > li');
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('dark')));
  await page.screenshot({ path: `${output}/live-chat-desktop-dark.png` });

  console.log('Empty and error states.');
  await seed(superAdmin);
  conversations = [];
  await openLiveChat();
  await page.waitForFunction(() => document.body.textContent.includes('No conversations yet'));
  assert.equal(await countPill(), '0');
  await page.screenshot({ path: `${output}/live-chat-desktop-empty.png` });
  workerStatus = 500;
  await openLiveChat();
  await page.waitForFunction(() => document.body.textContent.includes('Conversations could not be loaded.'), { timeout: 20000 });
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Try again')));
  assert.ok(await page.evaluate(() => !document.body.textContent.includes('Live Chat is unavailable.')), 'server text is not shown in the list error');
  await page.screenshot({ path: `${output}/live-chat-desktop-error.png` });
  workerStatus = 200;
  conversations = baseConversations();
  directoryStatus = 500;
  await openLiveChat();
  await page.waitForSelector('#live-chat-conversations > li');
  assert.deepEqual(await rowNames(), ['Former admin', 'Former admin', 'Former admin', 'Former admin', 'Former admin'], 'a failed directory keeps the list with the fallback name');
  directoryStatus = 200;

  console.log('Mobile: one pane at a time, no overflow.');
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await openLiveChat();
  await page.waitForSelector('#live-chat-conversations > li');
  assert.equal(await page.$eval('[aria-label="Conversation"]', node => getComputedStyle(node).display), 'none', 'thread pane hidden until a conversation is chosen');
  assert.ok(await noOverflow(), 'no horizontal overflow on the list');
  await page.screenshot({ path: `${output}/live-chat-mobile.png`, fullPage: true });
  await page.click('#live-chat-conversations > li:nth-child(1) button');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[aria-label="Conversation"]')).display !== 'none');
  assert.equal(await page.$eval('#live-chat-conversations', node => node.getClientRects().length), 0, 'list hidden while a conversation is open');
  assert.ok(await noOverflow(), 'no horizontal overflow on the thread pane');
  await page.screenshot({ path: `${output}/live-chat-mobile-selected.png`, fullPage: true });
  await page.click('button[aria-label="Back to conversations"]');
  await page.waitForFunction(() => !location.search.includes('conversation='));
  await page.waitForFunction(() => document.querySelector('#live-chat-conversations')?.getClientRects().length > 0);

  assert.deepEqual(apiWrites, [], 'no API writes other than the chat session');
  assert.deepEqual(errors, []);
  console.log(`PASS: Live Chat sidebar item and badge, list rows and filter, selection, realtime reload, empty/error states, mobile panes. Screenshots: ${output}`);
} finally { await browser.close(); }
