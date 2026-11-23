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
let utils;

before(async () => {
  viteServer = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  utils = await viteServer.ssrLoadModule('/src/utils/ride-route-snapshot.ts');
});

after(async () => {
  await viteServer?.close();
});

const SAMPLE_APPROACH_POLYLINE = 'nej_B_vstEwQoKwQgEg^g^';
const SAMPLE_TRIP_POLYLINE = '|ai_BawstEwQoKwQgEg^g^';

function createSampleSnapshot() {
  return {
    rideId: '11111111-1111-4111-8111-111111111111',
    status: 'cancelled',
    cancelledBy: 'driver',
    cancellationReason: 'Rider did not show up',
    approachPolyline: SAMPLE_APPROACH_POLYLINE,
    inProgressPolyline: SAMPLE_TRIP_POLYLINE,
    approachDistanceMeters: 6176,
    inProgressDistanceMeters: 1420,
    hasRecordedMovement: true,
    staticSnapshotUrl: null,
    timestamps: {
      requestedAt: '2026-11-23T10:00:00Z',
      acceptedAt: '2026-11-23T10:01:00Z',
      driverArrivedAt: '2026-11-23T10:06:00Z',
      pickupAt: '2026-11-23T10:07:00Z',
      dropoffAt: null,
      cancelledAt: '2026-11-23T10:12:00Z',
    },
    pointsOfInterest: {
      accepted: {
        latitude: -15.815,
        longitude: 34.975,
        label: 'Accepted (S)',
        address: null,
        recordedAt: '2026-11-23T10:01:00Z',
      },
      pickup: {
        latitude: -15.786,
        longitude: 35.004,
        label: 'Blantyre Market',
        address: 'Victoria Ave',
        recordedAt: '2026-11-23T10:07:00Z',
      },
      destination: {
        latitude: -15.775,
        longitude: 35.012,
        label: 'Queen Elizabeth Central Hospital',
        address: 'Chipatala Ave',
        recordedAt: null,
      },
      actualDropoff: null,
      cancelled: {
        latitude: -15.768,
        longitude: 35.028,
        label: 'Cancelled (X)',
        address: null,
        recordedAt: '2026-11-23T10:12:00Z',
      },
    },
    defaultBounds: null,
    maxBounds: null,
    approachPoints: [],
    inProgressPoints: [],
  };
}

test('decodePhasePoints decodes Google polylines and falls back to trail samples', () => {
  const decoded = utils.decodePhasePoints(SAMPLE_APPROACH_POLYLINE, []);
  assert.deepEqual(decoded, [
    [-15.786, 35.004],
    [-15.783, 35.006],
    [-15.78, 35.007],
    [-15.775, 35.012],
  ]);

  const fallback = utils.decodePhasePoints(null, [
    {
      latitude: -13.95,
      longitude: 33.79,
      recordedAt: '2026-11-23T10:00:00Z',
      speedKmh: 24,
      heading: 90,
    },
    {
      latitude: 999,
      longitude: 33.8,
      recordedAt: '2026-11-23T10:00:10Z',
      speedKmh: null,
      heading: null,
    },
  ]);
  assert.deepEqual(fallback, [[-13.95, 33.79]]);
});

test('resolveDefaultRouteBounds frames P and D while resolveMaxRouteBounds encloses S, P, D, X and routes', () => {
  const snapshot = createSampleSnapshot();
  const defaults = utils.resolveDefaultRouteBounds(snapshot);
  assert.ok(defaults.bounds);
  assert.equal(defaults.singlePoint, null);

  const [defSw, defNe] = defaults.bounds;
  assert.ok(defSw[0] <= -15.786 && defNe[0] >= -15.775);
  assert.ok(defSw[1] <= 35.004 && defNe[1] >= 35.012);
  // S (-15.815, 34.975) and X (-15.768, 35.028) sit outside the tight P+D default frame
  assert.ok(defSw[0] > -15.815);
  assert.ok(defNe[1] < 35.028);

  const maxBounds = utils.resolveMaxRouteBounds(snapshot);
  assert.ok(maxBounds);
  const [maxSw, maxNe] = maxBounds;
  assert.ok(maxSw[0] < -15.815 && maxSw[1] < 34.975);
  assert.ok(maxNe[0] > -15.768 && maxNe[1] > 35.028);
});

