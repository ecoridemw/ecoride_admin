// Synthetic fixtures only: every API call is answered by the mock adapter in the inline page.
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratchRoot = '/private/tmp/claude-501/-Users-kabwe-Development-ecoride-project-ecoride-rider/3273edf5-3ce0-4bde-bf11-3685fdd4a9c3/scratchpad';
const outputDirectory = path.join(scratchRoot, 'fare-dispute-renders');
const cacheDirectory = path.join(scratchRoot, 'fare-dispute-render-vite-cache');
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const fontHosts = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const pagePath = '__fare-dispute-render';

const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import FareDisputesPage from '/src/pages/services/fare-disputes-page.tsx';
import FareDisputeNewPage from '/src/pages/services/fare-dispute-new-page.tsx';
import FareDisputeDetailPage from '/src/pages/services/fare-dispute-detail-page.tsx';
import FareDisputeGuidePage from '/src/pages/services/fare-dispute-guide-page.tsx';
import api from '/src/api.ts';
import '/src/index.css';

const h = React.createElement;
const params = new URLSearchParams(location.search);
const route = params.get('route') || '/fare-disputes';
const scenario = params.get('scenario') || 'default';
if (params.get('theme') === 'dark') document.documentElement.classList.toggle('dark', true);
window.unexpected = [];

