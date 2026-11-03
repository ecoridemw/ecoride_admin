// Synthetic requests only: this fixture never creates a real case, refund or notification.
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
  path.join(tmpdir(), 'ecoride-playbook-qa-'),
);
const evidenceDirectory = path.join(
  tmpdir(),
  'ecoride-case-playbook-qa',
);
await mkdir(evidenceDirectory, { recursive: true });
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {CaseReviewControls} from '/src/components/case-review-controls.tsx';import {AdminDialogProvider} from '/src/context/admin-dialog-context.tsx';import {AdminSidePanel} from '/src/components/admin-side-panel.tsx';import api from '/src/api.ts';import '/src/index.css';
const h=React.createElement,mode=new URLSearchParams(location.search).get('case');window.records=[];window.guard=null;let progressFailed=false,refundFailed=false,revision=0;
const item={id:'case-fixture',category:'fare_dispute',status:'assigned',assignedTo:'actor-fixture',userId:'rider-fixture',paymentId:'payment-fixture',currency:'MWK',phoneVerified:true,userEmail:'fixture@example.test',events:[]};
const base={verified:false,outcome:null,note:null,actorId:null,recordedAt:null,evidence:null,skippable:false,allowedOutcomes:null,actorName:null};
const steps=[{...base,key:'identity',label:'Confirm the linked rider, ride and payment',kind:'automatic',verified:true,order:1,status:'verified'},
 {...base,key:'evidence_review',label:'Record the fare, route and charge evidence reviewed',kind:'manual',order:2,status:'pending',allowedOutcomes:['reviewed']},
 {...base,key:'customer_explanation',label:'Record explanation and contact outcome',kind:'manual',order:3,status:'pending',skippable:true,allowedOutcomes:['contacted','not_contacted','skipped']},
 {...base,key:'remedy',label:'Use the existing correction or refund controls',kind:'authorized_action',order:4,status:'pending'}];
