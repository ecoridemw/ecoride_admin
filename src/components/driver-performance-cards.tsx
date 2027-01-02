import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getDriverPerformance } from '../api';
import type {
  DriverPerformancePeriod,
  DriverPerformanceMetric,
  MetricPercentile,
} from '../types';
import { loadPeriodDistance } from './driver-ride-context';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { SelectorMenu } from './selector-menu';
import { formatDistance, formatMK } from '../utils/formatters';
import { MetricCard, MetricsGridFive } from './data-page-primitives';
import { InlineNotice } from './inline-notice';
// import { ScrollableTabNav } from './scrollable-tab-nav';
import { ClickableSelectorTab } from './clickable-selector-tabs';

const periods: Array<{
  value: DriverPerformancePeriod;
  label: string;
}> = [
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
  const menu = useDropdownMenu();
  const [showDistance, setShowDistance] = useState(false);
  const distance = useQuery({
    queryKey: [
      'driverPeriodDistance',
      driverId,
      period,
      data?.periodStartUtc,
      data?.periodEndUtc,
    ],
    queryFn: ({ signal }) => (data ? loadPeriodDistance(data, signal) : null),
    enabled: showDistance && !!data,
    staleTime: 30_000,
    retry: false,
  });
  const trips = data
    ? `${data.completedTrips.toLocaleString()} completed trips`
    : 'Completed trips';
  const metrics = data?.metrics;
  const ranks = data?.ranks;
  // Match the corresponding metric notes in DriverActivityDrawer.
  const rankedNote = (note: string, rank?: MetricPercentile | null) => (
    <>
      {note}
      <span className="block">
        {!ranks
          ? 'Rank unavailable'
          : rank
            ? rank.percentile > 50
              ? `Top ${(100 - rank.percentile).toFixed(1)}%`
              : `Bottom ${rank.percentile.toFixed(1)}%`
            : 'Rank: not enough data'}
      </span>
    </>
  );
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
      {/* A clickable card is a button, which centres its content in a taller row. */}
      <MetricsGridFive extraClass="border-t border-border items-start">
        <div className="flex min-w-0 items-start justify-between gap-1">
          <MetricCard
            label={showDistance ? 'Distance / trips' : 'Earnings / trips'}
            value={
              showDistance
                ? distance.isFetching
                  ? '…'
                  : formatDistance(distance.data)
                : formatMK(data?.earnings)
            }
            note={
              showDistance ? trips : rankedNote(trips, ranks?.metrics.earnings)
            }
          />
          <SelectorMenu
            variant="compact"
            align="right"
            wrapperClassName="shrink-0"
            buttonClassName="!w-8 !gap-0 !px-2 [&>span]:sr-only"
            ariaLabel={`Trip metric: ${showDistance ? 'Distance' : 'Earnings'}`}
            menuRef={menu.menuRef}
            isOpen={menu.isOpen}
            selectedLabel={showDistance ? 'Distance' : 'Earnings'}
            selectedValue={showDistance ? 'distance' : 'earnings'}
            options={[
              { value: 'earnings', label: 'Earnings' },
              { value: 'distance', label: 'Distance' },
            ]}
            onToggle={menu.toggleMenu}
            onSelect={(value) => {
              setShowDistance(value === 'distance');
              menu.closeMenu();
            }}
          />
        </div>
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
          note={rankedNote(
            metrics
              ? `${metrics.drivenHours.toFixed(1)} h driven / ${data?.onlineHoursAvailable ? `${metrics.onlineHours.toFixed(1)} h online` : 'online hours unavailable'}`
              : 'Driven hours / online hours',
            ranks?.metrics.effectiveness,
          )}
        />
        <MetricCard
          label="Cancellation rate"
          onClick={
            onMetricClick
              ? () => onMetricClick('cancellation', period)
              : undefined
          }
          value={rate(metrics?.cancelRate)}
          note={rankedNote(
            data && metrics
              ? `${metrics.driverCancelledCount} driver-attributed / ${data.relevantCancelledTrips} cancelled trips`
              : 'Driver-attributed / cancelled trips',
            ranks?.metrics.cancellation,
          )}
        />
        <MetricCard
          label="Acceptance rate"
          onClick={
            onMetricClick
              ? () => onMetricClick('acceptance', period)
              : undefined
          }
          value={rate(metrics?.acceptanceRate)}
          note={rankedNote(
            metrics
              ? `${metrics.acceptedCount} accepted / ${metrics.offeredCount} offered rides`
              : 'Accepted / offered rides',
            ranks?.metrics.acceptance,
          )}
        />
        <MetricCard
          label="On time"
          value={rate(metrics?.onTimeRate)}
          note={rankedNote(
            data
              ? `${data.onTimeTrips} / ${data.onTimeEligibleTrips} trips within 110% of baseline duration`
              : 'Trips within 110% of baseline duration',
            ranks?.metrics.onTime,
          )}
        />
      </MetricsGridFive>
      {query.isError ? (
        <InlineNotice
          tone="error"
          action={{
            label: 'Retry',
            onClick: () => void query.refetch(),
          }}
        >
          Driver performance is temporarily unavailable.
        </InlineNotice>
      ) : (
        <p
          className="text-xs text-muted-foreground"
          role="status"
        >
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
