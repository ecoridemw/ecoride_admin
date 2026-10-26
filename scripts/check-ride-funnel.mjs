// Exercise the production reporting page with synthetic reads. No live API is contacted.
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
  path.join(tmpdir(), 'ecoride-funnel-qa-'),
);
const evidenceDirectory = path.join(
  tmpdir(),
  'ecoride-ride-funnel-qa',
);
await mkdir(evidenceDirectory, { recursive: true });
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';import RidesActivityPage from '/src/pages/rides/rides-activity-page.tsx';import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement,mode=new URLSearchParams(location.search).get('case');window.requests=[];let failed=false;
const ride={id:'ride-fixture',riderId:'rider-fixture',riderName:'Fixture Rider',status:'cancelled',rideType:'ecoride_fast',paymentType:'cash',paymentStatus:'pending',dispatchOffers:[],adjustments:[],requestedAt:new Date().toISOString(),acceptedAt:new Date().toISOString(),createdAt:new Date().toISOString(),walletReservationStatus:'none',fare:1000};
api.defaults.adapter=async config=>{if(config.method!=='get')throw Error('Unexpected mutation '+config.url);window.requests.push({url:config.url,params:config.params});let data;
 if(config.url.startsWith('/admin/rides/activity?')){const params=new URLSearchParams(config.url.split('?')[1]);data={items:[{activityType:'ride',occurredAt:ride.requestedAt,ride}],metrics:{requestedRideCount:4,estimatedIntentCount:2,conversionRatePercent:200},totalCount:1,page:Number(params.get('page')),pageSize:Number(params.get('pageSize')),totalPages:1};}
 else if(config.url==='/admin/rides/funnel'){
  if(mode==='error'&&!failed){failed=true;throw Error('Synthetic unavailable');}
  const requested=mode==='empty'?0:4;data={generatedAt:'2026-10-26T12:00:00Z',requested,scheduled:1,futureScheduled:1,cancelled:1,expired:0,open:1,adminCompleted:1,endedEarly:1,
   stages:[{key:'requested',label:'Requested',count:requested,denominator:requested,ratePercent:requested?100:null,missingPrerequisites:0,timestampCoverage:requested},{key:'accepted',label:'Accepted at least once',count:3,denominator:requested,ratePercent:75,missingPrerequisites:0,timestampCoverage:3},{key:'started',label:'Service started or progressed to completion',count:2,denominator:3,ratePercent:null,missingPrerequisites:1,timestampCoverage:1},{key:'completed',label:'Completed',count:2,denominator:2,ratePercent:100,missingPrerequisites:0,timestampCoverage:2}],durations:[{key:'request_accept',label:'Request to acceptance',samples:2,medianSeconds:null,p90Seconds:null}],settlement:{fare_applied:1,cash_recorded:1,unknown:2},warnings:['A synthetic historic ride is missing acceptance prerequisites.']};
  if(mode!=='legacy')data.quotes={organicViewed:6,booked:2,noRequestYet:4,accepted:1,completed:1,openLinkedQuotes:1,distinctLinkedRequests:3,deletedLinkedRequests:1,requestsWithoutObservedQuote:2,unknownSourceQuotes:1,missingClientVersionQuotes:2,legacyDestinationIntents:9,excludedSeededIntents:12,requestFiltersApplied:config.params.paymentMethod!=='all',bookingRatePercent:config.params.paymentMethod==='all'?33.33:null,clientSources:{rider_mobile:4,rider_web:2},notes:['Synthetic: later-period completion is included through its exact signed identity.']};
 }else if(config.url.endsWith('/history'))data={timeline:[],ratings:[]};
 else throw Error('Unexpected fixture read '+config.url);
 return {config,data,status:200,statusText:'OK',headers:{}};
};const client=new QueryClient({defaultOptions:{queries:{retry:false}}});createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'admin-fixture',role:'admin',adminRole:mode==='role'?'fleet_manager':'super_admin',accountContext:'admin'}}},h(AdminDialogProvider,null,h(MemoryRouter,null,h(RidesActivityPage))))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  cacheDir: path.join(temporary, 'vite'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'ride-funnel-fixture',
      configureServer(server) {
        server.middlewares.use(
          '/__funnel',
          async (req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(
              await server.transformIndexHtml(
                '/__funnel',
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
            b.textContent.trim() === text && !b.disabled,
        ),
      {},
      text,
    );
    await page.evaluate(
      (text) =>
        [...document.querySelectorAll('button')]
          .find(
            (b) =>
              b.textContent.trim() === text && !b.disabled,
          )
          .click(),
      text,
    );
  };
  const visit = async (mode) => {
    await page.goto(base + '__funnel?case=' + mode);
    await page.waitForFunction(() =>
      document.body.innerText.includes(
        'Unlinked activity counts.',
      ),
    );
  };
  const open = async (mode) => {
    await visit(mode);
    await click('Request funnel');
    await page.waitForSelector(
      '[aria-label="Ride request funnel"]',
    );
  };
  await visit('flow');
  assert.match(
    await page.$eval('body', (e) => e.innerText),
    /Requests \/ estimate observations/,
  );
  assert.match(
    await page.$eval('body', (e) => e.innerText),
    /200\.0%/,
  );
  assert.doesNotMatch(
    await page.$eval('body', (e) => e.innerText),
    /Conversion Rate/,
  );
  await click('Request funnel');
  await page.waitForSelector(
    '[aria-label="Ride request funnel"]',
  );
  assert.match(
    await page.$eval(
      '[aria-label="Quote viewing cohort"]',
      (e) => e.innerText,
    ),
    /Organic displayed quotes/,
  );
  await click('All payment methods');
  await click('Mobile Money');
  await page.waitForFunction(() =>
    document.body.innerText.includes(
      'Request outcomes filtered · booking rate unavailable',
    ),
  );
  assert.match(
    await page.$eval(
      '[aria-label="Quote viewing cohort"]',
      (e) => e.innerText,
    ),
    /Abandoned quotes cannot be assigned/,
  );
  await click('Accepted at least once');
  await page.waitForFunction(() =>
    window.requests.some((r) =>
      r.url.includes('funnelStage=accepted'),
    ),
  );
  const drill = await page.evaluate(() =>
    window.requests
      .filter((r) => r.url.includes('funnelStage=accepted'))
      .at(-1),
  );
  const params = new URLSearchParams(
    drill.url.split('?')[1],
  );
  assert.equal(params.get('status'), 'all');
  assert.equal(params.get('toExclusive'), 'true');
  assert.equal(params.get('schedule'), 'all');
  assert.match(
    await page.$eval(
      '[aria-label="Ride request funnel"]',
      (e) => e.innerText,
    ),
    /1 with missing or inconsistent prior-stage evidence/,
  );
  assert.match(
    await page.$eval(
      '[aria-label="Ride request funnel"]',
      (e) => e.innerText,
    ),
    /Unknown/,
  );
  await click('Custom');
  await page.waitForSelector('input[type="date"]');
  await page.$$eval('input[type="date"]', (fields) => {
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    ).set;
    setValue.call(fields[0], '2026-10-27');
    fields[0].dispatchEvent(
      new Event('input', { bubbles: true }),
    );
    setValue.call(fields[1], '2026-10-26');
    fields[1].dispatchEvent(
      new Event('input', { bubbles: true }),
    );
  });
  await page.waitForFunction(
    () =>
      !document.querySelector(
        '[aria-label="Ride request funnel"]',
      ),
  );
  const count = await page.evaluate(
    () =>
      window.requests.filter(
        (r) => r.url === '/admin/rides/funnel',
      ).length,
  );
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(resolve),
        ),
      ),
  );
  assert.equal(
    await page.evaluate(
      () =>
        window.requests.filter(
          (r) => r.url === '/admin/rides/funnel',
        ).length,
    ),
    count,
  );
  await visit('error');
  await click('Request funnel');
  await page.waitForFunction(() =>
    document.body.innerText.includes(
      'Retry request funnel',
    ),
  );
  await click('Retry request funnel');
  await page.waitForSelector(
    '[aria-label="Ride request funnel"]',
  );
  await visit('role');
  assert.equal(
    await page.$$eval('button', (bs) =>
      bs.some(
        (b) => b.textContent.trim() === 'Request funnel',
      ),
    ),
    false,
  );
  assert.equal(
    await page.evaluate(() =>
      window.requests.some(
        (r) => r.url === '/admin/rides/funnel',
      ),
    ),
    false,
  );
  await open('legacy');
  assert.match(
    await page.$eval('body', (e) => e.innerText),
    /Displayed-quote attribution is unavailable/,
  );
  for (const width of [1440, 1024, 768, 375])
    for (const dark of [false, true]) {
      await page.setViewport({ width, height: 900 });
      await open('flow');
      await page.evaluate(
        (dark) =>
          document.documentElement.classList.toggle(
            'dark',
            dark,
          ),
        dark,
      );
      assert.equal(
        await page.$eval(
          '[aria-label="Ride request funnel"]',
          (e) => e.scrollWidth <= e.clientWidth + 1,
        ),
        true,
        'Funnel section overflow at ' + width,
      );
      if (width === 1440 || width === 375)
        await page.screenshot({
          path: path.join(
            evidenceDirectory,
            'ride-funnel-' +
              width +
              '-' +
              (dark ? 'dark' : 'light') +
              '.png',
          ),
          fullPage: true,
        });
    }
  assert.deepEqual(errors, []);
  console.log(
    'Ride funnel browser fixture passed: preserved activity view, honest ratio, exact stage query, invalid-period suspension, retry, roles and responsive themes.',
  );
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
