import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-reporting-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import Promotions from '/src/pages/services/promotions-page.tsx';
import Referrals from '/src/pages/services/referrals-page.tsx';
import Layout from '/src/components/layout.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import {PageRefreshProvider} from '/src/context/page-refresh-context.tsx';
import api from '/src/api.ts'; import '/src/index.css';
window.requests=[]; window.failReferrals=false;
const basePromo={discountType:'percentage',discountValue:20,minCompletedRidesForPush:0,startsAt:'2026-01-01T00:00:00Z',isActive:true,isReferralPromo:false,createdAt:'2026-01-01T00:00:00Z',discountImpactMwk:600};
const promos=[{...basePromo,id:'cash',code:'CASH',title:'Cash offer',usageCount:7,eligibleRideTypes:'ecoride_fast',eligiblePaymentMethods:'cash'},
 {...basePromo,id:'legacy',code:'LEGACY',title:'Legacy offer',usageCount:4},
 {...basePromo,id:'wallet',code:'WALLET',title:'Wallet offer',usageCount:12,eligibleRideTypes:'all',eligiblePaymentMethods:'wallet'},
 {...basePromo,id:'mobile',code:'MOBILE',title:'Mobile offer',usageCount:8,eligibleRideTypes:'ecoride_corporate',eligiblePaymentMethods:'mobile_money'}];
const rewards=[{id:'reward',name:'Signup reward',rewardType:'signup',prize:5000,budget:100000,maxAwards:20,reservedAwards:10,creditedCount:10,status:'active',startsAt:'2026-01-01T00:00:00Z',endsAt:'2030-01-01T00:00:00Z',discountImpactMwk:7250}];
const referrals=Array.from({length:27},(_,i)=>({id:'ref-'+i,referralCodeId:'code-'+i,code:i<26?'ABC123':'XYZ789',codeIsActive:true,
 referrerUserId:'owner-'+i,referrerName:'Owner '+i,referrerPhone:'+265990000111',referrerWalletHandle:'owner'+i,
 referredUserId:'rider-'+i,referredName:'Rider '+i,referredPhone:'+265990000222',referredWalletHandle:'rider'+i,
 status:i===26?'pending':'completed',referrerReward:2500,referredReward:1000,createdAt:'2026-10-01T10:00:00Z',completedAt:i===26?null:'2026-10-01T10:00:00Z'}));
const shell={totalDrivers:20,totalRiders:100,totalTransactions:178,totalRevenueMwk:1234567,totalRevenueLast30DaysMwk:10000,
 totalDriverPayments:81,driversOwed:2,driversOwing:3,disbursementsRequiringReview:4,totalPromotions:31,activePromotions:1,
 totalReferrals:27,totalFleets:12,activeFleets:1,totalMarketingShowcases:5,activeMarketingShowcases:1,totalWallets:120,totalRides:53,normalRides:50,corporateRides:3};
