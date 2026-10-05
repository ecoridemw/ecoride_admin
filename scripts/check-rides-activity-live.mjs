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
window.ride={id:'ride-fixture',riderId:'rider-fixture',riderName:'Fixture Rider',driverId:'driver-fixture',driverName:'Fixture Driver',status:'accepted',completionOutcome:'completed',rideType:'ecoride_fast',driverSelectionMode:'auto_match',dispatchOffers:[],pickupLabel:'Fixture Pickup',pickupAddress:'Pickup',destinationLabel:'Fixture Dropoff',destinationAddress:'Dropoff',fare:14440,actualFare:14440,serviceFare:14440,driverEarnings:12996,paymentType:'cash',paymentStatus:'pending',walletReservationStatus:'none',outstandingBalanceAppliedAmount:0,originLatitude:-13.96,originLongitude:33.78,destinationLatitude:-13.95,destinationLongitude:33.77,requestedAt:new Date().toISOString(),acceptedAt:new Date().toISOString(),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),estimatedDistanceMeters:3800,etaMinutes:1,estimatedDurationSeconds:60,corporateUserId:scope==='corporate'?'corporate-fixture':null};
api.defaults.adapter=async config=>{window.requests.push(config.url);let data={};
 if(config.url.startsWith('/admin/rides/activity?')){const params=new URLSearchParams(config.url.split('?')[1]);const matches=params.get('status')==='all'||params.get('status')===window.ride.status;data={items:matches?[{activityType:'ride',occurredAt:window.ride.requestedAt,ride:{...window.ride},estimate:null}]:[],metrics:{requestedRideCount:1,estimatedIntentCount:0,conversionRatePercent:100},totalCount:matches?1:0,page:1,pageSize:Number(params.get('pageSize')),totalPages:1};}
 else if(config.url.endsWith('/history'))data={timeline:[],ratings:[]};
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
  const badge = () => page.$eval('tbody tr .badge', el => el.textContent.trim());
  const outcome = () => page.$$eval('p', elements => elements.find(el => el.textContent === 'Completion Outcome')?.nextElementSibling.textContent.trim());
  for (const scope of ['normal', 'corporate']) {
    await page.goto(base + '__rides_check?scope=' + scope);
    await page.waitForFunction(() => document.querySelector('#hub-state')?.textContent === 'true' && document.querySelector('tbody tr .badge')?.textContent === 'Accepted');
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
      await page.waitForFunction(label => document.querySelector('tbody tr .badge')?.textContent.trim() === label, { timeout: 5000 }, label);
      assert.equal(await badge(), label);
      assert.equal(await outcome(), expected, 'Expanded identity updates without collapsing');
      assert.equal(await page.evaluate(() => window.instance), instance, 'No page reload');
      const after = await page.evaluate(() => window.requests.filter(url => url.startsWith('/admin/rides/activity?')).length);
      assert.ok(after >= before + 2, 'Both the table and period metrics refetch');
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS: lifecycle outcome gates; real SignalR events refresh table badges, expanded identity and period queries without reload in normal/corporate scopes.');
} finally {
  if (browser) await browser.close();
  for (const socket of sockets) socket.terminate();
  hub.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
