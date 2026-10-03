// Render the existing settings page against local fixtures; no settings are published.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-policy-configs-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import Settings from '/src/pages/settings/system-configs-page.tsx';
import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;window.requests=[];
const catalogue=[
 ['DriverPresence:OnlinePresenceType','Online Presence Type','string','Persist','Driver App'],
 ['Dispatch:FirstRoundMinutes','Initial Dispatch Duration (minutes)','int','10','Dispatch'],
 ['Dispatch:RetryRoundMinutes','Redispatch Duration (minutes)','int','5','Dispatch'],
 ['Dispatch:MaxRedispatches','Maximum Redispatches','int','3','Dispatch'],
 ['Dispatch:AutomaticRedispatchEnabled','Automatic Redispatch','bool','true','Dispatch']
].map(([key,label,dataType,defaultValue,category])=>({key,label,dataType,defaultValue,category,source:'db',description:'Policy guidance: '+key}));
api.defaults.adapter=async config=>{window.requests.push({url:config.url,method:config.method});let data=[];
 if(config.url==='/admin/system-configurations/catalogue')data=catalogue;
 else if(config.url==='/admin/system-configurations')data=catalogue.map((c,i)=>({...c,id:'config-'+i,value:c.defaultValue,isActive:true,effectiveValue:c.defaultValue,effectiveSource:'database',createdAt:'2026-10-03T00:00:00Z',updatedAt:'2026-10-03T00:00:00Z'}));
 return {data,status:200,statusText:'OK',headers:{},config};};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(AuthContext.Provider,{value:{user:{id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(MemoryRouter,null,h(Settings)))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{name:'policy-configs-fixture',configureServer(server){server.middlewares.use('/__configs_check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__configs_check',html));});}}],define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.setRequestInterception(true);page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('ecoride_admin_token','fixture');localStorage.setItem('ecoride_admin_expires_at',new Date(Date.now()+3600000).toISOString());});
 await page.setViewport({width:1440,height:1000});await page.goto(base+'__configs_check');
 await page.waitForFunction(()=>document.querySelectorAll('tbody tr').length===5);
 const click=async text=>{await page.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t),{},text);await page.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t).click(),text);};
 const edit=async key=>{await page.evaluate(k=>document.querySelector('tbody [title="'+k+'"]')?.closest('tr').querySelector('[aria-label="More actions"]').click(),key);await click('Edit');await page.waitForSelector('[role="dialog"]');};
 for(const [key,min,max,value] of [['Dispatch:FirstRoundMinutes','1','20','10'],['Dispatch:RetryRoundMinutes','1','20','5'],['Dispatch:MaxRedispatches','0','3','3']]) {
  await edit(key);const input=await page.$('[role="dialog"] input[aria-label="Configuration value"]');
  assert.deepEqual(await input.evaluate(e=>[e.min,e.max,e.value]),[min,max,value]);
  assert(await page.$eval('[role="dialog"]',el=>el.innerText.includes('Policy guidance:')));
  await input.evaluate(e=>{e.value='99';});assert.equal(await input.evaluate(e=>e.checkValidity()),false);
  await click('Cancel');
 }
 await edit('DriverPresence:OnlinePresenceType');await page.click('[aria-label="Online Presence Type"]');await click('Strict');
 assert.equal(await page.$eval('[aria-label="Online Presence Type"]',el=>el.textContent.trim()),'Strict');await click('Stage');
 await page.waitForFunction(()=>document.body.innerText.includes('Pending update'));
 await edit('Dispatch:AutomaticRedispatchEnabled');await page.click('[role="dialog"] [aria-label="Configuration value"]');await click('False');await click('Stage');
 assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method!=='get').length),0);
 assert.deepEqual(errors,[]);console.log('PASS: five settings render, bounded duration/retry inputs, field guidance, Persist/Normal/Strict and boolean selectors, staged edits without publishing.');
} finally {if(browser)await browser.close();await server.close();await rm(temporary,{recursive:true,force:true});}
