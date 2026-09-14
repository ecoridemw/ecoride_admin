# Actual drop-off details

| Metadata | Value |
| --- | --- |
| Substream | 4 |
| Date | 2026-09-14 |
| Target repository | ecoride_admin |
| Active branch | main |
| Author | Codex |
| Verification status | Build, lint, browser QA and full-patch verification passed |

## Executive Summary

Expose the recorded completed-route endpoint and show its resolved drop-off label, address and coordinates alongside the requested destination in admin.

## Detailed Technical Breakdown

Admin and corporate ride Route sections now show Actual Drop-off Label, Actual Drop-off Address and Actual Drop-off Coordinates immediately after the requested destination fields. Both reuse `ActualDropoffDetails`, which fetches `/places/reverse-geocode` through the centralized Axios client and React Query only for valid supplied coordinates. Query cancellation, coordinate-based cache keys, a 24-hour stale time, one automatic retry and explicit retry are provided.

The POI/city, POI, name and formatted address form the label preference order. Recorded coordinates are never replaced by reverse-geocoder coordinates or the planned destination. Missing/invalid evidence displays Not recorded without a request. Lookup loading and failure remain beside the fields; coordinates stay visible after lookup failure and raw errors are not rendered. The explanatory text identifies the last recorded completed-route point and that label/address are resolved from it.

`DetailItem` was extracted verbatim from the two reference pages to `src/components/detail-item.tsx`. Field typography, semantic colors, monospace treatment and layout are unchanged. Retry reuses `RouteSnapshotImage`'s `space-y-2`, muted text, role=alert and btn-secondary treatment. No deliberate visual deviations from these references. No new CSS/dependency changes.

Backend companion: additive nullable actualDropoffLatitude / actualDropoffLongitude on admin live/activity and corporate history DTOs. The central TypeScript contracts allow null/absence for mixed deployments. No rider or driver repository edits.

## Touched Files Matrix

| File | State |
| --- | --- |
| `src/api.ts` | Modified |
| `src/types.ts` | Modified |
| `src/components/detail-item.tsx` | Created |
| `src/components/actual-dropoff-details.tsx` | Created |
| `src/pages/rides/rides-activity-page.tsx` | Modified |
| `src/pages/corporate/corporate-admin-rides-page.tsx` | Modified |

The pre-existing Offered/Outcome column-width changes in rides-activity-page.tsx belong to the user. They are preserved and included in full in that shared file’s patch, not attributed to this task.

Documentation artifacts: this summary and `.commits/1.0.0.04.txt`; documentation is outside the source patch.

## Git Diff Baseline

Baseline HEAD `7894e96105c77fdcaec3b009dde0d30f145dbef5`; previous release tag `1.0.0.03`. Complete source/config/test patch for every path above:

