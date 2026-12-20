import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'award-cadence-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import Editor from '/src/pages/services/driver-promotion-editor.tsx';
import {DriverPromotionConfirmation} from '/src/pages/settings/system-configs-page.tsx';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import api, {getStoredAdminLoginSessionId} from '/src/api.ts';
import '/src/index.css';
const user = {id:'admin',role:'admin',accountContext:'admin',adminRole:'super_admin'};
localStorage.setItem('ecoride_admin_token','fixture');
localStorage.setItem('ecoride_admin_user',JSON.stringify(user));
localStorage.setItem('ecoride_admin_refresh_token','fixture');
localStorage.setItem('ecoride_admin_expires_at',new Date(Date.now()+3600000).toISOString());
const loginSessionId=getStoredAdminLoginSessionId();
const kind=new URLSearchParams(location.search).get('kind');
const campaign={
  campaignId:'TEST',kind,status:'draft',title:'Sample',description:'Synthetic campaign',icon:'route',
  startsOn:'2026-12-04',endsOn:'2026-12-16',cutoffLocalTime:'18:00',paymentLocalTime:'19:00',
  rewardAmount:25000,budgetAmount:1000000,minimumCompletedRides:3,exclusiveDistanceLimitMeters:4000,
  winnerCount:2,enabled:true,pauseSettlement:false,revisionId:'revision-1',editable:true,
};
const keyPrefix=kind==='mostRides'?'MostRidesCampaign:':'ShortRidesChampion:';
const definition={
  kind,displayName:kind,keyPrefix,managementAvailable:true,managementUnavailableReason:null,
  setupStatus:'configured',admissionStatus:'enabled',settlementStatus:'available',currentRevisionId:'revision-1',
  currentCampaignId:'TEST',currentCampaignTitle:'Sample',hasPastRevisions:false,actions:['manage','stop','hold'],
  multipleWinnersEnabled:true,awardCadenceEnabled:true,
  fields:['awardCadence','awardDay','awardMonth','winnerCount'].map(name=>({name,key:keyPrefix+name[0].toUpperCase()+name.slice(1),dataType:name==='awardCadence'?'string':'int'}))
};
const definitions=[definition];
window.requests=[];
api.defaults.adapter=async config=>{
  const body=config.data?JSON.parse(config.data):undefined;
  const {url,method}=config;
  window.requests.push({url,body,method});
  let data=[];
  if(url==='/admin/driver-promotions/definitions') data={definitions,sharedPreferences:[]};
  if(url.endsWith('/capability')) data={attemptResolution:true};
  if(url==='/admin/driver-promotions/preview'){
    const configChanges=definition.fields.filter(f=>f.name.startsWith('award')&&body.draft[f.name]!=null)
      .map(f=>({key:f.key,value:String(body.draft[f.name]),dataType:f.dataType,operation:'update'}));
    data={configChanges,awardCount:3,maximumLiabilityMwk:150000,revisionId:'revision-1',
      firstSettlementLocal:'2026-12-04 19:00',lastSettlementLocal:'2026-12-18 19:00',
      publicationPush:{title:'Sample',body:'Weekly fixture',audience:'subscribers'}};
  }
  if(url.endsWith('/confirm-changes')) data={appliedSummaries:[],conflictCount:0};
  return {data:structuredClone(data),status:200,statusText:'OK',headers:{},config};
};
const h=React.createElement;
const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
function Fixture(){
  const [review,setReview]=React.useState();
  if(review) return h(DriverPromotionConfirmation,{review,onClose:()=>{}});
  return h(Editor,{campaign,initialKind:kind,adminId:user.id,loginSessionId,definitions,
    publicationPushAvailable:true,creationKinds:[kind],canEditCampaign:true,onClose:()=>{},onReview:setReview});
}
createRoot(document.getElementById('root')).render(
  h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user,isAuthenticated:true}},
  h(MemoryRouter,null,h(AdminDialogProvider,null,h(Fixture))))));
