# Route snapshots and driver online duration — Admin

| Metadata | Value |
| --- | --- |
| Substream | 03 |
| Date | 14 September 2026 |
| Repository | ecoride_admin |
| Branch | main |
| Author | Codex |
| Verification | Focused regression checks and builds passed; existing broader-suite limitations reported below |

## Executive Summary

The approved driver duration is **12 hours configured and 12 hours fallback**. Admin can trigger completed-route snapshot generation without a mobile activity view. This report records implementation and complete pending agent-owned code; it is not evidence of production deployment.

## Detailed Technical Breakdown

Administrative snapshot rendering
---------------------------------

RouteSnapshotImage is a shared behavior wrapper around the exact existing route image/anchor implementation. It retains the route image className, lazy loading, no-referrer policy, alternate text, new-tab link treatment and existing max-w-sm border/surface shell. On image failure it uses text-xs/text-muted-foreground, role=alert and the existing btn-secondary primitive for Retry route snapshot. Retrying preserves the signed query and adds a retry counter to allow another asset request; it does not poll. Retry buttons are outside anchors. Failure is scoped to the attempted URL, so another ride's image is not hidden by an earlier failure.

RidesActivityPage and CorporateRideDetailsPanel use the component inside their existing DetailSection Route block; missing recorded route URLs receive an explicit unavailable message. RiderDetailsDialog and the finance ledger use the same component while preserving their original thumbnail dimensions/classes and surrounding data-page/table primitives. No additional visual design system, CSS file, colors, typography or modal shell was introduced. Source references: rides-activity-page.tsx and corporate-admin-rides-page.tsx route sections; rider-details-dialog.tsx and finances-page.tsx thumbnail call sites; shared form-controls/data-page-primitives and existing btn-secondary feedback patterns.

The API companion supplies a signed generation URL before a snapshot is persisted. Thus opening admin ride details can generate the image independently of the rider or driver apps. Existing API asset resolution remains in api.ts; there is no additional privileged browser API or stored token.

Admin-managed driver duration
----------------------------

The existing System Configurations catalogue/table/editor displays the backend Driver App entry, DriverPresence:OnlineDurationHours, with a seeded/default value of 12. validateConfigValue adds whole-decimal-hour validation from 1 to 168 and renders it through existing field validation. No separate settings panel was needed. Existing InputControl, DataSelector, pending-change confirmation and audit UI remain authoritative.

scripts/test-route-snapshot.mjs compiles the actual shared component, uses headless Puppeteer with mocked image responses, and verifies failed load, explicit retry, recovery, preserved signature, no nested button/link and ride change behavior. It also extracts and executes the real settings validation function with valid/invalid boundaries. Test traffic is intercepted; no production requests or messages are sent.

## Touched Files Matrix

| File | State | Added / removed |
| --- | --- | --- |
| `scripts/test-route-snapshot.mjs` | New | +71 / -0 |
| `src/components/rider-details-dialog.tsx` | Modified | +2 / -7 |
| `src/components/route-snapshot-image.tsx` | New | +42 / -0 |
| `src/pages/corporate/corporate-admin-rides-page.tsx` | Modified | +3 / -17 |
| `src/pages/finances/finances-page.tsx` | Modified | +2 / -7 |
| `src/pages/rides/rides-activity-page.tsx` | Modified | +3 / -17 |
| `src/pages/settings/system-configs-page.tsx` | Modified | +7 / -0 |

## Git Diff Baseline

Baseline: `d1fb01673da6b2d7df83b994ce5228e0b7df1ab4` on `main`. Previous available release tag `1.0.0.02` resolves to `d1fb01673da6b2d7df83b994ce5228e0b7df1ab4`. Full patch includes every agent-owned pending source/config/test path listed below, including earlier uncommitted booking/presence repair where stated. It does not attribute unrelated user work to this task. New files are full `/dev/null` additions. Documentation files are excluded from their own embedded patch to avoid recursion. Runtime version files were not changed.

