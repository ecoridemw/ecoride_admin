import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-deallocation-check-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client'; import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {WalletDeallocationPanel} from '/src/components/wallet-deallocation-panel.tsx'; import {AuthContext} from '/src/context/auth-context-state.ts';
import api from '/src/api.ts'; import '/src/index.css'; const h=React.createElement; window.requests=[]; window.fixtureClosed=false;
let operation; const grant={id:'grant',userId:'rider',name:'Alice',source:'admin',reconciliationStatus:'attributed',issued:5000,consumed:1000,reserved:1000,deallocated:0,available:3000,issuedAt:new Date().toISOString(),canDeallocate:true};
api.defaults.adapter=async config=>{const body=config.data?JSON.parse(config.data):undefined;window.requests.push({url:config.url,body});let data;
if(config.url.endsWith('/grants'))data=[grant];
else if(config.url.endsWith('/preview'))data=operation={id:'operation',actorId:'admin',reason:body.reason,status:'preview',requiresApproval:false,snapshotHash:'snapshot',createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+600000).toISOString(),items:body.items.map(i=>({...grant,grantId:i.grantId,amount:i.amount}))};
else if(config.url.endsWith('/otp'))data={otpId:'otp',destinationMasked:'ad***@example.test',expiresAt:new Date(Date.now()+600000).toISOString()};
else if(config.url.endsWith('/submit')){await new Promise(resolve=>setTimeout(resolve,300));data=operation={...operation,status:'completed',items:operation.items.map(i=>({...i,ledgerId:'debit'}))};}
else data=operation;
return {data,status:200,statusText:'OK',headers:{},config};};
const user={id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'};const cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:cache},h(AuthContext.Provider,{value:{user}},h(WalletDeallocationPanel,{onClose:()=>window.fixtureClosed=true}))));
</script></body></html>`;
const server=await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),resolve:{alias:{'@':path.join(root,'src')}},plugins:[react(),{name:'fixture',configureServer(server){server.middlewares.use('/__deallocation',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__deallocation',html));});}}],server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.setRequestInterception(true);page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
 await page.goto(base+'__deallocation');await page.waitForSelector('[role="dialog"]');
 const click=async text=>{await page.waitForFunction(text=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===text&&!b.disabled),{},text);await page.evaluate(text=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===text).click(),text);};
 await click('Use available');await page.type('textarea','Correct duplicate award');await click('Review deallocation');
 await page.waitForFunction(()=>document.body.textContent.includes('Review before authorization'));
 const preview=await page.evaluate(()=>window.requests.find(r=>r.url.endsWith('/preview')).body);assert.deepEqual(preview.items,[{grantId:'grant',amount:3000}]);
 assert.equal(await page.$$eval('input[type="number"]',elements=>elements.length),0);
 await click('Send admin verification code');for(let i=0;i<6;i++)await page.type('[aria-label="OTP digit '+(i+1)+'"]',String(i+1));
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Verify and deallocate')).click());
 await page.waitForFunction(()=>document.querySelector('[aria-label="Close deallocation panel"]').disabled);await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>window.fixtureClosed),false);
 await page.waitForFunction(()=>document.body.textContent.includes('Credit deallocated'));
 const submit=await page.evaluate(()=>window.requests.find(r=>r.url.endsWith('/submit')).body);assert.equal(submit.snapshotHash,'snapshot');assert.equal(submit.otpId,'otp');
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.startsWith('Verify and deallocate'))),false);
 assert.deepEqual(errors,[]);console.log('PASS: grant availability, immutable deallocation amounts, bound OTP, pending Escape guard, completed debit history.');
} finally {if(browser)await browser.close();await server.close();await fs.rm(temporary,{recursive:true,force:true});}
