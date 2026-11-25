// Browser check for the Live Chat thread pane, composer and new-conversation
// picker (#311) with no live API or Worker. Start the dev server with the
// Worker origin this script intercepts:
//   VITE_LIVE_CHAT_URL=http://127.0.0.1:8799 npm run dev -- --port 3030 --strictPort
//   ECORIDE_QA_URL=http://127.0.0.1:3030 node scripts/test-live-chat-thread.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer';

const baseUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3030';
const workerOrigin = process.env.ECORIDE_QA_LIVE_CHAT_URL ?? 'http://127.0.0.1:8799';
const output = process.env.ECORIDE_QA_OUTPUT ?? '/tmp/ecoride-live-chat-thread-qa';
await mkdir(output, { recursive: true });

const superAdmin = { id: 'qa', email: 'qa@example.test', role: 'admin', accountContext: 'admin', adminRole: 'super_admin', adminRoles: ['super_admin'] };
const directory = [
  { id: 'qa', name: 'QA Admin', role: 'super_admin' },
  { id: 'a1', name: 'Chikondi Banda', role: 'admin' },
  { id: 'a2', name: 'Thoko Phiri', role: 'admin' },
  { id: 'a5', name: 'Tiwonge Nyirenda', role: 'super_admin' },
];
const today = (hours, minutes) => { const date = new Date(); date.setHours(hours, minutes, 0, 0); return date.toISOString(); };
const yesterday = (hours, minutes) => { const date = new Date(); date.setDate(date.getDate() - 1); date.setHours(hours, minutes, 0, 0); return date.toISOString(); };
const message = (id, conversationId, senderId, body, createdAt) => ({ id, conversationId, senderId, body, createdAt });
const conversation = (id, other, unreadCount, last) => ({ id, kind: 'direct', participantIds: ['qa', other], lastMessage: last, unreadCount, updatedAt: last?.createdAt ?? '2026-11-20T08:00:00Z' });

// c1 has an older page (m1, m2) behind the newest page (m3 to m7).
const baseThreads = () => ({
  c1: [
    message('m1', 'c1', 'a1', 'Morning. The Zomba promo budget is nearly spent.', yesterday(9, 0)),
    message('m2', 'c1', 'qa', 'Noted, I will raise it with finance.', yesterday(9, 20)),
    message('m3', 'c1', 'a1', 'Can you check the Blantyre payout batch before noon?', today(8, 20)),
    message('m4', 'c1', 'a1', 'Three drivers say their payout is missing.\nBatch reference: PB-2611.', today(8, 22)),
    message('m5', 'c1', 'qa', 'On it. I will reconcile against the provider report.', today(8, 25)),
    message('m6', 'c1', 'a1', 'Thanks. Fare dispute 4512 also needs a second approval.', today(8, 27)),
    message('m7', 'c1', 'a1', 'Whenever you have a minute.', today(8, 29)),
  ],
  c2: [message('m20', 'c2', 'qa', 'Thanks, the driver has been reactivated.', today(7, 2))],
});
const pageSize = 5;
let threads = baseThreads();
let unread = { c1: 2, c2: 0 };
let extraConversations = [];
const conversationsList = () => [
  ...extraConversations,
  conversation('c1', 'a1', unread.c1, threads.c1.at(-1)),
  conversation('c2', 'a2', unread.c2, threads.c2.at(-1)),
].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

let postStatus = 201;
let postDelay = 0;
let olderDelay = 0;
let blockSockets = false;
const workerRequests = [];
const apiWrites = [];
const errors = [];
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept', 'Access-Control-Allow-Methods': 'GET, POST, DELETE' };
const json = (request, status, body) => request.respond({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });

