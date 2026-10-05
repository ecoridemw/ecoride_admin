import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getGoogleMapsPlatformLimits } from '../../api';
import {
  DataCard,
  DataCardHeader,
  MetricCard,
  MetricsGrid,
  ResponsiveDataSurface,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import { DetailItem } from '../../components/detail-item';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { adminQueryKeys } from '../../utils/admin-query';
import { formatDate } from '../../utils/formatters';
import type { GoogleMapsQuotaLimit } from '../../types';
import type { StatusPillTone } from '../../components/status-pill';

function MonitoringStatus({ status }: { status: string }) {
  const labels: Record<string, string> = {
    live: 'Live data',
    partial: 'Partial data',
    unavailable: 'Unavailable',
    no_data: 'No samples',
    authenticated: 'Authenticated',
    not_enabled: 'Not enabled',
  };
  const tones: Record<string, StatusPillTone> = {
    live: 'success',
    authenticated: 'success',
    partial: 'warning',
    no_data: 'neutral',
    unavailable: 'danger',
    not_enabled: 'neutral',
  };
  return (
    <StatusPill tone={tones[status] ?? 'neutral'}>
      {labels[status] ?? status}
    </StatusPill>
  );
}

const count = (value: number | null | undefined) =>
  value == null ? '—' : value.toLocaleString();
const limitValue = (value: number | null | undefined) =>
  value === -1 ? 'Unlimited' : count(value);
const dimensions = (limit: GoogleMapsQuotaLimit) =>
  Object.entries(limit.dimensions ?? {})
    .map(([key, value]) => `${key}: ${value}`)
    .join(', ') || 'Project';
const limitKey = (limit: GoogleMapsQuotaLimit) =>
  `${limit.serviceName}:${limit.limitName}:${JSON.stringify(limit.dimensions ?? {})}`;

export function GoogleMapsLimitsSettings() {
  const [serviceFilter, setServiceFilter] = useState('all');
  const serviceMenu = useDropdownMenu();
  const { data, isLoading, isError, isFetching, refetch } =
    useQuery({
      queryKey: adminQueryKeys.configs.mapsLimits,
      queryFn: ({ signal }) =>
        getGoogleMapsPlatformLimits(true, signal),
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    });
  // Older API versions returned fabricated limits without a live-data status.
  const snapshot = data?.dataStatus ? data : undefined;
  const services = useMemo(() => {
    const names = new Map<string, string>();
    snapshot?.usage?.forEach((item) =>
      names.set(item.serviceName, item.serviceTitle),
    );
    snapshot?.limits.forEach((item) =>
      names.set(item.serviceName, item.serviceTitle),
    );
    return [
      { value: 'all', label: 'All Maps Services' },
      ...Array.from(names, ([value, label]) => ({
        value,
        label,
      })),
    ];
  }, [snapshot]);
  const filter = services.some(
    (service) => service.value === serviceFilter,
  )
    ? serviceFilter
    : 'all';
  const usage = (snapshot?.usage ?? []).filter(
    (item) =>
      filter === 'all' || item.serviceName === filter,
  );
  const limits = (snapshot?.limits ?? []).filter(
    (item) =>
      filter === 'all' || item.serviceName === filter,
  );
  const measured = usage.filter(
    (item) => item.requests != null,
  );
  const totalRequests = measured.length
    ? measured.reduce(
        (total, item) => total + (item.requests ?? 0),
        0,
      )
    : null;
  const totalErrors = measured.length
    ? measured.reduce(
        (total, item) => total + (item.errorRequests ?? 0),
        0,
      )
    : null;
  const refreshButton = (
    <button
      type="button"
      className="btn-secondary"
      disabled={isFetching}
      onClick={() => {
        void refetch();
      }}
    >
      {isFetching
        ? 'Reading Google Cloud…'
        : 'Refresh limits and usage'}
    </button>
  );

  if (isLoading)
    return (
      <div className="admin-panel p-8 text-center text-sm text-muted-foreground">
        Reading Google Cloud quotas and usage…
      </div>
    );
  if (!snapshot)
    return (
      <DataCard>
        <div
          className="space-y-2"
          role="alert"
        >
          <p className="text-xs text-muted-foreground">
            {isError
              ? 'Maps monitoring could not be loaded. Please retry.'
              : 'Live Maps monitoring requires the updated API. Static limits are not shown.'}
          </p>
          {refreshButton}
        </div>
      </DataCard>
    );

  return (
    <div className="space-y-6">
      <MetricsGrid>
        <MetricCard
          label="Google Cloud Project"
          value={
            <span className="block break-all font-mono">
              {snapshot.projectId || 'Not configured'}
            </span>
          }
          note={
            <StatusPill
              tone={
                snapshot.isProjectIdConfigured
                  ? 'success'
                  : 'warning'
              }
            >
              {snapshot.isProjectIdConfigured
                ? 'Project verified'
                : 'Project not verified'}
            </StatusPill>
          }
        />
        <MetricCard
          label="Service Account"
          value={
            snapshot.credentialStatus === 'authenticated'
              ? 'Authenticated'
              : 'Unavailable'
          }
          note={snapshot.credentialSource}
        />
        <MetricCard
          label="Reported requests · last 24 hours"
          value={
            totalRequests == null
              ? 'No samples'
              : count(totalRequests)
          }
          note={`${measured.length} of ${usage.length} services have samples`}
        />
        <MetricCard
          label="Reported errors · last 24 hours"
          value={
            totalErrors == null
              ? 'No samples'
              : count(totalErrors)
          }
          note="Google-reported 4xx and 5xx responses"
        />
      </MetricsGrid>

      <DataCard>
        <DataCardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                Google Cloud connection
              </h3>
              <MonitoringStatus
                status={
                  snapshot.dataStatus ?? 'unavailable'
                }
              />
              <p className="text-xs text-muted-foreground">
                Snapshot:{' '}
                {formatDate(snapshot.checkedAtUtc)}
                {snapshot.isCached ? ' · Cached' : ''}
              </p>
            </div>
            {refreshButton}
          </div>
        </DataCardHeader>
        {isError && (
          <p
            className="text-xs text-muted-foreground"
            role="alert"
          >
            Refresh failed. Showing the previous snapshot
            above.
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <DetailItem
            label="Service account identity"
            value={
              snapshot.serviceAccountEmail ||
              snapshot.credentialSource ||
              'Unavailable'
            }
          />
          <DetailItem
            label="Usage window"
            value={`${formatDate(snapshot.windowStartUtc)} — ${formatDate(snapshot.windowEndUtc)}`}
          />
          <DetailItem
            label="Maps API key"
            value={snapshot.apiKeyStatus}
          />
        </div>
        {!!snapshot.issues?.length && (
          <div
            className="space-y-2"
            role="alert"
          >
            {snapshot.issues.map((issue, index) => (
              <p
                key={`${issue.scope}-${issue.code}-${index}`}
                className="text-xs text-muted-foreground"
              >
                <span className="font-semibold text-foreground">
                  {issue.scope}:{' '}
                </span>
                {issue.message}
              </p>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          The service account reads quotas and usage. An API
          key being configured does not validate it or grant
          access to these reports.
        </p>
      </DataCard>

      <div className="w-full sm:w-72">
        <SelectorMenu
          menuRef={serviceMenu.menuRef}
          isOpen={serviceMenu.isOpen}
          selectedLabel={
            services.find(
              (service) => service.value === filter,
            )?.label ?? 'All Maps Services'
          }
          options={services}
          onToggle={serviceMenu.toggleMenu}
          onSelect={(value) => {
            setServiceFilter(value);
            serviceMenu.closeMenu();
          }}
          wrapperClassName="w-full"
        />
      </div>

      <DataCard>
        <DataCardHeader>
          <h3 className="text-sm font-semibold text-foreground">
            Maps usage · last 24 hours
          </h3>
          <p className="text-xs text-muted-foreground">
            Monitoring samples can arrive several minutes
            late. No samples means unknown usage, not zero.
            Request counts are not billed units or
            quota-consumption percentages.
          </p>
        </DataCardHeader>
        {usage.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No Maps usage data is available for this
            snapshot.
          </p>
        ) : (
          <ResponsiveDataSurface
            desktop={
              <TableSurface>
                <StandardTable>
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell>
                        Maps Service
                      </StandardHeadCell>
                      <StandardHeadCell>
                        Requests
                      </StandardHeadCell>
                      <StandardHeadCell>
                        Reported Errors
                      </StandardHeadCell>
                      <StandardHeadCell>
                        Last Sample
                      </StandardHeadCell>
                      <StandardHeadCell>
                        Status
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody>
                    {usage.map((item) => (
                      <tr key={item.serviceName}>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold text-foreground">
                            {item.serviceTitle}
                          </div>
                          <div className="break-words text-muted-foreground">
                            {item.serviceName}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-mono">
                          {count(item.requests)}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono">
                          {count(item.errorRequests)}
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={
                            item.lastSampleUtc ?? ''
                          }
                          className="px-4 py-3 text-xs"
                        >
                          {formatDate(item.lastSampleUtc)}
                        </td>
                        <td className="px-4 py-3">
                          <MonitoringStatus
                            status={item.usageStatus}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
            mobile={
              <div className="space-y-3">
                {usage.map((item) => (
                  <div
                    key={item.serviceName}
                    className="admin-panel space-y-3 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold">
                        {item.serviceTitle}
                      </span>
                      <MonitoringStatus
                        status={item.usageStatus}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <DetailItem
                        label="Requests"
                        value={count(item.requests)}
                        mono
                      />
                      <DetailItem
                        label="Reported Errors"
                        value={count(item.errorRequests)}
                        mono
                      />
                    </div>
                    <DetailItem
                      label="Last Sample"
                      value={formatDate(item.lastSampleUtc)}
                    />
                  </div>
                ))}
              </div>
            }
          />
        )}
      </DataCard>

      <DataCard>
        <DataCardHeader>
          <h3 className="text-sm font-semibold text-foreground">
            Effective quota limits · {limits.length} buckets
          </h3>
          <p className="text-xs text-muted-foreground">
            Project-specific limits returned by Google,
            including overrides. Dimension-specific limits
            remain separate; a zero limit is disabled and −1
            means unlimited.
          </p>
        </DataCardHeader>
        {usage.some(
          (item) => item.quotaStatus !== 'live',
        ) && (
          <div className="space-y-2">
            {usage
              .filter((item) => item.quotaStatus !== 'live')
              .map((item) => (
                <p
                  key={item.serviceName}
                  className="text-xs text-muted-foreground"
                >
                  {item.serviceTitle}:{' '}
                  {item.quotaStatus === 'no_data'
                    ? 'No quota buckets reported.'
                    : item.quotaStatus === 'not_enabled'
                      ? 'No enabled service found for quota lookup.'
                      : 'Quota lookup unavailable.'}
                </p>
              ))}
          </div>
        )}
        {limits.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No live quota limits are available. No default
            ceilings are substituted.
          </p>
        ) : (
          <ResponsiveDataSurface
            desktop={
              <TableSurface id="table-system-configs-audit">
                <StandardTable>
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[180px]">
                        Maps Service
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[220px]">
                        Quota Metric / Limit
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[140px]">
                        Effective / Default
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[180px]">
                        Unit / Window
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[240px]">
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell className="min-w-[240px]">
                        Dimensions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody>
                    {limits.map((item) => (
                      <tr key={limitKey(item)}>
                        <td className="px-4 py-3 text-xs">
                          <div className="font-semibold">
                            {item.serviceTitle}
                          </div>
                          <div className="break-words text-muted-foreground">
                            {item.serviceName}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div>{item.limitDisplayName}</div>
                          <div className="break-words font-mono text-muted-foreground">
                            {item.metricName}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-mono">
                          {limitValue(item.maxLimit)} /{' '}
                          {limitValue(item.defaultLimit)}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="break-words font-mono">
                            {item.unit}
                          </div>
                          <div className="text-muted-foreground">
                            {item.duration}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusPill status={item.status}>
                            {item.maxLimit === -1
                              ? 'Unlimited'
                              : item.status === 'disabled'
                                ? 'Disabled'
                                : 'Live limit'}
                          </StatusPill>
                        </td>
                        <td className="break-words px-4 py-3 text-xs text-muted-foreground">
                          {dimensions(item)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
            mobile={
              <div className="space-y-3">
                {limits.map((item) => (
                  <div
                    key={limitKey(item)}
                    className="admin-panel space-y-3 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold">
                        {item.serviceTitle}
                      </span>
                      <StatusPill status={item.status}>
                        {item.maxLimit === -1
                          ? 'Unlimited'
                          : item.status === 'disabled'
                            ? 'Disabled'
                            : 'Live limit'}
                      </StatusPill>
                    </div>
                    <DetailItem
                      label="Quota"
                      value={item.limitDisplayName}
                    />
                    <DetailItem
                      label="Effective / Default"
                      value={`${limitValue(item.maxLimit)} / ${limitValue(item.defaultLimit)}`}
                      mono
                    />
                    <DetailItem
                      label="Unit / Window"
                      value={`${item.unit} · ${item.duration}`}
                    />
                    <DetailItem
                      label="Dimensions"
                      value={dimensions(item)}
                    />
                  </div>
                ))}
              </div>
            }
          />
        )}
      </DataCard>

      <DataCard>
        <DataCardHeader>
          <h3 className="text-sm font-semibold text-foreground">
            Read access setup
          </h3>
        </DataCardHeader>
        <p className="text-xs text-muted-foreground">
          Use a service account with Service Usage Viewer
          and Monitoring Viewer on the selected project.
          Enable the Service Usage, Cloud Monitoring and
          Cloud Resource Manager APIs. The existing server
          credential file, service-account JSON or attached
          service account can provide authentication.
        </p>
        <p className="text-xs text-muted-foreground">
          Project selection uses GOOGLE_CLOUD_PROJECT_ID,
          GoogleMaps:ProjectId, or the service account’s
          project. Credential keys stay on the API host.
        </p>
      </DataCard>
    </div>
  );
}
