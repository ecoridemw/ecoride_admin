import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

const baseUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3039';
const browser = await puppeteer.launch({ headless: true });
let page;
const user = { id: 'analytics-qa', email: 'analytics@example.test', role: 'admin', accountContext: 'admin', adminRole: 'super_admin', adminRoles: ['super_admin'] };
const fields = [
  ['id', 'ID', 'string', '', true], ['name', 'Name', 'string', '', true], ['phone', 'Phone', 'string', '', true], ['email', 'Email', 'string', '', true],
  ['joined_at', 'Joined / created', 'date'], ['status', 'Current status', 'string'], ['approval_status', 'Approval status', 'string'], ['activity_at', 'Activity date', 'date'],
  ['requested_at', 'Requested at', 'date'], ['ride_status', 'Ride status', 'string'], ['payment_type', 'Payment method', 'string'], ['code', 'Promotion code', 'string'],
  ['entities', 'Distinct entities', 'number', 'entity'], ['rides', 'Rides', 'number', 'ride'], ['completed_rides', 'Completed rides', 'number', 'ride'], ['cancelled_rides', 'Cancelled rides', 'number', 'ride'],
  ['earnings_mwk', 'Driver entitlement', 'number', 'MWK'], ['payouts_mwk', 'Successful driver payouts', 'number', 'MWK'], ['fare_mwk', 'Completed gross service fare', 'number', 'MWK'], ['rider_payable_mwk', 'Completed rider payable', 'number', 'MWK'],
  ['wallet_spend_mwk', 'Wallet ride spend', 'number', 'MWK'], ['discount_mwk', 'Completed promotion discount', 'number', 'MWK'], ['acquisitions', 'Promotion acquisitions', 'number', 'acquisition'],
  ['awards', 'Awards', 'number', 'award'], ['awarded_mwk', 'Awarded credit', 'number', 'MWK'], ['credited_mwk', 'Credited reward', 'number', 'MWK'], ['consumed_mwk', 'Net consumed credit', 'number', 'MWK'],
].map(([key, label, dataType, unit = '', identity = false]) => ({ key, label, dataType, unit, identity, source: 'Synthetic QA fixture', temporalMeaning: 'Synthetic QA facts in the selected activity period.', filterable: true,
  groupable: dataType !== 'number', aggregations: dataType === 'number' ? ['none', 'sum', 'avg', 'min', 'max', 'count', 'distinct_count'] : ['none', 'min', 'max', 'count', 'distinct_count'], grains: ['entity', 'related', 'summary'] }));
const catalogue = { schemaVersion: 1, timeZone: 'Africa/Blantyre', timeBuckets: ['hour', 'day', 'week', 'month', 'year'],
  limits: { maxExportRows: 1000000, concurrentExports: 2, exportTimeoutMinutes: 30, queryTimeoutSeconds: 60, maxGraphs: 12, maxGraphPoints: 1000, maxExportAttempts: 3 },
  datasets: ['drivers', 'riders', 'rides', 'promotions', 'rewards'].map(key => {
    const relatedSources = key === 'rides' ? [] : key === 'drivers' ? ['rides', 'payouts', 'ledger'] : ['rides'];
    return { key, label: key[0].toUpperCase() + key.slice(1), description: `Synthetic ${key} fixture data.`, relatedSources,
      fields: fields.map(field => ({ ...field, relatedSources: field.identity || ['status', 'joined_at', 'entities', 'activity_at', 'payment_type'].includes(field.key) ? relatedSources : field.key === 'payouts_mwk' ? ['payouts'] : ['rides'] })) };
  }) };