const user = {id:'actor-fixture',role:'admin',adminRole:'super_admin',accountContext:'admin',firstName:'Paul',lastName:'Admin'};
const summary = {open:3,awaitingProvider:1,openedLast30Days:5,resolvedLast30Days:2,averageHoursToResolve:18.5,openReportedAmount:41000,refundedToRidersAmount:6500,clawedBackFromDriversAmount:12500,currency:'MWK'};
const actors = [
  {role:'rider',userId:'rider-1',name:'Thandiwe Banda'},
  {role:'driver',userId:'driver-1',name:'Precious Kapindula'},
  {role:'opened_by',userId:'actor-fixture',name:'Paul Admin'},
  {role:'owner',userId:'actor-fixture',name:'Paul Admin'},
  {role:'contributor',userId:'admin-grace',name:'Grace Phiri'},
];
const caseFor = (caseNumber, status, overrides) => ({
  id:'case-'+caseNumber,caseNumber,category:'fare_dispute',severity:'medium',priorityScore:60,status,source:'rider_app',
  summary:'Fare dispute: fare difference',fareDispute:{complaintType:'fare_difference',reportedAmount:15000},
  userId:'rider-1',userName:'Thandiwe Banda',maskedPhone:'+265 *** *** 412',phoneVerified:true,
  driverId:'driver-1',rideId:'ride-1',paymentId:'payment-1',amountAtRisk:15000,currency:'MWK',assignedTo:'actor-fixture',
  createdAt:'2026-10-29T08:14:00Z',updatedAt:'2026-11-01T14:30:00Z',events:[],actors,...overrides
});
const listCases = [
  caseFor(1553,'assigned'),
  caseFor(1554,'waiting_external'),
  caseFor(1555,'resolved',{resolvedAt:'2026-11-01T16:05:00Z',resolutionCode:'refunded'}),
];
const event = (id,eventType,note,createdAt) => ({id,eventType,actorId:'actor-fixture',actorName:'Paul Admin',actorType:'admin',note,createdAt});
const longNote = 'Driver confirms the 14 minute wait at the drop-off point and the route snapshot matches the quoted distance. Fare application and previous returns checked in the payment investigation before the refund.';
const events = [
  event('evt-1','fare_dispute_opened','Rider reported a MWK 2,500 waiting fee on a ride quoted without one.','2026-10-29T08:14:00Z'),
  event('evt-2','playbook_started','Guided review started from the linked ride evidence.','2026-10-30T09:02:00Z'),
  event('evt-3','playbook_progress','Rider, driver and payment links confirmed against ride-1 and payment-1.','2026-10-30T09:20:00Z'),
  event('evt-4','playbook_progress',longNote,'2026-10-31T11:45:00Z'),
  event('evt-5','refund_submitted','Wallet refund of MWK 2,500 submitted for the disputed waiting fee.','2026-11-01T14:30:00Z'),
  event('evt-6','note','Rider notified by push. Confirm delivery before resolving the case.','2026-11-01T14:36:00Z'),
];
const detailCase = caseFor(1553,'assigned',{id:'case-1553',assignedTo:'actor-fixture',driverId:'driver-1',rideId:'ride-1',paymentId:'payment-1',userId:'rider-1',events});
const stepDefaults = {verified:false,outcome:null,note:null,actorId:null,actorName:null,recordedAt:null,evidence:null,skippable:false,allowedOutcomes:null};
const playbook = {
  supported:true,templateVersion:'fare_dispute:v1',revision:3,closed:false,currentStepKey:'customer_explanation',
  steps:[
    {...stepDefaults,key:'identity',label:'Confirm the linked rider, ride and payment',kind:'automatic',verified:true,status:'verified',outcome:'verified',recordedAt:'2026-10-30T09:20:00Z',evidence:'ride-1',order:1},
    {...stepDefaults,key:'payment',label:'Inspect collection, fare application and previous returns',kind:'automatic',verified:true,status:'verified',outcome:'verified',recordedAt:'2026-10-30T09:21:00Z',order:2},
    {...stepDefaults,key:'evidence_review',label:'Record the fare, route and charge evidence reviewed',kind:'manual',status:'recorded',outcome:'reviewed',note:'Fare, route snapshot and charge reviewed against the quote. Waiting time matches the trip log.',actorId:'actor-fixture',actorName:'Paul Admin',recordedAt:'2026-10-31T11:40:00Z',allowedOutcomes:['reviewed'],order:3},
    {...stepDefaults,key:'customer_explanation',label:'Record the explanation and contact outcome (delivery is verified separately)',kind:'manual',status:'pending',skippable:true,allowedOutcomes:['contacted','not_contacted','skipped'],order:4},
    {...stepDefaults,key:'remedy',label:'Use the existing correction or refund controls, then verify the outcome before resolving',kind:'authorized_action',status:'pending',order:5},
  ],
};
// Help-mode scenarios: selected by the scenario query parameter; default keeps the playbook above.
const scenarios = {
  'evidence-pending': {
    currentStepKey: 'evidence_review',
    steps: {evidence_review:{status:'pending',verified:false,outcome:null,note:null,actorId:null,actorName:null,recordedAt:null}},
  },
  ready: {
    currentStepKey: 'remedy',
    steps: {customer_explanation:{status:'recorded',verified:true,outcome:'contacted',note:'Rider contacted by phone and told the waiting fee applied after the free period.',actorId:'actor-fixture',actorName:'Paul Admin',recordedAt:'2026-11-01T09:10:00Z'}},
  },
};
const playbookFor = name => {
  if (!Object.hasOwn(scenarios, name)) return playbook;
  const variant = scenarios[name];
  return {
    ...playbook,
    currentStepKey: variant.currentStepKey,
    steps: playbook.steps.map(step => variant.steps[step.key] ? {...step, ...variant.steps[step.key]} : step),
  };
};
const payouts = [
  {id:'p1',amountMwk:25000,currency:'MWK',status:'succeeded',methodType:'mobile_money',accountLastFour:'1234',succeededAt:'2026-10-31T10:00:00Z',reversed:false},
  {id:'p2',amountMwk:12500,currency:'MWK',status:'succeeded',methodType:'mobile_money',accountLastFour:'1234',succeededAt:'2026-10-24T10:00:00Z',reversed:true},
];
const investigation = {attempts:[{paymentId:'payment-1',paymentType:'cash',appliedToFare:15000,pendingRefund:0}],events:[]};
const investigationFor = name => name === 'refund'
  ? {...investigation, attempts: investigation.attempts.map(attempt => ({...attempt, paymentType:'mobile_money', appliedToFare:15000, pendingRefund:0}))}
  : investigation;
const ride = {id:'ride-1',riderId:'rider-fixture',riderName:'Synthetic Rider',driverId:'driver-fixture',driverName:'Synthetic Driver',status:'completed',rideType:'ecoride_fast',paymentType:'cash',paymentStatus:'completed',requestedAt:'2026-10-25T08:00:00Z',createdAt:'2026-10-25T08:00:00Z',fare:3500,serviceFare:5000,originalFare:5000,actualFare:3500,waitingFee:2500,actualCashCollected:3500,changeGiven:0,referralBalanceUsed:1500,walletReservationStatus:'settled',dispatchOffers:[],adjustments:[]};
const activity = {items:[{activityType:'ride',ride}],metrics:{requestedRideCount:1,estimatedIntentCount:1,conversionRatePercent:100},page:1,pageSize:100,totalPages:1,totalCount:1};
const reply = (config, data) => ({data,status:200,statusText:'OK',headers:{},config});

