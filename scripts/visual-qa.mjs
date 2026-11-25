import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(scriptDirectory, '..');
const outputDirectory = path.resolve(
  projectDirectory,
  process.env.ECORIDE_QA_OUTPUT ?? 'artifacts/visual-qa',
);
const authenticationTimeoutMs = Number.parseInt(
  process.env.ECORIDE_QA_LOGIN_TIMEOUT_MS ?? '1200000',
  10,
);
const settleDelayMs = Number.parseInt(
  process.env.ECORIDE_QA_SETTLE_MS ?? '2500',
  10,
);
const imageFixturePath = process.env.ECORIDE_QA_IMAGE_PATH?.trim();
const persistentUserDataDirectory = process.env.ECORIDE_QA_USER_DATA_DIR?.trim();
const includePageTours = process.env.ECORIDE_QA_TOURS === '1';

const configuredPortals = [
  {
    name: 'operations',
    baseUrl: process.env.ECORIDE_QA_OPERATIONS_URL ?? 'http://localhost:3030',
    tokenKey: 'ecoride_admin_token',
    tourStoragePrefix: 'ecoride_admin:tour:',
    routes: [
      { slug: 'dashboard', pathname: '/' },
      { slug: 'live-chat', pathname: '/live-chat' },
      { slug: 'calendar', pathname: '/calendar' },
      { slug: 'pending-approvals', pathname: '/pending-approvals' },
      { slug: 'drivers', pathname: '/drivers' },
      { slug: 'riders', pathname: '/riders' },
      { slug: 'register-driver', pathname: '/drivers/new' },
      { slug: 'promotions', pathname: '/promotions' },
      { slug: 'corporate-registry', pathname: '/corporate' },
      { slug: 'marketing-showcases', pathname: '/marketing-showcases' },
      { slug: 'finances', pathname: '/finances' },
      { slug: 'transactions', pathname: '/finances/transactions' },
      { slug: 'disbursements', pathname: '/finances/disbursements' },
      { slug: 'wallet-audit', pathname: '/admin/wallets' },
      { slug: 'rides-normal', pathname: '/rides-activity?scope=normal' },
      { slug: 'rides-corporate', pathname: '/rides-activity?scope=corporate' },
      { slug: 'criticality', pathname: '/criticality' },
      { slug: 'fleets', pathname: '/fleets' },
      { slug: 'grant-admin', pathname: '/grant-admin' },
      { slug: 'super-admin', pathname: '/super-admin' },
      { slug: 'system-configs', pathname: '/system-configs' },
      { slug: 'system-messages', pathname: '/messages/system' },
      { slug: 'marketing-messages', pathname: '/messages/marketing' },
      { slug: 'account', pathname: '/account' },
    ],
  },
  {
    name: 'corporate',
    baseUrl: process.env.ECORIDE_QA_CORPORATE_URL ?? 'http://localhost:3031',
    tokenKey: 'ecoride_corporate_token',
    tourStoragePrefix: 'ecoride_corporate:tour:',
    routes: [
      { slug: 'dashboard', pathname: '/' },
      { slug: 'company-profile', pathname: '/company-detail' },
      { slug: 'rides', pathname: '/company-rides' },
      { slug: 'spending', pathname: '/company-spending' },
      { slug: 'employees', pathname: '/company-employees' },
      { slug: 'drivers', pathname: '/company-drivers' },
      { slug: 'policies', pathname: '/company-policies' },
      { slug: 'billing', pathname: '/company-billing' },
      { slug: 'grant-admin', pathname: '/grant-admin' },
      { slug: 'messages', pathname: '/messages/system' },
      { slug: 'account', pathname: '/account' },
    ],
  },
];
const requestedPortalNames = new Set(
  (process.env.ECORIDE_QA_PORTALS ?? 'operations,corporate')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
);
const portals = configuredPortals.filter((portal) => requestedPortalNames.has(portal.name));
const requestedRouteSlugs = new Set(
  (process.env.ECORIDE_QA_ROUTES ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
);

for (const portal of portals) {
  if (requestedRouteSlugs.size > 0) {
    portal.routes = portal.routes.filter((route) => requestedRouteSlugs.has(route.slug));
  }
}

if (portals.length === 0) {
  throw new Error('ECORIDE_QA_PORTALS must include operations, corporate, or both.');
}

const configuredViewports = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true },
];
const requestedViewportNames = new Set(
  (process.env.ECORIDE_QA_VIEWPORTS ?? 'desktop,mobile')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
);
const viewports = configuredViewports.filter((viewport) => requestedViewportNames.has(viewport.name));

