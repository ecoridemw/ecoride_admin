// Fully intercepted local fixture: no real dispatch, email or admin writes.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-audit-qa-'));
const html = `<html><body><div id="root" style="padding:20px"></div><script type="module">
import React from 'react';import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import RidesActivityPage from '/src/pages/rides/rides-activity-page.tsx';
import SuperAdminPage from '/src/pages/user-centre/super-admin-page.tsx';import '/src/index.css';
const h=React.createElement;const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(MemoryRouter,null,h(AuthContext.Provider,{value:{user:{id:'admin-1',role:'admin',adminRole:'super_admin',adminRoles:['super_admin'],accountContext:'admin'},isAuthenticated:true}},h(AdminDialogProvider,null,h(location.search.includes('admins')?SuperAdminPage:RidesActivityPage))))));
</script></body></html>`;
const server=await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{name:'audit-fixture',configureServer(server){server.middlewares.use('/__audit',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__audit',html));});}}],define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('ecoride_admin_token','fixture');localStorage.setItem('ecoride_admin_expires_at',new Date(Date.now()+3600000).toISOString());});
 const admin={id:'admin-1',firstName:'Test',lastName:'Admin',fullName:'Test Admin',email:'admin@example.com',adminRole:'super_admin',adminRoles:['super_admin'],isActive:true,createdAt:'2026-08-31T12:00:00Z',approvalPrivileges:{canApproveDriverRequests:true}};
 const ride={id:'ride-1',riderId:'rider-1',riderName:'Test Rider',driverId:'driver-1',driverName:'First Driver',status:'accepted',rideType:'ecoride_fast',paymentType:'cash',paymentStatus:'pending',requestedAt:'2026-09-21T08:00:00Z',createdAt:'2026-09-21T08:00:00Z',dispatchOffers:[{offerId:'offer-1',driverId:'driver-1',driverName:'First Driver',offeredAt:'2026-08-31T12:00:00Z',outcome:'accepted',dispatchRound:1},{offerId:'offer-2',driverId:'driver-2',driverName:'Second Driver',offeredAt:'2026-09-21T12:00:00Z',outcome:'active',dispatchRound:2}],adjustments:[{id:'action-1',action:'admin_reassign',occurredAt:'2026-09-21T12:00:00Z',adminId:admin.id,adminName:admin.fullName,reason:'Vehicle issue',previousDriverId:'driver-1',driverId:'driver-2',outcome:'awaiting_acceptance'}]};
 const otp=[];const confirmed=[];let searches=0;
 await page.setRequestInterception(true);page.on('request',req=>{const url=new URL(req.url());if(url.origin!==new URL(base).origin)return void req.abort();if(!url.pathname.startsWith('/api/'))return void req.continue();
  const reply=(body,status=200)=>void req.respond({status,contentType:'application/json',body:JSON.stringify(body)});
  if(url.pathname==='/api/admin/rides/activity')return reply({items:[{activityType:'ride',occurredAt:ride.createdAt,ride}],metrics:{requestedRideCount:1,estimatedIntentCount:1,conversionRatePercent:100},totalCount:1,page:1,pageSize:100,totalPages:1});
  if(url.pathname.endsWith('/history'))return reply({timeline:[{id:'requested',eventType:'ride_requested',occurredAt:'2026-08-31T12:00:00Z',description:'Ride was dispatched for 3.0 minutes.'},{id:'accepted',eventType:'ride_accepted',occurredAt:'2026-09-21T12:00:00Z',description:'Ride was accepted by Second Driver.',actorId:'driver-user-2',actorName:'Second Driver',actorType:'driver',driverId:'driver-2'},{id:'reassign',eventType:'admin_reassign',occurredAt:'2026-09-21T11:00:00Z',description:'Reassignment requested.',actorId:'admin-1',actorName:'Test Admin',actorType:'admin'}]});
  if(url.pathname==='/api/admin/users')return reply({users:[admin],totalCount:1,page:1,pageSize:10,totalPages:1});
  if(url.pathname.endsWith('/users/admin-1/activity'))return reply({user:admin,totalActions:11,recentActions:9,lastActionAt:'2026-09-21T12:00:00Z',page:Number(url.searchParams.get('page')),pageSize:10,totalCount:11,canViewAllActions:true,actions:[{id:'action-1',action:'admin_reassign',occurredAt:'2026-09-21T12:00:00Z',entityType:'Ride',entityId:'ride-1',description:'Reassignment requested for this ride.'}]});
  if(url.pathname.endsWith('/redispatch-otp')){otp.push(JSON.parse(req.postData()));return reply({challengeId:'redispatch-challenge',emailHint:'ad***@example.com',expiresAt:new Date(Date.now()+300000).toISOString()});}
  if(url.pathname.endsWith('/redispatch')){confirmed.push(JSON.parse(req.postData()));return reply({success:true,status:'requested'});}
  if(url.pathname.endsWith('/reassignment-drivers')){searches++;return reply([]);}
  return reply({error:'Unexpected request: '+url.pathname},404);
 });
 await page.setViewport({width:1440,height:1100});await page.goto(base+'__audit');await page.waitForSelector('[aria-label="More actions"]');
 await page.click('[aria-label="More actions"]');await page.locator('button::-p-text(View Ride Log)').click();await page.waitForFunction(()=>document.body.innerText.includes('Ride was dispatched for'));
 assert(!await page.evaluate(()=>document.body.innerText.includes('Payment And Fare')));
 await page.screenshot({path:'/tmp/ecoride-ride-log.png',fullPage:true});
 assert.equal(await page.$$eval('a[href="/drivers/driver-2"]',els=>els.length),3);
 await page.locator('button::-p-text(Test Admin)').click();await page.waitForFunction(()=>document.body.innerText.includes('Recorded actions'));
 assert(await page.evaluate(()=>document.body.innerText.includes('Admin Actions')));await page.screenshot({path:'/tmp/ecoride-admin-audit-desktop.png',fullPage:true});
 await page.locator('[role="dialog"] button::-p-text(Next)').click();await page.waitForFunction(()=>document.body.innerText.includes('Page 2'));
 await page.waitForFunction(()=>document.activeElement?.closest('[role="dialog"]') && !document.activeElement.matches(':disabled'));await page.keyboard.press('Escape');await page.waitForSelector('[role="dialog"]',{hidden:true});
 await page.click('[aria-label="More actions"]');await page.locator('button::-p-text(View Details)').click();await page.waitForFunction(()=>document.body.textContent.includes('Re-Assigned At'));
 await page.locator('button::-p-text(Test Admin)').click();await page.waitForSelector('[role="dialog"]');await page.keyboard.press('Escape');
 await page.click('[aria-label="More actions"]');await page.locator('button::-p-text(Re-Dispatch Ride)').click();await page.waitForSelector('textarea');assert.equal(searches,0);
 await page.locator('textarea').fill('Find a replacement driver');await page.locator('button::-p-text(Send verification code)').click();await page.waitForSelector('input[inputmode="numeric"]');
 assert.deepEqual(otp,[{reason:'Find a replacement driver'}]);assert.equal(confirmed.length,0);
 await page.focus('input[inputmode="numeric"]');await page.keyboard.type('123456',{delay:60});await page.locator('button::-p-text(Confirm re-dispatch)').click();await page.waitForSelector('[role="dialog"]',{hidden:true});
 assert.deepEqual(confirmed,[{challengeId:'redispatch-challenge',otpCode:'123456'}]);
 await page.goto(base+'__audit?admins');await page.waitForSelector('[aria-label="More actions"]');
 for (const button of await page.$$('[aria-label="More actions"]')) { if (await button.evaluate(el=>el.getBoundingClientRect().width>0)) { await button.click(); break; } }
 await page.locator('button::-p-text(View Details)').click();await page.waitForFunction(()=>document.body.innerText.includes('Recorded actions')).catch(async error=>{console.error(await page.evaluate(()=>document.body.innerText));console.error(errors);throw error;});
 await page.setViewport({width:390,height:844});await page.screenshot({path:'/tmp/ecoride-admin-audit-mobile.png',fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);console.log('Ride audit browser checks passed: log-only expansion, rounds, driver/admin links, shared admin metrics/history/pagination, full details context, OTP re-dispatch and mobile layout.');
} finally {await browser?.close();await server.close();await rm(temporary,{recursive:true,force:true});}
