import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import puppeteer from 'puppeteer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = await fs.readFile(path.join(root, 'src/utils/table-sort.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { tableDateTimestamp, compareTableValues } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);
const date = (value) => ({ value, type: 'date' });
for (const [earlier, later] of [
  ['31-08-2026, 23:59:59', '21-09-2026, 00:00:00'],
  ['09-01-2026', '01-09-2026'],
  ['31-12-2025', '01-01-2026'],
  ['21-09-2026, 08:10:11', '21-09-2026, 08:10:12'],
  ['2026-09-21T01:00:00.001Z', '2026-09-21T01:00:00.002Z'],
  ['2026-09-21T00:30:00+02:00', '2026-09-20T23:00:00Z'],
]) {
  assert(compareTableValues(date(earlier), date(later), 'ascending') < 0);
  assert(compareTableValues(date(earlier), date(later), 'descending') > 0);
  assert(compareTableValues({ value: earlier }, { value: later }, 'ascending') < 0);
}
for (const invalid of ['', '—', 'No expiry', '31-02-2026', '29-02-2025', '21-09-2026, 25:00:00', 'invalid']) {
  assert.equal(tableDateTimestamp(invalid), null);
  for (const direction of ['ascending', 'descending'])
    assert(compareTableValues(date(invalid), date('21-09-2026'), direction) > 0);
}
assert.notEqual(tableDateTimestamp('29-02-2024'), null);
assert.equal(compareTableValues(date(''), date('—'), 'descending'), 0);
assert(compareTableValues({ value: 'MWK 1,000' }, { value: 'MWK 99' }, 'ascending') > 0);
assert(compareTableValues({ value: '9%' }, { value: '20%' }, 'ascending') < 0);
assert(compareTableValues({ value: 'Rider 2' }, { value: 'Rider 10' }, 'ascending') < 0);

