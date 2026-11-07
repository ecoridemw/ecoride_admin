import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import ts from 'typescript';
import puppeteer from 'puppeteer';

const root = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const loadTs = async (path) => {
  const source = await readFile(new URL(path, root), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', code)(exports, (name) =>
    name.includes('formatters') ? formatters : name.includes('external-sms-usage') ? smsMath : name === '../../api' ? {} : require(name),
  );
  return exports;
};
const formatters = await loadTs('src/utils/formatters.ts');
const smsMath = await loadTs('src/pages/settings/external-sms-usage.ts');
const { buildExternalBalanceRows } = await loadTs(
  'src/pages/settings/external-balances-data.ts',
);
const now = '2026-10-01T13:00:00Z';
const resend = {
  status: 'live',
  checkedAtUtc: now,
  message: 'Email usage includes sent and received emails.',
  quotas: [
    {
      resource: 'Emails',
      period: 'Current day',
      used: 42,
      limit: 100,
      remaining: 58,
      isUnlimited: false,
      resetsAt: now,
    },
    {
      resource: 'Emails',
      period: 'Current billing period',
      used: 560,
      limit: 3000,
      remaining: 2440,
      isUnlimited: false,
      resetsAt: '2026-11-01T00:00:00Z',
    },
    {
      resource: 'Contacts',
      period: 'Current total',
      used: 0,
      limit: null,
      remaining: null,
      isUnlimited: true,
      resetsAt: null,
    },
  ],
};
const maps = {
  dataStatus: 'partial',
  checkedAtUtc: now,
  issues: [],
  usage: [
    {
      serviceName: 'routes.googleapis.com',
      serviceTitle: 'Routes',
      requests: 123,
      usageStatus: 'live',
    },
  ],
  limits: [
    {
      serviceName: 'routes.googleapis.com',
      serviceTitle: 'Routes',
      metricDisplayName: 'Compute Routes',
      maxLimit: 3000,
      unit: '1/min/{project}',
      duration: 'Per minute',
      dimensions: { region: 'global' },
    },
  ],
};
const sms = {
  isLive: true,
  status: 'active',
  isConfigured: true,
  balance: 'MWK 145,000.50',
  amount: 145000.5,
  currency: 'MWK',
  checkedAt: now,
};
let rows = buildExternalBalanceRows(resend, maps, sms);
assert.equal(
  rows.find((row) => row.id === 'routes.googleapis.com').remaining,
  'Not comparable',
);
assert.match(
  rows.find((row) => row.id === 'routes.googleapis.com').quota,
  /region: global/,
);
assert.equal(rows.find((row) => row.resource === 'Contacts').used, '0');
assert.equal(
  rows.find((row) => row.resource === 'Contacts').remaining,
  'No plan limit',
);
assert.equal(rows[0].id, 'sms', 'SMS wallet is always first');
assert.equal(
  rows.some((row) => row.used === 'Unknown'),
  false,
);
assert.equal(
  rows.some((row) => row.id === 'static-maps-backend.googleapis.com'),
  false,
);
assert.equal(
  buildExternalBalanceRows(undefined, { ...maps, dataStatus: undefined })
    .length,
  1,
);
assert.equal(
  buildExternalBalanceRows(undefined, undefined, { ...sms, status: 'mock' })[0]
    .remaining,
  'Unavailable',
);
assert.equal(
  buildExternalBalanceRows({
    ...resend,
    quotas: [{ ...resend.quotas[0], used: null }],
  }).length,
  1,
);
assert.equal(
  buildExternalBalanceRows(undefined, {
    ...maps,
    usage: [{ ...maps.usage[0], requests: 0 }],
  })[1].used,
  '0',
);
const window = smsMath.smsMonthWindow(new Date('2026-10-04T22:30:00Z'));
assert.equal(window.fromUtc, '2026-09-30T22:00:00.000Z');
assert.equal(window.days, 5);
assert.equal(smsMath.smsMonthWindow(new Date('2026-12-31T22:00:00Z')).fromUtc, '2026-12-31T22:00:00.000Z');
assert.equal(smsMath.smsMonthWindow(new Date('2028-02-29T12:00:00Z')).days, 29);
const usage = { ...window, count: 100, trackingStartedAtUtc: window.fromUtc };
const estimate = smsMath.estimateSmsUsage(usage, { ...sms, amount: 1741.82 });
assert.deepEqual(estimate, { estimatedCost: 2500, averagePerDay: 20, remainingMessages: 69, remainingDays: 3.45, partialMonth: false });
assert.equal(smsMath.estimateSmsUsage({ ...usage, count: 0 }, sms).remainingDays, null);
assert.equal(smsMath.estimateSmsUsage(usage, { ...sms, currency: 'USD' }).remainingMessages, null);
assert.equal(smsMath.estimateSmsUsage(usage, { ...sms, amount: -5 }).remainingMessages, 0);
assert.equal(smsMath.estimateSmsUsage({ ...usage, trackingStartedAtUtc: '2026-10-03T00:00:00Z' }, sms).partialMonth, true);
const smsRow = buildExternalBalanceRows(undefined, undefined, { ...sms, amount: 1741.82 }, usage)[0];
assert.equal(smsRow.used, '100');
assert.match(smsRow.remainingDetail, /69 messages/);
assert.match(smsRow.usageDetail, /2,500/);
assert.equal(buildExternalBalanceRows(undefined, undefined, sms)[0].used, '—');
// Africa's Talking rejects sends at or below zero: warn on the SMS wallet row.
for (const amount of [-29.91, 0]) {
  const emptyRow = buildExternalBalanceRows(undefined, undefined, { ...sms, balance: `MWK ${amount}`, amount }, usage)[0];
  assert.equal(emptyRow.status, 'Wallet empty');
  assert.match(emptyRow.note, /^Wallet empty: Malawi SMS are rejected \(OTPs fall back to Twilio; other SMS fail\)\. Top up Africa's Talking\./);
}
assert.equal(buildExternalBalanceRows(undefined, undefined, sms)[0].status, 'Live');
assert.doesNotMatch(buildExternalBalanceRows(undefined, undefined, sms)[0].note, /Wallet empty/);
assert.doesNotMatch(
  buildExternalBalanceRows(undefined, undefined, { ...sms, status: 'mock', amount: -5 })[0].note,
  /Wallet empty/,
  'only a live balance can prove the wallet is empty',
);
console.log('External balance and month-to-date SMS estimate regressions passed.');

if (!process.env.ECORIDE_QA_URL) process.exit(0);
const output =
  process.env.ECORIDE_QA_OUTPUT ?? '/tmp/ecoride-external-balances-qa';
await mkdir(output, { recursive: true });
const browser = await puppeteer.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const user = {
    id: 'qa',
    email: 'qa@example.test',
    fullName: 'QA Admin',
    role: 'admin',
    accountContext: 'admin',
    adminRole: 'super_admin',
    adminRoles: ['super_admin'],
  };
  await page.evaluateOnNewDocument((u) => {
    localStorage.setItem('ecoride_admin_token', 'qa-token');
    localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
    localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z');
    localStorage.setItem('ecoride_admin_user', JSON.stringify(u));
  }, user);
  let failResend = false;
  let providerRequests = 0;
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) {
      let body = [];
      let status = 200;
      if (url.pathname.endsWith('/admin/me')) body = user;
      else if (url.pathname.endsWith('/external-balances/resend')) {
        providerRequests++;
        body = resend;
        if (failResend) status = 503;
      } else if (url.pathname.endsWith('/google-maps-limits')) {
        providerRequests++;
        body = maps;
      } else if (url.pathname.endsWith('/africas-talking-balance')) {
        providerRequests++;
        body = sms;
      } else if (url.pathname.endsWith('/external-balances/sms-activity')) {
        body = { sends: [{id:'sms-1',sentAtUtc:new Date().toISOString()}],nextCursor:null,trackingStartedAtUtc:'2026-10-01T00:00:00Z' };
      } else if (url.pathname.includes('summary')) body = {};
      return request.respond({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    }
    // No requests, including authentication or SignalR, reach production during this check.
    if (
      url.pathname.startsWith('/hubs') ||
      !['localhost', '127.0.0.1'].includes(url.hostname)
    )
      return request.abort();
    return request.continue();
  });
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${process.env.ECORIDE_QA_URL}/system-configs`, {
    waitUntil: 'networkidle2',
  });
  await page.evaluate(() =>
    Array.from(document.querySelectorAll('button'))
      .find((button) => button.textContent === 'Skip guide')
      ?.click(),
  );
  await page.screenshot({
    path: `${output}/system-configs.png`,
    fullPage: true,
  });
  await page.goto(`${process.env.ECORIDE_QA_URL}/external-balances`, {
    waitUntil: 'networkidle2',
  });
  await page.waitForFunction(() =>
    document.body.innerText.includes('MWK 145,000.50'),
  );
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Skip guide')?.click());
  assert.match(await page.$eval('body', (node) => node.innerText), /2,440/);
  assert.ok(providerRequests >= 3);
  assert.match(
    await page.$eval('tbody tr:first-child', (node) => node.innerText),
    /SMS wallet/,
  );
  assert.doesNotMatch(
    await page.$eval('tbody', (node) => node.innerText),
    /Unknown/,
  );
  await page.screenshot({ path: `${output}/desktop.png`, fullPage: true });
  await page.setViewport({
    width: 390,
    height: 844,
    isMobile: true,
    hasTouch: true,
  });
  await page.waitForFunction(
    () =>
      document.body.innerText.includes('MWK 145,000.50') &&
      !document.body.innerText.includes('Refreshing…'),
  );
  await page.screenshot({ path: `${output}/mobile.png`, fullPage: true });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    'no mobile horizontal overflow',
  );
  failResend = true;
  await page.evaluate(() =>
    Array.from(document.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Refresh balances'))
      ?.click(),
  );
  await page.waitForFunction(() =>
    document.body.innerText.includes('Resend: refresh failed'),
  );
  assert.match(
    await page.$eval('body', (node) => node.innerText),
    /MWK 145,000.50/,
  );
  await page.screenshot({
    path: `${output}/partial-failure.png`,
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    `Desktop, mobile, partial-provider failure and screenshots passed: ${output}`,
  );
} finally {
  await browser.close();
}
