// Live distance delta in the rides table. Renders the real rides activity page with offline fixtures,
// polls live travelled distance and checks the delta counts to each value. Nothing leaves the browser.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-live-distance-'));
const shots = process.env.LIVE_DISTANCE_SHOTS;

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
window.ride={id:'ride-fixture',riderId:'rider-fixture',riderName:'Fixture Rider',driverId:'driver-fixture',driverName:'Fixture Driver',status,completionOutcome:null,rideType:'ecoride_fast',driverSelectionMode:'auto_match',dispatchOffers:[],pickupLabel:'Fixture Pickup',pickupAddress:'Pickup',destinationLabel:'Fixture Dropoff',destinationAddress:'Dropoff',fare:14440,actualFare:null,serviceFare:14440,driverEarnings:12996,paymentType:'cash',paymentStatus:'pending',walletReservationStatus:'none',outstandingBalanceAppliedAmount:0,originLatitude:-13.96,originLongitude:33.78,destinationLatitude:-13.95,destinationLongitude:33.77,requestedAt:now,acceptedAt:now,pickupTime:now,completedAt:null,createdAt:now,updatedAt:now,estimatedDistanceMeters:Number(new URLSearchParams(location.search).get('estimate')||4100),etaMinutes:1,estimatedDurationSeconds:600,actualDistanceMeters:status==='completed'?4300:null,actualDurationSeconds:null,corporateUserId:null};
const point=(distanceMeters,avgSpeedKmh)=>({distanceMeters,avgSpeedKmh,maxSpeedKmh:avgSpeedKmh+4,minSpeedKmh:avgSpeedKmh-4,samples:5,lastSampleAt:now});
const stats=points=>points.length?{maxSpeedKmh:Math.max(...points.map(p=>p.avgSpeedKmh)),minSpeedKmh:Math.min(...points.map(p=>p.avgSpeedKmh)),averageSpeedKmh:32,currentSpeedKmh:30,sampleCount:points.length*5,rejectedSampleCount:0}:{maxSpeedKmh:null,minSpeedKmh:null,averageSpeedKmh:null,currentSpeedKmh:null,sampleCount:0,rejectedSampleCount:0};
window.speedLog=(points,extra={})=>({rideId:'ride-fixture',isLive:true,bucketMeters:100,axisMaxMeters:4000,points,stats:stats(points),distanceSource:points.length?'route_remaining':null,coverageHealthy:points.length?true:null,updatedAt:points.length?now:null,...extra});
window.point=point;
window.log=window.speedLog([point(100,24),point(200,31),point(300,36)]);
window.live=[{rideId:'ride-fixture',driverId:'driver-fixture',status:'in_progress',latitude:-13.955,longitude:33.775,heading:90,speed:9,timestamp:now,remainingDistanceMeters:4080,etaSeconds:420,etaUpdatedAt:now,travelledDistanceMeters:20,travelledDistanceHealthy:true,progressPercent:8,progressSource:'route_remaining',elapsedSeconds:60}];
api.defaults.adapter=async config=>{window.requests.push(config.url);let data={};
 if(config.url.startsWith('/admin/rides/activity?')){const params=new URLSearchParams(config.url.split('?')[1]);const matches=params.get('status')==='all'||params.get('status')===window.ride.status;data={items:matches?[{activityType:'ride',occurredAt:window.ride.requestedAt,ride:{...window.ride},estimate:null}]:[],metrics:{requestedRideCount:1,estimatedIntentCount:0,conversionRatePercent:100},totalCount:matches?1:0,page:Number(params.get('page')),pageSize:Number(params.get('pageSize')),totalPages:1};}
 else if(config.url.endsWith('/speed-log'))data=structuredClone(window.log);
 else if(config.url.startsWith('/admin/rides/live-locations'))data=structuredClone(window.live);
 else if(config.url.endsWith('/route-snapshot'))data={rideId:window.ride.id,status:window.ride.status,approachDistanceMeters:window.ride.approachDistanceMeters,inProgressDistanceMeters:window.live[0]?.travelledDistanceMeters,timestamps:{pickupAt:now},pointsOfInterest:{},inProgressPoints:[],approachPoints:[]};
 else if(config.url.endsWith('/history'))data={timeline:[],ratings:[]};
 return {data,status:200,statusText:'OK',headers:{},config};};
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});window.queryClient=client;
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'admin-fixture',role:'admin',adminRole:'super_admin',accountContext:'admin'}}},h(MemoryRouter,{initialEntries:['/']},h(RidesActivityPage)))));
</script></body></html>`;

const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  plugins: [react(), { name: 'ride-live-distance-fixture', configureServer(server) {
    server.middlewares.use('/__live_distance_check', async (req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(await server.transformIndexHtml('/__live_distance_check', html));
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
    // The expanded details mount Leaflet. Supply offline tiles, never contact the map provider.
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
  await page.setViewport({ width: 1440, height: 700 });

  // The delta span sits inside the distance line of the Distance / ETA cell.
  const delta = () => page.evaluate(() => {
    const span = [...document.querySelectorAll('tbody tr td p span.tabular-nums')]
      .find(el => /^\s[+-]\d/.test(el.textContent));
    return span ? { text: span.textContent.trim(), color: span.className.includes('green') ? 'green' : 'red', label: span.getAttribute('aria-label') } : null;
  });
  const statusPill = () => page.evaluate(() => [...document.querySelectorAll('tbody tr td span')].find(el => el.textContent.includes('km/hr'))?.className ?? null);
  const poll = travelled => page.evaluate(travelled => {
    window.live = [{ ...window.live[0], travelledDistanceMeters: travelled, timestamp: new Date().toISOString() }];
    return window.queryClient.invalidateQueries({ queryKey: ['adminRidesActivity', 'liveLocations'] });
  }, travelled);
  // Samples the delta for ~1.2 s after a poll to prove it counts rather than jumps.
  const sample = async () => {
    const seen = [];
    const end = Date.now() + 1200;
    while (Date.now() < end) {
      const value = await delta();
      if (value && seen.at(-1) !== value.text) seen.push(value.text);
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    return seen;
  };
  const shot = async name => { if (shots) await (await page.$('table')).screenshot({ path: path.join(shots, `${name}.png`) }); };
  const open = async (status, reducedMotion = false) => {
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }]);
    await page.goto(base + '__live_distance_check?status=' + status);
    await page.waitForSelector('tbody tr');
  };

  // In progress: the delta starts from the live travelled distance and counts to each poll.
  await open('in_progress');
  await page.waitForFunction(() => document.body.textContent.includes('-4.08'), { timeout: 5000 });
  assert.deepEqual(await delta(), { text: '-4.08', color: 'red', label: '-4.08 km vs estimate, live' });
  assert.ok(!(await statusPill()).includes('font-mono'), 'speed pill uses the regular font like "In Progress · N%"');
  await shot('live-start');
  const liveRequests = await page.evaluate(() => window.requests.filter(url => url.startsWith('/admin/rides/live-locations')).length);
  await poll(330);
  const counted = await sample();
  assert.equal(counted.at(-1), '-3.77');
  assert.ok(counted.length >= 4, `counts through intermediate values: ${counted.join(', ')}`);
  await shot('live-mid');
  const afterPoll = await page.evaluate(() => window.requests.filter(url => url.startsWith('/admin/rides/live-locations')).length);
  assert.equal(afterPoll - liveRequests, 1, 'one shared live-locations request per poll');
  await poll(4220);
  const passed = await sample();
  assert.equal(passed.at(-1), '+0.12');
  assert.equal((await delta()).color, 'green');
  await shot('live-past-estimate');

  // Partial tracking is announced.
  await page.evaluate(() => {
    window.live = [{ ...window.live[0], travelledDistanceMeters: 4300, travelledDistanceHealthy: false }];
    return window.queryClient.invalidateQueries({ queryKey: ['adminRidesActivity', 'liveLocations'] });
  });
  await page.waitForFunction(() => document.body.textContent.includes('+0.20'), { timeout: 5000 });
  assert.equal((await delta()).label, '+0.20 km vs estimate, live, partial tracking');

  // Reduced motion: each poll jumps straight to the new value.
  await open('in_progress', true);
  await page.waitForFunction(() => document.body.textContent.includes('-4.08'), { timeout: 5000 });
  await poll(330);
  const jumped = await sample();
  // Only the old and new values may appear; nothing in between.
  assert.deepEqual(jumped.filter(value => value !== '-4.08'), ['-3.77'], `no intermediate values under reduced motion: ${jumped.join(', ')}`);

  const liveRow = await page.evaluate(() => window.live[0]);
  const gap = {
    rideId: liveRow.rideId, driverId: liveRow.driverId, status: 'in_progress',
    travelledDistanceMeters: 9740, travelledDistanceHealthy: false,
    travelledDistanceUpdatedAt: new Date(Date.now() - 180_000).toISOString(),
  };
  const replaceLive = rows => page.evaluate(rows => {
    window.live = rows;
    return window.queryClient.invalidateQueries({ queryKey: ['adminRidesActivity'] });
  }, rows);
  const waitText = text => page.waitForFunction(
    text => document.body.textContent.includes(text), { timeout: 5000 }, text,
  );
  assert.ok(await page.evaluate(() => window.requests.some(url =>
    url.startsWith('/admin/rides/live-locations') && url.includes('includeDistanceOnly=true'))));
  await page.click('tbody tr');
  await waitText('Actual Distance');
  const compareDistance = (value, mapValue = value, selector = 'tbody tr') => page.waitForFunction((value, mapValue, selector) => {
    const legend = [...document.querySelectorAll('span.font-mono')]
      .some(el => el.textContent === mapValue && el.parentElement.textContent.includes('Pickup → drop-off'));
    const row = document.querySelector(selector)?.textContent.includes(value);
    const detail = [...document.querySelectorAll('p')]
      .find(el => el.textContent === 'Actual Distance')?.parentElement.textContent.includes(value);
    return legend && row && detail;
  }, { timeout: 5000 }, value, mapValue, selector);
  await compareDistance('0.33 km', '330 m');
  await replaceLive([gap]);
  await waitText('Last recorded');
  await waitText('+5.64');
  assert.equal(await statusPill(), null);
  assert.equal((await delta()).label, '+5.64 km vs estimate, last recorded, partial tracking');
  await compareDistance('9.74 km');
  const detail = () => page.evaluate(() => [...document.querySelectorAll('p')]
    .find(el => el.textContent === 'Actual Distance')?.parentElement.textContent);
  assert.match(await detail(), /9.74 km.*Last recorded.*Partial tracking/);
  assert.ok(!await page.evaluate(() => document.body.textContent.includes(' / ETA ')));
  await replaceLive([liveRow]);
  await compareDistance('0.33 km', '330 m');
  assert.match(await detail(), /0.33 km.*Live/);
  assert.ok(await statusPill());
  await page.click('tbody tr');
  await replaceLive([{ ...gap, driverId: 'previous' }]);
  await waitText('Est. 4.10 km');
  assert.equal(await delta(), null);
  await replaceLive([{ ...liveRow, travelledDistanceMeters: 0 }]);
  await waitText('-4.10');
  assert.equal((await delta()).text, '-4.10');
  await replaceLive([]);
  await waitText('Est. 4.10 km');
  assert.equal(await delta(), null);

  await page.setViewport({ width: 390, height: 844 });
  await replaceLive([gap]);
  await page.waitForFunction(() => [...document.querySelectorAll('.admin-mobile-stat-value')]
    .some(el => el.textContent.includes('9.74 km') && el.textContent.includes('Last recorded')), { timeout: 5000 });
  await page.setViewport({ width: 1440, height: 700 });

  // Completed: the static actual-minus-estimate delta, no live label.
  // The first passenger leg already has recorded distance. The approach
  // belongs to the driver assignment and does not advance this percentage.
  await page.evaluate(() => {
    Object.assign(window.ride, {
      estimatedDistanceMeters: 6051, approachDistanceMeters: 1500, completedStopCount: 0,
      stops: [1, 2, 3].map(order => ({
        order, name: 'Stop ' + order, isCompleted: false, latitude: -13.955, longitude: 33.775,
      })),
    });
  });
  const firstLeg = { ...gap, travelledDistanceMeters: 2870, progressPercent: 47, progressSource: 'telemetry_counter' };
  const recovered = { ...liveRow, ...firstLeg, travelledDistanceHealthy: true, travelledDistanceUpdatedAt: liveRow.timestamp };
  for (const width of [1440, 390]) {
    await page.setViewport({ width, height: 844 });
    const row = width === 390 ? '.admin-mobile-data-card' : 'tbody tr';
    const checkPill = (text, flags = []) => page.waitForFunction((row, text, flags) => {
      const pill = document.querySelector(row + ' .status-pill-active-ride');
      if (!pill || pill.textContent !== text || !pill.getClientRects().length) return false;
      const contents = pill.parentElement.textContent;
      return ['Last recorded', 'Partial tracking', 'Route estimate', 'km/hr'].every(flag =>
        contents.includes(flag) === flags.includes(flag));
    }, { timeout: 5000 }, row, text, flags);
    await replaceLive([firstLeg]);
    await checkPill('In Progress · 47%', ['Last recorded', 'Partial tracking']);
    assert.match(await page.$eval(row + ' .status-pill-active-ride', el => el.title), /estimated passenger distance/);
    await page.click(width === 390 ? row + ' .admin-mobile-stat-label' : row);
    await waitText('Actual Distance');
    await compareDistance('2.87 km', '2.87 km', row);
    assert.match(await detail(), /2.87 km.*Last recorded.*Partial tracking/);
    assert.ok(!await page.evaluate(() => document.body.textContent.includes(' / ETA ')));
    await replaceLive([{ ...recovered, timestamp: gap.travelledDistanceUpdatedAt }]);
    await checkPill('In Progress · 47%', ['Last recorded']);
    await replaceLive([recovered]);
    await checkPill('In Progress', ['km/hr']);
    const motion = () => page.$eval(row + ' .status-pill-active-ride', pill => {
      const line = pill.nextElementSibling;
      return [line.className, line.textContent];
    });
    const [classes, text] = await motion();
    assert.equal(classes, 'text-xs tabular-nums text-muted-foreground');
    assert.match(text, /32.4 km\/hr.*90°.*47% of estimated passenger distance recorded/);
    await waitText(' / ETA ');
    await page.click(width === 390 ? row + ' .admin-mobile-stat-label' : row);
    const route = { ...recovered, progressSource: 'route_remaining', progressPercent: 32, speed: 0 };
    // Older APIs can return route progress alongside a usable measurement.
    await replaceLive([{ ...route, speed: 9 }]);
    await checkPill('In Progress', ['Route estimate', 'km/hr']);
    assert.match((await motion())[1], /32.4 km\/hr.*90°.*32% of route/);
    await replaceLive([route]);
    await checkPill('In Progress · 32%', ['Route estimate']);
    await replaceLive([{ ...route, travelledDistanceMeters: null }]);
    await checkPill('In Progress · 32%', ['Route estimate']);
    await replaceLive([{ ...route, travelledDistanceMeters: null, etaUpdatedAt: gap.travelledDistanceUpdatedAt }]);
    await checkPill('In Progress');
    await replaceLive([{ ...firstLeg, travelledDistanceMeters: 0, progressPercent: 0 }]);
    await checkPill('In Progress · 0%', ['Last recorded', 'Partial tracking']);
    for (const change of [{ progressPercent: null }, { driverId: 'previous' }, { rideId: 'other' },
      { travelledDistanceMeters: null }, { status: 'accepted' }, { progressSource: 'route_remaining' }]) {
      await replaceLive([{ ...firstLeg, ...change }]);
      await checkPill('In Progress');
    }
  }
  await page.setViewport({ width: 1440, height: 700 });

  await open('completed');
  await page.waitForFunction(() => document.body.textContent.includes('+0.20'), { timeout: 5000 });
  assert.deepEqual(await delta(), { text: '+0.20', color: 'green', label: null });
  await shot('completed');

  await page.evaluate(() => {
    window.ride.estimatedDistanceMeters = null;
    return window.queryClient.invalidateQueries({ queryKey: ['adminRidesActivity'] });
  });
  await page.waitForFunction(() => !document.body.textContent.includes('+0.20'), { timeout: 5000 });
  assert.equal(await delta(), null);
  assert.deepEqual(errors, []);
  console.log('PASS: recorded passenger progress survives GPS gaps on desktop and mobile. Live distance delta counts to each poll (red to green past the estimate), shares one poll, honours reduced motion, flags partial tracking, and completed rides keep the static delta.');
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
