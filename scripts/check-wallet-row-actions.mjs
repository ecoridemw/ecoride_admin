import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-wallet-actions-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import Wallets from '/src/pages/finances/admin-wallet-audit-page.tsx';
import Riders from '/src/pages/user-centre/riders-page.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import api from '/src/api.ts'; import '/src/index.css'; const h=React.createElement;
const params=new URLSearchParams(location.search); window.requests=[];
const wallets=['Alice','Bob'].map((name,index)=>({userId:'rider-'+index,name,walletHandle:'wallet-'+index,isActive:true,rideHubBalance:100,reservedBalance:0,availableBalance:100,totalDisplayedBalance:100}));
const riders=wallets.map(w=>({...w,id:w.userId,fullName:w.name,firstName:w.name,lastName:'Rider',totalRides:1,totalAmountSpent:10,createdAt:'2026-09-01T00:00:00Z'}));
api.defaults.adapter=async config=>{
 const body=config.data?JSON.parse(config.data):undefined; window.requests.push({url:config.url,body}); let data;
 if(config.url.includes('/allocations/search')) data={items:wallets.filter(w=>!body.search||w.userId===body.search).map(w=>({...w,balance:100,rating:5,spend:10,trips:1,joinedAt:'2026-09-01T00:00:00Z'})),totalCount:2,page:1,pageSize:20};
 else if(config.url.includes('/wallets/search')) data={wallets,totalCount:2,page:1,pageSize:20,totalPages:1};
 else if(config.url.includes('/wallets/audit/')) {
  if(params.has('failAudit')) throw new Error('Fixture audit unavailable');
  const w=wallets.find(w=>config.url.endsWith('/'+w.userId));
  data={...w,rideHubReservedBalance:0,rideHubAvailableBalance:100,referralBalance:0,referralReservedBalance:0,breakdown:{topUps:100,p2pSent:0,p2pReceived:0,rideSpend:0,refunds:0,withdrawals:0},isReconciled:true,reconciliationVariance:0,transactions:[],totalTransactions:0,page:1,pageSize:25,totalPages:1};
 }
 else if(config.url.includes('/riders')) data={riders,totalCount:2,page:1,pageSize:100,totalPages:1};
 else throw new Error('Unexpected fixture request '+config.url);
 return {data,status:200,statusText:'OK',headers:{},config};
};
const user={id:'admin',role:'admin',accountContext:'admin',adminRole:params.get('role')||'super_admin'};
const cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:cache},h(AuthContext.Provider,{value:{user}},h(MemoryRouter,null,h(params.get('view')==='riders'?Riders:Wallets)))));
</script></body></html>`;
const server = await createServer({ root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } }, plugins: [react(), { name: 'wallet-actions-fixture', configureServer(server) {
    server.middlewares.use('/__wallet_actions', async (req, res) => {
      res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml('/__wallet_actions', html));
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
    await page.evaluate(text => {
      const matches = [...document.querySelectorAll('button')].filter(b => b.textContent.trim() === text && b.getClientRects().length && !b.disabled);
      (matches.find(b => b.getAttribute('role') === 'menuitem') ?? matches[0]).click();
    }, text);
  };
  const menu = async (index = 0) => {
    await page.waitForSelector('[aria-label="More actions"]');
    await page.evaluate(index => [...document.querySelectorAll('[aria-label="More actions"]')].filter(b => b.getClientRects().length)[index].focus(), index);
    await page.keyboard.press('Enter');
    await page.waitForSelector('[role="menu"]', { visible: true });
  };
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900 }); await page.goto(base + '__wallet_actions');
    await menu(); await click('Allocate User Wallet Funds');
    await page.waitForSelector('[aria-label="Remove Alice"]');
    assert.equal(await page.$$eval('[role="dialog"]', nodes => nodes.length), 1, 'allocation must not also open wallet audit');
    await page.waitForFunction(() => window.requests.some(r => r.url.includes('/allocations/search') && r.body.search === 'rider-0'));
    await page.waitForSelector('input[type="radio"]:checked');
    assert.equal(await page.$eval('input[type="radio"]:checked', e => e.closest('label').textContent.includes('Alice')), true);
    await page.click('[aria-label="Close wallet allocation panel"]'); await page.waitForSelector('[role="dialog"]', { hidden: true });
    await menu(1); await click('Allocate User Wallet Funds'); await page.waitForSelector('[aria-label="Remove Bob"]');
    assert.equal(await page.$('[aria-label="Remove Alice"]'), null);
    await page.click('[aria-label="Close wallet allocation panel"]'); await page.waitForSelector('[role="dialog"]', { hidden: true });
    await click('Allocate User Wallet Funds'); await page.waitForSelector('[role="dialog"]');
    assert.equal(await page.$('[aria-label="Selected riders"]'), null, 'global allocation must start empty');
  }
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(base + '__wallet_actions?view=riders&role=admin'); await menu(1); await click('View Wallet');
  await page.waitForFunction(() => document.querySelector('#wallet-audit-title')?.textContent.includes('wallet-1'));
  assert.equal(await page.evaluate(() => window.requests.filter(r => r.url.includes('/wallets/audit/')).every(r => r.url.endsWith('/rider-1'))), true);
  await page.click('[aria-label="Close wallet audit"]'); await page.waitForSelector('[role="dialog"]', { hidden: true });
  await menu(); await click('View Wallet'); await page.waitForFunction(() => document.querySelector('#wallet-audit-title')?.textContent.includes('wallet-0'));
  await page.goto(base + '__wallet_actions?view=riders&failAudit=1'); await menu(); await click('View Wallet');
  await page.waitForFunction(() => document.body.textContent.includes('The wallet audit could not be loaded.'));
  await page.goto(base + '__wallet_actions?view=riders&role=fleet_manager'); await menu();
  assert.equal(await page.$$eval('[role="menuitem"]', nodes => nodes.some(n => n.textContent === 'View Wallet')), false);
  assert.equal(await page.evaluate(() => window.requests.some(r => r.url.includes('/wallets/audit/'))), false);
  assert.deepEqual(errors, []);
  console.log('PASS: desktop/mobile allocation preselection, recipient reset, global empty selection, correct rider audit, audit error state, finance permission boundary.');
} finally {
  if (browser) await browser.close(); await server.close(); await fs.rm(temporary, { recursive: true, force: true });
}
