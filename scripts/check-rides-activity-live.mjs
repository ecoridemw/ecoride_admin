// Exercise the real page, query cache and SignalR controller using a local hub.
// HTTP fixtures replace the API; no production API or provider is contacted.
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
import WebSocket from 'ws';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-rides-live-'));
const source = await readFile(path.join(root, 'src/pages/rides/rides-activity-page.tsx'), 'utf8');
const syntax = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const helper = syntax.statements.find(node => ts.isFunctionDeclaration(node) && node.name.text === 'getCompletionOutcome');
assert.ok(helper);
const helperCode = ts.transpileModule(helper.getText(syntax), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const resolveOutcome = new Function(`${helperCode};return getCompletionOutcome;`)();
for (const status of ['requested', 'scheduled', 'matching', 'accepted', 'driver_arriving', 'driver_arrived', 'in_progress', 'cancelled', 'awaiting_payment', 'awaiting_additional_payment']) {
  assert.equal(resolveOutcome({ status, completionOutcome: 'completed' }), null);
}
assert.equal(resolveOutcome({ status: 'in_progress', completionOutcome: 'ended_early' }), null);
assert.equal(resolveOutcome({ status: 'completed', completionOutcome: null }), 'completed');
assert.equal(resolveOutcome({ status: 'COMPLETED', completionOutcome: 'ENDED_EARLY' }), 'ended_early');
assert.equal(resolveOutcome({ status: 'AWAITING_PAYMENT', completionOutcome: 'ENDED_EARLY' }), 'ended_early');

const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {SignalRProvider,useSignalR} from '/src/context/signal-r-context.tsx';
import RidesActivityPage from '/src/pages/rides/rides-activity-page.tsx';
import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;window.requests=[];window.instance=crypto.randomUUID();
const scope=new URLSearchParams(location.search).get('scope')||'normal';
window.payment={paymentId:'payment-fixture',rideId:'ride-fixture',paymentType:'mobile_money',status:'completed',amount:12146,currency:'MWK',completedAt:'2026-10-05T11:42:00Z'};
window.ride={id:'ride-fixture',riderId:'rider-fixture',riderName:'Fixture Rider',driverId:'driver-fixture',driverName:'Fixture Driver',status:'accepted',completionOutcome:'completed',rideType:'ecoride_fast',driverSelectionMode:'auto_match',dispatchOffers:[],pickupLabel:'Fixture Pickup',pickupAddress:'Pickup',destinationLabel:'Fixture Dropoff',destinationAddress:'Dropoff',fare:14440,actualFare:14440,serviceFare:14440,driverEarnings:12996,paymentType:'cash',paymentStatus:'pending',walletReservationStatus:'none',outstandingBalanceAppliedAmount:0,originLatitude:-13.96,originLongitude:33.78,destinationLatitude:-13.95,destinationLongitude:33.77,requestedAt:new Date().toISOString(),acceptedAt:new Date().toISOString(),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),estimatedDistanceMeters:3800,etaMinutes:1,estimatedDurationSeconds:60,corporateUserId:scope==='corporate'?'corporate-fixture':null};
api.defaults.adapter=async config=>{window.requests.push(config.url);let data={};
 if(config.url.startsWith('/admin/rides/activity?')){const params=new URLSearchParams(config.url.split('?')[1]);const matches=params.get('status')==='all'||params.get('status')===window.ride.status;const totalCount=matches?(window.totalCount??1):0;data={items:matches?[{activityType:'ride',occurredAt:window.ride.requestedAt,ride:{...window.ride},estimate:null}]:[],metrics:{requestedRideCount:1,estimatedIntentCount:0,conversionRatePercent:100},totalCount,page:Number(params.get('page')),pageSize:Number(params.get('pageSize')),totalPages:Math.max(1,Math.ceil(totalCount/Number(params.get('pageSize'))))};}
 else if(config.url.endsWith('/history'))data={timeline:[],ratings:[]};
 else if(config.url.startsWith('/admin/rides/live-locations'))data=[];
 else if(config.url.startsWith('/payments/'))data={...window.payment};
 return {data,status:200,statusText:'OK',headers:{},config};};
