// Isolated booking UX contract: no production requests, credentials, SMS, or rides.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-booking-qa-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {AdminRideBookingDialog} from '/src/components/admin-ride-booking-dialog.tsx'; import '/src/index.css';
const h=React.createElement; window.bookingQueries=new QueryClient({defaultOptions:{queries:{retry:false}}}); createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:window.bookingQueries},h(AdminRideBookingDialog,{corporateOnly:location.search.includes('corporate'),onClose:()=>{window.closeCount=(window.closeCount??0)+1;}})));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  envDir: temporary,
  cacheDir: path.join(temporary, 'cache'),
  plugins: [
    react(),
    {
      name: 'booking-fixture',
      configureServer(server) {
        server.middlewares.use('/__booking_qa', async (req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml('/__booking_qa', html));
        });
      },
    },
  ],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  resolve: { alias: { '@': path.join(root, 'src') } },
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 900 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('ecoride_admin_token', 'fixture');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3600000).toISOString());
  });
  const creates = [];
  const estimates = [];
  let resend = 0;
  let result;
  let refreshCalls = 0;
  let refreshStatus = 200;
  let heldRefresh;
  let riderSearchFails = false;
  let placeSearchFails = false;
  let driverSearchFails = false;
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== new URL(base).origin) return void request.abort();
    if (!url.pathname.startsWith('/api/')) return void request.continue();
    const reply = (body, status = 200) =>
      void request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.endsWith('/auth/refresh')) {
      refreshCalls++;
      if (refreshStatus === 'hold') {
        heldRefresh = request;
        return;
      }
      return reply(
        refreshStatus === 200
          ? {
              accessToken: 'rotated-access',
              refreshToken: 'rotated-refresh',
              expiresAt: new Date(Date.now() + 3600000).toISOString(),
              user: {
                id: 'fixture-admin',
                role: 'admin',
                accountContext: 'admin',
                adminRole: 'admin',
                adminRoles: ['admin'],
              },
            }
          : { error: 'Transient fixture error' },
        refreshStatus,
      );
    }
    if (url.pathname.endsWith('/riders')) {
      if (riderSearchFails) return reply({ error: 'PRIVATE_SEARCH_DETAIL' }, 503);
      if (url.searchParams.get('search') === 'Missing') return reply([]);
      return reply([
        { userId: 'rider-1', name: 'Lead Rider', phone: '+265999123456', isCorporate: true },
        { userId: 'rider-2', name: 'Consumer Rider', phone: '+265999111222', isCorporate: false },
      ]);
    }
    if (url.pathname.endsWith('/drivers')) {
      if (driverSearchFails) return reply({ error: 'PRIVATE_DRIVER_DETAIL' }, 503);
      if (url.searchParams.get('search') === 'Missing') return reply([]);
      return reply([{ driverId: 'driver-1', name: 'Available Driver', vehicle: 'Toyota · Fixture', capacity: 4 }]);
    }
    if (url.pathname.endsWith('/autocomplete')) {
      if (placeSearchFails) return reply({ error: 'PRIVATE_PLACE_DETAIL' }, 503);
      if (url.searchParams.get('input') === 'Missing') return reply({ predictions: [] });
      return reply({
        predictions: [
          { placeId: url.searchParams.get('input'), description: url.searchParams.get('input') + ' location' },
        ],
      });
    }
    if (url.pathname.includes('/places/details/'))
      return reply({
        latitude: -15.7,
        longitude: 35.0,
        formattedAddress: decodeURIComponent(url.pathname.split('/').pop()) + ' location',
      });
    if (url.pathname.endsWith('/estimate')) {
      const body = JSON.parse(request.postData());
      estimates.push(body);
      return reply({ options: [{ rideType: body.ride.rideType, pricing: { totalFare: 5000 } }] });
    }
    if (url.pathname.endsWith('/resend')) {
      resend++;
      return reply(result);
    }
    if (url.pathname === '/api/admin/ride-bookings' && request.method() === 'POST') {
      creates.push(JSON.parse(request.postData()));
      if (creates.length === 1) return reply({ error: 'INTERNAL_DETAIL_MUST_NOT_RENDER' }, 503);
      const body = creates.at(-1);
      result = {
        bookingId: 'booking-1',
        rideId: 'ride-1',
        kind: body.kind,
        status: 'requested',
        fare: 5000,
        paymentType: body.ride.paymentType,
        invitations: [
          {
            id: 'invite-1',
            name: body.leadPassenger.name || 'Guest rider',
            maskedPhone: '•••• 3456',
            isLead: true,
            deliveryStatus: 'failed',
          },
        ],
      };
      return reply(result);
    }
    if (url.pathname.endsWith('/booking-1')) return reply(result);
    return reply({ error: 'Unexpected fixture endpoint' }, 404);
  });
  const field = async (label, value, index = 0) => {
    const handle = await page.evaluateHandle(
      (label, index) =>
        [...document.querySelectorAll('label')]
          .filter((el) => el.textContent.includes(label))
          .at(index)
          ?.querySelector('input'),
      label,
      index,
    );
    await handle.asElement().focus();
    await handle.asElement().evaluate((input) => input.select());
    await page.keyboard.press('Backspace');
    await handle.asElement().type(value);
    await handle.dispose();
  };
  const button = async (text) => {
    await page.locator(`button::-p-text(${text})`).click();
  };
  const select = async (label, text) => {
    await page.waitForSelector(`button[aria-label="${label}"]`);
    if (await page.$eval(`button[aria-label="${label}"]`, (el) => el.getAttribute('aria-expanded') !== 'true')) {
      await page.locator(`button[aria-label="${label}"]`).click();
    }
    await page.locator(`[role="option"]::-p-text(${text})`).click();
  };
  const location = async (label, value) => {
    await field(label, value);
    await page.waitForFunction(
      (label) => document.querySelector(`button[aria-label="${label} search results"]`)?.getAttribute('aria-expanded') === 'true',
      {},
      label,
    );
    assert.equal(await page.evaluate(() => document.activeElement?.value), value, 'location search retains focus');
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'option');
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      (value) => document.body.innerText.includes('Selected: ' + value + ' location'),
      {},
      value,
    );
  };
  await page.goto(base + '__booking_qa');
  await field('Pickup', 'Bl');
  assert.equal(await page.$('button[aria-label="Pickup search results"]'), null, 'location threshold stays three characters');
  await field('Pickup', 'Missing');
  await page.waitForFunction(() => document.body.innerText.includes('No locations found.'));
  placeSearchFails = true;
  await field('Pickup', 'Failure');
  await page.waitForFunction(() => document.body.innerText.includes('Location search is unavailable.'));
  assert(!(await page.content()).includes('PRIVATE_PLACE_DETAIL'));
  placeSearchFails = false;
  await button('Retry search');
  await page.waitForSelector('[role="option"]');
  await field('Pickup', 'Blantyre');
  await page.waitForSelector('[role="option"]');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.closeCount ?? 0), 0);
  await page.evaluate(() => window.bookingQueries.invalidateQueries({ queryKey: ['bookingPlaces'] }));
  assert.equal(await page.$('[role="option"]'), null, 'refresh must not reopen dismissed locations');
  await page.keyboard.type(' Central');
  assert.equal(await page.$('[role="option"]'), null, 'old place results disappear before debounce');
  await page.waitForSelector('[role="option"]');
  await field('Destination', 'Limbe');
  await page.waitForSelector('[role="option"]');
  assert.equal(await page.$eval('button[aria-label="Pickup search results"]', el => el.getAttribute('aria-expanded')), 'false');
  await button('Add stop');
  await location('Stop 1', 'Zingwangwa');
  await button('Add stop');
  await location('Stop 2', 'Chichiri');
  await button('Remove stop 1');
  assert(await page.evaluate(() => document.body.innerText.includes('Selected: Chichiri location')));
  await button('Remove stop 1');
  await field('Search available drivers', 'Available');
  await page.waitForFunction(() => document.querySelector('button[aria-label="Driver preference"]')?.getAttribute('aria-expanded') === 'true');
  assert.equal(await page.evaluate(() => document.activeElement?.value), 'Available');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.closeCount ?? 0), 0);
  await page.evaluate(() => window.bookingQueries.invalidateQueries({ queryKey: ['bookingDrivers'] }));
  assert.equal(await page.$('[role="option"]'), null, 'refresh must not reopen dismissed drivers');
  await field('Search available drivers', 'Missing');
  await page.waitForFunction(() => document.body.innerText.includes('No matching available drivers.'));
  assert.equal(await page.$$eval('[role="option"]', options => options.length), 1, 'automatic matching remains available');
  driverSearchFails = true;
  await field('Search available drivers', 'Failure');
  await page.waitForFunction(() => document.body.innerText.includes('Driver search is temporarily unavailable.'));
  assert(!(await page.content()).includes('PRIVATE_DRIVER_DETAIL'));
  driverSearchFails = false;
  await field('Search available drivers', 'Available');
  await page.waitForSelector('[role="option"]::-p-text(Available Driver)');
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'option');
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.activeElement?.textContent.includes('Available Driver'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('[role="option"]'));
  await select('Driver preference', 'Find a driver automatically');
  await field('Phone number', '+265999123456');
  await location('Pickup', 'Blantyre');
  await location('Destination', 'Limbe');
  await button('Review fare and booking');
  await page.waitForFunction(() => document.body.innerText.includes('Estimated fare:'));
  await button('Confirm booking');
  await page.waitForFunction(() => document.body.innerText.includes('Retry booking safely'));
  assert(!(await page.content()).includes('INTERNAL_DETAIL_MUST_NOT_RENDER'));
  await button('Retry booking safely');
  await page.waitForFunction(() => document.body.innerText.includes('Ride booked'));
  assert.equal(creates.length, 2);
  assert.deepEqual(creates[0], creates[1]);
  assert.equal(creates[0].maximumFare, 5000);
  assert.equal(creates[0].leadPassenger.userId, undefined);
  assert.equal(creates[0].corporatePayerUserId, undefined);
  await button('Resend SMS link');
  await page.waitForFunction(() => !document.querySelector('button:disabled'));
  assert.equal(resend, 1);
  await page.screenshot({ path: '/tmp/ecoride-booking-desktop.png', fullPage: true });
  await page.goto(base + '__booking_qa?corporate');
  await page.setViewport({ width: 390, height: 844 });
  assert(await page.$eval('button[aria-label="Booking type"]', (button) => button.disabled));
  await field('Search riders', 'Missing', 0);
  await page.waitForFunction(() => document.body.innerText.includes('No matching riders.'));
  assert.equal(await page.$('[role="option"]'), null);
  riderSearchFails = true;
  await field('Search riders', 'Failure', 0);
  await page.waitForFunction(() => document.body.innerText.includes('Rider search is unavailable.'));
  assert(!(await page.content()).includes('PRIVATE_SEARCH_DETAIL'));
  riderSearchFails = false;
  await button('Retry search');
  await page.waitForSelector('[role="option"]');
  assert.equal(
    await page.$$eval('[role="option"]', (options) => options.length),
    2,
    'lead rider search allows corporate and consumer riders',
  );
  await field('Pickup', '');
  assert.equal(await page.$('[role="option"]'), null, 'leaving the rider search closes results');
  await field('Search riders', 'Lead', 0);
  await page.waitForSelector('[role="option"]');
  assert.equal(
    await page.$eval('button[aria-label="Matching riders"]', (el) => el.getAttribute('aria-expanded')),
    'true',
  );
  assert.equal(await page.evaluate(() => document.activeElement?.value), 'Lead', 'search retains typing focus');
  await page.screenshot({ path: '/tmp/ecoride-booking-rider-results.png', fullPage: true });
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.closeCount ?? 0), 0, 'Escape closes results before the modal');
  assert.equal(await page.$('[role="option"]'), null);
  await page.keyboard.type(' Rider');
  await page.waitForSelector('[role="option"]');
  assert.equal(await page.evaluate(() => document.activeElement?.value), 'Lead Rider');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'option');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('[role="option"]'));
  await page.locator('button::-p-text(Change rider)').waitHandle();
  await field('Search riders', 'Lead', 1);
  await page.waitForSelector('[role="option"]');
  assert.equal(
    await page.$$eval('[role="option"]', (options) => options.length),
    1,
    'company payer search excludes consumer riders',
  );
  await page.locator('[role="option"]::-p-text(Lead Rider)').click();
  await location('Pickup', 'Blantyre');
  await location('Destination', 'Limbe');
  await button('Review fare and booking');
  await page.waitForFunction(() => document.body.innerText.includes('Estimated fare:'));
  assert.equal(estimates.at(-1).kind, 'corporate');
  assert.equal(estimates.at(-1).corporatePayerUserId, 'rider-1');
  assert.equal(estimates.at(-1).ride.paymentType, 'corporate');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: '/tmp/ecoride-booking-mobile.png', fullPage: true });
  await page.evaluate(async () => {
    window.bookingSessionApi = await import('/src/api.ts');
    localStorage.setItem('ecoride_admin_refresh_token', 'fixture-refresh');
  });
  const tokens = await page.evaluate(() =>
    Promise.all([
      window.bookingSessionApi.getValidAdminAccessToken(true),
      window.bookingSessionApi.getValidAdminAccessToken(true),
    ]),
  );
  assert.deepEqual(tokens, ['rotated-access', 'rotated-access']);
  assert.equal(refreshCalls, 1);
  refreshStatus = 503;
  await page.evaluate(() => window.bookingSessionApi.getValidAdminAccessToken(true).catch(() => null));
  assert.equal(await page.evaluate(() => localStorage.getItem('ecoride_admin_refresh_token')), 'rotated-refresh');
  refreshStatus = 'hold';
  const pending = page.evaluate(() => window.bookingSessionApi.getValidAdminAccessToken(true).catch(() => null));
  for (let attempt = 0; !heldRefresh && attempt < 500; attempt++)
    await new Promise((resolve) => setTimeout(resolve, 10));
  assert(heldRefresh, 'Refresh request reached the fixture');
  await page.evaluate(() => {
    history.replaceState({}, '', '/login');
    window.bookingSessionApi.clearAdminSessionStorage();
  });
  await heldRefresh.respond({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      accessToken: 'late-access',
      refreshToken: 'late-refresh',
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      user: { id: 'fixture-admin', role: 'admin', accountContext: 'admin', adminRole: 'admin' },
    }),
  });
  await pending;
  assert.equal(await page.evaluate(() => localStorage.getItem('ecoride_admin_token')), null);
  assert.deepEqual(errors, []);
  console.log(
    'Booking browser checks passed: guest, safe retry, fare cap, SMS resend, corporate payer, automatic rider/location/stop/driver results, thresholds, background refresh dismissal, retained focus, empty/error/retry, keyboard selection, outside dismissal, responsive primitives; credential rotation, shared refresh, transient failure, and logout race.',
  );
} finally {
  await browser?.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
