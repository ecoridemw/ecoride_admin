# Substream 15 — Rider session metrics — ecoride_admin

| Field | Value |
| --- | --- |
| Date | 15 September 2026 |
| Repository | ecoride_admin |
| Branch | main |
| Author | Codex |
| Baseline | dac321d60134b68aba00f90a5a842a84b6b8e11b (1.0.0.06) |
| Verification | Scoped checks pass; see complete limitations below |

Branch slashes are normalized to hyphens in the filename only.

## Executive Summary

Expose the Android/iOS rider split and last recorded session, with an agreed 30-day activity percentage and consistent full-filter counts.

## Detailed Technical Breakdown

RidersPage replaces Rides On Page with Active Rider %, using the backend 30-day percentage and recent-rider count across the filtered cohort. Active Accounts keeps account-enabled status separate and fixes the former page-only count. Spend On Page retains its existing visible-row meaning. Android / iOS Riders displays distinct rider counts, one platform per latest recorded rider session, with an explicit other/unknown count.

The existing getRiders API method forwards last_session through its existing sortBy parameter; the response contract in src/types.ts is additive and optional for mixed deployment. Missing aggregate/session fields render unavailable or an em dash rather than invented zero activity or Android devices. PlatformValue no longer substitutes Android for unknown platforms.

Reuse references: src/pages/user-centre/drivers-page.tsx metric cards; src/pages/root/dashboard-page.tsx MetricsGridFive; existing riders-page.tsx table, dates and selectors; src/pages/finances/all-transactions-page.tsx table minimum-width pattern. Components: MetricCard, MetricsGridFive, StandardTable/StandardTableHead/StandardHeadCell, TableSurface, SelectorMenu and existing formatDate. The table has min-w-[1320px] inside the existing horizontal scroll surface. No new CSS, components, colors or dependency changes. Visual changes are the requested fifth metric, metric content, added column and supporting sort option/width.

## Touched Files Matrix

| Path | Change |
| --- | --- |
| src/types.ts | Add optional sessionMetrics and lastSessionAt fields; extend sortBy union. |
| src/pages/user-centre/riders-page.tsx | Reuse five-card metrics layout, show 30-day activity and platform counts, add Last Session and recent-session sort. |

Documentation artifacts: .commits/1.0.0.07.txt and this work summary. They are excluded from the source patch to avoid recursive documentation diffs.

## Git Diff Baseline

Full verbatim HEAD-relative source/test diff. SHA-256: `92a209c714ab4ffa5ea2573c5217192856fd9a9b261a5bc1c30411633237e390`. Contains all 2 touched source/test paths, without omitted hunks.

