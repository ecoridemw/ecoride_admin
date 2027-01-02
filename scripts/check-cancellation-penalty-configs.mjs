// Render the pricing rules tab against local fixtures; every request is intercepted and nothing is published.
// Inside another sandbox, Chrome cannot start its own. Set ECORIDE_QA_NO_SANDBOX=1 there; without it the page stays blank.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-penalty-configs-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import Settings from '/src/pages/settings/system-configs-page.tsx';
import {RideAuditTimeline} from '/src/components/ride-audit-timeline.tsx';
import {StatusPill} from '/src/components/status-pill.tsx';
import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;window.requests=[];
const P='CancellationPenalty:';
const catalogue=[
 [P+'Enabled','Rider cancellation penalty','bool','false'],
 [P+'ServiceFarePercent','Penalty share of the service fare (%)','decimal','5'],
 [P+'BaseSource','Penalty base','string','pricing_rule_base_fare'],
 [P+'FixedBaseAmount','Fixed penalty base (MWK)','decimal','2500'],
 [P+'ApproachThresholdPercent','Approach threshold (%)','decimal','50'],
 [P+'FreeWindowSeconds','Free cancellation window (seconds)','int','180'],
 ['WaitingFee:Enabled','Waiting fee','bool','false'],
].map(([key,label,dataType,defaultValue])=>({key,label,dataType,defaultValue,category:'Cancellation',source:'db',description:'Guidance: '+key}));
const row=(key,value,dataType,i)=>({id:'config-'+i,key,value,dataType,description:'Fixture '+key,isActive:true,effectiveValue:value,effectiveSource:'database',createdAt:'2026-10-03T00:00:00Z',updatedAt:'2026-10-0'+(i%9+1)+'T00:00:00Z'});
const configs=[
 [P+'Enabled','false','bool'],[P+'FixedBaseAmount','3000','decimal'],[P+'FreeWindowSeconds','180','int'],
 [P+'ecoride_fast:Enabled','true','bool'],[P+'ecoride_fast:ServiceFarePercent','10','decimal'],
 [P+'ecoride_corporate:BaseSource',' Fixed','string'],
].map(([k,v,t],i)=>row(k,v,t,i));
const rule=(id,rideType,baseFare,isActive)=>({id,rideType,baseFare,perKmRate:300,perMinuteRate:20,minimumFare:2000,surgeMultiplier:1,luxuryMarkupPercent:0,isActive,effectiveFrom:'2026-01-01T00:00:00Z',effectiveUntil:null,createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'});
const pricing=[rule('fast-active','ecoride_fast',2500,true),rule('fast-old','ecoride_fast',4000,false),rule('luxury-old','ecoride_luxury',5000,false),rule('corporate-old','ecoride_corporate',6000,false)];
const timeline=[{id:'penalty',eventType:'rider_cancellation_penalty_applied',occurredAt:'2026-11-07T10:00:00Z',actorType:'system',description:'Rider charged MWK 2,625 cancellation penalty.'}];
api.defaults.adapter=async config=>{window.requests.push({url:config.url,method:config.method,data:config.data?JSON.parse(config.data):undefined});let data=[];
 if(config.url==='/admin/system-configurations/catalogue')data=catalogue;
 else if(config.url==='/admin/system-configurations')data=location.search.includes('unsaved')?[]:configs;
 else if(config.url==='/admin/pricing-rules')data=pricing;
 else if(config.url==='/admin/rides/ride-1/history')data={timeline,ratings:[]};
 else if(config.method==='post')data={appliedConfigChanges:0,appliedPricingRuleChanges:0,auditEntriesWritten:0,conflictCount:0,conflicts:[],appliedSummaries:[],emailNotificationRequested:false,emailNotificationSent:false,adminHubNotificationSent:false,emailRecipients:[]};
 return {data,status:200,statusText:'OK',headers:{},config};};
const user={id:'admin',role:'admin',accountContext:'admin',adminRole:location.search.includes('operations')?'admin':'super_admin'};
// The settings page shows nothing unless the saved sign-in belongs to this person.
localStorage.setItem('ecoride_admin_user',JSON.stringify(user));
const audit=location.search.includes('audit');
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(AuthContext.Provider,{value:{user,isAuthenticated:true,isLoading:false}},h(MemoryRouter,null,h(AdminDialogProvider,null,audit?h('div',null,h(RideAuditTimeline,{rideId:'ride-1',onAdminSelected:()=>{}}),h(StatusPill,{status:'ride_cancellation_penalty'},'Ride cancellation penalty')):h(Settings))))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{name:'penalty-configs-fixture',configureServer(server){server.middlewares.use('/__penalty_check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__penalty_check',html));});}}],define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true,args:process.env.ECORIDE_QA_NO_SANDBOX?['--no-sandbox']:[]});const page=await browser.newPage();const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.setRequestInterception(true);page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('ecoride_admin_token','fixture');localStorage.setItem('ecoride_admin_refresh_token','fixture');localStorage.setItem('ecoride_admin_expires_at',new Date(Date.now()+3600000).toISOString());});
 await page.setViewport({width:1440,height:1000});
 // The first load builds every module, and a busy computer needs longer than 30 seconds for that.
 page.setDefaultTimeout(120000);
 const click=async(text,scope='body')=>{await page.waitForFunction((t,s)=>[...document.querySelectorAll(s+' button,'+s+' [role="menuitem"],'+s+' [role="option"]')].some(b=>b.textContent.trim()===t),{},text,scope);await page.evaluate((t,s)=>[...document.querySelectorAll(s+' button,'+s+' [role="menuitem"],'+s+' [role="option"]')].find(b=>b.textContent.trim()===t).click(),text,scope);};
 // Marks the pricing cards so each can be scoped: data-card="ecoride_fast:Active", ...
 const markCards=()=>page.evaluate(()=>{for(const title of document.querySelectorAll('h3.admin-text-section')){const head=title.parentElement.parentElement;if(head.querySelector('[aria-label="More actions"]'))head.parentElement.dataset.card=title.textContent.trim()+':'+title.nextElementSibling?.textContent.trim();}});
 const metric=(card,label)=>page.evaluate((c,l)=>{const el=[...document.querySelectorAll('[data-card="'+c+'"] span.admin-text-body')].find(s=>s.textContent.trim()===l)?.parentElement;return el?{value:el.firstElementChild.textContent.trim().replace(/\s/g,' '),note:el.querySelector('div')?.textContent.trim()??''}:null;},card,label);
 const openPricing=async(query='')=>{await page.goto(base+'__penalty_check'+query);await page.waitForFunction(()=>[...document.querySelectorAll('[role="tab"]')].some(t=>t.textContent.trim().startsWith('Pricing Rules')));await page.evaluate(()=>[...document.querySelectorAll('[role="tab"]')].find(t=>t.textContent.trim().startsWith('Pricing Rules')).click());await page.waitForFunction(()=>document.body.innerText.includes('Cancellation Penalty'));await markCards();};
 const openPanel=async card=>{await page.click('[data-card="'+card+'"] [aria-label="More actions"]');await click('Edit Cancellation Penalty');await page.waitForSelector('[role="dialog"] input[aria-label="Free cancellation window in seconds"]');};
 const setInput=(label,value)=>page.$eval('[role="dialog"] input[aria-label="'+label+'"]',(input,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,v);input.dispatchEvent(new Event('input',{bubbles:true}));},value);
 const confirmBody=async()=>{await click('Confirm Changes');await page.waitForFunction(()=>window.requests.some(r=>r.method==='post'));return page.evaluate(()=>window.requests.find(r=>r.method==='post').data);};

 // Card: ride-type overrides, defaults and the penalty base the API charges.
 await openPricing();
 const fast='Ecoride Fast:Active';
 assert.deepEqual(await metric(fast,'Penalty'),{value:'On',note:'This ride type'});
 assert.deepEqual(await metric(fast,'Service Fare Share'),{value:'10%',note:'This ride type'});
 assert.deepEqual(await metric(fast,'Penalty Base'),{value:'MWK 2,500.00',note:'Active pricing rule base fare · Default'});
 assert.deepEqual(await metric(fast,'Free Cancellation Window'),{value:'3 min',note:'Default · late after ETA + 10 min'});
 // Unset waiting fee keys show the panel's field defaults.
 assert.deepEqual(await Promise.all(['Free Waiting','First Tier Length','First Tier Fee','Second Tier Fee'].map(l=>metric(fast,l).then(m=>m.value))),['5 min','15 min','MWK 2,500.00','MWK 5,000.00']);
 assert.deepEqual(await metric('Ecoride Luxury:Inactive','Penalty Base'),{value:'MWK 3,000.00',note:'Fixed amount (no active rule) · Default'});
 // A stored ' Fixed' reads as fixed, as the API trims and lower-cases it.
 assert.deepEqual(await metric('ecoride_corporate:Inactive','Penalty Base'),{value:'MWK 3,000.00',note:'Fixed amount · Default'});
 // API 1.03.004.r7.4 and later name no fallback in the catalogue, and nothing may be saved yet. Then we show our defaults.
 await openPricing('?unsaved');
 assert.deepEqual(await Promise.all(['Free Cancellation Window','Approach Threshold','Service Fare Share','Penalty Base','Free Waiting','First Tier Length'].map(l=>metric(fast,l).then(m=>m?.value))),['3 min','50%','5%','MWK 2,500.00','5 min','15 min']);
 assert.deepEqual(await metric(fast,'Penalty'),{value:'Off',note:'Default'});
 await openPricing();
 // One penalty section per ride type: the active Fast rule has it, the old Fast rule does not.
 assert.equal(await metric('Ecoride Fast:Inactive','Penalty Base'),null);
 assert.equal(await page.$eval('[data-card="Ecoride Fast:Inactive"]',el=>el.innerText.includes('Cancellation Penalty')),false);
 await page.click('[data-card="Ecoride Fast:Inactive"] [aria-label="More actions"]');await page.waitForSelector('[role="menu"]');
 assert.deepEqual(await page.$$eval('[role="menuitem"]',items=>items.map(i=>i.textContent.trim())),['Changelog','Edit','Delete']);
 await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('[role="menu"]'));

 // Panel: a window over 1,800 seconds is blocked beside the field; nothing is staged.
 await openPanel(fast);
 assert.equal(await page.$eval('[role="dialog"] [aria-label="Cancellation penalty values"]',el=>el.textContent.trim()),'Ecoride Fast values');
 assert(await page.$eval('[role="dialog"]',el=>el.innerText.replace(/\s/g,' ').includes('Active rule base fare (MWK 2,500.00)')));
 await setInput('Free cancellation window in seconds','1801');
 // 1e1 is a number to the browser, but the API's decimal parser rejects it.
 await setInput('Approach threshold percent','1e1');
 assert.equal(await page.$eval('[role="dialog"] input[aria-label="Approach threshold percent"]',el=>el.value),'1e1');await click('Stage','[role="dialog"]');
 assert.equal(await page.$eval('[role="dialog"] input[aria-label="Approach threshold percent"]',el=>el.parentElement.querySelector('[role="alert"]')?.textContent.trim()),'Use a percentage from 0 to 100.');
 await setInput('Approach threshold percent','50');
 assert.equal(await page.$eval('[role="dialog"] input[aria-label="Free cancellation window in seconds"]',el=>el.parentElement.querySelector('[role="alert"]')?.textContent.trim()),'Use whole seconds from 0 to 1,800.');
 // The error is tied to its input, and the label points at the input.
 assert.deepEqual(await page.$eval('[role="dialog"] input[aria-label="Free cancellation window in seconds"]',el=>[el.getAttribute('aria-invalid'),document.getElementById(el.getAttribute('aria-describedby'))?.textContent.trim(),document.querySelector('label[for="'+CSS.escape(el.id)+'"]')?.textContent.trim()]),['true','Use whole seconds from 0 to 1,800.','Free Cancellation Window (seconds)']);
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Confirm Changes').disabled),true);

 // Ride-type staging posts only this ride type's keys.
 await setInput('Free cancellation window in seconds','1800');await click('Stage','[role="dialog"]');
 await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
 assert.deepEqual(await metric(fast,'Free Cancellation Window'),{value:'30 min',note:'This ride type · late after ETA + 10 min'});
 assert.deepEqual(await metric(fast,'Approach Threshold'),{value:'50%',note:'Default'});
 let body=await confirmBody();
 // Only the changed setting is staged; the others keep following the global values.
 assert.equal(body.configChanges.length,1,JSON.stringify(body.configChanges));
 assert(body.configChanges.every(c=>c.key.startsWith('CancellationPenalty:ecoride_fast:')),JSON.stringify(body.configChanges));
 assert.deepEqual(body.configChanges.find(c=>c.key==='CancellationPenalty:ecoride_fast:FreeWindowSeconds'),{operation:'create',key:'CancellationPenalty:ecoride_fast:FreeWindowSeconds',value:'1800',description:'Free cancellation window (seconds) for Ecoride Fast. Overrides CancellationPenalty:FreeWindowSeconds.',dataType:'int',isActive:true});
 assert.deepEqual(body.pricingRuleChanges,[]);

 // Default values delete every existing override, including the on/off switch.
 await openPricing();await openPanel(fast);
 await page.click('[role="dialog"] [aria-label="Cancellation penalty values"]');await click('Default values (all ride types)','[role="dialog"]');
 assert.equal(await page.$eval('[role="dialog"] input[aria-label="Free cancellation window in seconds"]',el=>el.disabled),true);
 await click('Stage','[role="dialog"]');await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
 assert.deepEqual(await metric(fast,'Penalty'),{value:'Off',note:'Default'});
 body=await confirmBody();
 assert.deepEqual(body.configChanges.map(c=>[c.operation,c.key,c.expectedUpdatedAt]).sort(),[
  ['delete','CancellationPenalty:ecoride_fast:Enabled','2026-10-04T00:00:00Z'],
  ['delete','CancellationPenalty:ecoride_fast:ServiceFarePercent','2026-10-05T00:00:00Z'],
 ]);

 // General Settings: the same window bound applies to the global key.
 await page.goto(base+'__penalty_check');
 await page.waitForFunction(()=>document.querySelector('tbody [title="CancellationPenalty:FreeWindowSeconds"]'));
 await page.evaluate(()=>document.querySelector('tbody [title="CancellationPenalty:FreeWindowSeconds"]').closest('tr').querySelector('[aria-label="More actions"]').click());
 await click('Edit');await page.waitForSelector('[role="dialog"] input[aria-label="Configuration value"]');
 await setInput('Configuration value','1801');await click('Stage','[role="dialog"]');
 await page.waitForFunction(()=>document.querySelector('[role="dialog"]')?.innerText.includes('Use whole seconds from 0 to 1,800.'));

 // Owner decision: other admin tiers see the penalty read-only; the waiting fee stays editable.
 await openPricing('?operations');
 assert(await page.$eval('[data-card="Ecoride Fast:Active"]',el=>el.innerText.includes('Super admin only: read-only for your account.')));
 assert.deepEqual(await metric(fast,'Penalty'),{value:'On',note:'This ride type'});
 await page.click('[data-card="Ecoride Fast:Active"] [aria-label="More actions"]');await page.waitForSelector('[role="menu"]');
 assert.deepEqual(await page.$$eval('[role="menuitem"]',items=>items.map(i=>i.textContent.trim())),['Changelog','Edit','Edit Waiting Fee','Delete']);
 await page.keyboard.press('Escape');
 await page.goto(base+'__penalty_check?operations');
 await page.waitForFunction(()=>document.querySelector('tbody [title="CancellationPenalty:FreeWindowSeconds"]'));
 await page.evaluate(()=>document.querySelector('tbody [title="CancellationPenalty:FreeWindowSeconds"]').closest('tr').querySelector('[aria-label="More actions"]').click());
 await page.waitForSelector('[role="menu"]');
 assert.deepEqual(await page.$$eval('[role="menuitem"]',items=>items.map(i=>i.textContent.trim())),['Changelog']);
 assert(!(await page.evaluate(()=>document.body.innerText.includes('Super admin only:'))));

 // Ride audit timeline and wallet pill recognise the rider penalty.
 await page.goto(base+'__penalty_check?audit');
 await page.waitForFunction(()=>document.body.innerText.includes('Rider cancellation penalty'));
 assert.equal(await page.$eval('.status-pill',el=>el.classList.contains('status-pill-warning')),true);

 assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method!=='get').length),0);
 assert.deepEqual(errors,[]);
 console.log('PASS: penalty card sources and base (BaseSource normalised), one penalty section per ride type, 0-1,800 window and 1e1 blocked in panel, window in General Settings, ride-type staging keys, Default values deletes, field error links, waiting fee defaults, audit label and pill tone, read-only penalty for non-super-admins; nothing published.');
} finally {if(browser)await browser.close();await server.close();await rm(temporary,{recursive:true,force:true});}