function Connection(){const{isConnected}=useSignalR();return h('output',{id:'hub-state'},String(isConnected));}
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'admin-fixture',role:'admin',adminRole:'super_admin',accountContext:'admin'}}},h(MemoryRouter,{initialEntries:['/?scope='+scope]},h(SignalRProvider,null,h(Connection),h(RidesActivityPage))))));
</script></body></html>`;
const hub = new WebSocket.Server({ noServer: true });
const sockets = new Set();
hub.on('connection', socket => {
  sockets.add(socket);
  socket.on('close', () => sockets.delete(socket));
  socket.on('message', bytes => {
    for (const part of bytes.toString().split('\x1e').filter(Boolean)) {
      const message = JSON.parse(part);
      if (message.protocol) socket.send('{}\x1e');
      else if (message.type === 1 && message.target === 'JoinAdminRoom') {
        socket.send(JSON.stringify({ type: 3, invocationId: message.invocationId }) + '\x1e');
      }
    }
  });
});
const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  plugins: [react(), { name: 'ride-live-fixture', configureServer(server) {
    server.middlewares.use('/__rides_check', async (req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(await server.transformIndexHtml('/__rides_check', html));
    });
    server.middlewares.use('/hubs/admin/negotiate', (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ negotiateVersion: 1, connectionId: 'fixture', connectionToken: 'fixture', availableTransports: [{ transport: 'WebSockets', transferFormats: ['Text'] }] }));
    });
    server.httpServer.on('upgrade', (request, socket, head) => {
      if (request.url.startsWith('/hubs/admin')) hub.handleUpgrade(request, socket, head, ws => hub.emit('connection', ws, request));
    });
  } }],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  resolve: { alias: { '@': path.join(root, 'src') } }, server: { host: '127.0.0.1', port: 0 },
});
const publish = () => {
  assert.ok(sockets.size, 'Fixture hub is connected');
  for (const socket of sockets) socket.send(JSON.stringify({ type: 1, target: 'AdminDataChanged', arguments: [{ domain: 'rides', entityId: 'ride-fixture' }] }) + '\x1e');
};
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', request => new URL(request.url()).origin === new URL(base).origin ? request.continue() : request.abort());
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('ecoride_admin_token', 'fixture');
    localStorage.setItem('ecoride_admin_refresh_token', 'fixture-refresh');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3_600_000).toISOString());
  });
  await page.setViewport({ width: 1440, height: 1000 });
  await page.emulateTimezone('Africa/Blantyre');
  const badge = () => page.$eval('tbody tr .status-pill', el => el.textContent.trim());
  const outcome = () => page.$$eval('p', elements => elements.find(el => el.textContent === 'Completion Outcome')?.nextElementSibling.textContent.trim());
  const detail = label => page.$$eval('p', (elements, label) => elements.find(el => el.textContent === label)?.nextElementSibling.textContent.trim(), label);
  for (const scope of ['normal', 'corporate']) {
    await page.goto(base + '__rides_check?scope=' + scope);
    await page.waitForFunction(() => document.querySelector('#hub-state')?.textContent === 'true' && document.querySelector('tbody tr .status-pill')?.textContent === 'Accepted');
    await page.click('tbody tr');
    assert.equal(await outcome(), '—');
    const instance = await page.evaluate(() => window.instance);
    for (const [status, label, completionOutcome, expected] of [
      ['driver_arrived', 'Driver Arrived', 'completed', '—'],
      ['in_progress', 'In Progress', 'completed', '—'],
      ['awaiting_payment', 'Ended Early', 'ended_early', 'Ended Early'],
      ['completed', 'Completed', 'completed', 'Completed'],
      ['cancelled', 'Cancelled', 'completed', '—'],
    ]) {
      const before = await page.evaluate(() => window.requests.filter(url => url.startsWith('/admin/rides/activity?')).length);
      await page.evaluate((status, completionOutcome) => { Object.assign(window.ride, { status, completionOutcome }); }, status, completionOutcome);
      publish();
      // Faster than the 15-second polling fallback: the hub event must refetch.
      await page.waitForFunction(label => document.querySelector('tbody tr .status-pill')?.textContent.trim() === label, { timeout: 5000 }, label);
      assert.equal(await badge(), label);
      assert.equal(await outcome(), expected, 'Expanded identity updates without collapsing');
      assert.equal(await page.evaluate(() => window.instance), instance, 'No page reload');
      const after = await page.evaluate(() => window.requests.filter(url => url.startsWith('/admin/rides/activity?')).length);
      assert.ok(after >= before + 2, 'Both the table and period metrics refetch');
    }
    assert.equal(await detail('Payment Time'), undefined, 'Cash has no mobile money fields');
    assert.equal(await detail('Paid Amount'), undefined);
    assert.equal(await page.evaluate(() => window.requests.filter(url => url.startsWith('/payments/')).length), 0, 'Cash does not fetch payment details');
    assert.equal(await detail('Referral Balance Used'), undefined, 'Wallet credit uses the wallet label');
    for (const [funding, label] of [
      [{ referralBalanceUsed: 0 }, 'Cash'],
      [{ referralBalanceUsed: 9780 }, 'Cash + Wallet'],
      [{ referralBalanceUsed: 9780, rideHubBalanceReservedAmount: 9780 }, 'Cash + Wallet'],
      [{ referralBalanceUsed: 28025, actualFare: 0 }, 'Wallet'],
      [{ referralBalanceUsed: 9780, promoDiscount: 18245, actualFare: 0 }, 'Wallet'],
      [{ promoDiscount: 9780 }, 'Cash'],
      [{ paymentType: 'wallet' }, 'Wallet'],
      [{ paymentType: 'mobile_money' }, 'Mobile Money'],
      [{ corporateUserId: 'corporate-fixture', referralBalanceUsed: 28025, actualFare: 0 }, 'Corporate'],
    ]) {
      await page.evaluate(funding => Object.assign(window.ride, {
        paymentType: 'cash', corporateUserId: null, actualFare: 18245, fare: 18245,
        serviceFare: 28025, referralBalanceUsed: 0, rideHubBalanceReservedAmount: 0,
        promoDiscount: 0, paymentId: null, ...funding,
      }), funding);
      publish();
      await page.waitForFunction(({ label, wallet }) =>
        [...document.querySelectorAll('p')].find(el => el.textContent === 'Payment Type')?.nextElementSibling.textContent === label &&
        [...document.querySelectorAll('tbody tr .status-pill')].some(el => el.textContent.trim() === label) &&
        Number([...document.querySelectorAll('p')].find(el => el.textContent === 'Wallet Balance Used')?.nextElementSibling.textContent.replace(/[^\d]/g, '')) === wallet,
      { timeout: 5000 }, { label, wallet: funding.referralBalanceUsed ?? 0 });
      assert.equal(await detail('Payment Type'), label, 'Expanded details and table share the funding label');
      if (funding.referralBalanceUsed === 9780) {
        assert.ok((await detail('Wallet Balance Used')).includes('9,780'), 'RideHub is not counted twice as wallet used');
      }
    }
    await page.evaluate(() => Object.assign(window.ride, {
      paymentType: 'mobile_money', paymentId: 'payment-fixture', paymentStatus: 'completed',
      status: 'completed', actualCashCollected: 0, fareCollected: 99999,
      corporateUserId: null, referralBalanceUsed: 0, actualFare: 12146,
    }));
    publish();
    await page.waitForFunction(() => [...document.querySelectorAll('p')].find(el => el.textContent === 'Paid Amount')?.nextElementSibling.textContent.includes('12,146'), { timeout: 5000 });
    assert.equal(await detail('Payment Time'), '05-10-2026, 13:42:00');
    assert.equal(await detail('Fare Collected'), undefined);
    assert.equal(await page.$$eval('p', elements => {
      const index = elements.findIndex(el => el.textContent === 'Payment Status');
      return elements[index + 1]?.textContent;
    }), 'Payment Time', 'Payment time follows payment status');
    for (const payment of [
      { status: 'processing', completedAt: null },
      { status: 'completed', rideId: 'another-ride' },
      { status: 'completed', rideId: 'ride-fixture', paymentId: 'another-payment' },
    ]) {
      await page.evaluate(payment => Object.assign(window.payment, payment), payment);
      publish();
      await page.waitForFunction(() => [...document.querySelectorAll('p')].find(el => el.textContent === 'Paid Amount')?.nextElementSibling.textContent === '—', { timeout: 5000 });
      assert.equal(await detail('Payment Time'), '—', 'Unconfirmed or mismatched payment never shows a paid time');
    }
    await page.evaluate(() => Object.assign(window.payment, {
      paymentId: 'payment-fixture', rideId: 'ride-fixture', status: 'completed',
      completedAt: '2026-10-05T11:43:00Z', amount: 12300,
    }));
    publish();
    await page.waitForFunction(() => [...document.querySelectorAll('p')].find(el => el.textContent === 'Paid Amount')?.nextElementSibling.textContent.includes('12,300'), { timeout: 5000 });
    assert.equal(await detail('Payment Time'), '05-10-2026, 13:43:00', 'Completed payment updates through SignalR invalidation');
    await page.evaluate(() => Object.assign(window.ride, { paymentType: 'cash', paymentId: null }));
    publish();
    await page.waitForFunction(() => [...document.querySelectorAll('p')].some(el => el.textContent === 'Fare Collected'), { timeout: 5000 });
    assert.ok((await detail('Fare Collected')).includes('99,999'), 'Cash retains the existing ride fare collected');
    assert.equal(await detail('Payment Time'), undefined);

    // Zero-stop ride keeps Route clean without Stop 1..N items and renders '—' for Stops Surcharge
    assert.equal(await detail('Stops'), undefined);
    assert.equal(await detail('Stop Progress Updated'), undefined);
    assert.equal(await detail('Stop 1 Label'), undefined);
    assert.equal(await detail('Stops Surcharge'), '—');

    // Ride with stops (in_progress): Route renders summary, progress timestamp, ordered stops, and recorded surcharge
    await page.evaluate(() => Object.assign(window.ride, {
      status: 'in_progress',
      completedStopCount: 1,
      stopProgressUpdatedAt: '2026-10-05T11:40:00Z',
      stopsSurcharge: 2455,
      stops: [
        { order: 2, latitude: -13.956, longitude: 33.776, name: null, poiNameCity: 'City Centre, Lilongwe', address: null, isCompleted: false },
        { order: 1, latitude: -13.958, longitude: 33.778, name: 'Gateway Mall', poiNameCity: 'Lilongwe', address: 'M1 Road', isCompleted: true },
      ],
    }));
    publish();
    await page.waitForFunction(() => [...document.querySelectorAll('p')].find(el => el.textContent === 'Stops')?.nextElementSibling.textContent === '2 stops (1 completed)', { timeout: 5000 });
    assert.equal(await detail('Stop Progress Updated'), '05-10-2026, 13:40:00');
    assert.equal(await detail('Stop 1 Label'), 'Gateway Mall');
    assert.equal(await detail('Stop 1 Address'), 'M1 Road');
    assert.equal(await detail('Stop 1 Status'), 'Completed');
    assert.equal(await detail('Stop 2 Label'), 'City Centre, Lilongwe');
    assert.equal(await detail('Stop 2 Address'), '—');
    assert.equal(await detail('Stop 2 Status'), 'Pending');
    assert.ok((await detail('Stops Surcharge')).includes('2,455'));
    const routeOrder = await page.$$eval('p', elements => {
      const labels = elements.map(el => el.textContent);
      return [
        'Pickup Coordinates',
        'Stops',
        'Stop Progress Updated',
        'Stop 1 Label',
        'Stop 1 Status',
        'Stop 2 Label',
        'Stop 2 Status',
        'Destination Label',
      ].map(label => labels.indexOf(label));
    });
    assert.ok(routeOrder.every((idx, i) => idx !== -1 && (i === 0 || idx > routeOrder[i - 1])), 'Stops appear in physical trip order between Pickup Coordinates and Destination Label');

    // Completed/legacy ride: clamped completedStopCount, incomplete stop shows 'Not completed', null stopsSurcharge shows 'Not recorded'
    await page.evaluate(() => Object.assign(window.ride, {
      status: 'completed',
      completedStopCount: 99,
      stopProgressUpdatedAt: null,
      stopsSurcharge: null,
    }));
    publish();
    await page.waitForFunction(() => [...document.querySelectorAll('p')].find(el => el.textContent === 'Stop 2 Status')?.nextElementSibling.textContent === 'Not completed', { timeout: 5000 });
    assert.equal(await detail('Stops'), '2 stops (2 completed)');
    assert.equal(await detail('Stop Progress Updated'), undefined);
    assert.equal(await detail('Stops Surcharge'), 'Not recorded');

    // Reset back to zero-stop ride
    await page.evaluate(() => Object.assign(window.ride, {
      status: 'cancelled',
      completedStopCount: undefined,
      stopProgressUpdatedAt: null,
      stopsSurcharge: null,
      stops: [],
    }));
    publish();
    await page.waitForFunction(() => ![...document.querySelectorAll('p')].some(el => el.textContent === 'Stops'), { timeout: 5000 });
    assert.equal(await detail('Stops Surcharge'), '—');

    await page.evaluate(() => { window.totalCount = 250; });
    publish();
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Next' && !button.disabled));
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Next').click());
    await page.waitForFunction(() => window.requests.some(url => url.includes('page=2') && url.includes('pageSize=100')));
    await page.click('tbody tr');
    const select = async (control, label) => {
      await page.click('button[aria-label="' + control + '"]');
      await page.evaluate(label => {
        const option = [...document.querySelectorAll('[role="listbox"] button')].find(button => button.querySelector('span')?.textContent.trim() === label);
        assertOption(option, label);
        function assertOption(option, label) { if (!option) throw new Error('Missing option: ' + label); }
        option.click();
      }, label);
    };
    await select('Filter by payment method', 'Cash + Wallet');
    await page.waitForFunction(() => window.requests.some(url => url.includes('page=1') && url.includes('paymentMethod=cash_wallet')));
    assert.equal(await detail('Ride ID'), undefined, 'Changing filters collapses details and resets page');
    await page.click('button[aria-label="Filter by city"]');
    assert.equal(await page.$$eval('[role="listbox"] button', options => options.length), 53, 'All 52 supplied cities plus All cities');
    assert.ok(await page.$$eval('[role="listbox"] button', options => options.some(option => option.textContent.includes('Northern Region')) && options.some(option => option.textContent.includes('Central Region')) && options.some(option => option.textContent.includes('Southern Region'))));
    await page.evaluate(() => [...document.querySelectorAll('[role="listbox"] button')].find(button => button.querySelector('span')?.textContent === 'Lilongwe').click());
    await page.waitForFunction(() => window.requests.some(url => url.includes('paymentMethod=cash_wallet') && url.includes('city=Lilongwe') && url.includes('cityAddress=pickup')));
    await select('City address to match', 'City in destination / drop-off');
    await page.waitForFunction(() => window.requests.some(url => url.includes('city=Lilongwe') && url.includes('cityAddress=destination')));
    await select('City address to match', 'City in either address');
    await page.waitForFunction(() => window.requests.some(url => url.includes('city=Lilongwe') && url.includes('cityAddress=either')));
    const filtered = await page.evaluate(() => window.requests.filter(url => url.includes('city=') || url.includes('paymentMethod=')));
    assert.ok(filtered.every(url => new URLSearchParams(url.split('?')[1]).get('pageSize') === '100'), 'Period totals are not narrowed by table filters');
    await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Reset').click());
    await page.waitForFunction(() => document.querySelector('button[aria-label="Filter by payment method"]')?.textContent.includes('All payment methods') && document.querySelector('button[aria-label="Filter by city"]')?.textContent.includes('All cities'));
    assert.ok(await page.$eval('button[aria-label="City address to match"]', button => button.disabled && button.textContent.includes('City in pickup')), 'Reset clears city and restores pickup default');
    await page.setViewport({ width: 768, height: 1000 });
    assert.ok(await page.$eval('button[aria-label="Filter by city"]', button => button.getBoundingClientRect().right <= innerWidth), 'Selectors stay visible at tablet width');
    await page.setViewport({ width: 1440, height: 1000 });
  }
  assert.deepEqual(errors, []);
  console.log('PASS: live ride/payment details; payment/city/address selectors send combined server filters, reset paging/details and preserve period totals in normal/corporate scopes; all 52 cities and tablet layout.');
} finally {
  if (browser) await browser.close();
  for (const socket of sockets) socket.terminate();
  hub.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
