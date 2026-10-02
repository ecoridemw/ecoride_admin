import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-recipient-check-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {SpecialRewards} from '/src/components/special-rewards.tsx';
import Rides from '/src/pages/rides/rides-activity-page.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import api from '/src/api.ts'; import '/src/index.css';
const h=React.createElement; const params=new URLSearchParams(location.search); window.requests=[]; window.fail=params.has('fail');
const campaign={id:'campaign',actorId:'admin',name:'Weekend signup',rewardType:params.get('kind')||'signup',prize:5000,budget:200000,maxAwards:40,reservedAmount:200000,reservedAwards:40,creditedCount:40,status:'active',requiresApproval:false,termsHash:'terms',startsAt:'2026-01-01T00:00:00Z',endsAt:'2099-01-01T00:00:00Z',createdAt:'2026-01-01T00:00:00Z',additionalAllocationIds:Array.from({length:40},(_,i)=>'batch-'+i)};
const rows=Array.from({length:40},(_,i)=>({batchId:'batch-'+i,recipient:{id:'recipient-'+i,userId:'rider-'+i,name:'Rider '+String(i+1).padStart(2,'0'),walletHandle:'rider'+i,amount:5000,status:'credited',pushStatus:'accepted',contactStatus:'sent',contactChannel:'sms'}}));
let ride={id:'ride',riderId:'rider',riderName:'Test Rider',driverId:'driver',driverName:'Test Driver',status:params.get('status')||'scheduled',rideType:'ecoride_fast',paymentType:'cash',fare:5000,requestTime:new Date().toISOString(),scheduledAt:new Date().toISOString(),etaMinutes:10};
api.defaults.adapter=async config=>{
 const body=config.data?JSON.parse(config.data):undefined; const url=config.url; window.requests.push({url,body,method:config.method,params:config.params}); let data;
 if(url==='/admin/promotions/special') data=[campaign];
 else if(url==='/admin/creation-drafts/reward') data=[];
 else if(url==='/admin/promotions/special/campaign/recipients') {
   if(window.fail) throw {response:{status:500,data:{error:'internal-secret'}}};
   const page=config.params.page; data={items:params.has('empty')?[]:rows.slice((page-1)*20,page*20),totalCount:params.has('empty')?0:40,page,pageSize:20};
 }
 else if(url.startsWith('/admin/wallets/allocations/batch-')) {
   const id=url.split('/')[4];
   data=url.endsWith('/recipients')?{items:rows.filter(r=>r.batchId===id).map(r=>r.recipient),totalCount:1,page:1,pageSize:20}:{id,actorId:'admin',status:'completed',reason:'Signup reward: Weekend signup',amountPerUser:5000,budget:5000,totalAmount:5000,recipientCount:1,creditedCount:1,failedCount:0,pushAcceptedCount:1,pushPendingCount:0,requiresApproval:false,snapshotHash:'hash',createdAt:campaign.createdAt,expiresAt:campaign.endsAt};
 }
 else if(url.startsWith('/admin/rides/activity?')) data={items:[{id:'activity',activityType:'ride',occurredAt:ride.requestTime,ride}],totalCount:1,totalPages:1,page:1,pageSize:100};
 else if(url==='/admin/rides/ride/cancel') {
   await new Promise(resolve=>setTimeout(resolve,300));
   if(window.fail) throw {response:{status:500,data:{error:'internal-secret'}}};
   ride={...ride,status:'cancelled'}; data={rideId:'ride',status:'cancelled'};
 }
 else throw new Error('Unexpected fixture request '+url);
 return {data:structuredClone(data),status:200,statusText:'OK',headers:{},config};
};
const cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
const user={id:'admin',role:'admin',accountContext:'admin',adminRole:params.get('role')||'super_admin'};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:cache},h(AuthContext.Provider,{value:{user}},h(MemoryRouter,null,h(AdminDialogProvider,null,h(params.has('rides')?Rides:SpecialRewards))))));
</script></body></html>`;
const server=await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),resolve:{alias:{'@':path.join(root,'src')}},plugins:[react(),{name:'recipient-fixture',configureServer(server){server.middlewares.use('/__check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__check',html));});}}],server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen(); const base=server.resolvedUrls.local[0];
 browser=await puppeteer.launch({headless:true}); const page=await browser.newPage(); page.setDefaultTimeout(15000);
 const errors=[]; page.on('pageerror',error=>errors.push(error.message));
 await page.setRequestInterception(true); page.on('request',r=>new URL(r.url()).origin===new URL(base).origin?r.continue():r.abort());
 const click=async text=>{await page.waitForFunction(text=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===text&&b.getClientRects().length&&!b.disabled),{},text);await page.evaluate(text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text&&b.getClientRects().length&&!b.disabled).click(),text);};
 const openReward=async query=>{await page.goto(base+'__check'+query);await page.waitForSelector('[aria-label="View reward Weekend signup"]');await page.waitForFunction(()=>[...document.querySelectorAll('[aria-label="View reward Weekend signup"]')].some(e=>e.getClientRects().length));await page.evaluate(()=>[...document.querySelectorAll('[aria-label="View reward Weekend signup"]')].find(e=>e.getClientRects().length).click());await click('View reward recipients');await page.waitForSelector('#reward-recipients-title');};
 for(const width of [1280,390]) {
  await page.setViewport({width,height:1000}); await openReward('');
  await page.waitForSelector('#table-allocation-recipients tbody tr');
  assert.equal(await page.$$eval('#table-allocation-recipients tbody tr',els=>els.length),20);
  assert.equal(await page.$$eval('button',els=>els.filter(e=>e.textContent.includes('Review additional allocation')).length),0);
  assert.equal(await page.$$eval('button',els=>els.filter(e=>e.textContent.trim()==='View reward recipients').length),1);
  assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.url.includes('/allocations/')).length),0,'no per-rider requests');
  await click('Next'); await page.waitForFunction(()=>document.querySelector('#table-allocation-recipients')?.textContent.includes('Rider 40'));
  await click('Previous'); await page.waitForFunction(()=>document.querySelector('#table-allocation-recipients')?.textContent.includes('Rider 01'));
  await page.click('#table-allocation-recipients [aria-label="More actions"]'); await click('Review allocation');
  await page.waitForFunction(()=>document.querySelector('#allocate-wallet-title')?.textContent==='Allocation Details');
  assert.ok(await page.evaluate(()=>window.requests.some(r=>r.url==='/admin/wallets/allocations/batch-0')));
  await page.click('[aria-label="Close wallet allocation panel"]');
  await page.screenshot({path:path.join(temporary,'recipients-'+width+'.png')});
 }
 await openReward('?kind=upload&empty'); await page.waitForFunction(()=>document.body.textContent.includes('No recipients yet.'));
 await openReward('?fail'); await page.waitForSelector('[role="alert"]'); assert.ok(!(await page.content()).includes('internal-secret'));
 await page.evaluate(()=>{window.fail=false;}); await click('Retry'); await page.waitForSelector('#table-allocation-recipients tbody tr');
 const openRide=async query=>{await page.setViewport({width:1280,height:1000});await page.goto(base+'__check?rides&'+query);await page.waitForSelector('#table-rides-activity-log [aria-label="More actions"]');await page.click('#table-rides-activity-log [aria-label="More actions"]');};
 for(const status of ['completed','cancelled']) {await openRide('status='+status);assert.equal(await page.$$eval('button',els=>els.find(e=>e.textContent.trim()==='Cancel ride')?.disabled),true);}
 await openRide('role=fleet_manager');assert.equal(await page.$$eval('button',els=>els.some(e=>e.textContent.trim()==='Cancel ride')),false);
 await openRide('role=admin&fail');await click('Cancel ride');
 assert.equal(await page.$$eval('button',els=>els.find(e=>e.textContent.trim()==='Confirm cancellation').disabled),true);
 await page.type('textarea','  Scheduling mistake  ');
 await page.screenshot({path:path.join(temporary,'cancel-ride.png')});
 await click('Confirm cancellation');
 assert.equal(await page.$$eval('button',els=>els.find(e=>e.textContent.trim()==='Keep ride').disabled),true);
 await page.waitForSelector('[role="alert"]'); assert.ok(!(await page.content()).includes('internal-secret'));
 await page.evaluate(()=>{window.fail=false;});await click('Confirm cancellation');
 await page.waitForFunction(()=>document.body.textContent.includes('Ride cancelled. The ride record remains in history.'));
 assert.equal(await page.$$eval('#table-rides-activity-log tbody tr',els=>els.length),1);
 const mutations=await page.evaluate(()=>window.requests.filter(r=>r.method==='post'));
 assert.equal(mutations.length,2);assert.ok(mutations.every(r=>r.url==='/admin/rides/ride/cancel'&&r.body.reason==='Scheduling mistake'));
 assert.deepEqual(errors,[]);
 console.log('PASS: one campaign button for 40 batches, pagination, no per-rider requests, allocation drilldown, mobile/desktop, empty/retry states, role and terminal-state guards, pending/confirmation/error/retry cancellation, retained ride.');
 console.log('Screenshots: '+temporary);
} finally {if(browser)await browser.close();await server.close();}
