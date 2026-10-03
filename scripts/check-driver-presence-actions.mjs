// Local fixtures only; no production requests or availability mutations.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-presence-qa-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import Driver from '/src/pages/user-centre/driver-detail-page.tsx';
import Drivers from '/src/pages/user-centre/drivers-page.tsx';
import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;const params=new URLSearchParams(location.search);window.requests=[];window.fail=false;
const driver={id:'driver',userId:'user',firstName:'Fixture',lastName:'Driver',fullName:'Fixture Driver',phone:'+265991234567',email:'driver@example.test',approvalStatus:'approved',status:'online',isActive:true,isEligible:true,kycStatus:'verified',rating:4.5,totalTrips:20,totalEarnings:50000,totalKilometres:30,totalHours:2,currentNetBalance:0,matureAvailableBalance:0,registrationFeeStatus:'paid',registrationFeePaidAt:'2026-01-01T00:00:00Z',registrationFeeAmountMwk:5000,vehicles:[],corporatePreferences:[],createdAt:'2026-01-01T00:00:00Z'};
api.defaults.adapter=async config=>{
 window.requests.push({url:config.url,method:config.method});const url=config.url;let data=[];
 if(url==='/admin/drivers/driver/send-offline') {if(window.fail)throw {response:{status:400,data:{error:'PRIVATE_ERROR'}}};driver.status='offline';data={};}
 else if(url==='/admin/drivers/driver')data={...driver};
 else if(url.split('?')[0]==='/admin/drivers')data={drivers:[{...driver}],totalCount:1,page:1,pageSize:100,totalPages:1,hasNextPage:false,hasPreviousPage:false};
 else if(url.includes('driver-app-version-policy'))data={currentVersion:'1.0.42.94'};
 else if(url.includes('/performance'))data={period:'all',completedTrips:20,earnings:50000,relevantCancelledTrips:0,metrics:{effectivenessRate:0,drivenHours:0,onlineHours:0,acceptanceRate:0,cancelRate:0,onTimeRate:0,driverCancelledCount:0,acceptedCount:0,offeredCount:0}};
 else if(url.includes('/stats'))data={totalDrivers:1,activeDrivers:1};
 return {data,status:200,statusText:'OK',headers:{},config};
};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(AuthContext.Provider,{value:{user:{id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(AdminDialogProvider,null,h(MemoryRouter,{initialEntries:[params.has('list')?'/drivers':'/drivers/driver']},h(Routes,null,h(Route,{path:'/drivers',element:h(Drivers)}),h(Route,{path:'/drivers/:id',element:h(Driver)})))))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{name:'presence-fixture',configureServer(server){server.middlewares.use('/__presence_check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__presence_check',html));});}}],define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.setRequestInterception(true);page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('ecoride_admin_token','fixture');localStorage.setItem('ecoride_admin_expires_at',new Date(Date.now()+3600000).toISOString());});
 const click=async text=>{await page.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t),{},text);await page.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t).click(),text);};
 for(const width of [1280,390]) {
  await page.setViewport({width,height:1000});await page.goto(base+'__presence_check');await page.waitForFunction(()=>document.body.innerText.includes('Send Offline'));
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Download PDF').nextElementSibling.textContent.trim()),'Edit');
  assert.equal(await page.evaluate(()=>document.body.innerText.includes('Deactivate')),false);
  await click('Send Offline');await page.waitForSelector('[role="dialog"]');await click('Cancel');
  assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method==='post').length),0);
  await page.evaluate(()=>{window.fail=true;});await click('Send Offline');await click('Confirm');
  await page.waitForFunction(()=>document.body.innerText.includes('Could not send the driver offline.'));
  assert.equal(await page.evaluate(()=>document.body.innerText.includes('PRIVATE_ERROR')),false);
  await page.evaluate(()=>{window.fail=false;});await click('Send Offline');await click('Confirm');
  await page.waitForFunction(()=>document.body.innerText.includes('Driver sent Offline.'));
  assert.equal(await page.evaluate(()=>window.requests.some(r=>r.url.includes('deactivate'))),false);
  await page.screenshot({path:path.join(temporary,'driver-'+width+'.png'),fullPage:true});
 }
 await page.goto(base+'__presence_check?list');await page.waitForSelector('[aria-label="More actions"]');await page.click('[aria-label="More actions"]');await click('Send Offline');await click('Confirm');
 await page.waitForFunction(()=>document.body.innerText.includes('Driver sent Offline.'));
 assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method==='post').length),1);
 assert.deepEqual(errors,[]);console.log('PASS: detail/list Send Offline, confirmation/cancel, dedicated endpoint, preserved account action, Edit after Download PDF, desktop/mobile.');
} finally {if(browser)await browser.close();await server.close();await rm(temporary,{recursive:true,force:true});}
