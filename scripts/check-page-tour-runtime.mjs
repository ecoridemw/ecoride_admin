// Exercise the real Joyride controller against nested finance-table fixtures, without API calls.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-tour-runtime-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {MemoryRouter,useNavigate} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AuthenticatedPageTourProvider,usePageTour} from '/src/tours/page-tour-provider.tsx';
import {revealTourTarget} from '/src/tours/page-tour-visibility.ts';import '/src/index.css';
const h=React.createElement;window.revealTourTarget=revealTourTarget;
function Fixture(){const {replayCurrentTour}=usePageTour();const navigate=useNavigate();window.navigate=navigate;
return h('div',{style:{height:'100vh',display:'flex',flexDirection:'column'}},
 h('header',{style:{height:64,flexShrink:0}},h('button',{id:'replay',onClick:replayCurrentTour},'Replay guide')),
 h('main',{'data-tour':'page-content',style:{overflow:'auto',flex:1,minHeight:0,padding:24}},
 h('h1',{'data-tour':'page-header',style:{height:64}},'Finance fixture'),
 h('div',{id:'finance-period',style:{height:80}},'Period'),
 h('div',{'data-tour':'page-metrics',style:{height:180}},'Metrics'),
 h('div',{id:'finance-overview-chart',style:{height:1000}},'Chart'),
 h('section',{id:'finance-ledger'},
 h('div',{id:'finance-ledger-category',style:{height:60}},'Category'),
 h('div',{id:'finance-ledger-filters',style:{height:60}},'Search'),
 h('div',{id:'wide-table',style:{overflow:'auto'}},h('table',{id:'table-finance-overview',style:{width:2200,height:600}},
 h('thead',null,h('tr',null,...['Name','Date','Status','Amount','Reference'].map(x=>h('th',{key:x,style:{width:440}},x)))),h('tbody',null,h('tr',null,h('td',null,'Row'))))),
 h('div',{id:'finance-ledger-pagination',style:{height:60}},'Pages'))));}
createRoot(document.getElementById('root')).render(h(React.StrictMode,null,h(AuthContext.Provider,{value:{user:{id:'tour-qa',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(MemoryRouter,{initialEntries:['/finances']},h(AuthenticatedPageTourProvider,null,h(Fixture))))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{name:'tour-fixture',configureServer(server){server.middlewares.use('/__tour_check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__tour_check',html));});}}],resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();const errors=[];
 page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
 await page.setRequestInterception(true);page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
 await page.setViewport({width:1280,height:800});await page.goto(base+'__tour_check');
 const title=async text=>{console.log('Await:',text);try{await page.waitForFunction(t=>document.querySelector('[role="alertdialog"] h2')?.textContent===t,{},text);}catch(e){console.error(await page.$eval('body',e=>e.innerText));throw e;}};
 const click=async text=>{for(const button of await page.$$('[role="alertdialog"] button')){if(await button.evaluate(b=>b.textContent.trim())===text){await button.click();return;}}throw new Error('Missing guide action: '+text);};
 const inView=async selector=>page.$eval(selector,e=>{const r=e.getBoundingClientRect(),m=document.querySelector('main').getBoundingClientRect();return r.top>=m.top-1&&r.bottom<=m.bottom+1&&r.left>=m.left-1&&r.right<=m.right+1;});
 await title('Financial oversight');
 await click('Next');await title('Choose the reporting period');
 await click('Back');await title('Financial oversight');
 await page.keyboard.press('ArrowRight');await title('Choose the reporting period');
 await click('Next');await title('Financial health');
 await click('Next');await title('Charts and composition');
 assert(await inView('[role="alertdialog"]'),'large-target card stays inside visible main area');
 await click('Next');await title('Choose the ledger category');assert(await inView('#finance-ledger-category'));
 assert(await page.$eval('main',e=>e.scrollTop)>0,'main container scrolls to bottom ledger');
 await click('Next');await title('Find the underlying entries');assert(await inView('#finance-ledger-filters'));
 await click('Next');await title('Ledger drill-down');
 await click('Next');await title('Read the full ledger');
 assert(await page.$eval('#wide-table',e=>e.scrollLeft)>0,'wide table scrolls horizontally');
 assert(await inView('#table-finance-overview th:last-child'));
 await click('Next');await title('Continue through the ledger');assert(await inView('#finance-ledger-pagination'));
 await click('Finish');await page.waitForFunction(()=>!document.querySelector('[role="alertdialog"]'));
 // Find the record using its established portal-scoped key rather than a hardcoded prefix.
 const outcome=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.endsWith(':tour:tour-qa:finances')).map(k=>JSON.parse(localStorage.getItem(k)).lastOutcome)[0]);
 assert.equal(await outcome(),'completed');
 await page.reload();await page.waitForSelector('#replay');assert.equal(await page.$('[role="alertdialog"]'),null,'seen tour does not restart on reload');
 await page.click('#replay');await title('Financial oversight');await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('[role="alertdialog"]'));assert.equal(await outcome(),'skipped');
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 // Deliberately partially clip a target, then verify it is fully revealed.
 await page.evaluate(async()=>{const main=document.querySelector('main'),target=document.querySelector('#finance-ledger-category');main.scrollTop=target.offsetTop-main.offsetTop-30;await window.revealTourTarget(target,new AbortController().signal);});
 assert(await inView('#finance-ledger-category'));
 await page.setViewport({width:390,height:844});await page.click('#replay');await title('Financial oversight');assert(await inView('[role="alertdialog"]'),'mobile card fits viewport');
 await page.waitForFunction(()=>{const b=document.querySelector('[role="alertdialog"] button');const r=b.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b;});
 await page.waitForFunction(()=>[...document.querySelectorAll('.react-joyride__floater')].some(e=>e.querySelector('[role="alertdialog"]')&&getComputedStyle(e).opacity==='1'));
 await page.screenshot({path:'/tmp/ecoride-joyride-mobile.png'});
 await page.evaluate(()=>window.navigate('/unregistered-route'));await page.waitForFunction(()=>!document.querySelector('[role="alertdialog"]'));
 assert.deepEqual(errors,[]);console.log('PASS: Joyride auto-start, back/next/keyboard, nested vertical/horizontal scroll, partial targets, completion/persistence/replay, mobile and route cleanup.');
} finally {if(browser)await browser.close();await server.close();await rm(temporary,{recursive:true,force:true});}
