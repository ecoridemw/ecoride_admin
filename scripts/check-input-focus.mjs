// Real browser regression with synthetic, fully intercepted admin writes.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-focus-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {RideCompletionDialog} from '/src/components/ride-completion-dialog.tsx';
import {AdminSidePanel} from '/src/components/admin-side-panel.tsx';
import {InputControl,NumberInputField,TextInputField,TextAreaField} from '/src/components/form-controls.tsx';
import '/src/index.css';const h=React.createElement;
function App(){
 const [tick,setTick]=React.useState(0),[number,setNumber]=React.useState(),[text,setText]=React.useState(''),[search,setSearch]=React.useState(''),[phone,setPhone]=React.useState(''),[area,setArea]=React.useState('');
 React.useEffect(()=>{const t=setInterval(()=>setTick(v=>v+1),80);return()=>clearInterval(t)},[]);
 const fields=h(React.Fragment,null,h('h2',{id:'fields-title'},'Fields'),h('output',{id:'tick'},tick),
 h(NumberInputField,{id:'number',label:'Amount',value:number,onChange:setNumber,step:'0.01'}),
 h(TextInputField,{id:'text',label:'Text',value:text,onChange:setText}),
 h(InputControl,{id:'search','aria-label':'Search',value:search,onChange:e=>setSearch(e.target.value),onClear:()=>setSearch('')}),
 h(TextInputField,{id:'phone',type:'tel',label:'Phone',value:phone,onChange:setPhone}),
 h(TextAreaField,{id:'area',label:'Notes',value:area,onChange:setArea}));
 if(location.search.includes('completion'))return h(RideCompletionDialog,{ride:{id:'fixture-ride',driverName:'Test driver',status:'driver_arrived',paymentType:'cash',fare:29258,actualFare:29258,updatedAt:tick},onClose:()=>{},onCompleted:()=>{document.body.dataset.completed='yes'}});
 return location.search.includes('panel')?h(AdminSidePanel,{labelledBy:'fields-title',onClose:()=>{}},fields):fields;
}
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient()},h(App)));
</script></body></html>`;
const server=await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{name:'focus-fixture',configureServer(server){server.middlewares.use('/__focus',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__focus',html));});}}],define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();
 const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('ecoride_admin_token','fixture');localStorage.setItem('ecoride_admin_expires_at',new Date(Date.now()+3600000).toISOString());});
 await page.setRequestInterception(true);page.on('request',req=>{const url=new URL(req.url());if(url.origin!==new URL(base).origin)return void req.abort();if(!url.pathname.startsWith('/api/'))return void req.continue();requests.push(JSON.parse(req.postData()));return void req.respond({status:200,contentType:'application/json',body:JSON.stringify({ride:{id:'fixture-ride',status:'completed'},cashReceived:29258,changeReturned:0,resultingDebt:0})});});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 for(const mode of ['', '?panel']){
  await page.goto(base+'__focus'+mode);await page.waitForSelector('#number');
  for(const [id,value] of [['number','29258'],['text','Continuous input stays focused'],['search','Rider name search'],['phone','991234567'],['area','An uninterrupted completion reason']]){
   await page.focus('#'+id);await page.evaluate(id=>{window.originalInput=document.getElementById(id)},id);
   await page.keyboard.type(value,{delay:70});
   assert.equal(await page.$eval('#'+id,e=>e.value),value,`${mode} ${id}: all keystrokes retained`);
   assert(await page.evaluate(id=>document.activeElement===window.originalInput&&window.originalInput===document.getElementById(id),id),`${mode} ${id}: node and focus survive first character and background refresh`);
   for (let i=0;i<value.length;i++) await page.keyboard.press('Backspace');
   assert.equal(await page.$eval('#'+id,e=>e.value),'',`${id}: backspace clears field`);
   await page.keyboard.type(value,{delay:25});
   assert.equal(await page.$eval('#'+id,e=>e.value),value,`${mode} ${id}: empty-to-filled retains focus`);
  }
  await page.focus('#number');
  await page.evaluate(()=>{window.originalInput=document.getElementById('number')});
  await page.click('button[aria-label="Clear field"]');
  assert.equal(await page.$eval('#number',e=>e.value),'');
  assert(await page.evaluate(()=>document.activeElement===window.originalInput),'clear button retains input focus');
  await page.keyboard.type('29258',{delay:35});
  assert.equal(await page.$eval('#number',e=>e.value),'29258');
 }
 await page.goto(base+'__focus?completion');await page.waitForSelector('input[type="number"]');
 await page.type('textarea','Driver forgot to progress state',{delay:35});
 await page.type('input[type="number"]','29258',{delay:100});
 assert.equal(await page.$eval('input[type="number"]',e=>e.value),'29258');
 assert(await page.evaluate(()=>document.body.innerText.includes('Cash collection to record: MWK 29,258')));
 await page.screenshot({path:path.join(tmpdir(),'ecoride-cash-completion-focus.png'),fullPage:true});
 await page.locator('button::-p-text(Confirm completion)').click();
 await page.waitForFunction(()=>document.body.dataset.completed==='yes');
 assert.deepEqual(requests,[{reason:'Driver forgot to progress state',cashReceived:29258}]);
 await page.goto(base+'__focus?completion');await page.waitForSelector('input[type="number"]');
 await page.type('textarea','Invalid precision must not submit');
 await page.type('input[type="number"]','29.258',{delay:80});
 await page.locator('button::-p-text(Confirm completion)').click();
 assert.equal(await page.$eval('input[type="number"]',e=>e.validity.stepMismatch),true);
 assert.equal(requests.length,1,'invalid precision must not submit a second completion');
 assert.deepEqual(errors,[]);
 console.log('PASS: continuous numeric/text/search/phone/textarea input, clear and retype, stable DOM/focus under 80ms background refreshes, page/panel, real completion request MWK 29,258.');
} finally {await browser?.close();await server.close();await fs.rm(temporary,{recursive:true,force:true});}
