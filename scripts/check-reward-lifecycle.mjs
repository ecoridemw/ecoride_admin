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
if(params.has('draft')) campaign={...campaign,status:'draft',canEditTerms:true,reservedAmount:0,reservedAwards:0,creditedCount:0};
if(params.has('list')) campaign={...campaign,rewardType:'upload',status:'draw_review',drawBatchId:'original',prize:15000,budget:300000,maxAwards:20,reservedAwards:20,reservedAmount:300000,creditedCount:20};
let additional; let savedDraft;
let promo={id:'promo',code:'WELCOME',title:'Welcome promo',description:'Ride discount',discountType:'percentage',discountValue:10,minCompletedRidesForPush:0,usageCount:3,totalMaxUses:10,startsAt:campaign.startsAt,expiresAt:campaign.endsAt,isActive:true,isReferralPromo:false,eligibleRideTypes:'all_normal',createdAt:campaign.createdAt};
api.defaults.adapter=async config=>{
 const body=config.data?JSON.parse(config.data):undefined; const method=config.method; const url=config.url;
 window.requests.push({url,body,method}); let data;
 if(url==='/admin/promotions/special') {
  if(method==='post' && params.has('createFail')) throw {response:{status:400,data:{error:'Choose a current or future campaign window with UTC offsets and an end after the start.'}}};
  if(method==='post' && params.has('createUnavailable')) throw {response:{status:500,data:{error:'internal-secret'}}};
  if(method==='post') { campaign={...campaign,...body,status:'draft',canEditTerms:true,reservedAwards:0,reservedAmount:0,creditedCount:0}; data=campaign; }
  else data=[campaign];
 }
 else if(url==='/admin/creation-drafts/reward') data=savedDraft?[savedDraft]:[];
 else if(url==='/admin/creation-drafts/promotion') data=[];
 else if(url.startsWith('/admin/creation-drafts/reward/') && method==='put') {
  if(params.has('draftFail')) throw {response:{status:409,data:{error:'Another administrator changed this draft. Reload it before saving.'}}};
  savedDraft={id:url.split('/').pop(),kind:'reward',title:body.title,payload:body.payload,revision:body.revision+1,createdById:'admin',updatedById:'admin',updatedAt:new Date().toISOString()}; data=savedDraft;
 }
 else if(url.endsWith('/campaign/riders')) {
  campaign={...campaign,budget:body.budget,maxAwards:22,reservedAwards:22,reservedAmount:330000,termsHash:'expanded',additionalAllocationIds:['additional']};
  additional={id:'additional',actorId:'admin',status:'preview',reason:'Additional reward: Welcome reward',amountPerUser:15000,budget:30000,totalAmount:30000,recipientCount:2,creditedCount:0,failedCount:0,pushAcceptedCount:0,pushPendingCount:0,requiresApproval:true,snapshotHash:'snapshot',createdAt:new Date().toISOString(),expiresAt:campaign.endsAt};
  data={campaign,allocation:additional};
 }
 else if(url==='/admin/promotions/special/campaign/recipients') data={items:additional?[{batchId:'additional',recipient:{id:'recipient-a',userId:'new-a',name:'New Rider A',amount:15000,status:'pending',pushStatus:'pending'}}]:[],totalCount:additional?1:0,page:1,pageSize:20};
 else if(url.startsWith('/admin/promotions/special/')) {
  if(params.has('fail')) throw {response:{status:500,data:{error:'internal-secret'}}};
  const action=url.split('/').pop();
  if(method==='put') { await new Promise(resolve=>setTimeout(resolve,250)); campaign={...campaign,...body,termsHash:'updated-terms'}; }
  else campaign={...campaign,...(action==='pause'?{status:'paused',frozenCredit:3250,availableCredit:0,canResume:true}:action==='resume'?{status:'active',frozenCredit:0,availableCredit:3250,canResume:false}:{status:'stopped',frozenCredit:0,availableCredit:0,removedCredit:3250,canResume:false})}; data=campaign;
 }
 else if(url==='/admin/wallets/allocations/search') data={items:[{userId:'new-a',name:'New Rider A',balance:0,rating:5,trips:0,spend:0},{userId:'new-b',name:'New Rider B',balance:0,rating:5,trips:0,spend:0}],totalCount:2,page:1,pageSize:20};
 else if(url==='/admin/wallets/allocations/additional') data=additional;
 else if(url==='/admin/wallets/allocations/additional/recipients') data={items:[],totalCount:0,page:1,pageSize:20};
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
    await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="View reward Welcome reward"]')].some(el => el.getClientRects().length));
    await page.evaluate(() => [...document.querySelectorAll('[aria-label="View reward Welcome reward"]')].find(el => el.getClientRects().length).click());
    await page.waitForSelector('#special-reward-review-title');
  };
  const menu = async () => {
    await page.waitForSelector('button[aria-haspopup="menu"]');
    await page.evaluate(() => [...document.querySelectorAll('button[aria-haspopup="menu"]')].find(b => b.getClientRects().length && b.getAttribute('aria-label')?.includes('action')).click());
  };
  const setInput = async (selector, value) => {
    await page.$eval(selector, (input, value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', {bubbles:true}));
    }, value);
  };
  await fs.mkdir('/tmp/ecoride-reward-editor-qa', {recursive:true});
  const checkSnackbar = async (tone, title) => {
    await page.waitForFunction((tone,title)=>{
      const bar=document.querySelector('[data-action-snackbar="'+tone+'"]');
      return bar?.textContent.includes(title);
    },{},tone,title);
    const box=await page.$eval('[data-action-snackbar]',el=>{
      const rect=el.getBoundingClientRect(), style=getComputedStyle(el);
      return {center:rect.x+rect.width/2,viewport:innerWidth,left:rect.left,right:rect.right,bottom:innerHeight-rect.bottom,position:style.position,radius:style.borderRadius,
        hidden:!!el.closest('[aria-hidden="true"]'),inPanel:!!el.closest('[role="dialog"]'),role:el.getAttribute('role'),classes:el.className,
        headline:getComputedStyle(el.querySelector('p')).fontSize,description:getComputedStyle(el.querySelectorAll('p')[1]).fontSize,
        background:style.backgroundColor,foreground:style.color,border:style.borderTopColor,
        hostAtBody:el.parentElement.parentElement===document.body};
    });
    assert.ok(Math.abs(box.center-box.viewport/2)<2,JSON.stringify(box));
    assert.ok(box.left>=15 && box.right<=box.viewport-15); assert.ok(box.bottom>=15 && box.bottom<30);
    assert.equal(box.position,'fixed'); assert.equal(box.radius,'12px'); assert.equal(box.hidden,false);
    assert.equal(box.inPanel,false); assert.equal(box.hostAtBody,true);
    assert.equal(box.headline,'14px'); assert.equal(box.description,'12px');
    assert.equal(box.role,tone==='error'?'alert':'status');
    if(tone==='error') {
      for(const name of ['bg-red-100','text-red-600','border-red-200']) assert.ok(box.classes.includes(name));
      assert.equal(box.background,'rgb(254, 226, 226)'); assert.equal(box.foreground,'rgb(220, 38, 38)'); assert.equal(box.border,'rgb(254, 202, 202)');
    }
  };
  for (const width of [1280, 390]) {
    await page.setViewport({width,height:1000});
    await page.goto(base+'__rewards'); await click('Special'); await click('Create Special Reward');
    await setInput('#special-reward-name','Weekend signup reward');
    await setInput('#special-reward-prize','500.03'); await setInput('#special-reward-awards','3');
    await setInput('#special-reward-budget','1500.09');
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Review campaign for publication').disabled),false);
    await setInput('#special-reward-prize','5000'); await setInput('#special-reward-awards','5000');
    await setInput('#special-reward-budget','200000');
    await setInput('#special-reward-start-date','2098-10-02'); await setInput('#special-reward-end-date','2098-10-04');
    await page.waitForFunction(()=>[...document.querySelectorAll('[role="alert"]')].some(el=>/covers\s+40\s+awards/.test(el.textContent)));
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Review campaign for publication').disabled),true);
    await page.$eval('#special-reward-budget',input=>input.form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
    assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.url==='/admin/promotions/special' && r.method==='post').length),0);
    await page.screenshot({path:'/tmp/ecoride-reward-editor-qa/signup-budget-'+width+'.png',fullPage:true});
    await click('Save draft');
    await page.waitForFunction(()=>document.body.textContent.includes('Draft saved and shared'));
    await checkSnackbar('info','Draft saved');
    const saved=await page.evaluate(()=>window.requests.find(r=>r.method==='put'&&r.url.startsWith('/admin/creation-drafts/reward/')));
    assert.equal(saved.body.payload.awards,'5000'); assert.equal(saved.body.payload.budget,'200000');
    await click('Close'); await click('Continue draft');
    assert.equal(await page.$eval('#special-reward-budget',input=>input.value),'200000');
    assert.equal(await page.$eval('#special-reward-awards',input=>input.value),'5000');
    await setInput('#special-reward-awards','40');
    await setInput('#special-reward-start-date','2020-10-02');
    await click('Review campaign for publication');
    await checkSnackbar('error','Campaign cannot be reviewed');
    assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.url==='/admin/promotions/special'&&r.method==='post').length),0);
    await page.screenshot({path:'/tmp/ecoride-reward-editor-qa/snackbar-start-'+width+'.png',fullPage:true});
    await click('Review campaign for publication');
    await checkSnackbar('error','Campaign cannot be reviewed');
    assert.equal(await page.$$eval('[data-action-snackbar]',els=>els.length),1);
    await page.waitForFunction(()=>!document.querySelector('[data-action-snackbar]'),{timeout:8000});
    await setInput('#special-reward-start-date','2098-10-02');
    await page.waitForFunction(()=>![...document.querySelectorAll('button')].find(b=>b.textContent==='Review campaign for publication').disabled);
    await page.screenshot({path:'/tmp/ecoride-reward-editor-qa/signup-ready-'+width+'.png',fullPage:true});
    await click('Review campaign for publication'); await page.waitForSelector('#special-reward-review-title');
    await checkSnackbar('info','Campaign ready for review');
    const created=await page.evaluate(()=>window.requests.find(r=>r.url==='/admin/promotions/special'&&r.method==='post'));
    assert.equal(created.body.maxAwards,40); assert.equal(created.body.prize,5000); assert.equal(created.body.budget,200000);
    assert.equal(created.body.rewardType,'signup'); assert.equal(created.body.creationDraftId,saved.url.split('/').pop());
    assert.equal(created.body.draftRevision,1);
    assert.equal(await page.evaluate(()=>window.requests.some(r=>/\/(otp|activate|approve|submit)$/.test(r.url))),false);
  }
  for(const query of ['?createFail=1','?createUnavailable=1','?draftFail=1']) {
    await page.goto(base+'__rewards'+query); await click('Special'); await click('Create Special Reward');
    await setInput('#special-reward-name','Weekend signup reward');
    await setInput('#special-reward-prize','5000'); await setInput('#special-reward-awards','40');
    await setInput('#special-reward-budget','200000');
    await setInput('#special-reward-start-date','2098-10-02'); await setInput('#special-reward-end-date','2098-10-04');
    await click(query.includes('draftFail')?'Save draft':'Review campaign for publication');
    await checkSnackbar('error',query.includes('draftFail')?'Draft could not be saved':'Campaign review failed');
    assert.equal(await page.$eval('#special-reward-awards',el=>el.value),'40');
    assert.equal(await page.evaluate(()=>document.body.textContent.includes('internal-secret')),false);
    if(query.includes('createFail')) assert.match(await page.$eval('[data-action-snackbar]',el=>el.textContent),/current or future campaign window/);
    if(query.includes('draftFail')) assert.match(await page.$eval('[data-action-snackbar]',el=>el.textContent),/Another administrator/);
    await click('Close');
    await page.waitForFunction(()=>!document.querySelector('[data-action-snackbar-host]'));
  }
  if (process.argv.includes('--snackbar-only')) {
    assert.deepEqual(errors, []);
    console.log('PASS: desktop/mobile screen-centred error/info snackbars, exact colours/radius/type, stale-date prevention, API errors, repeat/expiry/cleanup and creation/draft actions.');
  } else {
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900 }); await openReward('');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim()==='Edit reward').classList.contains('btn-green')), true);
    await page.screenshot({path:'/tmp/ecoride-reward-editor-qa/details-'+width+'.png'});
    await click('Close'); await menu();
    await click('Edit reward');
    for(const id of ['prize','awards']) assert.equal(await page.$eval('#edit-reward-'+id, input=>input.disabled), true);
    assert.equal(await page.$eval('#edit-reward-budget',input=>input.disabled),false);
    assert.equal(await page.$eval('#edit-reward-start-date', input=>input.disabled), true);
    await setInput('#edit-reward-name','Updated reward');
    await setInput('#edit-reward-end-date','2100-01-01');
    await page.screenshot({path:'/tmp/ecoride-reward-editor-qa/edit-'+width+'.png'});
    await click('Save changes');
    assert.equal(await page.$eval('#edit-reward-name', input=>input.matches(':disabled')), true);
    await page.waitForSelector('#special-reward-review-title');
    await page.waitForFunction(()=>document.body.textContent.includes('Updated reward'));
    const editRequest=await page.evaluate(()=>window.requests.find(r=>r.method==='put'));
    assert.equal(editRequest.body.expectedTermsHash,'terms');
    assert.equal(editRequest.body.name,'Updated reward');
    assert.equal(editRequest.body.prize,undefined);
    assert.equal(new Date(editRequest.body.endsAt).getUTCFullYear(),2100);
    await click('Edit reward'); await setInput('#edit-reward-name','Discard me');
    await click('Cancel'); await click('Discard changes');
    await page.waitForSelector('#special-reward-review-title');
    assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method==='put').length),1);
    await click('Pause reward'); await click('Cancel');
    assert.equal(await page.evaluate(() => window.requests.some(r => r.method === 'post')), false);
    await click('Pause reward'); await click('Confirm pause'); await click('Resume reward');
    await page.waitForFunction(() => document.body.textContent.includes('Pause reward'));
    await click('Stop reward'); await click('Confirm stop');
    await page.waitForFunction(() => document.body.textContent.toLowerCase().includes('stopped') && ![...document.querySelectorAll('button')].some(b => b.textContent === 'Stop reward'));
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Edit reward')),false);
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
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].some(b => /^(Pause|Stop|Resume|Edit) reward$/.test(b.textContent.trim()))), false);
  for(const width of [1280,390]) {
    await page.setViewport({width,height:1000}); await openReward('?list=1'); await click('Edit reward');
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Add more riders').classList.contains('btn-green')),true);
    await click('Add more riders'); await page.waitForSelector('#additional-reward-riders-title');
    await page.waitForSelector('input[type="checkbox"]');
    await page.evaluate(()=>[...document.querySelectorAll('input[type="checkbox"]')].forEach(input=>input.click()));
    await page.waitForFunction(()=>document.querySelector('#additional-reward-budget').value==='330000');
    await page.screenshot({path:'/tmp/ecoride-reward-editor-qa/add-riders-'+width+'.png',fullPage:true});
    await click('Review additional awards');
    await page.waitForFunction(()=>document.body.textContent.includes('Allocation Details'));
    const addition=await page.evaluate(()=>window.requests.find(r=>r.url.endsWith('/campaign/riders')));
    assert.deepEqual(addition.body.userIds,['new-a','new-b']); assert.equal(addition.body.budget,330000);
    assert.equal(addition.body.expectedTermsHash,'terms');
    assert.equal(await page.evaluate(()=>window.requests.some(r=>/\/(otp|submit|approve)$/.test(r.url))),false);
    await page.keyboard.press('Escape'); await page.waitForSelector('#special-reward-review-title');
    await click('View reward recipients');
    await page.waitForSelector('#table-allocation-recipients [aria-label="More actions"]');
    await page.click('#table-allocation-recipients [aria-label="More actions"]');
    await click('Review allocation'); await page.waitForFunction(()=>document.body.textContent.includes('Allocation Details'));
  }
  await openReward('?draft=1'); await click('Edit reward');
  await setInput('#edit-reward-prize','7500'); await setInput('#edit-reward-budget','500');
  await setInput('#edit-reward-awards','3'); await click('Save changes');
  await page.waitForFunction(()=>document.body.textContent.includes('budget must cover'));
  assert.equal(await page.evaluate(()=>window.requests.some(r=>r.method==='put')),false);
  await setInput('#edit-reward-budget','22500'); await click('Save changes');
  await page.waitForSelector('#special-reward-review-title');
  const draftRequest=await page.evaluate(()=>window.requests.find(r=>r.method==='put').body);
  assert.equal(draftRequest.prize,7500); assert.equal(draftRequest.budget,22500); assert.equal(draftRequest.maxAwards,3);
  assert.equal(draftRequest.startsAt,'2026-01-01T00:00:00Z');
  await openReward('?fail=1'); await click('Edit reward'); await setInput('#edit-reward-name','Retry reward'); await click('Save changes');
  await page.waitForSelector('[role="alert"]');
  assert.equal(await page.$eval('#edit-reward-name',input=>input.value),'Retry reward');
  assert.equal(await page.evaluate(()=>document.body.textContent.includes('internal-secret')),false);
  await openReward('?fail=1'); await click('Stop reward'); await click('Confirm stop');
  await page.waitForSelector('[role="alert"]');
  assert.equal(await page.evaluate(() => document.body.textContent.includes('internal-secret')), false);
  assert.deepEqual(errors, []);
  console.log('PASS: screen-centred error/info snackbars, stale start prevention, safe action errors, repeat/expiry/cleanup, signup creation, editing and reward lifecycle regressions.');
  }
} finally {
  if (browser) await browser.close(); await server.close(); await fs.rm(temporary, { recursive: true, force: true });
}
