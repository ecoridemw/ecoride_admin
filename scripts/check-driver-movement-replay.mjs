import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { build, createServer } from 'vite';

function resolveChromeExecutable() {
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    return process.env.PUPPETEER_EXECUTABLE_PATH;
  }
  const cacheDir = path.join(homedir(), '.cache', 'puppeteer', 'chrome');
  if (existsSync(cacheDir)) {
    for (const entry of readdirSync(cacheDir)) {
      const candidate = path.join(
        cacheDir,
        entry,
        'chrome-mac-arm64',
        'Google Chrome for Testing.app',
        'Contents',
        'MacOS',
        'Google Chrome for Testing',
      );
      if (existsSync(candidate)) return candidate;
    }
  }
  const systemChrome =
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return existsSync(systemChrome) ? systemChrome : undefined;
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let viteServer;
let replayUtils;
let routeUtils;

before(async () => {
  viteServer = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  replayUtils = await viteServer.ssrLoadModule(
    '/src/utils/driver-movement-replay.ts',
  );
  routeUtils = await viteServer.ssrLoadModule(
    '/src/utils/ride-route-snapshot.ts',
  );
});

after(async () => {
  await viteServer?.close();
});

const SAMPLE_APPROACH_POLYLINE = 'nej_B_vstEwQoKwQgEg^g^';
const SAMPLE_TRIP_POLYLINE = '|ai_BawstEwQoKwQgEg^g^';

function createSampleRides() {
  return [
    {
      rideId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      status: 'cancelled',
      cancelledBy: 'driver',
      pickupLabel: 'Blantyre Market',
      destinationLabel: 'QECH',
      acceptedAt: '2026-11-23T10:01:00Z',
      driverArrivedAt: '2026-11-23T10:05:00Z',
      pickupAt: '2026-11-23T10:06:00Z',
      endedAt: '2026-11-23T10:11:00Z',
      approachDistanceMeters: 1850,
      inProgressDistanceMeters: 920,
      approachPolyline: SAMPLE_APPROACH_POLYLINE,
      inProgressPolyline: SAMPLE_TRIP_POLYLINE,
      hasTimestampedSamples: true,
      pointsOfInterest: {
        accepted: {
          latitude: -15.79,
          longitude: 35.0,
          label: 'Accepted (S)',
          address: null,
          recordedAt: '2026-11-23T10:01:00Z',
        },
        pickup: {
          latitude: -15.786,
          longitude: 35.004,
          label: 'Blantyre Market',
          address: 'Victoria Ave',
          recordedAt: '2026-11-23T10:06:00Z',
        },
        destination: {
          latitude: -15.775,
          longitude: 35.012,
          label: 'QECH',
          address: null,
          recordedAt: null,
        },
        actualDropoff: null,
        cancelled: {
          latitude: -15.779,
          longitude: 35.009,
          label: 'Cancelled (X)',
          address: null,
          recordedAt: '2026-11-23T10:11:00Z',
        },
      },
      approachPoints: [
        {
          latitude: -15.79,
          longitude: 35.0,
          recordedAt: '2026-11-23T10:01:00Z',
          speedKmh: 28.4,
          heading: 45,
        },
        {
          latitude: -15.786,
          longitude: 35.004,
          recordedAt: '2026-11-23T10:06:00Z',
          speedKmh: 19.2,
          heading: null,
        },
      ],
      inProgressPoints: [
        {
          latitude: -15.786,
          longitude: 35.004,
          recordedAt: '2026-11-23T10:06:00Z',
          speedKmh: 22.0,
          heading: 38,
        },
        {
          latitude: -15.779,
          longitude: 35.009,
          recordedAt: '2026-11-23T10:11:00Z',
          speedKmh: 34.5,
          heading: null,
        },
      ],
    },
    {
      rideId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      status: 'completed',
      cancelledBy: null,
      pickupLabel: 'Chichiri',
      destinationLabel: 'Limbe',
      acceptedAt: '2026-11-23T09:00:00Z',
      driverArrivedAt: '2026-11-23T09:04:00Z',
      pickupAt: '2026-11-23T09:05:00Z',
      endedAt: '2026-11-23T09:20:00Z',
      approachDistanceMeters: 1100,
      inProgressDistanceMeters: 3400,
      approachPolyline: SAMPLE_APPROACH_POLYLINE,
      inProgressPolyline: SAMPLE_TRIP_POLYLINE,
      hasTimestampedSamples: false,
      pointsOfInterest: {
        accepted: {
          latitude: -15.792,
          longitude: 35.001,
          label: 'Accepted (S)',
          address: null,
          recordedAt: '2026-11-23T09:00:00Z',
        },
        pickup: {
          latitude: -15.786,
          longitude: 35.004,
          label: 'Chichiri',
          address: null,
          recordedAt: '2026-11-23T09:05:00Z',
        },
        destination: {
          latitude: -15.775,
          longitude: 35.012,
          label: 'Limbe',
          address: null,
          recordedAt: '2026-11-23T09:20:00Z',
        },
        actualDropoff: {
          latitude: -15.775,
          longitude: 35.012,
          label: 'Limbe',
          address: null,
          recordedAt: '2026-11-23T09:20:00Z',
        },
        cancelled: null,
      },
      approachPoints: [],
      inProgressPoints: [],
    },
  ];
}