```diff
diff --git a/src/api.ts b/src/api.ts
index e95bfa1b9803bd2e4b43fd6456cfd9b2ca52bcc1..44042b9cf95ad413229d8495b9ceaf9ef4723323 100644
--- a/src/api.ts
+++ b/src/api.ts
@@ -1503,6 +1503,8 @@ export type AdminRideMapPositionsResponse = {
 };
 
 export type AdminLiveRide = {
+  actualDropoffLatitude?: number | null;
+  actualDropoffLongitude?: number | null;
   adminBookingId?: string | null;
   id: string;
   riderId: string;
@@ -1599,6 +1601,21 @@ export type AdminLiveRidesResponse = {
   totalPages: number;
 };
 
+export type ReverseGeocodedLocation = {
+  formattedAddress?: string | null;
+  name?: string | null;
+  poiName?: string | null;
+  poiNameCity?: string | null;
+};
+
+export async function reverseGeocodeLocation(latitude: number, longitude: number, signal?: AbortSignal): Promise<ReverseGeocodedLocation> {
+  const response = await api.get<ReverseGeocodedLocation>('/places/reverse-geocode', {
+    params: { lat: latitude, lng: longitude },
+    signal,
+  });
+  return response.data;
+}
+
 export type AdminEstimateActivity = {
   id: string;
   riderId: string | null;
diff --git a/src/types.ts b/src/types.ts
index 91dfd55caeac7b7e3504cb330fe324e245b8204d..163246f996a61f56020dae5ad22d2a73ff9b5000 100644
--- a/src/types.ts
+++ b/src/types.ts
@@ -1671,6 +1671,8 @@ export interface CorporateAnomaly {
 }
 
 export interface CorporateRideHistoryItem {
+  actualDropoffLatitude?: number | null;
+  actualDropoffLongitude?: number | null;
   adminBookingId?: string | null;
   rideId: string;
   requestedAt: string;
diff --git a/src/components/detail-item.tsx b/src/components/detail-item.tsx
new file mode 100644
index 0000000000000000000000000000000000000000..c7935cd576f31a41cfee2517546a556bf1324f61
--- /dev/null
+++ b/src/components/detail-item.tsx
@@ -0,0 +1,12 @@
+import type { ReactNode } from 'react';
+
+export function DetailItem({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
+  return (
+    <div className="min-w-0">
+      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
+      <div className={`mt-1 break-words text-xs text-foreground ${mono ? 'font-mono text-[12px]' : ''}`}>
+        {value || '—'}
+      </div>
+    </div>
+  );
+}
diff --git a/src/components/actual-dropoff-details.tsx b/src/components/actual-dropoff-details.tsx
new file mode 100644
index 0000000000000000000000000000000000000000..763de2cb3750d8ff4bc07f12e751b826bf1777d2
--- /dev/null
+++ b/src/components/actual-dropoff-details.tsx
@@ -0,0 +1,47 @@
+import { useQuery } from '@tanstack/react-query';
+import { reverseGeocodeLocation } from '../api';
+import { DetailItem } from './detail-item';
+
+export function ActualDropoffDetails({ latitude, longitude }: {
+  latitude?: number | null;
+  longitude?: number | null;
+}) {
+  const hasCoordinates = typeof latitude === 'number' && Number.isFinite(latitude) && Math.abs(latitude) <= 90
+    && typeof longitude === 'number' && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
+  const location = useQuery({
+    queryKey: ['actual-dropoff-address', latitude, longitude],
+    queryFn: ({ signal }) => {
+      if (!hasCoordinates) throw new Error('Drop-off coordinates are unavailable.');
+      return reverseGeocodeLocation(latitude, longitude, signal);
+    },
+    enabled: hasCoordinates,
+    staleTime: 24 * 60 * 60 * 1000,
+    retry: 1,
+    refetchOnWindowFocus: false,
+  });
+  const unavailable = !hasCoordinates ? 'Not recorded' : location.isPending ? 'Loading…' : 'Unavailable';
+  const label = location.data?.poiNameCity?.trim() || location.data?.poiName?.trim()
+    || location.data?.name?.trim() || location.data?.formattedAddress?.trim();
+
+  return (
+    <>
+      <DetailItem label="Actual Drop-off Label" value={label || unavailable} />
+      <DetailItem label="Actual Drop-off Address" value={location.data?.formattedAddress?.trim() || unavailable} />
+      <DetailItem label="Actual Drop-off Coordinates"
+        value={hasCoordinates ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}` : 'Not recorded'} mono />
+      {hasCoordinates && (
+        <div className="space-y-2 sm:col-span-2 xl:col-span-3">
+          <p className="text-xs text-muted-foreground">Last recorded point of the completed route. Label and address are resolved from this location.</p>
+          {location.isError && (
+            <div className="space-y-2" role="alert">
+              <p className="text-xs text-muted-foreground">Drop-off label and address could not be loaded.</p>
+              <button type="button" className="btn-secondary" onClick={() => { void location.refetch(); }}>
+                Retry drop-off address
+              </button>
+            </div>
+          )}
+        </div>
+      )}
+    </>
+  );
+}
diff --git a/src/pages/rides/rides-activity-page.tsx b/src/pages/rides/rides-activity-page.tsx
index 11175f328624c8fca8b52fd8401d068c34497705..04f04ea626ecf16c05fd54ea462f6088d8ac6221 100644
--- a/src/pages/rides/rides-activity-page.tsx
+++ b/src/pages/rides/rides-activity-page.tsx
@@ -1,3 +1,5 @@
+import { ActualDropoffDetails } from '../../components/actual-dropoff-details';
+import { DetailItem } from '../../components/detail-item';
 import { RouteSnapshotImage } from '../../components/route-snapshot-image';
 import { AdminRideBookingDialog } from '../../components/admin-ride-booking-dialog';
 import { InputControl } from '../../components/form-controls';
@@ -137,17 +139,6 @@ function formatYesNo(value: boolean | null | undefined): string {
   return value ? 'Yes' : 'No';
 }
 
