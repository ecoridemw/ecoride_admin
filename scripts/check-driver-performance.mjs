import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-performance-qa-'));
const html = `<html><body><div id="root" style="padding:20px"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {DriverPerformanceCards} from '/src/components/driver-performance-cards.tsx';import '/src/index.css';
const h=React.createElement;const root=createRoot(document.getElementById('root'));
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
window.showDriver=(id)=>root.render(h(QueryClientProvider,{client},h(DriverPerformanceCards,{key:id,driverId:id})));
window.showDriver('driver-1');
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  envDir: temporary,
  cacheDir: path.join(temporary, 'cache'),
  plugins: [
    react(),
    {
      name: 'performance-fixture',
      configureServer(server) {
        server.middlewares.use('/__performance_check', async (req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml('/__performance_check', html));
        });
      },
    },
  ],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  resolve: { alias: { '@': path.join(root, 'src') } },
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('ecoride_admin_token', 'fixture');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3600000).toISOString());
  });
  let failWeek = true;
  const requests = [];
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== new URL(base).origin) return void request.abort();
    if (!url.pathname.startsWith('/api/')) return void request.continue();
    const period = url.searchParams.get('period');
    requests.push(url.pathname + '?' + url.searchParams);
    const reply = (body, status = 200) =>
      void request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (period === 'week' && failWeek) return reply({ error: 'PRIVATE_DETAIL' }, 503);
    const driverId = url.pathname.split('/').at(-2);
    const n = driverId === 'driver-2' ? 9 : { today: 1, week: 2, month: 3, all: 4 }[period];
    return reply({
      driverId,
      period,
      timezone: 'Africa/Blantyre',
      periodStartUtc: '2026-09-20T22:00:00Z',
      periodEndUtc: '2026-09-21T12:00:00Z',
      earnings: n * 1000,
      completedTrips: n,
      onlineHoursAvailable: period !== 'all',
      relevantCancelledTrips: 2,
      onTimeTrips: 3,
      onTimeEligibleTrips: 4,
      metrics: {
        effectivenessRate: 0.5,
        drivenHours: 2,
        onlineHours: 4,
        acceptanceRate: 0.8,
        cancelRate: 0.5,
        onTimeRate: 0.75,
        driverCancelledCount: 1,
        acceptedCount: 8,
        offeredCount: 10,
      },
    });
  });
  await page.setViewport({ width: 1440, height: 700 });
  await page.goto(base + '__performance_check');
  await page.waitForFunction(() => document.body.innerText.includes('1 completed trips'));
  assert.equal(await page.$$eval('[data-tour="page-metrics"] > div', (cards) => cards.length), 5);
  assert.equal(
    await page.$eval('[data-tour="page-metrics"]', (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
    5,
  );
  assert((await page.content()).includes('2.0 h driven / 4.0 h online'));
  await page.locator('button::-p-text(This week)').click();
  await page.waitForSelector('[role="alert"]');
  assert(!(await page.content()).includes('PRIVATE_DETAIL'));
  assert(!(await page.content()).includes('1 completed trips'));
  failWeek = false;
  await page.locator('button::-p-text(Retry)').click();
  await page.waitForFunction(() => document.body.innerText.includes('2 completed trips'));
  await page.locator('button::-p-text(This month)').click();
  await page.waitForFunction(() => document.body.innerText.includes('3 completed trips'));
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.body.innerText.includes('4 completed trips'));
  assert((await page.content()).includes('online hours unavailable'));
  await page.evaluate(() => window.showDriver('driver-2'));
  await page.waitForFunction(() => document.body.innerText.includes('9 completed trips'));
  assert.equal(await page.$eval('[aria-selected="true"]', (el) => el.textContent), 'Today');
  await page.screenshot({ path: '/tmp/ecoride-driver-performance-desktop.png', fullPage: true });
  await page.setViewport({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: '/tmp/ecoride-driver-performance-mobile.png', fullPage: true });
  assert(requests.some((url) => url.includes('driver-2/performance?period=today')));
  for (const period of ['today', 'week', 'month', 'all'])
    assert(requests.some((url) => url.endsWith('period=' + period)));
  assert.deepEqual(errors, []);
  console.log(
    'PASS: five cards, all reporting periods, metric descriptions, missing online history, failure/retry, driver switching, keyboard tabs and responsive layout.',
  );
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
