import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';

// Run against a local `npm run preview` after `npm run build`. Every API call is mocked.
const baseUrl =
  process.env.ECORIDE_QA_URL ?? 'http://127.0.0.1:4309';
assert.ok(
  ['127.0.0.1', 'localhost'].includes(
    new URL(baseUrl).hostname,
  ),
);
const resetId = '11111111-1111-4111-8111-111111111111';
const token = 'regression-reset-token';
const password = 'NewPassword123!';
const browser = await puppeteer.launch({ headless: true });

async function scenario({
  name,
  session = 'unexpired',
  rejected = false,
  pathname = '/login/reset-credentials',
}) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const requests = [];
  const errors = [];
  page.on('pageerror', (error) =>
    errors.push(error.message),
  );
  await page.evaluateOnNewDocument((kind) => {
    if (
      sessionStorage.getItem('credential-regression-seeded')
    )
      return;
    sessionStorage.setItem(
      'credential-regression-seeded',
      'true',
    );
    if (kind === 'none') return;
    localStorage.setItem(
      'ecoride_admin_token',
      'revoked-access-token',
    );
    localStorage.setItem(
      'ecoride_admin_refresh_token',
      'revoked-refresh-token',
    );
    localStorage.setItem(
      'ecoride_admin_expires_at',
      new Date(
        Date.now() +
          (kind === 'expired' ? -60_000 : 3_600_000),
      ).toISOString(),
    );
    localStorage.setItem(
      'ecoride_admin_user',
      JSON.stringify({
        id: '22222222-2222-4222-8222-222222222222',
        role: 'admin',
        accountContext: 'admin',
        adminRole: 'admin',
        firstName: 'Test',
        lastName: 'Admin',
      }),
    );
  }, session);
  await page.setRequestInterception(true);
  page.on('request', async (request) => {
    const url = new URL(request.url());
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/hubs/')
    ) {
      requests.push({
        path: url.pathname,
        data: request.postData(),
        authorization: request.headers().authorization,
      });
      const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': '*',
      };
      if (request.method() === 'OPTIONS') {
        await request.respond({ status: 204, headers });
      } else if (
        url.pathname === '/api/auth/admin-credential-reset'
      ) {
        await request.respond({
          status: rejected ? 403 : 204,
          headers,
          contentType: 'application/json',
          ...(rejected
            ? {
                body: JSON.stringify({
                  error:
                    'The reset link is invalid or expired.',
                }),
              }
            : {}),
        });
      } else {
        await request.respond({
          status: 401,
          headers,
          contentType: 'application/json',
          body: '{}',
        });
      }
    } else if (
      url.origin === new URL(baseUrl).origin ||
      url.protocol === 'data:'
    ) {
      await request.continue();
    } else {
      await request.abort();
    }
  });
  try {
    const isRecovery = pathname.startsWith(
      '/login/reset-credentials',
    );
    await page.goto(
      `${baseUrl}${pathname}${isRecovery ? `#resetId=${resetId}&token=${token}` : ''}`,
      { waitUntil: 'networkidle0' },
    );
    await page.waitForFunction(
      () => !localStorage.getItem('ecoride_admin_token'),
    );
    if (!isRecovery) {
      await page.waitForFunction(
        () => window.location.pathname === '/login',
      );
    } else {
      assert.equal(
        new URL(page.url()).pathname.replace(/\/+$/, ''),
        '/login/reset-credentials',
      );
      assert.equal(new URL(page.url()).hash, '');
      await page.waitForSelector('input[type="password"]');
      const inputs = await page.$$(
        'input[type="password"]',
      );
      assert.equal(inputs.length, 2);
      await inputs[0].type(password);
      await inputs[1].type(password);
      await page.click('button[type="submit"]');
      await page.waitForFunction(
        (failure) =>
          document.body.innerText.includes(
            failure
              ? 'The reset link is invalid or expired.'
              : 'Your password is set.',
          ),
        {},
        rejected,
      );
      const redemption = requests.find(
        (request) =>
          request.path ===
            '/api/auth/admin-credential-reset' &&
          request.data,
      );
      assert.ok(redemption);
      assert.deepEqual(JSON.parse(redemption.data), {
        resetId,
        token,
        newPassword: password,
      });
      assert.equal(redemption.authorization, undefined);
      assert.equal(
        new URL(page.url()).pathname,
        '/login/reset-credentials',
      );
      if (!rejected) {
        await page
          .locator('button')
          .filter(
            (button) =>
              button.textContent === 'Continue to login',
          )
          .click();
        await page.waitForFunction(
          () => window.location.pathname === '/login',
        );
      }
    }
    if (session !== 'none')
      assert.ok(
        requests.some(
          (request) => request.path === '/api/auth/refresh',
        ),
      );
    assert.deepEqual(errors, []);
    console.info(`PASS ${name}`);
  } finally {
    await context.close();
  }
}

try {
  await scenario({
    name: 'revoked unexpired session retains reset token and redeems',
  });
  await scenario({
    name: 'expired session retains reset token and redeems',
    session: 'expired',
  });
  await scenario({
    name: 'anonymous recipient redeems',
    session: 'none',
  });
  await scenario({
    name: 'rejected reset link keeps error visible',
    rejected: true,
  });
  await scenario({
    name: 'trailing slash recovery route survives expiry',
    pathname: '/login/reset-credentials/',
  });
  await scenario({
    name: 'protected route still navigates to login on expiry',
    pathname: '/',
  });
} finally {
  await browser.close();
}