test('buildRideReplayTimeline merges timestamped samples and computes missing headings', () => {
  const [ride] = createSampleRides();
  const timeline = replayUtils.buildRideReplayTimeline(ride);

  assert.equal(timeline.frames.length, 4);
  assert.equal(timeline.isPolylineOnly, false);
  assert.equal(timeline.approachFrameEndIndex, 1);
  assert.equal(timeline.frames[0].phase, 'approach');
  assert.equal(timeline.frames[0].speedKmh, 28.4);
  assert.ok(timeline.frames[1].heading !== null);
  assert.equal(timeline.frames[2].phase, 'in_progress');
  assert.equal(timeline.frames[3].speedKmh, 34.5);
});

test('buildRideReplayTimeline synthesizes frames for polyline-only historical rides', () => {
  const [, polylineOnlyRide] = createSampleRides();
  const timeline = replayUtils.buildRideReplayTimeline(polylineOnlyRide);

  assert.equal(timeline.isPolylineOnly, true);
  assert.equal(timeline.frames.length, 8);
  assert.equal(timeline.frames[0].isSynthetic, true);
  assert.equal(timeline.frames[0].speedKmh, null);
  assert.equal(timeline.frames[0].phase, 'approach');
  assert.equal(timeline.frames[4].phase, 'in_progress');
  assert.ok(timeline.frames[0].recordedAt);
});

test('splitTravelledFrames and collectReplayFitPoints slice partial phase trails and collect bounds', () => {
  const rides = createSampleRides();
  const timeline = replayUtils.buildRideReplayTimeline(rides[0]);

  const atApproachEnd = replayUtils.splitTravelledFrames(timeline.frames, 1);
  assert.equal(atApproachEnd.approachTravelled.length, 2);
  assert.equal(atApproachEnd.inProgressTravelled.length, 0);
  assert.equal(atApproachEnd.activeFrame?.phase, 'approach');

  const atTripEnd = replayUtils.splitTravelledFrames(timeline.frames, 3);
  assert.equal(atTripEnd.approachTravelled.length, 2);
  assert.equal(atTripEnd.inProgressTravelled.length, 2);
  assert.equal(atTripEnd.activeFrame?.phase, 'in_progress');

  const singleFit = replayUtils.collectReplayFitPoints(rides, rides[0].rideId);
  const allFit = replayUtils.collectReplayFitPoints(rides, null);
  assert.ok(allFit.length >= singleFit.length);
});

test('formatReplayTimestamp formats DD-MM-YYYY and formatReplaySpeed handles nulls', () => {
  const formatted = replayUtils.formatReplayTimestamp('2026-11-23T10:01:00Z');
  assert.match(formatted, /^\d{2}-\d{2}-2026/);
  assert.equal(replayUtils.formatReplaySpeed(31.25), '31.3 km/h');
  assert.equal(replayUtils.formatReplaySpeed(null), '—');
});

