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
window.ride={id:'ride-fixture',riderId:'rider-fixture',riderName:'Fixture Rider',driverId:'driver-fixture',driverName:'Fixture Driver',status,completionOutcome:null,rideType:'ecoride_fast',driverSelectionMode:'auto_match',dispatchOffers:[],pickupLabel:'Fixture Pickup',pickupAddress:'Pickup',destinationLabel:'Fixture Dropoff',destinationAddress:'Dropoff',fare:14440,actualFare:null,serviceFare:14440,driverEarnings:12996,paymentType:'cash',paymentStatus:'pending',walletReservationStatus:'none',outstandingBalanceAppliedAmount:0,originLatitude:-13.96,originLongitude:33.78,destinationLatitude:-13.95,destinationLongitude:33.77,requestedAt:now,acceptedAt:now,pickedUpAt:now,completedAt:null,createdAt:now,updatedAt:now,estimatedDistanceMeters:Number(new URLSearchParams(location.search).get('estimate')||4100),etaMinutes:1,estimatedDurationSeconds:600,actualDistanceMeters:status==='completed'?4300:null,actualDurationSeconds:null,corporateUserId:null};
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
  page.on('request', request => new URL(request.url()).origin === new URL(base).origin ? request.continue() : request.abort());
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('ecoride_admin_token', 'fixture');
    localStorage.setItem('ecoride_admin_refresh_token', 'fixture-refresh');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3_600_000).toISOString());
  });
  await page.setViewport({ width: 1440, height: 700 });

  // The delta span sits inside the bold distance line of the Distance / ETA cell.
  const delta = () => page.evaluate(() => {
    const span = [...document.querySelectorAll('tbody tr td p.font-semibold span')]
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

  // Completed: the static actual-minus-estimate delta, no live label.
  await open('completed');
  await page.waitForFunction(() => document.body.textContent.includes('+0.20'), { timeout: 5000 });
  assert.deepEqual(await delta(), { text: '+0.20', color: 'green', label: null });
  await shot('completed');

  assert.deepEqual(errors, []);
  console.log('PASS: live distance delta counts to each poll (red to green past the estimate), shares one poll, honours reduced motion, flags partial tracking, and completed rides keep the static delta.');
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