Scope: 7 source/config/test files, +130/-48. Patch SHA-256: `a55874d51ac2757637e5951c5b652d6cf711fd83a63104842ccf1a22ddd2eb32`.

```diff
diff --git a/src/components/rider-details-dialog.tsx b/src/components/rider-details-dialog.tsx
index 60028f39c24c583ec0d2311c8504d0674a146f09..eaf3798a805a043f4a92e9050d0bd954c3751d7a 100644
--- a/src/components/rider-details-dialog.tsx
+++ b/src/components/rider-details-dialog.tsx
@@ -1,3 +1,4 @@
+import { RouteSnapshotImage } from './route-snapshot-image';
 import { useEffect, useRef } from 'react';
 import { createPortal } from 'react-dom';
 import { useQuery } from '@tanstack/react-query';
@@ -154,13 +155,7 @@ export function RiderDetailsDialog({ riderId, onClose }: { riderId: string; onCl
                             <td className="px-4 py-4">
                               <div className="flex items-start gap-3">
                                 {ride.routeSnapshotUrl ? (
-                                  <img
-                                    src={ride.routeSnapshotUrl}
-                                    alt="Ride route snapshot"
-                                    referrerPolicy="no-referrer"
-                                    className="h-16 w-16 rounded-md border border-border object-cover"
-                                    loading="lazy"
-                                  />
+                                  <RouteSnapshotImage src={ride.routeSnapshotUrl} className="h-16 w-16 rounded-md border border-border object-cover" />
                                 ) : (
                                   <div className="flex h-16 w-16 items-center justify-center rounded-md border border-dashed border-border bg-muted text-[11px] text-muted-foreground">
                                     No map
diff --git a/src/pages/corporate/corporate-admin-rides-page.tsx b/src/pages/corporate/corporate-admin-rides-page.tsx
index d04f30a7d64e416e4bc0c5fe6bda7c15bfcc4f09..2b4d996fa0474030ae73c7d91faaec0c17f12ccb 100644
--- a/src/pages/corporate/corporate-admin-rides-page.tsx
+++ b/src/pages/corporate/corporate-admin-rides-page.tsx
@@ -1,3 +1,4 @@
+import { RouteSnapshotImage } from '../../components/route-snapshot-image';
 import { AdminRideBookingDialog } from '../../components/admin-ride-booking-dialog';
 import { Fragment, useEffect, useState, type ReactNode } from 'react';
 import { useQuery } from '@tanstack/react-query';
@@ -114,24 +115,9 @@ function CorporateRideDetailsPanel({ ride }: { ride: CorporateRideHistoryItem })
       <DetailSection title="Route">
         {ride.routeSnapshotUrl ? (
           <div className="sm:col-span-2 xl:col-span-3">
-            <a
-              href={ride.routeSnapshotUrl}
-              target="_blank"
-              rel="noreferrer"
-              referrerPolicy="no-referrer"
-              className="block max-w-sm overflow-hidden rounded-md border border-border bg-muted"
-              aria-label="Open route snapshot"
-            >
-              <img
-                src={ride.routeSnapshotUrl}
-                alt="Ride route snapshot"
-                referrerPolicy="no-referrer"
-                className="aspect-square w-full object-cover"
-                loading="lazy"
-              />
-            </a>
+            <RouteSnapshotImage src={ride.routeSnapshotUrl} openOnClick className="aspect-square w-full object-cover" />
           </div>
-        ) : null}
+        ) : <p className="text-xs text-muted-foreground">No recorded route snapshot is available.</p>}
         <DetailItem label="Pickup Label" value={ride.pickupLabel || '—'} />
         <DetailItem label="Pickup Address" value={ride.pickupAddress || '—'} />
         <DetailItem
diff --git a/src/pages/finances/finances-page.tsx b/src/pages/finances/finances-page.tsx
index 1709fbfa856934b5d744d7e5deff12d838084f0a..a01295770324f8936b2b6c918a0f0da9752957f5 100644
--- a/src/pages/finances/finances-page.tsx
+++ b/src/pages/finances/finances-page.tsx
@@ -1,3 +1,4 @@
+import { RouteSnapshotImage } from '../../components/route-snapshot-image';
 import { InputControl } from '../../components/form-controls';
 import { keepPreviousData, useQuery } from '@tanstack/react-query';
 import { useEffect, useMemo, useState } from 'react';
@@ -1339,13 +1340,7 @@ export default function FinancesPage() {
                                   <td className={`px-4 py-2 text-xs ${subTextClassName}`}>
                                     <div className="flex items-start gap-3">
                                       {ride.routeSnapshotUrl ? (
-                                        <img
-                                          src={ride.routeSnapshotUrl}
-                                          alt="Ride route snapshot"
-                                          referrerPolicy="no-referrer"
-                                          className="h-14 w-14 rounded-2xl border border-border object-cover"
-                                          loading="lazy"
-                                        />
+                                        <RouteSnapshotImage src={ride.routeSnapshotUrl} className="h-14 w-14 rounded-2xl border border-border object-cover" />
                                       ) : (
                                         <div
                                           className={`flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed ${isCorporateRide ? 'border-white/40 bg-white/10 text-white/70' : 'border-gray-200 bg-gray-50 text-muted-foreground'}`}
diff --git a/src/pages/rides/rides-activity-page.tsx b/src/pages/rides/rides-activity-page.tsx
index 74d4495829ed8b605abfaa5ed79ae75b867392aa..11175f328624c8fca8b52fd8401d068c34497705 100644
--- a/src/pages/rides/rides-activity-page.tsx
+++ b/src/pages/rides/rides-activity-page.tsx
@@ -1,3 +1,4 @@
+import { RouteSnapshotImage } from '../../components/route-snapshot-image';
 import { AdminRideBookingDialog } from '../../components/admin-ride-booking-dialog';
 import { InputControl } from '../../components/form-controls';
 import { Fragment, useMemo, useState, type ReactNode } from 'react';
@@ -265,24 +266,9 @@ function RideDetailsPanel({ ride }: { ride: AdminLiveRide }) {
       <DetailSection title="Route">
         {ride.routeSnapshotUrl ? (
           <div className="sm:col-span-2 xl:col-span-3">
-            <a
-              href={ride.routeSnapshotUrl}
-              target="_blank"
-              rel="noreferrer"
-              referrerPolicy="no-referrer"
-              className="block max-w-sm overflow-hidden rounded-md border border-border bg-muted"
-              aria-label="Open route snapshot"
-            >
-              <img
-                src={ride.routeSnapshotUrl}
-                alt="Ride route snapshot"
-                referrerPolicy="no-referrer"
-                className="aspect-square w-full object-cover"
-                loading="lazy"
-              />
-            </a>
+            <RouteSnapshotImage src={ride.routeSnapshotUrl} openOnClick className="aspect-square w-full object-cover" />
           </div>
-        ) : null}
+        ) : <p className="text-xs text-muted-foreground">No recorded route snapshot is available.</p>}
         <DetailItem label="Pickup Label" value={ride.pickupLabel || '—'} />
         <DetailItem label="Pickup Address" value={ride.pickupAddress || '—'} />
         <DetailItem
diff --git a/src/pages/settings/system-configs-page.tsx b/src/pages/settings/system-configs-page.tsx
index 8ac72460aa505234418c09636919b142da42c7cf..796e8cf6dde342d67bfaad09d13b0ffe17338fe1 100644
--- a/src/pages/settings/system-configs-page.tsx
+++ b/src/pages/settings/system-configs-page.tsx
@@ -64,6 +64,13 @@ function requiresSuperAdminConfig(key: string, category?: string | null): boolea
 }
 
 function validateConfigValue(configKey: string, dataType: string, value: string): string | null {
+  if (configKey === 'DriverPresence:OnlineDurationHours') {
+    const hours = Number(value);
+    if (!/^\d+$/.test(value.trim()) || !Number.isInteger(hours) || hours < 1 || hours > 168) {
+      return 'Driver online duration must be a whole number of hours from 1 to 168.';
+    }
+  }
+
   if (configKey === 'Safety:DistressPhoneNumber' && !/^\+[1-9][0-9 ()-]{7,20}$/.test(value)) {
     return 'Enter the distress number in international format, for example +265 893 236 026.';
   }
diff --git a/scripts/test-route-snapshot.mjs b/scripts/test-route-snapshot.mjs
new file mode 100644
index 0000000000000000000000000000000000000000..145fa323d2392c355127cd2e6d1471ee44892355
--- /dev/null
+++ b/scripts/test-route-snapshot.mjs
@@ -0,0 +1,71 @@
+import assert from 'node:assert/strict';
+import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
+import ts from 'typescript';
+import { tmpdir } from 'node:os';
+import path from 'node:path';
+import { fileURLToPath } from 'node:url';
+import { build } from 'vite';
+import puppeteer from 'puppeteer';
+
+const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
+const temporary = await mkdtemp(path.join(tmpdir(), 'ecoride-route-snapshot-test-'));
+let browser;
+try {
+  const settingsSource = await readFile(path.join(root, 'src/pages/settings/system-configs-page.tsx'), 'utf8');
+  const syntax = ts.createSourceFile('settings.tsx', settingsSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
+  const validation = syntax.statements.find(statement => ts.isFunctionDeclaration(statement) && statement.name?.text === 'validateConfigValue');
+  assert.ok(validation, 'exercise the real settings validation function');
+  const compiled = ts.transpileModule(validation.getText(syntax), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
+  const validate = new Function(`${compiled}; return validateConfigValue;`)();
+  for (const value of ['1', '12', '24', '168']) assert.equal(validate('DriverPresence:OnlineDurationHours', 'int', value), null);
+  for (const value of ['', '0', '169', '1.5', 'NaN', '1e1', '0xC']) assert.equal(typeof validate('DriverPresence:OnlineDurationHours', 'int', value), 'string');
+  const entry = path.join(temporary, 'entry.tsx');
+  await writeFile(entry, `
+    import React from ${JSON.stringify(path.join(root, 'node_modules/react/index.js'))};
+    import { createRoot } from ${JSON.stringify(path.join(root, 'node_modules/react-dom/client.js'))};
+    import { RouteSnapshotImage } from ${JSON.stringify(path.join(root, 'src/components/route-snapshot-image.tsx'))};
+    const root = createRoot(document.getElementById('root'));
+    window.showSnapshot = (src) => root.render(React.createElement(RouteSnapshotImage,
+      { src, className: 'aspect-square w-full object-cover', openOnClick: true }));
+  `);
+  const bundle = await build({
+    configFile: false, root, logLevel: 'silent',
+    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
+    esbuild: { jsx: 'automatic' },
+    build: { write: false, lib: { entry, formats: ['iife'], name: 'SnapshotTest' }, minify: false },
+  });
+  const builds = Array.isArray(bundle) ? bundle : [bundle];
+  const code = builds.flatMap(result => result.output).find(output => output.type === 'chunk').code;
+  browser = await puppeteer.launch({ headless: true });
+  const page = await browser.newPage();
+  let requests = 0;
+  await page.setRequestInterception(true);
+  page.on('request', request => {
+    if (request.url().startsWith('https://snapshot.example/')) {
+      requests += 1;
+      if (requests === 1) return request.respond({ status: 503, body: 'Unavailable' });
+      return request.respond({ status: 200, contentType: 'image/png', body: Buffer.from(
+        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS1sAAAAASUVORK5CYII=', 'base64') });
+    }
+    return request.abort();
+  });
+  await page.setContent('<div id="root"></div>');
+  await page.addScriptTag({ content: code });
+  await page.evaluate(() => window.showSnapshot('https://snapshot.example/ride.png?sig=test'));
+  await page.waitForSelector('[role="alert"] button');
+  assert.equal(await page.$eval('button', button => button.textContent.trim()), 'Retry route snapshot');
+  assert.equal(await page.$('a button'), null, 'retry is never nested in a link');
+  await page.click('button');
+  await page.waitForFunction(() => document.querySelector('img')?.naturalWidth > 0);
+  assert.equal(requests, 2, 'one generation retry without a polling loop');
+  assert.equal(await page.$('[role="alert"]'), null);
+  assert.equal(await page.$eval('img', image => image.referrerPolicy), 'no-referrer');
+  assert.match(await page.$eval('a', link => link.href), /sig=test&retry=1$/);
+  await page.evaluate(() => window.showSnapshot('https://snapshot.example/other.png?sig=other'));
+  await page.waitForFunction(() => document.querySelector('img')?.src.includes('other.png') && document.querySelector('img')?.naturalWidth > 0);
+  assert.equal(await page.$('[role="alert"]'), null, 'changing rides clears the previous failure');
+  console.log('PASS: duration field validation, failed generation, explicit retry, image recovery, signed URL preservation, safe link structure, ride changes.');
+} finally {
+  if (browser) await browser.close();
+  await rm(temporary, { recursive: true, force: true });
+}
diff --git a/src/components/route-snapshot-image.tsx b/src/components/route-snapshot-image.tsx
new file mode 100644
index 0000000000000000000000000000000000000000..fea462b250b7ec900669dfc33dd1236ccd550314
--- /dev/null
+++ b/src/components/route-snapshot-image.tsx
@@ -0,0 +1,42 @@
+import { useState } from 'react';
+
+/** An on-demand route asset: the API generates it on first view and reuses it thereafter. */
+export function RouteSnapshotImage({ src, className, openOnClick = false }: {
+  src: string;
+  className: string;
+  openOnClick?: boolean;
+}) {
+  const [attempt, setAttempt] = useState(0);
+  const [failedUrl, setFailedUrl] = useState<string>();
+  const requestUrl = attempt === 0 ? src : `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}`;
+
+  if (failedUrl === requestUrl) {
+    return (
+      <div className="space-y-2" role="alert">
+        <p className="text-xs text-muted-foreground">Route snapshot could not be loaded.</p>
+        <button type="button" className="btn-secondary" onClick={() => setAttempt(value => value + 1)}>
+          Retry route snapshot
+        </button>
+      </div>
+    );
+  }
+
+  const image = (
+    <img
+      key={requestUrl}
+      src={requestUrl}
+      alt="Ride route snapshot"
+      referrerPolicy="no-referrer"
+      className={className}
+      loading="lazy"
+      onError={() => setFailedUrl(requestUrl)}
+    />
+  );
+  return openOnClick ? (
+    <a href={requestUrl} target="_blank" rel="noreferrer" referrerPolicy="no-referrer"
+      className="block max-w-sm overflow-hidden rounded-md border border-border bg-muted"
+      aria-label="Open route snapshot">
+      {image}
+    </a>
+  ) : image;
+}
```

## Empirical Build & Verification Results

- npm run build passed (TypeScript and Vite production build); existing bundle-size advisories remain. Log: /tmp/ecoride-snapshot-presence-admin-build-final.log.
- npm run lint passed with the repository's zero-warning policy. Log: /tmp/ecoride-snapshot-presence-admin-lint-final.log.
- node scripts/test-route-snapshot.mjs passed actual-component browser checks and real configuration validation boundaries. Log: /tmp/ecoride-admin-route-snapshot-browser.log.
- Shared component shells/classes/feedback were compared at code level against their original call sites. Only the requested unavailable/retry states were added. No new CSS primitives were necessary.
- Full signed-image generation is covered by the API's mocked-storage/Maps admin-first integration of service calls; no authenticated production browser audit or real Maps charge was performed.

## Deployment

Deploy the API and ordered migration 159, then the admin and updated driver app. Existing completed rides with recorded polylines are available on demand without rebooking or mobile activity. The seeded setting appears in System Configurations under Driver App. No production deployment was performed.
