// QA harness for All Transactions and Wallet Audit with synthetic records.
// Run from the repo root (it starts its own Vite server and headless Chromium; no dev server needed):
//   PUPPETEER_EXECUTABLE_PATH="/path/to/chrome" node scripts/check-all-transactions.mjs
// Browser: honours PUPPETEER_EXECUTABLE_PATH; otherwise falls back to the Playwright Chromium
//   ~/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/... when present.
// On a shared machine hold /tmp/ecoride-tests.lock (mkdir + pid file) while it runs.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const playwrightChrome = path.join(homedir(), 'Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || (existsSync(playwrightChrome) ? playwrightChrome : undefined);
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-all-transactions-'));
const userId = 'db6df924-b62e-4e79-881d-c67884e13df4';
const paymentId = '73a0916b-ddc9-437d-aec1-ba893cf8bf10';
const walletAuditUrl = '/admin/wallets/audit/' + userId;
const longCustomerEmail = 'customer' + 'name'.repeat(13) + '@fixture.example.test';
const longWalletName = 'WalletUser'.repeat(7);
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import AllTransactions from '/src/pages/finances/all-transactions-page.tsx';
import WalletAudit from '/src/pages/finances/admin-wallet-audit-page.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import api from '/src/api.ts'; import '/src/index.css';
const h=React.createElement; window.requests=[]; window.failList=false; window.failDrawer=false;
const base={sourceType:'payment',direction:'in',intent:'wallet_topup',status:'completed',fulfilmentStatus:'not_applicable',amount:5000,currency:'MWK',userName:'Fixture Customer',maskedPhone:'+265•••••1234',occurredAt:'2026-09-25T06:00:00Z'};
const wallet={userId:'${userId}',walletHandle:'W-FIXTURE',name:'${longWalletName}',email:'${longCustomerEmail}',phone:'+265991001234',rideHubBalance:5000,totalDisplayedBalance:5000,reservedBalance:0,availableBalance:5000,isActive:true,lastTransactionAt:base.occurredAt};
const rows=Array.from({length:52},(_,i)=>({...base,id:'payment:'+i,reference:'TOPUP-'+i}));
rows[0]={...base,id:'payout_batch:batch',sourceType:'payout_batch',direction:'out',intent:'driver_payout',userName:'Driver payout batch',reference:'daily-2026-09-25',payoutGroupId:'batch',payoutGroupKind:'batch',driverPayoutCount:51};
rows[1]={...rows[0],id:'payout_batch:second',reference:'daily-second',payoutGroupId:'second',driverPayoutCount:1};
rows[2]={...base,id:'transfer',sourceType:'wallet_transfer',direction:'internal',intent:'wallet_p2p_transfer',counterpartyName:'Fixture Recipient',counterpartyMaskedPhone:'+265•••••4321'};
rows[3]={...rows[3],userId:wallet.userId,userName:null,userEmail:wallet.email,paymentId:'${paymentId}'};
rows[4]={...rows[4],userName:'Fixture Unlinked Customer',userEmail:wallet.email};
rows[51]={...rows[51],userId:wallet.userId,userName:'Fixture Linked Customer',userEmail:wallet.email};
api.defaults.adapter=async config=>{
 const url=config.url, params=config.params||{}; window.requests.push({url,params}); let data;
 if(url==='/admin/finances/transactions') {
  if(window.failList) throw {response:{status:500,data:{error:'internal-secret'}}};
  const matches=rows.filter(r=>(!params.search||JSON.stringify(r).includes(params.search))&&(params.intent==='all'||!params.intent||params.intent==='wallet_activity'&&r.intent==='wallet_topup'||r.intent===params.intent));
  data={page:params.page,pageSize:50,totalCount:matches.length,summary:{walletTransactions:50,inwardTransactions:49,outwardTransactions:2,otherTransactions:1},items:matches.slice((params.page-1)*50,params.page*50)};
 } else if(url.startsWith('/admin/finances/transactions/payout-batches/')) {
  if(window.failDrawer) throw {response:{status:500,data:{error:'internal-secret'}}};
  const count=url.endsWith('/second')?1:51;
  const details=Array.from({length:count},(_,i)=>({id:'payout-'+i,driverId:'driver-'+i,driverName:'Fixture Driver '+i,maskedPhone:'+265•••••1234',amount:500,currency:'MWK',status:i===0?'failed':'succeeded',methodType:'mobile_money',providerCode:'airtel',maskedDestination:'••••1234',reference:'PAYOUT-'+i,createdAt:base.occurredAt,completedAt:base.occurredAt}));
  data={page:params.page,pageSize:50,totalCount:count,items:details.slice((params.page-1)*50,params.page*50)};
 } else if(url==='/admin/wallets/search') {
  data={metrics:{totalUserWallets:1,grossCirculatingWalletBalance:5000,activeP2pTransfers:0,totalP2pVolume:0,currency:'MWK'},wallets:[wallet],totalCount:1,page:1,pageSize:20,totalPages:1};
 } else if(url==='${walletAuditUrl}') {
  data={...wallet,rideHubReservedBalance:0,rideHubAvailableBalance:5000,referralBalance:0,referralReservedBalance:0,breakdown:{topUps:5000,p2pSent:0,p2pReceived:0,rideSpend:0,refunds:0,withdrawals:0},latestLedgerBalance:5000,reconciliationVariance:0,isReconciled:true,transactions:[{id:'ledger-fixture',type:'topup',amount:5000,balanceAfter:5000,currency:'MWK',description:'Fixture ledger top-up',createdAt:base.occurredAt}],totalTransactions:1,page:1,pageSize:25,totalPages:1};
 } else if(url==='/payments/${paymentId}') {
  throw {response:{status:404,data:{error:'Payment fixture has no evidence'}}};
 } else throw new Error('Unexpected fixture request '+url);
 return {data:structuredClone(data),status:200,statusText:'OK',headers:{},config};
};
const cache=new QueryClient({defaultOptions:{queries:{retry:false}}}); window.cache=cache;
const fixtureParams=new URLSearchParams(location.search);
const FixturePage=fixtureParams.has('wallet')?WalletAudit:AllTransactions;
const adminRole=fixtureParams.get('role')||'admin';
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:cache},h(AuthContext.Provider,{value:{user:{id:'admin-fixture',role:'admin',adminRole,accountContext:'admin'}}},h(MemoryRouter,null,h(FixturePage)))));
</script></body></html>`;
const server = await createServer({ root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } }, plugins: [react(), { name: 'transactions-fixture', configureServer(server) {
    server.middlewares.use('/__transactions', async (req, res) => {
      res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml('/__transactions', html));
    });
  } }], server: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  await server.listen(); const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true, executablePath }); const page = await browser.newPage();
  page.setDefaultNavigationTimeout(90_000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.evaluateOnNewDocument(() => {
    const NativeDate = Date;
    const fixtureNow = NativeDate.parse('2026-09-25T12:00:00.000Z');
    window.Date = new Proxy(NativeDate, {
      construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [fixtureNow], newTarget),
      get: (target, key, receiver) => key === 'now' ? () => fixtureNow : Reflect.get(target, key, receiver),
    });
  });
  await page.setRequestInterception(true);
  page.on('request', request => new URL(request.url()).origin === new URL(base).origin ? request.continue() : request.abort());
  const click = async (text, last = false) => {
    await page.waitForFunction(text => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === text && b.getClientRects().length && !b.disabled), {}, text);
    await page.evaluate((text,last) => {
      const buttons=[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()===text&&b.getClientRects().length&&!b.disabled);
      (last?buttons.at(-1):buttons[0]).click();
    }, text,last);
  };
  const waitText = text => page.waitForFunction(text => document.body.textContent.includes(text), {}, text);
  const openBatch = async (index = 0) => {
    const rows = 'tr[aria-expanded], .admin-mobile-data-card[aria-expanded]';
    await page.waitForSelector(rows);
    await page.evaluate((rows, index) => document.querySelectorAll(rows)[index].click(), rows, index);
  };
  for (const width of [1440, 768]) {
    await page.setViewport({width,height:1000}); await page.goto(base+'__transactions');
    await waitText('daily-2026-09-25');
    assert.equal(await page.$$eval('table > tbody > tr[aria-expanded]', rows=>rows.length),2);
    assert.equal(await page.$$('table').then(t=>t.length),1);
    await waitText('To Fixture Recipient');
    const initial=await page.evaluate(()=>window.requests[0].params);
    assert.ok(initial.fromUtc&&initial.toUtc); assert.equal(initial.page,1);
    await openBatch(); await waitText('Fixture Driver 0');
    assert.equal(await page.evaluate(()=>document.querySelector('tr[aria-expanded=true]').nextElementSibling.querySelector('td').colSpan),9);
    assert.equal(await page.$$('table table').then(t=>t.length),1);
    await page.screenshot({path:path.join(temporary,'payout-drawer-'+width+'.png'),fullPage:true});
    await click('Next'); await waitText('Fixture Driver 50');
    await openBatch(1); await waitText('Fixture Driver 0');
    assert.equal(await page.$$('tr[aria-expanded=true]').then(t=>t.length),1);
    await openBatch(1); assert.equal(await page.$$('table table').then(t=>t.length),0);
    // Keyboard-accessible row actions use the same menu as View Ride Log.
    await page.focus('button[aria-haspopup=menu]'); await page.keyboard.press('Enter');
    await click('View Driver Payouts'); await waitText('Fixture Driver 0');
    await click('All time');
    await page.waitForFunction(()=>window.requests.some(r=>r.url==='/admin/finances/transactions'&&!r.params.fromUtc&&!r.params.toUtc));
    assert.equal(await page.$$('table table').then(t=>t.length),0);
    await click('Next',true); await waitText('TOPUP-51');
    assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.url==='/admin/finances/transactions').at(-1).params.page),2);
    const periodButtons = '[aria-label="Transactions period"] button';
    assert.equal(await page.$$eval(periodButtons, buttons => buttons.filter(button => button.tabIndex === 0).length), 1);
    await page.focus(periodButtons + '[aria-pressed="true"]');
    await page.keyboard.press('Home');
    await waitText('daily-2026-09-25');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Today');
    assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.url==='/admin/finances/transactions').at(-1).params.page),1);
    await click('Next',true); await waitText('TOPUP-51');
    const beforeCustom = await page.evaluate(() => window.requests.filter(r => r.url === '/admin/finances/transactions').length);
    await click('Custom');
    await page.waitForSelector('.admin-custom-period-picker');
    await page.click('.admin-custom-period-preset:nth-child(2)');
    assert.equal(await page.evaluate(() => window.requests.filter(r => r.url === '/admin/finances/transactions').length), beforeCustom);
    await click('Cancel');
    await page.waitForSelector('.admin-custom-period-picker', { hidden: true });
    assert.equal(await page.evaluate(() => window.requests.filter(r => r.url === '/admin/finances/transactions').length), beforeCustom);
    await click('Custom');
    await page.waitForSelector('.admin-custom-period-picker');
    await page.click('.admin-custom-period-preset:nth-child(2)');
    await click('Apply');
    await page.waitForFunction(beforeCustom => window.requests.filter(r => r.url === '/admin/finances/transactions').length === beforeCustom + 1, {}, beforeCustom);
    const period = await page.evaluate(() => window.requests.filter(r => r.url === '/admin/finances/transactions').at(-1).params);
    assert.equal(period.fromUtc, '2026-09-18T22:00:00.000Z');
    assert.equal(period.toUtc, '2026-09-25T22:00:00.000Z');
    assert.equal(period.page, 1);
    await click('All time'); await waitText('daily-2026-09-25');
    await page.type('input[placeholder^="Search"]','TOPUP-51'); await waitText('TOPUP-51');
    await page.waitForFunction(()=>document.querySelector('table > tbody').children.length===1);
    // Summary cards do not become current-page/search totals.
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('span')].find(s=>s.textContent==='Wallet Transactions').previousElementSibling.textContent==='50'),true);
    await page.screenshot({path:path.join(temporary,'transactions-'+width+'.png'),fullPage:true});
  }
  const requestCount = url => page.evaluate(url => window.requests.filter(request => request.url === url).length, url);
  const ledger = 'Fixture ledger top-up';
  const closeWallet = 'button[aria-label="Close wallet audit"]';
  const assertMobileNameWraps = async name => {
    const geometry = await page.evaluate(name => {
      const buttons = [...document.querySelectorAll('.admin-mobile-data-card button')];
      const link = buttons.find(button => button.textContent.trim() === name);
      const menu = link.closest('.admin-mobile-data-card').querySelector('button[aria-haspopup="menu"]');
      const actions = menu.closest('.flex');
      const text = document.createRange();
      text.selectNodeContents(link);
      const lines = [...text.getClientRects()];
      return {
        lines: lines.length,
        linkRight: Math.max(link.getBoundingClientRect().right, ...lines.map(line => line.right)),
        actionsLeft: actions.getBoundingClientRect().left,
      };
    }, name);
    assert.ok(geometry.lines > 1, 'Long wallet link should wrap');
    assert.ok(geometry.linkRight <= geometry.actionsLeft, 'Wallet link should stay clear of status and actions');
  };
  const keyboardWallet = async (name, key) => {
    const trigger = await page.waitForFunction(name => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === name), {}, name);
    assert.equal(await trigger.evaluate(button => button.classList.contains('underline') && button.classList.contains('text-blue-600')), true);
    await trigger.evaluate(button => button.focus());
    await page.keyboard.press(key);
    await waitText(ledger);
    assert.equal(await page.$$('[role="dialog"]').then(dialogs => dialogs.length), 1);
    await page.keyboard.press('Escape');
    await page.waitForSelector(closeWallet, { hidden: true });
    await page.waitForFunction(button => document.activeElement === button, {}, trigger);
    await trigger.dispose();
  };
  for (const width of [1440, 390]) {
    await page.setViewport({ width, height: 844 });
    await page.goto(base + '__transactions');
    await waitText('Fixture Unlinked Customer');
    assert.equal(await page.$$eval('button', buttons => buttons.some(button => button.textContent.trim() === 'Fixture Unlinked Customer')), false);
    assert.equal(await requestCount(walletAuditUrl), 0);
    if (width === 390) await assertMobileNameWraps(longCustomerEmail);

    await openBatch();
    await waitText('Fixture Driver 0');
    await keyboardWallet(longCustomerEmail, 'Enter');
    assert.equal(await requestCount(walletAuditUrl), 1);
    assert.equal(await page.$$('tr[aria-expanded=true], .admin-mobile-data-card[aria-expanded=true]').then(rows => rows.length), 1);
    const auditParams = await page.evaluate(url => window.requests.find(request => request.url === url).params, walletAuditUrl);
    assert.deepEqual(auditParams, { page: 1, pageSize: 25 });

    await page.evaluate(name => [...document.querySelectorAll('button[aria-haspopup=menu]')].find(button => button.closest('tr, .admin-mobile-data-card')?.textContent.includes(name)).click(), longCustomerEmail);
    await click('Investigate payment');
    await waitText('Payment evidence could not be loaded.');
    assert.equal(await requestCount('/payments/' + paymentId), 1);
    assert.equal(await requestCount(walletAuditUrl), 1);
    await page.click('button[aria-label="Close payment investigation"]');
    await page.waitForSelector('[role="dialog"]', { hidden: true });
    assert.equal(await page.$$('tr[aria-expanded=true], .admin-mobile-data-card[aria-expanded=true]').then(rows => rows.length), 1);

    await click('All time');
    await waitText('daily-2026-09-25');
    await click('Next', true);
    await waitText('TOPUP-51');
    const transactionUrl = '/admin/finances/transactions';
    const listRequests = await requestCount(transactionUrl);
    await keyboardWallet('Fixture Linked Customer', 'Space');
    assert.equal(await requestCount(transactionUrl), listRequests);
    assert.equal(await page.$eval('[aria-label="Transactions period"] button[aria-pressed="true"]', button => button.textContent.trim()), 'All time');
    assert.equal(await page.evaluate(() => window.requests.filter(request => request.url === '/admin/finances/transactions').at(-1).params.page), 2);

    await page.goto(base + '__transactions?wallet');
    await waitText(longWalletName);
    if (width === 390) await assertMobileNameWraps(longWalletName);
    await keyboardWallet(longWalletName, 'Space');
    assert.equal(await requestCount(walletAuditUrl), 1);
    if (width < 640) {
      await click('W-FIXTURE');
    } else {
      await page.focus('tr[aria-label="Audit wallet W-FIXTURE"]');
      await page.keyboard.press('Enter');
    }
    await waitText(ledger);
    await page.click(closeWallet);
    await page.waitForSelector(closeWallet, { hidden: true });
    await page.focus('button[aria-label="More actions"]');
    await page.keyboard.press('Enter');
    await click('View Wallet');
    await waitText(ledger);
  }
  await page.goto(base + '__transactions?role=fleet_manager');
  await waitText(longCustomerEmail);
  assert.equal(await page.$$eval('button', (buttons, name) => buttons.some(button => button.textContent.trim() === name), longCustomerEmail), false);
  assert.equal(await requestCount(walletAuditUrl), 0);
  await openBatch();
  await waitText('Fixture Driver 0');

  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(base+'__transactions'); await waitText('daily-2026-09-25');
  await page.evaluate(()=>{window.failDrawer=true;}); await openBatch(); await waitText('Driver payouts are unavailable.');
  assert.equal(await page.evaluate(()=>document.body.textContent.includes('internal-secret')),false);
  await page.evaluate(()=>{window.failDrawer=false;}); await click('Retry'); await waitText('Fixture Driver 0');
  await page.evaluate(()=>{window.failList=true;}); await click('All time'); await waitText('Transactions could not be loaded.');
  assert.equal(await page.evaluate(()=>document.body.textContent.includes('internal-secret')),false);
  await page.evaluate(()=>{window.failList=false;}); await click('Try again'); await waitText('daily-2026-09-25');
  assert.deepEqual(errors,[]);
  console.log('PASS: period bounds, summary scope, paging, P2P, inline payout drawers, keyboard actions and safe retries (1440px/768px).');
  console.log('PASS: Wallet Audit and Transactions wallet links, focus restoration, permissions and independent payout and investigation actions (1440px/390px).');
  console.log('PASS: long customer email and wallet name wrap without overlapping statuses or menus (390px).');
  console.log('Screenshots: '+temporary);
} finally { await browser?.close(); await server.close(); }
