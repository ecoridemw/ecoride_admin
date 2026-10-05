import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-promo-payments-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import Promotions from '/src/pages/services/promotions-page.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import api from '/src/api.ts'; import '/src/index.css';
window.requests=[];
let promo={id:'promo',code:'SAVE20',title:'Payment offer',description:'Fixture',discountType:'percentage',discountValue:20,minCompletedRidesForPush:0,usageCount:0,startsAt:'2026-01-01T00:00:00Z',isActive:true,isReferralPromo:false,eligibleRideTypes:'all_normal',eligiblePaymentMethods:'wallet',createdAt:'2026-01-01T00:00:00Z'};
let draft;
api.defaults.adapter=async config=>{
 const body=config.data?JSON.parse(config.data):undefined; const {method,url}=config;
 window.requests.push({url,body,method}); let data;
 if(url.startsWith('/promotions/admin/all')) data=[promo];
 else if(url==='/promotions/admin/stats') data={days:30,totalRedemptions:0,totalDiscountMwk:0,totalOriginalFareMwk:0,totalActualFareMwk:0,topPromos:[],dailyUsage:[]};
 else if(url.startsWith('/promotions/admin/stats?')) data={days:30,totalRedemptions:0,totalDiscountMwk:0,topPromos:[],dailyUsage:[]};
 else if(url==='/admin/creation-drafts/promotion') data=draft?[draft]:[];
 else if(url.startsWith('/admin/creation-drafts/promotion/')&&method==='put') {
   draft={id:url.split('/').pop(),kind:'promotion',title:body.title,payload:body.payload,revision:body.revision+1,updatedAt:new Date().toISOString()}; data=draft;
 }
 else if(url==='/promotions/admin/create'||url==='/promotions/admin/promo') {promo={...promo,...body};data=promo;}
 else throw new Error('Unexpected fixture request '+url);
 return {data:structuredClone(data),status:200,statusText:'OK',headers:{},config};
};
const h=React.createElement;
const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(MemoryRouter,null,h(AdminDialogProvider,null,h(Promotions))))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),
  resolve:{alias:{'@':path.join(root,'src')}},plugins:[react(),{name:'promotion-payment-fixture',configureServer(server){
    server.middlewares.use('/__promo-payments',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__promo-payments',html));});
  }}],server:{host:'127.0.0.1',port:0}});
