// Exercise the shared code input and contact-change flow using local fixtures only.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-otp-qa-'));
const user = {
  id: 'qa-admin', email: 'qa@example.invalid', phone: '+265991234567',
  firstName: 'QA', lastName: 'Admin', role: 'admin', accountContext: 'admin',
  adminRole: 'admin', adminRoles: ['admin'],
};
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body><div id="root"></div><script type="module">
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {AuthProvider} from '/src/context/auth-context.tsx';
import AccountSettingsPage from '/src/pages/settings/account-settings-page.tsx';
import OtpCodeInput from '/src/components/otp-code-input.tsx';
import '/src/index.css';
const h = React.createElement;
function Fixture() {
  const [digits, setDigits] = useState(Array(6).fill(''));
  const [disabled, setDisabled] = useState(false);
  return h('main', {style:{padding:'2rem',maxWidth:'48rem',margin:'auto'}},
    h('section', {id:'primitive'}, h(OtpCodeInput,{digits,onDigitsChange:setDigits,autoFocusKey:'fixture',disabled}),
      h('button',{id:'toggle',onClick:()=>setDisabled(value=>!value)},'Toggle disabled'),
      h('output', {id:'value'}, digits.join(''))),
    h('section', {id:'account'}, h(AccountSettingsPage)));
}
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(AuthProvider,null,h(MemoryRouter,null,h(Fixture)))));
</script></body></html>`;
const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'vite-cache'),
  plugins: [react(), {
    name: 'otp-qa-fixture',
    configureServer(server) {
      server.middlewares.use('/__otp_qa', async (_request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(await server.transformIndexHtml('/__otp_qa', html));
      });
    },
  }],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  resolve: { alias: { '@': path.join(root, 'src') } },
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  const baseUrl = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  const confirmations = [];
  let rejectConfirmation = true;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluateOnNewDocument((user) => {
    localStorage.setItem('ecoride_admin_user', JSON.stringify(user));
    localStorage.setItem('ecoride_admin_token', 'isolated-fixture');
    localStorage.setItem('ecoride_admin_refresh_token', 'isolated-fixture');
    localStorage.setItem('ecoride_admin_expires_at', new Date(Date.now() + 3600000).toISOString());
  }, user);
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== new URL(baseUrl).origin) return void request.abort();
    if (!url.pathname.startsWith('/api/')) return void request.continue();
    const reply = (body, status = 200) => void request.respond({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/api/admin/me') return reply(user);
    if (url.pathname === '/api/auth/edit-details') {
      const body = JSON.parse(request.postData());
      if (!body.otpCode) return reply({ requiresOtp: true, otpSentTo: body.email || body.phone });
      confirmations.push(body);
      if (rejectConfirmation) return reply({ message: 'Fixture verification failed' }, 400);
      Object.assign(user, body.email ? { email: body.email } : { phone: body.phone });
      return reply({ requiresOtp: false, message: 'Contact updated.' });
    }
    return reply({ message: 'Unexpected fixture request' }, 404);
  });
  const input = (index, scope = '#primitive') => `${scope} [aria-label="OTP digit ${index + 1}"]`;
  const focus = (index, scope = '#primitive') => page.waitForFunction((selector) => document.activeElement === document.querySelector(selector), {}, input(index, scope));
  const value = () => page.$eval('#value', (node) => node.textContent);
  const paste = (text, scope = '#primitive') => page.$eval(input(0, scope), (node, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text', text);
    node.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);
  const clickButton = async (label) => {
    const button = await page.waitForFunction((label) => [...document.querySelectorAll('#account button')].find((node) => node.textContent.trim() === label && !node.disabled), {}, label);
    await button.asElement().click();
    await button.dispose();
  };
  const assertCircles = async (scope) => {
    const shapes = await page.$$eval(`${scope} .otp-code-digit`, (nodes) => nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { width: box.width, height: box.height, radius: getComputedStyle(node).borderRadius, right: box.right, viewport: innerWidth };
    }));
    assert.equal(shapes.length, 6);
    for (const shape of shapes) {
      assert.ok(Math.abs(shape.width - shape.height) < 1, JSON.stringify(shape));
      assert.equal(shape.radius, '50%');
      assert.ok(shape.width > 24 && shape.width <= 64);
      assert.ok(shape.right <= shape.viewport);
    }
  };
  await page.goto(`${baseUrl}__otp_qa`);
  await focus(0);
  await page.type(input(0), '1');
  await focus(1);
  await page.keyboard.type('x');
  assert.equal(await value(), '1');
  await page.keyboard.type('2');
  await focus(2);
  await page.keyboard.press('Backspace');
  await focus(1);
  assert.equal(await value(), '1');
  await paste('12-34 56 extra 7');
  await focus(5);
  assert.equal(await value(), '123456');
  await page.keyboard.press('ArrowLeft');
  await focus(4);
  await page.keyboard.press('ArrowRight');
  await focus(5);
  await page.keyboard.press('Backspace');
  assert.equal(await value(), '12345');
  await page.click('#toggle');
  assert.equal(await page.$$eval('#primitive input', (nodes) => nodes.every((node) => node.disabled)), true);
  await page.click('#toggle');
  await focus(0);
  // Browser autofill supplies a whole code to one field.
  await page.$eval(input(0), (node) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(node, '654321');
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await focus(5);
  assert.equal(await value(), '654321');

  for (const field of ['email', 'phone']) {
    await clickButton(field === 'email' ? 'Change Email' : 'Change Phone Number');
    await page.$eval('#account-contact-value', (node) => node.select());
    const destination = field === 'email' ? 'updated@example.invalid' : '+265998765432';
    await page.type('#account-contact-value', destination);
    await clickButton('Send OTP');
    await focus(0, '#account');
    for (const width of [320, 375, 768, 1440]) {
      await page.setViewport({ width, height: 1000 });
      await assertCircles('#primitive');
      await assertCircles('#account');
    }
    await clickButton('Verify and Save');
    await page.waitForFunction(() => document.body.textContent.includes('Enter the full 6-digit OTP.'));
    await paste('123456', '#account');
    await clickButton('Resend OTP');
    await focus(0, '#account');
    assert.equal(await page.$$eval('#account .otp-code-digit', (nodes) => nodes.map((node) => node.value).join('')), '');
    await paste('123456', '#account');
    rejectConfirmation = true;
    await clickButton('Verify and Save');
    await page.waitForFunction(() => document.body.textContent.includes('Request failed with status code 400'));
    assert.equal(await page.$$eval('#account .otp-code-digit', (nodes) => nodes.map((node) => node.value).join('')), '123456');
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    await assertCircles('#account');
    await page.screenshot({ path: path.join(temporary, `${field}-dark.png`), fullPage: true });
    await page.evaluate(() => document.documentElement.classList.remove('dark'));
    rejectConfirmation = false;
    await clickButton('Verify and Save');
    await page.waitForFunction(() => !document.querySelector('#account .otp-code-digit'));
    assert.deepEqual(confirmations.at(-1), { [field]: destination, otpCode: '123456' });
  }
  assert.deepEqual(errors, []);
  console.log(`OTP checks passed: circles at four widths, light/dark, typing, paste, autofill, keyboard, disabled, contact email/phone validation, resend, failure and save. Screenshots: ${temporary}`);
} finally {
  await browser?.close();
  await server.close();
  await rm(path.join(temporary, 'vite-cache'), { recursive: true, force: true });
}
