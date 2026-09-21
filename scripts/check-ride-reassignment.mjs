// Local-only fixture: no real ride changes or OTP emails are sent.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-reassignment-qa-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {RideReassignmentDialog,canReassignRide} from '/src/components/ride-reassignment-dialog.tsx';import '/src/index.css';
window.canReassign=canReassignRide;const h=React.createElement;
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(RideReassignmentDialog,{ride:{id:'ride-1',status:'accepted',riderName:'Test Rider',driverName:'Current Driver'},onClose:()=>window.closedCount=(window.closedCount??0)+1,onReassigned:()=>window.assignedCount=(window.assignedCount??0)+1})));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),
  plugins:[react(),{name:'reassignment-fixture',configureServer(server){server.middlewares.use('/__reassign',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__reassign',html));});}}],
  define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
  await server.listen(); const base=server.resolvedUrls.local[0];
  browser=await puppeteer.launch({headless:true}); const page=await browser.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.evaluateOnNewDocument(()=>{localStorage.setItem('ecoride_admin_token','fixture');localStorage.setItem('ecoride_admin_expires_at',new Date(Date.now()+3600000).toISOString());});
  const otpRequests=[];const confirmations=[];let held;let rejectCode=true;
  await page.setRequestInterception(true);
  page.on('request',request=>{
    const url=new URL(request.url());if(url.origin!==new URL(base).origin)return void request.abort();
    if(!url.pathname.startsWith('/api/'))return void request.continue();
    const reply=(body,status=200)=>void request.respond({status,contentType:'application/json',body:JSON.stringify(body)});
    if(url.pathname.endsWith('/reassignment-drivers'))return reply(url.searchParams.get('search')==='Missing'?[]:[{driverId:'next-driver',name:'Replacement Driver',vehicle:'Toyota · Test',status:'online'}]);
    if(url.pathname.endsWith('/reassign-otp')){otpRequests.push(JSON.parse(request.postData()));return reply({challengeId:'challenge-'+otpRequests.length,emailHint:'ad***@example.com',expiresAt:new Date(Date.now()+300000).toISOString()});}
    if(url.pathname.endsWith('/reassign')){
      confirmations.push(JSON.parse(request.postData()));
      if(rejectCode)return reply({error:'The verification code is invalid or has expired.'},403);
      held=request;return;
    }
    return reply({error:'Unexpected fixture request'},404);
  });
  await page.setViewport({width:1280,height:900});await page.goto(base+'__reassign');
  await page.waitForSelector('input');
  assert.equal(await page.evaluate(()=>window.canReassign('completed')),false);
  assert.equal(await page.evaluate(()=>window.canReassign('cancelled')),false);
  assert.equal(await page.evaluate(()=>window.canReassign('accepted',new Date().toISOString())),false);
  assert.equal(await page.evaluate(()=>window.canReassign('in_progress')),false);
  assert.equal(await page.locator('button::-p-text(Send verification code)').waitHandle().then(handle=>handle.evaluate(el=>el.disabled)),true);
  await page.locator('input').fill('Missing');
  await page.waitForFunction(()=>document.body.innerText.includes('No eligible drivers'));
  await page.locator('input').fill('Replacement');
  await page.waitForSelector('[role="option"]');
  assert.equal(await page.evaluate(()=>document.activeElement.value),'Replacement');
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>window.closedCount??0),0);
  await page.keyboard.type(' Driver');await page.waitForSelector('[role="option"]');
  await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
  await page.locator('textarea').fill('Vehicle change requested');
  assert.equal(confirmations.length,0);
  await page.locator('button::-p-text(Send verification code)').click();
  await page.waitForFunction(()=>document.body.innerText.includes('ad***@example.com'));
  assert.deepEqual(otpRequests[0],{driverId:'next-driver',reason:'Vehicle change requested'});
  assert.equal(await page.$eval('textarea',el=>el.disabled),true);
  assert.equal(confirmations.length,0);
  await page.screenshot({path:'/tmp/ecoride-reassignment-desktop.png',fullPage:true});
  const fillOtp=async()=>{
    const inputs=await page.$$('input:not(:disabled)');
    await inputs[0].focus();await page.keyboard.type('123456', {delay: 60});
    await page.waitForFunction(()=>[...document.querySelectorAll('input:not(:disabled)')].map(el=>el.value).join('')==='123456');
  };
  await fillOtp();await page.locator('button::-p-text(Confirm reassignment)').click();
  await page.waitForFunction(()=>document.body.innerText.includes('invalid or has expired'));
  assert.deepEqual(confirmations[0],{challengeId:'challenge-1',otpCode:'123456'});
  assert.equal(await page.evaluate(()=>window.assignedCount??0),0);
  await page.locator('button::-p-text(Resend code)').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('input:not(:disabled)')].every(el=>el.value===''));
  assert.equal(otpRequests.length,2);await fillOtp();rejectCode=false;
  await page.locator('button::-p-text(Confirm reassignment)').click();
  await page.waitForFunction(()=>document.body.innerText.includes('Starting dispatch…'));
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>window.closedCount??0),0);
  assert(held);await held.respond({status:200,contentType:'application/json',body:JSON.stringify({success:true,driverId:'next-driver',status:'in_progress'})});
  await page.waitForFunction(()=>window.assignedCount===1);
  assert.equal(confirmations[1].challengeId,'challenge-2');
  await page.setViewport({width:390,height:844});await page.screenshot({path:'/tmp/ecoride-reassignment-mobile.png',fullPage:true});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('Reassignment browser checks passed: operational states, automatic driver results, focus, empty search, OTP gating/binding, invalid code, resend, busy dismissal protection, success and responsive layout.');
} finally {await browser?.close();await server.close();await rm(temporary,{recursive:true,force:true});}