if (viewports.length === 0) {
  throw new Error('ECORIDE_QA_VIEWPORTS must include desktop, mobile, or both.');
}

const audit = {
  startedAt: new Date().toISOString(),
  completedAt: null,
  screenshots: [],
  browserErrors: [],
  networkErrors: [],
  skippedStates: [],
};

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function log(message) {
  process.stdout.write(`[visual-qa] ${message}\n`);
}

async function findButtonByText(page, text) {
  const buttons = await page.$$('button');
  for (const button of buttons) {
    const label = await button.evaluate((element) => element.textContent?.trim() ?? '');
    if (label.includes(text)) return button;
  }
  return null;
}

async function waitForPortalAuthentication(page, portal) {
  log(`${portal.name}: waiting for login in the opened browser tab`);
  const deadline = Date.now() + authenticationTimeoutMs;
  while (Date.now() < deadline) {
    if (page.isClosed()) throw new Error(`${portal.name}: browser tab was closed before authentication completed`);
    try {
      const authenticated = await page.evaluate(
        (tokenKey) => Boolean(window.localStorage.getItem(tokenKey)) && window.location.pathname !== '/login',
        portal.tokenKey,
      );
      if (authenticated) {
        log(`${portal.name}: authenticated`);
        return;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/context was destroyed|frame got detached|execution context/i.test(message)) throw error;
    }
    await sleep(500);
  }
  throw new Error(`${portal.name}: authentication timed out after ${authenticationTimeoutMs} ms`);
}

async function openRoute(page, portal, pathname) {
  if (includePageTours) {
    await page.evaluate((tourStoragePrefix) => {
      for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
        const key = window.localStorage.key(index);
        if (key?.startsWith(tourStoragePrefix)) window.localStorage.removeItem(key);
      }
    }, portal.tourStoragePrefix);
  }
  await page.goto(new URL(pathname, portal.baseUrl).toString(), {
    waitUntil: 'domcontentloaded',
    timeout: 60_000,
  });
  await sleep(settleDelayMs);
  return page.url();
}

async function capture(page, portalName, state, viewportName) {
  const filename = `${portalName}-${state}-${viewportName}.png`;
  const filePath = path.join(outputDirectory, filename);
  await page.screenshot({ path: filePath, fullPage: true });
  audit.screenshots.push({ portal: portalName, state, viewport: viewportName, file: filename });
  log(`captured ${filename}`);
}

async function capturePortalRoutes(page, portal) {
  for (const viewport of viewports) {
    await page.setViewport(viewport);
    for (const route of portal.routes) {
      const finalUrl = await openRoute(page, portal, route.pathname);
      if (new URL(finalUrl).pathname === '/login') {
        audit.skippedStates.push(`${portal.name} ${route.slug}: session returned to login`);
        continue;
      }
      if (includePageTours) {
        const guideVisible = await page.$('[aria-label="Close page guide"]');
        if (!guideVisible) audit.skippedStates.push(`${portal.name} ${route.slug}: page guide did not become visible`);
      }
      await capture(page, portal.name, route.slug, viewport.name);
    }
  }
}

