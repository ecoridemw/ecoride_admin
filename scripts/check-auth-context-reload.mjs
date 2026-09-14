// Keep browser verification independent of the running admin dev server and its Vite cache.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-auth-reload-'));
const html = `<!doctype html><html><body><div id="root"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {AuthProvider, useAuth} from '/src/context/auth-context.tsx';
const fresh = await import('/src/context/auth-context.tsx?provider-reload=2');
class Boundary extends React.Component {
  state = {error:null};
  static getDerivedStateFromError(error) {return {error:error.message};}
  render() {return this.state.error ? React.createElement('p',{id:'result'},this.state.error) : this.props.children;}
}
function Consumer({hook}) {
  const auth = hook();
  return React.createElement('p',{id:'result'},auth.isLoading ? 'Loading' : auth.isAuthenticated ? 'Signed in' : 'Signed out');
}
const client = new QueryClient();
const root = createRoot(document.getElementById('root'));
window.renderCase = (mode) => {
  const consumer = React.createElement(Consumer,{hook:mode==='fresh-consumer' ? fresh.useAuth : useAuth});
  const content = mode==='missing-provider' ? consumer : React.createElement(mode==='fresh-consumer' ? AuthProvider : fresh.AuthProvider,null,consumer);
  root.render(React.createElement(Boundary,{key:mode},React.createElement(QueryClientProvider,{client},content)));
};
</script></body></html>`;
const server = await createServer({
  root, configFile: false, envDir: temporary, cacheDir: path.join(temporary, 'vite-cache'),
  plugins: [react(), {
    name: 'auth-reload-fixture',
    configureServer(server) {
      server.middlewares.use('/__auth_reload', async (_request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(await server.transformIndexHtml('/__auth_reload', html));
      });
    },
  }],
  resolve: { alias: { '@': path.join(root, 'src') } },
  server: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', request => request.url().startsWith(origin) ? request.continue() : request.abort());
  await page.goto(`${origin}/__auth_reload`);
  await page.waitForFunction(() => typeof window.renderCase === 'function');
  for (const mode of ['fresh-provider', 'fresh-consumer', 'missing-provider']) {
    await page.evaluate(mode => window.renderCase(mode), mode);
    const expected = mode === 'missing-provider' ? 'useAuth must be used within an AuthProvider' : 'Signed out';
    await page.waitForFunction(expected => document.getElementById('result')?.textContent === expected, {}, expected);
    assert.equal(await page.$eval('#result', element => element.textContent), expected);
  }
  console.log('PASS: fresh provider/retained consumer, retained provider/fresh consumer, missing-provider guard.');
} finally {
  await browser?.close();
  await server.close();
  await rm(temporary, { recursive: true, force: true });
}
