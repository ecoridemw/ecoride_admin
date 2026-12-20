// Run against local React pages and synthetic API responses only.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = fileURLToPath(new URL('../', import.meta.url));
const cacheDir = await mkdtemp(path.join(tmpdir(), 'emergency-order-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import {storagePrefix} from '/src/config/portal-scope.ts';
import Settings from '/src/pages/settings/system-configs-page.tsx';
import Showcases from '/src/pages/services/marketing-showcases-page.tsx';
import api from '/src/api.ts';
import '/src/index.css';

const user={id:'fixture',role:'admin',adminRole:'super_admin',accountContext:'admin'};
localStorage.setItem(storagePrefix+'_token','synthetic');
localStorage.setItem(storagePrefix+'_refresh_token','fixture');
localStorage.setItem(storagePrefix+'_expires_at','2099-01-01T00:00:00Z');
localStorage.setItem(storagePrefix+'_user',JSON.stringify(user));
const row={id:'demo',key:'Showcase:EmergencyDisplayOrder',label:'Emergency order number',
  value:'-99',defaultValue:'-99',category:'Marketing',description:'Sets the display order for the emergency showcase before the Rider wallet.',
  dataType:'int',isActive:true,createdAt:'2026-12-21T08:00:00Z',updatedAt:'2026-12-21T08:00:00Z'};
const other={id:'other',heroText:'Road closure',supportingText:'Use the east entrance for pickups today.',
  backgroundStartColor:'#2563EB',textColor:'#FFFFFF',displayOrder:3,isEmergency:true,isActive:true,
  audienceMode:'allRiders',audienceCompanyIds:[],createdAt:row.createdAt,updatedAt:row.updatedAt};
localStorage.setItem('ecoride_draft_create_marketing_showcase',JSON.stringify({
  version:1,form:{...other,id:undefined,isEmergency:false},savedAt:row.createdAt}));
let draft, occupied=false, setting=row;
const base='/marketing-showcase-cards/admin';
window.writes=[];
api.defaults.adapter=async config=>{
  const {url,method}=config;
  let data=[];
  if(method!=='get') window.writes.push([method,url]);
  if(url==='/admin/system-configurations/catalogue') data=[row];
  else if(url==='/admin/system-configurations') data=setting?[setting]:[];
  else if(url.endsWith('/capability')) data={attemptResolution:true};
  else if(url.endsWith('/confirm-changes')){
    const [change]=JSON.parse(config.data).configChanges;
    window.change=change;
    setting=change.operation==='delete'?null:{...row,...change};
    data={appliedSummaries:[],conflictCount:0};
  }
  else if(url==='/config/client') data={showcaseEmergencyDisplayOrder:Number(setting?.value??-99)};
  else if(url==='/corporate/companies') data={companies:[]};
  else if(url.endsWith('/metrics')) data={metrics:{impressions:0,interactions:0,uniqueViewers:0,ctrPercent:0,visibleMilliseconds:0,actionsOpened:0,actionsFailed:0},cards:[]};
  else if(url===base && method==='get') data=[...(draft?[draft]:[]),...(occupied?[other]:[])];
  else if(url===base && method==='post') data=draft={...JSON.parse(config.data),id:'draft'};
  else if(url===base+'/other' && method==='delete') {
    other.isActive=false;
    data=null;
  }
  else if(url===base+'/draft/image') data=draft={...draft,imageWidth:1200,imageHeight:600};
  else if(url===base+'/draft' && method==='put'){
    const value=JSON.parse(config.data);
    if(value.isActive && value.isEmergency && other.isActive){
      occupied=true;
      throw {isAxiosError:true,response:{status:409,data:{code:'showcase_emergency_conflict',existingCardName:other.heroText}}};
    }
    data=draft={...draft,...value};
  } else if(method!=='get') throw Error(url);
  window.saved=draft;
  return {config,data,status:200,statusText:'OK',headers:{}};
};
const h=React.createElement;
const app=createRoot(document.getElementById('root'));
const client=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity}}});
window.show=Page=>app.render(h(QueryClientProvider,{client},
  h(AuthContext.Provider,{value:{user,isAuthenticated:true}},
    h(MemoryRouter,null,h(AdminDialogProvider,null,h(Page==='settings'?Settings:Showcases))))));