const response=(config,data)=>({config,data,status:200,statusText:'OK',headers:{}});
api.defaults.adapter=async config=>{const url=config.url,body=config.data?JSON.parse(config.data):null;
 if(config.method==='post')window.records.push({url,body,key:config.headers['Idempotency-Key']});
 if(url.endsWith('/investigation'))return response(config,{attempts:[{paymentId:item.paymentId,paymentType:mode==='cash'?'cash':'mobile_money',appliedToFare:4000,pendingRefund:mode==='pending-evidence'?1000:0}],events:[]});
 if(url.endsWith('/playbook')&&config.method==='get')return response(config,{supported:true,templateVersion:'fare_dispute:v1',revision,closed:false,currentStepKey:'evidence_review',steps});
 if(url.endsWith('/progress')){if(!progressFailed){progressFailed=true;revision=1;throw {response:{status:409,data:{error:'The case progress changed. Review your unsaved note.'}}};}revision++;return response(config,{supported:true,templateVersion:'fare_dispute:v1',revision,closed:false,currentStepKey:'evidence_review',steps});}
 if(url.endsWith('/refund-to-wallet')){if(mode==='pending')await new Promise(resolve=>window.releaseRefund=resolve);if(mode!=='pending'&&!refundFailed){refundFailed=true;throw {response:{status:500,data:{error:'Synthetic internal detail must not be shown'}}};}return response(config,{status:'succeeded',amount:body.amount,communicationStatus:'failed',notificationMethod:'push'});}
 if(url.endsWith('/transition'))return response(config,{...item,status:body.status});
 throw Error('Unexpected synthetic request '+config.method+' '+url);
};
function App(){const [open,setOpen]=React.useState(true),guard=React.useRef();const update=React.useCallback(value=>{window.guard=value;guard.current=value;},[]);return open?h(AdminSidePanel,{size:'md',labelledBy:'title',closeDisabled:false,onClose:()=>{if(!guard.current?.busy&&!guard.current?.dirty)setOpen(false);}},h('div',{className:'space-y-4 overflow-y-auto p-6'},h('h2',{id:'title'},'Synthetic case review'),h(CaseReviewControls,{item,isSuperAdmin:mode!=='admin',actorId:mode==='unclaimed'?'other-actor':'actor-fixture',onGuardChange:update}))):h('p',null,'Closed');}
const client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client},h(AdminDialogProvider,null,h(App))));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  cacheDir: path.join(temporary, 'vite'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [
    react(),
    {
      name: 'case-playbook-fixture',
      configureServer(server) {
        server.middlewares.use(
          '/__playbook',
          async (req, res) => {
            res.setHeader('Content-Type', 'text/html');
            res.end(
              await server.transformIndexHtml(
                '/__playbook',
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
  const visit = async (mode) => {
    await page.goto(base + '__playbook?case=' + mode);
    await page.waitForFunction(() => window.guard?.active);
  };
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
  const typeRefund = async () => {
    await page.evaluate(() =>
      [...document.querySelectorAll('ol[aria-label="Review steps"] button')]
        .find((b) => b.textContent.includes('Step 4'))
        .click(),
    );
    await page.waitForSelector('input[type="number"]');
    await page.type('input[type="number"]', '500');
    const fields = await page.$$('textarea');
    await fields[0].type(
      'Verified a synthetic waiting charge adjustment.',
    );
  };
  await visit('flow');
  assert.equal(
    (await page.evaluate(() => window.records)).length,
    0,
  );
  await page.type(
    'textarea',
    'Compared the exact recorded fare and route.',
  );
  await click('Record evidence review');
  await page.waitForFunction(() =>
    document.body.innerText.includes(
      'The case progress changed.',
    ),
  );
  assert.equal(
    await page.$eval('textarea', (e) => e.value),
    'Compared the exact recorded fare and route.',
  );
  await click('Refresh progress and keep my note');
  await click('Record evidence review');
  await page.waitForFunction(
    () => document.querySelector('textarea').value === '',
  );
  let records = await page.evaluate(() => window.records);
  assert.equal(records[0].body.revision, 0);
  assert.equal(records[1].body.revision, 1);
  assert.equal(records[0].body.note, records[1].body.note);
  await typeRefund();
  await click('Submit reviewed refund');
  await page.waitForFunction(() =>
    document.body.innerText.includes(
      'Retry same refund request',
    ),
  );
  assert.doesNotMatch(
    await page.$eval('body', (e) => e.innerText),
    /Synthetic internal detail/,
  );
  assert.equal(
    await page.$eval(
      'input[type="number"]',
      (e) => e.disabled,
    ),
    true,
  );
  await click('Retry same refund request');
  await page.waitForFunction(() =>
    document.body.innerText.includes(
      'Communication status: failed',
    ),
  );
  records = (
    await page.evaluate(() => window.records)
  ).filter((r) => r.url.endsWith('/refund-to-wallet'));
  assert.equal(records.length, 2);
  assert.equal(records[0].key, records[1].key);
  assert.deepEqual(records[0].body, records[1].body);
  assert.equal(
    records[0].body.reasonCode,
    'fare_dispute_adjustment',
  );
  await visit('pending');
  await typeRefund();
  await click('Submit reviewed refund');
  await page.waitForFunction(
    () => typeof window.releaseRefund === 'function',
  );
  assert.equal(
    await page.evaluate(() => window.guard.busy),
    true,
  );
  await page.keyboard.press('Escape');
  assert.ok(await page.$('[role="dialog"]'));
  await page.evaluate(() => window.releaseRefund());
  await page.waitForFunction(
    () => window.guard.busy === false,
  );
  await visit('admin');
  await page.evaluate(() =>
    [...document.querySelectorAll('ol[aria-label="Review steps"] button')]
      .find((b) => b.textContent.includes('Step 4'))
      .click(),
  );
  await page.waitForFunction(() => document.body.innerText.includes('Existing payment refund'));
  assert.doesNotMatch(
    await page.$eval('body', (e) => e.innerText),
    /Submit reviewed refund/,
  );
  assert.match(
    await page.$eval('body', (e) => e.innerText),
    /super administrator/,
  );
  await visit('unclaimed');
  assert.equal(
    await page.$$eval(
      'button',
      (buttons) =>
        buttons.find(
          (b) =>
            b.textContent.trim() === 'Record evidence review',
        ).disabled,
    ),
    true,
  );
  await visit('pending-evidence');
  await typeRefund();
  assert.equal(
    await page.$$eval(
      'button',
      (buttons) =>
        buttons.find(
          (b) =>
            b.textContent.trim() ===
            'Submit reviewed refund',
        ).disabled,
    ),
    true,
  );
  for (const width of [1440, 1024, 768, 375])
    for (const dark of [false, true]) {
      await page.setViewport({ width, height: 900 });
      await visit('flow');
      await page.evaluate(
        (dark) =>
          document.documentElement.classList.toggle(
            'dark',
            dark,
          ),
        dark,
      );
      assert.equal(
        await page.$eval(
          '[role="dialog"]',
          (e) => e.scrollWidth <= e.clientWidth + 1,
        ),
        true,
        'Case controls overflow at ' + width,
      );
      if (width === 375 || width === 1440) {
        await page.$eval(
          '.admin-side-panel .overflow-y-auto',
          (e) => e.scrollTo(0, 0),
        );
        await page.screenshot({
          path: path.join(
            evidenceDirectory,
            `case-review-${width}-${dark ? 'dark' : 'light'}.png`,
          ),
        });
      }
    }
  assert.deepEqual(errors, []);
  console.log(
    'Case playbook browser fixtures passed: manual progress, conflicts, refund replay, communication outcome, pending guards, roles and responsive themes.',
  );
} finally {
  if (browser) await browser.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
