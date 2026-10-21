import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-reallocation-'));
const captures = path.join(temporary, 'screenshots');
await fs.mkdir(captures);
const csv = path.join(temporary, 'riders.csv');
await fs.writeFile(csv, 'Full name,Email\nReturning Rider,returning@example.test\n');
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {SpecialRewards} from '/src/components/special-rewards.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import api from '/src/api.ts'; import '/src/index.css';
const params=new URLSearchParams(location.search); window.requests=[];
const campaign={id:'campaign',actorId:'admin',name:'Welcome reward',rewardType:'upload',prize:5000,budget:15000,maxAwards:3,
 reservedAmount:15000,reservedAwards:3,creditedCount:3,status:params.get('status')||'draw_review',requiresApproval:true,termsHash:'terms',
 drawBatchId:'original',drawStatus:'completed',startsAt:'2026-09-01T12:00:00Z',endsAt:'2099-01-01T12:00:00Z',createdAt:'2026-09-01T12:00:00Z',
 availableCredit:12000,frozenCredit:0,removedCredit:0,rideReservedCredit:0,discountImpactMwk:3000};
const sources=[{grantId:'grant',recipientId:'original-recipient',userId:'returning',name:'Returning Rider',amount:5000}];
const funding={campaignId:'campaign',expectedTermsHash:'terms',rewardType:'raffle',reclaimedAmount:params.has('empty')?0:5000,sources:params.has('empty')?[]:sources};
let allocation;
api.defaults.adapter=async config=>{
 const url=config.url,method=config.method,body=typeof config.data==='string'?JSON.parse(config.data):config.data;
 window.requests.push({url,method,body}); let data;
 if(url==='/admin/promotions/special') data=[campaign];
 else if(url==='/admin/creation-drafts/reward') data=[];
 else if(url==='/admin/promotions/special/campaign/reallocation') {
  if(params.has('fail')) throw {response:{status:500,data:{error:'internal-secret'}}};
  if(method==='get') data=funding;
  else {
   allocation={id:'round',actorId:'admin',status:'preview',reason:'Reallocated reward: Welcome reward',amountPerUser:body.prize,budget:5000,
    totalAmount:body.prize*body.maxAwards,recipientCount:body.maxAwards,creditedCount:0,failedCount:0,pushAcceptedCount:0,pushPendingCount:0,
    requiresApproval:true,snapshotHash:'snapshot',createdAt:new Date().toISOString(),expiresAt:'2099-01-01T12:00:00Z',reallocation:{...funding,rewardType:body.rewardType}};
   campaign.additionalAllocationIds=['round']; data=allocation;
  }
 }
 else if(url==='/admin/wallets/allocations/search') data={items:[{userId:'returning',name:'Returning Rider',walletHandle:'returning',balance:5000,rating:5,trips:2,spend:0}],totalCount:1,page:1,pageSize:20};
 else if(url==='/admin/rider-imports/preview') data={id:'import',snapshotHash:'import-hash',expiresAt:'2099-01-01T12:00:00Z',canPrepareAccounts:true,defaultClaimDays:14,
  rows:[{id:'row',rowNumber:2,sheet:'Sheet1',name:'Returning Rider',email:'returning@example.test',userId:'returning',status:'matched',reason:'Matched rider'}]};
 else if(url==='/admin/wallets/allocations/round') data=allocation;
 else if(url==='/admin/wallets/allocations/round/recipients') data={items:[{id:'new-recipient',userId:'returning',name:'Returning Rider',amount:allocation.amountPerUser,status:'pending',pushStatus:'not_due'}],totalCount:1,page:1,pageSize:20};
 else throw new Error('Unexpected fixture request '+url);
 return {data:structuredClone(data),status:200,statusText:'OK',headers:{},config};
};
const h=React.createElement;
const cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
const user={id:'admin',role:'admin',accountContext:'admin',adminRole:params.get('role')||'super_admin'};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:cache},h(AuthContext.Provider,{value:{user}},h(MemoryRouter,null,h(AdminDialogProvider,null,h(SpecialRewards))))));
</script></body></html>`;
const server = await createServer({ root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } }, plugins: [react(), { name: 'reallocation-fixture', configureServer(server) {
    server.middlewares.use('/__reallocation', async (req, res) => {
      res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml('/__reallocation', html));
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
  const open = async (query = '') => {
    await page.goto(base + '__reallocation' + query);
    await page.waitForSelector('[aria-label="View reward Welcome reward"]');
    await page.evaluate(() => [...document.querySelectorAll('[aria-label="View reward Welcome reward"]')].find(b => b.getClientRects().length).click());
    await page.waitForSelector('#special-reward-review-title');
  };
  const input = async (selector, value) => page.$eval(selector, (el, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  const shell = () => page.$eval('[aria-labelledby="special-reward-create-title"]', el => {
    const style = getComputedStyle(el), header = el.querySelector('header'), form = el.querySelector('form');
    return { maxWidth: style.maxWidth, color: style.color, background: style.backgroundColor,
      padding: getComputedStyle(form).padding, header: header.className };
  });
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 1000 });
    await page.goto(base + '__reallocation'); await click('Create Special Reward');
    const reference = await shell();
    assert.ok(await page.evaluate(() => document.body.textContent.includes('New-signup reward')));
    await page.screenshot({ path: path.join(captures, 'create-' + width + '.png'), fullPage: true });
    await click('Close');
    await open(); await click('Reallocate unused rewards');
    await page.waitForFunction(() => document.body.textContent.includes('1 untouched awards'));
    assert.deepEqual(await shell(), reference);
    assert.equal(await page.evaluate(() => document.body.textContent.includes('New-signup reward')), false);
    assert.equal(await page.$eval('#special-reward-name', el => el.readOnly), true);
    assert.equal(await page.$eval('#special-reward-prize', el => el.readOnly && el.value === '5000'), true);
    assert.equal(await page.$eval('#special-reward-budget', el => el.readOnly && el.value === '5000'), true);
    assert.equal(await page.$eval('#special-reward-start-date', el => el.readOnly), true);
    await input('#special-reward-awards', '2');
    await page.waitForFunction(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Review reallocation').disabled);
    await input('#special-reward-awards', '1');
    await page.screenshot({ path: path.join(captures, 'reallocate-' + width + '.png'), fullPage: true });
    await click('Review reallocation');
    await page.waitForSelector('[aria-label="Awards to reclaim"]');
    const posted = await page.evaluate(() => window.requests.find(r => r.method === 'post' && r.url.endsWith('/reallocation')).body);
    assert.equal(posted.rewardType, 'raffle'); assert.equal(posted.maxAwards, 1); assert.equal(posted.expectedTermsHash, 'terms');
    assert.equal('budget' in posted, false); assert.equal('startsAt' in posted, false);
    await page.click('[aria-label="Awards to reclaim"] summary');
    await page.screenshot({ path: path.join(captures, 'review-' + width + '.png'), fullPage: true });
    assert.equal(await page.evaluate(() => window.requests.some(r => /\/(submit|approve|otp)$/.test(r.url))), false);

    await open(); await click('Reallocate unused rewards'); await click('Selected riders');
    await page.waitForSelector('input[type="checkbox"]'); await page.click('input[type="checkbox"]');
    await click('Review reallocation'); await page.waitForSelector('[aria-label="Awards to reclaim"]');
    assert.deepEqual(await page.evaluate(() => window.requests.find(r => r.method === 'post' && r.url.endsWith('/reallocation')).body.userIds), ['returning']);

    await open(); await click('Reallocate unused rewards'); await click('Uploaded list (CSV / XLSX)');
    await (await page.$('input[type="file"]')).uploadFile(csv);
    await click('Preview and match riders'); await click('Review reallocation');
    await page.waitForSelector('[aria-label="Awards to reclaim"]');
    const uploaded = await page.evaluate(() => window.requests.find(r => r.method === 'post' && r.url.endsWith('/reallocation')).body);
    assert.equal(uploaded.rewardType, 'upload'); assert.equal(uploaded.importReviewId, 'import'); assert.deepEqual(uploaded.importRowIds, ['row']);

    await open(); await click('Reallocate unused rewards'); await click('Close');
    assert.equal(await page.evaluate(() => window.requests.some(r => r.method === 'post')), false);
    await open('?empty'); await click('Reallocate unused rewards');
    await page.waitForFunction(() => document.body.textContent.includes('0 untouched awards'));
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Review reallocation').disabled), true);
    await open('?fail'); await click('Reallocate unused rewards');
    await page.waitForFunction(() => document.body.textContent.includes('Special rewards are unavailable'));
    assert.equal(await page.evaluate(() => document.body.textContent.includes('internal-secret')), false);
    for (const query of ['?role=admin', '?status=paused', '?status=stopped']) {
      await open(query);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].some(b => b.textContent === 'Reallocate unused rewards')), false);
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS: three reallocation methods, previous recipient, source review, credit cap, cancellation, safe failures, permissions and desktop/mobile reference shell.');
  console.log('Screenshots: ' + captures);
} finally {
  await browser?.close(); await server.close();
}
