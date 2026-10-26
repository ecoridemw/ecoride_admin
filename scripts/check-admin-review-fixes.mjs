// Regression checks for the three review findings. All HTTP is local synthetic data.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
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
  path.join(tmpdir(), 'ecoride-review-regressions-'),
);
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import {MemoryRouter,Routes,Route,useLocation} from 'react-router-dom';import {AxiosError} from 'axios';
import {CaseReviewControls} from '/src/components/case-review-controls.tsx';import {AdminSidePanel} from '/src/components/admin-side-panel.tsx';import {FareDisputeEvidence} from '/src/components/fare-dispute-evidence.tsx';import RidesActivityPage from '/src/pages/rides/rides-activity-page.tsx';import {AuthContext} from '/src/context/auth-context-state.ts';import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement,mode=new URLSearchParams(location.search).get('case');window.requests=[];let failed=false,revision=0;
const ride={id:'22222222-2222-4222-8222-222222222222',riderId:'rider-fixture',riderName:'Historical dispute rider',status:'completed',rideType:mode==='corporate'?'corporate':'ecoride_fast',corporateUserId:mode==='corporate'?'employee-fixture':null,paymentType:'cash',paymentStatus:'completed',dispatchOffers:[],adjustments:[],requestedAt:'2020-01-15T08:00:00Z',scheduledAt:'2020-01-17T08:00:00Z',createdAt:'2020-01-15T08:00:00Z',fare:5000,serviceFare:5000,actualCashCollected:5000,changeGiven:0,walletReservationStatus:'none'};
const item={id:'case-fixture',category:'fare_dispute',status:'assigned',assignedTo:'actor-fixture',userId:'rider-fixture',currency:'MWK',events:[]};
api.defaults.adapter=async config=>{const url=new URL(config.url,'http://fixture'),body=config.data?JSON.parse(config.data):null;window.requests.push({url:config.url,method:config.method,body,key:config.headers['Idempotency-Key']});let data;
if(url.pathname.endsWith('/playbook'))data={supported:true,revision,templateVersion:'fare_dispute:v1',closed:false,steps:[]};
else if(url.pathname.endsWith('/progress')){if(!failed){failed=true;if(mode==='validation')throw new AxiosError('Rejected',undefined,config,undefined,{status:400,data:{error:'Follow-up must be a future UTC time.'},config,headers:{}});if(mode==='network')throw new AxiosError('Synthetic response lost',undefined,config);if(mode==='server')throw new AxiosError('Server unavailable',undefined,config,undefined,{status:500,data:{error:'Private internal detail'},config,headers:{}});}revision++;data={supported:true,revision,templateVersion:'fare_dispute:v1',closed:false,steps:[]};}
else if(url.pathname==='/admin/rides/activity'){
const scope=url.searchParams.get('scope'),from=url.searchParams.get('fromUtc'),to=url.searchParams.get('toUtc'),search=url.searchParams.get('search');
const scoped=scope==='all'||(scope==='corporate')===Boolean(ride.corporateUserId);
const inPeriod=(!from||new Date(from)<=new Date(ride.requestedAt)||new Date(from)<=new Date(ride.scheduledAt))&&(!to||new Date(to)>new Date(ride.requestedAt)||new Date(to)>new Date(ride.scheduledAt));
const matching=scoped&&inPeriod&&(!search||search===ride.id);data={items:matching?[{activityType:'ride',occurredAt:ride.requestedAt,ride}]:[],metrics:{requestedRideCount:matching?1:0,estimatedIntentCount:0,conversionRatePercent:null},totalCount:matching?1:0,totalPages:1,page:1,pageSize:100};
}else if(url.pathname.endsWith('/history'))data={timeline:[],ratings:[]};else throw Error('Unexpected fixture request '+config.url);
return {config,data:structuredClone(data),status:200,statusText:'OK',headers:{}};};
function Observer(){const location=useLocation();window.observedRoute=location.pathname+location.search;return null;}
const review=['validation','network','server'].includes(mode);const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'actor-fixture',role:'admin',adminRole:'admin',accountContext:'admin'}}},h(AdminDialogProvider,null,h(MemoryRouter,{initialEntries:[review?'/review':'/dispute']},h(Observer),h(Routes,null,h(Route,{path:'/review',element:h(AdminSidePanel,{labelledBy:'title',size:'md',onClose:()=>{}},h('div',{className:'space-y-4 p-6'},h('h2',{id:'title'},'Review fixture'),h(CaseReviewControls,{item,isSuperAdmin:false,actorId:'actor-fixture',onGuardChange:value=>window.guard=value})))}),h(Route,{path:'/dispute',element:h('main',{className:'p-5'},h(FareDisputeEvidence,{rideId:ride.id}))}),h(Route,{path:'/rides-activity',element:h(RidesActivityPage)})))))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  cacheDir: path.join(temporary, 'vite'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'admin-review-regressions',
      configureServer(server) {
        server.middlewares.use(
          '/__review',
          async (_req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(
              await server.transformIndexHtml(
                '/__review',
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
          (button) =>
            button.textContent.trim() === text &&
            !button.disabled,
        ),
      {},
      text,
    );
    await page.evaluate(
      (text) =>
        [...document.querySelectorAll('button')]
          .find(
            (button) =>
              button.textContent.trim() === text &&
              !button.disabled,
          )
          .click(),
      text,
    );
  };
  const input = async (selector, value) =>
    page.$eval(
      selector,
      (element, value) => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        ).set.call(element, value);
        element.dispatchEvent(
          new Event('input', { bubbles: true }),
        );
      },
      value,
    );
  const records = () =>
    page.evaluate(() =>
      window.requests.filter((request) =>
        request.url.endsWith('/progress'),
      ),
    );
  for (const mode of ['validation', 'network', 'server']) {
    await page.goto(base + '__review?case=' + mode);
    await page.waitForFunction(() => window.guard?.active);
    await page.type(
      'textarea',
      'Retain this reviewed fare evidence.',
    );
    const followUp =
      mode === 'validation'
        ? '2000-01-01T12:00'
        : new Date(Date.now() + 86400000)
            .toISOString()
            .slice(0, 16);
    await input('input[type="datetime-local"]', followUp);
    await click('Record review step');
    await page.waitForSelector('[role="alert"]');
    assert.equal(
      await page.$eval('textarea', (field) => field.value),
      'Retain this reviewed fare evidence.',
    );
    assert.equal(
      await page.$eval(
        'input[type="datetime-local"]',
        (field) => field.value,
      ),
      followUp,
    );
    if (mode === 'validation') {
      assert.equal(
        await page.$eval(
          'textarea',
          (field) => field.disabled,
        ),
        false,
      );
      assert.equal(
        await page.$eval(
          'input[type="datetime-local"]',
          (field) => field.disabled,
        ),
        false,
      );
      assert.equal(
        await page.$eval(
          '[aria-label="Review evidence reference"]',
          (field) => field.disabled,
        ),
        false,
      );
      await input(
        'input[type="datetime-local"]',
        new Date(Date.now() + 86400000)
          .toISOString()
          .slice(0, 16),
      );
      await click('Record review step');
    } else {
      assert.equal(
        await page.$eval(
          'textarea',
          (field) => field.disabled,
        ),
        true,
      );
      assert.equal(
        await page.$eval(
          'input[type="datetime-local"]',
          (field) => field.disabled,
        ),
        true,
      );
      assert.equal(
        await page.evaluate(() =>
          document.body.innerText.includes(
            'Private internal detail',
          ),
        ),
        false,
      );
      await click('Refresh case evidence');
      assert.equal(
        await page.$eval(
          'textarea',
          (field) => field.disabled,
        ),
        true,
        'Refresh must not discard an uncertain request',
      );
      await click('Retry recording the same review');
    }
    await page.waitForFunction(
      () => document.querySelector('textarea').value === '',
    );
    const requests = await records();
    assert.equal(requests.length, 2);
    if (mode === 'validation') {
      assert.notEqual(requests[0].key, requests[1].key);
      assert.notEqual(
        requests[0].body.followUpAt,
        requests[1].body.followUpAt,
      );
      assert.equal(
        requests[0].body.note,
        requests[1].body.note,
      );
    } else {
      assert.equal(requests[0].key, requests[1].key);
      assert.deepEqual(requests[0].body, requests[1].body);
    }
    console.log('PASS progress recovery: ' + mode);
  }
  for (const mode of ['normal', 'corporate'])
    for (const width of [1440, 375]) {
      await page.setViewport({ width, height: 900 });
      await page.goto(base + '__review?case=' + mode);
      await page.waitForSelector(
        'a[href*="rides-activity"]',
      );
      await page.evaluate(
        (dark) =>
          document.documentElement.classList.toggle(
            'dark',
            dark,
          ),
        width === 375,
      );
      const href = await page.$eval(
        'a[href*="rides-activity"]',
        (link) => link.getAttribute('href'),
      );
      const params = new URL(href, 'http://fixture')
        .searchParams;
      assert.equal(params.get('scope'), mode);
      assert.equal(params.get('period'), 'all');
      assert.equal(
        params.get('search'),
        '22222222-2222-4222-8222-222222222222',
      );
      await page.click('a[href*="rides-activity"]');
      await page.waitForFunction(
        () =>
          window.observedRoute.startsWith(
            '/rides-activity?',
          ) &&
          document.body.innerText.includes(
            'Historical dispute rider',
          ),
      );
      const request = await page.evaluate(() =>
        window.requests
          .filter(
            (request) =>
              request.url.startsWith(
                '/admin/rides/activity?',
              ) &&
              request.url.includes('scope=') &&
              !request.url.includes('scope=all') &&
              request.url.includes('search='),
          )
          .at(-1),
      );
      const query = new URL(request.url, 'http://fixture')
        .searchParams;
      assert.equal(query.get('scope'), mode);
      assert.equal(query.has('fromUtc'), false);
      assert.equal(query.has('toUtc'), false);
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            innerWidth + 1,
        ),
      );
      console.log(
        'PASS historical ' +
          mode +
          ' dispute drill-down at ' +
          width,
      );
    }
  assert.deepEqual(errors, []);
  console.log(
    'PASS review regression browser checks; production components, synthetic HTTP only.',
  );
} finally {
  await browser?.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