window.show();
</script></body></html>`;

const server = await createServer({
  root,
  configFile: false,
  cacheDir,
  envDir: false,
  define: { 'import.meta.env.VITE_ADMIN_SETTINGS_CONFIRMATION_ENABLED': "'true'" },
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'fixture',
      configureServer(server) {
        server.middlewares.use('/__fixture', async (_, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml('/__fixture', html));
        });
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0 },
});
let browser, page;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  page = await browser.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  await page.setRequestInterception(true);
  page.on('request', (r) =>
    ['blob:', 'data:'].includes(new URL(r.url()).protocol) ||
    new URL(r.url()).origin === new URL(base).origin
      ? r.continue()
      : r.abort(),
  );
  await page.setViewport({ width: 1440, height: 960, deviceScaleFactor: 1.5 });
  await page.goto(base + '__fixture');
  await page.waitForSelector('main,button', { timeout: 30000 });
  page.setDefaultTimeout(4500);
  const click = async (label) => {
    const button = await page.waitForFunction(
      (text) =>
        Array.from(document.querySelectorAll('button,[role="menuitem"]')).find(
          (el) => el.offsetWidth && !el.disabled && el.textContent.trim() === text,
        ),
      {},
      label,
    );
    await button.evaluate((el) => el.click());
  };
  const sw = 'button[aria-label="Emergency showcase"]';
  const active = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('label'))
        .find((el) => el.textContent.includes('Publish card active'))
        .querySelector('input')
        .click(),
    );
  const text = (phrase) =>
    page.waitForFunction((value) => document.body.innerText.includes(value), {}, phrase);
  const capture = async (name) => {
    if (!process.env.SHOWCASE_EVIDENCE) return;
    await new Promise((resolve) => setTimeout(resolve, 400));
    const section = await page.$(name === 'settings' ? '#root' : 'div:has(> ' + sw + ')');
    const area = name === 'settings' ? section : await section.evaluateHandle((el) => el.parentElement);
    await area.screenshot({ path: path.join(process.env.SHOWCASE_EVIDENCE, name + '.png') });
  };
  await click('New showcase');
  await page.waitForSelector(sw);
  await capture('normal');
  await page.click(sw);
  await text('Emergency order number: -99');
  await capture('emergency');
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 800;
    const transfer = new DataTransfer();
    transfer.items.add(
      new File([await new Promise((resolve) => canvas.toBlob(resolve))], 'test.png', {
        type: 'image/png',
      }),
    );
    const input = document.querySelector('input[type=file]');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await click('Use cropped image');
  await text('Clear selected image');
  await click('Save showcase');
  await text('Road closure already has emergency priority');
  assert.deepEqual(await page.evaluate(() => window.writes.map(([method]) => method)), [
    'post',
    'post',
    'put',
  ]);
  await active();
  await click('Save showcase');
  await page.waitForSelector(sw, { hidden: true });
  const draft = await page.evaluate(() => window.saved);
  assert.ok(!draft.isActive && draft.isEmergency && draft.displayOrder === 3);
  assert.equal(await page.evaluate(() => window.writes.length), 4);

  const actions = 'tbody [aria-label="More actions"]';
  const edit = async (label) => {
    await page.waitForSelector(actions);
    await page.click(actions);
    await click(label);
  };
  await edit('Edit Showcase');
  await active();
  await page.click(sw);
  assert.ok(await page.$eval(sw, (el) => el.disabled));
  await capture('conflict');
  await click('Save showcase');
  await page.waitForSelector(sw, { hidden: true });
  assert.equal(await page.evaluate(() => window.saved.isEmergency), false);

  await page.evaluate(() => window.show('settings'));
  const search = 'input[placeholder^="Search config"]';
  await page.waitForSelector(search);
  await page.type(search, 'Emergency');
  await text('Emergency Order Number');
  await capture('settings');
  await edit('Edit');
  const value = 'input[aria-label="Configuration value"]';
  await page.waitForSelector(value);
  await page.$eval(value, (el) => {
    el.focus();
    el.select();
  });
  await page.keyboard.type('-42');
  await click('Stage');
  await click('Confirm Changes');
  await page.waitForFunction(() => window.change?.value === '-42');
  await text('Pending Changes: 0');
  await page.evaluate(() => window.show());
  await page.waitForSelector(actions);
  const holderAction = async (label) => {
    await page.$$eval(actions, (buttons) => buttons[1].click());
    await click(label);
  };
  await holderAction('Edit Showcase');
  await text('Emergency order number: -42');
  assert.equal(await page.$eval(sw, (el) => el.disabled), false);
  await click('Cancel');
  await holderAction('Deactivate');
  await page.waitForFunction(() => window.writes.at(-1)[0] === 'delete');
  await edit('Edit Showcase');
  await page.waitForFunction((s) => !document.querySelector(s)?.disabled, {}, sw);
  await page.click(sw);
  await click('Save showcase');
  await page.waitForSelector(sw, { hidden: true });
  assert.ok(
    await page.evaluate(
      () => window.saved.isEmergency && window.saved.isActive && window.saved.displayOrder === 3,
    ),
  );
  await page.evaluate(() => window.show('settings'));
  await page.waitForSelector(search);
  await page.type(search, 'Emergency');
  await text('Emergency Order Number');
  await edit('Stage Delete');
  await click('Confirm Changes');
  await page.waitForFunction(() => window.change?.operation === 'delete');
  await text('Pending Changes: 0');
  await text('Emergency Order Number');
  await text('-99');
  await page.evaluate(() => window.show());
  await edit('Edit Showcase');
  await text('Emergency order number: -99');
  console.log('Emergency showcase flow passed');
} catch (error) {
  console.error(await page?.evaluate(() => [document.body.innerText.slice(-460), window.writes]));
  throw error;
} finally {
  await browser?.close();
  await server.close();
  await rm(cacheDir, { recursive: true, force: true });
}
