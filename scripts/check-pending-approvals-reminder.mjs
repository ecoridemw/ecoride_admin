// Render the existing admin UI against local fixtures; no live requests are sent.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-manual-reminder-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import PendingDriversPage from '/src/pages/user-centre/pending-drivers-page.tsx';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import api from '/src/api.ts';import {AxiosError} from 'axios';import '/src/index.css';
const h=React.createElement;window.requests=[];window.failReminder=false;window.holdReminder=false;
api.defaults.adapter=async config=>{window.requests.push({url:config.url,method:config.method,data:config.data});let data={count:0};
 if(config.url.startsWith('/admin/drivers?'))data={drivers:[],totalCount:0,page:1,pageSize:50};
 if(config.url==='/admin/operations/pending-approvals-reminder') {
  if(window.holdReminder)await new Promise(resolve=>window.releaseReminder=resolve);
  if(window.failReminder)throw new AxiosError('conflict',undefined,config,undefined,{data:{error:'Configure Notify Primary Admin Operations recipients before sending a reminder.'},status:409,statusText:'Conflict',headers:{},config});
  data={emailId:'fixture-email',recipientCount:2,status:'queued'};
 }
 return {data,status:200,statusText:'OK',headers:{},config};};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(AuthContext.Provider,{value:{user:{id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(MemoryRouter,null,h(AdminDialogProvider,null,h(PendingDriversPage))))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{name:'policy-configs-fixture',configureServer(server){server.middlewares.use('/__configs_check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__configs_check',html));});}}],define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.setRequestInterception(true);page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('ecoride_admin_token','fixture');localStorage.setItem('ecoride_admin_expires_at',new Date(Date.now()+3600000).toISOString());});
 await page.setViewport({width:1440,height:1000});await page.goto(base+'__configs_check');
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Send admin email reminder'));
 const button=await page.evaluateHandle(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Send admin email reminder'));
 assert.equal(await button.evaluate(el=>el.classList.contains('btn-green')),true);
 const header=await button.evaluate(el=>{const row=el.closest('[data-tour="page-header"]');const rect=row.getBoundingClientRect();const b=el.getBoundingClientRect();return {text:row.innerText,right:b.right,headerRight:rect.right};});
 assert(header.text.includes('Pending Driver Registrations'));assert(Math.abs(header.right-header.headerRight)<2);
 await page.evaluate(()=>window.holdReminder=true);await button.asElement().click();
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.disabled&&b.textContent==='Sending reminder…'));
 assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method==='post').length),1);
 await page.evaluate(()=>window.releaseReminder());
 await page.waitForSelector('[role="dialog"]');assert(await page.$eval('[role="dialog"]',el=>el.innerText.includes('queued for 2 operations recipients')));
 const request=await page.evaluate(()=>window.requests.find(r=>r.method==='post'));assert.match(JSON.parse(request.data).requestId,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 const close=async()=>page.evaluate(()=>[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.trim()==='Done').click());await close();
 await page.evaluate(()=>{window.holdReminder=false;window.failReminder=true;});await button.asElement().click();await page.waitForSelector('[role="dialog"]');
 assert(await page.$eval('[role="dialog"]',el=>el.innerText.includes('Configure Notify Primary Admin Operations')));await close();
 await page.setViewport({width:390,height:844});
 assert.equal(await button.evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth),true);
 assert.deepEqual(errors,[]);console.log('PASS: existing PageHeader right-aligned btn-green action, duplicate-click guard, UUID request, shared dialog queued/configuration feedback and mobile width; all email requests mocked.');

} finally {if(browser)await browser.close();await server.close();await rm(temporary,{recursive:true,force:true});}
