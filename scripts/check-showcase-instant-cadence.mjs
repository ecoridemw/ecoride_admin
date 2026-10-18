// Real Admin pages and API client against isolated local fixtures. No live settings or payments.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-showcase-cadence-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import Settings from '/src/pages/settings/system-configs-page.tsx';
import Showcases from '/src/pages/services/marketing-showcases-page.tsx';
import api,{createMarketingShowcase,updateMarketingShowcase} from '/src/api.ts';import axios from 'axios';
import '/src/index.css';
window.requests=[];window.failure=400;
window.testSave=async(status,method)=>{window.failure=status;try {await (method==='post'?createMarketingShowcase({}):updateMarketingShowcase('fixture',{}));return 'saved';}catch(error){return error.message;}};
const catalogue=['Disbursements:Cadence','DriverAutoRating:Cadence'].map(key=>({key,label:key,dataType:'string',defaultValue:'daily',category:'Disbursements',source:'db',description:'Fixture cadence'}));
api.defaults.adapter=async config=>{
 window.requests.push({url:config.url,method:config.method,data:config.data});
 if(config.url==='/marketing-showcase-cards/admin/routes' && location.search.includes('unavailable'))throw new axios.AxiosError('Unavailable',undefined,config,undefined,{status:503,data:{},config,headers:{},statusText:'Fixture'});
 if(config.method!=='get')throw new axios.AxiosError('Request failed with status code '+window.failure,undefined,config,undefined,{status:window.failure,data:{error:window.failure===400?'Internal Rider route is not allowed':'private backend stack trace'},config,headers:{},statusText:'Fixture'});
 let data=[];
 if(config.url==='/admin/system-configurations/catalogue')data=catalogue;
 else if(config.url==='/admin/system-configurations')data=catalogue.map((c,i)=>({...c,id:'config-'+i,value:'daily',isActive:true,effectiveValue:'daily',effectiveSource:'database',createdAt:'2026-10-03T00:00:00Z',updatedAt:'2026-10-03T00:00:00Z'}));
 else if(config.url==='/marketing-showcase-cards/admin/routes')data=[{path:'/',label:'Fixture Home'},{path:'/favorite-drivers',label:'Fixture Favorites'}];
 else if(config.url.includes('/metrics'))data={metrics:{impressions:0,uniqueViewers:0,interactions:0,ctrPercent:0},cards:[]};
 return {data,status:200,statusText:'OK',headers:{},config};
};
const h=React.createElement;
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}})},h(AuthContext.Provider,{value:{user:{id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(MemoryRouter,null,h(location.search.includes('showcase')?Showcases:Settings)))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{
 name:'showcase-cadence-fixture',configureServer(server){server.middlewares.use('/__check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__check',html));});}
}],define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen(); const base=server.resolvedUrls.local[0];
 browser=await puppeteer.launch({headless:true});const page=await browser.newPage();const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.setRequestInterception(true);
 page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('ecoride_admin_token','fixture');localStorage.setItem('ecoride_admin_expires_at','2099-01-01T00:00:00Z');});
 await page.setViewport({width:1440,height:1000});
 const click=async text=>{await page.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t),{},text);await page.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t).click(),text);};
 console.log('Checking cadence selectors.');
 await page.goto(base+'__check');
 await page.waitForFunction(()=>document.querySelectorAll('tbody tr').length===2);
 const edit=async key=>{await page.evaluate(k=>document.querySelector('tbody [title="'+k+'"]')?.closest('tr').querySelector('[aria-label="More actions"]').click(),key);await click('Edit');await page.waitForSelector('[role="dialog"]');};
 await edit('Disbursements:Cadence');await page.click('[role="dialog"] [aria-label="Configuration value"]');
 await click('instant (1 minute after completion)');await click('Stage');
 await edit('DriverAutoRating:Cadence');await page.click('[role="dialog"] [aria-label="Configuration value"]');
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].some(option=>option.textContent.includes('instant'))),false);
 await page.keyboard.press('Escape');await click('Cancel');
 assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method!=='get').length),0,'staging never publishes settings');
 console.log('Checking showcase routes and safe API errors.');
 await page.goto(base+'__check?showcase');await click('New showcase');await page.waitForSelector('[role="dialog"]');
 const openField=async label=>page.evaluate(name=>[...document.querySelectorAll('[role="dialog"] label')].find(l=>l.querySelector('span')?.textContent===name).querySelector('button').click(),label);
 await openField('Action Type');await click('Rider route');await openField('Rider Route');
 await page.waitForFunction(()=>document.querySelectorAll('[role="option"]').length===2);
 assert.deepEqual(await page.$$eval('[role="option"]',options=>options.map(option=>option.textContent.trim())),['Fixture Home','Fixture Favorites']);
 await click('Fixture Favorites');await click('Save showcase');
 await page.waitForFunction(()=>document.querySelector('[role="alert"]')?.textContent.includes('Internal Rider route is not allowed'));
 assert.equal(await page.evaluate(()=>JSON.parse(window.requests.find(r=>r.method==='post').data).action.target),'/favorite-drivers');
 for(const method of ['post','put']){
  assert.equal(await page.evaluate((m)=>window.testSave(400,m),method),'Internal Rider route is not allowed');
  assert.equal(await page.evaluate((m)=>window.testSave(500,m),method),'Unable to save showcase. Refresh the page and try again.');
 }
 assert.equal(await page.evaluate(()=>window.testSave(404,'put')),'This showcase no longer exists. Refresh the page and try again.');
 console.log('Checking unsupported draft routes and catalog failure.');
 await page.evaluate(()=>localStorage.setItem('ecoride_draft_create_marketing_showcase',JSON.stringify({version:1,form:{action:{type:'internalRoute',target:'/unsupported'}}})));
 await page.goto(base+'__check?showcase');await click('New showcase');
 await page.waitForFunction(()=>document.querySelector('[role="alert"]')?.textContent.includes('Select a supported Rider route'));
 await click('Save showcase');
 await page.waitForFunction(()=>[...document.querySelectorAll('[role="alert"]')].filter(el=>el.textContent.includes('Select a supported Rider route')).length===2);
 assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method!=='get').length),0,'unsupported saved routes never reach API');
 await page.goto(base+'__check?showcase&unavailable');await click('New showcase');await click('Save showcase');
 await page.waitForFunction(()=>[...document.querySelectorAll('[role="alert"]')].filter(el=>el.textContent.includes('Rider routes are unavailable')).length===2);
 assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method!=='get').length),0,'missing route catalog blocks writes');
 assert.deepEqual(errors,[]);
 console.log('PASS: instant offered only for disbursements, staged settings stay local, showcase selector uses API catalog, route payload and safe 400/404/500 errors.');
} finally {
 if(browser)await browser.close();await server.close();await rm(temporary,{recursive:true,force:true});
}