const browser = await puppeteer.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  let user = superAdmin;
  await page.evaluateOnNewDocument(() => {
    const seed = JSON.parse(sessionStorage.getItem('qa-seed') || 'null');
    if (seed) {
      localStorage.setItem('ecoride_admin_token', 'qa-token');
      localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
      localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z');
      localStorage.setItem('ecoride_admin_user', JSON.stringify(seed.user));
      localStorage.setItem('admin_theme', seed.theme);
    }
    // Fake Worker socket: opens at once unless `qa-block-sockets` is set, so
    // the script can push frames or keep the socket down. Vite HMR is real.
    window.__liveChatSockets = [];
    const RealWebSocket = window.WebSocket;
    window.WebSocket = new Proxy(RealWebSocket, {
      construct(target, args) {
        const [url, protocols] = args;
        if (!String(url).endsWith('/ws')) return new target(...args);
        const socket = { url, protocols, readyState: 0, send() {}, close() { this.readyState = 3; this.onclose?.({ code: 1000 }); } };
        window.__liveChatSockets.push(socket);
        if (sessionStorage.getItem('qa-block-sockets') === '1') {
          setTimeout(() => { socket.readyState = 3; socket.onclose?.({ code: 1006 }); }, 50);
        } else {
          setTimeout(() => { socket.readyState = 1; socket.onopen?.({}); }, 50);
        }
        return socket;
      },
    });
  });
  const seed = async (theme = 'light') => {
    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
    await page.evaluate((value, block) => {
      sessionStorage.setItem('qa-seed', JSON.stringify(value));
      sessionStorage.setItem('qa-block-sockets', block ? '1' : '0');
    }, { user, theme }, blockSockets);
  };

  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin === workerOrigin) {
      const method = request.method();
      if (method === 'OPTIONS') return request.respond({ status: 204, headers: cors });
      const body = request.postData() ? JSON.parse(request.postData()) : undefined;
      workerRequests.push({ method, path: url.pathname, search: url.search, body });
      if (method === 'GET' && url.pathname === '/conversations') return json(request, 200, { conversations: conversationsList() });
      const match = url.pathname.match(/^\/conversations\/([^/]+)\/(messages|read)$/);
      if (match) {
        const [, id, leaf] = match;
        const thread = threads[id] ?? [];
        if (method === 'GET' && leaf === 'messages') {
          const before = url.searchParams.get('before');
          const end = before ? thread.findIndex(item => item.id === before) : thread.length;
          const start = Math.max(0, end - pageSize);
          const messages = thread.slice(start, end).reverse();
          const respond = () => json(request, 200, { messages, nextCursor: start > 0 ? thread[start].id : null });
          if (before && olderDelay) return void setTimeout(respond, olderDelay);
          return respond();
        }
        if (method === 'POST' && leaf === 'messages') {
          if (postStatus >= 400) return json(request, postStatus, { error: { code: 'internal_error', message: 'The message could not be saved. Try again.' } });
          const existing = thread.find(item => item.clientMessageId === body.clientMessageId);
          if (existing) return json(request, 200, { message: existing.dto, clientMessageId: body.clientMessageId });
          const dto = message(`s${thread.length + 1}`, id, 'qa', body.body, new Date().toISOString());
          thread.push({ ...dto, clientMessageId: body.clientMessageId, dto });
          threads[id] = thread;
          const respond = () => json(request, postStatus, { message: dto, clientMessageId: body.clientMessageId });
          if (postDelay) return void setTimeout(respond, postDelay);
          return respond();
        }
        if (method === 'POST' && leaf === 'read') {
          unread[id] = 0;
          return json(request, 200, { conversationId: id, lastReadMessageId: body.messageId, unreadCount: 0 });
        }
      }
      if (method === 'POST' && url.pathname === '/conversations/direct') {
        const created = conversation('c7', body.adminId, 0, null);
        created.updatedAt = new Date().toISOString();
        extraConversations = [created];
        threads.c7 = [];
        unread.c7 = 0;
        return json(request, 201, { conversation: created, created: true });
      }
      return request.abort();
    }
    if (url.pathname.startsWith('/api/')) {
      let body = [];
      if (request.method() !== 'GET') {
        if (url.pathname.endsWith('/admin/live-chat/session')) body = { accessToken: 'chat-token', expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() };
        else { apiWrites.push(url.pathname); return request.abort(); }
      } else if (url.pathname.endsWith('/admin/me')) body = user;
      else if (url.pathname.endsWith('/admin/live-chat/directory')) body = directory;
      else if (url.pathname.endsWith('/unread-count')) body = { count: 0 };
      else if (url.pathname.includes('summary')) body = {};
      return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (url.pathname.startsWith('/hubs') || !['localhost', '127.0.0.1'].includes(url.hostname)) return request.abort();
    return request.continue();
  });

  const open = async (path) => {
    await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Skip guide')?.click());
  };
  const threadBodies = () => page.$$eval('#live-chat-messages li p:not(:first-child)', nodes => nodes.map(node => node.textContent));
  const blockHeaders = () => page.$$eval('#live-chat-messages li > div > p:first-child', nodes => nodes.map(node => node.textContent.trim()));
  const sidebarLiveChat = () => page.$$eval('nav a', links => links.map(link => link.textContent.trim()).find(text => text.startsWith('Live Chat')));
  const composer = () => page.$('form textarea');
  const clickButton = text => page.evaluate(label => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === label).click(), text);
  const announced = () => page.$eval('[aria-label="Conversation"] p[role="status"].sr-only', node => node.textContent);
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const pushEvent = event => page.evaluate(frame => window.__liveChatSockets.at(-1).onmessage?.({ data: JSON.stringify(frame) }), event);

  console.log('Desktop: open from ?c=, divided blocks, read marking.');
  await page.setViewport({ width: 1440, height: 1000 });
  await seed();
  await open('/live-chat?c=c1');
  await page.waitForFunction(() => document.querySelectorAll('#live-chat-messages li').length > 0);
  assert.deepEqual(await blockHeaders(), ['Chikondi Banda08:20', 'You08:25', 'Chikondi Banda08:27'], 'blocks group one sender within five minutes');
  assert.equal((await threadBodies()).length, 5, 'newest page only');
  assert.ok((await threadBodies())[1].includes('\nBatch reference'), 'line breaks are kept');
  assert.equal(await page.$eval('#live-chat-messages section h3', node => node.textContent.trim()), 'Today');
  assert.equal(await page.$$eval('#live-chat-messages li[data-own="true"]', nodes => nodes.length), 1);
  assert.equal(await page.$eval('#live-chat-messages li[data-own="true"]', node => getComputedStyle(node).justifyContent), 'flex-end', 'own blocks sit on the right');
  const shapes = await page.$$eval('#live-chat-messages li, #live-chat-messages li > div', nodes => nodes.map(node => { const style = getComputedStyle(node); return [style.borderTopLeftRadius, style.backgroundColor]; }));
  assert.ok(shapes.every(([radius, bg]) => radius === '0px' && (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent')), 'no rounded or filled bubbles');
  assert.ok(await page.$eval('#live-chat-messages', node => node.scrollTop + node.clientHeight >= node.scrollHeight - 2), 'opens at the newest message');
  await page.waitForFunction(() => !document.querySelector('#live-chat-conversations .sr-only'));
  const read = workerRequests.find(entry => entry.path === '/conversations/c1/read');
  assert.deepEqual(read?.body, { messageId: 'm7' }, 'marks read up to the newest message');
  assert.equal(workerRequests.filter(entry => entry.path === '/conversations/c1/read').length, 1, 'marks once');
  assert.equal(await sidebarLiveChat(), 'Live Chat', 'sidebar badge clears');
  assert.equal(await page.$eval('#live-chat-conversations button[aria-current="true"] span span span', node => getComputedStyle(node).fontWeight), '400', 'row no longer bold');
  assert.equal(await page.$eval('textarea', node => node.tagName), 'TEXTAREA');
  assert.ok(await page.$eval('form textarea', node => node.classList.contains('input')), 'composer uses the shared text area control class');
  assert.equal(await page.$('[role="log"]'), null, 'no implicit log region');
  assert.equal(await announced(), '', 'the first load is not announced');
  await page.screenshot({ path: `${output}/live-chat-thread-desktop.png` });

  console.log('Paging: older messages load above and keep the place.');
  await clickButton('Load older messages');
  await page.waitForFunction(() => document.querySelectorAll('#live-chat-messages section').length === 2);
  const dayLabels = await page.$$eval('#live-chat-messages section h3', nodes => nodes.map(node => node.textContent.trim()));
  assert.match(dayLabels[0], /^\d{2}-\d{2}-\d{4}$/, 'older day shows DD-MM-YYYY');
  assert.equal(dayLabels[1], 'Today');
  assert.equal((await threadBodies()).length, 7);
  assert.ok(await page.evaluate(() => ![...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Load older messages')), 'no more pages');
  assert.ok(workerRequests.some(entry => entry.path === '/conversations/c1/messages' && entry.search === '?before=m3'), 'pages with the cursor');
  assert.equal(await announced(), '', 'older pages are not announced');

  console.log('Send: Enter posts with a clientMessageId and clears the text.');
  await (await composer()).type('Payout batch reconciled. All three drivers are paid.');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('form textarea').value === '');
  const post = workerRequests.filter(entry => entry.method === 'POST' && entry.path === '/conversations/c1/messages').at(-1);
  assert.equal(post.body.body, 'Payout batch reconciled. All three drivers are paid.');
  assert.match(post.body.clientMessageId, /^[0-9a-f-]{36}$/);
  await page.waitForFunction(() => [...document.querySelectorAll('#live-chat-messages li p')].some(node => node.textContent === 'Payout batch reconciled. All three drivers are paid.'));
  await page.waitForFunction(() => document.querySelector('#live-chat-conversations > li:nth-child(1)').textContent.includes('You: Payout batch reconciled'));

  console.log('Send failure: snackbar, text kept, retry reuses the id.');
  postStatus = 500;
  await (await composer()).type('Please confirm the PB-2611 totals.');
  await clickButton('Send');
  await page.waitForSelector('[data-action-snackbar="error"]');
  const snackbar = await page.$eval('[data-action-snackbar="error"]', node => node.textContent);
  assert.ok(snackbar.includes('Message not sent'));
  assert.ok(snackbar.includes('The message could not be saved. Try again.'), 'shows the admin-safe Worker message from the contract');
  assert.equal(await page.$eval('form textarea', node => node.value), 'Please confirm the PB-2611 totals.', 'typed text is kept');
  await page.screenshot({ path: `${output}/live-chat-thread-desktop-send-error.png` });
  const failedId = workerRequests.filter(entry => entry.method === 'POST' && entry.path === '/conversations/c1/messages').at(-1).body.clientMessageId;
  postStatus = 201;
  await clickButton('Send');
  await page.waitForFunction(() => document.querySelector('form textarea').value === '');
  const retried = workerRequests.filter(entry => entry.method === 'POST' && entry.path === '/conversations/c1/messages').at(-1);
  assert.equal(retried.body.clientMessageId, failedId, 'retry of the same text keeps the clientMessageId');

  console.log('Send: text typed while sending is kept.');
  postDelay = 1000;
  await (await composer()).type('Batch closed');
  await page.keyboard.press('Enter');
  await page.waitForSelector('form button[type="submit"][disabled]');
  await (await composer()).type(' and archived');
  await page.waitForFunction(() => [...document.querySelectorAll('#live-chat-messages li p')].some(node => node.textContent === 'Batch closed'));
  await page.waitForFunction(() => !document.querySelector('form button[type="submit"]').textContent.includes('Sending'));
  assert.equal(await page.$eval('form textarea', node => node.value), 'Batch closed and archived', 'edits made during the send stay');
  postDelay = 0;
  for (let index = 0; index < 'Batch closed and archived'.length; index += 1) await page.keyboard.press('Backspace');
  assert.equal(await page.$eval('form textarea', node => node.value), '');

  console.log('Realtime: a message from another admin appears without a reload.');
  const incoming = message('m8', 'c1', 'a1', 'Totals confirmed, thank you.', new Date().toISOString());
  threads.c1.push(incoming);
  unread.c1 = 1;
  const readsBefore = workerRequests.filter(entry => entry.path === '/conversations/c1/read').length;
  await pushEvent({ type: 'message.created', message: incoming });
  await page.waitForFunction(() => [...document.querySelectorAll('#live-chat-messages li p')].some(node => node.textContent === 'Totals confirmed, thank you.'));
  await page.waitForFunction(() => document.querySelector('#live-chat-conversations > li:nth-child(1)').textContent.includes('Totals confirmed'));
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.ok(workerRequests.filter(entry => entry.path === '/conversations/c1/read').length > readsBefore, 'the new message is marked read while open');
  assert.equal(workerRequests.filter(entry => entry.path === '/conversations/c1/read').at(-1).body.messageId, 'm8');
  assert.equal(await sidebarLiveChat(), 'Live Chat');
  assert.equal(await announced(), 'Chikondi Banda: Totals confirmed, thank you.', 'a new incoming message is announced');
  await pushEvent({ type: 'message.created', message: incoming });
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.equal(await page.$$eval('#live-chat-messages li p', nodes => nodes.filter(node => node.textContent === 'Totals confirmed, thank you.').length), 1, 'a repeated event is not shown twice');

  console.log('Picker: existing conversation opens, a new one is created.');
  await clickButton('New conversation');
  await page.waitForSelector('[role="dialog"] [aria-label="Admin to message"]');
  await page.click('[role="dialog"] [aria-label="Admin to message"]');
  await page.waitForSelector('[role="dialog"] [role="option"]');
  const optionNames = await page.$$eval('[role="dialog"] [role="option"] span:first-child', nodes => nodes.map(node => node.textContent.trim()));
  assert.deepEqual(optionNames, ['Chikondi Banda', 'Thoko Phiri', 'Tiwonge Nyirenda'], 'directory without the current admin, sorted');
  await page.screenshot({ path: `${output}/live-chat-picker-desktop.png` });
  await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] [role="option"]')].find(node => node.textContent.includes('Thoko Phiri')).click());
  await page.waitForFunction(() => document.querySelector('[role="dialog"]').textContent.includes('You already have a conversation'));
  await clickButton('Open conversation');
  await page.waitForFunction(() => location.search === '?c=c2');
  assert.ok(!workerRequests.some(entry => entry.path === '/conversations/direct'), 'existing conversation opened without a POST');
  await page.waitForFunction(() => [...document.querySelectorAll('#live-chat-messages li p')].some(node => node.textContent.includes('driver has been reactivated')));

  await clickButton('New conversation');
  await page.waitForSelector('[role="dialog"] [aria-label="Admin to message"]');
  await page.click('[role="dialog"] [aria-label="Admin to message"]');
  await page.type('[role="dialog"] input[aria-label="Search admins"]', 'tiw');
  assert.equal(await page.$$eval('[role="dialog"] [role="option"]', nodes => nodes.length), 1, 'search filters admins');
  await page.click('[role="dialog"] [role="option"]');
  await clickButton('Start conversation');
  await page.waitForFunction(() => location.search === '?c=c7');
  assert.deepEqual(workerRequests.find(entry => entry.path === '/conversations/direct')?.body, { adminId: 'a5' });
  await page.waitForFunction(() => document.querySelector('[aria-label="Conversation"]').textContent.includes('No messages yet'));
  assert.equal(await page.$eval('[aria-label="Conversation"] h2', node => node.textContent.trim()), 'Tiwonge Nyirenda');
  await page.screenshot({ path: `${output}/live-chat-thread-desktop-new.png` });

  console.log('Dark theme screenshot.');
  threads = baseThreads();
  unread = { c1: 0, c2: 0 };
  extraConversations = [];
  await seed('dark');
  await open('/live-chat?c=c1');
  await page.waitForFunction(() => document.querySelectorAll('#live-chat-messages li').length > 0);
  await page.screenshot({ path: `${output}/live-chat-thread-desktop-dark.png` });

  console.log('Realtime during "Load older": both the older page and the new message stay.');
  olderDelay = 1500;
  await clickButton('Load older messages');
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Loading…'));
  const during = message('m10', 'c1', 'a1', 'Sent while older messages were loading.', new Date().toISOString());
  threads.c1.push(during);
  await pushEvent({ type: 'message.created', message: during });
  await page.waitForFunction(() => document.querySelectorAll('#live-chat-messages section').length === 2, { timeout: 10000 });
  await page.waitForFunction(() => [...document.querySelectorAll('#live-chat-messages li p')].some(node => node.textContent === 'Sent while older messages were loading.'), { timeout: 10000 });
  assert.equal((await threadBodies()).length, 8, 'older page and new message both shown');
  assert.equal(workerRequests.filter(entry => entry.search === '?before=m3').length >= 1, true);
  olderDelay = 0;

  console.log('Socket down: the open thread polls and still updates.');
  blockSockets = true;
  await seed();
  await open('/live-chat?c=c1');
  await page.waitForFunction(() => document.querySelectorAll('#live-chat-messages li').length > 0);
  threads.c1.push(message('m9', 'c1', 'a1', 'Arrived while the socket was down.', new Date().toISOString()));
  await page.waitForFunction(() => [...document.querySelectorAll('#live-chat-messages li p')].some(node => node.textContent === 'Arrived while the socket was down.'), { timeout: 25000 });
  blockSockets = false;

  console.log('Mobile: thread with composer in view, picker, no overflow.');
  threads = baseThreads();
  await seed();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await open('/live-chat?c=c1');
  await page.waitForFunction(() => document.querySelectorAll('#live-chat-messages li').length > 0);
  assert.equal(await page.$eval('#live-chat-conversations', node => node.getClientRects().length), 0, 'list hidden while a conversation is open');
  assert.ok(await page.$eval('form textarea', node => node.getBoundingClientRect().bottom <= innerHeight), 'composer visible without scrolling the page');
  assert.ok(await noOverflow(), 'no horizontal overflow on the thread');
  await page.screenshot({ path: `${output}/live-chat-thread-mobile.png` });
  await clickButton('New conversation');
  await page.waitForSelector('[role="dialog"] [aria-label="Admin to message"]');
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.ok(await noOverflow());
  await page.screenshot({ path: `${output}/live-chat-picker-mobile.png` });

  assert.deepEqual(apiWrites, [], 'no API writes other than the chat session');
  assert.deepEqual(errors, []);
  console.log(`PASS: thread blocks, paging, read marking and badge, send with clientMessageId, failure snackbar and idempotent retry, realtime and polling updates, picker existing/new, mobile. Screenshots: ${output}`);
} finally { await browser.close(); }
