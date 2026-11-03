// Synthetic fixtures only: every API call is answered by the mock adapter in the inline page.
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratchRoot = '/private/tmp/claude-501/-Users-kabwe-Development-ecoride-project-ecoride-rider/3273edf5-3ce0-4bde-bf11-3685fdd4a9c3/scratchpad';
const outputDirectory = path.join(scratchRoot, 'dashboard-renders');
const cacheDirectory = path.join(scratchRoot, 'dashboard-render-vite-cache');
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const pagePath = '__dashboard-render';

const topClip = { x: 0, y: 0, width: 1440, height: 700 };
const captures = [
  { file: 'dashboard-top-light.png', clip: topClip },
  { file: 'dashboard-top-dark.png', dark: true, clip: topClip },
  { file: 'dashboard-mobile-light.png', viewport: { width: 390, height: 844 }, fullPage: false },
  // The layout scrolls inside main, so this capture grows the viewport to the content height instead of using fullPage.
  { file: 'dashboard-full-light.png', fitContent: true },
];

// Fixture series. Daily earnings sum to 50860; hourly rides sum to 12, matching the rides-in-period count.
const days = ['2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02'];
const hours = ['06', '07', '08', '09', '10', '11'].map((hour) => `2026-11-02T${hour}:00:00+02:00`);
const series = (keys, values) => keys.map((key, index) => ({ date: key, value: values[index] }));

const fixtures = {
  stats: {
    totalDrivers: 104,
    activeDrivers: 96,
    onlineDrivers: 11,
    onTripDrivers: 2,
    totalVehicles: 101,
    totalRidesToday: 12,
    totalEarningsToday: 50860,
    pendingKycCount: 0,
    expiringLicensesCount: 0,
    pendingApprovalCount: 0,
    pendingVehicleRequestCount: 0,
    flaggedDriversCount: 0,
    recentActivity: [],
  },
  pulse: {
    asOf: '2026-11-02T06:00:00Z',
    activeRidersToday: 3,
    onlineDrivers: 11,
    riderToDriverRatio: 0.27,
    totalRidesRequestedToday: 12,
    totalRidesCompletedToday: 2,
    fulfillmentRateTodayPercent: 17,
    averageWaitTimeMinutesToday: 56,
    totalKilometresDrivenToday: 18.3,
    totalKilometresDrivenAllTime: 1210,
    onlineHoursToday: null,
    onTripHoursToday: 3.5,
  },
  // Driver breakdowns are percentages, matching the backend convention. Paid is listed before unpaid.
  charts: {
    days: 30,
    timezone: 'Africa/Blantyre',
    ridesPerDay: series(days, [9, 14, 11, 16, 13, 15, 12]),
    earningsPerDay: series(days, [6200, 7340, 5910, 8120, 6880, 9010, 7400]),
    userSignupsPerDay: series(days, [2, 3, 1, 4, 2, 3, 1]),
    driverRegistrationsPerDay: series(days, [0, 1, 0, 2, 1, 0, 1]),
    driverApprovalsPerDay: series(days, [0, 0, 1, 0, 0, 1, 0]),
    ridesPerHour: series(hours, [1, 0, 3, 2, 4, 2]),
    earningsPerHour: series(hours, [4200, 0, 12960, 9800, 15400, 8500]),
    userSignupsPerHour: series(hours, [0, 1, 0, 1, 0, 0]),
    driverRegistrationsPerHour: series(hours, [0, 0, 0, 1, 0, 0]),
    driverApprovalsPerHour: series(hours, [0, 0, 0, 0, 0, 0]),
    driversByApprovalStatus: [
      { category: 'approved', value: 88.46 },
      { category: 'pending', value: 0 },
      { category: 'rejected', value: 11.54 },
    ],
    driversByKycStatus: [
      { category: 'verified', value: 86.54 },
      { category: 'pending', value: 13.46 },
    ],
    driversByRegistrationFeeStatus: [
      { category: 'paid', value: 11.54 },
      { category: 'unpaid', value: 88.46 },
    ],
  },
  growth: {
    days: 30,
    windowStart: '2026-10-03T00:00:00Z',
    windowEnd: '2026-11-02T00:00:00Z',
    newRiders: 0,
    ridersRequestedRide: 0,
    ridersCompletedRide: 0,
    arpuRiderMwk: null,
    arpuDriverMwk: null,
    riderChurnRatePercent: null,
    driverChurnRatePercent: null,
    cacMwk: null,
  },
  promoStats: {
    mode: 'completed_impact',
    dateBasis: 'completion',
    days: 30,
    totalRedemptions: 0,
    totalDiscountMwk: 0,
    totalOriginalFareMwk: 0,
    totalActualFareMwk: 0,
    topPromos: [],
    dailyUsage: [],
  },
  rideActivity: {
    items: [],
    metrics: { requestedRideCount: 12, estimatedIntentCount: 0, conversionRatePercent: null },
    totalCount: 12,
    page: 1,
    pageSize: 1,
    totalPages: 12,
  },
  liveRides: { rides: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 0 },
  hotspots: {
    hexagons: [],
    startDate: '2026-10-03',
    endDate: '2026-11-02',
    metric: 'weighted_demand',
    minValue: 0,
    maxValue: 0,
    totalHexagons: 0,
    resolution: 8,
    city: 'blantyre',
    cityMaxRawValue: 0,
  },
  driverLocations: {
    generatedAtUtc: '2026-11-02T06:00:00Z',
    total: 0,
    limit: 1000,
    truncated: false,
    drivers: [],
  },
};

