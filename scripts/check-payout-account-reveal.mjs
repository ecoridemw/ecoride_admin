// Focused local reveal-control fixtures. No production API requests.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const temporary = await mkdtemp(
  path.join(tmpdir(), 'ecoride-payout-reveal-'),
);
const output = path.join(
  root,
  'docs/ux-review/251026-payout-account-reveal',
);
await mkdir(output, { recursive: true });
const html = `<html><meta name="viewport" content="width=device-width,initial-scale=1"><body><div id="root" class="p-5"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {PayoutAccountNumber} from '/src/components/payout-account-number.tsx';
import api from '/src/api.ts'; import '/src/index.css';
window.requests=[];window.fail=false;window.delay=false;window.release=null;
api.defaults.adapter=async config=>{
 window.requests.push(config.url);
 if(window.delay) await new Promise(resolve=>window.release=resolve);
 if(window.fail) throw new Error('PRIVATE_ERROR');
 return {data:{unmaskedAccountNumber:config.url.includes('/disbursements/')?'888654321':'999123456'},status:200,statusText:'OK',headers:{},config};
};
const h=React.createElement;const root=createRoot(document.getElementById('root'));
window.show=(id='driver-1',kind='driver')=>root.render(h('section',{className:'rounded-xl border border-border bg-card p-5 text-foreground'},
 h('h2',{className:'mb-4 font-semibold'},kind==='driver'?'Default Payout Method':'Disbursement Account'),
 h(PayoutAccountNumber,{target:{kind,id},masked:'••••1234'})));
window.show();
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  envDir: temporary,
  cacheDir: path.join(temporary, 'cache'),
  plugins: [
    react(),
    {
      name: 'payout-fixture',
      configureServer(server) {
        server.middlewares.use(
          '/__payout_check',
          async (_req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(
              await server.transformIndexHtml(
                '/__payout_check',
                html,
              ),
            );
          },
        );
      },
    },
  ],
  define: {
    'import.meta.env.VITE_API_URL': JSON.stringify('/api'),
  },
  resolve: { alias: { '@': path.join(root, 'src') } },
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  // Compile both real consumers through the same Vite transform as the fixture.
  await server.transformRequest(
    '/src/pages/user-centre/driver-detail-page.tsx',
  );
  await server.transformRequest(
    '/src/components/driver-disbursement-operations.tsx',
  );
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const base = server.resolvedUrls.local[0];
  await page.setRequestInterception(true);
  page.on('request', (r) =>
    new URL(r.url()).origin === new URL(base).origin
      ? r.continue()
      : r.abort(),
  );
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('ecoride_admin_token', 'fixture');
    localStorage.setItem(
      'ecoride_admin_expires_at',
      new Date(Date.now() + 3600000).toISOString(),
    );
  });
  const show =
    'button[aria-label="Show payout account number"]';
  const hide =
    'button[aria-label="Hide payout account number"]';
  for (const dark of [false, true]) {
    await page.setViewport({ width: 390, height: 250 });
    await page.goto(base + '__payout_check');
    await page.waitForSelector(show);
    await page.addStyleTag({
      content:
        '*,*::before,*::after{transition:none!important;animation:none!important}',
    });
    await page.evaluate(
      (d) =>
        document.documentElement.classList.toggle(
          'dark',
          d,
        ),
      dark,
    );
    assert.equal(
      await page.evaluate(() => window.requests.length),
      0,
    );
    await page.screenshot({
      path: path.join(
        output,
        (dark ? 'dark' : 'light') + '-masked.png',
      ),
    });
    await page.click(show);
    await page.waitForSelector(hide);
    assert.match(
      await page.$eval('#root', (e) => e.textContent),
      /999123456/,
    );
    assert.equal(
      await page.evaluate(() => window.requests[0]),
      '/admin/finances/drivers/driver-1/payout-account',
    );
    await page.screenshot({
      path: path.join(
        output,
        (dark ? 'dark' : 'light') + '-revealed.png',
      ),
    });
    await page.click(hide);
    await page.waitForSelector(show);
    assert.doesNotMatch(
      await page.$eval('#root', (e) => e.textContent),
      /999123456/,
    );
    assert.equal(
      await page.evaluate(() => window.requests.length),
      1,
    );
  }
  await page.evaluate(() => {
    window.fail = true;
  });
  await page.click(show);
  await page.waitForSelector('[role="alert"]');
  assert.doesNotMatch(
    await page.$eval('#root', (e) => e.textContent),
    /PRIVATE_ERROR|999123456/,
  );
  await page.evaluate(() => {
    window.fail = false;
    window.show('payout-1', 'disbursement');
  });
  await page.waitForFunction(
    () => !document.querySelector('[role="alert"]'),
  );
  await page.click(show);
  await page.waitForSelector(hide);
  assert.match(
    await page.$eval('#root', (e) => e.textContent),
    /888654321/,
  );
  assert.equal(
    await page.evaluate(() => window.requests.at(-1)),
    '/admin/finances/disbursements/payout-1/account',
  );
  // Replacing a record clears plaintext and ignores the old request's response.
  await page.evaluate(() => {
    window.show('old');
    window.delay = true;
  });
  await page.waitForSelector(show);
  await page.click(show);
  await page.waitForFunction(() => window.release !== null);
  assert.equal(
    await page.$eval(show, (e) => e.disabled),
    true,
  );
  await page.evaluate(() => window.show('new'));
  await page.waitForFunction(
    () => !document.querySelector('button').disabled,
  );
  await page.evaluate(() => {
    window.release();
    window.delay = false;
  });
  await page.waitForFunction(() =>
    document.body.innerText.includes('••••1234'),
  );
  assert.doesNotMatch(
    await page.$eval('#root', (e) => e.textContent),
    /999123456|888654321/,
  );
  assert.deepEqual(errors, []);
  console.log(
    'PASS: masked initially, reveal/hide, per-record endpoints, safe errors, loading, record replacement; four light/dark renders.',
  );
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
