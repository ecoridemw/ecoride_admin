// Runs the real driver page against isolated local API fixtures. No production
// network requests or credentials are used.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-vehicle-qa-'));
const driverId = '11111111-1111-4111-8111-111111111111';
const user = {
  id: 'qa-admin',
  email: 'qa@example.invalid',
  firstName: 'QA',
  lastName: 'Admin',
  role: 'admin',
  accountContext: 'admin',
  adminRole: 'admin',
  adminRoles: ['admin'],
};
const documents = ['cof', 'insurance'].map((documentType) => ({
  id: `qa-${documentType}`,
  documentType,
  status: 'valid',
  isExpired: false,
  daysUntilExpiry: 60,
  cofNumber: 'QA COF',
  insuranceNumber: 'QA INSURANCE',
  insuranceProvider: 'NICO',
  cofExpiryDate: '2030-10-31T00:00:00Z',
  insuranceExpiryDate: '2030-10-31T00:00:00Z',
  approvedAt: '2026-09-06T10:00:00Z',
}));
const vehicles = [false, true].map((isActive, index) => ({
  id: `22222222-2222-4222-8222-22222222222${index}`,
  make: 'Ford',
  model: 'Everest',
  year: 2024 + index,
  color: 'Navy Blue',
  licensePlate: `MH ${index ? '1012' : '5012'}`,
  licensePlateColor: 'blackyellow',
  vehicleType: 'suv',
  capacity: 4,
  isActive,
  createdAt: '2026-08-25T10:00:00Z',
  complianceStatus: 'compliant',
  hasValidCof: true,
  hasValidInsurance: true,
  documents,
  totalRides: index ? 20 : 12,
  completedRides: index ? 18 : 10,
}));
const driver = {
  id: driverId,
  userId: 'qa-driver',
  fullName: 'Vehicle QA',
  firstName: 'Vehicle',
  lastName: 'QA',
  email: 'driver@example.invalid',
  isActive: true,
  status: 'offline',
  approvalStatus: 'approved',
  kycStatus: 'approved',
  licenseNumber: 'QA',
  licenseExpiry: '2030-10-31T00:00:00Z',
  vehicles,
  rating: 5,
  totalTrips: 32,
  totalEarnings: 32000,
  actualEarnings: 30000,
  totalKilometres: 100,
  totalHours: 10,
  createdAt: '2026-08-25T10:00:00Z',
  updatedAt: '2026-09-06T10:00:00Z',
  currentNetBalance: 0,
  matureAvailableBalance: 0,
  pendingDisbursementAmount: 0,
  lifetimeDisbursedAmount: 0,
  financialPositionStatus: 'settled',
  corporatePreferences: [],
};
const uploadFile = path.join(temporary, 'fixture-insurance.pdf');
await writeFile(uploadFile, '%PDF-1.4\n% Isolated upload fixture\n%%EOF');
const requests = [];
let failSave = false;
let failActivity = false;
let failActivation = false;
const pageOf = (items, page) => ({ items, page, pageSize: 10, totalCount: 12, totalPages: 2 });
const html = `<!doctype html><html><head><title>Vehicle regression fixture</title></head><body><div id="root"></div>
<script type="module">
import React from 'react';import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import {createRoot} from 'react-dom/client';
import {MemoryRouter, Routes, Route} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {AuthProvider} from '/src/context/auth-context.tsx';
import DriverDetailPage from '/src/pages/user-centre/driver-detail-page.tsx';
import '/src/index.css';
const h = React.createElement;
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(AuthProvider,null,h(MemoryRouter,{initialEntries:['/drivers/${driverId}']},h(Routes,null,h(Route,{path:'/drivers/:id',element:h(AdminDialogProvider,null,h(DriverDetailPage))}))))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  envDir: temporary,
  cacheDir: path.join(temporary, 'vite-cache'),
  plugins: [
    react(),
    {
      name: 'vehicle-qa-fixture',
      configureServer(server) {
        server.middlewares.use('/__vehicle_qa', async (request, response) => {
          response.setHeader('Content-Type', 'text/html');
          // Vite transforms bare imports in the module script and injects the React preamble.
          response.end(await server.transformIndexHtml('/__vehicle_qa', html));
        });
      },
    },
  ],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  resolve: { alias: { '@': path.join(root, 'src') } },
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
let page;
try {
  await server.listen();
  const baseUrl = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1050 });
  const browserErrors = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await page.evaluateOnNewDocument((user) => {
    localStorage.setItem('ecoride_admin_user', JSON.stringify(user));
    localStorage.setItem('ecoride_admin_token', 'isolated-fixture');
    localStorage.setItem('ecoride_admin_refresh_token', 'isolated-fixture');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3600000).toISOString());
  }, user);
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== new URL(baseUrl).origin) {
      void request.abort();
      return;
    }
    if (!url.pathname.startsWith('/api/')) {
      void request.continue();
      return;
    }
    requests.push({ method: request.method(), path: url.pathname, search: url.search, body: request.postData() });
    const reply = (body, status = 200) =>
      void request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/admin/me') return reply(user);
    if (url.pathname === `/api/admin/drivers/${driverId}`) return reply(driver);
    if (url.pathname === `/api/admin/drivers/${driverId}/performance`) return reply({
      driverId, period: 'today', timezone: 'Africa/Blantyre', periodStartUtc: '2026-09-06T00:00:00Z', periodEndUtc: '2026-09-07T00:00:00Z',
      earnings: 30000, completedTrips: 10, onlineHoursAvailable: true, relevantCancelledTrips: 2, onTimeTrips: 9, onTimeEligibleTrips: 10,
      metrics: { averageRating: 5, acceptanceRate: 1, cancelRate: 0.1, effectivenessRate: 0.5, onTimeRate: 0.9, earningsPerHour: 3000,
        drivenHours: 5, onlineHours: 10, offeredCount: 12, acceptedCount: 12, declinedCount: 0, driverCancelledCount: 1 },
    });
    if (url.pathname.includes('insurance-companies')) return reply([{ code: 'NICO', displayName: 'NICO' }]);
    if (url.pathname.endsWith('/activity')) {
      if (failActivity) return reply({ error: 'Fixture failure' }, 500);
      const ridePage = Number(url.searchParams.get('ridePage'));
      const auditPage = Number(url.searchParams.get('auditPage'));
      return reply({
        vehicleId: vehicles[0].id,
        driverId,
        totalRides: 12,
        completedRides: 10,
        cancelledRides: 2,
        completedFareTotal: 30000,
        updatedAt: '2026-09-06T10:00:00Z',
        lastRideAt: '2026-09-05T10:00:00Z',
        isPreferred: true,
        isLuxuryEnabled: false,
        isFleetVehicle: false,
        rides: pageOf(
          [{ id: `ride-${ridePage}`, status: 'completed', requestedAt: '2026-09-05T10:00:00Z', totalFare: 3000 }],
          ridePage,
        ),
        audit: pageOf(
          [
            {
              id: `audit-${auditPage}`,
              action: 'vehicle_updated',
              actorName: 'QA Admin',
              createdAt: '2026-09-06T10:00:00Z',
              changes: [{ field: 'Color', before: 'Blue', after: 'Navy Blue' }],
            },
          ],
          auditPage,
        ),
      });
    }
    if (url.pathname.endsWith('/documents/upload')) {
      vehicles[0].documents = documents.map((document) =>
        document.documentType === 'insurance' ? { ...document, status: 'pending_review', approvedAt: null } : document,
      );
      vehicles[0].hasValidInsurance = false;
      vehicles[0].complianceStatus = 'pending_documents';
      return reply(vehicles[0].documents[1]);
    }
    if (url.pathname.endsWith('/activate')) {
      if (failActivation)
        return reply({ error: 'Reactivation requires valid, reviewed COF and insurance documents.' }, 400);
      vehicles[0].isActive = true;
      return reply(vehicles[0]);
    }
    if (request.method() === 'PUT' && url.pathname.includes('/vehicles/')) {
      if (failSave) return reply({ error: 'INTERNAL_SECRET_SHOULD_NOT_RENDER' }, 500);
      Object.assign(vehicles[0], JSON.parse(request.postData()));
      return reply(vehicles[0]);
    }
    if (request.method() === 'DELETE') {
      vehicles[0].isActive = false;
      return reply({}, 200);
    }
    return reply({ currentVersion: '1.0.0', minimumVersion: '1.0.0' });
  });
  const clickText = async (text, selector = 'button') => {
    const button = await page.waitForFunction(
      (text, selector) =>
        Array.from((document.querySelector('[role="dialog"]') ?? document).querySelectorAll(selector)).find(
          (element) => element.textContent.trim() === text && !element.disabled && element.getClientRects().length > 0,
        ),
      {},
      text,
      selector,
    );
    await button.click();
  };
  const waitText = (text) => page.waitForFunction((text) => document.body.textContent.includes(text), {}, text);
  const checkHistoryTable = async (section) => {
    for (const width of [1600, 375]) {
      await page.setViewport({ width, height: 1050 });
      const dimensions = await page.$eval(`#table-vehicle-${section}`, (surface) => {
        const dialog = surface.closest('[role="dialog"]');
        surface.scrollLeft = surface.scrollWidth;
        const lastCell = surface.querySelector('th:last-child').getBoundingClientRect();
        return {
          dialogWidth: dialog.clientWidth,
          dialogContentWidth: dialog.scrollWidth,
          surfaceWidth: surface.clientWidth,
          tableWidth: surface.scrollWidth,
          lastColumnVisible: lastCell.right <= surface.getBoundingClientRect().right + 1,
        };
      });
      assert.ok(dimensions.dialogContentWidth <= dimensions.dialogWidth + 1, 'history must not overflow the dialog');
      assert.ok(dimensions.lastColumnVisible, 'last history column must be reachable');
      if (width === 1600) assert.ok(dimensions.tableWidth <= dimensions.surfaceWidth + 1, 'desktop history should fit');
      await page.screenshot({ path: path.join(temporary, `vehicle-${section}-${width}.png`) });
    }
    await page.setViewport({ width: 1600, height: 1050 });
  };
  await page.goto(`${baseUrl}__vehicle_qa`);
  await page.waitForSelector('article[aria-label="Vehicle MH 5012"]');
  const cards = await page.$$eval('article[aria-label^="Vehicle "]', (elements) =>
    elements.map((element) => ({
      top: element.getBoundingClientRect().top,
      left: element.getBoundingClientRect().left,
    })),
  );
  assert.equal(cards.length, 2);
  assert.equal(cards[0].top, cards[1].top, 'vehicle cards should align at desktop width');
  assert.ok(cards[1].left > cards[0].left);
  await clickText('Details, rides & audit');
  await waitText('Completed ride fares');
  await clickText('Rides', '[role="tab"]');
  await waitText('ride-1');
  await checkHistoryTable('rides');
  await clickText('Next');
  await waitText('ride-2');
  await clickText('Audit log', '[role="tab"]');
  await waitText('QA Admin');
  await checkHistoryTable('audit');
  assert.ok((await page.$eval('[role="dialog"]', (element) => element.textContent)).includes('06-09-2026'));
  const nextAudit = page.waitForResponse((response) => response.url().includes('auditPage=2'));
  await clickText('Next');
  await nextAudit;
  assert.ok(requests.some((request) => request.search.includes('auditPage=2')));
  await clickText('Edit vehicle', '[role="tab"]');
  const year = await page.$('[role="dialog"] input[type="number"]');
  await year.focus();
  await year.press('End');
  for (let digit = 0; digit < 4; digit++) await year.press('Backspace');
  await year.type('2026');
  assert.equal(await year.evaluate((element) => element.value), '2026');
  failSave = true;
  await clickText('Save vehicle');
  await waitText('The vehicle could not be updated.');
  assert.ok(!(await page.$eval('[role="dialog"]', (element) => element.textContent)).includes('INTERNAL_SECRET'));
  assert.equal(await year.evaluate((element) => element.value), '2026');
  failSave = false;
  await clickText('Save vehicle');
  await waitText('Vehicle updated.');
  const saved = JSON.parse(requests.filter((request) => request.method === 'PUT').at(-1).body);
  assert.equal(saved.year, 2026);
  assert.equal(saved.isActive, undefined, 'editing must not change activation');
  await clickText('Update insurance');
  const fileInput = await page.waitForSelector('[role="dialog"] input[type="file"]');
  await fileInput.uploadFile(uploadFile);
  const invalidFields = await page.$$eval('[role="dialog"] input:invalid', (elements) =>
    elements.map((element) => ({ type: element.type, value: element.value, reason: element.validationMessage })),
  );
  assert.deepEqual(invalidFields, []);
  await clickText('Upload for review');
  await waitText('Document uploaded.');
  assert.ok(requests.some((request) => request.method === 'POST' && request.path.endsWith('/documents/upload')));
  assert.ok((await page.$eval('body', (element) => element.textContent)).includes('Super admin approval required'));
  await page.focus('[role="dialog"] button');
  await page.keyboard.down('Shift');
  await page.keyboard.press('Tab');
  await page.keyboard.up('Shift');
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Update insurance');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Close');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Details, rides & audit');
  await page.click('article[aria-label="Vehicle MH 5012"] button[aria-label="More actions"]');
  let dialogs = 0;
  page.once('dialog', async (dialog) => {
    dialogs++;
    await dialog.dismiss();
  });
  await clickText('Reactivate vehicle');
  assert.equal(dialogs, 1);
  assert.equal(requests.filter((request) => request.path.endsWith('/activate')).length, 0);
  failActivation = true;
  await page.click('article[aria-label="Vehicle MH 5012"] button[aria-label="More actions"]');
  page.once('dialog', (dialog) => dialog.accept());
  await clickText('Reactivate vehicle');
  await waitText('Reactivation requires valid, reviewed COF');
  failActivation = false;
  vehicles[0].documents = documents;
  vehicles[0].hasValidInsurance = true;
  vehicles[0].complianceStatus = 'compliant';
  await page.click('article[aria-label="Vehicle MH 5012"] button[aria-label="More actions"]');
  page.once('dialog', (dialog) => dialog.accept());
  await clickText('Reactivate vehicle');
  await waitText('Vehicle reactivated.');
  assert.equal(vehicles[0].isActive, true);
  await page.click('article[aria-label="Vehicle MH 5012"] button[aria-label="More actions"]');
  page.once('dialog', (dialog) => dialog.dismiss());
  await clickText('Deactivate vehicle');
  assert.equal(requests.filter((request) => request.method === 'DELETE').length, 0);
  await page.click('article[aria-label="Vehicle MH 5012"] button[aria-label="More actions"]');
  page.once('dialog', (dialog) => dialog.accept());
  await clickText('Deactivate vehicle');
  await waitText('Vehicle deactivated.');
  assert.equal(vehicles[0].isActive, false);
  await page.click('article[aria-label="Vehicle MH 5012"] button[aria-label="More actions"]');
  await clickText('Edit vehicle');
  await page.waitForSelector('[role="dialog"]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'More actions');

  await page.setViewport({ width: 768, height: 1024 });
  const tablet = await page.$$eval('article[aria-label^="Vehicle "]', (elements) =>
    elements.map((element) => element.getBoundingClientRect().top),
  );
  assert.ok(tablet[1] > tablet[0], 'tablet cards should stack');
  await page.setViewport({ width: 390, height: 844 });
  assert.ok(
    await page.$eval('article[aria-label="Vehicle MH 5012"]', (element) => element.scrollWidth <= element.clientWidth),
    'vehicle card should not overflow on mobile',
  );
  await clickText('Details, rides & audit');
  await page.waitForSelector('[role="dialog"]');
  await page.screenshot({ path: path.join(temporary, 'vehicle-mobile.png') });
  await page.keyboard.press('Escape');
  // A fresh page/query cache exercises loading failure and retry independently.
  failActivity = true;
  await page.reload();
  await clickText('Details, rides & audit');
  await waitText('Vehicle history could not be loaded.');
  failActivity = false;
  await clickText('Retry');
  await waitText('Completed ride fares');
  assert.deepEqual(browserErrors, []);
  await page.keyboard.press('Escape');
  await page.setViewport({ width: 1600, height: 1050 });
  await page.$eval('article[aria-label="Vehicle MH 5012"]', (element) => element.scrollIntoView());
  await page.screenshot({ path: path.join(temporary, 'vehicle-desktop.png') });
  process.stdout.write(`Vehicle UI regressions passed. Screenshots: ${temporary}\n`);
} catch (error) {
  if (page) {
    await page.screenshot({ path: path.join(temporary, 'vehicle-failed.png') });
    process.stderr.write(
      `Failed browser state: ${await page.$eval('body', (element) => element.textContent.slice(-5000))}\n`,
    );
    process.stderr.write(`Recent fixture requests: ${JSON.stringify(requests.slice(-5))}\n`);
  }
  throw error;
} finally {
  await browser?.close();
  await server.close();
  await rm(path.join(temporary, 'vite-cache'), { recursive: true, force: true });
}