const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script>window.fixtures = ${JSON.stringify(fixtures)};</script><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,Routes,Route,useLocation} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import DashboardPage from '/src/pages/root/dashboard-page.tsx';
import api from '/src/api.ts';
import '/src/index.css';

const h = React.createElement;
const fx = window.fixtures;
const params = new URLSearchParams(location.search);
const route = params.get('route') || '/';
if (params.get('theme') === 'dark') document.documentElement.classList.toggle('dark', true);
window.unexpected = [];

const user = {id:'actor-fixture',role:'admin',adminRole:'super_admin',accountContext:'admin',firstName:'Paul',lastName:'Admin'};
const replies = {
  '/admin/stats': fx.stats,
  '/admin/stats/pulse': fx.pulse,
  '/admin/stats/charts': fx.charts,
  '/admin/stats/growth': fx.growth,
  '/promotions/admin/stats': fx.promoStats,
  '/admin/rides/activity': fx.rideActivity,
  '/admin/rides/live': fx.liveRides,
  '/admin/hotspots/visualization': fx.hotspots,
  '/admin/drivers/map-locations': fx.driverLocations,
};

api.defaults.adapter = async config => {
  const pathname = (config.url || '').split('?')[0];
  const method = (config.method || 'get').toUpperCase();
  const known = method === 'GET' && Object.prototype.hasOwnProperty.call(replies, pathname);
  if (!known) window.unexpected.push(method + ' ' + (config.url || ''));
  const data = known ? structuredClone(replies[pathname]) : {};
  return {data,status:200,statusText:'OK',headers:{},config};
};

// Catch-all route so client-side navigation targets can be read back from the DOM.
function RouteProbe() {
  const current = useLocation();
  return h('div', {id:'route-probe'}, current.pathname);
}

const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
createRoot(document.getElementById('root')).render(
  h(QueryClientProvider, {client},
    h(MemoryRouter, {initialEntries:[route]},
      h(AuthContext.Provider, {value:{user,token:'fixture-token',isAuthenticated:true,isLoading:false}},
        h(AdminDialogProvider, null,
          h('div', {className:'flex min-h-screen flex-col bg-background text-foreground'},
            h('main', {className:'flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 lg:p-5'},
              h('div', {className:'min-w-0 max-w-full'},
                h(Routes, null,
                  h(Route, {path:'/', element:h(DashboardPage)}),
                  h(Route, {path:'*', element:h(RouteProbe)})
                )
              )
            )
          )
        )
      )
    )
  )
);
</script></body></html>`;

let failures = 0;
const record = (name, ok, detail) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} (${detail})`);
};

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function hostOf(value) {
  try {
    return new URL(value).host;
  } catch {
    return '';
  }
}

