// Actual company detail and calendar drawer; all HTTP is synthetic and local.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const temporary = await mkdtemp(
  path.join(tmpdir(), 'ecoride-company-health-'),
);
const evidence = path.join(
  tmpdir(),
  'ecoride-company-health-qa',
);
await mkdir(evidence, { recursive: true });
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import {MemoryRouter,Routes,Route,useNavigate} from 'react-router-dom';import {AxiosError} from 'axios';
import Company from '/src/pages/corporate/corporate-company-detail-page.tsx';import {CalendarTaskDrawer} from '/src/components/calendar-task-drawer.tsx';import {AuthContext} from '/src/context/auth-context-state.ts';import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;window.requests=[];window.failure=null;window.pendingSave=false;window.delayB=false;window.stale=false;
const companies=['A','B'].map(id=>({id,companyName:'Company '+id,companyCode:id,isActive:true,totalEmployees:3,totalActiveRiders:2,totalRides:4,totalSpend:100,createdAt:'2026-10-01T00:00:00Z'}));
const task=(id,canEdit=true)=>({id,companyId:'A',companyName:'Company A',revision:1,title:id==='watcher'?'Visible watcher follow-up':'Earlier follow-up A',description:'Recorded context',startAt:'2026-10-20T09:00:00',endAt:'2026-10-20T10:00:00',status:'scheduled',ownerAdminId:'actor',ownerAdminName:'Account manager',createdByAdminId:'actor',createdByAdminName:'Account manager',canEdit,watchers:[],createdAt:'2026-10-01T09:00:00',updatedAt:'2026-10-01T09:00:00'});window.tasks=[task('editable'),task('watcher',false)];
const period={fromUtc:'2026-09-30T22:00:00Z',toUtcExclusive:'2026-10-26T22:00:00Z',timezone:'Africa/Blantyre',dateBasis:'requested_at'};
const health=id=>({companyId:id,generatedAt:'2026-10-26T12:00:00Z',period,dateBasis:'Ride.CreatedAt',previousFromUtc:'2026-09-04T22:00:00Z',recentCompletionCutoffUtc:'2026-09-26T12:00:00Z',requestedRides:id==='A'?5:0,completedRides:id==='A'?3:0,previousCompletedRides:0,openRides:1,employeesWithCompletedRides:2,enabledEmployees:5,linkedEnabledEmployees:4,unlinkedEnabledEmployees:1,disabledLinkedAccounts:1,noRecentCompletedRideEmployees:2,neverRecordedCompletedRideEmployees:1,previouslyUsedNoRecentRideEmployees:1,unknownUsageHistoryEmployees:1,unattributedRidesInPeriod:2,conflictingAffiliationRidesInPeriod:1,differentRecordedCompanyRidesInPeriod:1,overdueInvoiceCount:1,overdueInvoiceBalanceMwk:500,pendingTransferCount:1,pendingTransferAmountMwk:700,outstandingInvoicesWithoutDueDate:1,trackedOpenCaseCount:id==='A'?1:0,trackedCases:id==='A'?[{id:'case-A',caseNumber:12,rideId:'ride-A',companyId:'A',category:'fare_dispute',status:'open',summary:'Recorded issue A',createdAt:'2026-10-25T12:00:00Z',evidenceSource:'recorded_policy_identity'}]:[],employeeUsage:[{corporateUserId:'employee-'+id,name:'Employee '+id,department:'Operations',state:'unknown_history',lastRecordedCompletionAt:null,linkedAccountDisabled:true}],evidenceNotes:['Recorded policy or invoice evidence only.']});
api.defaults.adapter=async config=>{const body=config.data?JSON.parse(config.data):null;window.requests.push({url:config.url,method:config.method,params:config.params,body});const suffix=config.url.split('/').at(-1),id=config.url.split('/')[4];let data;
if(window.failure&&config.url.includes(window.failure)){window.failure=null;throw new AxiosError('sensitive database fixture',null,config,null,{status:503,data:{error:'secret internals'},config,headers:{}});}
if(config.url==='/corporate/companies')data={companies};
else if(config.url.startsWith('/corporate/companies/'))data=companies.find(c=>c.id===suffix);
else if(config.url.startsWith('/admin/corporate-billing/companies/')){
if(id==='B'&&window.delayB&&suffix==='health')await new Promise(resolve=>window.releaseB=resolve);
if(suffix==='health')data=health(id);
else if(suffix==='overview')data={companyId:id,companyName:'Company '+id,period,completedRides:{value:4,previousValue:0,changePercent:100},totalSpend:{value:200,previousValue:0,changePercent:100},trend:[{date:'2026-10-26',rides:4,completedRides:4,spend:200}]};
else if(suffix==='summary')data={currentBalance:300,unappliedCredit:50,bankAccounts:[],invoices:[],payments:[]};
else if(suffix==='travel-policy')data={allowedRideTypes:[],pickupZones:[],destinationZones:[],allowedDays:[],isActive:true};
else if(['driver-assignments','allocated-driver-candidates'].includes(suffix))data=[];
else throw Error('Unexpected corporate route '+config.url);
}
else if(config.url.startsWith('/admin/users'))data={users:[{id:'actor',fullName:'Account manager',adminRole:'admin'},{id:'other',fullName:'Other manager',adminRole:'admin'}]};
else if(config.url==='/admin/calendar/tasks'&&config.method==='get')data={companyId:config.params.companyId,totalVisible:config.params.companyId==='A'?window.tasks.length:0,items:config.params.companyId==='A'?window.tasks:[],page:1,pageSize:20};
else if(config.url==='/admin/calendar/tasks'&&config.method==='post'){if(window.pendingSave)await new Promise(resolve=>window.releaseSave=resolve);data={...task('new'),...body,ownerAdminName:'Other manager',watchers:[]};window.tasks.push(data);}
else if(config.url.startsWith('/admin/calendar/tasks/')){
const current=window.tasks.find(t=>t.id===suffix);
if(config.method==='get')data=current;
else if(config.method==='patch'){if(window.stale){window.stale=false;current.revision=2;current.title='Concurrent server title';throw new AxiosError('sensitive conflict',null,config,null,{status:409,data:{code:'calendar_task_conflict'},config,headers:{}});}assertRevision(body.expectedRevision,current.revision);Object.assign(current,body,{revision:current.revision+1});if(body.clearCompany)current.companyId=null;data=current;}
}else throw Error('Unexpected request '+config.method+' '+config.url);
return {config,data:structuredClone(data),status:200,statusText:'OK',headers:{}};
};function assertRevision(actual,expected){if(actual!==expected)throw Error('Revision mismatch '+actual+' '+expected);}
const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});window.invalidate=()=>client.invalidateQueries({queryKey:['adminCalendar']});
function Observer(){window.navigate=useNavigate();return null;}function App(){const [user,setUser]=React.useState({id:'actor',role:'admin',adminRole:'admin',accountContext:'admin'}),[generic,setGeneric]=React.useState(false);window.setActor=setUser;window.openGeneric=()=>setGeneric(true);return h(AuthContext.Provider,{value:{user}},h(AdminDialogProvider,null,h(MemoryRouter,{initialEntries:['/corporate/A']},h(Observer),h('main',{className:'p-5'},h(Routes,null,h(Route,{path:'/corporate/:companyId',element:h(Company)}))),generic?h(CalendarTaskDrawer,{mode:'edit',taskId:'editable',onClose:()=>setGeneric(false),onSaved:()=>setGeneric(false)}):null)));}
createRoot(document.getElementById('root')).render(h(React.StrictMode,null,h(QueryClientProvider,{client},h(App))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  cacheDir: path.join(temporary, 'vite'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'company-health-fixture',
      configureServer(server) {
        server.middlewares.use(
          '/__company',
          async (_req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(
              await server.transformIndexHtml(
                '/__company',
                html,
              ),
            );
          },
        );
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
const errors = [];
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  page.on('pageerror', (error) =>
    errors.push(error.message),
  );
  await page.setRequestInterception(true);
  page.on('request', (request) =>
    new URL(request.url()).origin === new URL(base).origin
      ? request.continue()
      : request.abort(),
  );
  const click = async (text) => {
    await page.waitForFunction(
      (text) =>
        [...document.querySelectorAll('button')].some(
          (b) =>
            (b.textContent.trim() === text ||
              b.getAttribute('aria-label') === text) &&
            !b.disabled &&
            b.getClientRects().length,
        ),
      {},
      text,
    );
    await page.evaluate(
      (text) =>
        [...document.querySelectorAll('button')]
          .filter(
            (b) =>
              (b.textContent.trim() === text ||
                b.getAttribute('aria-label') === text) &&
              !b.disabled &&
              b.getClientRects().length,
          )
          .at(-1)
          .click(),
      text,
    );
  };
  const waitText = (text) =>
    page.waitForFunction(
      (text) => document.body.innerText.includes(text),
      {},
      text,
    );
  const input = async (selector, value) => {
    await page.$eval(
      selector,
      (element, value) => {
        const setter = Object.getOwnPropertyDescriptor(
          element.tagName === 'TEXTAREA'
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype,
          'value',
        ).set;
        setter.call(element, value);
        element.dispatchEvent(
          new Event('input', { bubbles: true }),
        );
      },
      value,
    );
  };
  await page.goto(base + '__company');
  await waitText('Earlier follow-up A');
  await waitText('No prior comparison baseline');
  assert.equal(
    await page.evaluate(
      () =>
        document
          .querySelector('#corporate-account-health')
          .compareDocumentPosition(
            [...document.querySelectorAll('h2')].find((h) =>
              h.textContent.includes('Decoration Artwork'),
            ),
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ),
    4,
  );
  assert.equal(
    await page.evaluate(
      () =>
        document.querySelector(
          'a[href="/criticality?case=case-A"]',
        ) !== null,
    ),
    true,
  );
  assert.equal(
    await page.evaluate(() =>
      document.body.innerText.includes('secret internals'),
    ),
    false,
  );
  for (const width of [1440, 1024, 768, 375])
    for (const dark of [false, true]) {
      await page.setViewport({ width, height: 1000 });
      await page.evaluate(
        (dark) =>
          document.documentElement.classList.toggle(
            'dark',
            dark,
          ),
        dark,
      );
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            innerWidth + 1,
        ),
        'page must contain table overflow',
      );
      await page.screenshot({
        path: path.join(
          evidence,
          width + '-' + (dark ? 'dark' : 'light') + '.png',
        ),
        fullPage: true,
      });
    }
  await page.setViewport({ width: 1024, height: 1000 });
  console.log(
    'PASS detail composition and responsive containment',
  );
  await click('Add company follow-up');
  await page.waitForSelector('#calendar-task-title');
  await input(
    '#calendar-task-title',
    'Preserve my follow-up',
  );
  await input(
    '#calendar-task-description',
    'Notes survive owner changes',
  );
  await click('Account manager · admin');
  await click('Other manager · admin');
  assert.equal(
    await page.$eval(
      '#calendar-task-title',
      (e) => e.value,
    ),
    'Preserve my follow-up',
  );
  await click('Close panel');
  await waitText('Discard these unsaved task changes?');
  await click('Cancel');
  assert.equal(
    await page.$eval(
      '#calendar-task-description',
      (e) => e.value,
    ),
    'Notes survive owner changes',
  );
  await page.evaluate(() => {
    window.pendingSave = true;
  });
  await click('Create Task');
  await page.waitForFunction(
    () => typeof window.releaseSave === 'function',
  );
  await page.keyboard.press('Escape');
  assert.ok(
    await page.$('#calendar-task-title'),
    'pending drawer stays open',
  );
  await page.evaluate(() => window.releaseSave());
  await page.waitForFunction(
    () => !document.querySelector('#calendar-task-title'),
  );
  assert.equal(
    await page.evaluate(
      () =>
        window.requests.find(
          (r) =>
            r.method === 'post' &&
            r.url === '/admin/calendar/tasks',
        ).body.companyId,
    ),
    'A',
  );
  await waitText('Preserve my follow-up');
  console.log(
    'PASS owner changes, dirty cancel and pending creation',
  );
  await page.evaluate(() =>
    [...document.querySelectorAll('#company-follow-ups tr')]
      .find((r) =>
        r.textContent.includes('Visible watcher'),
      )
      .querySelector('button')
      .click(),
  );
  await waitText('You can view this task.');
  assert.equal(
    await page.$eval('#calendar-task-title', (e) =>
      e.matches(':disabled'),
    ),
    true,
  );
  await click('Close panel');
  await page.evaluate(() =>
    [...document.querySelectorAll('#company-follow-ups tr')]
      .find((r) =>
        r.textContent.includes('Earlier follow-up A'),
      )
      .querySelector('button')
      .click(),
  );
  await page.waitForFunction(
    () =>
      document.querySelector('#calendar-task-title')
        ?.value === 'Earlier follow-up A',
  );
  await input(
    '#calendar-task-description',
    'Unsaved conflict notes',
  );
  await page.evaluate(() => {
    window.stale = true;
  });
  await click('Save Task');
  await waitText('Your unsaved form has been kept.');
  assert.equal(
    await page.$eval(
      '#calendar-task-description',
      (e) => e.value,
    ),
    'Unsaved conflict notes',
  );
  await page.evaluate(() => window.invalidate());
  assert.equal(
    await page.$eval(
      '#calendar-task-description',
      (e) => e.value,
    ),
    'Unsaved conflict notes',
  );
  await click('Reload task details');
  await waitText('Reload current task details');
  await click('Cancel');
  assert.equal(
    await page.$eval(
      '#calendar-task-description',
      (e) => e.value,
    ),
    'Unsaved conflict notes',
  );
  await click('Reload task details');
  await click('Confirm');
  await page.waitForFunction(
    () =>
      document.querySelector('#calendar-task-title')
        ?.value === 'Concurrent server title',
  );
  await input(
    '#calendar-task-description',
    'Reviewed after reload',
  );
  await click('Save Task');
  await page.waitForFunction(
    () => !document.querySelector('#calendar-task-title'),
  );
  assert.equal(
    await page.evaluate(
      () =>
        window.requests
          .filter((r) => r.method === 'patch')
          .at(-1).body.expectedRevision,
    ),
    2,
  );
  console.log('PASS watcher view and stale edit reload');
  await page.evaluate(() => {
    window.delayB = true;
    window.navigate('/corporate/B');
  });
  await page.waitForFunction(
    () => typeof window.releaseB === 'function',
  );
  assert.equal(
    await page.evaluate(() =>
      document
        .querySelector('#corporate-account-health')
        ?.textContent.includes('Recorded issue A'),
    ),
    false,
  );
  assert.equal(
    await page.evaluate(() =>
      document
        .querySelector('#corporate-account-health')
        ?.textContent.includes('Concurrent server title'),
    ),
    false,
  );
  await page.evaluate(() => window.releaseB());
  await waitText('No visible active company follow-up.');
  await page.evaluate(() => {
    window.delayB = false;
    window.navigate('/corporate/A');
  });
  await waitText('Concurrent server title');
  await page.evaluate(() => window.openGeneric());
  await page.waitForSelector('#calendar-task-title');
  await click('Company A');
  await click('No company');
  await click('Save Task');
  await page.waitForFunction(
    () => !document.querySelector('#calendar-task-title'),
  );
  assert.equal(
    await page.evaluate(
      () =>
        window.requests
          .filter((r) => r.method === 'patch')
          .at(-1).body.clearCompany,
    ),
    true,
  );
  await page.evaluate(() => {
    window.failure = '/health';
    window.setActor({
      id: 'another-actor',
      role: 'admin',
      adminRole: 'admin',
      accountContext: 'admin',
    });
  });
  await waitText('Account usage could not be loaded.');
  assert.equal(
    await page.evaluate(() =>
      document.body.innerText.includes(
        'sensitive database',
      ),
    ),
    false,
  );
  await click('Retry account usage');
  await waitText('No prior comparison baseline');
  await page.evaluate(() => { window.failure = '/admin/calendar/tasks'; window.invalidate(); });
  await waitText('Visible company follow-ups could not be loaded.');
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Add company follow-up').disabled), true);
  await click('Retry follow-ups');
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Add company follow-up' && !button.disabled));
  assert.deepEqual(errors, []);
  console.log(
    'PASS company health: responsive themes, real detail insertion, exact case links, scoped switching, empty company, owner preservation, pending/dirty guards, watcher read-only, conflict/reload revision and optional company clear. Screenshots: ' +
      evidence,
  );
} finally {
  await browser?.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
