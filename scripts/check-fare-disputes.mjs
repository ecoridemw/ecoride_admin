// Local synthetic cases only. The adapter intercepts intake; no real case, refund or message is sent.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-dispute-qa-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,useLocation} from 'react-router-dom';import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';import {AuthContext} from '/src/context/auth-context-state.ts';
import {FareDisputePanel} from '/src/components/fare-dispute-panel.tsx';import {FareDisputeEvidence} from '/src/components/fare-dispute-evidence.tsx';import RidesActivityPage from '/src/pages/rides/rides-activity-page.tsx';
import api from '/src/api.ts';import '/src/index.css';const h=React.createElement,params=new URLSearchParams(location.search),mode=params.get('case');window.intakeCalls=[];window.lookupFailed=false;
const ride={id:'ride-fixture',riderId:'rider-fixture',riderName:'Synthetic Rider',driverId:'driver-fixture',driverName:'Synthetic Driver',status:'completed',rideType:'ecoride_fast',paymentType:'cash',paymentStatus:'completed',requestedAt:'2026-10-25T08:00:00Z',createdAt:'2026-10-25T08:00:00Z',fare:3500,serviceFare:5000,originalFare:5000,actualFare:3500,waitingFee:2500,actualCashCollected:3500,changeGiven:0,referralBalanceUsed:1500,walletReservationStatus:'settled',dispatchOffers:[],adjustments:[]};
const item={id:'case-fixture',caseNumber:42,category:'fare_dispute',status:'assigned',summary:'Synthetic fare dispute'};
api.defaults.adapter=async config=>{const url=config.url.split('?')[0];let data;
 if(url==='/admin/rides/activity')data={items:[{activityType:'ride',ride}],metrics:{requestedRideCount:1,estimatedIntentCount:2,conversionRatePercent:50},page:1,pageSize:100,totalPages:1,totalCount:1};
 else if(url==='/admin/criticality/cases'){
  if(mode==='lookup-error'&&!window.lookupFailed){window.lookupFailed=true;throw new Error('Synthetic lookup error');}
  data={items:mode==='existing'?[item]:[],page:1,pageSize:1,totalCount:mode==='existing'?1:0};
 }else if(url==='/admin/criticality/cases/fare-disputes'){
  const body=JSON.parse(config.data);window.intakeCalls.push({body,key:config.headers.get('Idempotency-Key')});
  if(mode==='retry'&&window.intakeCalls.length===1)throw new Error('Synthetic lost response');
  if(mode==='pending')await new Promise(resolve=>{window.releaseIntake=resolve;});data=item;
 }else if(url==='/admin/rides/ride-fixture/history')data={timeline:[],ratings:[]};
 else throw new Error('Unexpected fixture request '+url);
 return {data,status:200,statusText:'OK',headers:{},config};};