```diff
diff --git a/src/pages/user-centre/riders-page.tsx b/src/pages/user-centre/riders-page.tsx
index 91e9da5f79ddc4c3d7f4e7091c157e4c61da33ec..1c3856da75f34b5f68ab5b47bd7f8d3b440fa31b 100644
--- a/src/pages/user-centre/riders-page.tsx
+++ b/src/pages/user-centre/riders-page.tsx
@@ -6,7 +6,7 @@ import AndroidIcon from '@mui/icons-material/Android';
 import AppleIcon from '@mui/icons-material/Apple';
 import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
 import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
-import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
+import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
 // import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
 import { getRiders } from '../../api';
 import {
@@ -16,7 +16,7 @@ import {
   DataPagination,
   LongPressTableRow,
   MetricCard,
-  MetricsGrid,
+  MetricsGridFive,
   PageHeader,
   ProfilePicturePortal,
   RiderDetailsDialog,
@@ -41,6 +41,7 @@ const riderStatusOptions = [
 ];
 
 const riderSortOptions = [
+  { value: 'last_session', label: 'Most recent session' },
   { value: 'created_at', label: 'Newest first' },
   { value: 'name', label: 'Name' },
   { value: 'rides', label: 'Most rides' },
@@ -63,7 +64,7 @@ function getRiderStatusBadge(isActive: boolean) {
 
 function PlatformValue({ platform, appVersion }: { platform?: string; appVersion?: string }) {
   const normalizedPlatform = platform?.toLowerCase();
-  const Icon = normalizedPlatform === 'android' ? AndroidIcon : normalizedPlatform === 'ios' ? AppleIcon : AndroidIcon;
+  const Icon = normalizedPlatform === 'android' ? AndroidIcon : normalizedPlatform === 'ios' ? AppleIcon : null;
 
   if (!Icon) return <span className="text-sm text-muted-foreground">—</span>;
 
@@ -126,14 +127,15 @@ export default function RidersPage() {
   const pageTotals = useMemo(() => {
     return riders.reduce(
       (acc, rider) => {
-        acc.totalRides += rider.totalRides;
         acc.totalSpent += rider.totalAmountSpent;
         return acc;
       },
-      { totalRides: 0, totalSpent: 0 },
+      { totalSpent: 0 },
     );
   }, [riders]);
 
+  const sessionMetrics = ridersQuery.data?.sessionMetrics;
+
   if (ridersQuery.isError) {
     return (
       <div className="rounded-lg border border-red-200 bg-red-50 p-4">
@@ -150,7 +152,7 @@ export default function RidersPage() {
           subtitle="Consumer account operations with ride frequency, spend, and lifecycle context."
         />
 
-        <MetricsGrid>
+        <MetricsGridFive>
           <MetricCard
             icon={<PersonOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
             label="Total Riders"
@@ -158,10 +160,12 @@ export default function RidersPage() {
             note="all accounts in current filter scope"
           />
           <MetricCard
-            icon={<ReceiptLongOutlinedIcon sx={{ fontSize: 16 }} />}
-            label="Rides On Page"
-            value={pageTotals.totalRides.toLocaleString()}
-            note="sum of visible riders"
+            icon={<HistoryOutlinedIcon sx={{ fontSize: 16 }} />}
+            label="Active Rider %"
+            value={sessionMetrics ? `${sessionMetrics.activeRiderPercentage.toFixed(1)}%` : '—'}
+            note={sessionMetrics
+              ? `${sessionMetrics.recentlyActiveRiders.toLocaleString()} with session updates in the last ${sessionMetrics.activityWindowDays} days · all filtered riders`
+              : 'Session activity unavailable'}
           />
           <MetricCard
             icon={<PaidOutlinedIcon sx={{ fontSize: 16 }} />}
@@ -171,11 +175,20 @@ export default function RidersPage() {
           />
           <MetricCard
             icon={<PersonOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
-            label="Active Riders"
-            value={riders.filter((rider) => rider.isActive).length.toLocaleString()}
-            note="status marked active"
+            label="Active Accounts"
+            value={sessionMetrics?.enabledRiders.toLocaleString() ?? '—'}
+            note="status marked active · all filtered riders"
+          />
+          <MetricCard
+            label="Android / iOS Riders"
+            value={sessionMetrics
+              ? `${sessionMetrics.androidRiders.toLocaleString()} / ${sessionMetrics.iosRiders.toLocaleString()}`
+              : '—'}
+            note={sessionMetrics
+              ? `Latest recorded rider session · ${sessionMetrics.otherOrUnknownRiders.toLocaleString()} other / unknown · all filtered riders`
+              : 'Platform split unavailable'}
           />
-        </MetricsGrid>
+        </MetricsGridFive>
 
         <DataCard>
           <DataCardHeader>
@@ -242,6 +255,7 @@ export default function RidersPage() {
                     rides: 'desc',
                     spent: 'desc',
                     app_version: 'desc',
+                    last_session: 'desc',
                   };
                   setQuery((current) => ({
                     ...current,
@@ -266,7 +280,7 @@ export default function RidersPage() {
             </div>
           ) : (
             <TableSurface id="table-riders-directory">
-              <StandardTable>
+              <StandardTable className="min-w-[1320px]">
                 <StandardTableHead>
                   <tr>
                     <StandardHeadCell className="w-[224px]">Rider</StandardHeadCell>
@@ -293,6 +307,7 @@ export default function RidersPage() {
                     <StandardHeadCell className="w-[120px] text-right">Total Spent</StandardHeadCell>
                     <StandardHeadCell className="w-[140px]">Joined</StandardHeadCell>
                     <StandardHeadCell className="w-[160px]">Last Ride</StandardHeadCell>
+                    <StandardHeadCell className="w-[180px]">Last Session</StandardHeadCell>
                     <StandardHeadCell className="sticky-actions-head w-[80px] text-right">Actions</StandardHeadCell>
                   </tr>
                 </StandardTableHead>
@@ -366,6 +381,9 @@ export default function RidersPage() {
                       <td className="px-4 py-2 text-xs font-mono text-muted-foreground">
                         {formatDate(rider.lastRideAt)}
                       </td>
+                      <td className="px-4 py-2 text-xs font-mono text-muted-foreground">
+                        {formatDate(rider.lastSessionAt)}
+                      </td>
                       <td className="sticky-actions-cell px-4 py-2 text-right">
                         <RowActionsMenu
                           open={openActionsRiderId === rider.id}
diff --git a/src/types.ts b/src/types.ts
index 14cb10d636d1dbc1bc60d14bea3924c9486e31bf..b2f1961cfa56574fbdb6c87d0a3f8734e5e6c9c1 100644
--- a/src/types.ts
+++ b/src/types.ts
@@ -740,7 +740,7 @@ export interface ListRidersQuery {
   pageSize?: number;
   search?: string;
   isActive?: boolean;
-  sortBy?: 'created_at' | 'name' | 'rides' | 'spent' | 'app_version';
+  sortBy?: 'created_at' | 'name' | 'rides' | 'spent' | 'app_version' | 'last_session';
   sortOrder?: 'asc' | 'desc';
 }
 
@@ -759,12 +759,22 @@ export interface RiderSummary {
   createdAtSAST: string;
   lastRideAt?: string;
   lastRideAtSAST?: string;
+  lastSessionAt?: string | null;
   platform?: 'ios' | 'android';
   appVersion?: string;
 }
 
 export interface RidersListResponse {
   riders: RiderSummary[];
+  sessionMetrics?: {
+    activityWindowDays: number;
+    recentlyActiveRiders: number;
+    activeRiderPercentage: number;
+    enabledRiders: number;
+    androidRiders: number;
+    iosRiders: number;
+    otherOrUnknownRiders: number;
+  };
   totalCount: number;
   page: number;
   pageSize: number;
```

