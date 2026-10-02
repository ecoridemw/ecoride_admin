// Isolated rider dashboard contract; every API request is intercepted locally.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-lifecycle-qa-'));
const html = `<html><body><div id="root" style="padding:20px"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import RidersPage from '/src/pages/user-centre/riders-page.tsx';import '/src/index.css';
const h=React.createElement;createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(AuthContext.Provider,{value:{user:{id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(MemoryRouter,null,h(RidersPage)))));
</script></body></html>`;
const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  plugins: [react(), { name: 'lifecycle-fixture', configureServer(server) {
    server.middlewares.use('/__lifecycle_check', async (req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(await server.transformIndexHtml('/__lifecycle_check', html));
    });
  }}],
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
  page.on('pageerror', error => errors.push(error.message));
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('ecoride_admin_token', 'fixture');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3600000).toISOString());
  });
  let mode = 'partial';
  const requests = [];
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin !== new URL(base).origin) return void request.abort();
    if (!url.pathname.startsWith('/api/')) return void request.continue();
    requests.push(url);
    assert.equal(url.pathname, '/api/admin/riders', 'The directory must not issue per-row wallet audit requests');
    const filtered = !!url.searchParams.get('search');
    const body = {
      riders: [
        {id:'mixed',fullName:'Mixed Wallet',totalRides:0,totalAmountSpent:0,isActive:true,totalWalletBalance:1700.25},
        {id:'zero',fullName:'Zero Wallet',totalRides:0,totalAmountSpent:0,isActive:true,totalWalletBalance:0},
        {id:'legacy',fullName:'Legacy Wallet',totalRides:0,totalAmountSpent:0,isActive:true},
      ], totalCount: filtered ? 1 : 82, page: 1, pageSize: 100, totalPages: 1,
      hasNextPage: false, hasPreviousPage: false,
      sessionMetrics: { activityWindowDays: 30, recentlyActiveRiders: 29, activeRiderPercentage: 35.4,
        enabledRiders: 50, androidRiders: 40, iosRiders: 20, otherOrUnknownRiders: 22,
        ...(mode === 'legacy' ? {} : { acquisitionWindowDays: Number(url.searchParams.get('acquisitionWindowDays') ?? 7), acquisitionMode: 'selected_period', acquisitionFromUtc: url.searchParams.get('fromUtc'), acquisitionToUtc: url.searchParams.get('toUtc'), recentlyAcquiredRiders: filtered ? 1 : 10,
          recentAcquisitionPercentage: filtered ? 100 : 12.2 }) },
      ...(mode === 'legacy' ? {} : { lifecycleMetrics: {
        windowDays: 30, currentRiders: 82, recentlyActiveRiders: 29, permanentlyDeletedRiders: 18,
        population: 100, activePercentage: 29, deletedPercentage: 18,
        deletionTrackingStartedAt: '2026-09-21T10:00:00Z', hasFullDeletionWindow: mode === 'full',
      } }),
    };
    void request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(base + '__lifecycle_check');
  await page.waitForSelector('[aria-label="Active accounts"]');
  await page.waitForSelector('#riders-directory tbody tr');
  const balances = await page.$$eval('#riders-directory tbody tr', rows => rows.map(row => row.cells[5].textContent.trim()));
  assert.match(balances[0], /1,700/);
  assert.match(balances[1], /0/);
  assert.equal(balances[2], '—');
  await page.evaluate(() => [...document.querySelectorAll('th button')].find(button => button.textContent.includes('Wallet Balance')).click());
  await page.waitForFunction(() => [...document.querySelectorAll('th[aria-sort="ascending"], th[aria-sort="descending"]')].some(th => th.textContent.includes('Wallet Balance')));
  await new Promise(resolve => setTimeout(resolve, 100));
  assert(requests.some(url => url.searchParams.get('sortBy') === 'wallet_balance'));
  if (process.argv.includes('--wallet-only')) {
    await page.screenshot({path:'/tmp/ecoride-rider-wallet-desktop.png',fullPage:true});
    await page.setViewport({width:390,height:844});
    const mobileBalances=await page.$$eval('#riders-directory tbody tr',rows=>rows.map(row=>row.cells[5].textContent.trim()));
    assert.deepEqual(mobileBalances,balances);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS: rider summary wallet values, zero/unknown distinction, server wallet sorting, no per-row audit requests, desktop/mobile.');
  } else {
  assert.equal(await page.$eval('[aria-label="Active accounts"]', el => el.textContent), '29.0%');
  assert.equal(await page.$eval('[aria-label="Permanently deleted accounts"]', el => el.textContent), '18.0%');
  assert(await page.$eval('[aria-label="Active accounts"]', el => el.classList.contains('text-green-700')));
  assert(await page.$eval('[aria-label="Permanently deleted accounts"]', el => el.classList.contains('text-red-600')));
  assert(await page.evaluate(() => document.body.innerText.includes('12.2%')));
  assert(await page.evaluate(() => document.body.innerText.includes('Partial deletion history')));
  assert(await page.evaluate(() => document.body.innerText.includes('21-09-2026')));
  assert(!(await page.evaluate(() => document.body.innerText.includes('Active Accounts'))));
  await page.screenshot({ path: '/tmp/ecoride-rider-lifecycle-desktop.png', fullPage: true });
  await page.locator('input[placeholder*="Search"]').fill('match');
  await page.waitForFunction(() => document.body.innerText.includes('100.0%'));
  assert.equal(await page.$eval('[aria-label="Active accounts"]', el => el.textContent), '29.0%');
  await page.setViewport({ width: 390, height: 844 });
  await page.screenshot({ path: '/tmp/ecoride-rider-lifecycle-mobile.png', fullPage: true });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  mode = 'full';
  await page.reload();
  await page.waitForSelector('[aria-label="Active accounts"]');
  assert(!(await page.evaluate(() => document.body.innerText.includes('Partial deletion history'))));
  mode = 'legacy';
  await page.reload();
  await page.waitForFunction(() => document.body.innerText.includes('Account lifecycle metrics unavailable'));
  assert.equal(await page.$('[aria-label="Active accounts"]'), null);
  assert(await page.evaluate(() => document.body.innerText.includes('Acquisition metrics unavailable')));
  assert.deepEqual(errors, []);
  console.log('Rider browser checks passed: summary wallet values, zero/unknown distinction, server wallet sorting, no per-row requests, lifecycle metrics and desktop/mobile.');
  }
} finally {
  await browser?.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
