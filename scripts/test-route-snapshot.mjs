import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import ts from 'typescript';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-route-snapshot-test-'));
let browser;
try {
  const settingsSource = await readFile(path.join(root, 'src/pages/settings/system-configs-page.tsx'), 'utf8');
  const syntax = ts.createSourceFile('settings.tsx', settingsSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const validation = syntax.statements.find(statement => ts.isFunctionDeclaration(statement) && statement.name?.text === 'validateConfigValue');
  assert.ok(validation, 'exercise the real settings validation function');
  const compiled = ts.transpileModule(validation.getText(syntax), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const validate = new Function(`${compiled}; return validateConfigValue;`)();
  for (const value of ['1', '12', '24', '168']) assert.equal(validate('DriverPresence:OnlineDurationHours', 'int', value), null);
  for (const value of ['', '0', '169', '1.5', 'NaN', '1e1', '0xC']) assert.equal(typeof validate('DriverPresence:OnlineDurationHours', 'int', value), 'string');
  const entry = path.join(temporary, 'entry.tsx');
  await writeFile(entry, `
    import React from ${JSON.stringify(path.join(root, 'node_modules/react/index.js'))};
    import { createRoot } from ${JSON.stringify(path.join(root, 'node_modules/react-dom/client.js'))};
    import { RouteSnapshotImage } from ${JSON.stringify(path.join(root, 'src/components/route-snapshot-image.tsx'))};
    const root = createRoot(document.getElementById('root'));
    window.showSnapshot = (src) => root.render(React.createElement(RouteSnapshotImage,
      { src, className: 'aspect-square w-full object-cover', openOnClick: true }));
  `);
  const bundle = await build({
    configFile: false, root, logLevel: 'silent',
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    esbuild: { jsx: 'automatic' },
    build: { write: false, lib: { entry, formats: ['iife'], name: 'SnapshotTest' }, minify: false },
  });
  const builds = Array.isArray(bundle) ? bundle : [bundle];
  const code = builds.flatMap(result => result.output).find(output => output.type === 'chunk').code;
  browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  let requests = 0;
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (request.url().startsWith('https://snapshot.example/')) {
      requests += 1;
      if (requests === 1) return request.respond({ status: 503, body: 'Unavailable' });
      return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1sAAAAASUVORK5CYII=', 'base64') });
    }
    return request.abort();
  });
  await page.setContent('<div id="root"></div>');
  await page.addScriptTag({ content: code });
  await page.evaluate(() => window.showSnapshot('https://snapshot.example/ride.png?sig=test'));
  await page.waitForSelector('[role="alert"] button');
  assert.equal(await page.$eval('button', button => button.textContent.trim()), 'Retry route snapshot');
  assert.equal(await page.$('a button'), null, 'retry is never nested in a link');
  await page.click('button');
  await page.waitForFunction(() => document.querySelector('img')?.naturalWidth > 0);
  assert.equal(requests, 2, 'one generation retry without a polling loop');
  assert.equal(await page.$('[role="alert"]'), null);
  assert.equal(await page.$eval('img', image => image.referrerPolicy), 'no-referrer');
  assert.match(await page.$eval('a', link => link.href), /sig=test&retry=1$/);
  await page.evaluate(() => window.showSnapshot('https://snapshot.example/other.png?sig=other'));
  await page.waitForFunction(() => document.querySelector('img')?.src.includes('other.png') && document.querySelector('img')?.naturalWidth > 0);
  assert.equal(await page.$('[role="alert"]'), null, 'changing rides clears the previous failure');
  console.log('PASS: duration field validation, failed generation, explicit retry, image recovery, signed URL preservation, safe link structure, ride changes.');
} finally {
  if (browser) await browser.close();
  await rm(temporary, { recursive: true, force: true });
}
