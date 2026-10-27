// Focused production-page fixture. All API traffic is intercepted; no live users are changed.
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
await mkdir(path.join(root, '.tmp'), { recursive: true });
const fixture = await mkdtemp(path.join(root, '.tmp/relations-'));
const output = await mkdtemp(path.join(tmpdir(), 'ecoride-relations-captures-'));
await writeFile(path.join(fixture, 'index.html'), '<html><div id="root"></div><script type="module" src="./entry.tsx"></script></html>');
await writeFile(path.join(fixture, 'entry.tsx'), `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import RelationsPage from '/src/pages/user-centre/relations-page';
import '/src/index.css';
const params=new URLSearchParams(location.search);
document.documentElement.classList.toggle('dark',params.get('dark')==='true');
const user={id:'qa',role:'admin',accountContext:'admin',adminRole:'admin',adminRoles:['admin']};
localStorage.setItem('ecoride_admin_token','qa-token');
localStorage.setItem('ecoride_admin_expires_at','2099-01-01T00:00:00Z');
localStorage.setItem('ecoride_admin_user',JSON.stringify(user));
const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
window.fixtureClient=client;
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><RelationsPage/></BrowserRouter></QueryClientProvider>);
`);

const source = await readFile(path.join(root, 'src/app.tsx'), 'utf8');
const ast = ts.createSourceFile('app.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let guardedRoute = false;
function visit(node) {
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'Route') {
    const route = node.attributes.properties.find(p => ts.isJsxAttribute(p) && p.name.getText(ast) === 'path');
    if (route?.initializer?.text === 'relations') guardedRoute = node.getText(ast).includes('<AdminTierRoute>') && node.getText(ast).includes('<RelationsPage');
  }
  ts.forEachChild(node, visit);
}
visit(ast);
assert.ok(guardedRoute, 'Relations uses the production admin-tier route guard');
assert.match(source, /function AdminTierRoute[\s\S]*?hasAnyAdminTier\(user, \['admin', 'super_admin'\]\)/);
assert.match(await readFile(path.join(root, 'src/components/layout.tsx'), 'utf8'), /isAdminTier\s*&&\s*<SidebarNavLink\s+to="\/relations"/);

const makeRow = (id, status = 'active') => ({ id, status, createdAt: '2026-10-14T10:00:00Z', riderId: `rider-${id}`,
  riderName: `Rider ${id}`, riderPhone: '+265991234567', riderEmail: `${id}@rider.test`, driverId: 'driver-1',
  driverName: 'Chikondi Phiri', driverPhone: '+265881234567', driverEmail: 'driver@example.test' });
