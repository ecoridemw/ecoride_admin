// Render the existing admin UI against local fixtures; no live requests are sent.
// Part 1 mounts the layout on its own Vite server. Part 2 drives the running dev
// server (npm run dev -- --port 3030 --strictPort) through the System Messages page
// with every API call intercepted, and saves desktop and mobile screenshots.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const qaUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3030';
const output = process.env.ECORIDE_QA_OUTPUT ?? '/tmp/ecoride-sidebar-badges-qa';
await mkdir(output, { recursive: true });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-sidebar-badges-'));
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import Layout from '/src/components/layout.tsx';
import {Routes,Route} from 'react-router-dom';
import {PageRefreshProvider} from '/src/context/page-refresh-context.tsx';
import {SignalRProvider} from '/src/context/signal-r-context.tsx';
import {LiveChatProvider} from '/src/context/live-chat-context.tsx';
import {adminQueryKeys} from '/src/utils/admin-query.ts';
import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;window.requests=[];window.inboxCount=4;
api.defaults.adapter=async config=>{window.requests.push({url:config.url,method:config.method});let data={};
 if(config.url==='/admin/shell-summary')data={totalAdminUsers:7,totalSystemConfigurations:42,unreadMessages:141,marketingCampaignsSent:73};
 else if(config.url==='/admin/external-balances/alerts')data={exhausted:2,providers:['resend','africas_talking']};
 else if(config.url==='/admin/messages/unread-count')data={count:window.inboxCount};
 else if(config.url==='/admin/vehicle-requests/pending-count')data={count:0};
 return {data,status:200,statusText:'OK',headers:{},config};};
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
window.client=client;window.setShell=patch=>client.setQueryData(adminQueryKeys.shell.summary,current=>({...current,...patch}));window.setAlerts=value=>client.setQueryData(adminQueryKeys.externalBalances.alerts,value);
window.alertsInterval=()=>client.getQueryCache().find({queryKey:adminQueryKeys.externalBalances.alerts})?.observers[0]?.options.refetchInterval;
window.changeUnread=count=>{window.inboxCount=count;client.setQueryData(adminQueryKeys.messages.unreadCount,{count});};
const tier=new URLSearchParams(location.search).get('tier')||'super_admin';
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'admin',role:'admin',accountContext:'admin',adminRole:tier,firstName:'Fixture',lastName:'Admin'}}},h(MemoryRouter,null,h(LiveChatProvider,null,h(PageRefreshProvider,null,h(SignalRProvider,null,h(Routes,null,h(Route,{element:h(Layout)},h(Route,{path:'/',element:h('p',null,'Fixture page')}))))))))));
</script></body></html>`;
const server = await createServer({root,configFile:false,envDir:temporary,cacheDir:path.join(temporary,'cache'),plugins:[react(),{name:'policy-configs-fixture',configureServer(server){server.middlewares.use('/__configs_check',async(req,res)=>{res.setHeader('Content-Type','text/html');res.end(await server.transformIndexHtml('/__configs_check',html));});}}],define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},resolve:{alias:{'@':path.join(root,'src')}},server:{host:'127.0.0.1',port:0}});
let browser;
try {
 await server.listen();const base=server.resolvedUrls.local[0];browser=await puppeteer.launch({headless:true});const page=await browser.newPage();const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.setRequestInterception(true);page.on('request',request=>new URL(request.url()).origin===new URL(base).origin?request.continue():request.abort());
 await page.evaluateOnNewDocument(()=>{localStorage.setItem('ecoride_admin_notifications:admin',JSON.stringify(Array.from({length:141},(_,i)=>({id:'n'+i,type:'admin_activity',title:'Notice',message:'Test',severity:'info',createdAt:new Date().toISOString(),isRead:false}))));localStorage.setItem('ecoride_admin_token','fixture');localStorage.setItem('ecoride_admin_expires_at',new Date(Date.now()+3600000).toISOString());});
 await page.setViewport({width:1440,height:1000});await page.goto(base+'__configs_check');
 const badge=async route=>page.$eval('nav a[href="'+route+'"]',el=>el.querySelector('span.bg-teal-600')?.textContent.trim());
 await page.waitForFunction(()=>document.querySelector('nav a[href="/messages/system"] span.bg-teal-600')?.textContent.trim()==='4');
 assert.equal(await badge('/messages/system'),'4');
 assert.equal(await badge('/super-admin'),'7');
 assert.equal(await badge('/system-configs'),'42');
 await page.waitForFunction(()=>document.querySelector('nav a[href="/external-balances"] span.bg-teal-600')?.textContent.trim()==='2');
 assert.equal(await badge('/messages/marketing'),'73','Marketing Messages shows the sent-campaigns total');
 assert.equal(await badge('/external-balances'),'2','External Balances shows exhausted providers');
 assert.equal(await page.evaluate(()=>window.alertsInterval()),300000,'alerts poll at the slow tier');
 assert.equal(await badge('/live-chat'),undefined,'Live Chat badge stays hidden without VITE_LIVE_CHAT_URL');
 assert.equal(await page.$eval('[aria-label="Open notification center"]',el=>el.textContent.trim()),'4','bell uses the inbox unread count');
 await page.screenshot({path:path.join(output,'fixture-sidebar-desktop.png')});
 await page.click('[title="Collapse sidebar"]');assert.equal(await badge('/messages/system'),'4');assert.equal(await badge('/super-admin'),'7');await page.click('[title="Expand sidebar"]');
 assert.equal(await page.evaluate(()=>window.requests.some(r=>r.url==='/admin/users'||r.url==='/admin/system-configurations')),false);
 await page.evaluate(()=>{window.setShell({marketingCampaignsSent:0});window.setAlerts({exhausted:0,providers:[]});});
 await page.waitForFunction(()=>!document.querySelector('nav a[href="/external-balances"] span.bg-teal-600')&&!document.querySelector('nav a[href="/messages/marketing"] span.bg-teal-600'));
 await page.evaluate(()=>{window.setShell({marketingCampaignsSent:undefined});window.setAlerts(null);});
 assert.equal(await badge('/messages/marketing'),undefined,'missing marketing field hides the badge');
 assert.equal(await badge('/external-balances'),undefined,'unrecognised alerts response hides the badge');
 await page.evaluate(()=>{window.setShell({marketingCampaignsSent:5});window.setAlerts({exhausted:1,providers:['resend']});});
 await page.waitForFunction(()=>document.querySelector('nav a[href="/external-balances"] span.bg-teal-600')?.textContent.trim()==='1');
 assert.equal(await badge('/messages/marketing'),'5');
 await page.evaluate(()=>window.changeUnread(3));await page.waitForFunction(()=>document.querySelector('nav a[href="/messages/system"] span.bg-teal-600')?.textContent.trim()==='3');
 await page.evaluate(()=>window.changeUnread(0));await page.waitForFunction(()=>!document.querySelector('nav a[href="/messages/system"] span.bg-teal-600'));
 await page.setViewport({width:390,height:844});
 await page.evaluate(()=>window.changeUnread(2));await page.waitForFunction(()=>document.querySelector('nav a[href="/messages/system"] span.bg-teal-600')?.textContent.trim()==='2');
 assert.equal(await badge('/system-configs'),'42');
 await page.goto(base+'__configs_check?tier=admin');
 await page.waitForFunction(()=>document.querySelector('nav a[href="/messages/system"] span.bg-teal-600')?.textContent.trim()==='4');
 assert.equal(await page.$('nav a[href="/super-admin"]'),null);
 assert.equal(await badge('/system-configs'),'42');
 assert.equal(await badge('/external-balances'),'2');
 assert.deepEqual(errors,[]);console.log('PASS: unread inbox count overrides 141 local notifications, admin/config counts render, read/zero cache updates and mounted responsive badges stay consistent, ordinary admin cannot see Super Admin, no full resource-list requests.');
 console.log('PASS: Marketing Messages (sent total) and External Balances (exhausted, 5 min poll) badges render and hide at 0 or on missing fields; Live Chat badge hidden; bell matches the inbox unread count.');
 await page.close();
 await checkSystemMessagesPage(browser);

} finally {if(browser)await browser.close();await server.close();await rm(temporary,{recursive:true,force:true});}

// Part 2: the running app, with the API intercepted. Checks the tab total, the summary tiles,
// read-all keeping the tiles, the sidebar and the bell in step, and an older API without the new fields.
async function checkSystemMessagesPage(browser) {
  const page = await browser.newPage();
  const errors = [];
  const writes = [];
  page.on('pageerror', error => errors.push(error.message));
  const user = { id: 'qa', email: 'qa@example.test', role: 'admin', accountContext: 'admin', adminRole: 'super_admin', adminRoles: ['super_admin'] };
  await page.evaluateOnNewDocument(u => {
    localStorage.setItem('ecoride_admin_token', 'qa-token');
    localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
    localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z');
    localStorage.setItem('ecoride_admin_user', JSON.stringify(u));
  }, user);
  const message = (id, severity, author, read) => ({ messageId: id, type: 'notification', severity, title: `Fixture ${id}`, message: 'Test message', createdAt: '2026-11-25T10:00:00Z', postedByName: author, recipientCount: 1, readCount: read ? 1 : 0, readByOtherAdminsCount: 0, isReadByMe: read, metadata: {} });
  const items = [message('one', 'high', 'System', false), message('two', 'info', 'Admin', false), message('three', 'info', 'System', true)];
  const state = { legacy: false, unread: 812 };
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) {
      const p = url.pathname;
      let body = {};
      let status = 200;
      if (request.method() !== 'GET') {
        writes.push(p);
        if (p.endsWith('/admin/messages/read-all')) { state.unread = 0; body = { updatedRows: 812, seenAt: '2026-11-25T10:00:00Z' }; }
        else return request.abort();
      }
      else if (p.endsWith('/admin/me')) body = user;
      else if (p.endsWith('/admin/messages')) body = state.legacy ? { items, returned: items.length, offset: 0, limit: 200 } : { items: items.map(item => state.unread === 0 ? { ...item, isReadByMe: true } : item), returned: items.length, offset: 0, limit: 200, total: 986 };
      else if (p.endsWith('/admin/messages/summary')) { if (state.legacy) status = 404; else body = { total: 986, unread: state.unread === 0 ? 0 : state.unread + 5, urgent: 140, urgentUnread: state.unread === 0 ? 0 : 90, system: 600, updatedAt: '2026-11-25T10:00:00Z' }; }
      else if (p.endsWith('/admin/messages/unread-count')) body = { count: state.legacy ? 2 : state.unread, updatedAt: '2026-11-25T10:00:00Z' };
      else if (p.endsWith('/admin/shell-summary')) body = state.legacy ? { unreadMessages: 2, totalSystemConfigurations: 42 } : { unreadMessages: state.unread, totalSystemConfigurations: 42, marketingCampaignsSent: 73 };
      else if (p.endsWith('/admin/external-balances/alerts')) { if (state.legacy) status = 404; else body = { exhausted: 2, providers: ['resend', 'africas_talking'] }; }
      else if (p.endsWith('/africas-talking-balance')) body = { balance: 'MWK 4,450.82', currency: 'MWK', amount: 4450.82, status: 'active', isLive: true };
      else if (p.endsWith('/admin/special-rewards')) body = [];
      return request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (url.pathname.startsWith('/hubs') || !['localhost', '127.0.0.1'].includes(url.hostname)) return request.abort();
    return request.continue();
  });
  const sidebarBadge = route => page.evaluate(r => [...document.querySelectorAll(`nav a[href="${r}"]`)].map(a => a.querySelector('span.bg-teal-600')?.textContent.trim()).find(Boolean), route);
  const inboxTab = () => page.$$eval('[role="tablist"][aria-label="Message folders"] [role="tab"]', tabs => tabs.map(tab => tab.textContent.trim()));
  const tile = label => page.evaluate(name => [...document.querySelectorAll('span.admin-text-body')].find(node => node.textContent.trim() === name)?.previousElementSibling?.textContent.trim() ?? null, label);
  const bell = () => page.$eval('[aria-label="Open notification center"]', el => el.textContent.trim());
  const openSystem = async () => {
    await page.goto(`${qaUrl}/messages/system`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Skip guide')?.click());
    await page.waitForSelector('[role="tablist"][aria-label="Message folders"]');
  };

  await page.setViewport({ width: 1440, height: 1000 });
  await openSystem();
  await page.waitForFunction(() => [...document.querySelectorAll('[role="tablist"][aria-label="Message folders"] [role="tab"]')].some(tab => tab.textContent.trim() === 'Inbox986'));
  assert.deepEqual(await inboxTab(), ['Inbox986'], 'tab shows the server total, not the 3 loaded rows');
  assert.equal(await tile('Unread Messages'), '812', 'Unread tile uses unread-count (812), not a differing summary.unread (817)');
  assert.equal(await tile('Urgent Alerts'), '140');
  assert.equal(await tile('System Notifications'), '600');
  assert.equal(await tile('Resolved Issues'), '174');
  await page.waitForFunction(() => document.querySelector('nav a[href="/external-balances"] span.bg-teal-600')?.textContent.trim() === '2');
  assert.equal(await sidebarBadge('/messages/system'), '812', 'sidebar matches the Unread tile');
  assert.equal(await bell(), '99+', 'bell uses the same unread value');
  assert.equal(await sidebarBadge('/messages/marketing'), '73');
  assert.equal(await sidebarBadge('/external-balances'), '2');
  assert.equal(await sidebarBadge('/live-chat'), undefined);
  await page.screenshot({ path: path.join(output, 'system-messages-desktop.png') });

  await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Mark All Read')?.click());
  await page.waitForFunction(() => !document.querySelector('nav a[href="/messages/system"] span.bg-teal-600'));
  assert.equal(await tile('Unread Messages'), '0', 'read-all clears the Unread tile');
  assert.equal(await tile('Resolved Issues'), '986');
  assert.equal(await bell(), '', 'bell clears with the sidebar');
  assert.deepEqual(await inboxTab(), ['Inbox986'], 'read-all keeps the total');
  assert.deepEqual(writes, ['/api/admin/messages/read-all']);

  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  state.unread = 812;
  await openSystem();
  await page.waitForFunction(() => [...document.querySelectorAll('[role="tablist"][aria-label="Message folders"] [role="tab"]')].some(tab => tab.textContent.trim() === 'Inbox986'));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no mobile overflow on System Messages');
  await page.screenshot({ path: path.join(output, 'system-messages-mobile.png'), fullPage: true });
  await page.click('[aria-label="Open navigation menu"]');
  await page.waitForFunction(() => [...document.querySelectorAll('nav a[href="/external-balances"]')].some(a => a.querySelector('span.bg-teal-600')?.textContent.trim() === '2' && a.getBoundingClientRect().left >= 0 && a.getBoundingClientRect().width > 0));
  await page.waitForFunction(() => { const aside = document.querySelector('nav a[href="/external-balances"]')?.closest('aside'); return !aside || !aside.getAnimations({ subtree: true }).some(animation => animation.playState === 'running'); });
  assert.equal(await sidebarBadge('/messages/marketing'), '73');
  await page.evaluate(() => [...document.querySelectorAll('nav a[href="/external-balances"]')].find(a => a.getBoundingClientRect().width > 0)?.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: path.join(output, 'sidebar-mobile.png') });

  state.legacy = true;
  await page.setViewport({ width: 1440, height: 1000 });
  await openSystem();
  await page.waitForFunction(() => [...document.querySelectorAll('[role="tablist"][aria-label="Message folders"] [role="tab"]')].some(tab => tab.textContent.trim() === 'Inbox3'));
  assert.equal(await tile('Unread Messages'), '2', 'older API: tiles fall back to the loaded rows');
  assert.equal(await tile('Urgent Alerts'), '1');
  assert.equal(await tile('System Notifications'), '2');
  assert.equal(await sidebarBadge('/messages/system'), '2');
  assert.equal(await sidebarBadge('/messages/marketing'), undefined, 'older API: no marketing field, no badge');
  assert.equal(await sidebarBadge('/external-balances'), undefined, 'older API: alerts 404, no badge');
  await page.screenshot({ path: path.join(output, 'system-messages-older-api-desktop.png') });
  assert.deepEqual(errors, []);
  console.log(`PASS: System Messages tab total 986, summary tiles, sidebar/bell/Unread tile in step through read-all, mobile layout, older API fallback (no crash, badges hidden). Screenshots: ${output}`);
  await page.close();
}
