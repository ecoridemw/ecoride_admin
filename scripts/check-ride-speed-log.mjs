// Render the real rides activity page with offline fixtures and open the speed log for in-progress,
// growing, empty and completed rides. Every request is answered locally; nothing leaves the browser.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-speed-log-'));

const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import RidesActivityPage from '/src/pages/rides/rides-activity-page.tsx';
import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;window.requests=[];
const now=new Date().toISOString();
const status=new URLSearchParams(location.search).get('status')||'in_progress';
window.ride={id:'ride-fixture',riderId:'rider-fixture',riderName:'Fixture Rider',driverId:'driver-fixture',driverName:'Fixture Driver',status,completionOutcome:null,rideType:'ecoride_fast',driverSelectionMode:'auto_match',dispatchOffers:[],pickupLabel:'Fixture Pickup',pickupAddress:'Pickup',destinationLabel:'Fixture Dropoff',destinationAddress:'Dropoff',fare:14440,actualFare:null,serviceFare:14440,driverEarnings:12996,paymentType:'cash',paymentStatus:'pending',walletReservationStatus:'none',outstandingBalanceAppliedAmount:0,originLatitude:-13.96,originLongitude:33.78,destinationLatitude:-13.95,destinationLongitude:33.77,requestedAt:now,acceptedAt:now,pickedUpAt:now,completedAt:null,createdAt:now,updatedAt:now,estimatedDistanceMeters:3800,etaMinutes:1,estimatedDurationSeconds:600,actualDistanceMeters:null,actualDurationSeconds:null,corporateUserId:null};
const point=(distanceMeters,avgSpeedKmh)=>({distanceMeters,avgSpeedKmh,maxSpeedKmh:avgSpeedKmh+4,minSpeedKmh:avgSpeedKmh-4,samples:5,lastSampleAt:now});
const stats=points=>points.length?{maxSpeedKmh:Math.max(...points.map(p=>p.avgSpeedKmh)),minSpeedKmh:Math.min(...points.map(p=>p.avgSpeedKmh)),averageSpeedKmh:32,currentSpeedKmh:30,sampleCount:points.length*5,rejectedSampleCount:0}:{maxSpeedKmh:null,minSpeedKmh:null,averageSpeedKmh:null,currentSpeedKmh:null,sampleCount:0,rejectedSampleCount:0};
window.speedLog=(points,extra={})=>({rideId:'ride-fixture',isLive:true,bucketMeters:100,axisMaxMeters:4000,points,stats:stats(points),distanceSource:points.length?'route_remaining':null,coverageHealthy:points.length?true:null,updatedAt:points.length?now:null,...extra});
window.point=point;
window.log=window.speedLog([point(100,24),point(200,31),point(300,36)]);
window.live=[{rideId:'ride-fixture',driverId:'driver-fixture',status:'in_progress',latitude:-13.955,longitude:33.775,heading:90,speed:9,timestamp:now,remainingDistanceMeters:3500,etaSeconds:420,etaUpdatedAt:now,travelledDistanceMeters:300,travelledDistanceHealthy:true,progressPercent:8,progressSource:'route_remaining',elapsedSeconds:60}];
api.defaults.adapter=async config=>{window.requests.push(config.url);let data={};
 if(config.url.startsWith('/admin/rides/activity?')){const params=new URLSearchParams(config.url.split('?')[1]);const matches=params.get('status')==='all'||params.get('status')===window.ride.status;data={items:matches?[{activityType:'ride',occurredAt:window.ride.requestedAt,ride:{...window.ride},estimate:null}]:[],metrics:{requestedRideCount:1,estimatedIntentCount:0,conversionRatePercent:100},totalCount:matches?1:0,page:Number(params.get('page')),pageSize:Number(params.get('pageSize')),totalPages:1};}
 else if(config.url.endsWith('/speed-log'))data=structuredClone(window.log);
 else if(config.url.startsWith('/admin/rides/live-locations'))data=structuredClone(window.live);
 else if(config.url.endsWith('/history'))data={timeline:[{
   id:'pickup-1',eventType:'ride_started',occurredAt:now,actorType:'driver',actorId:'driver-user',
   driverId:'driver-fixture',actorName:'Audit Driver',description:'Passenger picked up.',
 }],ratings:[]};
 return {data,status:200,statusText:'OK',headers:{},config};};
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});window.queryClient=client;
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'admin-fixture',role:'admin',adminRole:'super_admin',accountContext:'admin'}}},h(MemoryRouter,{initialEntries:['/']},h(RidesActivityPage)))));
</script></body></html>`;

const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  plugins: [react(), { name: 'ride-speed-log-fixture', configureServer(server) {
    server.middlewares.use('/__speed_log_check', async (req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(await server.transformIndexHtml('/__speed_log_check', html));
    });
  } }],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  resolve: { alias: { '@': path.join(root, 'src') } }, server: { host: '127.0.0.1', port: 0 },
});

let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin === new URL(base).origin) return request.continue();
    if (url.hostname.endsWith('.tile.openstreetmap.org')) {
      return request.respond({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' });
    }
    return request.abort();
  });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('ecoride_admin_token', 'fixture');
    localStorage.setItem('ecoride_admin_refresh_token', 'fixture-refresh');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3_600_000).toISOString());
  });
  await page.setViewport({ width: 1440, height: 1000 });

  const pageAlive = () => page.evaluate(() => document.querySelector('tbody tr') !== null);
  const action = async label => {
    await page.click('tbody tr .sticky-actions-cell button[aria-haspopup="menu"]');
    await page.waitForFunction(label => [...document.querySelectorAll('[role="menuitem"]')].some(item => item.textContent.trim() === label), { timeout: 5000 }, label);
    await page.evaluate(label => [...document.querySelectorAll('[role="menuitem"]')].find(item => item.textContent.trim() === label).click(), label);
  };
  const speedLogText = () => page.evaluate(() => {
    const heading = [...document.querySelectorAll('p')].find(el => el.textContent.startsWith('Speed Log'));
    return heading?.closest('.space-y-2')?.textContent ?? null;
  });
  const chartPoints = () => page.$$eval('.recharts-line-dot, .recharts-line-dots circle', dots => dots.length);
  const step = async (name, run) => {
    const before = errors.length;
    await run();
    assert.ok(await pageAlive(), `${name}: page is not blank`);
    assert.deepEqual(errors.slice(before), [], `${name}: no runtime errors`);
  };
  const open = async (status, log) => {
    await page.goto(base + '__speed_log_check?status=' + status);
    if (log) await page.evaluate(log => { window.log = log; }, log);
    await page.waitForSelector('tbody tr .sticky-actions-cell button[aria-haspopup="menu"]');
  };

  if (process.argv.includes('--timeline')) {
    for (const width of [1440, 390]) {
      await page.setViewport({ width, height: 900 });
      for (const status of ['in_progress', 'completed']) {
        await page.goto(base + '__speed_log_check?status=' + status);
        const selector = width === 390 ? '.admin-mobile-data-card .admin-mobile-stat-label' : 'tbody tr';
        await page.waitForSelector(selector, { visible: true });
        await page.click(selector);
        await page.waitForFunction(() => [...document.querySelectorAll('a[href="/drivers/driver-fixture"]')]
          .some(link => link.textContent === 'Audit Driver' && link.getClientRects().length), { timeout: 5000 });
        const text = await page.evaluate(() => document.body.innerText);
        assert.match(text, /Ride Audit Timeline/);
        assert.equal(text.includes('Ride Ratings'), status === 'completed');
        assert.equal(await page.evaluate(() => window.requests.filter(url => url.endsWith('/history')).length), 1);
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS: desktop and mobile details link the driver in the live timeline and reserve ratings for completed rides.');
  } else {
    await checkSpeedLog();
  }

  async function checkSpeedLog() {
  // In progress: open the speed log directly from the row actions.
  await step('in_progress direct', async () => {
    await open('in_progress');
    await action('View Speed Log');
    await page.waitForFunction(() => document.querySelectorAll('.recharts-line-dots circle').length >= 3, { timeout: 5000 });
    const text = await speedLogText();
    assert.ok(text.includes('Live'), 'Live pill');
    assert.ok(text.includes('36.0 km/h') || text.includes('36 km/h'), `Max speed shown: ${text}`);
  });

  // Details first (the row click expansion), then switch to the speed log and back. Covers live and
  // completed rides: the panel must keep the same hook order whichever view is shown.
  for (const status of ['in_progress', 'completed']) await step(`${status} details -> speed log -> details`, async () => {
    await open(status, status === 'completed' ? await page.evaluate(() => window.speedLog([window.point(100, 24), window.point(200, 31), window.point(300, 36)], { isLive: false })) : undefined);
    await page.click('tbody tr');
    await page.waitForFunction(() => [...document.querySelectorAll('p')].some(el => el.textContent === 'Ride ID'), { timeout: 5000 });
    await action('View Speed Log');
    await page.waitForFunction(() => document.querySelectorAll('.recharts-line-dots circle').length >= 3, { timeout: 5000 });
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('p')].some(el => el.textContent === 'Ride ID')), false, 'Speed log only');
    await action('View Details');
    await page.waitForFunction(() => [...document.querySelectorAll('p')].some(el => el.textContent === 'Ride ID'), { timeout: 5000 });
    await action('View Ride Log');
    await action('View Speed Log');
    await page.waitForFunction(() => document.querySelectorAll('.recharts-line-dots circle').length >= 3, { timeout: 5000 });
  });

  // In progress: the log grows while it is open (live refetch replaces the cached data).
  await step('in_progress growing', async () => {
    await open('in_progress');
    await action('View Speed Log');
    await page.waitForFunction(() => document.querySelectorAll('.recharts-line-dots circle').length === 3, { timeout: 5000 });
    await page.evaluate(() => {
      window.log = window.speedLog([100, 200, 300, 400, 500, 900].map((d, i) => window.point(d, 20 + i * 3)));
      return window.queryClient.invalidateQueries({ queryKey: ['adminRidesActivity', 'speedLog', 'ride-fixture'] });
    });
    await page.waitForFunction(() => document.querySelectorAll('.recharts-line-dots circle').length >= 6, { timeout: 5000 });
  });

  // In progress with no samples yet, then the first sample arrives.
  await step('in_progress empty -> first sample', async () => {
    await open('in_progress', await page.evaluate(() => window.speedLog([])));
    await action('View Speed Log');
    await page.waitForFunction(() => document.body.textContent.includes('No speed samples yet'), { timeout: 5000 });
    await page.evaluate(() => {
      window.log = window.speedLog([window.point(100, 18)]);
      return window.queryClient.invalidateQueries({ queryKey: ['adminRidesActivity', 'speedLog', 'ride-fixture'] });
    });
    await page.waitForFunction(() => document.querySelectorAll('.recharts-line-dots circle').length >= 1, { timeout: 5000 });
  });

  // Approaching (accepted) with only an approach phase recorded.
  await step('accepted approach only', async () => {
    await open('accepted');
    await page.evaluate(() => {
      window.log = window.speedLog([], { approach: { bucketMeters: 100, distanceMeters: 300, axisMaxMeters: 500, points: [window.point(100, 22), window.point(300, 28)], stats: { maxSpeedKmh: 28, minSpeedKmh: 22, averageSpeedKmh: 25, currentSpeedKmh: 27, sampleCount: 10, rejectedSampleCount: 0 } } });
    });
    await action('View Speed Log');
    await page.waitForFunction(() => document.querySelectorAll('.recharts-line-dots circle').length >= 2, { timeout: 5000 });
  });

  // Completed ride: the immutable audit copy.
  await step('completed', async () => {
    await open('completed', await page.evaluate(() => window.speedLog([window.point(100, 24), window.point(200, 31)], { isLive: false })));
    await action('View Speed Log');
    await page.waitForFunction(() => document.querySelectorAll('.recharts-line-dots circle').length >= 2, { timeout: 5000 });
    assert.equal((await speedLogText()).includes('Live'), false, 'No live pill after completion');
  });

  // Completed ride without a stored log.
  await step('completed empty', async () => {
    await open('completed', await page.evaluate(() => window.speedLog([], { isLive: false })));
    await action('View Speed Log');
    await page.waitForFunction(() => document.body.textContent.includes('No speed log is available for this ride.'), { timeout: 5000 });
  });

  assert.deepEqual(errors, []);
  console.log('PASS: speed log renders for in-progress (direct, after details, growing, empty then first sample), approach-only, completed and empty completed rides without blanking the page.');
  }
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
