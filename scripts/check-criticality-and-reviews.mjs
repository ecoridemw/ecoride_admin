// Real admin components with local HTTP fixtures; no production traffic.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-criticality-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import CriticalityCentrePage from '/src/pages/services/criticality-centre-page.tsx';
import {DriverReviewMetadata} from '/src/pages/user-centre/pending-drivers-page.tsx';
import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;window.requests=[];window.instance=crypto.randomUUID();
const mode=new URLSearchParams(location.search).get('mode');
window.cases=Array.from({length:261},(_,i)=>({id:'case-'+i,caseNumber:1000+i,status:i<20?'resolved':i<30?'assigned':'new',severity:i<8?'p1':'p3',priorityScore:1,source:'fixture',summary:'Case '+i,category:'oauth_phone_missing',userName:'Customer '+i,userEmail:'fixture@example.test',phoneVerified:false,createdAt:'2026-09-24T07:48:54Z',updatedAt:new Date(Date.UTC(2026,9,5,10,i)).toISOString(),amountAtRisk:i,currency:'MWK',events:[]}));
if(mode==='ping')Object.assign(window.cases[260],{category:'driver_safety_ping',severity:'p0',driverId:'ping-driver',rideId:'ping-ride',events:[{id:'ping-event',eventType:'driver_safety_ping',actorType:'driver',note:'Last location: https://maps.google.com/?q=-15.818741,35.004541',createdAt:'2026-10-05T18:34:46Z'}]});
window.driverDetails={
 'ping-driver':{id:'ping-driver',phone:'+265 991 234 567'},
 approved:{id:'approved',approvalStatus:'approved',approvedAt:'2026-10-05T18:34:46Z',createdAt:'2026-09-29T07:04:46Z'},
 rejected:{id:'rejected',approvalStatus:'rejected',approvedAt:'2026-09-25T07:04:46Z',registrationRejectedAt:'2026-10-05T18:40:00Z',createdAt:'2026-09-29T07:04:46Z'},
 missing:{id:'missing',approvalStatus:'approved',approvedAt:null,updatedAt:'2026-10-05T19:00:00Z',createdAt:'2026-09-29T07:04:46Z'},
};
api.defaults.adapter=async config=>{window.requests.push({url:config.url,params:config.params});let data={};
 if(config.url.endsWith('/tracking-link')){if(window.failTracking)throw new Error('Fixture tracking failure');data={trackingUrl:'https://tracking.example.test/ride'};}
 else if(config.url==='/admin/criticality/cases'){
  const page=Number(config.params.page),pageSize=Math.min(100,Number(config.params.pageSize));
  if(window.failPage===page)throw new Error('Fixture page failure');
  data={items:window.cases.slice((page-1)*pageSize,page*pageSize).map(c=>({...c})),totalCount:window.cases.length,page,pageSize};
 }else if(config.url.startsWith('/admin/criticality/cases/')){
  data={...window.cases.find(c=>c.id===config.url.split('/').pop())};
 }else if(config.url.startsWith('/admin/drivers/'))data=window.driverDetails[config.url.split('/').pop()];
 return {data,status:200,statusText:'OK',headers:{},config};
};
window.client=new QueryClient({defaultOptions:{queries:{retry:false}}});
const driver=(id,extra={})=>({id,approvalStatus:'approved',createdAt:'2026-09-29T07:04:46Z',updatedAt:'2026-09-29T07:04:46Z',...extra});
const reviews=h('div',null,
 h('section',{id:'approved'},h(DriverReviewMetadata,{driver:driver('approved')})),
 h('section',{id:'approved-copy'},h(DriverReviewMetadata,{driver:driver('approved')})),
 h('section',{id:'rejected'},h(DriverReviewMetadata,{driver:driver('rejected',{approvalStatus:'rejected',rejectionReason:'Fixture rejection'})})),
 h('section',{id:'missing'},h(DriverReviewMetadata,{driver:driver('missing')})),
 h('section',{id:'summary'},h(DriverReviewMetadata,{driver:driver('summary',{approvedAt:'2026-10-05T18:34:46Z'})})),
 h('section',{id:'summary-rejected'},h(DriverReviewMetadata,{driver:driver('summary-rejected',{approvalStatus:'rejected',approvedAt:'2026-09-25T07:04:46Z',registrationRejectedAt:'2026-10-05T18:40:00Z'})})),
);
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:window.client},h(AuthContext.Provider,{value:{user:{id:'admin-fixture',role:'admin',adminRole:'super_admin',accountContext:'admin'}}},h(MemoryRouter,{initialEntries:['/criticality'+((mode==='deep-link'||mode==='ping')?'?case=case-260':'')]},h(AdminDialogProvider,null,mode==='reviews'?reviews:h(CriticalityCentrePage))))));
</script></body></html>`;

const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  plugins: [
    { name: 'review-test-export', enforce: 'pre', transform(code, id) {
      if (id.split('?')[0].endsWith('/src/pages/user-centre/pending-drivers-page.tsx')) {
        return code + '\nexport { DriverReviewMetadata };';
      }
    } },
    react(),
    { name: 'criticality-fixture', configureServer(server) {
      server.middlewares.use('/__criticality_check', async (req, res) => {
        res.setHeader('Content-Type', 'text/html');
        res.end(await server.transformIndexHtml('/__criticality_check', html));
      });
    } },
  ],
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
  await page.setViewport({ width: 1440, height: 1000 });
  await page.emulateTimezone('Africa/Blantyre');
  const rows = () => page.$$eval('#table-criticality-cases tbody tr', nodes => nodes.map(n => n.textContent));
  const clickButton = label => page.evaluate(label => {
    const button = [...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith(label));
    if (!button) throw new Error('Missing button: '+label);
    button.click();
  }, label);

  await page.goto(base + '__criticality_check');
  await page.waitForFunction(() => document.querySelectorAll('#table-criticality-cases tbody tr').length === 261);
  assert.ok((await rows())[0].includes('CR-1260'), 'Newest audit from the third API page appears first');
  assert.deepEqual(await page.evaluate(() => window.requests.filter(r => r.url === '/admin/criticality/cases').map(r => r.params.page)), [1, 2, 3]);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('button')].some(b => b.textContent.replace(/\s/g,'') === 'AllCases261')));
  assert.ok(await page.evaluate(() => document.body.textContent.includes('241')), 'Open count covers every page');
  await page.type('input[placeholder^="Search by CR#"]', 'CR-1245');
  await page.waitForFunction(() => document.querySelectorAll('#table-criticality-cases tbody tr').length === 1 && document.querySelector('#table-criticality-cases tbody').textContent.includes('CR-1245'));
  await page.$eval('input[placeholder^="Search by CR#"]', input => { const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(input,'');input.dispatchEvent(new Event('input',{bubbles:true})); });
  await clickButton('New');
  await page.waitForFunction(() => document.querySelectorAll('#table-criticality-cases tbody tr').length === 231);
  const requestsBefore = await page.evaluate(() => window.requests.length);
  await page.click('#table-criticality-cases tbody tr');
  await page.waitForSelector('#criticality-case-title');
  assert.equal(await page.$eval('#criticality-case-title', n => n.textContent), 'CR-1260');
  const instance = await page.evaluate(() => window.instance);
  await page.evaluate(() => {
    window.cases[260].status='verifying';
    window.cases.push({...window.cases[260],id:'case-261',caseNumber:1261,status:'new',updatedAt:'2026-10-06T10:00:00Z'});
  });
  // Actual production interval, without a hub event or manual reload.
  await page.waitForFunction(() => document.querySelector('#table-criticality-cases tbody').textContent.includes('CR-1261') && !document.querySelector('#table-criticality-cases tbody').textContent.includes('CR-1260'), { timeout: 22000 });
  await page.waitForFunction(() => document.querySelector('[aria-modal="true"]')?.textContent.includes('verifying'), { timeout: 5000 });
  assert.equal(await page.evaluate(() => window.instance), instance);
  assert.ok((await page.evaluate(() => window.requests.length)) > requestsBefore, 'Polling refetches the active list and drawer');
  assert.equal((await rows()).length, 231, 'Active status tab updates as cases leave and enter it');
  await page.click('[aria-label="Close case portal"]');
  await page.evaluate(() => { window.failPage=2;return window.client.invalidateQueries({queryKey:['criticality']}); });
  await page.waitForSelector('[role="alert"]');
  assert.ok(await page.$eval('[role="alert"]', n => n.textContent.includes('Showing the last loaded cases')));
  assert.equal((await rows()).length, 231, 'A later-page failure retains the complete previous snapshot');
  await page.evaluate(() => { window.failPage=null;window.cases=[];return window.client.invalidateQueries({queryKey:['criticality']}); });
  await page.waitForFunction(() => document.querySelector('#table-criticality-cases tbody').textContent.includes('No criticality cases found'));

  await page.goto(base + '__criticality_check?mode=deep-link');
  await page.waitForSelector('#criticality-case-title');
  assert.equal(await page.$eval('#criticality-case-title', n => n.textContent), 'CR-1260', 'Email link opens a case outside the first API page');

  await page.goto(base + '__criticality_check?mode=ping');
  await page.waitForSelector('a[href="tel:+265991234567"]');
  const pingPanel = await page.$eval('[aria-modal="true"]', node => node.textContent);
  for (const label of ['Refund to source', 'Refund to wallet', 'Manual wallet withdrawal', 'Notify rider by', 'Claim', 'Resolve', 'Financial actions require']) {
    assert.ok(!pingPanel.includes(label), `Safety pings do not show ${label}`);
  }
  assert.equal(await page.$eval('a[href^="/rides-activity"]', node => node.getAttribute('href')), '/rides-activity?search=ping-ride');
  const mapHref = await page.$eval('a[href^="https://www.google.com/maps"]', node => node.href);
  assert.equal(new URL(mapHref).searchParams.get('query'), '-15.818741,35.004541');
  await page.evaluate(() => {
    window.open = () => ({closed:false,opener:null,location:{replace: url => {window.openedTracking=url;}},close:()=>{window.closedTracking=true;}});
  });
  await clickButton('View live ride');
  await page.waitForFunction(() => window.openedTracking === 'https://tracking.example.test/ride');
  assert.ok(await page.evaluate(() => window.requests.some(r => r.url === '/admin/rides/ping-ride/tracking-link')));
  await page.evaluate(() => { window.failTracking=true; });
  await clickButton('View live ride');
  await page.waitForFunction(() => document.querySelector('[aria-modal="true"] [role="alert"]')?.textContent.includes('Could not open live tracking'));
  assert.ok(await page.evaluate(() => window.closedTracking));
  await page.evaluate(() => {
    window.cases[260].events[0].note='Last location: https://maps.google.com/?q=91,35';
    window.cases[260].rideId=null;
    window.driverDetails['ping-driver'].phone=null;
    return Promise.all([window.client.invalidateQueries({queryKey:['criticality']}),window.client.invalidateQueries({queryKey:['driver']})]);
  });
  await page.waitForFunction(() => document.querySelector('[aria-modal="true"]')?.textContent.includes('Phone unavailable'));
  assert.ok(await page.$eval('[aria-modal="true"]', node => node.textContent.includes('Location unavailable')));
  assert.equal(await page.$$eval('[aria-modal="true"] a[href^="tel:"], [aria-modal="true"] a[href^="https://www.google.com/maps"]', nodes => nodes.length), 0);
  assert.ok(await page.$$eval('[aria-modal="true"] button', nodes => nodes.filter(n => n.textContent.startsWith('View live')).every(n => n.disabled)));

  await page.goto(base + '__criticality_check?mode=reviews');
  await page.waitForFunction(() => !document.body.textContent.includes('Loading…'));
  const reviewText = id => page.$eval('#'+id, n => n.textContent);
  assert.match(await reviewText('approved'), /05-10-2026, 20:34:46/);
  assert.match(await reviewText('approved-copy'), /05-10-2026, 20:34:46/);
  assert.match(await reviewText('rejected'), /05-10-2026, 20:40:00/);
  assert.match(await reviewText('rejected'), /Fixture rejection/);
  assert.equal(await reviewText('missing'), 'Reviewed: —', 'Missing decisions never use registration/update dates');
  assert.match(await reviewText('summary'), /05-10-2026, 20:34:46/);
  assert.match(await reviewText('summary-rejected'), /05-10-2026, 20:40:00/);
  const detailRequests = await page.evaluate(() => window.requests.filter(r => r.url.startsWith('/admin/drivers/')).map(r => r.url));
  assert.equal(detailRequests.filter(url => url.endsWith('/approved')).length, 1, 'Responsive copies share the driver query cache');
  assert.ok(!detailRequests.some(url => url.includes('/summary')), 'Existing decision metadata needs no detail fetch');
  assert.deepEqual(errors, []);
  console.log('Passed: safety-ping actions, phone/maps links, missing data and tracking failures; all-page criticality search/counts/sort, live status/list/detail polling, failure retention, empty results, email deep link and real driver review timestamps.');
} finally {
  await browser?.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