-function DetailItem({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
-  return (
-    <div className="min-w-0">
-      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
-      <div className={`mt-1 break-words text-xs text-foreground ${mono ? 'font-mono text-[12px]' : ''}`}>
-        {value || '—'}
-      </div>
-    </div>
-  );
-}
-
 function DetailSection({ title, children }: { title: string; children: ReactNode }) {
   return (
     <div className="space-y-3">
@@ -208,8 +199,8 @@ function RideDetailsPanel({ ride }: { ride: AdminLiveRide }) {
                 <tr>
                   <StandardHeadCell>Driver</StandardHeadCell>
                   <StandardHeadCell className="w-[95px]">Tier</StandardHeadCell>
-                  <StandardHeadCell className="w-[145px]">Offered</StandardHeadCell>
-                  <StandardHeadCell className="w-[100px]">Outcome</StandardHeadCell>
+                  <StandardHeadCell className="w-[220px]">Offered</StandardHeadCell>
+                  <StandardHeadCell className="w-[140px]">Outcome</StandardHeadCell>
                   <StandardHeadCell className="w-[95px]">Distance</StandardHeadCell>
                   <StandardHeadCell className="w-[85px]">ETA</StandardHeadCell>
                   <StandardHeadCell className="w-[110px]">Driver State</StandardHeadCell>
@@ -283,6 +274,7 @@ function RideDetailsPanel({ ride }: { ride: AdminLiveRide }) {
           value={formatCoordinates(ride.destinationLatitude, ride.destinationLongitude)}
           mono
         />
+        <ActualDropoffDetails latitude={ride.actualDropoffLatitude} longitude={ride.actualDropoffLongitude} />
         <DetailItem label="Estimated Distance" value={formatDistance(ride.estimatedDistanceMeters)} />
         <DetailItem label="Actual Distance" value={formatDistance(ride.actualDistanceMeters)} />
         <DetailItem label="Estimated Duration" value={formatDuration(ride.estimatedDurationSeconds)} />
diff --git a/src/pages/corporate/corporate-admin-rides-page.tsx b/src/pages/corporate/corporate-admin-rides-page.tsx
index 2b4d996fa0474030ae73c7d91faaec0c17f12ccb..fc0c28b8f88790be74ce338965ac81c2ac957f37 100644
--- a/src/pages/corporate/corporate-admin-rides-page.tsx
+++ b/src/pages/corporate/corporate-admin-rides-page.tsx
@@ -1,3 +1,5 @@
+import { ActualDropoffDetails } from '../../components/actual-dropoff-details';
+import { DetailItem } from '../../components/detail-item';
 import { RouteSnapshotImage } from '../../components/route-snapshot-image';
 import { AdminRideBookingDialog } from '../../components/admin-ride-booking-dialog';
 import { Fragment, useEffect, useState, type ReactNode } from 'react';
@@ -73,17 +75,6 @@ function formatYesNo(val?: boolean) {
   return val ? 'Yes' : 'No';
 }
 
-function DetailItem({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
-  return (
-    <div className="min-w-0">
-      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
-      <div className={`mt-1 break-words text-xs text-foreground ${mono ? 'font-mono text-[12px]' : ''}`}>
-        {value || '—'}
-      </div>
-    </div>
-  );
-}
-
 function DetailSection({ title, children }: { title: string; children: ReactNode }) {
   return (
     <div className="space-y-3">
@@ -132,6 +123,7 @@ function CorporateRideDetailsPanel({ ride }: { ride: CorporateRideHistoryItem })
           value={formatCoordinates(ride.destinationLatitude, ride.destinationLongitude)}
           mono
         />
+        <ActualDropoffDetails latitude={ride.actualDropoffLatitude} longitude={ride.actualDropoffLongitude} />
         <DetailItem label="Estimated Distance" value={formatDistance(ride.estimatedDistanceMeters)} />
         <DetailItem label="Actual Distance" value={formatDistance(ride.actualDistanceMeters)} />
         <DetailItem label="Estimated Duration" value={formatDuration(ride.estimatedDurationSeconds)} />
```

## Empirical Build & Verification Results

npm run lint: passed, zero warnings permitted.
npm run build: passed (TypeScript and Vite production build; 2,292 modules, Vite build 34.54 seconds). Existing large-chunk advisory remains.
Browser QA used the actual ActualDropoffDetails component with intercepted maps responses: successful label/address lookup; original route coordinates preserved despite different geocoder coordinates; missing evidence makes no request; lookup failure retains coordinates and hides raw error details; retry recovers; valid zero coordinates render; 375px viewport has no horizontal overflow. Desktop and narrow screenshots were inspected.
Harness: /tmp/ecoride-dropoff-ui-qa.mjs; log: /tmp/ecoride-dropoff-ui-qa.log; screenshots: /tmp/ecoride-dropoff-desktop.png and /tmp/ecoride-dropoff-mobile.png. An initial harness run used the wrong Tailwind working directory; corrected before the successful run. No production requests were sent by browser QA.
git diff --check: passed. Full source patch verified against the working tree and with git apply --cached --check using an isolated temporary index.
Source references: rides-activity-page.tsx and corporate-admin-rides-page.tsx DetailItem implementations were identical and extracted verbatim. Feedback reference: components/route-snapshot-image.tsx. No deliberate visual deviations.
No deployment, commit or push performed.