function Observer(){window.observedRoute=useLocation().pathname;return null;}
function Harness(){const [open,setOpen]=React.useState(false);return h(React.Fragment,null,h('button',{id:'launch',onClick:()=>setOpen(true)},'Open dispute'),open&&h(FareDisputePanel,{ride,onClose:()=>setOpen(false)}));}
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(MemoryRouter,null,h(AuthContext.Provider,{value:{user:{id:'admin-fixture',role:'admin',adminRole:'super_admin',accountContext:'admin'},isAuthenticated:true}},h(AdminDialogProvider,null,h(Observer),mode==='entry'?h(RidesActivityPage):mode==='evidence'?h(FareDisputeEvidence,{rideId:ride.id}):h(Harness))))));
</script></body></html>`;
const server = await createServer({ root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } }, define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  plugins: [react(), { name: 'fare-dispute-fixture', configureServer(server) { server.middlewares.use('/__dispute', async (req, res) => {
    res.setHeader('Content-Type', 'text/html');res.end(await server.transformIndexHtml('/__dispute', html));
  }); } }], server: { host: '127.0.0.1', port: 0 } });
let browser, page;
const errors = [];
try {
  await server.listen();const base = server.resolvedUrls.local[0];browser = await puppeteer.launch({ headless: true });page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);page.on('request', request => new URL(request.url()).origin === new URL(base).origin ? request.continue() : request.abort());
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const click = async text => {
    await page.waitForFunction(text => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === text && !button.disabled && button.getClientRects().length), {}, text);
    await page.evaluate(text => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === text && !button.disabled && button.getClientRects().length).click(), text);
  };
  const visit = async mode => { await page.goto(`${base}__dispute?case=${mode}`);await page.waitForFunction(() => Array.isArray(window.intakeCalls)); };
  const open = async mode => { await visit(mode);await page.click('#launch');await page.waitForSelector('[role="dialog"]'); };
  await visit('entry');await page.waitForSelector('[aria-label="More actions"]');await page.click('[aria-label="More actions"]');await click('Open fare dispute');await page.waitForSelector('textarea');
  await page.type('textarea', 'Synthetic complaint about cash and wallet funding.');
  await page.keyboard.press('Escape');await page.waitForFunction(() => document.querySelectorAll('[role="dialog"]').length === 2);
  await page.keyboard.press('Escape');await page.waitForFunction(() => document.querySelectorAll('[role="dialog"]').length === 1);
  assert.match(await page.$eval('textarea', element => element.value), /Synthetic complaint/);
  await open('existing');await page.waitForSelector('a[href*="case-fixture"]');assert.equal(await page.$('button[type="submit"]'), null);
  await open('lookup-error');await page.waitForSelector('[role="alert"]');await click('Retry');await page.waitForSelector('textarea');
  await open('retry');await page.waitForSelector('textarea');await page.type('textarea', 'A synthetic disputed waiting fee.');
  await page.type('input[type="number"]', '99999');await click('Open dispute case');await page.waitForSelector('[role="alert"]');await click('Open dispute case');
  await page.waitForFunction(() => window.observedRoute === '/criticality');
  const calls = await page.evaluate(() => window.intakeCalls);assert.equal(calls.length, 2);assert.equal(calls[0].key, calls[1].key);
  assert.deepEqual(calls[1].body, { rideId: 'ride-fixture', complaintType: 'fare_difference', description: 'A synthetic disputed waiting fee.', reportedAmount: 99999 });
  await open('pending');await page.waitForSelector('textarea');await page.type('textarea', 'Synthetic pending intake.');await click('Open dispute case');
  await page.waitForFunction(() => typeof window.releaseIntake === 'function');await page.keyboard.press('Escape');
  assert.equal(await page.$$eval('[role="dialog"]', elements => elements.length), 1);
  assert.equal(await page.$eval('[aria-label="Close fare dispute"]', element => element.disabled), true);
  await page.evaluate(() => window.releaseIntake());await page.waitForFunction(() => window.observedRoute === '/criticality');
  await visit('evidence');await page.waitForFunction(() => document.body.innerText.includes('Payment and Fare'));
  const body = await page.$eval('body', element => element.innerText);assert.match(body, /Waiting Fee/);assert.match(body, /MWK\s*2,500/);assert.match(body, /not proof of the quote/);
  for (const width of [1440, 1024, 768, 375]) for (const dark of [false, true]) {
    await page.setViewport({ width, height: 900 });await open('new');await page.waitForSelector('textarea');
    await page.evaluate(dark => document.documentElement.classList.toggle('dark', dark), dark);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.keyboard.press('Escape');await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    assert.equal(await page.evaluate(() => document.activeElement.id), 'launch');
  }
  assert.deepEqual(errors, []);console.log('PASS: fare-dispute entry, dirty/pending close guards, existing-case reuse, lookup retry, stable intake request identity, exact reported payload, recorded fare evidence and responsive layout.');
} catch (error) {
  if (page) console.error('Synthetic dispute diagnostics:', { errors, body: await page.$eval('body', element => element.innerText.slice(0, 2000)) });
  throw error;
} finally { await browser?.close();await server.close();await rm(temporary, { recursive: true, force: true }); }
