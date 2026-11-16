// Real browser regression for submit-only session search on the real page.
// HTTP fixtures replace the API; no production API is contacted.
// Set SESSIONS_RENDER_DIR to also save before/after search screenshots.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-sessions-search-'));
const renderDir = process.env.SESSIONS_RENDER_DIR;

const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,useLocation,useNavigate} from 'react-router-dom';
import SessionsPage from '/src/pages/user-centre/sessions-page.tsx';
import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;window.listRequests=[];
const identity=(displayName,rawModel,platform,osVersion)=>({platform,manufacturer:null,rawModel,brand:null,marketingName:displayName,displayName,label:displayName,nameSource:'catalogue',osVersion,appVersion:null,source:'readiness_report',asOfUtc:null});
const sessions=[
 {sessionId:'s-1',userId:'u-1',userName:'Chikondi Phiri',userKind:'rider',driverId:null,appSource:'rider',appVersion:'1.0.62.106',devicePlatform:'android',deviceModel:'SM-A546E',deviceOsVersion:'14',device:'SM-A546E',deviceIdentity:identity('Galaxy A54 5G','SM-A546E','android','14'),ipAddress:null,createdAt:'2026-11-17T07:00:00Z',lastActiveAt:'2026-11-17T08:30:00Z',expiresAt:'2026-12-17T08:30:00Z',absoluteExpiresAt:null},
 {sessionId:'s-2',userId:'u-2',userName:'Grace Banda',userKind:'driver',driverId:'d-2',appSource:'driver',appVersion:'1.0.50.88',devicePlatform:'ios',deviceModel:'iPhone14,7',deviceOsVersion:'18.1',device:'iPhone14,7',deviceIdentity:identity('iPhone 14','iPhone14,7','ios','18.1'),ipAddress:null,createdAt:'2026-11-17T06:00:00Z',lastActiveAt:'2026-11-17T08:10:00Z',expiresAt:'2026-12-17T08:10:00Z',absoluteExpiresAt:null},
 {sessionId:'s-3',userId:'u-3',userName:'Tiwonge Mwale',userKind:'admin',driverId:null,appSource:'admin',appVersion:null,devicePlatform:null,deviceModel:null,deviceOsVersion:null,device:'Chrome on macOS',deviceIdentity:null,ipAddress:null,createdAt:'2026-11-17T05:00:00Z',lastActiveAt:'2026-11-17T07:45:00Z',expiresAt:'2026-12-17T07:45:00Z',absoluteExpiresAt:null},
];
api.defaults.adapter=async config=>{let data={};
 if(config.url==='/admin/sessions/counts')data={total:3,rider:1,driver:1,admin:1,generatedAt:new Date().toISOString()};
 else if(config.url==='/admin/sessions'){const params={...config.params};window.listRequests.push(params);const term=String(params.search??'').toLowerCase();const items=sessions.filter(s=>!term||s.userName.toLowerCase().includes(term));data={items,totalCount:items.length,page:params.page,pageSize:params.pageSize};}
 return {data,status:200,statusText:'OK',headers:{},config};};
