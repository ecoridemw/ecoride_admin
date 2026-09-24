import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-allocation-check-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {WalletAllocationPanel} from '/src/components/wallet-allocation-panel.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import api from '/src/api.ts'; import '/src/index.css'; const h=React.createElement;
window.requests=[];
let batch;
api.defaults.adapter=async config=>{
 const body=config.data?JSON.parse(config.data):undefined;
 window.requests.push({url:config.url,body,params:config.params});
 let data;
 const member={userId:config.params?.page===2?'rider-b':'rider-a',name:config.params?.page===2?'Bob':'Alice',walletHandle:'rider',balance:200,rating:4,spend:0,trips:0};
 if(config.url.endsWith('/search')) data={items:[member],totalCount:21,page:config.params.page,pageSize:20};
 else if(config.url.endsWith('/preview')) data=batch={id:'batch',actorId:'admin',status:'preview',reason:body.reason,amountPerUser:body.amountPerUser,budget:body.budget,totalAmount:body.amountPerUser*2,recipientCount:2,creditedCount:0,failedCount:0,pushAcceptedCount:0,pushPendingCount:0,requiresApproval:true,snapshotHash:'fixed-hash',createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+600000).toISOString()};
 else if(config.url.endsWith('/recipients')) data={items:[{id:'award',userId:'rider-a',name:'Alice',walletHandle:'rider',amount:5000,status:'pending',pushStatus:'not_due'}],totalCount:2,page:1,pageSize:20};
 else if(config.url.endsWith('/otp')) data={otpId:'otp-1',destinationMasked:'fi***@ecoride.test',expiresAt:new Date(Date.now()+300000).toISOString()};
 else if(config.url.endsWith('/submit')) data=batch={...batch,status:'awaiting_approval'};
 else data=batch;
 return {data,status:200,statusText:'OK',headers:{},config};
};
const user={id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'};
const queryClient=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:queryClient},h(AuthContext.Provider,{value:{user}},h(WalletAllocationPanel,{onClose:()=>{}}))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),
  resolve:{alias:{'@':path.join(root,'src')}},plugins:[react(),{name:'allocation-fixture',configureServer(server){
    server.middlewares.use('/__allocation_check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__allocation_check',html));});
  }}],server:{host:'127.0.0.1',port:0}});
let browser;
try {
  await server.listen(); const base=server.resolvedUrls.local[0];
  browser=await puppeteer.launch({headless:true}); const page=await browser.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
  await page.goto(base+'__allocation_check');await page.waitForSelector('[role="dialog"]');
  const click=async text=>{await page.waitForFunction(text=>[...document.querySelectorAll('button')].some(button=>button.textContent.trim()===text&&!button.disabled),{},text);
    await page.evaluate(text=>[...document.querySelectorAll('button')].find(button=>button.textContent.trim()===text).click(),text);};
  const input=async(label,value)=>{const selector=await page.evaluate(label=>{const input=((label)=>label?.control??label?.querySelector('input,textarea'))([ ...document.querySelectorAll('label')].find(e=>e.textContent.includes(label)));if(!input)throw new Error('Missing '+label);input.id='test-field';return '#test-field';},label);
    await page.$eval(selector,element=>element.select());await page.keyboard.press('Backspace');await page.type(selector,value);await page.$eval(selector,element=>element.removeAttribute('id'));};
  await click('Multiple riders');await page.waitForSelector('input[type="checkbox"]');await page.click('input[type="checkbox"]');
  await click('Next');await page.waitForFunction(()=>document.body.textContent.includes('Bob'));await page.click('input[type="checkbox"]');
  await input('Credit per rider','5000');await input('Maximum batch budget','10000');await input('Reason (shown','Goodwill credit');
  await click('Review allocation');await page.waitForFunction(()=>document.body.textContent.includes('Review before authorization'));
  const preview=await page.evaluate(()=>window.requests.find(request=>request.url.endsWith('/preview')).body);
  assert.deepEqual(preview.userIds,['rider-a','rider-b']);assert.equal(preview.amountPerUser,5000);assert.equal(preview.budget,10000);
  assert.equal(await page.$$eval('input[type="number"]',elements=>elements.length),0,'review terms must be immutable');
  await click('Send admin verification code');await page.waitForSelector('[aria-label="OTP digit 1"]');
  for (let index=0;index<6;index++) await page.type('[aria-label="OTP digit '+(index+1)+'"]',String(index+1),{delay:50});await click('Verify and request approval');
  await page.waitForFunction(()=>document.body.textContent.includes('awaiting approval'));
  const submission=await page.evaluate(()=>window.requests.find(request=>request.url.endsWith('/submit')).body);
  assert.deepEqual(submission,{otpId:'otp-1',otpCode:'123456',snapshotHash:'fixed-hash'});
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button')].some(button=>button.textContent.startsWith('Approve and allocate'))),false,'actor cannot self-approve');
  await click('Back to allocations');await click('Rider segment');
  await page.waitForFunction(()=>window.requests.some(request=>request.url.endsWith('/search')&&request.body.balanceBasis==='total'));
  const segment=await page.evaluate(()=>window.requests.filter(request=>request.url.endsWith('/search')).at(-1).body);
  assert.equal(Object.hasOwn(segment,'maxBalance'),false,'blank maxima must remain unbounded');
  assert.equal(Object.hasOwn(segment,'maxTrips'),false);
  assert.deepEqual(errors,[]);
  console.log('PASS: cross-page selection, immutable financial review, batch-bound OTP, no self-approval, unbounded segment maxima.');
} finally {if(browser)await browser.close();await server.close();await fs.rm(temporary,{recursive:true,force:true});}
