import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

// Draft Delete browser check (#316). Every API call is intercepted: no live API writes.
const baseUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3039';
const shots = process.env.ECORIDE_QA_SHOTS ?? '/tmp';
const user = { id: 'drafts-qa', email: 'drafts@example.test', role: 'admin', accountContext: 'admin', adminRole: 'admin', adminRoles: ['admin'] };
const catalogue = { schemaVersion: 1, timeZone: 'Africa/Blantyre', timeBuckets: ['day'],
  limits: { maxExportRows: 1000, concurrentExports: 2, exportTimeoutMinutes: 30, queryTimeoutSeconds: 60, maxGraphs: 12, maxGraphPoints: 1000, maxExportAttempts: 3 },
  datasets: [{ key: 'drivers', label: 'Drivers', description: 'Synthetic fixture.', relatedSources: [], fields: [
    { key: 'name', label: 'Name', dataType: 'string', unit: '', identity: true, source: 'Fixture', temporalMeaning: 'Fixture.', filterable: true, groupable: true, aggregations: ['none'], grains: ['entity'], relatedSources: [] },
  ] }] };
const draft = (kind, id, title) => ({ id, kind, title, payload: { version: 2, formData: { firstName: title } }, revision: 1, createdById: 'qa', updatedById: 'qa', updatedAt: '2026-11-20T10:00:00Z', publishedEntityId: null });
const drafts = {
  analytics: [draft('analytics', 'an-ok', 'Weekly rides'), draft('analytics', 'an-busy', 'Exporting report'), draft('analytics', 'an-fail', 'Broken report'), draft('analytics', 'an-gone', 'Already gone')],
  driver: [draft('driver', 'drv-1', 'Ada Banda'), draft('driver', 'drv-2', 'Chikondi Phiri')],
};
// DELETE outcome per draft id; anything not listed succeeds with 204.
const outcomes = {
  'an-busy': [409, { error: 'An export of this report is still being generated. Delete the report after the export finishes.' }],
  'an-fail': [500, { message: 'Npgsql.PostgresException 42P01: relation does not exist' }],
  'an-gone': [404, { error: 'Creation draft not found.' }],
  'drv-2': [500, { message: 'System.TimeoutException at Ecoride.API' }],
};
const deletes = [], errors = [];

