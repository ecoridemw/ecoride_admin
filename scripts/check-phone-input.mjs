import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';
import {
  defaultPhoneCountry,
  joinPhoneNumber,
  splitPhoneNumber,
  riderPhoneCountries,
} from '../src/utils/phone-countries.ts';

assert.equal(riderPhoneCountries.length, 18);
assert.equal(defaultPhoneCountry.iso2, 'MW');
for (const country of riderPhoneCountries) {
  const value = joinPhoneNumber(country, '912345678');
  assert.equal(splitPhoneNumber(value).country.dialCode, country.dialCode);
  assert.equal(splitPhoneNumber(value).national, '912345678');
}
for (const value of ['+265 912 345 678', '00265912345678', '265912345678', '0912345678']) {
  assert.equal(splitPhoneNumber(value).national, '912345678');
  assert.equal(splitPhoneNumber(value).country.iso2, 'MW');
}
assert.equal(splitPhoneNumber('00260912345678').country.iso2, 'ZM');
assert.equal(splitPhoneNumber('260912345678').country.iso2, 'ZM');
assert.equal(splitPhoneNumber('260123456').country.iso2, 'MW');
assert.equal(splitPhoneNumber('+265912345678 ext 123').national, '912345678');
assert.equal(splitPhoneNumber('+919123456789').country.iso2, 'IN');
const imported = splitPhoneNumber('+390612345678');
assert.equal(joinPhoneNumber(imported.country, imported.national), '+390612345678');
assert.equal(splitPhoneNumber('+999123456789').national, '999123456789');
assert.equal(joinPhoneNumber(defaultPhoneCountry, ''), '');
assert.equal(joinPhoneNumber(defaultPhoneCountry, '0'), '');
assert.equal(joinPhoneNumber(defaultPhoneCountry, '9'.repeat(30)).length, 16);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-phone-check-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {AdminSidePanel} from '/src/components/admin-side-panel.tsx';
import {TextInputField} from '/src/components/form-controls.tsx';
import '/src/index.css'; const h=React.createElement;
function App(){
 const [value,setValue]=React.useState(''),[open,setOpen]=React.useState(false),[disabled,setDisabled]=React.useState(false);
 return h(React.Fragment,null,h('button',{id:'launch',onClick:()=>setOpen(true)},'Open'),open&&h(AdminSidePanel,{labelledBy:'title',onClose:()=>setOpen(false),size:'sm'},
 h('div',{className:'p-5 space-y-4'},h('h2',{id:'title'},'Contact details'),
 h('form',{onSubmit:e=>{e.preventDefault();document.getElementById('submitted').textContent=value}},
 h(TextInputField,{id:'phone',label:'Contact phone',type:'tel',value,onChange:setValue,disabled}),
 h('button',{id:'submit',type:'submit'},'Save'),h('output',{id:'submitted'})),
 h('output',{id:'value'},value),
 h('button',{id:'prefill',onClick:()=>setValue('260912345678')},'Load Zambia'),
 h('button',{id:'legacy',onClick:()=>setValue('+919123456789')},'Load legacy'),
 h('button',{id:'disabled',onClick:()=>setDisabled(v=>!v)},'Toggle disabled'))));
}
createRoot(document.getElementById('root')).render(h(App));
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
      name: 'phone-fixture',
      configureServer(server) {
        server.middlewares.use('/__phone_check', async (req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml('/__phone_check', html));
        });
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  const base = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', (request) =>
    new URL(request.url()).origin === new URL(base).origin ? request.continue() : request.abort(),
  );
  await page.goto(base + '__phone_check');
  await page.waitForSelector('#launch');
  await page.click('#launch');
  await page.waitForSelector('#phone');
  assert.equal(await page.$eval('#phone', (e) => e.labels[0].textContent), 'Contact phone');
  await page.type('#phone', '0912345678');
  assert.equal(await page.$eval('#value', (e) => e.textContent), '+265912345678');
  assert.equal(await page.$eval('#phone', (e) => e.value), '912345678');
  await page.click('[aria-haspopup="listbox"]');
  await page.type('[aria-label="Search country or code"]', 'zambia');
  assert.equal(await page.$$eval('[role="option"]', (e) => e.length), 1);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.activeElement.getAttribute('role') === 'option');
  await page.keyboard.press('Enter');
  assert.equal(await page.$eval('#value', (e) => e.textContent), '+260912345678');
  await page.click('#submit');
  assert.equal(await page.$eval('#submitted', (e) => e.textContent), '+260912345678');
  await page.click('[title="Clear text"]');
  assert.equal(await page.$eval('#value', (e) => e.textContent), '');
  await page.type('#phone', '971234567');
  assert.equal(await page.$eval('#value', (e) => e.textContent), '+260971234567');
  await page.$eval('#phone', (element) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text', '+44 7700 900123');
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  assert.equal(await page.$eval('#value', (e) => e.textContent), '+447700900123');
  assert.equal(await page.$eval('#phone', (e) => e.value), '7700900123');
  await page.click('#prefill');
  assert.equal(await page.$eval('#phone', (e) => e.value), '912345678');
  assert.ok((await page.$eval('[aria-haspopup="listbox"]', (e) => e.textContent)).includes('ZM +260'));
  // A country not offered for new identities must remain intact when editing an imported record.
  await page.click('#legacy');
  assert.equal(await page.$eval('#phone', (e) => e.value), '9123456789');
  await page.focus('#phone');
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  assert.equal(await page.$eval('#value', (e) => e.textContent), '+91912345678');
  await page.click('#disabled');
  assert.equal(await page.$eval('#phone', (e) => e.disabled), true);
  assert.equal(await page.$eval('[aria-haspopup="listbox"]', (e) => e.disabled), true);
  await page.click('#disabled');
  await page.click('[aria-haspopup="listbox"]');
  await page.keyboard.press('Escape');
  assert.equal(await page.$$eval('[role="listbox"]', (e) => e.length), 0);
  assert.equal(await page.$$eval('[role="dialog"]', (e) => e.length), 1);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-haspopup')), 'listbox');
  await page.setViewport({ width: 390, height: 844 });
  await page.click('[aria-haspopup="listbox"]');
  await page.screenshot({ path: path.join(tmpdir(), 'ecoride-phone-selector-mobile.png') });
  const bounds = await page.$eval('.selector-menu', (e) => ({
    left: e.getBoundingClientRect().left,
    right: e.getBoundingClientRect().right,
  }));
  assert.ok(bounds.left >= 0 && bounds.right <= 390 && bounds.right - bounds.left >= 250);
  await page.keyboard.press('Escape');
  await page.click('[title="Clear text"]');
  await page.focus('#phone');
  await page.type('#phone', '912345678');
  await page.$eval('#phone', (e) => e.setSelectionRange(3, 3));
  await page.keyboard.type('0');
  assert.equal(await page.$eval('#phone', (e) => e.selectionStart), 4, 'Mid-number edits retain cursor position');
  assert.deepEqual(errors, []);
  console.log(
    'PASS: 18 rider countries, stored/pasted numbers, optional empty values, country switching, submitted international value, imported countries, disabled fields, labels, nested Escape, cursor, mobile bounds.',
  );
} finally {
  if (browser) await browser.close();
  await server.close();
  await fs.rm(temporary, { recursive: true, force: true });
}