let browser;
try {
  await server.listen();
  const base=server.resolvedUrls.local[0]+'__promo-payments';
  browser=await puppeteer.launch({headless:true});
  const page=await browser.newPage();
  const errors=[]; page.on('pageerror',error=>errors.push(error.message));
  const click=async text=>{
    await page.waitForFunction(text=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===text&&b.getClientRects().length&&!b.closest('[aria-hidden="true"]')&&!b.disabled),{},text);
    await page.evaluate(text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text&&b.getClientRects().length&&!b.closest('[aria-hidden="true"]')&&!b.disabled).click(),text);
  };
  const selector='button[aria-label="Eligible Payment Methods"]';
  const select=async label=>{await page.click(selector); await click(label);};
  const chosen=()=>page.$eval(selector,button=>button.textContent.trim());
  await fs.mkdir('/tmp/ecoride-promo-payments-qa',{recursive:true});
  for(const width of [1440,390]) {
    await page.setViewport({width,height:1100});
    await page.goto(base,{waitUntil:'networkidle0'});
    await page.evaluate(()=>localStorage.removeItem('ecoride_draft_create_promotion'));
    await click('Create New Promotion');
    assert.equal(await chosen(),'All Payment Methods');
    for(const label of ['Cash Only','Mobile Money Only','Wallet Only','All Payment Methods']) {
      await select(label); assert.equal(await chosen(),label);
    }
    await page.focus(selector); await page.keyboard.press('Space');
    await page.waitForFunction(()=>document.querySelector('button[aria-label="Eligible Payment Methods"]').getAttribute('aria-expanded')==='true');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.querySelector('button[aria-label="Eligible Payment Methods"]').getAttribute('aria-expanded')==='false');
    assert.ok(await page.$('[role="dialog"]'));
    await select('Wallet Only');
    await page.screenshot({path:'/tmp/ecoride-promo-payments-qa/create-'+width+'.png',fullPage:true});
    // A restriction alone counts as draft content and survives local recovery.
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ecoride_draft_create_promotion')||'null')?.formData.eligiblePaymentMethods==='wallet');
    await click('Cancel'); await click('Create New Promotion'); assert.equal(await chosen(),'Wallet Only');
    await click('Save Draft');
    await page.waitForFunction(()=>window.requests.some(r=>r.method==='put'&&r.url.startsWith('/admin/creation-drafts/promotion/')));
    assert.equal(await page.evaluate(()=>window.requests.find(r=>r.method==='put'&&r.url.startsWith('/admin/creation-drafts/promotion/')).body.payload.eligiblePaymentMethods),'wallet');
    await click('Cancel');
    await click('Continue draft'); assert.equal(await chosen(),'Wallet Only'); await click('Cancel');
    // Old shared/local draft payloads without the new field recover as unrestricted.
    await page.evaluate(()=>localStorage.setItem('ecoride_draft_create_promotion',JSON.stringify({formData:{code:'OLD'}})));
    await click('Create New Promotion'); assert.equal(await chosen(),'All Payment Methods');
    await select('Cash Only');
    for(const [selector,value] of [['input[placeholder="SAVE20"]','CREATE20'],['input[placeholder="First Ride Discount"]','Created offer'],['input[placeholder="20"]','20']]) {
      await page.$eval(selector,(input,value)=>{
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
        input.dispatchEvent(new Event('input',{bubbles:true}));
      },value);
    }
    await click('Create New Promotion');
    await page.waitForFunction(()=>window.requests.some(r=>r.method==='post'&&r.url==='/promotions/admin/create'));
    assert.equal(await page.evaluate(()=>window.requests.find(r=>r.method==='post'&&r.url==='/promotions/admin/create').body.eligiblePaymentMethods),'cash');
    await page.goto(base,{waitUntil:'networkidle0'});
    await page.evaluate(()=>[...document.querySelectorAll('[aria-label="More actions"]')].find(b=>b.getClientRects().length).click());
    await click('Edit'); assert.equal(await chosen(),'Wallet Only');
    await select('Mobile Money Only');
    await click('Save Changes');
    await page.waitForFunction(()=>window.requests.some(r=>r.method==='put'&&r.url==='/promotions/admin/promo'));
    assert.equal(await page.evaluate(()=>window.requests.find(r=>r.method==='put'&&r.url==='/promotions/admin/promo').body.eligiblePaymentMethods),'mobile_money');
    await page.waitForFunction(()=>!document.querySelector('button[aria-label="Eligible Payment Methods"]'));
    await page.evaluate(()=>[...document.querySelectorAll('[aria-label="More actions"]')].find(b=>b.getClientRects().length).click());
    await click('View details');
    await page.waitForFunction(()=>[...document.querySelectorAll('[role="dialog"]')].some(d=>d.textContent.includes('Eligible Payment Methods')&&d.textContent.includes('Mobile Money Only')));
    assert.equal(await page.$eval('[role="dialog"]',el=>el.scrollWidth<=el.clientWidth),true);
    await page.screenshot({path:'/tmp/ecoride-promo-payments-qa/details-'+width+'.png',fullPage:true});
  }
  assert.deepEqual(errors,[]);
  console.log('Promotion payment methods: desktop/mobile selectors, local/shared recovery, legacy defaults, create/edit payloads, keyboard dismissal and details passed.');
} finally {
  await browser?.close(); await server.close(); await fs.rm(temporary,{recursive:true,force:true});
}
