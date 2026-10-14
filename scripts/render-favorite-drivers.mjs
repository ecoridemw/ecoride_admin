// Offline fixture renders of production drawer/content; no credentials or backend.
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const fixture = path.join(root, '.tmp/favorite-driver-render');
const output = path.join(root, 'docs/ux-reviews/favorite-drivers');
await mkdir(fixture, { recursive: true }); await mkdir(output, { recursive: true });
await writeFile(path.join(fixture, 'index.html'), '<html><div id="root"></div><script type="module" src="./entry.tsx"></script></html>');
await writeFile(path.join(fixture, 'entry.tsx'), `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {FavoriteDriversContent} from '/src/components/favorite-drivers-panel';
import {AdminSidePanel} from '/src/components/admin-side-panel';
import '/src/index.css';
const params=new URLSearchParams(location.search), state=params.get('state');
document.documentElement.classList.toggle('dark',params.get('dark')==='true');
const metrics={totalTrips:8,totalKm:48.3,totalSeconds:7400,totalSpent:56000,averageRatingGiven:state==='unrated'?null:4.75,averageRatingReceived:state==='unrated'?null:4.9,includesEstimates:state==='unrated'};
const driver={id:'favorite',addedAt:'2026-10-01T10:00:00Z',canRequest:true,driver:{id:'driver',firstName:'Chikondi',lastName:'Phiri',status:state==='offline'?'offline':'online'},metrics};
const request={id:'request',driverId:'driver',driverName:'Chikondi Phiri',status:state,createdAt:'2026-10-13T10:00:00Z',decidedAt:state==='declined'?'2026-10-14T10:00:00Z':null,reminderAvailableAt:'2026-10-14T10:00:00Z'};
const data={drivers:['active','offline','unrated'].includes(state)?[driver]:[],requests:['pending','declined'].includes(state)?[request]:[]};
createRoot(document.getElementById('root')!).render(<AdminSidePanel labelledBy="favorite-title" onClose={()=>{document.body.dataset.closed='true'}} size="xl"><header className="flex items-center justify-between gap-2 px-4 py-4 mb-4 border-b border-border"><h3 id="favorite-title" className="text-base font-semibold text-foreground">Favorite Drivers</h3><button className="btn-secondary" onClick={()=>document.body.dataset.closed='true'}>Close</button></header><div className="space-y-2 px-4 pb-4"><FavoriteDriversContent data={data} loading={state==='loading'} error={state==='error'} onRetry={()=>document.body.dataset.retried='true'}/></div></AdminSidePanel>);
`);
const server = await createServer({ root, server: { port: 0, host: '127.0.0.1', proxy: {} } });
let browser;
const captures=[];
try {
  await server.listen(); const port=server.httpServer.address().port;
  browser=await puppeteer.launch({headless:true}); const page=await browser.newPage();
  const errors=[];page.on('pageerror',error=>{errors.push(error.message);console.error(error.message)});
  await page.setRequestInterception(true);page.on('request',request=>request.url().startsWith('http://127.0.0.1:')||request.url().startsWith('data:')?request.continue():request.abort());
  for(const dark of [false,true]) for(const width of [1440,390]) for(const state of ['loading','empty','error','active','offline','unrated','pending','declined']) {
    await page.setViewport({width,height:900,deviceScaleFactor:1});
    await page.goto('http://127.0.0.1:'+port+'/.tmp/favorite-driver-render/index.html?state='+state+'&dark='+dark,{waitUntil:'networkidle0'});
    await page.waitForSelector('[role="dialog"]');
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Overflow '+state);
    if(state==='error'){await page.click('button.btn-secondary.mt-2');if(!await page.evaluate(()=>document.body.dataset.retried==='true'))throw Error('Retry failed');}
    const name=(dark?'dark':'light')+'-'+width+'-'+state+'.png'; await page.screenshot({path:path.join(output,name)});captures.push(name);
    await page.keyboard.press('Escape'); if(!await page.evaluate(()=>document.body.dataset.closed==='true'))throw Error('Drawer dismissal failed');
  }
  if(errors.length)throw Error(errors.join('\n'));
  await writeFile(path.join(output,'manifest.json'),JSON.stringify({syntheticData:true,captures,limitations:['Offline production drawer and content, synthetic metrics. No live authentication or API.']},null,2));
  await writeFile(path.join(output,'index.html'),'<html><title>Favorite Drivers</title><body style="background:#ddd;font-family:sans-serif"><h1>Favorite Drivers</h1>'+captures.map(name=>'<figure><figcaption>'+name+'</figcaption><a href="'+name+'"><img width="600" src="'+name+'"></a></figure>').join('')+'</body></html>');
  console.log(captures.length+' captures; retry, overflow and drawer dismissal checks passed.');
} finally {await browser?.close();await server.close();await rm(fixture,{recursive:true,force:true});}