function Probe(){const location=useLocation();window.navigateTo=useNavigate();return h('output',{id:'location',hidden:true},location.search);}
const entries=JSON.parse(new URLSearchParams(location.search).get('entries')||'["/sessions"]');
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(MemoryRouter,{initialEntries:entries,initialIndex:entries.length-1},h(Probe),h(SessionsPage))));
</script></body></html>`;

const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  plugins: [react(), { name: 'sessions-search-fixture', configureServer(server) {
    server.middlewares.use('/__sessions_check', async (req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(await server.transformIndexHtml('/__sessions_check', html));
    });
  } }],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  resolve: { alias: { '@': path.join(root, 'src') } }, server: { host: '127.0.0.1', port: 0 },
});

let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', request => new URL(request.url()).origin === new URL(base).origin ? request.continue() : request.abort());
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('ecoride_admin_token', 'fixture');
    localStorage.setItem('ecoride_admin_refresh_token', 'fixture-refresh');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3_600_000).toISOString());
  });
  await page.setViewport({ width: 1440, height: 900 });
  await page.emulateTimezone('Africa/Blantyre');

  const input = 'input[aria-label="Search sessions"]';
  const requests = () => page.evaluate(() => window.listRequests.map(r => r.search));
  const value = () => page.$eval(input, el => el.value);
  const urlSearch = () => page.$eval('#location', el => new URLSearchParams(el.textContent).get('search'));
  const rows = () => page.$$eval('#admin-sessions tbody tr', trs => trs.length);
  const open = async entries => {
    await page.goto(base + '__sessions_check?entries=' + encodeURIComponent(JSON.stringify(entries)));
    await page.waitForSelector('#admin-sessions tbody tr');
  };
  const settle = () => new Promise(resolve => setTimeout(resolve, 600));
  const shot = async name => {
    if (!renderDir) return;
    await mkdir(renderDir, { recursive: true });
    await page.screenshot({ path: path.join(renderDir, name), fullPage: true });
  };

  // Plain load fetches once.
  await open(['/sessions']);
  assert.deepEqual(await requests(), ['']);
  assert.equal(await rows(), 3);
  await shot('sessions-before-search.png');

  // Typing makes no requests and leaves the URL alone.
  await page.focus(input);
  await page.keyboard.type('  grace  ', { delay: 40 });
  await settle();
  assert.equal(await value(), '  grace  ');
  assert.deepEqual(await requests(), [''], 'typing makes 0 fetches');
  assert.equal(await urlSearch(), null);

  // Enter commits the trimmed value once and resets to page 1.
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#admin-sessions tbody tr').length === 1);
  await settle();
  assert.deepEqual(await requests(), ['', 'grace'], 'Enter makes 1 fetch');
  assert.equal(await page.evaluate(() => Number(window.listRequests.at(-1).page)), 1);
  assert.equal(await urlSearch(), 'grace');
  assert.equal(await value(), 'grace');
  await shot('sessions-after-search.png');

  // An unchanged submit does not refetch.
  await page.keyboard.press('Enter');
  await settle();
  assert.deepEqual(await requests(), ['', 'grace'], 'unchanged submit makes 0 fetches');

  // Clear resets immediately.
  await page.click('button[title="Clear search"]');
  await page.waitForFunction(() => document.querySelectorAll('#admin-sessions tbody tr').length === 3);
  await settle();
  assert.deepEqual(await requests(), ['', 'grace', ''], 'clear makes 1 fetch');
  assert.equal(await urlSearch(), null);
  assert.equal(await value(), '');

  // Clearing an uncommitted draft does not fetch.
  await page.focus(input);
  await page.keyboard.type('draft', { delay: 20 });
  await page.click('button[title="Clear search"]');
  await settle();
  assert.equal(await value(), '');
  assert.deepEqual(await requests(), ['', 'grace', ''], 'clearing a draft makes 0 fetches');

  // Emptying a committed search with Backspace resets immediately.
  await page.focus(input);
  await page.keyboard.type('banda', { delay: 20 });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#admin-sessions tbody tr').length === 1);
  await settle();
  assert.deepEqual(await requests(), ['', 'grace', '', 'banda']);
  for (let i = 0; i < 'banda'.length; i++) await page.keyboard.press('Backspace');
  await page.waitForFunction(() => document.querySelectorAll('#admin-sessions tbody tr').length === 3);
  await settle();
  assert.deepEqual(await requests(), ['', 'grace', '', 'banda', ''], 'Backspace to empty makes 1 fetch');
  assert.equal(await urlSearch(), null);
  assert.equal(await rows(), 3);

  // Emptying a draft with Backspace when nothing was committed does not fetch.
  await page.keyboard.type('draft', { delay: 20 });
  for (let i = 0; i < 'draft'.length; i++) await page.keyboard.press('Backspace');
  await settle();
  assert.equal(await value(), '');
  assert.deepEqual(await requests(), ['', 'grace', '', 'banda', ''], 'emptying an uncommitted draft makes 0 fetches');

  // A ?search= URL pre-fills the field and fetches once.
  await open(['/sessions?search=Banda']);
  await settle();
  assert.equal(await value(), 'Banda');
  assert.deepEqual(await requests(), ['Banda']);

  // History navigation syncs the field to the URL and fetches the new value.
  await open(['/sessions?search=Phiri', '/sessions?search=Banda']);
  await page.evaluate(() => window.navigateTo(-1));
  await page.waitForFunction(sel => document.querySelector(sel).value === 'Phiri', {}, input);
  await settle();
  assert.equal(await urlSearch(), 'Phiri');
  assert.deepEqual(await requests(), ['Banda', 'Phiri']);
  await page.evaluate(() => window.navigateTo(1));
  await page.waitForFunction(sel => document.querySelector(sel).value === 'Banda', {}, input);
  assert.equal(await urlSearch(), 'Banda');

  assert.deepEqual(errors, []);
  console.log('Sessions search checks passed: typing 0 fetches, Enter 1, clear and Backspace-to-empty reset, URL prefill and history sync.');
} finally {
  await browser?.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
