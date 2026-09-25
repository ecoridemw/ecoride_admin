import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-finance-reporting-'));
const html = `<html><body><div id="root" style="padding:20px"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import Finances from '/src/pages/finances/finances-page.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import api from '/src/api.ts'; import '/src/index.css';
const h=React.createElement; window.requests=[]; window.fail=false;
api.defaults.adapter=async config=>{
 const url=new URL(config.url,'http://fixture'); window.requests.push({path:url.pathname,params:Object.fromEntries(url.searchParams)}); let data;
 if(url.pathname.endsWith('/overview')) {
  if(window.fail) throw {response:{status:500,data:{error:'PRIVATE_DETAIL'}}};
  data={headlineMetrics:[{key:'total_revenue',label:'Total Revenue',currentValue:6000,previousValue:4000,deltaPercent:50,count:3,currency:'MWK'}],
   driverEarnings:{total:4800,slices:[]},revenueTypes:{totalRideFares:6000,slices:[]},discountsBreakdown:{},revenueVsDisbursements:[]};
 } else if(url.pathname.endsWith('/ledger')) {
  const page=Number(url.searchParams.get('page'));
  data={page,totalCount:24,items:[{id:'ride:'+page,category:'rides',type:'Fast Fare',subject:'Fixture Rider '+page,amount:2000,currency:'MWK',status:'Completed',createdAt:'2026-09-25T06:00:00Z',paymentType:'wallet'}]};
 } else throw new Error('Unexpected request '+url.pathname);
 return {data,status:200,statusText:'OK',headers:{},config};
};
const cache=new QueryClient({defaultOptions:{queries:{retry:false}}});
const user={id:'admin',role:'admin',accountContext:'admin',adminRole:location.search?'fleet_manager':'super_admin'};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:cache},h(AuthContext.Provider,{value:{user}},h(MemoryRouter,null,h(Finances)))));
</script></body></html>`;
const server = await createServer({ root, configFile:false, envDir:temporary, cacheDir:path.join(temporary,'cache'),
  resolve:{alias:{'@':path.join(root,'src')}}, plugins:[react(),{name:'finance-fixture',configureServer(server){
    server.middlewares.use('/__finance',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__finance',html));});
  }}], server:{host:'127.0.0.1',port:0} });
let browser;
try {
  const {getRideFare}=await server.ssrLoadModule('/src/utils/ride-fare.ts');
  assert.equal(getRideFare({serviceFare:2000,originalFare:2000,fare:0}),2000);
  assert.equal(getRideFare({serviceFare:1000,originalFare:1050,fare:1050}),1000);
  assert.equal(getRideFare({originalFare:3000,fare:500}),3000);
  assert.equal(getRideFare({serviceFare:0,originalFare:3000,fare:500}),0);
  assert.equal(getRideFare({}),undefined);
  await server.listen(); const base=server.resolvedUrls.local[0];
  browser=await puppeteer.launch({headless:true}); const page=await browser.newPage();
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request',r=>new URL(r.url()).origin===new URL(base).origin?r.continue():r.abort());
  const waitText=text=>page.waitForFunction(text=>document.body.textContent.includes(text),{},text);
  const click=async text=>{
    await page.waitForFunction(text=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===text&&!b.disabled),{},text);
    await page.evaluate(text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text&&!b.disabled).click(),text);
  };
  const lastParams=()=>page.evaluate(()=>window.requests.filter(r=>r.path.endsWith('/ledger')).at(-1).params);
  const dates=async(from,to)=>{
    for(const [index,value] of [[0,from],[1,to]]) await page.evaluate((index,value)=>{
      const input=document.querySelectorAll('input[type=date]')[index];
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
      input.dispatchEvent(new Event('input',{bubbles:true}));
    },index,value);
  };
  for(const width of [1440,768]) {
    await page.setViewport({width,height:1000}); await page.goto(base+'__finance'); await waitText('Fixture Rider 1');
    assert.ok((await lastParams()).fromUtc); assert.ok((await lastParams()).toUtc);
    assert.equal(await page.$$('input[type=date]').then(x=>x.length),0);
    await click('Next'); await waitText('Fixture Rider 2');
    await click('Today'); await waitText('Fixture Rider 1'); assert.equal((await lastParams()).page,'1');
    await click('All time'); await waitText('Fixture Rider 1');
    await page.waitForFunction(()=>window.requests.filter(r=>r.path.endsWith('/ledger')).at(-1).params.unboundedFrom==='true');
    assert.equal((await lastParams()).fromUtc,undefined); assert.equal((await lastParams()).toUtc,undefined);
    await click('Custom'); await page.waitForSelector('input[type=date]');
    await dates('2026-09-01','2026-09-25'); await waitText('Fixture Rider 1');
    await page.waitForFunction(()=>window.requests.filter(r=>r.path.endsWith('/ledger')).at(-1).params.toUtc==='2026-09-25T22:00:00.000Z');
    assert.equal((await lastParams()).fromUtc,'2026-08-31T22:00:00.000Z');
    await dates('2026-09-27','2026-09-25'); await page.waitForSelector('[role=alert]');
    assert.equal(await page.$$('table').then(x=>x.length),0);
    await dates('','2026-09-25'); await waitText('Fixture Rider 1');
    assert.equal((await lastParams()).unboundedFrom,'true');
    await page.screenshot({path:'/tmp/ecoride-finance-period-'+width+'.png',fullPage:true});
  }
  await page.goto(base+'__finance'); await waitText('Fixture Rider 1');
  await page.evaluate(()=>{window.fail=true;}); await click('All time'); await waitText('Failed to load finance data.');
  assert.equal(await page.evaluate(()=>document.body.textContent.includes('PRIVATE_DETAIL')),false);
  await page.evaluate(()=>{window.fail=false;}); await click('Today'); await waitText('Fixture Rider 1');
  await page.goto(base+'__finance?denied'); await waitText('Access denied.');
  assert.equal(await page.evaluate(()=>window.requests.length),0);
  assert.deepEqual(errors,[]);
  console.log('PASS: fare presentation, shared finance periods, bounds, paging reset, error recovery, access control, desktop/tablet.');
} finally {
  if(browser) await browser.close(); await server.close(); await fs.rm(temporary,{recursive:true,force:true});
}