test('resolveDefaultRouteBounds handles single-point fallback cleanly', () => {
  const snapshot = createSampleSnapshot();
  snapshot.pointsOfInterest.destination = null;
  snapshot.pointsOfInterest.accepted = null;
  snapshot.pointsOfInterest.cancelled = null;
  snapshot.approachPolyline = null;
  snapshot.inProgressPolyline = null;

  const resolved = utils.resolveDefaultRouteBounds(snapshot);
  assert.equal(resolved.bounds, null);
  assert.deepEqual(resolved.singlePoint, [-15.786, 35.004]);
  assert.ok(utils.computeRouteBounds([[-15.786, 35.004]]));
});

test('fallback builders and merger preserve POIs from AdminLiveRide and CorporateRideHistoryItem', () => {
  const liveFallback = utils.buildFallbackRouteSnapshotFromLiveRide({
    id: 'ride-1',
    riderId: 'rider-1',
    riderName: 'Test Rider',
    driverId: 'driver-1',
    driverName: 'Test Driver',
    lastAssignedDriverId: null,
    lastAssignedDriverName: null,
    dispatchOffers: [],
    status: 'cancelled',
    completionOutcome: null,
    rideType: 'normal',
    driverSelectionMode: 'auto',
    pickupLabel: 'Pickup Spot',
    pickupAddress: 'Addr 1',
    destinationLabel: 'Drop Spot',
    destinationAddress: 'Addr 2',
    fare: 5000,
    actualFare: null,
    fareCollected: null,
    baseFare: null,
    distanceFare: null,
    timeFare: null,
    serviceFare: null,
    originalFare: null,
    driverEarnings: null,
    promoDiscount: null,
    appliedPromotionId: null,
    referralBalanceUsed: null,
    rideHubBalanceReservedAmount: null,
    walletReservationStatus: 'none',
    distanceMeters: 2000,
    estimatedDistanceMeters: 2000,
    actualDistanceMeters: null,
    etaMinutes: 5,
    estimatedDurationSeconds: 300,
    actualDurationSeconds: null,
    requestedAt: '2026-11-23T10:00:00Z',
    acceptedAt: '2026-11-23T10:01:00Z',
    scheduledAt: null,
    driverArrivedAt: null,
    pickupTime: null,
    dropoffTime: null,
    createdAt: '2026-11-23T10:00:00Z',
    updatedAt: '2026-11-23T10:02:00Z',
    cancelledAt: '2026-11-23T10:03:00Z',
    originLatitude: -13.95,
    originLongitude: 33.79,
    destinationLatitude: -13.93,
    destinationLongitude: 33.81,
    paymentType: 'cash',
    paymentStatus: 'pending',
    paymentId: null,
    paymentMethodId: null,
    actualCashCollected: null,
    changeGiven: null,
    creditedToRider: null,
    isOverDriven: false,
    overdrivenOriginalFare: null,
    overdrivenFare: null,
    overdrivenExtraDistanceMeters: null,
    overdrivenDetectedAt: null,
    pendingAdditionalFare: null,
    outstandingBalanceAppliedAmount: 0,
    cancellationReason: 'Test',
    cancellationReasonCode: 'test',
    cancelledBy: 'driver',
    corporateUserId: null,
    vehicleId: null,
    routeSnapshotUrl: null,
    acceptedLatitude: -13.96,
    acceptedLongitude: 33.78,
    cancelledLatitude: -13.955,
    cancelledLongitude: 33.785,
    approachDistanceMeters: 850,
    hasApproachRoute: true,
    cancelledRouteSnapshotUrl: '/api/rides/ride-1/cancelled-route-map.png',
  });

  assert.equal(liveFallback.pointsOfInterest.accepted?.latitude, -13.96);
  assert.equal(liveFallback.pointsOfInterest.cancelled?.latitude, -13.955);
  assert.equal(liveFallback.approachDistanceMeters, 850);
  assert.equal(utils.hasRenderableRouteSnapshotData(liveFallback), true);

  const corpFallback = utils.buildFallbackRouteSnapshotFromCorporateRide({
    rideId: 'corp-1',
    requestedAt: '2026-11-23T10:00:00Z',
    riderName: 'Corp Rider',
    pickupAddress: 'Corp Pickup',
    dropoffAddress: 'Corp Drop',
    status: 'completed',
    originLatitude: -13.95,
    originLongitude: 33.79,
    destinationLatitude: -13.93,
    destinationLongitude: 33.81,
    actualDistanceMeters: 3120,
  });

  const merged = utils.mergeRouteSnapshotWithFallback(undefined, corpFallback);
  assert.equal(merged.rideId, 'corp-1');
  assert.equal(utils.formatRoutePhaseDistance(6176), '6.18 km');
  assert.equal(utils.formatRoutePhaseDistance(850), '850 m');
  assert.equal(utils.formatRoutePhaseDistance(null), '—');
});

