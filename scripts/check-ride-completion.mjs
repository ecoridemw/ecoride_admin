// Local fixtures only: never submit a real ride completion.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-completion-qa-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import {RideCompletionDialog} from '/src/components/ride-completion-dialog.tsx';import '/src/index.css';
const h=React.createElement;
const ride={id:'ride-fixture',driverName:'Test Driver',status:'driver_arrived',paymentType:location.search.includes('noncash')?'mobile_money':'cash',fare:300,referralBalanceUsed:600,pendingAdditionalFare:0};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient()},h(AdminDialogProvider,null,h(RideCompletionDialog,{ride,onClose:()=>{},onCompleted:()=>{document.body.dataset.completed='true';}}))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{name:'completion-fixture',configureServer(server){server.middlewares.use('/__completion',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__completion',html));});}}],define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();
 const errors=[];const submissions=[];let pendingRequest;
 page.on('pageerror',e=>errors.push(e.message));
 await page.setRequestInterception(true);page.on('request',req=>{
  const url=new URL(req.url());if(url.origin!==new URL(base).origin)return void req.abort();
  if(!url.pathname.startsWith('/api/'))return void req.continue();
  if(url.pathname==='/api/admin/rides/ride-fixture/complete'){submissions.push(JSON.parse(req.postData()));pendingRequest=req;return;}
  void req.respond({status:200,contentType:'application/json',body:'{}'});
 });
 const visit=async(query='')=>{await page.goto(`${base}__completion${query}`);await page.waitForSelector('textarea');await page.type('textarea','Operational completion after driver app failure');};
 const submit=async()=>{
  const requested=page.waitForRequest(req=>req.url().endsWith('/api/admin/rides/ride-fixture/complete'));
  await page.click('button[type="submit"]');await requested;
  await page.waitForFunction(()=>document.querySelector('button[type="submit"]').disabled);
  assert.ok(pendingRequest);
 };
 const respond=async(status=200)=>{const req=pendingRequest;pendingRequest=undefined;await req.respond({status,contentType:'application/json',body:JSON.stringify(status===200?{ride:{id:'ride-fixture',status:'completed'},cashReceived:900,changeReturned:0,resultingDebt:0}:{error:'The wallet credit needs reconciliation before cash completion.'})});};
 await page.setViewport({width:1440,height:1000});await visit();
 assert.equal(await page.$eval('input[type="checkbox"]',el=>el.checked),false);
 await submit();assert.equal(submissions[0].removeWalletCredit,undefined);assert.equal(submissions[0].cashReceived,undefined);
 await respond();await page.waitForFunction(()=>document.body.dataset.completed==='true');
 await visit();await page.click('input[type="checkbox"]');
 assert.match(await page.$eval('[aria-live="polite"]',el=>el.textContent),/without wallet credit/);
 await page.screenshot({path:'/tmp/ecoride-wallet-cash-desktop.png'});
 await submit();assert.equal(submissions[1].removeWalletCredit,true);assert.equal(await page.$eval('input[type="checkbox"]',el=>el.disabled),true);
 await respond(400);await page.waitForSelector('[role="alert"]');
 assert.match(await page.$eval('[role="alert"]',el=>el.textContent),/reconciliation/);
 assert.equal(await page.$eval('input[type="checkbox"]',el=>el.checked),true);
 await page.type('input[type="number"]','850');await submit();
 assert.equal(submissions[2].removeWalletCredit,true);assert.equal(submissions[2].cashReceived,850);
 await respond();await page.waitForFunction(()=>document.body.dataset.completed==='true');
 await page.setViewport({width:390,height:844});await visit();await page.click('input[type="checkbox"]');
 await page.screenshot({path:'/tmp/ecoride-wallet-cash-mobile.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await visit('?noncash');assert.equal(await page.$('input[type="checkbox"]'),null);assert.equal(await page.$('input[type="number"]'),null);
 assert.deepEqual(errors,[]);
 console.log('PASS: default-off, wallet-to-cash payload, pending guard, error/retry, explicit cash, cash-only visibility and narrow layout.');
} finally {await browser?.close();await server.close();await rm(temporary,{recursive:true,force:true});}
