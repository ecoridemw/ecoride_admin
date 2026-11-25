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
const h=React.createElement; window.requests=[]; window.campaigns=[]; window.states=[];
const person=(audience,n,extra={})=>({userId:audience[0]+n,entityId:audience[0]+n,audience,fullName:'Fixture '+audience+' '+n,isActive:true,hasPushDevice:true,hasSmsDestination:true,hasEmailDestination:false,...extra});
const people={rider:[person('rider',1),person('rider',2),person('rider',3,{isActive:false})],driver:[person('driver',1),person('driver',2)]};
api.defaults.adapter=async config=>{
 const {method,url,params}=config; window.requests.push({method,url,params}); let data=[];
 if(url.includes('/messages/recipients')){
  if(new URLSearchParams(location.search).get('fail')) throw new Error('fixture failure');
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
const drafts={
 all:{...base,recipients:{mode:'all',filters:{audience:'rider',search:'fixture'},includeInactive:true,excludedIds:['r2']}},
 explicit:{...base,audience:'driver',riderAction:{type:'url',externalUrl:'https://example.test/offer'},recipients:{mode:'explicit',ids:{driver:['d2','gone'],rider:['r1']}}},
};
const mode=new URLSearchParams(location.search).get('mode');
let initialState;
if(drafts[mode]){const parsed=parseMessageDraft(JSON.parse(JSON.stringify(drafts[mode]))); if(!parsed.ok) throw new Error('fixture draft rejected: '+parsed.field); initialState=parsed.state;}
const props={onClose:()=>{window.dialogClosed=true;},onSuccess:message=>{window.success=message;}};
if(mode!=='plain'){props.onStateChange=state=>window.states.push(serializeMessageDraft(state)); props.initialState=initialState;}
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
    assert.deepEqual((await lastState()).recipients, { mode: 'explicit', ids: { driver: [], rider: [] } });

    // "All" rule: filters are applied again and the exclusion stays out.
    await page.goto(base + '?mode=all', { waitUntil: 'networkidle0' });
    await selectedCount(2);
    assert.equal(await page.$eval('input[placeholder="Important update"]', (n) => n.value), 'Weekend offer');
    assert.equal(await page.$eval('textarea[placeholder="Write the message recipients should receive..."]', (n) => n.value), 'Two rides earn a credit.');
    assert.equal(await page.$eval('input[placeholder^="Search riders"]', (n) => n.value), 'fixture');
    const restored = await lastState();
    assert.deepEqual(restored.recipients, { mode: 'all', filters: { audience: 'rider', search: 'fixture' }, includeInactive: true, excludedIds: ['r2'] });
    assert.deepEqual(restored.channels, ['push', 'sms']);
    assert.equal(restored.riderAction.type, 'widget');
    assert.equal(restored.routes.rider, '/wallet');
    assert.deepEqual(restored.widget.blocks.map((b) => b.type), ['text', 'list', 'text']);
    assert.ok(!JSON.stringify(restored).includes('widget-1'), 'stored block ids are not kept');
    assert.ok((await bulkRequests()).every((r) => r.params.search === 'fixture' && r.params.includeInactive === true));
    assert.ok((await bulkRequests()).some((r) => r.params.page === 2), 'restoring pages through the results');
    // Every state reported while loading still carries the saved rule.
    assert.ok(await page.evaluate(() => window.states.every((s) => s.recipients.mode === 'all' && s.recipients.excludedIds.join() === 'r2')));
    await page.waitForFunction(() => document.body.textContent.includes('Weekend offer') && document.body.textContent.includes('Rider widget'));
    await page.screenshot({ path: `${temporary}/all-${width}.png`, fullPage: true });
    // Unticking a recipient after the restore adds an exclusion.
    await page.evaluate(() => [...document.querySelectorAll('label')].find((l) => l.textContent.includes('Fixture rider 1')).querySelector('input').click());
    await selectedCount(1);
    assert.deepEqual((await lastState()).recipients, { mode: 'explicit', ids: { driver: [], rider: ['r3'] } });
    await page.evaluate(() => [...document.querySelectorAll('label')].find((l) => l.textContent.includes('Fixture rider 1')).querySelector('input').click());
    await selectedCount(2);
    assert.equal((await lastState()).recipients.mode, 'all');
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

    // Explicit rule: both apps are restored and a deleted account drops out.
    await page.goto(base + '?mode=explicit', { waitUntil: 'networkidle0' });
    await selectedCount(2);
    const explicit = await lastState();
    assert.deepEqual(explicit.recipients, { mode: 'explicit', ids: { driver: ['d2'], rider: ['r1'] } });
    assert.equal(explicit.audience, 'driver');
    assert.equal(explicit.riderAction.externalUrl, 'https://example.test/offer');
    assert.equal(await page.$eval('input[type="url"]', (n) => n.value), 'https://example.test/offer');
    assert.equal(await page.$eval('input[placeholder^="Search drivers"]', (n) => n.value), '');
    await page.screenshot({ path: `${temporary}/explicit-${width}.png`, fullPage: true });

    // A failed load says so and keeps the saved rule until recipients are picked.
    await page.goto(base + '?mode=all&fail=1', { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => document.querySelector('[role="alert"]'));
    await selectedCount(0);
    assert.equal((await lastState()).recipients.mode, 'all');
    assert.ok(!(await text()).includes('fixture failure'), 'raw errors stay hidden');
    await page.screenshot({ path: `${temporary}/failed-${width}.png`, fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log('PASS: desktop/mobile compose without a draft, "all" and explicit rule restore, exclusions, widget id reissue, review and intercepted send, failed recipient load. No live API writes.');
  console.log('Screenshots: ' + temporary);
} finally {
  await browser?.close();
  await server.close();
}