// Opens the dashboard in a fresh page. Non-local requests (map tiles, fonts, scripts) are aborted.
async function openDashboard(browser, base, options = {}) {
  const page = await browser.newPage();
  const baseHost = hostOf(base);
  const pageErrors = [];
  const consoleErrors = [];
  const blockedRequests = {};
  const blockedConsoleSources = {};
  let pendingBlocked = 0;

  page.setDefaultTimeout(60000);
  await page.setViewport({
    width: options.viewport?.width ?? 1440,
    height: options.viewport?.height ?? 1000,
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    const sourceHost = hostOf(message.location().url);
    // Chrome logs one error line per request we aborted. Those are expected, so they are counted apart.
    const matchesBlocked = text.startsWith('Failed to load resource')
      && (blockedRequests[sourceHost] !== undefined
        || (sourceHost === '' && pendingBlocked > 0));
    if (matchesBlocked) {
      const source = sourceHost || '(no url)';
      blockedConsoleSources[source] = (blockedConsoleSources[source] ?? 0) + 1;
      if (sourceHost === '') pendingBlocked -= 1;
      return;
    }
    consoleErrors.push(text);
  });

  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = request.url();
    const host = hostOf(url);
    if (url.startsWith('data:') || url.startsWith('blob:') || host === baseHost) {
      request.continue();
      return;
    }
    blockedRequests[host] = (blockedRequests[host] ?? 0) + 1;
    pendingBlocked += 1;
    request.abort();
  });

  const query = 'route=' + encodeURIComponent('/') + (options.dark ? '&theme=dark' : '');
  await page.goto(base + pagePath + '?' + query, { waitUntil: 'load' });

  return {
    page,
    async report() {
      const unexpected = await page.evaluate(() => window.unexpected ?? []);
      return {
        pageErrors,
        consoleErrors: consoleErrors.slice(0, 20),
        blockedRequests,
        blockedConsoleSources,
        unexpected,
      };
    },
    async close() {
      await page.close();
    },
  };
}