let rows = [], getFails = false, mutationFails = false, delayMutation = false, releaseMutation;
const mutations = [], queries = [], errors = [];
let checks = 0;
const server = await createServer({ root, server: { port: 0, host: '127.0.0.1', proxy: {} } });
let browser;
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', async request => {
    const url = new URL(request.url());
    if (url.pathname.includes('/admin/relations/')) {
      if (request.method() === 'GET') {
        queries.push(url.searchParams);
        if (getFails) return request.respond({ status: 500, contentType: 'application/json', body: '{}' });
        const search = (url.searchParams.get('search') ?? '').toLowerCase();
        const matching = rows.filter(r => Object.values(r).some(v => String(v).toLowerCase().includes(search)));
        const status = url.searchParams.get('status') ?? 'all';
        const filtered = matching.filter(r => status === 'all' || r.status === status);
        const pageNumber = Number(url.searchParams.get('page') ?? 1), pageSize = Number(url.searchParams.get('pageSize') ?? 20);
        return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({
          items: filtered.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), totalCount: filtered.length,
          page: pageNumber, pageSize, totalPages: Math.ceil(filtered.length / pageSize),
          activeCount: matching.filter(r => r.status === 'active').length, pendingCount: matching.filter(r => r.status === 'pending').length,
        }) });
      }
      mutations.push({ method: request.method(), path: url.pathname });
      if (delayMutation) await new Promise(resolve => { releaseMutation = resolve; });
      if (mutationFails) return request.respond({ status: 409, contentType: 'application/json', body: '{"error":"Already accepted"}' });
      const id = url.pathname.endsWith('/cancel') ? url.pathname.split('/').at(-2) : url.pathname.split('/').at(-1);
      rows = rows.filter(r => r.id !== id);
      return request.respond({ status: 204, body: '' });
    }
    if (!url.href.startsWith(base) && !url.href.startsWith('data:')) return request.abort();
    return request.continue();
  });
  const open = async (query = '') => {
    await page.goto(`${base}/${path.relative(root, fixture)}/index.html?${query}`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('input[aria-label="Search relations"]');
  };
  const clickText = async (text, scope = 'body') => {
    await page.waitForFunction((scope, text) => [...document.querySelectorAll(`${scope} button`)].some(b => b.textContent.trim() === text), {}, scope, text);
    await page.evaluate((scope, text) => [...document.querySelectorAll(`${scope} button`)].find(b => b.textContent.trim() === text).click(), scope, text);
  };
  const act = async (id, action) => {
    const selector = `[aria-label="Actions for Rider ${id} and Chikondi Phiri"]`;
    await page.$$eval(selector, buttons => buttons.find(b => b.getClientRects().length)?.click());
    await clickText(action, '[role="menu"]');
    await page.waitForSelector('[role="dialog"]');
  };

  for (const dark of [false, true]) for (const width of [1440, 390]) {
    rows = [makeRow('active'), makeRow('pending', 'pending')];
    await page.setViewport({ width, height: 960, deviceScaleFactor: 1 });
    await open(`dark=${dark}`);
    assert.equal(await page.$eval('h1', h => h.textContent), 'Relations');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal page overflow');
    assert.ok(await page.$eval('button[aria-label^="Actions for"]', b => b.classList.contains('btn-secondary-round')), 'existing circular action trigger');
    await page.screenshot({ path: path.join(output, `${dark ? 'dark' : 'light'}-${width}.png`), fullPage: true });
    await act('active', 'Unlink');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    assert.equal(mutations.length, 0, 'dismissal never mutates a link');
    checks++;
  }

  await act('pending', 'Cancel request');
  delayMutation = true;
  await clickText('Cancel request', '[role="dialog"]');
  await page.waitForFunction(() => document.querySelector('[role="dialog"] button.btn-danger')?.disabled);
  await page.keyboard.press('Escape');
  assert.ok(await page.$('[role="dialog"]'), 'pending mutation guards dismissal');
  releaseMutation(); delayMutation = false;
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  await page.waitForFunction(() => document.body.textContent.includes('1 relations'));
  assert.equal(mutations.length, 1);
  assert.equal(mutations[0].method, 'POST');
  assert.ok(mutations[0].path.endsWith('/favorite-driver-requests/pending/cancel'));
  checks++;

  mutationFails = true;
  await act('active', 'Unlink');
  await clickText('Unlink', '[role="dialog"]');
  await page.waitForSelector('[role="dialog"] [role="alert"]');
  assert.equal(rows.length, 1, 'failed unlink retains relationship');
  await clickText('Refresh relations', '[role="dialog"]');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  mutationFails = false;
  await act('active', 'Unlink');
  await clickText('Unlink', '[role="dialog"]');
  await page.waitForFunction(() => document.body.textContent.includes('No relationships match this search.'));
  assert.equal(mutations.at(-1).method, 'DELETE');
  assert.ok(mutations.at(-1).path.endsWith('/favorite-drivers/active'));
  checks++;

  rows = [makeRow('only-pending', 'pending'), makeRow('other')];
  await open('status=pending');
  assert.ok(queries.at(-1).get('status') === 'pending');
  assert.ok(await page.evaluate(() => document.body.textContent.includes('only-pending') && !document.body.textContent.includes('Rider other')));
  await page.type('input[aria-label="Search relations"]', 'not-found');
  await page.waitForFunction(() => document.body.textContent.includes('No relationships match this search.'));
  assert.equal(queries.at(-1).get('page'), '1');
  checks++;

  rows = Array.from({ length: 21 }, (_, i) => makeRow(String(i)));
  await open('page=2');
  await act('20', 'Unlink'); await clickText('Unlink', '[role="dialog"]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('page') === '1');
  await page.waitForFunction(() => document.body.textContent.includes('20 relations'));
  checks++;

  getFails = true;
  await open();
  await page.waitForSelector('[role="alert"]');
  getFails = false;
  await clickText('Retry');
  await page.waitForFunction(() => document.body.textContent.includes('20 relations'));
  checks++;
  assert.deepEqual(errors, [], 'no browser runtime errors');
  console.log(`${checks} Relations browser scenarios passed, plus production route/sidebar guard assertions.`);
  console.log(`Visual captures: ${output}`);
} finally {
  await browser?.close(); await server.close();
  await rm(fixture, { recursive: true, force: true });
}