async function captureOperationsInteractions(page, portal) {
  await page.setViewport(viewports[0]);
  await openRoute(page, portal, '/drivers');

  const driverLinks = await page.$$('a[href^="/drivers/"]');
  if (driverLinks.length > 0) {
    const driverHref = await driverLinks[0].evaluate((element) => element.getAttribute('href'));
    if (driverHref) {
      await openRoute(page, portal, driverHref);
      await capture(page, portal.name, 'driver-details-corporate-favourites', 'desktop');
      await openRoute(page, portal, '/drivers');
    }
  } else {
    audit.skippedStates.push('operations driver detail: no driver row was available');
  }

  const driverCheckboxes = await page.$$('tbody input[type="checkbox"]:not(:disabled)');
  for (const checkbox of driverCheckboxes.slice(0, 2)) await checkbox.click();

  const bulkSmsButton = await findButtonByText(page, 'Send Bulk App Update SMS');
  if (bulkSmsButton) {
    await bulkSmsButton.click();
    await sleep(500);
    await capture(page, portal.name, 'bulk-sms-dialog', 'desktop');

    const recipientBadge = await findButtonByText(page, 'Phone Number');
    if (recipientBadge) {
      await recipientBadge.click();
      await sleep(300);
      await capture(page, portal.name, 'bulk-sms-recipient-portal', 'desktop');
    } else {
      audit.skippedStates.push('operations bulk SMS recipient portal: recipient badge not found');
    }
  } else {
    audit.skippedStates.push('operations bulk SMS dialog: fewer than one selectable driver was available');
  }

  await openRoute(page, portal, '/marketing-showcases');
  const createShowcaseButton = await findButtonByText(page, 'Create Showcase');
  if (createShowcaseButton) {
    await createShowcaseButton.click();
    await sleep(500);
    await capture(page, portal.name, 'marketing-showcase-editor', 'desktop');

    if (imageFixturePath) {
      const fileInput = await page.$('input[type="file"]');
      if (fileInput) {
        await fileInput.uploadFile(imageFixturePath);
        await sleep(300);
        await capture(page, portal.name, 'marketing-image-selected', 'desktop');
        const clearImageButton = await findButtonByText(page, 'Clear selected image');
        if (clearImageButton) {
          await clearImageButton.click();
          await sleep(200);
          await capture(page, portal.name, 'marketing-image-cleared', 'desktop');
        }
      }
    }
  } else {
    audit.skippedStates.push('operations marketing showcase editor: create button not found');
  }
}

await mkdir(outputDirectory, { recursive: true });
const userDataDirectory = persistentUserDataDirectory
  ? path.resolve(projectDirectory, persistentUserDataDirectory)
  : await mkdtemp(path.join(tmpdir(), 'ecoride-visual-qa-'));
if (persistentUserDataDirectory) await mkdir(userDataDirectory, { recursive: true });
let browser;

try {
  browser = await puppeteer.launch({
    headless: false,
    userDataDir: userDataDirectory,
    defaultViewport: viewports[0],
    args: ['--no-first-run', '--no-default-browser-check', '--window-size=1480,1040'],
  });

  const pages = new Map();
  for (const portal of portals) {
    const page = await browser.newPage();
    page.on('pageerror', (error) => {
      audit.browserErrors.push({ portal: portal.name, type: 'pageerror', message: error.message.slice(0, 500) });
    });
    page.on('console', (message) => {
      if (message.type() === 'error') {
        audit.browserErrors.push({ portal: portal.name, type: 'console', message: message.text().slice(0, 500) });
      }
    });
    page.on('requestfailed', (request) => {
      audit.networkErrors.push({
        portal: portal.name,
        type: 'requestfailed',
        method: request.method(),
        url: request.url().split('?')[0],
        message: request.failure()?.errorText ?? 'Request failed',
      });
    });
    page.on('response', (response) => {
      if (response.status() >= 400) {
        audit.networkErrors.push({
          portal: portal.name,
          type: 'http',
          method: response.request().method(),
          status: response.status(),
          url: response.url().split('?')[0],
        });
      }
    });
    await page.goto(new URL('/login', portal.baseUrl).toString(), {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    });
    pages.set(portal.name, page);
  }

  const initialPage = (await browser.pages())[0];
  if (initialPage && ![...pages.values()].includes(initialPage)) await initialPage.close();

  log(`${portals.map((portal) => portal.name).join(' and ')} login tab${portals.length === 1 ? ' is' : 's are'} open. Enter credentials and OTPs directly in the browser; values are not recorded.`);
  await Promise.all(portals.map((portal) => waitForPortalAuthentication(pages.get(portal.name), portal)));

  for (const portal of portals) {
    await capturePortalRoutes(pages.get(portal.name), portal);
    if (portal.name === 'operations') await captureOperationsInteractions(pages.get(portal.name), portal);
  }

  audit.completedAt = new Date().toISOString();
  await writeFile(path.join(outputDirectory, 'manifest.json'), `${JSON.stringify(audit, null, 2)}\n`);
  log(`visual capture complete: ${outputDirectory}`);
  await browser.close();
} catch (error) {
  audit.completedAt = new Date().toISOString();
  audit.browserErrors.push({ type: 'runner', message: error instanceof Error ? error.message : String(error) });
  await writeFile(path.join(outputDirectory, 'manifest.json'), `${JSON.stringify(audit, null, 2)}\n`);
  if (browser) await browser.close();
  throw error;
} finally {
  if (!persistentUserDataDirectory) await rm(userDataDirectory, { recursive: true, force: true });
}
