import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-reward-lifecycle-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import Promotions from '/src/pages/services/promotions-page.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import api from '/src/api.ts'; import '/src/index.css';
const h=React.createElement; window.requests=[];
const params=new URLSearchParams(location.search);
let campaign={id:'campaign',actorId:'admin',name:'Welcome reward',rewardType:'signup',prize:5000,budget:10000,maxAwards:2,reservedAmount:5000,reservedAwards:1,creditedCount:1,status:'active',requiresApproval:false,termsHash:'terms',startsAt:'2026-01-01T00:00:00Z',endsAt:'2099-01-01T00:00:00Z',createdAt:'2026-01-01T00:00:00Z',availableCredit:3250,frozenCredit:0,removedCredit:0,rideReservedCredit:0,canResume:false};
let promo={id:'promo',code:'WELCOME',title:'Welcome promo',description:'Ride discount',discountType:'percentage',discountValue:10,minCompletedRidesForPush:0,usageCount:3,totalMaxUses:10,startsAt:campaign.startsAt,expiresAt:campaign.endsAt,isActive:true,isReferralPromo:false,eligibleRideTypes:'all_normal',createdAt:campaign.createdAt};
api.defaults.adapter=async config=>{
 const body=config.data?JSON.parse(config.data):undefined; const method=config.method; const url=config.url;
 window.requests.push({url,body,method}); let data;
 if(url==='/admin/promotions/special') data=[campaign];
 else if(url.startsWith('/admin/promotions/special/')) {
  if(params.has('fail')) throw {response:{status:500,data:{error:'internal-secret'}}};
  const action=url.split('/').pop();
  campaign={...campaign,...(action==='pause'?{status:'paused',frozenCredit:3250,availableCredit:0,canResume:true}:action==='resume'?{status:'active',frozenCredit:0,availableCredit:3250,canResume:false}:{status:'stopped',frozenCredit:0,availableCredit:0,removedCredit:3250,canResume:false})}; data=campaign;
 }
 else if(url.startsWith('/promotions/admin/all')) data=[promo];
 else if(url.startsWith('/promotions/admin/')) {promo={...promo,...(url.endsWith('/stop')?{isActive:false,stoppedAt:new Date().toISOString()}:body)};data=promo;}
 else if(url.includes('promo-stats')) data={totalDiscountMwk:0};
 else throw new Error('Unexpected fixture request '+url);
 return {data:structuredClone(data),status:200,statusText:'OK',headers:{},config};
};
const cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
const user={id:'admin',role:'admin',accountContext:'admin',adminRole:params.get('role')||'super_admin'};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:cache},h(AuthContext.Provider,{value:{user}},h(MemoryRouter,null,h(AdminDialogProvider,null,h(Promotions))))));
</script></body></html>`;
const server = await createServer({ root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } }, plugins: [react(), { name: 'reward-lifecycle-fixture', configureServer(server) {
    server.middlewares.use('/__rewards', async (req, res) => {
      res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml('/__rewards', html));
    });
  } }], server: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  await server.listen(); const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true }); const page = await browser.newPage();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', request => new URL(request.url()).origin === new URL(base).origin ? request.continue() : request.abort());
  const click = async text => {
    await page.waitForFunction(text => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === text && b.getClientRects().length && !b.disabled), {}, text);
    await page.evaluate(text => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text && b.getClientRects().length && !b.disabled).click(), text);
  };
  const openReward = async query => {
    await page.goto(base + '__rewards' + query); await click('Special');
    await page.waitForSelector('h3'); await page.click('h3'); await page.waitForSelector('#special-reward-review-title');
  };
  const menu = async () => {
    await page.waitForSelector('button[aria-haspopup="menu"]');
    await page.evaluate(() => [...document.querySelectorAll('button[aria-haspopup="menu"]')].find(b => b.getClientRects().length && b.getAttribute('aria-label')?.includes('action')).click());
  };
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900 }); await openReward('');
    await click('Pause reward'); await click('Cancel');
    assert.equal(await page.evaluate(() => window.requests.some(r => r.method === 'post')), false);
    await click('Pause reward'); await click('Confirm pause'); await click('Resume reward');
    await page.waitForFunction(() => document.body.textContent.includes('Pause reward'));
    await click('Stop reward'); await click('Confirm stop');
    await page.waitForFunction(() => document.body.textContent.includes('stopped') && ![...document.querySelectorAll('button')].some(b => b.textContent === 'Stop reward'));
    assert.deepEqual(await page.evaluate(() => window.requests.filter(r => r.method === 'post').map(r => r.url.split('/').pop())), ['pause','resume','stop']);
    await page.goto(base + '__rewards'); await menu(); await click('Pause promo'); await click('Confirm');
    await page.waitForFunction(() => document.body.textContent.includes('Paused'));
    await menu(); await click('Resume promo'); await click('Confirm'); await click('Resume silently');
    await page.waitForFunction(() => window.requests.filter(r => r.method === 'put').length === 2);
    await menu(); await click('Stop promo'); await click('Stop promotion');
    await page.waitForFunction(() => document.body.textContent.includes('Stopped'));
    await menu();
    assert.equal(await page.$$eval('[role="menuitem"]', nodes => nodes.filter(n => /Resume promo|Stop promo|Edit/.test(n.textContent)).every(n => n.disabled)), true);
  }
  await openReward('?role=admin');
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].some(b => /^(Pause|Stop|Resume) reward$/.test(b.textContent))), false);
  await openReward('?fail=1'); await click('Stop reward'); await click('Confirm stop');
  await page.waitForSelector('[role="alert"]');
  assert.equal(await page.evaluate(() => document.body.textContent.includes('internal-secret')), false);
  assert.deepEqual(errors, []);
  console.log('PASS: desktop/mobile pause, resume, irreversible stop, cancellation, admin permissions, stopped action guards, safe backend errors.');
} finally {
  if (browser) await browser.close(); await server.close(); await fs.rm(temporary, { recursive: true, force: true });
}
