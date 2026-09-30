import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getDriverPerformance } from '../api';
import type {
  DriverPerformancePeriod,
  DriverPerformanceMetric,
} from '../types';
import { formatMK } from '../utils/formatters';
import { MetricCard, MetricsGridFive } from './data-page-primitives';
// import { ScrollableTabNav } from './scrollable-tab-nav';
import { ClickableSelectorTab } from './clickable-selector-tabs';

const periods: Array<{ value: DriverPerformancePeriod; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All time' },
];

export function DriverPerformanceCards({
  driverId,
  onMetricClick,
}: {
  driverId: string;
  onMetricClick?: (
    metric: DriverPerformanceMetric,
    period: DriverPerformancePeriod,
  ) => void;
}) {
  const [period, setPeriod] = useState<DriverPerformancePeriod>('today');
  const query = useQuery({
    queryKey: ['driverPerformance', driverId, period],
    queryFn: ({ signal }) => getDriverPerformance(driverId, period, signal),
    staleTime: 30_000,
  });
  const data = query.isError ? undefined : query.data;
  const metrics = data?.metrics;
  const rate = (value: number | undefined) =>
    value === undefined ? '—' : `${(value * 100).toFixed(1)}%`;

  return (
    <section
      className="mb-4 space-y-4 [&_button:focus-visible]:outline [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-primary"
      aria-label="Driver performance"
      aria-busy={query.isFetching}
    >
      <ClickableSelectorTab
        items={periods}
        activeValue={period}
        onChange={setPeriod}
        ariaLabel="Driver performance period"
      />
      <MetricsGridFive>
        <MetricCard
          label="Earnings / trips"
          value={formatMK(data?.earnings)}
          note={
            data
              ? `${data.completedTrips.toLocaleString()} completed trips`
              : 'Completed trips'
          }
        />
        <MetricCard
          label="Effectiveness"
          onClick={
            onMetricClick
              ? () => onMetricClick('effectiveness', period)
              : undefined
          }
          value={rate(
            data?.onlineHoursAvailable ? metrics?.effectivenessRate : undefined,
          )}
          note={
            metrics
              ? `${metrics.drivenHours.toFixed(1)} h driven / ${data?.onlineHoursAvailable ? `${metrics.onlineHours.toFixed(1)} h online` : 'online hours unavailable'}`
              : 'Driven hours / online hours'
          }
        />
        <MetricCard
          label="Cancellation rate"
          onClick={
            onMetricClick
              ? () => onMetricClick('cancellation', period)
              : undefined
          }
          value={rate(metrics?.cancelRate)}
          note={
            data && metrics
              ? `${metrics.driverCancelledCount} driver-attributed / ${data.relevantCancelledTrips} cancelled trips`
              : 'Driver-attributed / cancelled trips'
          }
        />
        <MetricCard
          label="Acceptance rate"
          onClick={
            onMetricClick
              ? () => onMetricClick('acceptance', period)
              : undefined
          }
          value={rate(metrics?.acceptanceRate)}
          note={
            metrics
              ? `${metrics.acceptedCount} accepted / ${metrics.offeredCount} offered rides`
              : 'Accepted / offered rides'
          }
        />
        <MetricCard
          label="On time"
          value={rate(metrics?.onTimeRate)}
          note={
            data
              ? `${data.onTimeTrips} / ${data.onTimeEligibleTrips} trips within 110% of baseline duration`
              : 'Trips within 110% of baseline duration'
          }
        />
      </MetricsGridFive>
      {query.isError ? (
        <div
          className="rounded-lg border border-red-200 bg-red-50 p-4"
          role="alert"
        >
          <p className="text-xs text-red-600">
            Driver performance is temporarily unavailable.
          </p>
          <button
            type="button"
            className="btn-secondary mt-2"
            onClick={() => void query.refetch()}
          >
            Retry
          </button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground" role="status">
          {query.isPending
            ? 'Loading performance…'
            : query.isFetching
              ? 'Updating performance…'
              : 'Times use Africa/Blantyre. This week starts on Monday.'}
        </p>
      )}
    </section>
  );
}
