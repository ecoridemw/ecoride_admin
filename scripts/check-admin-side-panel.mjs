import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-panel-check-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {AdminSidePanel} from '/src/components/admin-side-panel.tsx';
import {AdminDialogProvider,useAdminDialog} from '/src/context/admin-dialog-context.tsx';
import {SelectorMenu} from '/src/components/selector-menu.tsx';
import {RowActionsMenu} from '/src/components/row-actions-menu.tsx';
import {useDropdownMenu} from '/src/hooks/use-dropdown-menu.ts';
import '/src/index.css'; const h=React.createElement;
function App(){
 const [open,setOpen]=React.useState(false), [nested,setNested]=React.useState(false), [pending,setPending]=React.useState(false);
 const menu=useDropdownMenu(); const dialog=useAdminDialog(); const [outcome,setOutcome]=React.useState('waiting');
 return h(React.Fragment,null,h('button',{id:'launch',onClick:()=>setOpen(true)},'Open'),open&&h(AdminSidePanel,{labelledBy:'title',onClose:()=>setOpen(false),closeDisabled:pending},
 h('h2',{id:'title'},'Panel'),h('output',{id:'outcome'},outcome),h('button',{id:'confirm',onClick:async()=>setOutcome(String(await dialog.confirm('Approve this operation?',{secondaryLabel:'Continue silently'})))},'Confirm operation'),h('button',{id:'prompt',onClick:async()=>setOutcome(String(await dialog.prompt('Enter reference','draft')))},'Enter reference'),h('input',{'aria-label':'Name'}),
 h(SelectorMenu,{...menu,onToggle:menu.toggleMenu,selectedLabel:'Choose',options:[{label:'One',value:'one'}],onSelect:menu.closeMenu}),
 h(RowActionsMenu,{items:[{label:'An action',onSelect:()=>{}}]}),
 h('button',{id:'nested',onClick:()=>setNested(true)},'Open nested'),
 h('button',{id:'pending',onClick:()=>setPending(v=>!v)},'Toggle pending'),
 h('button',{id:'close',onClick:()=>setOpen(false)},'Close'),
 nested&&h(AdminSidePanel,{labelledBy:'nested-title',onClose:()=>setNested(false),size:'sm'},
 h('h2',{id:'nested-title'},'Nested'),h('button',{id:'nested-close',onClick:()=>setNested(false)},'Close nested'))));
}
createRoot(document.getElementById('root')).render(h(AdminDialogProvider,null,h(App)));
</script></body></html>`;
const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'cache'),
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [react(), { name: 'panel-fixture', configureServer(server) {
    server.middlewares.use('/__panel_check', async (req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(await server.transformIndexHtml('/__panel_check', html));
    });
  } }], server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', request => new URL(request.url()).origin === new URL(base).origin ? request.continue() : request.abort());
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(base + '__panel_check');
  await page.waitForSelector('#launch');
  await page.click('#launch');
  await page.waitForSelector('[role="dialog"]');
  assert.equal(await page.$eval('#root', element => element.getAttribute('aria-hidden')), 'true');
  assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');
  for (let index = 0; index < 12; index++) {
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => Boolean(document.activeElement.closest('.admin-side-panel'))));
  }
  await page.click('[aria-haspopup="listbox"]');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  assert.equal(await page.$$eval('[role="listbox"]', elements => elements.length), 0);
  assert.equal(await page.$$eval('[role="dialog"]', elements => elements.length), 1);
  await page.click('[aria-label="More actions"]');
  await page.waitForSelector('[role="menuitem"]');
  await page.focus('[role="menuitem"]');
  assert.ok(await page.evaluate(() => Boolean(document.activeElement.closest('.admin-side-panel'))));
  await page.keyboard.press('Escape');
  assert.equal(await page.$$eval('[role="menu"]', elements => elements.length), 0);
  await page.click('#nested');
  await page.waitForSelector('#nested-title');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('nested-title'));
  assert.equal(await page.$$eval('[role="dialog"]', elements => elements.length), 1);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'nested');
  await page.click('#confirm');
  await page.waitForFunction(() => document.querySelectorAll('[role="dialog"]').length === 2);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#outcome').textContent === 'null');
  assert.equal(await page.$$eval('[role="dialog"]', elements => elements.length), 1);
  await page.click('#confirm');
  await page.waitForFunction(() => document.querySelectorAll('[role="dialog"]').length === 2);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(e => e.textContent === 'Continue silently').click());
  await page.waitForFunction(() => document.querySelector('#outcome').textContent === 'false');
  await page.click('#prompt');
  await page.waitForSelector('.admin-side-panel form input');
  await page.type('.admin-side-panel form input', '-edited');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#outcome').textContent.includes('-edited'));
  await page.click('#pending');
  await page.keyboard.press('Escape');
  assert.equal(await page.$$eval('[role="dialog"]', elements => elements.length), 1);
  await page.click('#pending');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.equal(await page.evaluate(() => document.activeElement.id), 'launch');
  assert.equal(await page.evaluate(() => document.body.style.overflow), '');
  await page.setViewport({ width: 390, height: 844 });
  await page.click('#launch');
  await page.waitForSelector('[role="dialog"]');
  const rect = await page.$eval('[role="dialog"]', element => ({ width: element.getBoundingClientRect().width, right: element.getBoundingClientRect().right }));
  assert.equal(Math.round(rect.width), 390);
  assert.equal(Math.round(rect.right), 390);
  assert.deepEqual(errors, []);
  console.log('PASS: panel focus containment/restoration, background isolation, nested Escape, menus, pending guard, async confirmation/prompt cancellation, mobile width.');
} finally {
  if (browser) await browser.close();
  await server.close();
  await fs.rm(temporary, { recursive: true, force: true });
}
