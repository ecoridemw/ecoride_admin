import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temporary=await fs.mkdtemp(path.join(tmpdir(),'ecoride-funding-check-'));
const html=`<html><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {PlatformFundingPanel} from '/src/components/platform-funding-panel.tsx';import {AuthContext} from '/src/context/auth-context-state.ts';
import api from '/src/api.ts';import '/src/index.css';const h=React.createElement;window.requests=[];let attempts=0;let payment;
api.defaults.adapter=async config=>{const body=config.data?JSON.parse(config.data):undefined;window.requests.push({url:config.url,body});let data;
if(config.url.endsWith('/options'))data={mobileMoneyEnabled:true,bankDepositEnabled:true,mockMode:false,maxAmount:100000,providers:[{code:'airtel',name:'Airtel Money'}],bankDetails:{bankName:'Configured bank',accountName:'Ecoride merchant',accountNumber:'TEST-STATIC-ACCOUNT'}};
else if(config.url.endsWith('/paychangu-account-balance'))data={mainBalance:10000,collectionBalance:5000};
else if(config.url.endsWith('/mobile-money')){attempts++;if(attempts===1)throw {response:{status:502}};data=payment={paymentId:'deposit-1',amount:body.amount,currency:'MWK',status:'processing',reference:'PLATFORM-REF',message:'Awaiting provider confirmation',mockMode:false,createdAt:new Date().toISOString()};}
else if(config.url==='/admin/platform-funding')data=payment?[payment]:[];else data=payment;
return {data,status:200,statusText:'OK',headers:{},config};};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}})},h(AuthContext.Provider,{value:{user:{id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(PlatformFundingPanel,{onClose:()=>{}}))));
</script></body></html>`;
const server=await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),resolve:{alias:{'@':path.join(root,'src')}},plugins:[react(),{name:'funding-fixture',configureServer(server){server.middlewares.use('/__funding_check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__funding_check',html));});}}],server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();
 const errors=[];page.on('pageerror',error=>errors.push(error.message));await page.setRequestInterception(true);
 page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
 await page.goto(base+'__funding_check');await page.waitForSelector('[role="dialog"]');
 const click=async text=>{await page.waitForFunction(text=>[...document.querySelectorAll('button')].some(button=>button.textContent.trim()===text&&!button.disabled),{},text);await page.evaluate(text=>[...document.querySelectorAll('button')].find(button=>button.textContent.trim()===text).click(),text);};
 await page.waitForSelector('input[type="number"]');await page.type('input[type="number"]','5000');await page.type('input[type="tel"]','+265991234567');
 await page.click('[aria-haspopup="listbox"]');await page.waitForSelector('[role="option"]');await page.click('[role="option"]');
 await click('Review deposit');assert.equal(await page.evaluate(()=>window.requests.filter(request=>request.url.endsWith('/mobile-money')).length),0,'review must not initiate a charge');
 await click('Confirm and send mobile-money prompt');await click('Retry same deposit request');await page.waitForFunction(()=>document.body.textContent.includes('PLATFORM-REF'));
 const attempts=await page.evaluate(()=>window.requests.filter(request=>request.url.endsWith('/mobile-money')));
 assert.equal(attempts.length,2);assert.deepEqual(attempts[0].body,attempts[1].body,'ambiguous retry must retain idempotency and exact terms');
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button')].some(button=>button.textContent==='Start another deposit')),false,'pending deposit must not invite another charge');
 await click('Bank deposit');await page.waitForFunction(()=>document.body.textContent.includes('TEST-STATIC-ACCOUNT'));
 assert.equal(await page.evaluate(()=>window.requests.filter(request=>request.url.includes('bank-transfer')||request.url.includes('direct-charge')).length),0,'static bank details must not generate a personal account');
 await page.setViewport({width:390,height:844});const width=await page.$eval('[role="dialog"]',element=>element.getBoundingClientRect().width);assert.equal(Math.round(width),390);
 assert.deepEqual(errors,[]);console.log('PASS: explicit review, same-request retry after ambiguous response, pending-charge guard, static merchant bank details, mobile panel.');
} finally {if(browser)await browser.close();await server.close();await fs.rm(temporary,{recursive:true,force:true});}
