// Drives the Marketing Messages Drafts tab against `npm run dev` (port 3030).
// Every API call is answered from fixtures; nothing reaches a live API.
// Usage: ECORIDE_QA_URL=http://127.0.0.1:3030 node scripts/test-marketing-message-drafts.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import puppeteer from 'puppeteer';

const baseUrl = process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:3030';
const shots = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-message-drafts-'));
const user = { id: 'qa', email: 'qa@example.test', role: 'admin', accountContext: 'admin', adminRole: 'super_admin', adminRoles: ['super_admin'] };
const person = (audience, id, name) => ({ userId: id, entityId: id, audience, fullName: name, isActive: true, hasPushDevice: true, hasSmsDestination: true, hasEmailDestination: false });
const people = { rider: [person('rider', 'r1', 'Fixture Rider One'), person('rider', 'r2', 'Fixture Rider Two')], driver: [person('driver', 'd1', 'Fixture Driver One')] };
const payload = (title, recipients) => ({
  v: 1, audience: 'rider', channels: ['push'], routes: { driver: '', rider: '' },
  riderAction: { type: 'route', externalUrl: '' },
  widget: { blocks: [], actionKind: 'dismiss', dismissLabel: 'Got it', routeLabel: '', route: '' },
  title, body: `${title} body text.`, recipients,
});
const rule = (scopes, extraIds) => ({ mode: 'rules', scopes, extraIds: { driver: [], rider: [], ...extraIds } });
const draftRow = (id, title, recipients, updatedAt) => ({ id, kind: 'message', title, payload: payload(title, recipients), revision: 1, createdById: 'qa', updatedById: 'qa', updatedAt, publishedEntityId: null });

let state;
const reset = () => {
  state = {
    drafts: [
      draftRow('aaaaaaaa-0000-4000-8000-000000000001', 'Weekend offer', rule([], { rider: ['r1'] }), '2026-11-25T08:00:00Z'),
      draftRow('aaaaaaaa-0000-4000-8000-000000000002', 'Old promo', rule([{ audience: 'rider', search: '', includeInactive: false, excludedIds: [] }], {}), '2026-11-24T08:00:00Z'),
      // Over the draft size limit once restored: 25000 hand-picked ids.
      draftRow('aaaaaaaa-0000-4000-8000-000000000003', 'Huge list', rule([], { driver: Array.from({ length: 25000 }, (_, i) => 'g-' + String(i).padStart(6, '0')) }), '2026-11-23T08:00:00Z'),
    ],
    campaignTotal: 7,
    puts: [], deletes: [], campaigns: [], idQueries: [],
    conflict: false, failDelete: false, putDelay: 0,
  };
};

