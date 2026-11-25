// Mounts the Compose Message dialog with a saved draft and checks that it is
// restored. API calls are answered from fixtures; nothing reaches a live API.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-message-draft-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import {SendCustomMessageDialog} from '/src/components/send-custom-message-dialog.tsx';
import {parseMessageDraft,serializeMessageDraft} from '/src/utils/message-draft.ts';
import api from '/src/api.ts'; import '/src/index.css';
const h=React.createElement; window.requests=[]; window.idLookups=[]; window.campaigns=[]; window.states=[]; window.tooLarge=[];
const person=(audience,n,extra={})=>({userId:audience[0]+n,entityId:audience[0]+n,audience,fullName:'Fixture '+audience+' '+n,isActive:true,hasPushDevice:true,hasSmsDestination:true,hasEmailDestination:false,...extra});
const people={rider:[person('rider',1),person('rider',2),person('rider',3,{isActive:false})],driver:[person('driver',1),person('driver',2)]};
api.defaults.adapter=async config=>{
 const {method,url,params}=config; window.requests.push({method,url,params}); let data=[];
 if(url.includes('/messages/recipients')){
  if(new URLSearchParams(location.search).get('fail')) throw new Error('fixture failure');
  // Hand-picked ids: one page with every match, as the API's ids filter does.
  if(params.ids){const query=new URL(api.getUri(config),location.href).search; window.idLookups.push({audience:params.audience,count:params.ids.length,query}); const items=people[params.audience].filter(p=>params.ids.includes(p.userId)); data={items,total:items.length,page:1,pageSize:items.length}; return {data,status:200,statusText:'OK',headers:{},config};}
  // "stale": the restore finds nobody, but the list loaded after it does.
  if(new URLSearchParams(location.search).get('mode')==='stale'&&params.pageSize===500){data={items:[],total:0,page:params.page,pageSize:500}; return {data,status:200,statusText:'OK',headers:{},config};}
  const all=people[params.audience].filter(p=>params.includeInactive||p.isActive).filter(p=>!params.search||p.fullName.toLowerCase().includes(params.search));
  const size=Math.min(params.pageSize,2); // small pages, so restoring has to page
  data={items:all.slice((params.page-1)*size,params.page*size),total:all.length,page:params.page,pageSize:params.pageSize};
 }
 else if(url.includes('/messages/routes')) data={rider:[{path:'/wallet',label:'Wallet',group:'Account',backRoute:'/home'}],driver:[],riderWidgetEnabled:true};
 else if(url.includes('/messages/campaigns')&&method==='post'){const sent=JSON.parse(config.data); window.campaigns.push(sent); data={...sent,id:'campaign',status:'queued'};}
 else if(method!=='get') throw new Error('Unexpected write '+url);
 return {data,status:200,statusText:'OK',headers:{},config};
};
const widget={blocks:[{type:'text',style:'heading',text:'Weekend offer'},{type:'list',items:[{text:'Ride twice',detail:'Any day'}]},{id:'widget-1',type:'text',style:'body',text:'Two rides earn a credit.'}],actionKind:'route',dismissLabel:'Got it',routeLabel:'Open wallet',route:'/wallet'};
const base={v:1,audience:'rider',channels:['push','sms'],routes:{driver:'',rider:'/wallet'},riderAction:{type:'widget',externalUrl:''},widget,title:'Weekend offer',body:'Two rides earn a credit.'};
const none={driver:[],rider:[]};
const scope=(audience,search,includeInactive,excludedIds=[])=>({audience,search,includeInactive,excludedIds});
const drafts={
 all:{...base,recipients:{mode:'rules',scopes:[scope('rider','fixture',true,['r2'])],extraIds:none}},
 explicit:{...base,audience:'driver',riderAction:{type:'url',externalUrl:'https://example.test/offer'},recipients:{mode:'rules',scopes:[],extraIds:{driver:['d2','gone'],rider:['r1']}}},
 mixed:{...base,recipients:{mode:'rules',scopes:[scope('rider','',false)],extraIds:{driver:['d1'],rider:[]}}},
 nobody:{...base,recipients:{mode:'rules',scopes:[scope('rider','nobody',false)],extraIds:none}},
 excluded:{...base,audience:'driver',recipients:{mode:'rules',scopes:[scope('driver','',false,['d1','d2'])],extraIds:{driver:['gone'],rider:[]}}},
 stale:{...base,recipients:{mode:'rules',scopes:[scope('rider','rider 1',false)],extraIds:none}},
 large:{...base,audience:'driver',recipients:{mode:'rules',scopes:[],extraIds:{driver:Array.from({length:25000},(_,i)=>'g-'+String(i).padStart(6,'0')),rider:[]}}},
};
const mode=new URLSearchParams(location.search).get('mode');
let initialState;
if(drafts[mode]){const parsed=parseMessageDraft(JSON.parse(JSON.stringify(drafts[mode]))); if(!parsed.ok) throw new Error('fixture draft rejected: '+parsed.field); initialState=parsed.state;}
const props={onClose:()=>{window.dialogClosed=true;},onSuccess:message=>{window.success=message;}};
if(mode!=='plain'){props.onStateChange=(state,draft)=>{
 const again=serializeMessageDraft(state); if(again.ok!==draft.ok) throw new Error('reported draft differs');
 if(draft.ok){window.states.push(draft.payload); window.tooLarge.push(false);} else {window.states.push({...state,v:1}); window.tooLarge.push(draft.reason==='too_large'&&draft.limit===250000&&draft.bytes>250000);}
}; props.initialState=initialState;}
const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(h(React.StrictMode,null,h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'qa',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(MemoryRouter,null,h(AdminDialogProvider,null,h(SendCustomMessageDialog,props)))))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  envDir: temporary,
  cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'message-draft-fixture',
      configureServer(server) {
        server.middlewares.use('/__message-draft', async (req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml('/__message-draft', html));
        });
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({ headless: true });
  const base = server.resolvedUrls.local[0] + '__message-draft';
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && /same key|unique "key"/.test(message.text()))
      errors.push(message.text());
  });
  await page.setRequestInterception(true);
  page.on('request', (request) =>
    ['127.0.0.1', 'localhost'].includes(new URL(request.url()).hostname)
      ? request.continue()
      : request.abort(),
  );
  const text = () => page.evaluate(() => document.body.textContent);
  const selectedCount = (count) =>
    page.waitForFunction(
      (count) => document.body.textContent.includes(`${count} selected`),
      {},
      count,
    );
  const lastState = () => page.evaluate(() => window.states.at(-1));
  const click = async (label) => {
    await page.waitForFunction(
      (label) =>
        [...document.querySelectorAll('button')].some(
          (b) => b.textContent.trim() === label && !b.disabled,
        ),
      {},
      label,
    );
    await page.evaluate(
      (label) =>
        [...document.querySelectorAll('button')]
          .find((b) => b.textContent.trim() === label && !b.disabled)
          .click(),
      label,
    );
  };
  const tick = (name) =>
    page.evaluate(
      (name) =>
        [...document.querySelectorAll('label')]
          .find((l) => l.textContent.includes(name) && l.querySelector('input[type=checkbox]'))
          .querySelector('input')
          .click(),
      name,
    );
  const selectAll = async () => {
    await page.waitForFunction(() => {
      const input = [...document.querySelectorAll('label')]
        .find((l) => /^Select all/.test(l.textContent.trim()))
        ?.querySelector('input');
      return input && !input.disabled;
    });
    await page.evaluate(() =>
      [...document.querySelectorAll('label')]
        .find((l) => /^Select all/.test(l.textContent.trim()))
        .querySelector('input')
        .click(),
    );
  };
  const search = async (value) => {
    await page.$eval('input[placeholder^="Search"]', (node, value) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(node, value);
      node.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);
    await page.waitForNetworkIdle({ idleTime: 150 });
  };
  const rule = async () => (await lastState()).recipients;
  const none = { driver: [], rider: [] };
  const scope = (audience, search, includeInactive, excludedIds = []) => ({ audience, search, includeInactive, excludedIds });
  const bulkRequests = () =>
    page.evaluate(() =>
      window.requests.filter((r) => r.params?.pageSize === 500),
    );

  for (const width of [1440, 390]) {
    await page.setViewport({ width, height: 1100 });

    // No initial state: the dialog starts empty and loads nothing extra.
    await page.goto(base + '?mode=plain', { waitUntil: 'networkidle0' });
    await selectedCount(0);
    assert.equal(await page.$eval('input[placeholder="Important update"]', (n) => n.value), '');
    assert.deepEqual(await bulkRequests(), []);
    assert.ok(!(await text()).includes('Loading draft recipients'));
    await page.screenshot({ path: `${temporary}/plain-${width}.png`, fullPage: true });

    // Listening without a draft changes nothing, and reports the empty state.
    await page.goto(base + '?mode=listen', { waitUntil: 'networkidle0' });
    await selectedCount(0);
    assert.deepEqual(await bulkRequests(), []);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [], extraIds: none });
    assert.equal(await page.$('#draft-size-feedback'), null);

    // Select all drivers, then Select all riders: two scopes, no ids.
    await selectAll();
    await selectedCount(2);
    await click('Riders');
    await page.waitForFunction(() => document.body.textContent.includes('Fixture rider 1'));
    await selectAll();
    await selectedCount(4);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('driver', '', false), scope('rider', '', false)], extraIds: none });
    await page.screenshot({ path: `${temporary}/select-all-both-${width}.png`, fullPage: true });

    // Clear drops every scope.
    await click('Clear');
    await selectedCount(0);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [], extraIds: none });

    // Select all riders plus one hand-picked driver.
    await selectAll();
    await selectedCount(2);
    await click('Drivers');
    await page.waitForFunction(() => document.body.textContent.includes('Fixture driver 1'));
    await tick('Fixture driver 1');
    await selectedCount(3);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('rider', '', false)], extraIds: { driver: ['d1'], rider: [] } });
    await click('Clear');
    await selectedCount(0);

    // Select all, untick one, narrow the search and Select all again: one exact scope.
    await click('Riders');
    await page.waitForFunction(() => document.body.textContent.includes('Fixture rider 1'));
    await selectAll();
    await selectedCount(2);
    await tick('Fixture rider 1');
    await selectedCount(1);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('rider', '', false, ['r1'])], extraIds: none });
    await search('rider 1');
    await page.waitForFunction(() => !document.body.textContent.includes('Fixture rider 2'));
    await selectAll();
    await selectedCount(2);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('rider', '', false)], extraIds: none });
    // Unselecting the narrow search records its recipients as exclusions of the broad scope.
    await selectAll();
    await selectedCount(1);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('rider', '', false, ['r1'])], extraIds: none });
    // Unticking the last recipient a scope covered drops that scope.
    await search('');
    await tick('Fixture rider 2');
    await selectedCount(0);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [], extraIds: none });
    await tick('Fixture rider 2');
    await selectedCount(1);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [], extraIds: { driver: [], rider: ['r2'] } });

    // "All" rule: filters are applied again and the exclusion stays out.
    await page.goto(base + '?mode=all', { waitUntil: 'networkidle0' });
    await selectedCount(2);
    assert.equal(await page.$eval('input[placeholder="Important update"]', (n) => n.value), 'Weekend offer');
    assert.equal(await page.$eval('textarea[placeholder="Write the message recipients should receive..."]', (n) => n.value), 'Two rides earn a credit.');
    assert.equal(await page.$eval('input[placeholder^="Search riders"]', (n) => n.value), 'fixture');
    const restored = await lastState();
    assert.deepEqual(restored.recipients, { mode: 'rules', scopes: [scope('rider', 'fixture', true, ['r2'])], extraIds: none });
    assert.deepEqual(restored.channels, ['push', 'sms']);
    assert.equal(restored.riderAction.type, 'widget');
    assert.equal(restored.routes.rider, '/wallet');
    assert.deepEqual(restored.widget.blocks.map((b) => b.type), ['text', 'list', 'text']);
    assert.ok(!JSON.stringify(restored).includes('widget-1'), 'stored block ids are not kept');
    assert.ok((await bulkRequests()).every((r) => r.params.search === 'fixture' && r.params.includeInactive === true));
    assert.ok((await bulkRequests()).some((r) => r.params.page === 2), 'restoring pages through the results');
    // Every state reported while loading still carries the saved rule.
    assert.ok(await page.evaluate(() => window.states.every((s) => s.recipients.scopes.length === 1 && s.recipients.scopes[0].excludedIds.join() === 'r2')));
    await page.waitForFunction(() => document.body.textContent.includes('Weekend offer') && document.body.textContent.includes('Rider widget'));
    await page.screenshot({ path: `${temporary}/all-${width}.png`, fullPage: true });
    // Unticking a recipient after the restore adds an exclusion.
    await tick('Fixture rider 1');
    await selectedCount(1);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('rider', 'fixture', true, ['r2', 'r1'])], extraIds: none });
    await tick('Fixture rider 1');
    await selectedCount(2);
    assert.deepEqual(await rule(), restored.recipients);
    // The restored draft still goes through review and send.
    await click('Review Message');
    assert.ok((await text()).includes('Confirm Custom Message'));
    await page.screenshot({ path: `${temporary}/all-review-${width}.png`, fullPage: true });
    await page.evaluate(() => [...document.querySelectorAll('label')].find((l) => /inactive/i.test(l.textContent) && l.querySelector('input[type=checkbox]'))?.querySelector('input').click());
    await click('Send Message Now');
    await page.waitForFunction(() => window.dialogClosed === true);
    const campaign = await page.evaluate(() => window.campaigns[0]);
    assert.deepEqual(campaign.recipients.map((r) => r.userId).sort(), ['r1', 'r3']);
    assert.equal(campaign.title, 'Weekend offer');
    assert.equal(campaign.riderActionType, 'widget');
    assert.equal(campaign.riderWidget.blocks.length, 3);

    // Hand-picked ids: both apps are restored and a deleted account drops out.
    await page.goto(base + '?mode=explicit', { waitUntil: 'networkidle0' });
    await selectedCount(2);
    // Loaded through the ids filter, sent as repeated keys, not by paging the whole app.
    assert.deepEqual(await bulkRequests(), []);
    const lookups = await page.evaluate(() => window.idLookups);
    // StrictMode runs the restore effect twice, so compare distinct lookups.
    assert.deepEqual([...new Set(lookups.map((l) => `${l.audience}:${l.count}`))], ['driver:2', 'rider:1']);
    assert.ok(lookups[0].query.includes('ids=d2&ids=gone'), lookups[0].query);
    assert.ok(lookups.every((l) => !/ids%5B|ids\[/.test(l.query)));
    const explicit = await lastState();
    assert.deepEqual(explicit.recipients, { mode: 'rules', scopes: [], extraIds: { driver: ['d2'], rider: ['r1'] } });
    assert.equal(explicit.audience, 'driver');
    assert.equal(explicit.riderAction.externalUrl, 'https://example.test/offer');
    assert.equal(await page.$eval('input[type="url"]', (n) => n.value), 'https://example.test/offer');
    assert.equal(await page.$eval('input[placeholder^="Search drivers"]', (n) => n.value), '');
    await page.screenshot({ path: `${temporary}/explicit-${width}.png`, fullPage: true });

    // A scope plus a hand-picked id of the other app.
    await page.goto(base + '?mode=mixed', { waitUntil: 'networkidle0' });
    await selectedCount(3);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('rider', '', false)], extraIds: { driver: ['d1'], rider: [] } });

    // A rule that matches nobody today keeps the saved rule instead of emptying it.
    for (const mode of ['nobody', 'excluded']) {
      await page.goto(base + '?mode=' + mode, { waitUntil: 'networkidle0' });
      await page.waitForFunction(() => !document.body.textContent.includes('Loading draft recipients'));
      await selectedCount(0);
      const saved = await page.evaluate((mode) => window.states[0].recipients, mode);
      assert.ok(saved.scopes.length === 1);
      assert.ok(await page.evaluate(() => window.states.every((s) => JSON.stringify(s.recipients) === JSON.stringify(window.states[0].recipients))), mode + ': saved rule kept');
      await page.screenshot({ path: `${temporary}/empty-${mode}-${width}.png`, fullPage: true });
    }
    // Picking a recipient replaces the kept rule, but the empty scope stays until replaced.
    await click('Riders');
    await page.waitForFunction(() => document.body.textContent.includes('Fixture rider 1'));
    await tick('Fixture rider 1');
    await selectedCount(1);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('driver', '', false, ['d1', 'd2'])], extraIds: { driver: [], rider: ['r1'] } });

    // A restored scope that matched nobody has no keys: once the list shows a
    // match, "deselect all" falls back to the page and still unticks it.
    await page.goto(base + '?mode=stale', { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => !document.body.textContent.includes('Loading draft recipients'));
    await selectedCount(0);
    assert.equal(await page.$eval('input[placeholder^="Search riders"]', (n) => n.value), 'rider 1');
    await tick('Fixture rider 1');
    await selectedCount(1);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('label')].find((l) => /^Select all/.test(l.textContent.trim())).querySelector('input').checked));
    await selectAll();
    await selectedCount(0);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('rider', 'rider 1', false)], extraIds: none });

    // A draft over the size limit is reported as a failure and named beside the recipients.
    await page.goto(base + '?mode=large', { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => !document.body.textContent.includes('Loading draft recipients'));
    await page.waitForSelector('#draft-size-feedback');
    // 25000 hand-picked ids are looked up 150 at a time.
    const largeLookups = await page.evaluate(() => window.idLookups);
    assert.ok(largeLookups.length > 0 && largeLookups.length % Math.ceil(25000 / 150) === 0, String(largeLookups.length));
    assert.ok(largeLookups.every((l) => l.count <= 150));
    assert.ok(await page.evaluate(() => window.tooLarge.length > 0 && window.tooLarge.every(Boolean)), 'every reported draft is too large');
    const feedback = await page.$eval('#draft-size-feedback', (n) => n.textContent);
    assert.ok(!/\d/.test(feedback), 'no byte counts or raw text');
    await page.screenshot({ path: `${temporary}/too-large-${width}.png`, fullPage: true });

    // A failed load says so and keeps the saved rule until recipients are picked.
    await page.goto(base + '?mode=all&fail=1', { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => document.querySelector('[role="alert"]'));
    await selectedCount(0);
    assert.deepEqual(await rule(), { mode: 'rules', scopes: [scope('rider', 'fixture', true, ['r2'])], extraIds: none });
    assert.ok(!(await text()).includes('fixture failure'), 'raw errors stay hidden');
    await page.screenshot({ path: `${temporary}/failed-${width}.png`, fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log('PASS: desktop/mobile compose without a draft; hand-picked restore through the ids filter (repeated keys, 150 per lookup); Select all drivers + riders, Select all riders + hand-picked driver, Select all / narrow search / Select all again, Clear; scope and hand-picked restore, exclusions, empty restore keeps the rule, empty restored scope deselect, size limit feedback, widget id reissue, review and intercepted send, failed recipient load. No live API writes.');
  console.log('Screenshots: ' + temporary);
} finally {
  await browser?.close();
  await server.close();
}