test('RideRouteSnapshotMap renders Google basemap, green/red polylines, S/P/D/X markers, maxBounds, and reset/fit controls in Puppeteer', async () => {
  const temporary = await mkdtemp(
    path.join(tmpdir(), 'ecoride-route-snapshot-'),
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
      import RideRouteSnapshotMap from ${JSON.stringify(path.join(root, 'src/components/maps/ride-route-snapshot-map.tsx'))};

      const originalCreateMap = L.map;
      L.map = function patchedMap(...args) {
        const instance = originalCreateMap.apply(this, args);
        window.map = instance;
        return instance;
      };
      // Also hook Map.prototype.initialize so react-leaflet's new L.Map(...) is captured.
      const originalInit = L.Map.prototype.initialize;
      L.Map.prototype.initialize = function (...args) {
        const result = originalInit.apply(this, args);
        window.map = this;
        return result;
      };

      const client = new QueryClient();
      const mount = createRoot(document.getElementById('root'));
      window.renderSnapshot = (snapshot) => {
        mount.render(
          <QueryClientProvider client={client}>
            <RideRouteSnapshotMap snapshot={snapshot} />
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
        lib: { entry, formats: ['iife'], name: 'RouteSnapshotTest' },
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
        return json({
          session: 'test-google-session',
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

    await page.setViewport({ width: 900, height: 700 });
    await page.setContent('<div id="root" style="width: 480px"></div>');
    await page.addStyleTag({
      content: await readFile(
        path.join(root, 'node_modules/leaflet/dist/leaflet.css'),
        'utf8',
      ),
    });
    await page.addStyleTag({
      content: `
        .relative { position: relative; }
        .h-72 { height: 18rem; }
        .h-full { height: 100%; }
        .w-full { width: 100%; }
        .admin-route-endpoint { display: grid; width: 30px; height: 30px; place-items: center; border-radius: 9999px; color: white; font-weight: 700; }
        .admin-route-endpoint--accepted { background: #2563eb; }
        .admin-route-endpoint--pickup { background: #16a34a; }
        .admin-route-endpoint--destination { background: #ef4444; }
        .admin-route-endpoint--cancelled { background: #dc2626; }
      `,
    });
    await page.addScriptTag({ content: code });

    const sample = createSampleSnapshot();
    await page.evaluate((snap) => window.renderSnapshot(snap), sample);
    await page.waitForFunction(() => Boolean(window.map));
    await page.waitForFunction(() =>
      document
        .querySelector('.leaflet-control-attribution')
        ?.textContent?.includes('Google Maps'),
    );
    await page.waitForFunction(
      () =>
        document.querySelectorAll('.admin-route-endpoint').length === 4 &&
        document.querySelectorAll('svg path.leaflet-interactive').length >= 2,
    );

    const inspected = await page.evaluate(
      (approachColor, tripColor) => {
        const markers = Array.from(
          document.querySelectorAll('.admin-route-endpoint'),
        ).map((el) => ({
          text: el.textContent?.trim(),
          classes: el.className,
        }));
        const pathStrokes = Array.from(
          document.querySelectorAll('svg path.leaflet-interactive'),
        ).map((el) => el.getAttribute('stroke'));
        const maxBounds = window.map.options.maxBounds;
        const initialCenter = window.map.getCenter();
        const initialContainsAccepted = window.map
          .getBounds()
          .contains([-15.815, 34.975]);
        return {
          markers,
          pathStrokes,
          mapSize: window.map.getSize(),
          hasMaxBounds: Boolean(maxBounds),
          maxBoundsViscosity: window.map.options.maxBoundsViscosity,
          initialCenter: [initialCenter.lat, initialCenter.lng],
          initialContainsAccepted,
          hasApproachColor: pathStrokes.includes(approachColor),
          hasTripColor: pathStrokes.includes(tripColor),
          legendText: document.body.innerText,
        };
      },
      utils.PHASE_ROUTE_COLORS.approach,
      utils.PHASE_ROUTE_COLORS.inProgress,
    );

    assert.ok(inspected.mapSize.x > 300 && inspected.mapSize.y > 200);
    assert.deepEqual(
      inspected.markers.map((m) => m.text),
      ['S', 'P', 'D', 'X'],
    );
    assert.equal(inspected.hasApproachColor, true);
    assert.equal(inspected.hasTripColor, true);
    assert.equal(inspected.hasMaxBounds, true);
    assert.equal(inspected.maxBoundsViscosity, 1.0);
    assert.equal(inspected.initialContainsAccepted, false);
    assert.ok(inspected.legendText.includes('6.18 km'));
    assert.ok(inspected.legendText.includes('1.42 km'));

    // Click "Fit all points" -> bounds now include S (-15.815, 34.975)
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(
        (el) => el.textContent?.trim() === 'Fit all points',
      );
      btn?.click();
    });
    await page.waitForFunction(() =>
      window.map.getBounds().contains([-15.815, 34.975]),
    );

    // Click "Reset view" -> restores default P+D frame
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(
        (el) => el.textContent?.trim() === 'Reset view',
      );
      btn?.click();
    });
    await page.waitForFunction(
      () => !window.map.getBounds().contains([-15.815, 34.975]),
    );

    // Empty snapshot renders clean fallback message
    await page.evaluate(() =>
      window.renderSnapshot({
        rideId: '22222222-2222-4222-8222-222222222222',
        status: 'cancelled',
        cancelledBy: 'rider',
        cancellationReason: null,
        approachPolyline: null,
        inProgressPolyline: null,
        approachDistanceMeters: null,
        inProgressDistanceMeters: null,
        hasRecordedMovement: false,
        staticSnapshotUrl: null,
        timestamps: {
          requestedAt: null,
          acceptedAt: null,
          driverArrivedAt: null,
          pickupAt: null,
          dropoffAt: null,
          cancelledAt: null,
        },
        pointsOfInterest: {
          accepted: null,
          pickup: null,
          destination: null,
          actualDropoff: null,
          cancelled: null,
        },
        defaultBounds: null,
        maxBounds: null,
        approachPoints: [],
        inProgressPoints: [],
      }),
    );
    await page.waitForFunction(() =>
      document.body.innerText.includes(
        'No recorded route snapshot is available.',
      ),
    );
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser?.close();
    await rm(temporary, { recursive: true, force: true });
  }
});
