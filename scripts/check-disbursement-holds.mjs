// Targeted panel fixtures only. Every API request uses the local Axios adapter.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-disbursement-qa-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {TargetedDisbursementDialog} from '/src/components/targeted-disbursement-dialog.tsx';
import {describeDriverPayoutHolds,describeHoldTiming} from '/src/utils/disbursement-hold-feedback.ts';
import api from '/src/api.ts'; import {AxiosError} from 'axios'; import '/src/index.css';
window.describeDriverPayoutHolds=describeDriverPayoutHolds;window.describeHoldTiming=describeHoldTiming;
window.requests=[];window.completed=[];window.panelClosed=false;
const mode=new URLSearchParams(location.search).get('mode') || 'conflict';
const holdUntil=new Date(Date.now()+7200000).toISOString();
api.defaults.adapter=async config=>{
 window.requests.push({url:config.url,method:config.method,data:config.data});
 let data={};
 if(config.url==='/admin/drivers/driver') data={id:'driver',disbursementHoldUntil:holdUntil,disbursementHoldReason:'Payout method changed; security cooldown in progress.'};
 else if(config.url==='/auth/request-otp') data={message:'Code sent'};
 else if(config.url==='/auth/verify-otp') data={verified:true};
 else if(config.url==='/admin/finances/disbursement-runs/targeted') {
  if(mode==='conflict') throw new AxiosError('Request failed with status code 409','ERR_BAD_REQUEST',config,null,{data:{error:'Fixture Driver: Identity review pending. This hold expires at 22-10-2026 12:00:00 UTC.'},status:409,statusText:'Conflict',headers:{},config});
  data={id:'batch',status:mode==='provider'?'completed_with_failures':'processing',eligibleDriverCount:1};
 } else if(config.url==='/admin/finances/disbursement-batches/batch') data={disbursements:[{driverId:'driver',driverName:'Fixture Driver',status:mode==='provider'?'failed':'submitted',failureMessage:mode==='provider'?'Payout account rejected by the provider.':null}]};
 else throw new Error('Unexpected fixture request: '+config.url);
 return {data,status:200,statusText:'OK',headers:{},config};
};
const h=React.createElement;
const driver={driverId:'driver',driverName:'Fixture Driver',matureAvailableBalance:5000,currentNetBalance:5000,pendingReservedAmount:0,position:'owed',eligibleForDisbursement:false,ineligibilityReason:'An active disbursement hold is applied.',disbursementHoldUntil:holdUntil,payoutMethodType:'mobile_money',payoutMethodMasked:'****1234'};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(AuthContext.Provider,{value:{user:{id:'admin',email:'admin@example.test',role:'admin',adminRole:'super_admin'}}},h(MemoryRouter,null,h(TargetedDisbursementDialog,{drivers:[driver],onClose:()=>window.panelClosed=true,onCompleted:message=>window.completed.push(message)})))));
</script></body></html>`;
const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  plugins: [react(), { name: 'disbursement-fixture', configureServer(server) {
    server.middlewares.use('/__disbursement_check', async (_req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(await server.transformIndexHtml('/__disbursement_check', html));
    });
  } }],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  resolve: { alias: { '@': path.join(root, 'src') } },
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true, timeout: 120000 });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', request => new URL(request.url()).origin === new URL(base).origin ? request.continue() : request.abort());
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('ecoride_admin_token', 'fixture');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3600000).toISOString());
  });
  const click = async text => {
    await page.waitForFunction(t => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === t && !b.disabled), {}, text);
    await page.evaluate(t => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === t).click(), text);
  };
  for (const mode of ['conflict', 'provider', 'success']) {
    await page.goto(base + '__disbursement_check?mode=' + mode);
    await page.waitForFunction(() => document.body.innerText.includes('Manual admin disbursement bypasses this method-change hold.'));
    const text = await page.$eval('[role="dialog"]', el => el.textContent);
    assert.match(text, /Payout method changed; security cooldown in progress/);
    assert.match(text, /Releases at \d{2}-\d{2}-\d{4}.*in 2h/);
    await click('Send verification code');
    await page.waitForSelector('input[inputmode="numeric"]');
    await page.type('input[inputmode="numeric"]', '123456', { delay: 100 });
    await click('Trigger disbursement');
    if (mode === 'conflict') await page.screenshot({ path: '/tmp/ecoride-disbursement-panel.png', fullPage: true });
    if (mode === 'success') {
      await page.waitForFunction(() => window.panelClosed);
      assert.equal(await page.evaluate(() => window.completed.length), 1);
    } else {
      await page.waitForSelector('[data-action-snackbar="error"]');
      const error = await page.$eval('[data-action-snackbar="error"]', el => el.textContent);
      assert.match(error, mode === 'conflict' ? /Identity review pending/ : /Payout account rejected/);
      assert.doesNotMatch(error, /status code 409/);
      assert.equal(await page.evaluate(() => window.panelClosed), false);
      assert.equal(await page.evaluate(() => window.completed.length), 0);
    }
  }
  const feedback = await page.evaluate(() => {
    const now = Date.now();
    return {
      indefinite: window.describeDriverPayoutHolds({ accessRestriction: { isRestricted: true, reasonType: 'other', customReason: 'Compliance review', restrictedCapabilities: ['payouts'] } }, now),
      nonPayout: window.describeDriverPayoutHolds({ accessRestriction: { isRestricted: true, reasonType: 'other', restrictedCapabilities: ['go_online'] } }, now),
      unknown: window.describeDriverPayoutHolds({ disbursementHoldUntil: new Date(now + 60000).toISOString(), disbursementHoldReason: 'Suspicious payout method requires investigation' }, now),
      expired: window.describeDriverPayoutHolds({ disbursementHoldUntil: new Date(now - 1).toISOString(), disbursementHoldReason: 'Finance review' }, now),
    };
  });
  assert.match(feedback.indefinite[0], /Compliance review.*No automatic expiry.*cannot bypass/);
  assert.deepEqual(feedback.nonPayout, []);
  assert.match(feedback.unknown[0], /cannot bypass/);
  assert.deepEqual(feedback.expired, []);
  assert.deepEqual(errors, []);
  console.log('PASS: hold reason/countdown/bypass, indefinite and unrelated restrictions, expiry, 409 snackbar, provider-failure snackbar, successful trigger.');
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