const browser = await puppeteer.launch({ headless: true });
let page;
try {
  page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluateOnNewDocument((user) => {
    localStorage.setItem('ecoride_admin_token', 'qa-token');
    localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
    localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z');
    localStorage.setItem('ecoride_admin_user', JSON.stringify(user));
  }, user);
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url()); const path = url.pathname;
    if (path.startsWith('/api/')) {
      let body = [], status = 200;
      const match = path.match(/\/creation-drafts\/([^/]+)(?:\/([^/]+))?$/);
      if (match && request.method() === 'DELETE') {
        const [, kind, id] = match; deletes.push(`${kind}/${id}`);
        [status, body] = outcomes[id] ?? [204, null];
        if (status === 204 || status === 404) drafts[kind] = drafts[kind].filter((row) => row.id !== id);
        return request.respond({ status, contentType: 'application/json', body: body ? JSON.stringify(body) : '' });
      }
      if (request.method() !== 'GET') return request.abort();
      if (match) body = drafts[match[1]] ?? [];
      else if (path.endsWith('/admin/me')) body = user;
      else if (path.endsWith('/analytics/catalogue')) body = catalogue;
      else if (path.endsWith('/analytics/exports')) body = { items: [], total: 0, page: 1, pageSize: 50 };
      else if (path.includes('summary')) body = {};
      return request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) || path.startsWith('/hubs')) return request.abort();
    return request.continue();
  });

  const click = async (text, scope = 'body') => {
    const find = (text, scope) => [...(document.querySelectorAll(scope).length ? [...document.querySelectorAll(scope)].at(-1) : document).querySelectorAll('button')]
      .find((button) => button.textContent.trim() === text && !button.disabled);
    await page.waitForFunction((source, text, scope) => !!new Function(`return ${source}`)()(text, scope), {}, find.toString(), text, scope);
    await page.evaluate((source, text, scope) => new Function(`return ${source}`)()(text, scope).click(), find.toString(), text, scope);
  };
  // Clicks the Delete button on the row whose title starts with `title`.
  const deleteRow = async (title) => {
    await page.waitForFunction((title) => [...document.querySelectorAll('tbody tr')].some((row) => row.querySelector('td')?.textContent.startsWith(title)), {}, title);
    await page.evaluate((title) => [...document.querySelectorAll('tbody tr')].find((row) => row.querySelector('td')?.textContent.startsWith(title))
      .querySelectorAll('button').forEach((button) => { if (button.textContent.trim() === 'Delete') button.click(); }), title);
  };
  const rowTitles = () => page.$$eval('tbody tr td:first-child', (cells) => cells.map((cell) => cell.firstChild?.textContent ?? ''));
  const waitRows = (n) => page.waitForFunction((n) => document.querySelectorAll('tbody tr').length === n, {}, n);
  const dialog = () => page.$eval('[role="dialog"]', (node) => node.textContent);
  const snackbar = async () => (await page.waitForSelector('[data-action-snackbar-host] [role="alert"]')).evaluate((node) => node.textContent);
  const dismissSnackbar = async () => {
    await page.evaluate(() => document.querySelector('[data-action-snackbar-host] [role="alert"] button')?.click());
    await page.waitForFunction(() => !document.querySelector('[data-action-snackbar-host] [role="alert"]'));
  };
  const skipGuide = () => page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Skip guide')?.click());

  // Analytics: confirm dialog, cancel, delete with list refresh, 404 as done, 409 message, raw 500 hidden.
  await page.goto(`${baseUrl}/analytics`, { waitUntil: 'networkidle2' });
  await skipGuide();
  await click('Shared drafts');
  await waitRows(4);
  assert.equal(await page.$$eval('tbody tr', (rows) => rows.filter((row) => [...row.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Delete')).length), 4, 'Delete beside every draft for an admin');
  await deleteRow('Weekly rides');
  await page.waitForSelector('[role="dialog"]');
  const confirmText = await dialog();
  assert.ok(confirmText.includes('Delete draft') && confirmText.includes('Permanently delete draft "Weekly rides"?'), confirmText);
  await page.screenshot({ path: `${shots}/ecoride-draft-delete-confirm-1440.png`, fullPage: true });
  await click('Cancel', '[role="dialog"]');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.deepEqual(deletes, [], 'Cancel sends no DELETE');
  await deleteRow('Weekly rides');
  await click('Delete draft', '[role="dialog"]');
  await waitRows(3);
  assert.deepEqual(deletes, ['analytics/an-ok']);
  assert.ok(!(await rowTitles()).includes('Weekly rides'));

  await deleteRow('Already gone');
  await click('Delete draft', '[role="dialog"]');
  await waitRows(2);
  assert.ok(!(await page.$('[data-action-snackbar-host] [role="alert"]')), '404 is treated as already deleted');

  await deleteRow('Exporting report');
  await click('Delete draft', '[role="dialog"]');
  const conflict = await snackbar();
  assert.ok(conflict.includes('Could not delete draft') && conflict.includes('An export of this report is still being generated.'), conflict);
  assert.ok((await rowTitles()).includes('Exporting report'), 'A refused draft stays listed');
  await page.screenshot({ path: `${shots}/ecoride-draft-delete-409-1440.png`, fullPage: true });
  await dismissSnackbar();

  await deleteRow('Broken report');
  await click('Delete draft', '[role="dialog"]');
  const failure = await snackbar();
  assert.ok(failure.includes('The draft could not be deleted. Please try again.'), failure);
  assert.ok(!(await page.evaluate(() => document.body.textContent.includes('Npgsql'))), 'Raw server text is never shown');
  await dismissSnackbar();

  // Mobile layout of the same list.
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${baseUrl}/analytics`, { waitUntil: 'networkidle2' });
  await skipGuide();
  await click('Shared drafts');
  await waitRows(2);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal page scroll at 390px');
  assert.ok(await page.$$eval('tbody tr', (rows) => rows.every((row) => {
    const text = document.createRange();
    text.selectNodeContents(row.children[1]);
    const date = text.getBoundingClientRect();
    return [...row.lastElementChild.querySelectorAll('button')].every((button) => button.getBoundingClientRect().left >= date.right);
  })), 'Row actions do not cover the Last saved date at 390px');
  await deleteRow('Exporting report');
  await click('Delete draft', '[role="dialog"]');
  await snackbar();
  await page.screenshot({ path: `${shots}/ecoride-draft-delete-390.png`, fullPage: true });
  await dismissSnackbar();

  // Driver registration: server delete, local autosave and IndexedDB files of that draft only, tab count, error snackbar.
  await page.setViewport({ width: 1440, height: 1000 });
  await page.goto(`${baseUrl}/drivers/new`, { waitUntil: 'networkidle2' });
  await page.evaluate(async () => {
    localStorage.setItem('ecoride_draft_driver_registration', JSON.stringify({ version: 1, formData: { firstName: 'Ada', lastName: 'Banda' }, serverDraftId: 'drv-1', serverRevision: 1, savedAt: new Date().toISOString() }));
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('ecoride-admin-driver-registration', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('draft-files', { keyPath: 'draftId' });
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('draft-files', 'readwrite');
    for (const draftId of ['drv-1', 'drv-2']) tx.objectStore('draft-files').put({ draftId, savedAt: Date.now(), bytes: 0, files: {} });
    await new Promise((resolve) => { tx.oncomplete = resolve; });
    db.close();
  });
  await page.reload({ waitUntil: 'networkidle2' });
  await skipGuide();
  const tabLabel = () => page.evaluate(() => [...document.querySelectorAll('button, a, [role="tab"]')].find((node) => node.textContent.trim().startsWith('Drafts'))?.textContent.trim());
  await page.waitForFunction(() => [...document.querySelectorAll('button, a, [role="tab"]')].some((node) => /^Drafts\s*2$/.test(node.textContent.trim())));
  await click(await tabLabel());
  await waitRows(2);
  await deleteRow('Ada Banda');
  await click('Delete draft', '[role="dialog"]');
  await waitRows(1);
  await page.waitForFunction(() => [...document.querySelectorAll('button, a, [role="tab"]')].some((node) => /^Drafts\s*1$/.test(node.textContent.trim())));
  await new Promise((resolve) => setTimeout(resolve, 500)); // let the 300 ms autosave settle
  const local = await page.evaluate(async () => {
    const raw = localStorage.getItem('ecoride_draft_driver_registration');
    const db = await new Promise((resolve) => { const request = indexedDB.open('ecoride-admin-driver-registration', 1); request.onsuccess = () => resolve(request.result); });
    const ids = await new Promise((resolve) => { const request = db.transaction('draft-files').objectStore('draft-files').getAllKeys(); request.onsuccess = () => resolve(request.result); });
    db.close();
    return { autosaveServerId: raw ? JSON.parse(raw).serverDraftId ?? null : null, fileIds: ids };
  });
  assert.equal(local.autosaveServerId, null, 'Autosave no longer points at the deleted draft');
  assert.deepEqual(local.fileIds, ['drv-2'], 'Only the deleted draft files are evicted');
  assert.ok(deletes.includes('driver/drv-1'));

  await deleteRow('Chikondi Phiri');
  await click('Delete draft', '[role="dialog"]');
  const driverFailure = await snackbar();
  assert.ok(driverFailure.includes('The draft could not be deleted. Please try again.'), driverFailure);
  assert.ok(!(await page.evaluate(() => document.body.textContent.includes('TimeoutException'))));
  assert.ok((await rowTitles()).includes('Chikondi Phiri'));
  await page.screenshot({ path: `${shots}/ecoride-draft-delete-driver-1440.png`, fullPage: true });

  assert.deepEqual(errors, []);
  console.log('PASS: confirm and cancel, delete with list refresh, 404 as done, 409 analytics message, generic error snackbar without raw text, driver autosave and IndexedDB cleanup scoped to one draft, Drafts count drop, 1440 and 390 layouts. All API traffic intercepted.');
} catch (error) {
  if (page) await page.screenshot({ path: `${shots}/ecoride-draft-delete-failure.png`, fullPage: true });
  console.error('Fixture state:', { deletes, errors });
  throw error;
} finally {
  await browser.close();
}
