// Synthetic local evidence only. All API requests are intercepted; no real provider or financial operation.
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  rm,
  writeFile,
} from 'node:fs/promises';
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
  path.join(tmpdir(), 'ecoride-payment-investigation-'),
);
const evidence = path.join(
  tmpdir(),
  'ecoride-payment-investigation-qa',
);
await mkdir(evidence, { recursive: true });
const html = `<html><body><div id="root" style="padding:20px"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import {MemoryRouter} from 'react-router-dom';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';import {AuthContext} from '/src/context/auth-context-state.ts';
import RidesActivityPage from '/src/pages/rides/rides-activity-page.tsx';import AllTransactionsPage from '/src/pages/finances/all-transactions-page.tsx';
import {PaymentInvestigationPanel} from '/src/components/payment-investigation-panel.tsx';import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement,params=new URLSearchParams(location.search);window.fixtureMode=params.get('case')||'different';window.fixtureRequests=[];
const ride={id:'ride-fixture',riderId:'rider-fixture',riderName:'Fixture Rider',driverId:'driver-fixture',driverName:'Fixture Driver',status:'completed',rideType:'ecoride_fast',paymentType:'mobile_money',paymentStatus:'completed',paymentId:'payment-fixture',requestedAt:'2026-10-25T08:00:00Z',createdAt:'2026-10-25T08:00:00Z',dropoffTime:'2026-10-25T09:00:00Z',fare:5000,actualFare:5000,dispatchOffers:[],adjustments:[]};
api.defaults.adapter=async config=>{
 const url=config.url.split('?')[0];window.fixtureRequests.push({url,method:config.method,params:config.params});if(config.method!=='get')throw new Error('Unexpected mutation');let data;
 if(url==='/admin/rides/activity')data={items:[{activityType:'ride',ride}],metrics:{requestedRideCount:1,estimatedIntentCount:2,conversionRatePercent:50},page:1,pageSize:100,totalPages:1,totalCount:1};
 else if(url==='/admin/finances/transactions')data={items:[{id:'payment:fixture',sourceType:'payment',direction:'in',inherentValue:'non_zero',intent:'ride_fare',status:'completed',fulfilmentStatus:'honoured',amount:5000,currency:'MWK',userName:'Fixture Rider',paymentId:ride.paymentId,rideId:ride.id,criticalityCaseId:'case-fixture',reference:'SYNTHETIC-REFERENCE',occurredAt:ride.createdAt,payoutGroupId:'payout-fixture',payoutGroupKind:'batch'}],summary:{walletTransactions:0,inwardTransactions:1,outwardTransactions:0,otherTransactions:0},page:1,pageSize:50,totalCount:1};
 else if(url.startsWith('/admin/payments/')&&url.endsWith('/investigation')){
  if(window.fixtureMode==='legacy')throw new Error('Investigation route unavailable on older API');
  const id=url.split('/')[3],topup=window.fixtureMode==='topup',credited=window.fixtureMode==='different'&&id==='payment-fixture';
  const attempt={paymentId:id,purpose:topup?'wallet_topup':credited?'ride_recovery_abandoned':'ride_fare',status:'completed',amount:5000,currency:'MWK',providerCode:'airtel',reference:'SYNTHETIC-REFERENCE',initiatedAt:'2026-10-25T08:01:00Z',completedAt:'2026-10-25T08:02:00Z',lastVerifiedAt:'2026-10-25T08:02:00Z',verifyAttempts:2,disposition:credited||topup?'credited_to_wallet':'applied_to_fare',appliedToFare:credited||topup?0:5000,walletCredited:credited||topup?5000:0,refundedToSource:0,pendingRefund:0,caseIds:[],warnings:[]};
  data={userId:'rider-fixture',rideId:topup?null:ride.id,generatedAt:'2026-10-25T08:05:00Z',page:1,pageSize:1,totalAttempts:1,attempts:[attempt],events:[{source:'payment',sourceId:id,paymentId:id,action:'collection_recorded',occurredAt:'2026-10-25T08:02:00Z',amount:5000,currency:'MWK',status:'completed',isMirror:false}],warnings:[]};
 }else if(url.startsWith('/admin/rides/')&&url.endsWith('/payment-investigation')){
  data={userId:'rider-fixture',rideId:ride.id,generatedAt:'2026-10-25T08:05:00Z',page:1,pageSize:25,totalAttempts:2,attempts:[{paymentId:'payment-fixture',purpose:'ride_recovery_abandoned',disposition:'credited_to_wallet'},{paymentId:'new-payment',purpose:'ride_fare',disposition:'applied_to_fare'}],events:[],warnings:[]};
 }else if(url==='/admin/wallets/audit/rider-fixture'){
  data={userId:'rider-fixture',walletHandle:'SYNTHETIC-WALLET',name:'Fixture Rider',isActive:true,rideHubBalance:5000,rideHubAvailableBalance:5000,rideHubReservedBalance:0,referralBalance:0,referralReservedBalance:0,restrictedCreditBalance:0,restrictedCreditReservedBalance:0,totalDisplayedBalance:5000,latestLedgerBalance:5000,reconciliationVariance:0,isReconciled:true,breakdown:{topUps:0,p2pSent:0,p2pReceived:0,rideSpend:0,refunds:5000,withdrawals:0},transactions:[{id:'ledger-fixture',type:'refund',amount:5000,balanceAfter:5000,currency:'MWK',description:'Synthetic late charge credit',paymentId:'payment-fixture',rideId:ride.id,createdAt:'2026-10-25T08:04:00Z'}],page:1,pageSize:25,totalPages:1,totalTransactions:1};
 }else if(url.startsWith('/payments/')){
  const mode=window.fixtureMode;if(mode==='error')throw new Error('Synthetic unavailable response');
  const id=url.split('/').at(-1);data={paymentId:mode==='mismatch'?'wrong-payment':id,rideId:mode==='topup'?'00000000-0000-0000-0000-000000000000':ride.id,status:mode==='pending'?'processing':'completed',paymentType:'mobile_money',providerCode:'airtel',paymentMethod:'mobile_money',amount:mode==='zero'?0:5000,currency:'MWK',initiatedAt:'2026-10-25T08:01:00Z',completedAt:mode==='pending'?null:'2026-10-25T08:02:00Z',confirmationExpiresAtUtc:'2026-10-25T08:03:30Z',recovery:mode==='legacy'||mode==='topup'?null:{id:'recovery-fixture',state:'resolved',revision:2,paymentId:mode==='different'?'new-payment':id}};
  if(mode==='legacy'){delete data.providerCode;delete data.initiatedAt;delete data.confirmationExpiresAtUtc;}
 }else throw new Error('Unexpected fixture read '+url);
 return {data,status:200,statusText:'OK',headers:{},config};
};
function Harness(){const [open,setOpen]=React.useState(false);return h(React.Fragment,null,h('button',{id:'launch',onClick:()=>setOpen(true)},'Open payment'),open&&h(PaymentInvestigationPanel,{paymentId:'payment-fixture',rideId:params.get('case')==='topup'?undefined:ride.id,onClose:()=>setOpen(false)}));}
const user={id:'admin-fixture',role:'admin',accountContext:'admin',adminRole:params.get('role')==='corporate'?'corporate_admin':'super_admin'};
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(MemoryRouter,null,h(AuthContext.Provider,{value:{user,isAuthenticated:true,isLoading:false}},h(AdminDialogProvider,null,params.get('view')==='rides'?h(RidesActivityPage):params.get('view')==='transactions'?h(AllTransactionsPage):h(Harness))))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  envDir: temporary,
  cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  define: {
    'import.meta.env.VITE_API_URL': JSON.stringify('/api'),
  },
  plugins: [
    react(),
    {
      name: 'payment-investigation-fixture',
      configureServer(server) {
        server.middlewares.use(
          '/__payment_investigation',
          async (req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(
              await server.transformIndexHtml(
                '/__payment_investigation',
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
let page;
const errors = [];
const observations = [];
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  page = await browser.newPage();
  page.on('pageerror', (error) =>
    errors.push(error.message),
  );
  await page.setRequestInterception(true);
  page.on('request', (request) =>
    new URL(request.url()).origin === new URL(base).origin
      ? request.continue()
      : request.abort(),
  );
  await page.emulateMediaFeatures([
    { name: 'prefers-reduced-motion', value: 'reduce' },
  ]);
  const clickText = async (text) => {
    await page.waitForFunction(
      (text) =>
        [...document.querySelectorAll('button')].some(
          (button) =>
            button.textContent.trim() === text &&
            button.getClientRects().length &&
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
              button.getClientRects().length &&
              !button.disabled,
          )
          .click(),
      text,
    );
  };
  const visit = async (query) => {
    await page.goto(
      `${base}__payment_investigation?${query}`,
    );
    await page.waitForFunction(
      () => typeof window.fixtureMode === 'string',
    );
  };
  const openHarness = async (query) => {
    await visit(query);
    await page.click('#launch');
    await page.waitForSelector('[role="dialog"]');
  };
  for (const view of ['rides', 'transactions']) {
    await visit(`view=${view}`);
    await page.waitForSelector(
      '[aria-label="More actions"]',
    );
    await page.click('[aria-label="More actions"]');
    if (view === 'transactions')
      assert.ok(
        await page.evaluate(() =>
          document.body.innerText.includes(
            'View Driver Payouts',
          ),
        ),
      );
    await clickText('Investigate payment');
    await page.waitForFunction(() =>
      document
        .querySelector('[role="dialog"]')
        ?.innerText.includes('different payment attempt'),
    );
    await page.waitForFunction(() =>
      document
        .querySelector('[aria-label="Settlement evidence"]')
        ?.innerText.toLowerCase()
        .includes('credited to wallet'),
    );
    assert.ok(
      await page.evaluate(() =>
        document
          .querySelector('[role="dialog"]')
          .innerText.includes('Airtel'),
      ),
    );
    assert.ok(
      await page.evaluate(() =>
        document
          .querySelector('[role="dialog"]')
          .innerText.includes('25-10-2026'),
      ),
    );
    assert.ok(
      await page.evaluate(() =>
        window.fixtureRequests.every(
          (request) => request.method === 'get',
        ),
      ),
    );
    await clickText('View wallet ledger');
    await page.waitForFunction(
      () =>
        document.querySelectorAll('[role="dialog"]')
          .length === 2 &&
        document.body.innerText.includes(
          'SYNTHETIC-WALLET',
        ),
    );
    assert.ok(
      await page.evaluate(() =>
        window.fixtureRequests.some(
          (request) =>
            request.url.includes('/wallets/audit/') &&
            request.params?.paymentId === 'payment-fixture',
        ),
      ),
    );
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () =>
        document.querySelectorAll('[role="dialog"]')
          .length === 1,
    );
    await clickText('Show all ride payment attempts');
    await clickText('new-payment');
    await page.waitForFunction(() =>
      document
        .querySelector('[aria-label="Settlement evidence"]')
        ?.innerText.toLowerCase()
        .includes('applied to fare'),
    );
    assert.equal(
      await page.evaluate(() =>
        document
          .querySelector('[role="dialog"]')
          .innerText.includes('different payment attempt'),
      ),
      false,
    );
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () => !document.querySelector('[role="dialog"]'),
    );
    assert.equal(
      await page.evaluate(() =>
        document.activeElement.getAttribute('aria-label'),
      ),
      'More actions',
    );
    observations.push({
      surface: view,
      state:
        'entry, separate recovery, GET only, Escape/focus',
      result: 'pass',
    });
  }
  for (const mode of [
    'pending',
    'zero',
    'topup',
    'legacy',
    'mismatch',
    'error',
  ]) {
    await openHarness(`case=${mode}`);
    const expected = {
      pending: 'Processing',
      zero: 'MWK',
      topup: 'No associated ride',
      legacy: 'No recovery information',
      mismatch: 'does not match',
      error: 'could not be loaded',
    }[mode];
    await page.waitForFunction(
      (expected) =>
        document
          .querySelector('[role="dialog"]')
          ?.innerText.includes(expected),
      {},
      expected,
    );
    if (mode === 'zero')
      assert.match(
        await page.$eval(
          '[role="dialog"]',
          (element) => element.innerText,
        ),
        /MWK\s*0/,
      );
    if (mode === 'topup')
      assert.equal(
        await page.$(
          '[role="dialog"] a[href*="rides-activity"]',
        ),
        null,
      );
    if (mode === 'mismatch')
      assert.equal(
        await page.$(
          '[aria-label="Selected payment attempt"]',
        ),
        null,
      );
    if (mode === 'error') {
      await page.evaluate(() => {
        window.fixtureMode = 'pending';
      });
      await clickText('Retry');
      await page.waitForFunction(() =>
        document
          .querySelector('[role="dialog"]')
          ?.innerText.includes('Processing'),
      );
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () => !document.querySelector('[role="dialog"]'),
    );
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      'launch',
    );
    observations.push({
      surface: 'panel',
      state: mode,
      result: 'pass',
    });
  }
  await openHarness('role=corporate');
  await page.waitForFunction(() =>
    document.body.innerText.includes(
      'Platform administrator access is required',
    ),
  );
  assert.equal(
    await page.evaluate(
      () => window.fixtureRequests.length,
    ),
    0,
  );
  for (const view of ['rides', 'transactions']) {
    await visit(`view=${view}&role=corporate`);
    await page.waitForSelector(
      '[aria-label="More actions"]',
    );
    await page.click('[aria-label="More actions"]');
    assert.equal(
      await page.evaluate(() =>
        document.body.innerText.includes(
          'Investigate payment',
        ),
      ),
      false,
    );
  }
  observations.push({
    surface: 'panel and entries',
    state: 'corporate access denied; no payment GET',
    result: 'pass',
  });
  for (const width of [1440, 1024, 768, 375])
    for (const dark of [false, true]) {
      await page.setViewport({ width, height: 900 });
      await openHarness('case=different');
      await page.waitForSelector(
        '[aria-label="Selected payment attempt"]',
      );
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
            innerWidth,
        ),
      );
      for (let index = 0; index < 8; index++) {
        await page.keyboard.press('Tab');
        assert.ok(
          await page.evaluate(() =>
            Boolean(
              document.activeElement.closest(
                '.admin-side-panel',
              ),
            ),
          ),
        );
      }
      await page.evaluate(
        () =>
          (document.querySelector(
            '.admin-side-panel .overflow-y-auto',
          ).scrollTop = 0),
      );
      await page.screenshot({
        path: path.join(
          evidence,
          `${width}-${dark ? 'dark' : 'light'}.png`,
        ),
      });
      observations.push({
        surface: 'panel',
        width,
        theme: dark ? 'dark' : 'light',
        state: 'layout, focus, reduced motion',
        result: 'pass',
      });
    }
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(evidence, 'results.json'),
    JSON.stringify(
      { synthetic: true, observations },
      null,
      2,
    ),
  );
  console.log(
    `PASS: payment investigation entries, attempt identity, recovery separation, zero/top-up/legacy/error states, retry, role guards, GET-only reads and responsive focus. Evidence: ${evidence}`,
  );
} catch (error) {
  if (page)
    console.error('Synthetic fixture diagnostics:', {
      errors,
      body: await page.evaluate(() =>
        document.body.innerText.slice(0, 2500),
      ),
      requests: await page.evaluate(
        () => window.fixtureRequests,
      ),
    });
  throw error;
} finally {
  await browser?.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
