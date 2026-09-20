import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import puppeteer from 'puppeteer';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-map-providers-'));
const entry = path.join(temporary, 'entry.tsx');
let browser;
try {
  const liveMapSource = await readFile(path.join(root, 'src/components/admin-live-map.tsx'), 'utf8');
  const syntax = ts.createSourceFile('live-map.tsx', liveMapSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const heatLayer = syntax.statements.find(
    (statement) => ts.isFunctionDeclaration(statement) && statement.name?.text === 'HeatLayer',
  );
  assert.ok(heatLayer);
  await writeFile(
    entry,
    `
    import React, {useEffect, useRef} from ${JSON.stringify(path.join(root, 'node_modules/react/index.js'))};
    import {createRoot} from ${JSON.stringify(path.join(root, 'node_modules/react-dom/client.js'))};
    import {QueryClient, QueryClientProvider} from ${JSON.stringify(path.join(root, 'node_modules/@tanstack/react-query/build/modern/index.js'))};
    import {MapContainer, Marker, useMap} from ${JSON.stringify(path.join(root, 'node_modules/react-leaflet/lib/index.js'))};
    import L from ${JSON.stringify(path.join(root, 'node_modules/leaflet/dist/leaflet-src.js'))};
    import ${JSON.stringify(path.join(root, 'node_modules/leaflet.heat/dist/leaflet-heat.js'))};
    import Basemap from ${JSON.stringify(path.join(root, 'src/components/maps/admin-basemap-layer.tsx'))};
    import {openExternalTrackingLink} from ${JSON.stringify(path.join(root, 'src/utils/external-tracking-link.ts'))};
    const client = new QueryClient();
    ${heatLayer.getText(syntax)}
    const root = createRoot(document.getElementById('root'));
    function Capture() { const map = useMap(); useEffect(() => { window.map = map; }, [map]); return null; }
    window.L = L;
    window.openTracking = openExternalTrackingLink;
    window.renderMap = (dark = false, update = 0) => root.render(
      <QueryClientProvider client={client}><MapContainer center={[-15.8, 35]} zoom={13} style={{height:400,width:600}}>
        <Capture/><Basemap isDarkMode={dark}/><HeatLayer points={update ? [[-15.8 + update * 0.0001, 35, 1]] : []}/><Marker position={[-15.8 + update * 0.0001, 35]} icon={L.divIcon({html:'driver'})}/>
      </MapContainer></QueryClientProvider>);
    window.tile = () => Object.values(window.map._layers).find(layer => typeof layer.getTileUrl === 'function');
    window.heat = () => Object.values(window.map._layers).find(layer => layer._heat && typeof layer.setLatLngs === 'function');
  `,
  );
  browser = await puppeteer.launch({ headless: true });
  for (const provider of ['google', 'openstreetmap', 'missing-google-key', 'missing-carto-key', 'invalid']) {
    const bundle = await build({
      configFile: false,
      root,
      envDir: temporary,
      resolve: { alias: { 'react/jsx-runtime': path.join(root, 'node_modules/react/jsx-runtime.js') } },
      logLevel: 'silent',
      define: {
        'process.env.NODE_ENV': JSON.stringify('production'),
        'import.meta.env.VITE_MAP_TILE_PROVIDER': JSON.stringify(
          provider === 'missing-google-key' ? 'google' : provider === 'missing-carto-key' ? 'openstreetmap' : provider,
        ),
        'import.meta.env.VITE_GOOGLE_MAPS_TILES_API_KEY': JSON.stringify(
          provider === 'missing-google-key' ? '' : 'google-test-key',
        ),
        'import.meta.env.VITE_CARTO_BASEMAPS_API_KEY': JSON.stringify(
          provider === 'missing-carto-key' ? '' : 'carto test&key',
        ),
      },
      esbuild: { jsx: 'automatic' },
      build: { write: false, lib: { entry, formats: ['iife'], name: 'MapTest' }, minify: false },
    });
    const results = Array.isArray(bundle) ? bundle : [bundle];
    const code = results.flatMap((result) => result.output).find((output) => output.type === 'chunk').code;
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const requests = [];
    let sessionCount = 0;
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const url = request.url();
      requests.push(url);
      if (request.method() === 'OPTIONS')
        return request.respond({
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
            'Access-Control-Allow-Headers': 'content-type',
          },
        });
      const json = (body) =>
        request.respond({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify(body),
        });
      if (url.includes('/createSession')) {
        sessionCount += 1;
        assert.equal(JSON.parse(request.postData()).mapType, 'roadmap');
        return json({
          session: `session-${sessionCount}`,
          expiry: String(Math.floor(Date.now() / 1000) + 3600),
          tileWidth: 256,
          tileHeight: 256,
        });
      }
      if (url.includes('/viewport?')) return json({ copyright: 'Map data © Test <provider>' });
      if (
        url.includes('tile.googleapis.com/v1/2dtiles') ||
        url.includes('tile.openstreetmap.org') ||
        url.includes('basemaps.cartocdn.com')
      ) {
        return request.respond({
          status: 200,
          contentType: 'image/png',
          body: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1sAAAAASUVORK5CYII=',
            'base64',
          ),
        });
      }
      return request.abort();
    });
    await page.setContent('<div id="root"></div>');
    await page.addStyleTag({
      content: '[role="alert"] { position: absolute; top: 64px; right: 12px; z-index: 1000; background: white; }',
    });
    await page.addStyleTag({
      content: await readFile(path.join(root, 'node_modules/leaflet/dist/leaflet.css'), 'utf8'),
    });
    await page.addScriptTag({ content: code });
    await page.evaluate((provider) => window.renderMap(provider === 'missing-carto-key'), provider);
    await page.waitForFunction(() => Boolean(window.map));
    if (provider === 'invalid' || provider.startsWith('missing-')) {
      await page.waitForSelector('[role="alert"]');
      assert.equal(await page.evaluate(() => Boolean(window.tile())), false);
      assert.equal(sessionCount, 0);
    } else {
      await page.waitForFunction(() => Boolean(window.tile()));
      if (provider === 'google') {
        assert.equal(sessionCount, 1);
        await page.waitForFunction(() =>
          document.querySelector('.leaflet-control-attribution')?.textContent.includes('Test <provider>'),
        );
        assert.equal(await page.$('.leaflet-control-attribution provider'), null, 'provider attribution is escaped');
      }
      await page.evaluate(() => {
        window.originalMap = window.map;
        window.originalTile = window.tile();
        window.originalHeat = window.heat();
        window.map.setView([-15.81, 35.02], 14, { animate: false });
        window.renderMap(false, 3);
      });
      await page.waitForFunction(() => window.map.getZoom() === 14);
      await page.evaluate(() => window.renderMap(false, 6));
      await page.waitForFunction(() => window.heat()?._latlngs[0]?.[0] === -15.8 + 6 * 0.0001);
      assert.equal(
        await page.evaluate(() => window.heat() === window.originalHeat),
        true,
        'heat points update in place',
      );
      assert.deepEqual(
        await page.evaluate(() => [
          window.map === window.originalMap,
          window.tile() === window.originalTile,
          window.map.getCenter().lat,
          window.map.getZoom(),
        ]),
        [true, true, -15.81, 14],
      );
      await page.evaluate(() => window.renderMap(true, 7));
      await page.waitForFunction(
        (provider) => window.tile()?._url.includes(provider === 'google' ? 'session-2' : 'dark_all'),
        {},
        provider,
      );
      assert.equal(
        await page.evaluate(() => window.map === window.originalMap && window.tile() === window.originalTile),
        true,
        'theme changes retain map and tile layer',
      );
      await page.evaluate(() => window.renderMap(true, 0));
      await page.waitForFunction(() => window.heat()?._latlngs.length === 0);
      assert.equal(
        await page.evaluate(() => window.heat() === window.originalHeat),
        true,
        'empty heat data clears without recreating the layer',
      );
      if (provider === 'google') {
        assert.equal(sessionCount, 2);
        await page.evaluate(() => window.renderMap(false, 8));
        await page.waitForFunction(() => window.tile()._url.includes('session-1'));
        assert.equal(sessionCount, 2, 'light session is reused');
        assert.ok(!requests.some((url) => url.includes('cartocdn') || url.includes('openstreetmap')));
      } else {
        assert.ok(requests.some((url) => url.includes('key=carto%20test%26key')));
        assert.equal(sessionCount, 0, 'OSM never calls Google');
      }
      await page.evaluate(() => window.tile().fire('tileerror'));
      await page.waitForSelector('[role="alert"] button');
      await page.click('[role="alert"] button');
      await page.waitForFunction(() => !document.querySelector('[role="alert"]'));
      assert.equal(await page.evaluate(() => window.map === window.originalMap), true, 'retry preserves map');
    }
    const popupResults = await page.evaluate(async () => {
      let calls = 0;
      let openedBeforeRequest = false;
      const tab = {
        opener: window,
        closed: false,
        location: {
          replace: (url) => {
            tab.url = url;
          },
        },
        close: () => {
          tab.closed = true;
        },
      };
      window.open = () => tab;
      await window.openTracking(async () => {
        calls++;
        openedBeforeRequest = tab.opener === null;
        return { trackingUrl: 'https://tracking.example/rides?token=test' };
      });
      let unsafeRejected = false;
      try {
        await window.openTracking(async () => ({ trackingUrl: 'javascript:alert(1)' }));
      } catch {
        unsafeRejected = true;
      }
      window.open = () => null;
      let blocked = false;
      try {
        await window.openTracking(async () => {
          calls++;
          return { trackingUrl: 'https://tracking.example' };
        });
      } catch {
        blocked = true;
      }
      return { calls, openedBeforeRequest, unsafeRejected, blocked, closed: tab.closed, url: tab.url };
    });
    assert.deepEqual(popupResults, {
      calls: 1,
      openedBeforeRequest: true,
      unsafeRejected: true,
      blocked: true,
      closed: true,
      url: 'https://tracking.example/rides?token=test',
    });
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    'PASS: both providers, CARTO key encoding, Google sessions/theme reuse/attribution, missing/invalid configuration, map and tile identity across updates, preserved camera, retry, safe external tracking tabs.',
  );
} finally {
  await browser?.close();
  await rm(temporary, { recursive: true, force: true });
}
