// Geometry regression on the real page; synthetic impressions only, no live changes.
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
  path.join(tmpdir(), 'ecoride-showcase-expansion-'),
);
const evidence = path.join(
  tmpdir(),
  'ecoride-showcase-expansion-qa',
);
await mkdir(evidence, { recursive: true });
const html = `<html><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';import {MemoryRouter} from 'react-router-dom';import {AuthContext} from '/src/context/auth-context-state.ts';import Showcases from '/src/pages/services/marketing-showcases-page.tsx';import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement;window.requests=[];window.fail=false;const metrics={impressions:5,uniqueViewers:2,interactions:0,ctrPercent:0,visibleMilliseconds:66342,actionsOpened:0,actionsFailed:0,lastReceivedAt:'2026-10-26T11:46:30Z'};
api.defaults.adapter=async config=>{window.requests.push(config.url);if(config.method!=='get')throw Error('Unexpected mutation');let data;
if(config.url==='/marketing-showcase-cards/admin')data=['a','b'].map((id,index)=>({id,heroText:index?'Second showcase':'New Week, New Adventures',supportingText:'The last week of the month is always a journey',backgroundStartColor:'#2563EB',textColor:'#FFFFFF',displayOrder:index,startsAt:'2026-10-26T10:00:00Z',endsAt:'2099-10-31T10:00:00Z',isActive:true,audienceMode:'allRiders',audienceCompanyIds:[],createdAt:'2026-10-26T10:00:00Z',updatedAt:'2026-10-26T10:00:00Z'}));
else if(config.url==='/corporate/companies')data={companies:[]};
else if(config.url==='/marketing-showcase-cards/admin/routes'||config.url.endsWith('color-options'))data=[];
else if(config.url.endsWith('/metrics'))data={metrics,cards:[{cardId:'a',metrics},{cardId:'b',metrics}]};
else if(config.url.endsWith('/impressions')){if(window.fail){window.fail=false;throw Error('Synthetic outage');}data={metrics,daily:[{date:'2026-10-26',impressions:5,interactions:0}],items:[{exposureId:config.url,occurredAt:'2026-10-26T11:45:41Z',receivedAt:'2026-10-26T11:46:30Z',heroText:'New Week, New Adventures',revision:'revision-long-value-for-width-regression'.repeat(5),audienceCompanyIds:[],placement:'mobile_home',visibleMilliseconds:2101,interactions:0}],totalCount:1,page:1,pageSize:20};}
else throw Error('Unexpected fixture '+config.url);return {config,data,status:200,statusText:'OK',headers:{}};};
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(AuthContext.Provider,{value:{user:{id:'fixture',role:'admin',adminRole:'super_admin',accountContext:'admin'}}},h(MemoryRouter,null,h('main',{className:'p-5'},h(Showcases))))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  cacheDir: path.join(temporary, 'vite'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'showcase-expansion-fixture',
      configureServer(server) {
        server.middlewares.use(
          '/__expansion',
          async (_req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(
              await server.transformIndexHtml(
                '/__expansion',
                html,
              ),
            );
          },
        );
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
const errors = [];
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  page.on('pageerror', (error) =>
    errors.push(error.message),
  );
  await page.setRequestInterception(true);
  page.on('request', (request) =>
    new URL(request.url()).origin === new URL(base).origin
      ? request.continue()
      : request.abort(),
  );
  const geometry = () =>
    page.evaluate(() => {
      const table = document.querySelector(
        '#table-marketing-showcases > table',
      );
      return {
        width: table.getBoundingClientRect().width,
        columns: [
          ...table.querySelectorAll(
            ':scope > thead > tr > th',
          ),
        ].map((cell) => cell.getBoundingClientRect().width),
        row: [
          ...table.querySelector(':scope > tbody > tr')
            .cells,
        ].map((cell) => cell.getBoundingClientRect().width),
      };
    });
  for (const width of [2048, 1440, 1024])
    for (const dark of [false, true]) {
      await page.setViewport({ width, height: 1000 });
      await page.goto(base + '__expansion');
      await page.waitForSelector(
        '#table-marketing-showcases > table > tbody > tr',
      );
      await page.evaluate(
        (dark) =>
          document.documentElement.classList.toggle(
            'dark',
            dark,
          ),
        dark,
      );
      const before = await geometry();
      await page.click(
        '#table-marketing-showcases > table > tbody > tr',
      );
      await page.waitForFunction(() =>
        document.body.innerText.includes(
          'Impression details',
        ),
      );
      const expanded = await geometry();
      assert.equal(expanded.columns.length, 10);
      for (let i = 0; i < before.columns.length; i++)
        assert.ok(
          Math.abs(
            expanded.columns[i] - before.columns[i],
          ) < 1,
          'Column ' + i + ' compressed at ' + width,
        );
      assert.ok(
        Math.abs(
          expanded.row.reduce((a, b) => a + b, 0) -
            expanded.width,
        ) < 1,
        'No phantom trailing column',
      );
      assert.equal(
        await page.evaluate(() => {
          const table = document.querySelector(
            '#table-marketing-showcases > table',
          );
          return (
            table
              .querySelector('td[colspan]')
              .getBoundingClientRect().width >=
            table.getBoundingClientRect().width - 1
          );
        }),
        true,
      );
      await page.screenshot({
        path: path.join(
          evidence,
          width + '-' + (dark ? 'dark' : 'light') + '.png',
        ),
        fullPage: true,
      });
      await page.click(
        '#table-marketing-showcases > table > tbody > tr',
      );
      await page.waitForFunction(
        () =>
          !document.querySelector(
            '#table-marketing-showcases > table > tbody > tr > td[colspan]',
          ),
      );
      const collapsed = await geometry();
      assert.deepEqual(collapsed.columns, before.columns);
    }
  for (const width of [768, 375]) {
    await page.setViewport({ width, height: 1000 });
    await page.goto(base + '__expansion');
    await page.waitForSelector(
      '[aria-label="More actions"]',
    );
    await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '[aria-label="More actions"]',
        ),
      ]
        .find((button) => button.getClientRects().length)
        .click(),
    );
    await page.waitForFunction(() =>
      [...document.querySelectorAll('button')].some(
        (button) =>
          button.textContent.trim() === 'Show Impressions',
      ),
    );
    await page.evaluate(() =>
      [...document.querySelectorAll('button')]
        .find(
          (button) =>
            button.textContent.trim() ===
            'Show Impressions',
        )
        .click(),
    );
    await page.waitForFunction(() =>
      document.body.innerText.includes(
        'Impression details',
      ),
    );
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          innerWidth + 1,
      ),
      'Mobile expansion stays within page',
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS actual showcase row expansion: stable column widths, full-span details, collapse parity, nested long values, responsive themes and mobile expansion. Screenshots: ' +
      evidence,
  );
} finally {
  await browser?.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