const period = { from: '2026-09-30T22:00:00Z', to: '2026-10-31T22:00:00Z', timeZone: 'Africa/Blantyre' };
const drafts = new Map(); const jobs = []; const writes = []; const queries = []; const graphQueries = []; const exportRequests = []; const errors = [];
let failExportOnce = false, conflictOnce = false, queryError = false;
const result = (definition, pageNumber = 1, pageSize = 50, graph) => {
  const groups = graph ? graph.groupings ?? definition.groupings : definition.groupings;
  const sourceColumns = graph ? graph.columns ?? definition.columns : definition.columns;
  const columns = [...groups.map(group => ({ key: group.key, label: 'Activity day', dataType: 'date', unit: '', identity: false })), ...sourceColumns.map(column => {
    const field = fields.find(field => field.key === column.field);
    return { key: column.key, label: column.label || field?.label || column.field, dataType: field?.dataType ?? 'number', unit: field?.unit ?? '', identity: field?.identity ?? false, nullReason: 'Required evidence is unavailable.' };
  })];
  const total = graph ? 8 : 101;
  const all = Array.from({ length: total }, (_, index) => Object.fromEntries([['_row_key', `fixture-${index}`], ...columns.map(column => [column.key, column.dataType === 'date' ? `2026-10-${String(index % 20 + 1).padStart(2, '0')}T10:00:00Z` : column.dataType === 'number' ? (total - index) * (column.unit === 'MWK' ? 100 : 1) : column.key === 'name' ? `Fixture account ${String(index + 1).padStart(3, '0')}` : 'completed'])]));
  return { columns, rows: graph ? all : all.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), total, page: pageNumber, pageSize, period, generatedAt: '2026-10-20T12:00:00Z', warnings: [] };
};