const browser = await puppeteer.launch({ headless: true });
let page;
const pageErrors = [];
try {
  page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && pageErrors.push(message.text().slice(0, 300)));
  await page.evaluateOnNewDocument((user) => {
    localStorage.setItem('ecoride_admin_token', 'qa-token');
    localStorage.setItem('ecoride_admin_refresh_token', 'qa-refresh');
    localStorage.setItem('ecoride_admin_expires_at', '2099-01-01T00:00:00Z');
    localStorage.setItem('ecoride_admin_user', JSON.stringify(user));
  }, user);
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url());
    const method = request.method();
    const json = (body, status = 200) => request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname.startsWith('/api/')) {
      const draftMatch = url.pathname.match(/\/admin\/creation-drafts\/message(?:\/([^/]+))?$/);
      if (draftMatch) {
        const id = draftMatch[1] && decodeURIComponent(draftMatch[1]);
        if (method === 'GET') return json(state.drafts);
        if (method === 'PUT') {
          const answer = () => {
            const body = JSON.parse(request.postData());
            state.puts.push({ id, ...body });
            const existing = state.drafts.find((d) => d.id === id);
            if (state.conflict || (existing ? existing.revision !== body.revision : body.revision !== 0))
              return json({ error: 'Another administrator changed or published this draft. Reload it before saving; your unsaved changes have been kept.' }, 409);
            const row = { ...(existing ?? { id, kind: 'message', createdById: 'qa', publishedEntityId: null }), title: body.title, payload: body.payload, revision: body.revision + 1, updatedById: 'qa', updatedAt: '2026-11-25T09:30:00Z' };
            state.drafts = [row, ...state.drafts.filter((d) => d.id !== id)];
            return json(row);
          };
          // A slow save, to check that nothing can be sent while it is in flight.
          if (state.putDelay) return void setTimeout(answer, state.putDelay);
          return answer();
        }
        if (method === 'DELETE') {
          state.deletes.push(id);
          if (state.failDelete) return json({ error: 'Database unavailable' }, 500);
          const existed = state.drafts.some((d) => d.id === id);
          state.drafts = state.drafts.filter((d) => d.id !== id);
          return existed ? request.respond({ status: 204, body: '' }) : json({ error: 'Creation draft not found.' }, 404);
        }
      }
      if (method !== 'GET') {
        if (url.pathname.endsWith('/messages/campaigns')) {
          const data = JSON.parse(request.postData());
          state.campaigns.push(data);
          state.campaignTotal++;
          return json({ ...data, id: 'campaign-' + state.campaigns.length, status: 'queued', recipientCount: data.recipients.length });
        }
        return request.abort();
      }
      let body = {};
      if (url.pathname.endsWith('/admin/me')) body = user;
      else if (url.pathname.endsWith('/admin/messages')) body = { items: [], returned: 0, offset: 0, limit: 200 };
      else if (url.pathname.endsWith('/messages/campaigns')) body = { items: [], total: state.campaignTotal, page: 1, pageSize: 50 };
      else if (url.pathname.endsWith('/messages/recipients')) {
        const audience = url.searchParams.get('audience');
        const ids = url.searchParams.getAll('ids');
        assert.ok(![...url.searchParams.keys()].some((key) => key.startsWith('ids[')), 'ids are sent as repeated keys');
        if (ids.length) {
          state.idQueries.push({ audience, count: ids.length, query: url.search });
          const items = people[audience].filter((p) => ids.includes(p.userId));
          body = { items, total: items.length, page: 1, pageSize: items.length };
        } else body = { items: people[audience], total: people[audience].length, page: 1, pageSize: 50 };
      } else if (url.pathname.endsWith('/messages/routes')) body = { rider: [], driver: [], riderWidgetEnabled: false };
      else if (url.pathname.includes('summary') || url.pathname.includes('unread-count')) body = {};
      else body = [];
      return json(body);
    }
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) || url.pathname.startsWith('/hubs')) return request.abort();
    return request.continue();
  });

  const buttons = (label) => `[...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled)`;
  const click = async (label, index = 0) => {
    await page.waitForFunction(`${buttons(label)}.length > ${index}`);
    await page.evaluate(`${buttons(label)}[${index}].click()`);
  };
  const text = () => page.evaluate(() => document.body.innerText);
  const waitText = (value) => page.waitForFunction((value) => document.body.innerText.includes(value), {}, value);
  const tabCount = (label) =>
    page.evaluate((label) => {
      const tab = [...document.querySelectorAll('[aria-label="Marketing message folders"] button, [aria-label="Marketing message folders"] [role="tab"]')].find((node) => node.textContent.trim().startsWith(label));
      return tab ? tab.textContent.replace(label, '').trim() : null;
    }, label);
  const waitTabCount = (label, count) =>
    page.waitForFunction((label, count) => {
      const tab = [...document.querySelectorAll('[aria-label="Marketing message folders"] button, [aria-label="Marketing message folders"] [role="tab"]')].find((node) => node.textContent.trim().startsWith(label));
      return tab && tab.textContent.replace(label, '').trim() === String(count);
    }, {}, label, count);
  // Waits for a snackbar not seen before; markSnackbarsSeen never touches React's DOM nodes.
  const snackbar = (tone) => page.waitForSelector(`[data-action-snackbar="${tone}"]:not([data-qa-seen])`).then((node) => node.evaluate((n) => n.innerText));
  const clearSnackbars = () => page.evaluate(() => document.querySelectorAll('[data-action-snackbar]').forEach((n) => n.setAttribute('data-qa-seen', '')));
  const rowButton = (title, label) =>
    page.evaluate((title, label) => {
      const row = [...document.querySelectorAll('tr')].find((tr) => tr.textContent.includes(title));
      [...row.querySelectorAll('button')].find((b) => b.textContent.trim() === label).click();
    }, title, label);
  const composeOpen = () => page.waitForFunction(() => document.body.innerText.includes('Compose Custom Message'));
  const composeClosed = () => page.waitForFunction(() => !document.body.innerText.includes('Compose Custom Message') && !document.body.innerText.includes('Confirm Custom Message'));
  const restored = () => page.waitForFunction(() => !document.body.innerText.includes('Loading draft recipients'));
  const setInput = (selector, value) =>
    page.$eval(selector, (node, value) => {
      const proto = node.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(node, value);
      node.dispatchEvent(new Event('input', { bubbles: true }));
    }, value);

  for (const [width, label] of [[1440, 'desktop'], [390, 'mobile']]) {
    reset();
    await page.setViewport({ width, height: 1000 });
    await page.goto(`${baseUrl}/messages/marketing?tab=drafts`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Skip guide')?.click());

    // Tabs carry both counts; the Drafts tab lists the shared drafts.
    await waitText('Saved message drafts');
    await waitTabCount('Sent', 7);
    await waitTabCount('Drafts', 3);
    assert.ok((await text()).includes('Shared with administrators · Not sent'));
    await page.screenshot({ path: `${shots}/drafts-tab-${label}.png`, fullPage: true });

    // Delete asks first; Cancel keeps the draft, confirming deletes it.
    await rowButton('Old promo', 'Delete');
    await waitText('Permanently delete draft "Old promo"?');
    await page.screenshot({ path: `${shots}/delete-confirm-${label}.png`, fullPage: true });
    await click('Cancel');
    await page.waitForFunction(() => !document.body.innerText.includes('Permanently delete draft'));
    assert.deepEqual(state.deletes, []);
    await rowButton('Old promo', 'Delete');
    await click('Delete draft');
    await page.waitForFunction(() => ![...document.querySelectorAll('tr')].some((tr) => tr.textContent.includes('Old promo')));
    assert.deepEqual(state.deletes, ['aaaaaaaa-0000-4000-8000-000000000002']);
    await waitTabCount('Drafts', 2);

    // A draft over the size limit is never sent; the message says why.
    await rowButton('Huge list', 'Continue draft');
    await composeOpen();
    await restored();
    // React StrictMode runs the restore effect twice in dev, so lookups come in whole rounds of 167.
    assert.ok(state.idQueries.length > 0 && state.idQueries.length % Math.ceil(25000 / 150) === 0, String(state.idQueries.length));
    assert.ok(state.idQueries.every((q) => q.count <= 150));
    await click('Save draft');
    const tooLarge = await snackbar('error');
    assert.ok(tooLarge.includes('too large to save'), tooLarge);
    assert.equal(state.puts.length, 0);
    await page.screenshot({ path: `${shots}/save-too-large-${label}.png`, fullPage: true });
    await clearSnackbars();
    await click('Cancel');
    await composeClosed();

    // Continue pre-fills compose; hand-picked recipients load through the ids filter.
    state.idQueries = [];
    await rowButton('Weekend offer', 'Continue draft');
    await composeOpen();
    await restored();
    await waitText('1 selected');
    assert.equal(await page.$eval('input[placeholder="Important update"]', (n) => n.value), 'Weekend offer');
    assert.deepEqual([...new Set(state.idQueries.map((q) => `${q.audience}:${q.count}`))], ['rider:1']);
    assert.ok(state.idQueries[0].query.includes('ids=r1'));
    await page.screenshot({ path: `${shots}/continue-${label}.png`, fullPage: true });

    // Another admin saved it meanwhile: a clear conflict message, form kept.
    state.drafts[0].revision = 2;
    await setInput('input[placeholder="Important update"]', 'Weekend offer v2');
    await click('Save draft');
    const conflict = await snackbar('error');
    assert.ok(conflict.includes('Another administrator changed, sent or deleted this draft'), conflict);
    assert.ok(!conflict.includes('Reload it'), 'not the raw API text');
    assert.equal(await page.$eval('input[placeholder="Important update"]', (n) => n.value), 'Weekend offer v2');
    await page.screenshot({ path: `${shots}/save-conflict-${label}.png`, fullPage: true });
    await clearSnackbars();
    // Saving again keeps the edits as a new draft.
    await click('Save draft');
    assert.ok((await snackbar('info')).includes('Draft saved'));
    const saved = state.puts.at(-1);
    assert.notEqual(saved.id, 'aaaaaaaa-0000-4000-8000-000000000001');
    assert.equal(saved.revision, 0);
    assert.equal(saved.title, 'Weekend offer v2');
    assert.equal(saved.payload.v, 1);
    assert.deepEqual(saved.payload.recipients, rule([], { rider: ['r1'] }));
    await waitTabCount('Drafts', 3);
    await page.screenshot({ path: `${shots}/save-ok-${label}.png`, fullPage: true });
    await clearSnackbars();
    // Saving once more updates the same draft at its new revision.
    await click('Save draft');
    await snackbar('info');
    assert.deepEqual([state.puts.at(-1).id, state.puts.at(-1).revision], [saved.id, 1]);
    await clearSnackbars();

    // Sending every batch removes the draft and shows Sent.
    await click('Review Message');
    await click('Send Message Now');
    await composeClosed();
    await page.waitForFunction((id) => !document.body.innerText.includes('Weekend offer v2'), {}, saved.id);
    assert.equal(state.campaigns.at(-1).title, 'Weekend offer v2');
    assert.deepEqual(state.deletes.at(-1), saved.id);
    assert.ok(page.url().includes('tab=sent'));
    await waitTabCount('Drafts', 2);
    await waitTabCount('Sent', 8);
    await waitText('Message queued for 1 recipient');
    await page.screenshot({ path: `${shots}/sent-removes-draft-${label}.png`, fullPage: true });
    // The feedback came through the navigation state; it is cleared, so a reload does not repeat it.
    const noCarriedState = () => page.waitForFunction(() => !window.history.state?.usr);
    await noCarriedState();
    await page.reload({ waitUntil: 'networkidle2' });
    await waitTabCount('Sent', 8);
    assert.ok(!(await text()).includes('Message queued'), 'success notice not repeated after reload');

    // A failed delete after sending warns; the send is not rolled back.
    await click('Compose Message');
    await composeOpen();
    await click('Riders');
    await page.waitForFunction(() => [...document.querySelectorAll('label')].some((l) => l.textContent.includes('Fixture Rider Two')));
    await page.evaluate(() => [...document.querySelectorAll('label')].find((l) => l.textContent.includes('Fixture Rider Two')).querySelector('input').click());
    await setInput('input[placeholder="Important update"]', 'Fresh news');
    await setInput('textarea[placeholder="Write the message recipients should receive..."]', 'Something new.');
    // While a save is in flight, review and send stay disabled, so a send cannot outrun the draft.
    state.putDelay = 1500;
    await click('Save draft');
    await page.waitForFunction(() => {
      const all = [...document.querySelectorAll('button')];
      const review = all.find((b) => b.textContent.trim() === 'Review Message');
      return all.some((b) => b.textContent.trim() === 'Saving draft…' && b.disabled) && review?.disabled;
    });
    await page.screenshot({ path: `${shots}/saving-blocks-review-${label}.png`, fullPage: true });
    await snackbar('info');
    state.putDelay = 0;
    assert.ok(await page.evaluate(() => ![...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Review Message').disabled));
    const fresh = state.puts.at(-1);
    assert.deepEqual([fresh.title, fresh.revision], ['Fresh news', 0]);
    await clearSnackbars();
    state.failDelete = true;
    await click('Review Message');
    await click('Send Message Now');
    await composeClosed();
    const warning = await snackbar('warning');
    assert.ok(warning.includes('The message was sent, but its draft is still listed'), warning);
    assert.ok(!warning.includes('Database unavailable'));
    assert.equal(state.campaigns.at(-1).title, 'Fresh news');
    assert.equal(state.deletes.at(-1), fresh.id);
    await waitTabCount('Drafts', 3);
    await page.screenshot({ path: `${shots}/delete-after-send-failed-${label}.png`, fullPage: true });
    await clearSnackbars();
    // Sent from the Sent tab, so the URL did not change; the state is still cleared.
    await noCarriedState();
    await page.reload({ waitUntil: 'networkidle2' });
    await waitTabCount('Sent', 9);
    assert.ok(!(await text()).includes('Message queued'), 'success notice not repeated after reload');
    assert.equal(await page.$('[data-action-snackbar="warning"]'), null, 'warning not repeated after reload');

    // The empty state when no drafts are left.
    state.failDelete = false;
    state.drafts = [];
    await page.goto(`${baseUrl}/messages/marketing?tab=drafts`, { waitUntil: 'networkidle2' });
    await waitText('No message drafts');
    await waitTabCount('Drafts', 0);
    await page.screenshot({ path: `${shots}/drafts-empty-${label}.png`, fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log('PASS: desktop/mobile Sent and Drafts counts, Drafts table, Delete with Cancel and confirm, Continue pre-fill with ids lookups (repeated keys, 150 per call), Save draft create/update, review and send disabled while saving, 409 conflict message and save-as-new, too-large message without a request, send removes the draft, failed removal warns without rollback, post-send feedback not repeated after reload (with and without a URL change), empty state. No live API writes.');
  console.log('Screenshots: ' + shots);
} catch (error) {
  await page?.screenshot({ path: `${shots}/failure.png`, fullPage: true });
  console.error('Failure screenshot: ' + `${shots}/failure.png`);
  console.error('Page errors: ' + JSON.stringify(pageErrors));
  throw error;
} finally {
  await browser.close();
}
