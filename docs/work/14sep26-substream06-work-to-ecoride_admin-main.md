# Maps monitoring — substream 06

| Metadata | Value |
| --- | --- |
| Substream | 06 |
| Date | 2026-09-14 |
| Target repository | ecoride_admin |
| Active branch | main |
| Author | Codex |
| Verification status | Build, lint and fixture browser QA pass |

## Executive summary

Replace static Maps limits with shared metric cards, actual usage/limits, service filtering and explicit data/access states.

## Detailed technical breakdown

`GoogleMapsLimitsSettings` is extracted into src/pages/settings/google-maps-limits-settings.tsx and remains mounted by the existing settings tab. React Query uses adminQueryKeys.configs.mapsLimits, a 60-second stale time, no focus refetch, request cancellation and explicit server refresh. The refresh button disables during a read; retained data remains dated when a refresh fails. Responses without dataStatus are rejected as legacy static data. The hardcoded tab count of seven is removed.

MetricsGrid/MetricCard display verified project, authenticated credential source, measured 24-hour requests and reported errors. The actual service-account identity and snapshot/window dates are shown. SelectorMenu/useDropdownMenu filter both usage and quota surfaces. Per-service request/error totals, last sample and status stay distinct from effective/default quota values, units and dimension buckets. Missing samples are not converted to zero. Unlimited (-1), disabled (0), partial, unavailable and no-sample states use shared StatusPill treatments.

The page reuses DataCard/DataCardHeader, StandardTable/StandardTableHead/StandardHeadCell, TableSurface, ResponsiveDataSurface and DetailItem for desktop/mobile. The reference shared metric and status implementations are src/components/data-page-primitives.tsx and src/components/status-pill.tsx; comparable call sites are src/pages/user-centre/drivers-page.tsx and src/pages/finances/admin-wallet-audit-page.tsx. No shared CSS or primitive API was changed and no custom visual variant was introduced. Header cells retain valid tr wrappers. The previously concurrent status-column change to 240px is preserved.

The former infrastructure example block and guessed policy/ceilings are replaced with the requested usage/limits view and concise read-access instructions. The complete shared-file patch includes the earlier primitive alignment; its historical substream05 document remains. User screenshot files are preserved and excluded from agent scope.

## Touched files matrix

| File | Change | Responsibility |
| --- | --- | --- |
| `src/api.ts` | Modified | Pass explicit refresh and AbortSignal through the existing Maps monitoring request. |
| `src/types.ts` | Modified | Add typed usage, issue, quota dimension/default and snapshot metadata fields. |
| `src/pages/settings/system-configs-page.tsx` | Modified | Mount the extracted monitoring view and remove the fabricated seven-count tab badge. |
| `src/pages/settings/google-maps-limits-settings.tsx` | New | Render shared metrics, per-service usage, effective quotas, filter, refresh and truthful error/empty states. |

Documentation metadata: `.commits/1.0.0.05.txt` and this canonical work summary. Their own content is not recursively included in the patch. The prior primitive-alignment summary and user screenshots are preserved; complete overlapping source-file hunks are included.

## Git diff baseline

Baseline HEAD `27b222ac75d99f526f5e689e3c73dec56e161706`; previous release tag `1.0.0.04`. This is the complete literal tracked plus untracked patch for all 4 paths in the matrix, +194/-269. Each path occurs exactly once. Checked against an isolated Git index without changing the working tree or real index.

