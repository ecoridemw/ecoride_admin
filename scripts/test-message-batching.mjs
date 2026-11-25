import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const baseUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3039';
const browser = await puppeteer.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const errors = [], attempts = [], queued = new Map();
  let riderCount = 669, driverCount = 0, failSecond = true;
  page.on('pageerror', error => errors.push(error.message));
  const user = { id: 'qa', email: 'qa@example.test', role: 'admin', accountContext: 'admin', adminRole: 'super_admin', adminRoles: ['super_admin'] };
  await page.evaluateOnNewDocument(user => {
    localStorage.setItem('ecoride_admin_token', 'qa-token');
    localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
    localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z');
    localStorage.setItem('ecoride_admin_user', JSON.stringify(user));
  }, user);
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) {
      let body = [], status = 200;
      if (request.method() !== 'GET') {
        if (!url.pathname.endsWith('/messages/campaigns')) return request.abort();
        const data = JSON.parse(request.postData());
        attempts.push(data);
        if (failSecond && attempts.length === 2) {
          status = 503;
          body = { error: 'Message delivery is temporarily unavailable.' };
        } else {
          queued.set(data.clientRequestId, data);
          body = { ...data, id: data.clientRequestId, status: 'queued', recipientCount: data.recipients.length };
        }
      } else if (url.pathname.endsWith('/admin/me')) body = user;
      else if (url.pathname.endsWith('/admin/messages')) body = { items: [], returned: 0, offset: 0, limit: 200 };
      else if (url.pathname.endsWith('/messages/campaigns')) body = { items: [], total: queued.size, page: 1, pageSize: 50 };
      else if (url.pathname.endsWith('/messages/recipients')) {
        const audience = url.searchParams.get('audience');
        const total = audience === 'rider' ? riderCount : driverCount;
        const pageSize = Number(url.searchParams.get('pageSize'));
        const pageNumber = Number(url.searchParams.get('page'));
        const all = Array.from({ length: total }, (_, i) => ({ userId: `${audience}-${i}`, entityId: `${audience}-${i}`, audience, fullName: `Fixture ${audience} ${String(i).padStart(4, '0')}`, isActive: true, hasPushDevice: true }));
        const filtered = all.filter(item => item.fullName.toLowerCase().includes((url.searchParams.get('search') ?? '').toLowerCase()));
        body = { items: filtered.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), total: filtered.length, page: pageNumber, pageSize };
      } else if (url.pathname.endsWith('/messages/routes')) body = { rider: [], driver: [] };
      else if (url.pathname.endsWith('/africas-talking-balance')) body = { balance: 'MWK 100', status: 'active', isLive: true };
      else if (url.pathname.includes('summary')) body = {};
      return request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.pathname.startsWith('/hubs')) return request.abort();
    return request.continue();
  });
  const click = async text => {
    await page.waitForFunction(text => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === text && !button.disabled), {}, text);
    await page.evaluate(text => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === text).click(), text);
  };
  const selectAll = async count => {
    await page.waitForFunction(count => [...document.querySelectorAll('label')].some(label => label.textContent.trim() === `Select all (${count})`), {}, count);
    await page.evaluate(count => [...document.querySelectorAll('label')].find(label => label.textContent.trim() === `Select all (${count})`).querySelector('input').click(), count);
    await page.waitForFunction(count => document.querySelector('[role="dialog"]')?.textContent.includes(`${count} selected`), {}, count);
  };
  const open = async () => {
    await page.goto(`${baseUrl}/messages/marketing`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Skip guide')?.click());
    await click('Compose Message');
  };
  const compose = async () => {
    await page.type('input[placeholder="Important update"]', 'Batch test');
    await page.type('textarea[placeholder="Write the message recipients should receive..."]', 'Hello {FirstName}');
  };
  await open();
  await click('Riders');
  await selectAll(669);
  await compose();
  await click('HTTPS URL');
  await page.type('input[type="url"]', 'https://example.test/news');
  await page.screenshot({ path: '/tmp/ecoride-message-batching-desktop.png', fullPage: true });
  await click('Review Message');
  assert.ok(await page.$eval('[role="dialog"]', node => node.textContent.includes('669 recipients will be queued in 2 batches')));
  await click('Send Message Now');
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('1 of 2 batches queued.'));
  await click('Retry Remaining Batches');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.deepEqual(attempts.map(item => item.recipients.length), [500, 169, 169]);
  assert.equal(attempts[1].clientRequestId, attempts[2].clientRequestId);
  assert.notEqual(attempts[0].clientRequestId, attempts[1].clientRequestId);
  assert.equal(new Set([...queued.values()].flatMap(batch => batch.recipients.map(recipient => recipient.userId))).size, 669);
  for (const batch of queued.values()) {
    assert.equal(batch.title, 'Batch test');
    assert.equal(batch.body, 'Hello {FirstName}');
    assert.equal(batch.riderExternalUrl, 'https://example.test/news');
    assert.deepEqual(batch.channels, ['push']);
  }
  attempts.length = 0; queued.clear(); failSecond = false; driverCount = 1001;
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await open();
  await selectAll(1001);
  await compose();
  await page.screenshot({ path: '/tmp/ecoride-message-batching-mobile.png', fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await click('Review Message');
  await click('Send Message Now');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.deepEqual(attempts.map(item => item.recipients.length), [500, 500, 1]);
  assert.equal(new Set(attempts.flatMap(batch => batch.recipients.map(recipient => recipient.userId))).size, 1001);
  attempts.length = 0; queued.clear(); driverCount = 500; riderCount = 169;
  await open();
  await selectAll(500);
  await click('Riders');
  await page.waitForFunction(() => [...document.querySelectorAll('label')].some(label => label.textContent.trim() === 'Select all (169)'));
  await page.evaluate(() => [...document.querySelectorAll('label')].find(label => label.textContent.trim() === 'Select all (169)').querySelector('input').click());
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('669 selected'));
  await compose();
  await click('HTTPS URL');
  await page.type('input[type="url"]', 'https://example.test/riders');
  await click('Review Message');
  await click('Send Message Now');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.deepEqual(attempts.map(item => item.recipients.length), [500, 169]);
  assert.equal(attempts[0].riderExternalUrl, undefined);
  assert.equal(attempts[1].riderExternalUrl, 'https://example.test/riders');
  assert.deepEqual(errors, []);
  console.log('PASS: 669 recipients, partial failure and safe retry, 1001 recipients, mixed audiences and destinations, desktop/mobile. All sends intercepted.');
} finally { await browser.close(); }