## Empirical Build & Verification Results

PASS: npm run build (TypeScript and Vite). Existing large-bundle warning remains.
PASS: npm run lint and scoped ESLint; git diff --check.
PASS: temporary Puppeteer fixture check against the built preview: five metric cards, 210 / 45 platform split, Last Session header, last_session sort request, responsive screenshots, and older-API unavailable state. All API traffic mocked and nonlocal external traffic blocked; no production credentials or requests used.
Screenshots inspected at /tmp/ecoride-rider-metrics-desktop.png and /tmp/ecoride-rider-metrics-mobile.png. This is fixture-based UI verification, not a live API integration test.

## Compatibility and Deployment

Deploy API 1.00.019-beta and admin 1.0.0.07 together, preferably API first. Old admin clients ignore the additional API fields. New admin against old API shows unavailable metrics and missing dates until API deployment. No migrations, new environment variables, rider/driver app changes, runtime version bumps, commits or pushes.

## Manual Verification Runbook

1. Deploy the API, then admin, and open Riders with All riders selected.
2. Verify Active Rider % = riders whose latest retained rider session was updated within 30 days / Total Riders, rounded to one decimal. Enabled account count is separate.
3. Change page/page size: activity, platform and account counts stay unchanged. Spend On Page may change.
4. Apply a search/status filter: totals and metrics now refer only to matching riders.
5. Android + iOS + other/unknown equals Total Riders. A rider with several devices counts once using the latest rider session; driver/admin sessions must not affect this.
6. Inspect Last Session (scroll the table horizontally on narrower screens). Dates use the existing local DD-MM-YYYY, HH:mm:ss formatting; absent retained sessions show an em dash.
7. Choose Most recent session in the sort selector and move through pages. Latest timestamps must precede older timestamps and missing sessions must be last.
8. Sign in/refresh a test rider session, refresh Riders, and verify its timestamp/count changes. Do not interpret this as precise app-open analytics; session maintenance can also update the timestamp and revoked sessions can disappear.
9. Try a search with no results: counts and percentage are zero. Against the previous API version, new metrics must be unavailable, with no fabricated values.