try {
  page = await browser.newPage(); await page.setViewport({ width: 1440, height: 1000 });
  page.on('pageerror', error => errors.push(error.message));
  await page.evaluateOnNewDocument(user => {
    localStorage.setItem('ecoride_admin_token', 'qa-token'); localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
    localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z'); localStorage.setItem('ecoride_admin_user', JSON.stringify(user));
  }, user);
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url()); const path = url.pathname;
    if (path.startsWith('/api/')) {
      let body = [], status = 200;
      const payload = request.postData() ? JSON.parse(request.postData()) : undefined;
      if (path.endsWith('/admin/me')) body = user;
      else if (path.endsWith('/analytics/catalogue')) body = catalogue;
      else if (path.includes('/creation-drafts/analytics')) {
        if (request.method() === 'GET') body = [...drafts.values()];
        else if (request.method() === 'PUT') {
          writes.push(payload); const id = path.split('/').at(-1); const old = drafts.get(id);
          if (conflictOnce) { conflictOnce = false; status = 409; body = { error: 'Another administrator changed this report. Your unsaved settings have been kept.' }; }
          else if ((old?.revision ?? 0) !== payload.revision) { status = 409; body = { error: 'Draft revision conflict.' }; }
          else { body = { id, kind: 'analytics', ...payload, revision: payload.revision + 1, createdById: 'qa', updatedById: 'qa', updatedAt: '2026-10-20T12:00:00Z', publishedEntityId: null }; drafts.set(id, body); }
        } else return request.abort();
      } else if (path.endsWith('/analytics/query')) {
        queries.push(payload); const draft = drafts.get(payload.draftId);
        if (queryError) { status = 503; body = { error: 'Analytics is temporarily unavailable. Please retry.' }; }
        else body = result(draft.payload, payload.page, payload.pageSize);
      } else if (path.endsWith('/analytics/graphs/query')) {
        graphQueries.push(payload); const draft = drafts.get(payload.draftId); const graph = draft.payload.graphs.find(graph => graph.key === payload.graphKey); body = result(draft.payload, 1, 1000, graph);
      } else if (path.endsWith('/analytics/exports')) {
        if (request.method() === 'GET') body = { items: jobs, total: jobs.length, page: 1, pageSize: 50 };
        else if (request.method() === 'POST') {
          exportRequests.push(payload);
          if (failExportOnce) { failExportOnce = false; status = 503; body = { error: 'Export queue temporarily unavailable. Retry this export.' }; }
          else {
            const draft = drafts.get(payload.draftId); body = { id: `job-${jobs.length + 1}`, ...payload, title: draft.title, status: 'queued', rowsWritten: 0, totalRows: null, createdAt: '2026-10-20T12:00:00Z', persistenceMode: 'permanent', effectiveExpiresAt: null, period };
            jobs.unshift(body); status = 202;
          }
        } else return request.abort();
      } else if (path.includes('/analytics/exports/') && path.endsWith('/download')) return request.respond({ status: 200, contentType: 'text/csv', body: 'Synthetic QA export\n' });
      else if (request.method() !== 'GET') return request.abort();
      else if (path.includes('summary')) body = {};
      return request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) || path.startsWith('/hubs')) return request.abort();
    return request.continue();
  });
  const click = async (text, scope = 'body') => {
    await page.waitForFunction((text, scope) => { const roots = [...document.querySelectorAll(scope)]; const root = scope === '[role="dialog"]' ? roots.at(-1) : roots[0]; return root && [...root.querySelectorAll('button')].some(button => (button.textContent.trim() === text || button.getAttribute('aria-label') === text) && !button.disabled); }, {}, text, scope);
    await page.evaluate((text, scope) => { const roots = [...document.querySelectorAll(scope)]; const root = scope === '[role="dialog"]' ? roots.at(-1) : roots[0]; [...root.querySelectorAll('button')].find(button => (button.textContent.trim() === text || button.getAttribute('aria-label') === text) && !button.disabled).click(); }, text, scope);
  };
  const fill = async (label, value) => {
    const id = await page.evaluate(label => [...document.querySelectorAll('label[for]')].find(node => node.textContent.trim() === label)?.htmlFor, label);
    assert.ok(id, `Missing labelled input: ${label}`); const selector = `[id="${id}"]`;
    await page.focus(selector); await page.$eval(selector, node => node.select()); await page.keyboard.press('Backspace'); await page.type(selector, value);
    assert.equal(await page.$eval(selector, node => node.value), value);
  };
  const open = async () => { await page.goto(`${baseUrl}/analytics`, { waitUntil: 'networkidle2' }); await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === 'Skip guide')?.click()); };
  await open();
  await click('Configure analytics'); await click('Rows represent', '[role="dialog"]'); await click('One row per related record', '[role="dialog"]');
  await click('Related records', '[role="dialog"]'); await click('payouts', '[role="dialog"]'); await click('Field 1', '[role="dialog"]');
  assert.ok(!(await page.$$eval('[role="dialog"] [role="option"]', nodes => nodes.map(node => node.textContent))).some(text => text.includes('Completed rides')));
  await click('Name', '[role="dialog"]'); await click('Cancel', '[role="dialog"]'); await click('Discard changes', '[role="dialog"]');
  await click('Generate preview'); await page.waitForSelector('#table-analytics-preview');
  assert.equal(writes.length, 1); assert.equal(writes[0].payload.dataset, 'drivers'); assert.equal(writes[0].payload.period.preset, 'month');
  await click('Columns (5/5)');
  await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] label')].find(label => label.textContent.trim() === 'Name').querySelector('input').click());
  await click('Done', '[role="dialog"]');
  assert.equal(await page.$$eval('#table-analytics-preview th', nodes => nodes.length), 4);
  await page.evaluate(() => [...document.querySelectorAll('#table-analytics-preview th button')].find(button => button.textContent.includes('Driver entitlement')).click());
  await page.waitForFunction(() => document.querySelector('#table-analytics-preview th[aria-sort="ascending"]')?.textContent.includes('Driver entitlement'));
  assert.equal([...drafts.values()][0].payload.sort[0].key, 'earnings_mwk');
  await click('Next'); await page.waitForFunction(() => document.querySelector('#table-analytics-preview tbody')?.textContent.includes('5,000'));
  assert.equal(queries.at(-1).page, 2);
  await click('Add graph'); await fill('Graph title', 'Rides by day');
  await click('Group 1', '[role="dialog"]');
  assert.ok(!(await page.$$eval('[role="dialog"] [role="option"]', nodes => nodes.map(node => node.textContent.trim()))).some(text => ['Name', 'Phone', 'Email', 'ID'].includes(text)));
  await click('Activity date', '[role="dialog"]');
  await click('Apply and generate', '[role="dialog"]'); await page.waitForSelector('[aria-label="Embedded analytics graphs"]');
  assert.equal(graphQueries.length, 1); assert.ok([...drafts.values()][0].payload.graphs[0].columns.every(column => !['name', 'phone', 'email', 'id'].includes(column.field)));
  assert.ok(await page.$eval('[aria-label="Embedded analytics graphs"] > section', node => node.getBoundingClientRect().width > 900));
  await click('Edit', '[aria-label="Embedded analytics graphs"]'); await click('Available width', '[role="dialog"]'); await click('Half width — two per row', '[role="dialog"]'); await click('Apply and generate', '[role="dialog"]');
  await click('Add graph'); await fill('Graph title', 'Second graph'); await click('Available width', '[role="dialog"]'); await click('Half width — two per row', '[role="dialog"]'); await click('Apply and generate', '[role="dialog"]');
  await page.waitForFunction(() => document.querySelectorAll('[aria-label="Embedded analytics graphs"] > section').length === 2);
  await page.waitForFunction(() => document.querySelectorAll('.recharts-surface').length >= 2);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === '50')?.click());
  await click('10');
  await page.waitForFunction(() => document.querySelectorAll('#table-analytics-preview tbody tr').length === 10);
  await page.screenshot({ path: '/tmp/ecoride-analytics-desktop.png', fullPage: true });
  const desktopWidths = await page.$$eval('[aria-label="Embedded analytics graphs"] > section', nodes => nodes.map(node => node.getBoundingClientRect().width));
  assert.ok(desktopWidths.every(width => width > 300 && width < 700));
  await page.$eval('[aria-label="Embedded analytics graphs"]', node => node.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: '/tmp/ecoride-analytics-desktop-graphs.png', fullPage: true });
  await click('Show graph data table'); assert.ok(await page.$('[aria-label="Embedded analytics graphs"] table'));
  failExportOnce = true; await click('Export CSV'); await page.waitForFunction(() => document.body.textContent.includes('Export queue temporarily unavailable'));
  await click('Export CSV'); await page.waitForSelector('#table-analytics-exports');
  assert.equal(exportRequests.length, 2); assert.equal(exportRequests[0].requestId, exportRequests[1].requestId); assert.equal(exportRequests[0].revision, exportRequests[1].revision);
  assert.ok(await page.$eval('#table-analytics-exports', node => node.textContent.includes('Kept indefinitely')));
  jobs[0].status = 'expired'; jobs[0].expiredAt = '2026-10-20T12:00:00Z';
  await click('Analytics'); await click('Exports'); await page.waitForFunction(() => document.querySelector('#table-analytics-exports')?.textContent.includes('Expired'));
  assert.ok(await page.$eval('#table-analytics-exports button', node => node.disabled));
  await click('Analytics'); await click('Configure analytics'); await fill('Column label 1', 'Unsaved label retained');
  conflictOnce = true; await click('Save draft', '[role="dialog"]'); await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.textContent.includes('Another administrator changed this report'));
  assert.equal(await page.$eval('[role="dialog"] input[placeholder="Name"]', node => node.value), 'Unsaved label retained');
  await click('Cancel', '[role="dialog"]');
  await click('Save as copy');
  await page.waitForFunction(() => document.body.textContent.includes('Shared draft saved'));
  assert.equal(drafts.size, 2);
  await click('Shared drafts'); await click('Continue draft'); await page.waitForSelector('#table-analytics-preview');
  queryError = true; await click('Generate preview'); await page.waitForFunction(() => document.body.textContent.includes('Analytics is temporarily unavailable'));
  queryError = false; await click('Retry'); await page.waitForSelector('#table-analytics-preview');
  for (const viewport of [{ width: 1024, height: 900 }, { width: 390, height: 844, isMobile: true, hasTouch: true }]) {
    await page.setViewport(viewport); await open(); await click('Shared drafts'); await click('Continue draft'); await page.waitForSelector('#table-analytics-preview');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: `/tmp/ecoride-analytics-${viewport.width}.png`, fullPage: true });
    await page.$eval('[aria-label="Embedded analytics graphs"]', node => node.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: `/tmp/ecoride-analytics-graphs-${viewport.width}.png`, fullPage: true });
    await click('Configure analytics'); await page.waitForSelector('[role="dialog"]');
    assert.ok(await page.$eval('[role="dialog"]', node => node.getBoundingClientRect().width <= innerWidth));
    await page.screenshot({ path: `/tmp/ecoride-analytics-editor-${viewport.width}.png`, fullPage: true });
    await page.keyboard.press('Escape');
  }
  await page.setViewport({ width: 1440, height: 1000 }); await open();
  for (const dataset of ['riders', 'rides', 'promotions', 'rewards']) {
    await click('Data source'); await click(dataset[0].toUpperCase() + dataset.slice(1)); await click('Generate preview'); await page.waitForSelector('#table-analytics-preview');
    assert.equal([...drafts.values()].at(-1).payload.dataset, dataset);
  }
  assert.deepEqual(errors, []);
  console.log('PASS: Analytics drafts, column visibility, global sort/page contracts, paired graphs, export request retry, retention, conflict input preservation, error recovery, desktop/tablet/mobile. All API traffic intercepted.');
} catch (error) {
  if (page) await page.screenshot({ path: '/tmp/ecoride-analytics-fixture-failure.png', fullPage: true });
  console.error('Fixture state:', { writes: writes.length, queries: queries.length, graphs: graphQueries.length, exports: exportRequests.length, errors });
  throw error;
} finally { await browser.close(); }
