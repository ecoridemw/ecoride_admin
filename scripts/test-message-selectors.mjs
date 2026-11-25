import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer';

const baseUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3030';
const output = process.env.ECORIDE_QA_OUTPUT ?? '/tmp/ecoride-message-selectors-qa';
await mkdir(output, { recursive: true });
const browser = await puppeteer.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  const writes = [];
  const recipientQueries = [];
  page.on('pageerror', error => errors.push(error.message));
  const user = { id: 'qa', email: 'qa@example.test', role: 'admin', accountContext: 'admin', adminRole: 'super_admin', adminRoles: ['super_admin'] };
  await page.evaluateOnNewDocument(u => {
    localStorage.setItem('ecoride_admin_token', 'qa-token');
    localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
    localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z');
    localStorage.setItem('ecoride_admin_user', JSON.stringify(u));
  }, user);
  const message = (id, type, author, read) => ({ messageId: id, type, severity: 'info', title: `Fixture ${id}`, message: 'Test message', createdAt: '2026-10-01T10:00:00Z', postedByName: author, recipientCount: 1, readCount: read ? 1 : 0, readByOtherAdminsCount: 0, isReadByMe: read, metadata: {} });
  let items = [message('one', 'notification', 'System', false), message('two', 'api_error', 'Admin', false), message('three', 'notification', 'Admin', true)];
  let campaignTotal = 73;
  let campaignError = false;
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) {
      if (request.method() !== 'GET') { writes.push(url.pathname); return request.abort(); }
      let body = [];
      let status = 200;
      if (url.pathname.endsWith('/admin/me')) body = user;
      else if (url.pathname.endsWith('/admin/messages')) body = { items, returned: items.length, offset: 0, limit: 200 };
      else if (url.pathname.endsWith('/messages/campaigns')) { body = { items: [], total: campaignTotal, page: 1, pageSize: 50 }; if (campaignError) status = 503; }
      else if (url.pathname.endsWith('/messages/recipients')) { recipientQueries.push(Object.fromEntries(url.searchParams)); body = { items: [], total: 0, page: 1, pageSize: 50 }; }
      else if (url.pathname.endsWith('/africas-talking-balance')) body = { balance: 'MWK 4,450.82', status: 'active', isLive: true };
      else if (url.pathname.includes('summary')) body = {};
      return request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (url.pathname.startsWith('/hubs') || !['localhost', '127.0.0.1'].includes(url.hostname)) return request.abort();
    return request.continue();
  });
  const tabs = label => `[role="tablist"][aria-label="${label}"]`;
  const clickTab = async (label, text) => {
    await page.evaluate((selector, name) => [...document.querySelectorAll(`${selector} [role="tab"]`)].find(button => button.textContent.trim().startsWith(name))?.click(), tabs(label), text);
  };
  const folderCounts = label => page.$$eval(`${tabs(label)} [role="tab"]`, buttons => buttons.map(button => button.textContent.trim()));
  const systemFolders = 'Message folders';
  const marketingFolders = 'Marketing message folders';
  const openPage = async (path, folders) => {
    await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Skip guide')?.click());
    await page.waitForSelector(tabs(folders));
  };
  const openSystem = () => openPage('/messages/system', systemFolders);
  const openMarketing = () => openPage('/messages/marketing', marketingFolders);
  const openCompose = async () => {
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Compose Message')?.click());
    await page.waitForSelector(tabs('Message recipients'));
  };
  const hasCompose = () => page.evaluate(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Compose Message'));
  await page.setViewport({ width: 1440, height: 1000 });
  await openSystem();
  console.log('Checking System Messages inbox filters and badge.');
  assert.deepEqual(await folderCounts(systemFolders), ['Inbox3']);
  assert.equal(await hasCompose(), false, 'Compose Message is Marketing-only');
  assert.equal(await page.$$eval('#table-admin-messages tbody tr[class*="cursor-pointer"]', nodes => nodes.length), 3);
  for (const [filter, expected] of [['Unread', 2], ['System', 1], ['API Errors', 1], ['All', 3]]) {
    await clickTab('Message filters', filter);
    await page.waitForFunction(count => document.querySelectorAll('#table-admin-messages tbody tr[class*="cursor-pointer"]').length === count, {}, expected);
    assert.deepEqual(await folderCounts(systemFolders), ['Inbox3'], 'folder total does not depend on the active filter');
  }
  await page.screenshot({ path: `${output}/inbox-desktop.png`, fullPage: true });
  console.log('Checking Marketing Messages sent badge and compose.');
  await openMarketing();
  assert.deepEqual(await folderCounts(marketingFolders), ['Sent73'], 'Sent badge uses total, not the first page length');
  await page.screenshot({ path: `${output}/sent-desktop.png`, fullPage: true });
  await openCompose();
  await clickTab('Message recipients', 'Riders');
  await page.waitForSelector('input[placeholder="Search riders by name, phone, or email"]');
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('No recipients match this search.'));
  assert.ok(recipientQueries.some(query => query.audience === 'rider' && query.page === '1'));
  await page.focus(`${tabs('Message recipients')} [aria-selected="true"]`);
  await page.keyboard.press('Home');
  await page.waitForSelector('input[placeholder="Search drivers by name, phone, or email"]');
  await page.screenshot({ path: `${output}/compose-desktop.png`, fullPage: true });
  await page.keyboard.press('Escape');
  console.log('Checking mobile message controls.');
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await openMarketing();
  await openCompose();
  await page.waitForFunction(() => { const panel = document.querySelector('[role="dialog"]'); return panel && getComputedStyle(panel).transform === 'none'; });
  await page.screenshot({ path: `${output}/compose-mobile.png`, fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no mobile page overflow on Marketing Messages');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  await page.screenshot({ path: `${output}/sent-mobile.png`, fullPage: true });
  await openSystem();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no mobile page overflow on System Messages');
  await page.screenshot({ path: `${output}/inbox-mobile.png`, fullPage: true });
  console.log('Checking zero and unavailable badges.');
  items = [];
  campaignTotal = 0;
  await openSystem();
  assert.deepEqual(await folderCounts(systemFolders), ['Inbox0'], 'measured zero inbox count is shown');
  await openMarketing();
  assert.deepEqual(await folderCounts(marketingFolders), ['Sent0'], 'measured zero sent count is shown');
  campaignError = true;
  await openMarketing();
  await page.waitForFunction(selector => [...document.querySelectorAll(`${selector} [role="tab"]`)].some(tab => tab.textContent.trim() === 'Sent'), {}, tabs(marketingFolders));
  assert.deepEqual(await folderCounts(marketingFolders), ['Sent'], 'failed totals are not displayed as zero');
  assert.deepEqual(writes, [], 'no messages or other production mutations are sent');
  assert.deepEqual(errors, []);
  console.log(`PASS: System Messages filters and inbox badge, Marketing Messages sent badge, compose and recipient switching, zero/error badges, desktop/mobile screenshots: ${output}`);
} finally { await browser.close(); }
