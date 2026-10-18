import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const baseUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3039';
const browser = await puppeteer.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  const errors = [], campaigns = [], showcases = [];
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
      let body = [];
      if (request.method() !== 'GET') {
        const data = JSON.parse(request.postData() || '{}');
        if (url.pathname.endsWith('/messages/campaigns')) { campaigns.push(data); body = { ...data, id: 'campaign', recipientCount: 1 }; }
        else if (url.pathname.endsWith('/marketing-showcase-cards/admin')) { showcases.push(data); body = { ...data, id: 'card' }; }
        else return request.abort();
      } else if (url.pathname.endsWith('/admin/me')) body = user;
      else if (url.pathname.endsWith('/admin/messages')) body = { items: [], returned: 0, offset: 0, limit: 200 };
      else if (url.pathname.endsWith('/messages/campaigns')) body = { items: [], total: 0, page: 1, pageSize: 50 };
      else if (url.pathname.endsWith('/messages/recipients')) body = { items: [{ userId: 'rider', entityId: 'rider', audience: 'rider', fullName: 'Fixture Rider', isActive: true, hasPushDevice: true }], total: 1, page: 1, pageSize: 50 };
      else if (url.pathname.endsWith('/messages/routes')) body = { rider: [{ path: '/update-app', label: 'Update app (open store listing)', group: 'Account', backRoute: '/home' }], driver: [] };
      else if (url.pathname.endsWith('/africas-talking-balance')) body = { balance: 'MWK 100', status: 'active', isLive: true };
      else if (url.pathname.endsWith('/color-options')) body = [{ name: 'infoBlue', value: '#FF2563EB', group: 'ecoride' }, { name: 'infoBlueDark', value: '#FF1E3A8A', group: 'ecoride' }, { name: 'white', value: '#FFFFFFFF', group: 'ecoride' }];
      else if (url.pathname.includes('/metrics')) body = { metrics: { impressions: 0, uniqueViewers: 0, interactions: 0, clickedImpressions: 0, visibleMilliseconds: 0, actionsOpened: 0, actionsFailed: 0, ctrPercent: 0 }, cards: [] };
      else if (url.pathname.includes('summary')) body = {};
      return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.pathname.startsWith('/hubs')) return request.abort();
    return request.continue();
  });
  const click = async text => {
    await page.waitForFunction(text => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === text), {}, text);
    await page.evaluate(text => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === text).click(), text);
  };
  const labelInput = async (label, value) => {
    const input = await page.evaluateHandle(label => [...document.querySelectorAll('label')].find(node => node.textContent.trim().startsWith(label))?.querySelector('input'), label);
    await input.asElement().focus();
    await input.evaluate(node => node.select());
    await page.keyboard.press('Backspace');
    await input.asElement().type(value);
    await input.dispose();
  };
  await page.goto(`${baseUrl}/messages`, { waitUntil: 'networkidle2' });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Skip guide')?.click());
  await click('Compose Message');
  await click('Riders');
  await page.waitForFunction(() => [...document.querySelectorAll('label')].some(label => label.textContent.includes('Fixture Rider')));
  await page.evaluate(() => [...document.querySelectorAll('label')].find(label => label.textContent.includes('Fixture Rider')).querySelector('input').click());
  await page.type('input[placeholder="Important update"]', 'App news');
  await page.type('textarea[placeholder="Write the message recipients should receive..."]', 'Read about the latest features.');
  await click('HTTPS URL');
  await page.type('input[type="url"]', 'http://example.test');
  assert.equal(await page.$eval('input[type="url"]', input => input.getAttribute('aria-invalid')), 'true');
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Review Message').disabled));
  await labelInput('Rider HTTPS URL', 'https://example.test/offer');
  assert.equal(await page.$eval('input[type="url"]', input => input.value), 'https://example.test/offer');
  assert.equal(await page.$eval('input[type="url"]', input => input.getAttribute('aria-invalid')), 'false');
  await page.screenshot({ path: '/tmp/ecoride-message-url.png', fullPage: true });
  await click('Rider app route');
  await click('App home (default)');
  await page.waitForFunction(() => [...document.querySelectorAll('[role="option"], button')].some(node => node.textContent.includes('Update app (open store listing)')));
  await page.evaluate(() => [...document.querySelectorAll('[role="option"], button')].find(node => node.textContent.includes('Update app (open store listing)')).click());
  await click('Review Message');
  assert.ok(await page.$eval('[role="dialog"]', node => node.textContent.includes('Update app (open store listing)')));
  await click('Send Message Now');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.equal(campaigns[0].riderContextRoute, '/update-app');
  assert.equal(campaigns[0].riderExternalUrl, undefined);
  await click('Compose Message');
  await click('Riders');
  await page.waitForFunction(() => [...document.querySelectorAll('label')].some(label => label.textContent.includes('Fixture Rider')));
  await page.evaluate(() => [...document.querySelectorAll('label')].find(label => label.textContent.includes('Fixture Rider')).querySelector('input').click());
  await page.type('input[placeholder="Important update"]', 'Offer');
  await page.type('textarea[placeholder="Write the message recipients should receive..."]', 'Visit our website.');
  await click('HTTPS URL');
  await page.type('input[type="url"]', 'https://example.test/offer');
  await click('Review Message');
  await click('Send Message Now');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.equal(campaigns[1].riderExternalUrl, 'https://example.test/offer');
  assert.equal(campaigns[1].riderContextRoute, undefined);
  await page.goto(`${baseUrl}/marketing-showcases`, { waitUntil: 'networkidle2' });
  await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Skip guide')?.click());
  await click('New showcase');
  await labelInput('Max App Version', '1.0.48.90');
  await page.screenshot({ path: '/tmp/ecoride-showcase-version.png', fullPage: true });
  await click('Save Draft');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ecoride_draft_create_marketing_showcase')).form.maxAppVersion), '1.0.48.90');
  await click('Save showcase');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.equal(showcases[0].maxAppVersion, '1.0.48.90');
  assert.deepEqual(errors, []);
  console.log('PASS: inclusive-version form/draft payload, URL validation, route/URL toggle, update action, review and intercepted campaign payloads. No live API writes.');
} finally { await browser.close(); }