api.defaults.adapter = async config => {
  const url = (config.url || '').split('?')[0];
  let data;
  if (url.endsWith('/admin/criticality/fare-disputes/summary')) data = summary;
  else if (url.endsWith('/admin/criticality/cases')) data = config.params && config.params.rideId
    ? {page:1,pageSize:100,totalCount:0,items:[]}
    : {page:1,pageSize:100,totalCount:listCases.length,items:listCases};
  else if (url.endsWith('/admin/criticality/cases/case-1553/playbook')) data = playbookFor(scenario);
  else if (url.endsWith('/admin/criticality/cases/case-1553/driver-payouts')) data = payouts;
  else if (url.endsWith('/admin/criticality/cases/case-1553')) data = detailCase;
  else if (url.endsWith('/investigation')) data = investigationFor(scenario);
  else if (url.endsWith('/admin/rides/activity')) data = activity;
  else if (url.includes('/history')) data = {timeline:[],ratings:[]};
  else {
    window.unexpected.push((config.method || 'get').toUpperCase() + ' ' + (config.url || ''));
    data = {};
  }
  return reply(config, data);
};

const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
createRoot(document.getElementById('root')).render(
  h(QueryClientProvider, {client},
    h(MemoryRouter, {initialEntries:[route]},
      h(AuthContext.Provider, {value:{user,isAuthenticated:true}},
        h(AdminDialogProvider, null,
          h('main', {className:'flex-1 p-4 lg:p-5 bg-background text-foreground'},
            h('div', {className:'min-w-0 max-w-full'},
              h(Routes, null,
                h(Route, {path:'/fare-disputes', element:h(FareDisputesPage)}),
                h(Route, {path:'/fare-disputes/new', element:h(FareDisputeNewPage)}),
                h(Route, {path:'/fare-disputes/guide', element:h(FareDisputeGuidePage)}),
                h(Route, {path:'/fare-disputes/:caseId', element:h(FareDisputeDetailPage)})
              )
            )
          )
        )
      )
    )
  )
);
</script></body></html>`;

const captures = [
  {file:'list-light.png',route:'/fare-disputes',ready:'CR-1553'},
  {file:'list-dark.png',route:'/fare-disputes',dark:true,ready:'CR-1553'},
  {file:'detail-light.png',route:'/fare-disputes/case-1553',ready:'ol[aria-label="Review steps"]'},
  {file:'detail-dark.png',route:'/fare-disputes/case-1553',dark:true,ready:'ol[aria-label="Review steps"]'},
  {file:'detail-remedy-light.png',route:'/fare-disputes/case-1553',ready:'ol[aria-label="Review steps"]',step:'Step 5'},
  {file:'detail-evidence-step-light.png',route:'/fare-disputes/case-1553',ready:'ol[aria-label="Review steps"]',step:'Step 3'},
  {file:'new-light.png',route:'/fare-disputes/new?rideId=ride-1',ready:'textarea'},
  {file:'list-mobile-light.png',route:'/fare-disputes',ready:'CR-1553',viewport:{width:390,height:844}},
];

const helpMode = process.argv.includes('--help');
const helpDirectory = path.join(root, 'public', 'help', 'fare-disputes');
const caseRoute = '/fare-disputes/case-1553';
const guideRoute = '/fare-disputes/guide';
const reviewReady = 'ol[aria-label="Review steps"]';
const reviewSteps = 'ol[aria-label="Review steps"] button';
const workspaceTextarea = '[data-tour="case-review-workspace"] textarea';
const reviewElement = '[data-tour="fare-dispute-review"]';
const evidenceElement = 'section[aria-label="Ride evidence"]';
const guideReady = '[data-tour="fare-dispute-guide-steps"]';
const recordNote = 'Compared the booked fare MWK 15,000 with the charged fare and the cash collected. The waiting fee of MWK 2,500 applied after the free period.';
const refundReason = 'Refunding the waiting fee charged in error.';
const driverReason = 'Payout included a fare inflated by a ride the driver did not end.';
const resolutionNote = 'Fare matched the booked route; the rider was overcharged the waiting fee, refunded to wallet.';

const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

// First element matching selector (index -1 for last); waits for it to render.
async function elementHandle(page, selector, index = 0) {
  await page.waitForSelector(selector);
  const handle = await page.evaluateHandle(
    (query, position) => [...document.querySelectorAll(query)].at(position) ?? null,
    selector,
    index,
  );
  const element = handle.asElement();
  if (!element) throw new Error('Element not found: ' + selector);
  return element;
}

async function clickButton(page, selector, label = '') {
  await page.waitForFunction(
    (query, text) => [...document.querySelectorAll(query)].some(candidate => candidate.textContent.includes(text)),
    {},
    selector,
    label,
  );
  await page.evaluate((query, text) => {
    [...document.querySelectorAll(query)].find(candidate => candidate.textContent.includes(text)).click();
  }, selector, label);
}

async function typeInto(page, selector, index, text) {
  const field = await elementHandle(page, selector, index);
  await field.type(text);
}

// Help-mode guide images are lazy; load them before the full-page capture.
async function loadImages(page) {
  await page.evaluate(async () => {
    const images = [...document.images];
    images.forEach(image => {
      image.loading = 'eager';
    });
    await Promise.all(images.map(image => image.complete
      ? null
      : new Promise(resolve => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      })));
  });
}

async function writeScreenshot(page, item, target) {
  if (item.blur) {
    // Help screenshots show filled fields without a caret or focus ring.
    await page.evaluate(() => document.activeElement?.blur?.());
    // Let the field's border transition finish so the focus colour is gone.
    await new Promise(resolve => setTimeout(resolve, 400));
  }
  if (!item.element) {
    await page.screenshot({ path: target, fullPage: item.fullPage ?? true });
    return;
  }
  const element = await elementHandle(page, item.element);
  const box = await element.boundingBox();
  if (!box) throw new Error('Element is not visible: ' + item.element);
  const clip = item.maxHeight
    ? { x: 0, y: 0, width: box.width, height: Math.min(box.height, item.maxHeight) }
    : undefined;
  await element.screenshot({ path: target, clip });
}

// Light and dark variants of one review capture, at 1440x1000 and 2x.
const themed = (key, options) => ['light', 'dark'].map(theme => ({
  file: key + '-' + theme + '.png',
  directory: helpDirectory,
  route: options.route,
  scenario: options.scenario,
  dark: theme === 'dark',
  ready: options.ready,
  deviceScaleFactor: 2,
  fullPage: false,
  element: options.element,
  maxHeight: options.maxHeight,
  act: options.act,
  blur: true,
}));

const helpCaptures = [
  ...themed('evidence', {
    route: caseRoute,
    ready: evidenceElement,
    element: evidenceElement,
    maxHeight: 900,
    act: async page => {
      const section = await elementHandle(page, evidenceElement);
      await section.evaluate(node => node.scrollIntoView({ block: 'start' }));
    },
  }),
  ...themed('record', {
    route: caseRoute,
    scenario: 'evidence-pending',
    ready: reviewReady,
    element: reviewElement,
    act: async page => {
      await typeInto(page, workspaceTextarea, 0, recordNote);
    },
  }),
  ...themed('rider', {
    route: caseRoute,
    scenario: 'refund',
    ready: reviewReady,
    element: reviewElement,
    act: async page => {
      await clickButton(page, reviewSteps, 'Step 5');
      await typeInto(page, 'input[type="number"]', 0, '3500');
      await typeInto(page, workspaceTextarea, 0, refundReason);
    },
  }),
  ...themed('driver', {
    route: caseRoute,
    ready: reviewReady,
    act: async page => {
      await clickButton(page, 'button', 'Reverse payout (driver owes)');
      await page.waitForSelector('[role="dialog"]');
      await typeInto(page, '[role="dialog"] textarea', 0, driverReason);
    },
  }),
  ...themed('resolve', {
    route: caseRoute,
    scenario: 'ready',
    ready: reviewReady,
    element: reviewElement,
    act: async page => {
      await clickButton(page, reviewSteps, 'Step 5');
      await typeInto(page, workspaceTextarea, -1, resolutionNote);
    },
  }),
];

// Guide renders go to the scratchpad folder (default outputDirectory), not public/help.
const guideCaptures = [
  { file: 'guide-light.png', route: guideRoute, ready: guideReady, fullPage: true, act: loadImages },
  { file: 'guide-dark.png', route: guideRoute, dark: true, ready: guideReady, fullPage: true, act: loadImages },
  { file: 'guide-step3-light.png', route: guideRoute + '?step=rider', ready: guideReady, fullPage: true, act: loadImages },
  {
    file: 'guide-enlarged-light.png',
    route: guideRoute,
    ready: guideReady,
    fullPage: false,
    act: async page => {
      await loadImages(page);
      await clickButton(page, 'button[aria-label^="Enlarge screenshot"]');
      await page.waitForSelector('[role="dialog"]');
    },
  },
];

async function capture(browser, base, item) {
  const page = await browser.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const baseOrigin = new URL(base).origin;
  try {
    await page.setViewport({
      width: item.viewport?.width ?? 1440,
      height: item.viewport?.height ?? 1000,
      deviceScaleFactor: item.deviceScaleFactor ?? 1,
    });
    page.setDefaultTimeout(60000);
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = request.url();
      const allowed = url.startsWith('data:') || url.startsWith('blob:')
        || new URL(url).origin === baseOrigin
        || fontHosts.includes(new URL(url).hostname);
      if (allowed) request.continue();
      else request.abort();
    });

    const query = 'route=' + encodeURIComponent(item.route)
      + (item.scenario ? '&scenario=' + encodeURIComponent(item.scenario) : '')
      + (item.dark ? '&theme=dark' : '');
    await page.goto(base + pagePath + '?' + query, { waitUntil: 'load' });
    await page.waitForFunction(
      text => {
        if (document.body.innerText.includes(text)) return true;
        try {
          return !!document.querySelector(text);
        } catch (error) {
          return false;
        }
      },
      {},
      item.ready,
    );
    await page.waitForNetworkIdle({ idleTime: 500 });

    if (item.step) {
      const clicked = await page.evaluate(label => {
        const button = [...document.querySelectorAll('ol[aria-label="Review steps"] button')]
          .find(candidate => candidate.textContent.includes(label));
        if (!button) return false;
        button.click();
        return true;
      }, item.step);
      if (!clicked) throw new Error('Review step button not found: ' + item.step);
      await page.waitForNetworkIdle({ idleTime: 500 });
    }

    if (item.act) {
      await item.act(page);
      await page.waitForNetworkIdle({ idleTime: 500 });
    }

    await sleep(600);
    await writeScreenshot(page, item, path.join(item.directory ?? outputDirectory, item.file));
    const unexpected = await page.evaluate(() => window.unexpected);
    return { file: item.file, pageErrors, consoleErrors, unexpected };
  } catch (error) {
    const text = await page.evaluate(() => document.body.innerText.slice(0, 1500)).catch(() => '');
    throw new Error(item.file + ' failed: ' + error.message + '\nerrors: ' + JSON.stringify({ pageErrors, consoleErrors: consoleErrors.slice(0, 5) }) + '\nbody: ' + text);
  } finally {
    await page.close();
  }
}

await mkdir(outputDirectory, { recursive: true });
if (helpMode) await mkdir(helpDirectory, { recursive: true });
const server = await createServer({
  root,
  configFile: false,
  cacheDir: cacheDirectory,
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'fare-dispute-render-fixture',
      configureServer(server) {
        server.middlewares.use('/' + pagePath, async (req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml('/' + pagePath, html));
        });
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0 },
});

let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true, executablePath: chrome });
  const queue = helpMode ? [...helpCaptures, ...guideCaptures] : captures;
  for (const item of queue) {
    const result = await capture(browser, base, item);
    console.log(JSON.stringify(result));
  }
  console.log(helpMode
    ? 'Wrote ' + helpCaptures.length + ' help renders to ' + helpDirectory + ' and ' + guideCaptures.length + ' guide renders to ' + outputDirectory
    : 'Wrote ' + captures.length + ' renders to ' + outputDirectory);
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(cacheDirectory, { recursive: true, force: true });
}
