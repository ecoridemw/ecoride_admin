import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const temporary=await fs.mkdtemp(path.join(tmpdir(),'ecoride-reward-import-check-'));
await fs.writeFile(path.join(temporary,'riders.csv'),'name,phone,email\nEmail Guest,,guest@example.test\nInvalid,broken,\n');
const html=`<html><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {WalletAllocationPanel} from '/src/components/wallet-allocation-panel.tsx';import {SpecialRewards} from '/src/components/special-rewards.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';import api from '/src/api.ts';import '/src/index.css';const h=React.createElement;
window.requests=[];let imported,batch;const campaigns=[];
api.defaults.adapter=async config=>{const body=config.data?JSON.parse(config.data):undefined;window.requests.push({url:config.url,method:config.method,body});let data;
if(config.url.endsWith('/rider-imports/preview')){await new Promise(resolve=>setTimeout(resolve,100));data=imported={id:'import',snapshotHash:'review-hash',expiresAt:new Date(Date.now()+600000).toISOString(),canPrepareAccounts:true,defaultClaimDays:14,rows:body.rows.map((r,i)=>({...r,id:'row-'+i,status:i===0?'unmatched':'invalid',reason:i===0?'Rider account not found.':'Invalid phone number format.'}))};}
else if(config.url.endsWith('/prepare'))data=imported={...imported,snapshotHash:'prepared-hash',rows:imported.rows.map((r,i)=>i===0?{...r,userId:'guest',status:'prepared',reason:'Unverified profile prepared.'}:r)};
else if(config.url.endsWith('/search'))data={items:[{userId:config.params.page===2?'rider-b':'rider-a',name:config.params.page===2?'Bob':'Alice',walletHandle:'rider',balance:0,rating:4,spend:0,trips:0}],totalCount:21,page:config.params.page,pageSize:20};
else if(config.url.endsWith('/allocations/preview'))data=batch={id:'batch',actorId:'admin',status:'preview',reason:body.reason,amountPerUser:body.amountPerUser,budget:body.budget,totalAmount:body.amountPerUser,recipientCount:1,creditedCount:0,failedCount:0,pushAcceptedCount:0,pushPendingCount:0,awaitingClaimCount:1,claimExpiresAt:body.claimExpiresAt,requiresApproval:false,snapshotHash:'batch-hash',createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+600000).toISOString()};
else if(config.url.endsWith('/recipients'))data={items:[],totalCount:1,page:1,pageSize:20};
else if(config.url.endsWith('/special')&&config.method==='post'){data={...body,id:'campaign',actorId:'admin',status:'draft',reservedAwards:0,reservedAmount:0,creditedCount:0,createdAt:new Date().toISOString(),termsHash:'terms'};campaigns.push(data);}
else if(config.url.endsWith('/special'))data=campaigns;
else data=batch;
return {data,status:200,statusText:'OK',headers:{},config};};
const cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});const user={id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'};
const component=new URLSearchParams(location.search).get('mode')==='reward'?h(SpecialRewards):h(WalletAllocationPanel,{onClose:()=>{}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:cache},h(AuthContext.Provider,{value:{user}},component)));
</script></body></html>`;
const server=await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),resolve:{alias:{'@':path.join(root,'src')}},plugins:[react(),{name:'fixture',configureServer(server){server.middlewares.use('/__imports',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__imports',html));});}}],server:{host:'127.0.0.1',port:0}});
let browser;
try{
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setRequestInterception(true);page.on('request',r=>new URL(r.url()).origin===new URL(base).origin?r.continue():r.abort());
 const click=async text=>{await page.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t&&!b.disabled),{},text);await page.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t).click(),text);};
 const field=async(label,value)=>{await page.evaluate(l=>{const el=((label)=>label?.control??label?.querySelector('input,textarea'))([ ...document.querySelectorAll('label')].find(e=>e.textContent.includes(l)));if(!el)throw new Error('Missing '+l);el.id='fixture-field';},label);await page.type('#fixture-field',value);await page.$eval('#fixture-field',e=>e.removeAttribute('id'));};
 const checkbox=async text=>page.evaluate(t=>{const el=[...document.querySelectorAll('label')].find(e=>e.textContent.includes(t))?.querySelector('input[type="checkbox"]');if(!el)throw new Error('Missing '+t);el.click();},text);
 const dates=async()=>{for(const [selector,value] of [['#special-reward-end-date','2030-12-31'],['#special-reward-end-time','23:00']]){await page.$eval(selector,(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));},value);}};
 for(const mode of ['allocation','reward']){
  await page.goto(base+'__imports?mode='+mode);
  if(mode==='reward'){await click('Create Special reward');await click('Uploaded list (CSV / XLSX)');await field('Campaign name','Imported rewards');await dates();}
  else {await click('Upload CSV / XLSX');await field('Credit per rider','5000');await field('Reason (shown','Imported ride credit');}
  await (await page.$('input[type="file"]')).uploadFile(path.join(temporary,'riders.csv'));await click('Preview and match riders');
  await page.waitForFunction(()=>document.body.textContent.includes('0 matched')&&document.body.textContent.includes('Invalid phone number format.'));
  assert.equal(await page.evaluate(()=>window.requests.some(r=>r.url.endsWith('/prepare'))),false);
  await checkbox('Prepare unverified rider profiles');await checkbox('Continue with selected rows');await click('Confirm preparation of selected profiles');
  await page.waitForFunction(()=>document.body.textContent.includes('Profiles prepared.'));
  await click(mode==='reward'?'Save immutable campaign review':'Review allocation');
  await page.waitForFunction(m=>window.requests.some(r=>m==='reward'?r.url.endsWith('/special')&&r.method==='post':r.url.endsWith('/allocations/preview')),{},mode);
  const request=await page.evaluate(m=>window.requests.find(r=>m==='reward'?r.url.endsWith('/special')&&r.method==='post':r.url.endsWith('/allocations/preview')).body,mode);
  assert.equal(request.importReviewId,'import');assert.equal(request.importSnapshotHash,'prepared-hash');assert.deepEqual(request.importRowIds,['row-0']);assert.equal(request.userIds,undefined);
  if(mode==='allocation')assert(request.claimExpiresAt);else assert.equal(request.maxAwards,1);
 }
 await page.goto(base+'__imports?mode=reward');await click('Create Special reward');await click('Selected riders');await field('Campaign name','Targeted rewards');await dates();
 await page.waitForSelector('input[type="checkbox"]');await page.click('input[type="checkbox"]');await click('Next');await page.waitForFunction(()=>document.body.textContent.includes('Bob'));await page.click('input[type="checkbox"]');
 await click('Save immutable campaign review');await page.waitForFunction(()=>window.requests.some(r=>r.url.endsWith('/special')&&r.method==='post'));
 const selected=await page.evaluate(()=>window.requests.find(r=>r.url.endsWith('/special')&&r.method==='post').body);assert.equal(selected.rewardType,'targeted');assert.deepEqual(selected.userIds,['rider-a','rider-b']);assert.equal(selected.maxAwards,2);
 assert.deepEqual(errors,[]);console.log('PASS: both upload workflows, zero matches and invalid rows visible, explicit guest preparation and skip acknowledgement, server review references, claim deadline, targeted cross-page exact selection.');
}finally{if(browser)await browser.close();await server.close();await fs.rm(temporary,{recursive:true,force:true});}