// Recursive AST guard: every formatted date cell must expose its raw source date.
let tables = 0;
const inventory = [];
async function audit(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) await audit(filename);
    else if (filename.endsWith('.tsx')) {
      const text = await fs.readFile(filename, 'utf8');
      const source = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (node) => {
        if (ts.isJsxElement(node)) {
          const tag = node.openingElement.tagName.getText(source);
          if (tag === 'StandardTable') tables++;
          if (
            tag === 'td' &&
            !node.openingElement.attributes.properties.some((p) => p.name?.getText(source) === 'colSpan')
          ) {
            const calls = [];
            const find = (child) => {
              if (child !== node && ts.isJsxElement(child) && child.openingElement.tagName.getText(source) === 'td')
                return;
              if (ts.isCallExpression(child) && /^format.*(?:Date|Time)$/.test(child.expression.getText(source)))
                calls.push(child);
              ts.forEachChild(child, find);
            };
            find(node);
            if (calls.length) {
              const attributes = node.openingElement.attributes.properties;
              const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
              const location = `${path.relative(root, filename)}:${line}`;
              assert(
                attributes.some((p) => p.name?.getText(source) === 'data-sort-value'),
                `Missing raw date at ${location}`,
              );
              assert(
                attributes.some((p) => p.name?.getText(source) === 'data-sort-type'),
                `Missing date type at ${location}`,
              );
              inventory.push(location);
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
  }
}
await audit(path.join(root, 'src'));

const temporary = await fs.mkdtemp(path.join(tmpdir(), 'ecoride-table-check-'));
const html = `<html><body><div id="root"></div><script type="module">
import React from 'react'; import {createRoot} from 'react-dom/client';
import {StandardTable,StandardTableHead,StandardHeadCell} from '/src/components/data-page-primitives.tsx';
import {LongPressTableRow} from '/src/components/long-press-table-row.tsx';
import {formatDate} from '/src/utils/formatters.ts'; import '/src/index.css';
const h=React.createElement;
const dates=[['august','2026-08-31T12:00:00Z'],['september','2026-09-21T08:00:00Z'],['later','2026-09-21T18:00:00Z'],['missing',null]];
function table(id,grouped=false){return h(StandardTable,{id},h(StandardTableHead,null,h('tr',null,h(StandardHeadCell,null,id+' date'))),h('tbody',null,dates.map(([key,date])=>{
const row=h(grouped?'tr':LongPressTableRow,{key,'data-row':key,...(grouped?{}:{onLongPress:()=>{}})},h('td',{'data-sort-type':'date','data-sort-value':date??''},'Requested: '+formatDate(date)));
return grouped?h(React.Fragment,{key},row,h('tr',{'data-detail':key},h('td',null,key+' details'))):row;
})));}
function Controlled(){
 const [sort,setSort]=React.useState({key:'value',direction:'ascending'});
 const [calls,setCalls]=React.useState(0);
 return h(React.Fragment,null,h('output',{id:'sort-calls'},calls),h(StandardTable,{id:'server',sortMode:'server',sort,onSortChange:(next)=>{setSort(next);setCalls(c=>c+1);}},
 h(StandardTableHead,null,h('tr',null,h(StandardHeadCell,{sortKey:'value'},'Value'),h(StandardHeadCell,null,'Actions'))),
 h('tbody',null,[9,1,7].map(value=>h('tr',{key:value,'data-row':value},h('td',null,value))))));
}
createRoot(document.getElementById('root')).render(h(React.Fragment,null,table('normal'),table('grouped',true),h(Controlled)));
</script></body></html>`;
const server = await createServer({
  root,
  configFile: false,
  envDir: temporary,
  cacheDir: path.join(temporary, 'cache'),
  plugins: [
    react(),
    {
      name: 'table-fixture',
      configureServer(server) {
        server.middlewares.use('/__table_check', async (req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml('/__table_check', html));
        });
      },
    },
  ],
  resolve: { alias: { '@': path.join(root, 'src') } },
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
  await page.goto(base + '__table_check');
  for (const id of ['normal', 'grouped']) {
    await page.waitForSelector(`#${id} th button`);
    await page.click(`#${id} th button`);
    const values = () => page.$$eval(`#${id} [data-row]`, (rows) => rows.map((row) => row.dataset.row));
    assert.deepEqual(await values(), ['august', 'september', 'later', 'missing']);
    await page.click(`#${id} th button`);
    assert.deepEqual(await values(), ['later', 'september', 'august', 'missing']);
    assert.equal(await page.$eval(`#${id} th`, (el) => el.getAttribute('aria-sort')), 'descending');
    if (id === 'grouped')
      assert(
        await page.$$eval('#grouped [data-row]', (rows) =>
          rows.every((row) => row.nextElementSibling.dataset.detail === row.dataset.row),
        ),
      );
  }
  await page.click('#server th button');
  assert.equal(await page.$eval('#sort-calls', el => el.textContent), '1');
  assert.equal(await page.$eval('#server th', el => el.getAttribute('aria-sort')), 'descending');
  assert.deepEqual(await page.$$eval('#server [data-row]', rows => rows.map(row => row.dataset.row)), ['9','1','7']);
  assert.equal(await page.$$eval('#server th:nth-child(2) button', buttons => buttons.length), 0);
  await page.reload();
  await page.waitForSelector('#normal [data-row]');
  assert.deepEqual(await page.$$eval('#normal [data-row]', (rows) => rows.map((row) => row.dataset.row)), [
    'later',
    'september',
    'august',
    'missing',
  ]);
  assert.deepEqual(errors, []);
  console.log(
    `PASS: chronological sorting, times/offsets, missing dates, numeric/text compatibility, expandable and long-press rows, persisted sort; recursive audit of ${tables} tables / ${inventory.length} date cells.`,
  );
} finally {
  if (browser) await browser.close();
  await server.close();
  await fs.rm(temporary, { recursive: true, force: true });
}
