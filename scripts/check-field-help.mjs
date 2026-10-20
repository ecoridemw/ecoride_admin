import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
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
const temporary = await fs.mkdtemp(
  path.join(tmpdir(), 'ecoride-field-help-'),
);
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {AuthContext} from '/src/context/auth-context-state.ts';
import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';
import {AdminSidePanel} from '/src/components/admin-side-panel.tsx';
import {InputControl,TextAreaField} from '/src/components/form-controls.tsx';
import {DataSelector} from '/src/components/data-selector.tsx';
import {SendCustomMessageDialog} from '/src/components/send-custom-message-dialog.tsx';
import RegisterDriver from '/src/pages/user-centre/register-driver-page.tsx';
import Promotions from '/src/pages/services/promotions-page.tsx';
import api from '/src/api.ts'; import '/src/index.css';
const h=React.createElement; window.requests=[]; window.submits=0;
api.defaults.adapter=async config=>{
 const {method,url}=config; window.requests.push({method,url}); let data=[];
 if(method!=='get') throw new Error('Unexpected write '+url);
 if(url==='/vehicle-catalog/assets') data={schemaVersion:1,version:'a'.repeat(64),makes:[{id:'toyota',name:'Toyota',aliases:[],models:[{name:'vitz',displayName:'Vitz',vehicleType:'hatchback',capacity:4}]}]};
 else if(url.includes('/messages/recipients')) data={items:[],total:0,page:1,pageSize:50};
 else if(url.includes('/messages/routes')) data={rider:[],driver:[]};
 else if(url.includes('/stats')) data={days:30,totalRedemptions:0,totalDiscountMwk:0,totalOriginalFareMwk:0,totalActualFareMwk:0,topPromos:[],dailyUsage:[]};
 return {data,status:200,statusText:'OK',headers:{},config};
};
function Controls(){const [value,setValue]=React.useState('12'); const [expression,setExpression]=React.useState('fare / rides'); const [choice,setChoice]=React.useState('one');
 return h(AdminSidePanel,{open:true,onClose:()=>{},size:'lg'},h('form',{className:'space-y-4 p-5',onSubmit:e=>{e.preventDefault();window.submits++;}},
 h('label',{htmlFor:'number'},'Amount'),h(InputControl,{id:'number',type:'number',value,onChange:e=>setValue(e.target.value),onClear:()=>setValue(''),helpTitle:'Amount',helpText:'Amount help remains separate from the clear control.'}),
 h(DataSelector,{label:'Choice',value:choice,onChange:setChoice,options:[{value:'one',label:'First option'},{value:'two',label:'Second option'}],helpText:'Choice help preserves the selected option and arrow.'}),
 h(TextAreaField,{label:'Expression',value:expression,onChange:setExpression,helpText:'Expression help preserves the current formula.',rows:2}),
 h('button',{type:'submit'},'Submit fixture')));
}
const mode=new URLSearchParams(location.search).get('mode');
const component=mode==='driver'?h(RegisterDriver):mode==='promotions'?h(Promotions):mode==='messages'?h(SendCustomMessageDialog,{onClose:()=>{}}):h(Controls);
const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AuthContext.Provider,{value:{user:{id:'qa',role:'admin',accountContext:'admin',adminRole:'super_admin'}}},h(MemoryRouter,null,h(AdminDialogProvider,null,component)))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  envDir: temporary,
  cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'field-help-fixture',
      configureServer(server) {
        server.middlewares.use(
          '/__field-help',
          async (req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(
              await server.transformIndexHtml(
                '/__field-help',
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
try {
  await server.listen();
  browser = await puppeteer.launch({ headless: true });
  const base =
    server.resolvedUrls.local[0] + '__field-help';
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) =>
    errors.push(error.message),
  );
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname))
      return request.abort();
    return request.continue();
  });
  const click = async (text) => {
    await page.waitForFunction(
      (text) =>
        [...document.querySelectorAll('button')].some(
          (b) =>
            b.textContent.trim() === text && !b.disabled,
        ),
      {},
      text,
    );
    await page.evaluate(
      (text) =>
        [...document.querySelectorAll('button')]
          .find(
            (b) =>
              b.textContent.trim() === text && !b.disabled,
          )
          .click(),
      text,
    );
  };
  const help = async (title) => {
    const selector =
      'button[aria-label=' +
      JSON.stringify('About ' + title) +
      ']';
    await page.waitForSelector(selector, { visible: true });
    await page.click(selector);
    await page.waitForFunction(
      (title) =>
        document
          .querySelector('[data-action-snackbar="info"]')
          ?.textContent.includes(title),
      {},
      title,
    );
    assert.equal(
      await page.$$eval(
        '[data-action-snackbar]',
        (nodes) => nodes.length,
      ),
      1,
    );
    assert.equal(
      await page.$eval('[data-action-snackbar]', (node) =>
        node.getAttribute('role'),
      ),
      'status',
    );
    assert.equal(
      await page.evaluate(() =>
        document.activeElement?.getAttribute('aria-label'),
      ),
      'About ' + title,
    );
  };
  const noOverlap = async (first, second) =>
    assert.equal(
      await page.evaluate(
        (first, second) => {
          const a = document
              .querySelector(first)
              .getBoundingClientRect(),
            b = document
              .querySelector(second)
              .getBoundingClientRect();
          return (
            a.right <= b.left ||
            b.right <= a.left ||
            a.bottom <= b.top ||
            b.bottom <= a.top
          );
        },
        first,
        second,
      ),
      true,
    );
  for (const width of [1440, 390]) {
    await page.setViewport({ width, height: 1100 });
    await page.goto(base, { waitUntil: 'networkidle0' });
    await help('Amount');
    await noOverlap(
      '[aria-label="About Amount"]',
      '[aria-label="Clear field"]',
    );
    await page.click('[aria-label="Clear field"]');
    assert.equal(
      await page.$eval('#number', (n) => n.value),
      '',
    );
    await page.type('#number', '25');
    await help('Choice');
    assert.equal(
      await page.$eval('[aria-label="Choice"]', (n) =>
        n.getAttribute('aria-expanded'),
      ),
      'false',
    );
    await noOverlap(
      '[aria-label="About Choice"]',
      '[aria-label="Choice"] > svg',
    );
    await page.click('[aria-label="Choice"]');
    await click('Second option');
    assert.ok(
      await page.$eval('[aria-label="Choice"]', (n) =>
        n.textContent.includes('Second option'),
      ),
    );
    await help('Expression');
    await page.evaluate(
      () =>
        (document.querySelector(
          '[data-action-snackbar]',
        ).dataset.previousNotice = 'true'),
    );
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () =>
        document.querySelector('[data-action-snackbar]') &&
        !document.querySelector('[data-previous-notice]'),
    );
    assert.equal(
      await page.evaluate(() => window.submits),
      0,
    );
    assert.equal(
      await page.$eval('textarea', (n) => n.value),
      'fare / rides',
    );
    await page.waitForFunction(
      () =>
        !document.querySelector('[data-action-snackbar]'),
      { timeout: 8000 },
    );
    await page.screenshot({
      path: temporary + '/controls-' + width + '.png',
      fullPage: true,
    });

    await page.evaluate(() => localStorage.clear());
    await page.goto(base + '?mode=driver', {
      waitUntil: 'networkidle0',
    });
    for (const title of [
      'First Name',
      'Last Name',
      'Email Address',
      'National ID / Passport Number',
      'License Number',
      'License Plate',
      'Profile picture upload',
      'License scan upload',
    ])
      await help(title);
    await page.type('input[placeholder="John"]', 'john');
    assert.equal(
      await page.$eval(
        'input[placeholder="John"]',
        (n) => n.value,
      ),
      'John',
    );
    await help('First Name');
    assert.equal(
      await page.$eval(
        'input[placeholder="John"]',
        (n) => n.value,
      ),
      'John',
    );
    assert.ok(
      await page.evaluate(() =>
        document.body.textContent.includes(
          'If not captured, the driver remains',
        ),
      ),
    );
    await page.screenshot({
      path: temporary + '/driver-' + width + '.png',
      fullPage: true,
    });

    await page.goto(base + '?mode=promotions', {
      waitUntil: 'networkidle0',
    });
    await click('Create New Promotion');
    await help('Eligible Ride Types');
    await help('Eligible Payment Methods');
    const payment =
      'button[aria-label="Eligible Payment Methods"]';
    await page.click(payment);
    await click('Wallet Only');
    await help('Eligible Payment Methods');
    assert.ok(
      await page.$eval(payment, (n) =>
        n.textContent.includes('Wallet Only'),
      ),
    );
    await page.screenshot({
      path: temporary + '/promotions-' + width + '.png',
      fullPage: true,
    });

    await page.goto(base + '?mode=messages', {
      waitUntil: 'networkidle0',
    });
    await help('Push destination');
    assert.ok(
      await page.$eval('[data-action-snackbar]', (n) =>
        n.textContent.includes(
          'SMS and email are not affected.',
        ),
      ),
    );
    assert.ok(
      await page.evaluate(() =>
        window.requests.every((r) => r.method === 'get'),
      ),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    'PASS: desktop/mobile input, clear, selector, textarea, keyboard/repeat activation, single notice, focus, dismissal, Register Driver formatting/help, promotion selection and Messages help. No live API writes.',
  );
  console.log('Screenshots: ' + temporary);
} finally {
  await browser?.close();
  await server.close();
}