// Waits until the dashboard has its pulse numbers, pie charts and chart surfaces rendered, then the network is quiet.
async function waitForDashboard(page) {
  await page.waitForFunction(
    () => document.body.innerText.includes('Registrations Paid')
      && document.body.innerText.includes('0.27x')
      && document.querySelector('.recharts-surface') !== null,
  );
  await page.waitForNetworkIdle({ idleTime: 500 });
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

// Runs one dashboard session and returns the callback result plus the console, page and mock report.
async function withDashboard(browser, base, options, run) {
  const session = await openDashboard(browser, base, options);
  try {
    await waitForDashboard(session.page);
    const result = await run(session.page);
    return { result, report: await session.report() };
  } finally {
    await session.close();
  }
}

function logSession(label, report) {
  console.log(JSON.stringify({ label, ...report }));
  for (const message of report.pageErrors) {
    record('no page errors ' + label, false, message);
  }
}

// Reads the dashboard DOM: metric grid order, card links, and the View pill links.
function linkProbe() {
  const deepestWithText = (text) => [...document.body.querySelectorAll('*')].filter(
    (element) => element.textContent.includes(text)
      && ![...element.children].some((child) => child.textContent.includes(text)),
  );
  const hrefsOf = (anchors) => anchors.map((anchor) => anchor.getAttribute('href'));
  const anchorsWithText = (text) => [...document.querySelectorAll('a')]
    .filter((anchor) => anchor.textContent.trim() === text);
  const grids = [...document.querySelectorAll('[data-tour="page-metrics"]')];
  const grid = grids.find((candidate) => candidate.textContent.includes('Rider : Driver Ratio')) ?? null;
  const ridesElement = deepestWithText('Rides Today')[0] ?? null;
  const gridAnchors = grid ? [...grid.querySelectorAll('a')] : [];

  return {
    gridCount: grids.length,
    gridFound: grid !== null,
    ridesFound: ridesElement !== null,
    gridPrecedesRides: grid !== null && ridesElement !== null
      && Boolean(grid.compareDocumentPosition(ridesElement) & Node.DOCUMENT_POSITION_FOLLOWING),
    gridHrefs: hrefsOf(gridAnchors),
    viewRidesHrefs: hrefsOf(anchorsWithText('View Rides')),
    viewFinancesHrefs: hrefsOf(anchorsWithText('View Finances')),
    viewDriversHrefs: hrefsOf(anchorsWithText('View Drivers')),
  };
}

const endsWithAll = (hrefs, suffix) => hrefs.length > 0
  && hrefs.every((href) => typeof href === 'string' && href.endsWith(suffix));

async function checkLinks(browser, base) {
  const { report: sessionReport, result: probe } = await withDashboard(browser, base, {}, (page) => page.evaluate(linkProbe));
  logSession('links', sessionReport);

  record(
    'metrics grid precedes Rides Today',
    probe.gridFound && probe.ridesFound && probe.gridPrecedesRides,
    `grids with Rider : Driver Ratio=${probe.gridFound}, grid count=${probe.gridCount}, Rides Today found=${probe.ridesFound}`,
  );
  record(
    'metrics grid has exactly 5 links',
    probe.gridHrefs.length === 5,
    `links=${probe.gridHrefs.length}`,
  );
  record(
    'metrics grid links end with /rides-activity',
    probe.gridHrefs.length === 5 && endsWithAll(probe.gridHrefs, '/rides-activity'),
    JSON.stringify(probe.gridHrefs),
  );
  record(
    'View Rides -> /rides-activity',
    endsWithAll(probe.viewRidesHrefs, '/rides-activity'),
    JSON.stringify(probe.viewRidesHrefs),
  );
  record(
    'View Finances -> /finances',
    endsWithAll(probe.viewFinancesHrefs, '/finances'),
    JSON.stringify(probe.viewFinancesHrefs),
  );
  record(
    'two View Drivers links -> /drivers',
    probe.viewDriversHrefs.length === 2 && endsWithAll(probe.viewDriversHrefs, '/drivers'),
    JSON.stringify(probe.viewDriversHrefs),
  );
}

// Fresh page load: click the first metric card and read the route probe the router renders.
async function checkMetricCardClick(browser, base) {
  const { result, report: sessionReport } = await withDashboard(browser, base, {}, async (page) => {
    const handle = await page.evaluateHandle(() => {
      const grid = [...document.querySelectorAll('[data-tour="page-metrics"]')]
        .find((candidate) => candidate.textContent.includes('Rider : Driver Ratio'));
      return grid?.querySelector('a') ?? null;
    });
    const link = handle.asElement();
    if (!link) return { clicked: false, probe: null };
    await link.click();
    await page.waitForFunction(
      () => document.querySelector('#route-probe')?.textContent.trim() === '/rides-activity',
      { timeout: 10000 },
    ).then(() => true, () => false);
    const probe = await page.evaluate(() => document.querySelector('#route-probe')?.textContent.trim() ?? null);
    return { clicked: true, probe };
  });
  logSession('metric-card-click', sessionReport);
  record(
    'first metric card click renders #route-probe /rides-activity',
    result.clicked && result.probe === '/rides-activity',
    `clicked=${result.clicked}, probe=${JSON.stringify(result.probe)}`,
  );
}

await mkdir(outputDirectory, { recursive: true });
const server = await createServer({
  root,
  configFile: false,
  cacheDir: cacheDirectory,
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'dashboard-render-fixture',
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

  for (const item of captures) {
    const { report } = await withDashboard(browser, base, item, async (page) => {
      if (item.fitContent) {
        const contentHeight = await page.evaluate(() => document.querySelector('main').scrollHeight);
        await page.setViewport({ width: 1440, height: contentHeight, deviceScaleFactor: 1 });
      }
      // Recharts area and pie animations need to finish before the screenshot, including after a resize.
      await sleep(2000);
      // captureBeyondViewport: false keeps the page layout fixed; the default re-lays out the chart mid-animation.
      await page.screenshot({
        path: path.join(outputDirectory, item.file),
        fullPage: item.fullPage ?? false,
        clip: item.clip,
        captureBeyondViewport: false,
      });
    });
    logSession(item.file, report);
  }

  await checkLinks(browser, base);
  await checkMetricCardClick(browser, base);

  console.log(`Wrote ${captures.length} renders to ${outputDirectory}`);
  console.log(failures > 0 ? `Result: ${failures} FAIL` : 'Result: all checks PASS');
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(cacheDirectory, { recursive: true, force: true });
}

process.exitCode = failures > 0 ? 1 : 0;