test('DriverTrackingMap reuses single MapContainer across Live <-> Replay transitions and advances replay driver marker in Puppeteer', async () => {
  const temporary = await mkdtemp(
    path.join(tmpdir(), 'ecoride-driver-replay-'),
  );
  const entry = path.join(temporary, 'entry.tsx');
  let browser;
  try {
    await writeFile(
      entry,
      `
      import React from ${JSON.stringify(path.join(root, 'node_modules/react/index.js'))};
      import { createRoot } from ${JSON.stringify(path.join(root, 'node_modules/react-dom/client.js'))};
      import { QueryClient, QueryClientProvider } from ${JSON.stringify(path.join(root, 'node_modules/@tanstack/react-query/build/modern/index.js'))};
      import L from ${JSON.stringify(path.join(root, 'node_modules/leaflet/dist/leaflet-src.js'))};
      import DriverTrackingMap from ${JSON.stringify(path.join(root, 'src/components/maps/driver-tracking-map.tsx'))};

      const originalInit = L.Map.prototype.initialize;
      window.mapInitCount = 0;
      L.Map.prototype.initialize = function (...args) {
        const result = originalInit.apply(this, args);
        window.map = this;
        window.mapInitCount += 1;
        return result;
      };

      const client = new QueryClient();
      const mount = createRoot(document.getElementById('root'));
      const liveSnapshot = {
        generatedAtUtc: '2026-11-23T10:15:00Z',
        driver: {
          driverId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
          displayName: 'Test Driver',
          status: 'online',
          operationalState: 'available',
        },
        location: {
          latitude: -15.785,
          longitude: 35.005,
          heading: 90,
          speed: 8,
          timestamp: '2026-11-23T10:15:00Z',
          source: 'driver_rest',
        },
        activeRide: null,
      };

      window.renderTracking = (replay) => {
        mount.render(
          <QueryClientProvider client={client}>
            <DriverTrackingMap
              snapshot={liveSnapshot}
              breadcrumbs={[]}
              followDriver={false}
              onManualMapInteraction={() => {}}
              replay={replay}
            />
          </QueryClientProvider>,
        );
      };
    `,
    );

    const bundle = await build({
      configFile: false,
      mode: 'production',
      root,
      envDir: temporary,
      resolve: {
        alias: {
          '@': path.join(root, 'src'),
          'react/jsx-runtime': path.join(
            root,
            'node_modules/react/jsx-runtime.js',
          ),
          'react/jsx-dev-runtime': path.join(
            root,
            'node_modules/react/jsx-dev-runtime.js',
          ),
        },
      },
      logLevel: 'silent',
      define: {
        'process.env.NODE_ENV': JSON.stringify('production'),
        'import.meta.env.VITE_MAP_TILE_PROVIDER': JSON.stringify('google'),
        'import.meta.env.VITE_GOOGLE_MAPS_TILES_API_KEY':
          JSON.stringify('google-test-key'),
        'import.meta.env.VITE_CARTO_BASEMAPS_API_KEY': JSON.stringify(''),
      },
      esbuild: { jsx: 'automatic', jsxDev: false },
      oxc: { jsx: { runtime: 'automatic', development: false } },
      build: {
        write: false,
        lib: { entry, formats: ['iife'], name: 'DriverReplayTest' },
        minify: false,
      },
    });

    const results = Array.isArray(bundle) ? bundle : [bundle];
    const code = results
      .flatMap((result) => result.output)
      .find((output) => output.type === 'chunk').code;

    const executablePath = resolveChromeExecutable();
    browser = await puppeteer.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });
    const page = await browser.newPage();
    const pageErrors = [];
    let sessionCount = 0;
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const url = request.url();
      if (request.method() === 'OPTIONS') {
        return request.respond({
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
            'Access-Control-Allow-Headers': 'content-type',
          },
        });
      }
      const json = (body) =>
        request.respond({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify(body),
        });
      if (url.includes('/createSession')) {
        sessionCount += 1;
        return json({
          session: `session-${sessionCount}`,
          expiry: String(Math.floor(Date.now() / 1000) + 3600),
          tileWidth: 256,
          tileHeight: 256,
        });
      }
      if (url.includes('/viewport?')) {
        return json({ copyright: 'Map data ©2026 Google' });
      }
      if (url.includes('tile.googleapis.com/v1/2dtiles')) {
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

    await page.setViewport({ width: 960, height: 720 });
    await page.setContent('<div id="root" style="width: 720px; height: 500px"></div>');
    await page.addStyleTag({
      content: await readFile(
        path.join(root, 'node_modules/leaflet/dist/leaflet.css'),
        'utf8',
      ),
    });
    await page.addStyleTag({
      content: `
        .h-full { height: 100%; }
        .w-full { width: 100%; }
        .admin-driver-marker { display: grid; width: 36px; height: 36px; place-items: center; border-radius: 9999px; background: #16a34a; }
        .admin-driver-marker--engaged { background: #ef4444; }
        .admin-route-endpoint { display: grid; width: 30px; height: 30px; place-items: center; border-radius: 9999px; color: white; font-weight: 700; }
        .admin-route-endpoint--accepted { background: #2563eb; }
        .admin-route-endpoint--pickup { background: #16a34a; }
        .admin-route-endpoint--destination { background: #ef4444; }
        .admin-route-endpoint--cancelled { background: #dc2626; }
      `,
    });
    await page.addScriptTag({ content: code });

    // 1. Live mode mount
    await page.evaluate(() => window.renderTracking(null));
    await page.waitForFunction(() => Boolean(window.map));
    await page.waitForFunction(() =>
      document
        .querySelector('.leaflet-control-attribution')
        ?.textContent?.includes('Google Maps'),
    );

    const liveState = await page.evaluate(() => {
      window.originalMap = window.map;
      return {
        mapInitCount: window.mapInitCount,
        driverCount: document.querySelectorAll('.admin-driver-marker').length,
      };
    });
    assert.equal(liveState.mapInitCount, 1);
    assert.equal(liveState.driverCount, 1);

    // 2. Switch to Replay mode (frame 0 -> frame 3)
    const rides = createSampleRides();
    const timeline = replayUtils.buildRideReplayTimeline(rides[0]);
    const frame0 = replayUtils.splitTravelledFrames(timeline.frames, 0);
    const frame3 = replayUtils.splitTravelledFrames(timeline.frames, 3);

    await page.evaluate(
      (payload) => window.renderTracking(payload),
      {
        rides,
        selectedRideId: rides[0].rideId,
        currentFrame: frame0.activeFrame,
        approachTravelled: frame0.approachTravelled,
        inProgressTravelled: frame0.inProgressTravelled,
        fitRequest: 1,
      },
    );

    await page.waitForFunction(
      () => document.querySelectorAll('.admin-route-endpoint').length === 4,
    );

    const replayFrame0State = await page.evaluate(
      (approachColor, tripColor) => {
        const markers = Array.from(
          document.querySelectorAll('.admin-route-endpoint'),
        ).map((el) => el.textContent?.trim());
        const strokes = Array.from(
          document.querySelectorAll('svg path.leaflet-interactive'),
        ).map((el) => el.getAttribute('stroke'));
        const driverMarker = document.querySelector('.admin-driver-marker');
        return {
          sameMap: window.map === window.originalMap,
          mapInitCount: window.mapInitCount,
          markers,
          hasApproachColor: strokes.includes(approachColor),
          hasTripColor: strokes.includes(tripColor),
          driverTransform:
            driverMarker?.closest('.leaflet-marker-icon')?.style.transform ?? '',
        };
      },
      routeUtils.PHASE_ROUTE_COLORS.approach,
      routeUtils.PHASE_ROUTE_COLORS.inProgress,
    );

    assert.equal(replayFrame0State.sameMap, true);
    assert.equal(replayFrame0State.mapInitCount, 1);
    assert.deepEqual(replayFrame0State.markers, ['S', 'P', 'D', 'X']);
    assert.equal(replayFrame0State.hasApproachColor, true);
    assert.equal(replayFrame0State.hasTripColor, true);

    // Advance replay to frame 3 -> replay driver marker moves and travelled paths render
    await page.evaluate(
      (payload) => window.renderTracking(payload),
      {
        rides,
        selectedRideId: rides[0].rideId,
        currentFrame: frame3.activeFrame,
        approachTravelled: frame3.approachTravelled,
        inProgressTravelled: frame3.inProgressTravelled,
        fitRequest: 1,
      },
    );

    await page.waitForFunction((prevTransform) => {
      const el = document
        .querySelector('.admin-driver-marker')
        ?.closest('.leaflet-marker-icon');
      return el && el.style.transform !== prevTransform;
    }, {}, replayFrame0State.driverTransform);

    // 3. Exit Replay mode -> restores live marker with same MapContainer & single Google session
    await page.evaluate(() => window.renderTracking(null));
    await page.waitForFunction(
      () =>
        document.querySelectorAll('.admin-route-endpoint').length === 0 &&
        document.querySelectorAll('.admin-driver-marker').length === 1,
    );

    const exitState = await page.evaluate(() => ({
      sameMap: window.map === window.originalMap,
      mapInitCount: window.mapInitCount,
    }));
    assert.equal(exitState.sameMap, true);
    assert.equal(exitState.mapInitCount, 1);
    assert.equal(sessionCount, 1);
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    await rm(temporary, { recursive: true, force: true });
  }
});