```diff
diff --git a/src/api.ts b/src/api.ts
index 44042b9cf95ad413229d8495b9ceaf9ef4723323..af4139df256bcc8fcfbfb226b6421faf36285de7 100644
--- a/src/api.ts
+++ b/src/api.ts
@@ -3528,8 +3528,8 @@ export async function updateDriverAppVersionPolicy(policy: DriverAppVersionPolic
   }
 }
 
-export async function getGoogleMapsPlatformLimits(): Promise<GoogleMapsPlatformLimitsResponse> {
-  const res = await api.get<GoogleMapsPlatformLimitsResponse>('/admin/system-configurations/google-maps-limits');
+export async function getGoogleMapsPlatformLimits(refresh = false, signal?: AbortSignal): Promise<GoogleMapsPlatformLimitsResponse> {
+  const res = await api.get<GoogleMapsPlatformLimitsResponse>('/admin/system-configurations/google-maps-limits', { params: { refresh }, signal });
   return res.data;
 }
 
diff --git a/src/pages/settings/system-configs-page.tsx b/src/pages/settings/system-configs-page.tsx
index 796e8cf6dde342d67bfaad09d13b0ffe17338fe1..80592bd72ea524e1c08b2392f352d4a1e6aa6eb8 100644
--- a/src/pages/settings/system-configs-page.tsx
+++ b/src/pages/settings/system-configs-page.tsx
@@ -1,3 +1,4 @@
+import { GoogleMapsLimitsSettings } from './google-maps-limits-settings';
 import { InputControl, TextAreaControl } from '../../components/form-controls';
 import { useEffect, useMemo, useState } from 'react';
 import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
@@ -21,7 +22,6 @@ import {
   setPaymentProviderActive,
   getDriverAppVersionPolicy,
   updateDriverAppVersionPolicy,
-  getGoogleMapsPlatformLimits,
 } from '../../api';
 import {
   DateInputField,
@@ -43,7 +43,7 @@ import { useAuth } from '../../context/auth-context';
 import { hasAdminTier } from '../../utils/admin-access';
 import { adminQueryKeys } from '../../utils/admin-query';
 import { formatDate } from '../../utils/formatters';
-import type { DriverAppVersionPolicy, GoogleMapsQuotaLimit } from '../../types';
+import type { DriverAppVersionPolicy } from '../../types';
 import { EcorideAddIcon } from '@/icons-barrel';
 
 type TabType = 'configs' | 'pricing' | 'corporate_billing' | 'mobile_money' | 'app_version' | 'maps_limits';
@@ -299,7 +299,7 @@ export default function SystemConfigsPage() {
     { value: 'corporate_billing', label: 'Corporate Billing', count: 1 },
     { value: 'mobile_money', label: 'Mobile Money Settings', count: paymentProviders.length },
     { value: 'app_version', label: 'Driver App Version Policy', count: 1 },
-    { value: 'maps_limits', label: 'Maps Limits + Policy', count: 7 },
+    { value: 'maps_limits', label: 'Maps Limits + Policy' },
   ];
 
   const configuredKeys = useMemo(
@@ -1696,267 +1696,3 @@ function DriverAppVersionPolicySection() {
     </div>
   );
 }
-
-function GoogleMapsLimitsSettings() {
-  const [serviceFilter, setServiceFilter] = useState<string>('all');
-  const serviceFilterMenu = useDropdownMenu();
-
-  const {
-    data: mapsLimits,
-    isLoading,
-    refetch,
-    isRefetching,
-  } = useQuery({
-    queryKey: adminQueryKeys.configs.mapsLimits,
-    queryFn: getGoogleMapsPlatformLimits,
-  });
-
-  const filteredLimits = useMemo(() => {
-    if (!mapsLimits?.limits) return [];
-    if (serviceFilter === 'all') return mapsLimits.limits;
-    return mapsLimits.limits.filter((limit: GoogleMapsQuotaLimit) => limit.serviceName === serviceFilter);
-  }, [mapsLimits, serviceFilter]);
-
-  const serviceOptions = useMemo(() => {
-    if (!mapsLimits?.limits) return [{ value: 'all', label: 'All Maps Services' }];
-    const uniqueServices = Array.from(new Set(mapsLimits.limits.map((l: GoogleMapsQuotaLimit) => l.serviceName)));
-    return [
-      { value: 'all', label: 'All Maps Services' },
-      ...uniqueServices.map((s: string) => ({
-        value: s,
-        label: mapsLimits.limits.find((l: GoogleMapsQuotaLimit) => l.serviceName === s)?.serviceTitle || s,
-      })),
-    ];
-  }, [mapsLimits]);
-
-  const selectedServiceLabel = serviceOptions.find((o) => o.value === serviceFilter)?.label || 'All Maps Services';
-
-  if (isLoading) {
-    return (
-      <div className="admin-panel p-8 text-center text-sm text-muted-foreground">
-        Loading Google Maps Platform quotas and environment limits...
-      </div>
-    );
-  }
-
-  return (
-    <div className="space-y-6">
-      {/* Top Metrics Cards */}
-      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
-        <div className="admin-panel p-4 space-y-1">
-          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
-            Google Cloud Project ID
-          </div>
-          <div className="text-base font-semibold font-mono text-foreground truncate">
-            {mapsLimits?.projectId || 'Not Configured'}
-          </div>
-          <div className="mt-1">
-            <span
-              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${mapsLimits?.isProjectIdConfigured ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800'}`}
-            >
-              {mapsLimits?.isProjectIdConfigured ? '✓ GCP Project Linked' : '⚠ Default Project Fallback'}
-            </span>
-          </div>
-        </div>
-
-        <div className="admin-panel p-4 space-y-1">
-          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
-            Service Usage Credential
-          </div>
-          <div className="text-sm font-semibold text-foreground truncate">
-            {mapsLimits?.isServiceAccountConfigured ? 'Service Account Active' : 'Pending ENVs'}
-          </div>
-          <div className="mt-1">
-            <span
-              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${mapsLimits?.isServiceAccountConfigured ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800'}`}
-            >
-              {mapsLimits?.isServiceAccountConfigured
-                ? '✓ Service Usage Consumer'
-                : '⚠ Requires GOOGLE_APPLICATION_CREDENTIALS'}
-            </span>
-          </div>
-        </div>
-
-        <div className="admin-panel p-4 space-y-1">
-          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
-            Maps Platform API Key
-          </div>
-          <div className="text-sm font-semibold text-foreground truncate">
-            {mapsLimits?.apiKeyStatus || 'Configured'}
-          </div>
-          <div className="mt-1">
-            <span
-              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${mapsLimits?.isApiKeyConfigured ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800'}`}
-            >
-              {mapsLimits?.isApiKeyConfigured ? '✓ API Key Validated' : '❌ GOOGLE_MAPS_API_KEY Missing'}
-            </span>
-          </div>
-        </div>
-
-        <div className="admin-panel p-4 space-y-1">
-          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
-            Monitored Maps Quotas
-          </div>
-          <div className="text-xl font-semibold text-foreground">{mapsLimits?.limits?.length || 0} API Ceilings</div>
-          <div className="text-xs text-muted-foreground">Geocoding, Directions, Places, Maps</div>
-        </div>
-      </div>
-
-      {/* Environment Variables Requirement Box */}
-      <div className="admin-panel p-5 space-y-3 border-l-4 border-l-primary">
-        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
-          <div>
-            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
-              <span>Google Cloud Service Usage API & Maps ENVs Configuration</span>
-            </h3>
-            <p className="text-xs text-muted-foreground mt-0.5">
-              Configure these environment variables on your backend API host to pull live quota ceilings
-              (`services.consumerQuotaMetrics.limits`) without logging in to Google Cloud Console manually.
-            </p>
-          </div>
-          <button
-            onClick={() => refetch()}
-            disabled={isRefetching}
-            className="btn-outline h-8 px-3 text-xs self-start sm:self-auto"
-          >
-            {isRefetching ? 'Checking...' : 'Refresh Limits'}
-          </button>
-        </div>
-
-        <div className="rounded-lg border border-border bg-gray-950 p-4 font-mono text-xs text-emerald-400 overflow-x-auto space-y-1">
-          <div className="text-muted-foreground mb-1">
-            # Required Google Cloud Service Usage API Environment Variables
-          </div>
-          <div>
-            GOOGLE_CLOUD_PROJECT_ID=<span className="text-amber-300">ecoride-malawi-prod</span>
-          </div>
-          <div>
-            GOOGLE_APPLICATION_CREDENTIALS=<span className="text-amber-300">/etc/ecoride/gcp-service-account.json</span>
-          </div>
-          <div>
-            GOOGLE_CLOUD_SA_KEY_JSON=
-            <span className="text-amber-300">
-              &#123;&quot;type&quot;:&quot;service_account&quot;,&quot;project_id&quot;:&quot;ecoride-malawi-prod&quot;,...&#125;
-            </span>
-          </div>
-          <div>
-            GOOGLE_MAPS_API_KEY=<span className="text-amber-300">AIzaSyB...</span>
-          </div>
-        </div>
-
-        <div className="text-xs text-muted-foreground space-y-1">
-          <p>
-            <strong className="text-foreground">Required GCP Role:</strong> Ensure the Service Account has{' '}
-            <code className="px-1.5 py-0.5 rounded bg-muted font-mono text-[11px]">
-              roles/serviceusage.serviceUsageViewer
-            </code>{' '}
-            or{' '}
-            <code className="px-1.5 py-0.5 rounded bg-muted font-mono text-[11px]">
-              roles/serviceusage.serviceUsageConsumer
-            </code>{' '}
-            on your target GCP project.
-          </p>
-        </div>
-      </div>
-
-      {/* Quotas Table */}
-      <div className="space-y-3">
-        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
-          <h3 className="text-base font-semibold text-foreground">Google Maps Platform Quota Ceilings & Limits</h3>
-          <div className="w-full sm:w-72">
-            <SelectorMenu
-              menuRef={serviceFilterMenu.menuRef}
-              isOpen={serviceFilterMenu.isOpen}
-              selectedLabel={selectedServiceLabel}
-              options={serviceOptions}
-              onToggle={serviceFilterMenu.toggleMenu}
-              onSelect={(val) => {
-                setServiceFilter(val);
-                serviceFilterMenu.closeMenu();
-              }}
-              wrapperClassName="w-full"
-            />
-          </div>
-        </div>
-
-        <ResponsiveDataSurface
-          desktop={
-            <TableSurface id="table-system-configs-audit">
-              <StandardTable>
-                <StandardTableHead>
-                  <StandardHeadCell className="w-[180px]">Maps Service</StandardHeadCell>
-                  <StandardHeadCell className="w-[220px]">Quota Metric / Limit</StandardHeadCell>
-                  <StandardHeadCell className="w-[140px]">Hard Limit Ceiling</StandardHeadCell>
-                  <StandardHeadCell className="w-[110px]">Time Window</StandardHeadCell>
-                  <StandardHeadCell className="w-[140px]">Status</StandardHeadCell>
-                  <StandardHeadCell className="min-w-[240px]">Platform Policy & Optimization</StandardHeadCell>
-                </StandardTableHead>
-                <tbody>
-                  {filteredLimits.map((item: GoogleMapsQuotaLimit, idx: number) => (
-                    <tr key={`${item.serviceName}-${item.metricName}-${idx}`} className="hover:bg-muted/40">
-                      <td className="px-4 py-3 align-top">
-                        <div className="font-semibold text-xs text-foreground">{item.serviceTitle}</div>
-                        <div className="font-mono text-xs text-muted-foreground">{item.serviceName}</div>
-                      </td>
-                      <td className="px-4 py-3 align-top">
-                        <div className="font-medium text-xs text-foreground">{item.limitDisplayName}</div>
-                        <div className="font-mono text-xs text-muted-foreground">{item.metricName}</div>
-                      </td>
-                      <td className="px-4 py-3 align-top">
-                        <div className="font-semibold text-xs font-mono text-primary">
-                          {item.maxLimit.toLocaleString()} {item.unit}
-                        </div>
-                      </td>
-                      <td className="px-4 py-3 align-top text-xs text-foreground font-medium">{item.duration}</td>
-                      <td className="px-4 py-3 align-top">
-                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
-                          {item.status}
-                        </span>
-                      </td>
-                      <td className="px-4 py-3 align-top text-xs text-muted-foreground">{item.policyNotes}</td>
-                    </tr>
-                  ))}
-                </tbody>
-              </StandardTable>
-            </TableSurface>
-          }
-          mobile={
-            <div className="space-y-3">
-              {filteredLimits.map((item: GoogleMapsQuotaLimit, idx: number) => (
-                <div key={`mob-${item.serviceName}-${idx}`} className="admin-panel p-4 space-y-2">
-                  <div className="flex items-center justify-between">
-                    <span className="font-semibold text-xs text-foreground">{item.serviceTitle}</span>
-                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
-                      {item.status}
-                    </span>
-                  </div>
-                  <div className="text-xs font-medium text-foreground">{item.limitDisplayName}</div>
-                  <div className="flex items-center justify-between text-xs pt-1 border-t border-border">
-                    <span className="text-muted-foreground">Limit Ceiling:</span>
-                    <span className="font-semibold font-mono text-primary">
-                      {item.maxLimit.toLocaleString()} {item.unit} / {item.duration}
-                    </span>
-                  </div>
-                  <p className="text-xs text-muted-foreground pt-1">{item.policyNotes}</p>
-                </div>
-              ))}
-            </div>
-          }
-        />
-      </div>
-
-      {/* Policy Guidelines Card */}
-      <div className="admin-panel p-5 space-y-3">
-        <h4 className="text-sm font-semibold text-foreground">Google Maps Platform Usage Policy & Guidelines</h4>
-        <ul className="space-y-2 text-xs text-muted-foreground">
-          {mapsLimits?.policyGuidelines?.map((guide: string, i: number) => (
-            <li key={i} className="flex items-start gap-2">
-              <span className="text-primary font-semibold">•</span>
-              <span>{guide}</span>
-            </li>
-          )) || null}
-        </ul>
-      </div>
-    </div>
-  );
-}
diff --git a/src/types.ts b/src/types.ts
index 163246f996a61f56020dae5ad22d2a73ff9b5000..14cb10d636d1dbc1bc60d14bea3924c9486e31bf 100644
--- a/src/types.ts
+++ b/src/types.ts
@@ -285,6 +285,8 @@ export interface DriverAppVersionPolicy {
 }
 
 export interface GoogleMapsQuotaLimit {
+  defaultLimit?: number | null;
+  dimensions?: Record<string, string>;
   serviceName: string;
   serviceTitle: string;
   metricName: string;
@@ -299,6 +301,14 @@ export interface GoogleMapsQuotaLimit {
 }
 
 export interface GoogleMapsPlatformLimitsResponse {
+  dataStatus?: 'live' | 'partial' | 'unavailable';
+  credentialStatus?: string;
+  credentialSource?: string;
+  windowStartUtc?: string;
+  windowEndUtc?: string;
+  isCached?: boolean;
+  usage?: GoogleMapsServiceUsage[];
+  issues?: Array<{ scope: string; code: string; message: string }>;
   projectId: string;
   isProjectIdConfigured: boolean;
   isServiceAccountConfigured: boolean;
@@ -311,6 +321,17 @@ export interface GoogleMapsPlatformLimitsResponse {
   checkedAtUtc: string;
 }
 
+export interface GoogleMapsServiceUsage {
+  serviceName: string;
+  serviceTitle: string;
+  quotaStatus: string;
+  usageStatus: string;
+  requests: number | null;
+  errorRequests: number | null;
+  lastSampleUtc: string | null;
+  metricSource: string | null;
+}
+
 export interface Driver {
   id: string;
   userId: string;
diff --git a/src/pages/settings/google-maps-limits-settings.tsx b/src/pages/settings/google-maps-limits-settings.tsx
new file mode 100644
index 0000000000000000000000000000000000000000..38872d9af4a3dce23a3541f6570ed66ccaf007bf
--- /dev/null
+++ b/src/pages/settings/google-maps-limits-settings.tsx
@@ -0,0 +1,168 @@
+import { useMemo, useState } from 'react';
+import { useQuery } from '@tanstack/react-query';
+import { getGoogleMapsPlatformLimits } from '../../api';
+import {
+  DataCard, DataCardHeader, MetricCard, MetricsGrid, ResponsiveDataSurface,
+  SelectorMenu, StandardHeadCell, StandardTable, StandardTableHead, StatusPill, TableSurface,
+} from '../../components';
+import { DetailItem } from '../../components/detail-item';
+import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
+import { adminQueryKeys } from '../../utils/admin-query';
+import { formatDate } from '../../utils/formatters';
+import type { GoogleMapsQuotaLimit } from '../../types';
+import type { StatusPillTone } from '../../components/status-pill';
+
+function MonitoringStatus({ status }: { status: string }) {
+  const labels: Record<string, string> = {
+    live: 'Live data', partial: 'Partial data', unavailable: 'Unavailable', no_data: 'No samples',
+    authenticated: 'Authenticated', not_enabled: 'Not enabled',
+  };
+  const tones: Record<string, StatusPillTone> = {
+    live: 'success', authenticated: 'success', partial: 'warning', no_data: 'neutral',
+    unavailable: 'danger', not_enabled: 'neutral',
+  };
+  return <StatusPill tone={tones[status] ?? 'neutral'}>{labels[status] ?? status}</StatusPill>;
+}
+
+const count = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString();
+const limitValue = (value: number | null | undefined) => value === -1 ? 'Unlimited' : count(value);
+const dimensions = (limit: GoogleMapsQuotaLimit) => Object.entries(limit.dimensions ?? {}).map(([key, value]) => `${key}: ${value}`).join(', ') || 'Project';
+const limitKey = (limit: GoogleMapsQuotaLimit) => `${limit.serviceName}:${limit.limitName}:${JSON.stringify(limit.dimensions ?? {})}`;
+
+export function GoogleMapsLimitsSettings() {
+  const [serviceFilter, setServiceFilter] = useState('all');
+  const serviceMenu = useDropdownMenu();
+  const { data, isLoading, isError, isFetching, refetch } = useQuery({
+    queryKey: adminQueryKeys.configs.mapsLimits,
+    queryFn: ({ signal }) => getGoogleMapsPlatformLimits(true, signal),
+    staleTime: 60_000,
+    refetchOnWindowFocus: false,
+    retry: 1,
+  });
+  // Older API versions returned fabricated limits without a live-data status.
+  const snapshot = data?.dataStatus ? data : undefined;
+  const services = useMemo(() => {
+    const names = new Map<string, string>();
+    snapshot?.usage?.forEach(item => names.set(item.serviceName, item.serviceTitle));
+    snapshot?.limits.forEach(item => names.set(item.serviceName, item.serviceTitle));
+    return [{ value: 'all', label: 'All Maps Services' }, ...Array.from(names, ([value, label]) => ({ value, label }))];
+  }, [snapshot]);
+  const filter = services.some(service => service.value === serviceFilter) ? serviceFilter : 'all';
+  const usage = (snapshot?.usage ?? []).filter(item => filter === 'all' || item.serviceName === filter);
+  const limits = (snapshot?.limits ?? []).filter(item => filter === 'all' || item.serviceName === filter);
+  const measured = usage.filter(item => item.requests != null);
+  const totalRequests = measured.length ? measured.reduce((total, item) => total + (item.requests ?? 0), 0) : null;
+  const totalErrors = measured.length ? measured.reduce((total, item) => total + (item.errorRequests ?? 0), 0) : null;
+  const refreshButton = <button type="button" className="btn-secondary" disabled={isFetching} onClick={() => { void refetch(); }}>
+    {isFetching ? 'Reading Google Cloud…' : 'Refresh limits and usage'}
+  </button>;
+
+  if (isLoading) return <div className="admin-panel p-8 text-center text-sm text-muted-foreground">Reading Google Cloud quotas and usage…</div>;
+  if (!snapshot) return <DataCard>
+    <div className="space-y-2" role="alert">
+      <p className="text-xs text-muted-foreground">{isError ? 'Maps monitoring could not be loaded. Please retry.' : 'Live Maps monitoring requires the updated API. Static limits are not shown.'}</p>
+      {refreshButton}
+    </div>
+  </DataCard>;
+
+  return (
+    <div className="space-y-6">
+      <MetricsGrid>
+        <MetricCard label="Google Cloud Project" value={<span className="block break-all font-mono">{snapshot.projectId || 'Not configured'}</span>}
+          note={<StatusPill tone={snapshot.isProjectIdConfigured ? 'success' : 'warning'}>{snapshot.isProjectIdConfigured ? 'Project verified' : 'Project not verified'}</StatusPill>} />
+        <MetricCard label="Service Account" value={snapshot.credentialStatus === 'authenticated' ? 'Authenticated' : 'Unavailable'}
+          note={snapshot.credentialSource} />
+        <MetricCard label="Reported requests · last 24 hours" value={totalRequests == null ? 'No samples' : count(totalRequests)}
+          note={`${measured.length} of ${usage.length} services have samples`} />
+        <MetricCard label="Reported errors · last 24 hours" value={totalErrors == null ? 'No samples' : count(totalErrors)}
+          note="Google-reported 4xx and 5xx responses" />
+      </MetricsGrid>
+
+      <DataCard>
+        <DataCardHeader>
+          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
+            <div className="space-y-2">
+              <h3 className="text-sm font-semibold text-foreground">Google Cloud connection</h3>
+              <MonitoringStatus status={snapshot.dataStatus ?? 'unavailable'} />
+              <p className="text-xs text-muted-foreground">Snapshot: {formatDate(snapshot.checkedAtUtc)}{snapshot.isCached ? ' · Cached' : ''}</p>
+            </div>
+            {refreshButton}
+          </div>
+        </DataCardHeader>
+        {isError && <p className="text-xs text-muted-foreground" role="alert">Refresh failed. Showing the previous snapshot above.</p>}
+        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
+          <DetailItem label="Service account identity" value={snapshot.serviceAccountEmail || snapshot.credentialSource || 'Unavailable'} />
+          <DetailItem label="Usage window" value={`${formatDate(snapshot.windowStartUtc)} — ${formatDate(snapshot.windowEndUtc)}`} />
+          <DetailItem label="Maps API key" value={snapshot.apiKeyStatus} />
+        </div>
+        {!!snapshot.issues?.length && <div className="space-y-2" role="alert">
+          {snapshot.issues.map((issue, index) => <p key={`${issue.scope}-${issue.code}-${index}`} className="text-xs text-muted-foreground">
+            <span className="font-semibold text-foreground">{issue.scope}: </span>{issue.message}
+          </p>)}
+        </div>}
+        <p className="text-xs text-muted-foreground">The service account reads quotas and usage. An API key being configured does not validate it or grant access to these reports.</p>
+      </DataCard>
+
+      <div className="w-full sm:w-72">
+        <SelectorMenu menuRef={serviceMenu.menuRef} isOpen={serviceMenu.isOpen}
+          selectedLabel={services.find(service => service.value === filter)?.label ?? 'All Maps Services'} options={services}
+          onToggle={serviceMenu.toggleMenu} onSelect={value => { setServiceFilter(value); serviceMenu.closeMenu(); }} wrapperClassName="w-full" />
+      </div>
+
+      <DataCard>
+        <DataCardHeader>
+          <h3 className="text-sm font-semibold text-foreground">Maps usage · last 24 hours</h3>
+          <p className="text-xs text-muted-foreground">Monitoring samples can arrive several minutes late. No samples means unknown usage, not zero. Request counts are not billed units or quota-consumption percentages.</p>
+        </DataCardHeader>
+        {usage.length === 0 ? <p className="text-xs text-muted-foreground">No Maps usage data is available for this snapshot.</p> : <ResponsiveDataSurface
+          desktop={<TableSurface><StandardTable><StandardTableHead><tr>
+            <StandardHeadCell>Maps Service</StandardHeadCell><StandardHeadCell>Requests</StandardHeadCell>
+            <StandardHeadCell>Reported Errors</StandardHeadCell><StandardHeadCell>Last Sample</StandardHeadCell>
+            <StandardHeadCell>Status</StandardHeadCell>
+          </tr></StandardTableHead><tbody>{usage.map(item => <tr key={item.serviceName}>
+            <td className="px-4 py-3 text-xs"><div className="font-semibold text-foreground">{item.serviceTitle}</div><div className="break-words text-muted-foreground">{item.serviceName}</div></td>
+            <td className="px-4 py-3 text-xs font-mono">{count(item.requests)}</td><td className="px-4 py-3 text-xs font-mono">{count(item.errorRequests)}</td>
+            <td className="px-4 py-3 text-xs">{formatDate(item.lastSampleUtc)}</td>
+            <td className="px-4 py-3"><MonitoringStatus status={item.usageStatus} /></td>
+          </tr>)}</tbody></StandardTable></TableSurface>}
+          mobile={<div className="space-y-3">{usage.map(item => <div key={item.serviceName} className="admin-panel space-y-3 p-4">
+            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold">{item.serviceTitle}</span><MonitoringStatus status={item.usageStatus} /></div>
+            <div className="grid grid-cols-2 gap-3"><DetailItem label="Requests" value={count(item.requests)} mono /><DetailItem label="Reported Errors" value={count(item.errorRequests)} mono /></div>
+            <DetailItem label="Last Sample" value={formatDate(item.lastSampleUtc)} />
+          </div>)}</div>} />}
+      </DataCard>
+
+      <DataCard>
+        <DataCardHeader><h3 className="text-sm font-semibold text-foreground">Effective quota limits · {limits.length} buckets</h3>
+          <p className="text-xs text-muted-foreground">Project-specific limits returned by Google, including overrides. Dimension-specific limits remain separate; a zero limit is disabled and −1 means unlimited.</p>
+        </DataCardHeader>
+        {usage.some(item => item.quotaStatus !== 'live') && <div className="space-y-2">{usage.filter(item => item.quotaStatus !== 'live').map(item => <p key={item.serviceName} className="text-xs text-muted-foreground">
+          {item.serviceTitle}: {item.quotaStatus === 'no_data' ? 'No quota buckets reported.' : item.quotaStatus === 'not_enabled' ? 'No enabled service found for quota lookup.' : 'Quota lookup unavailable.'}
+        </p>)}</div>}
+        {limits.length === 0 ? <p className="text-xs text-muted-foreground">No live quota limits are available. No default ceilings are substituted.</p> : <ResponsiveDataSurface
+          desktop={<TableSurface id="table-system-configs-audit"><StandardTable><StandardTableHead><tr>
+            <StandardHeadCell className="w-[180px]">Maps Service</StandardHeadCell><StandardHeadCell className="w-[220px]">Quota Metric / Limit</StandardHeadCell>
+            <StandardHeadCell className="w-[140px]">Effective / Default</StandardHeadCell><StandardHeadCell className="w-[180px]">Unit / Window</StandardHeadCell>
+            <StandardHeadCell className="w-[240px]">Status</StandardHeadCell><StandardHeadCell className="min-w-[240px]">Dimensions</StandardHeadCell>
+          </tr></StandardTableHead><tbody>{limits.map(item => <tr key={limitKey(item)}>
+            <td className="px-4 py-3 text-xs"><div className="font-semibold">{item.serviceTitle}</div><div className="break-words text-muted-foreground">{item.serviceName}</div></td>
+            <td className="px-4 py-3 text-xs"><div>{item.limitDisplayName}</div><div className="break-words font-mono text-muted-foreground">{item.metricName}</div></td>
+            <td className="px-4 py-3 text-xs font-mono">{limitValue(item.maxLimit)} / {limitValue(item.defaultLimit)}</td>
+            <td className="px-4 py-3 text-xs"><div className="break-words font-mono">{item.unit}</div><div className="text-muted-foreground">{item.duration}</div></td>
+            <td className="px-4 py-3"><StatusPill status={item.status}>{item.maxLimit === -1 ? 'Unlimited' : item.status === 'disabled' ? 'Disabled' : 'Live limit'}</StatusPill></td>
+            <td className="break-words px-4 py-3 text-xs text-muted-foreground">{dimensions(item)}</td>
+          </tr>)}</tbody></StandardTable></TableSurface>}
+          mobile={<div className="space-y-3">{limits.map(item => <div key={limitKey(item)} className="admin-panel space-y-3 p-4">
+            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold">{item.serviceTitle}</span><StatusPill status={item.status}>{item.maxLimit === -1 ? 'Unlimited' : item.status === 'disabled' ? 'Disabled' : 'Live limit'}</StatusPill></div>
+            <DetailItem label="Quota" value={item.limitDisplayName} /><DetailItem label="Effective / Default" value={`${limitValue(item.maxLimit)} / ${limitValue(item.defaultLimit)}`} mono />
+            <DetailItem label="Unit / Window" value={`${item.unit} · ${item.duration}`} /><DetailItem label="Dimensions" value={dimensions(item)} />
+          </div>)}</div>} />}
+      </DataCard>
+
+      <DataCard><DataCardHeader><h3 className="text-sm font-semibold text-foreground">Read access setup</h3></DataCardHeader>
+        <p className="text-xs text-muted-foreground">Use a service account with Service Usage Viewer and Monitoring Viewer on the selected project. Enable the Service Usage, Cloud Monitoring and Cloud Resource Manager APIs. The existing server credential file, service-account JSON or attached service account can provide authentication.</p>
+        <p className="text-xs text-muted-foreground">Project selection uses GOOGLE_CLOUD_PROJECT_ID, GoogleMaps:ProjectId, or the service account’s project. Credential keys stay on the API host.</p>
+      </DataCard>
+    </div>
+  );
+}
```

## Compatibility and deployment

Companion API 1.00.015-beta supplies actual quotas/usage. Deploy API first, then admin; older API responses show an update-required state instead of fabricated limits. Existing response fields remain in the backend; older admin versions cannot display the new usage/error metadata. No CSS, dependencies, migrations or mobile changes. Production Google reads were not exercised locally.

## Empirical build and verification results

npm run build: passed, TypeScript plus Vite production build; existing large-chunk advisory remains.
npm run lint: passed with zero warnings permitted.
Browser QA rendered the actual new component with React Query and the project's CSS/primitives. Passed shared four metrics/status pills, effective/default values, unlimited/zero quotas, dimensions, measured requests vs missing samples, common service filter affecting both tables, partial/unavailable states, rejection of legacy static responses, 375px layout without horizontal overflow, dark mode and manual refresh forcing refresh=true and replacing counts. No browser exceptions. Actual outbound network was blocked or intercepted with fixture responses.
Harness /tmp/ecoride-maps-monitoring-qa.mjs and log /tmp/ecoride-maps-monitoring-qa.log. Inspected screenshots /tmp/ecoride-maps-monitoring-desktop.png, /tmp/ecoride-maps-monitoring-mobile.png, /tmp/ecoride-maps-monitoring-dark.png and /tmp/ecoride-maps-monitoring-full.png. This validates rendering and request wiring, not deployed Google credentials.
git diff --check and isolated-index full-patch apply verification passed. No commit, push or deployment performed.