api.defaults.adapter=async config=>{
 const {method,url,params={}}=config; window.requests.push({url,params,method}); let data;
 if(url.startsWith('/promotions/admin/all')) data=promos;
 else if(url.startsWith('/promotions/admin/stats')) data={mode:params.mode??'legacy',dateBasis:'completion',days:30,totalRedemptions:2,totalDiscountMwk:600,completedServiceFareMwk:2000,completedRiderPayableMwk:1400,topPromos:[],dailyUsage:[]};
 else if(url==='/admin/promotions/special') data=rewards;
 else if(url.startsWith('/admin/creation-drafts/')) data=[];
 else if(url==='/admin/shell-summary') data=shell;
 else if(url==='/admin/referrals') {
  if(window.failReferrals) throw new Error('Fixture unavailable');
  let items=referrals.filter(x=>(!params.search||(x.code+' '+x.referrerName+' '+x.referredName).toLowerCase().includes(params.search.toLowerCase()))&&(!params.status||params.status==='all'||x.status===params.status));
  data={items:items.slice((params.page-1)*params.pageSize,params.page*params.pageSize),totalCount:items.length,page:params.page,pageSize:params.pageSize,
   summary:{totalReferrals:27,completedReferrals:26,pendingReferrals:1,expiredReferrals:0,rewardsCreditedMwk:91000}};
 } else throw new Error('Unexpected fixture request '+url);
 return {data:structuredClone(data),status:200,statusText:'OK',headers:{},config};
};
const h=React.createElement;
const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
const route=new URLSearchParams(location.search).get('page')==='referrals'?'/referrals':'/promotions';
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'admin',firstName:'Fixture',lastName:'Admin',role:'admin',accountContext:'admin',adminRole:'super_admin'},isAuthenticated:true,isLoading:false}},h(MemoryRouter,{initialEntries:[route]},h(PageRefreshProvider,null,h(AdminDialogProvider,null,h(Routes,null,h(Route,{element:h(Layout)},h(Route,{path:'/promotions',element:h(Promotions)}),h(Route,{path:'/referrals',element:h(Referrals)})))))))));
</script></body></html>`;
const server = await createServer({ root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } }, plugins: [react(), {
    name: 'reporting-fixture', configureServer(server) {
      server.middlewares.use('/__reporting', async (req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml('/__reporting', html)); });
    },
  }], server: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage(); const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const base = server.resolvedUrls.local[0] + '__reporting';
  const click = async text => {
    await page.waitForFunction(text => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === text && b.getClientRects().length && !b.closest('[aria-hidden="true"]') && !b.disabled), {}, text);
    await page.evaluate(text => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text && b.getClientRects().length && !b.closest('[aria-hidden="true"]') && !b.disabled).click(), text);
  };
  const metric = async label => page.evaluate(label => [...document.querySelectorAll('[data-tour="page-metrics"] span')].find(e => e.textContent === label)?.previousElementSibling?.textContent?.replace(/\u00a0/g, ' '), label);
  const out = '/tmp/ecoride-reporting-qa'; await fs.mkdir(out, { recursive: true });
  for (const width of [1440, 390]) {
    await page.setViewport({ width, height: 1100 });
    await page.goto(base, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => document.body.textContent.includes('Lifetime allowance uses'));
    assert.equal(await metric('Lifetime allowance uses'), '31');
    for (const label of ['Eligible Ride Types', 'Eligible Payment Methods', 'Redemptions', 'Fast Only', 'Cash Only', 'Corporate Only', 'Mobile Money Only', 'All Normal (Fast & Luxury)', 'All Payment Methods'])
      assert.ok(await page.evaluate(label => document.body.textContent.includes(label), label), label);
    if (width === 1440) {
      const badges = await page.evaluate(() => Object.fromEntries(['/finances', '/finances/transactions', '/finances/disbursements', '/promotions', '/referrals', '/fleets', '/marketing-showcases'].map(path => [path, document.querySelector('a[href="'+path+'"]').textContent.trim()])));
      assert.match(badges['/finances'], /1.2M/); assert.match(badges['/finances/transactions'], /178/);
      assert.match(badges['/finances/disbursements'], /81/); assert.match(badges['/promotions'], /31/);
      assert.match(badges['/referrals'], /27/); assert.match(badges['/fleets'], /12/); assert.match(badges['/marketing-showcases'], /5/);
      const headers = await page.$$eval('#table-promotions-list th', elements => elements.map(e => e.textContent));
      assert.equal(headers.length, 9);
    }
    await page.type('input[placeholder="Search by code, title, or description..."]', 'Cash');
    assert.equal(await metric('Lifetime allowance uses'), '7');
    await click('Clear filters');
    await page.screenshot({ path: path.join(out, 'promotions-'+width+'.png'), fullPage: true });
    if(width===1440) {
      const scroll = await page.$eval('#table-promotions-list', el => { el.scrollLeft = el.scrollWidth; return el.scrollWidth > el.clientWidth; });
      assert.ok(scroll);
      assert.ok(await page.$eval('#table-promotions-list', el => {
        const method=el.querySelector('th:nth-child(6)').getBoundingClientRect();
        const surface=el.getBoundingClientRect(); return method.left >= surface.left && method.right <= surface.right;
      }));
      await page.screenshot({ path: path.join(out, 'promotions-right-'+width+'.png'), fullPage: true });
    }
    await click('Special');
    await page.waitForFunction(() => document.body.textContent.includes('Signup reward'));
    assert.equal(await metric('Discount Impact'), 'MWK 7,250');
    assert.ok(await page.evaluate(() => document.body.textContent.includes('Discount Impact · Lifetime consumed credit')));
    await page.screenshot({ path: path.join(out, 'rewards-'+width+'.png'), fullPage: true });
    await page.goto(base+'?page=referrals', { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => document.body.textContent.includes('Rider 0'));
    assert.equal(await metric('Total Referrals'), '27'); assert.equal(await metric('Rewards Credited'), 'MWK 91,000');
    await page.screenshot({ path: path.join(out, 'referrals-'+width+'.png'), fullPage: true });
    const card = width === 1440 ? '#table-referrals-list tbody tr' : '.admin-mobile-data-card';
    await page.focus(card); await page.keyboard.press('Enter');
    await page.waitForSelector('[role="dialog"]');
    assert.ok(await page.$eval('[role="dialog"]', e => e.textContent.includes('Referral Details') && e.textContent.includes('Owner 0')));
    await page.screenshot({ path: path.join(out, 'referral-details-'+width+'.png'), fullPage: true });
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    await page.click('button[aria-label="Referral status"]'); await click('Pending');
    await page.waitForFunction(() => document.body.textContent.includes('Rider 26'));
    assert.equal(await metric('Total Referrals'), '27');
    await click('Clear filters');
    // Use the shared pagination controls.
    await click('Next');
    await page.waitForFunction(() => document.body.textContent.includes('Page 2 of 2'));
    assert.ok(await page.evaluate(() => window.requests.some(r => r.url === '/admin/referrals' && r.params.page === 2)));
    await page.type('input[aria-label="Search referrals"]', 'XYZ789');
    await page.waitForFunction(() => document.body.textContent.includes('Page 1 of 1'));
    assert.equal(await metric('Total Referrals'), '27');
    if(width===1440) {
      await click('Clear filters'); await page.click('#table-referrals-list th:nth-child(5) button');
      await page.waitForFunction(() => window.requests.some(r => r.url === '/admin/referrals' && r.params.sortBy === 'referrer_reward'));
    }
    await page.evaluate(() => { window.failReferrals = true; });
    if (width === 1440) await page.click('button[title="Refresh page level data"]');
    else await page.type('input[aria-label="Search referrals"]', 'x');
    await page.waitForFunction(() => document.body.textContent.includes('Unable to load referrals'));
    await page.evaluate(() => { window.failReferrals = false; }); await click('Retry');
    await page.waitForFunction(() => !document.body.textContent.includes('Unable to load referrals'));
  }
  assert.deepEqual(errors, []);
  console.log('Promotion/reward metrics, eligibility columns, all-time sidebar totals, and referral sorting/search/paging/details/error recovery passed at 1440px and 390px.');
} finally { await browser?.close(); await server.close(); await fs.rm(temporary, { recursive: true, force: true }); }