</script></body></html>`;

const server=await createServer({
  root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),
  define:{'import.meta.env.VITE_ADMIN_SETTINGS_CONFIRMATION_ENABLED':JSON.stringify('true')},
  resolve:{alias:{'@':path.join(root,'src')}},
  plugins:[react(),{name:'cadence-fixture',configureServer(server){
    server.middlewares.use('/__cadence',async(req,res)=>{
      res.setHeader('Content-Type','text/html');
      res.end(await server.transformIndexHtml('/__cadence',html));
    });
  }}],server:{host:'127.0.0.1',port:0},
});
let browser;
try {
  await server.listen();
  const base=server.resolvedUrls.local[0];
  browser=await puppeteer.launch({headless:true});
  const page=await browser.newPage();
  page.setDefaultTimeout(7000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request',req=>new URL(req.url()).origin===new URL(base).origin?req.continue():req.abort());
  const selector='button[aria-label="Award cadence"]';
  const click=async label=>{
    await page.waitForFunction(label=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===label&&!b.disabled&&b.getClientRects().length),{},label);
    await page.evaluate(label=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label&&!b.disabled&&b.getClientRects().length).click(),label);
  };
  const select=async label=>{await page.click(selector);await click(label);};
  const text=async phrase=>page.waitForFunction(phrase=>document.body.textContent.includes(phrase),{},phrase);
  const input=async(key,value)=>page.$eval('input[id$="-'+key+'"]',(el,value)=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);
    el.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
  try {
    for(const [kind,width] of [['shortRidesChampion',1440],['mostRides',390]]){
      await page.setViewport({width,height:1000});
      await page.goto(base+'__cadence?kind='+kind);
      await page.waitForSelector(selector);
      await text('13 award periods');
      assert.equal(await page.$('input[id$="-awardDay"]'),null);
      await select('Yearly');
      await input('awardMonth','2');
      await input('awardDay','30');
      await click('Save Changes');
      await text('Enter a whole day from 1 to 29.');
      await input('awardDay','29');
      await text('28-02-2027, 19:00');
      await select('Monthly');
      assert.equal(await page.$('input[id$="-awardMonth"]'),null);
      await input('awardDay','31');
      await text('31-12-2026, 19:00');
      await select('Weekly');
      await input('awardDay','5');
      await text('3 award periods');
      await text('18-12-2026, 19:00');
      await text('Maximum campaign spend MWK 150,000');
      await page.evaluate(()=>[...document.querySelectorAll('label')].find(l=>l.textContent.includes('Send push when published')).click());
      await text('each week.');
      await click('Save Changes');
      await text('Review Driver Promotion');
      await text('Weekly · Friday');
      await text('18-12-2026, 19:00');
      await click('Confirm Changes');
      await page.waitForFunction(()=>window.requests.some(r=>r.url.endsWith('/confirm-changes')));
      const [preview,confirmed]=await page.evaluate(()=>['/preview','/confirm-changes'].map(s=>window.requests.find(r=>r.url.endsWith(s)).body));
      assert.equal(preview.expectedRevisionId,'revision-1');
      assert.equal(preview.draft.kind,kind);
      assert.equal(preview.draft.awardCadence,'weekly');
      assert.equal(preview.draft.awardDay,5);
      assert.ok(!('awardMonth' in preview.draft));
      assert.equal(confirmed.expectedDriverCampaignRevisionId,'revision-1');
      assert.equal(confirmed.driverCampaignKind,kind);
      assert.equal(confirmed.sendPushWhenPublished,true);
      assert.deepEqual(confirmed.configChanges.map(c=>[c.key.split(':').at(-1),c.value]),[['AwardCadence','weekly'],['AwardDay','5']]);
      await page.evaluate(()=>localStorage.clear());
    }
    assert.deepEqual(errors,[]);
    console.log('PASS Driver promotion cadence, award dates, validation and confirmed schedule for both campaign types');
  } catch(error) {
    console.error(errors,await page.evaluate(()=>[document.body.innerText.slice(-750),window.requests?.map(r=>r.url)]));
    throw error;
  }
} finally {
  if(browser) await browser.close();
  await server.close();
  await fs.rm(temporary,{recursive:true,force:true});
}
