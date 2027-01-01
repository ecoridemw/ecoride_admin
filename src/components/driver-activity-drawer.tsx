import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { getDriverPerformance } from '../api';
import type {
  DriverPerformanceMetric,
  DriverPerformancePeriod,
} from '../types';
import { formatDate, formatMoney } from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import { MetricCard, MetricsGridFive } from './data-page-primitives';
import { DriverRideList } from './driver-ride-list';
import { InlineNotice } from './inline-notice';

const titles: Record<DriverPerformanceMetric, string> = {
  activity: 'Driver Activity',
  effectiveness: 'Effectiveness',
  cancellation: 'Cancellation Details',
  acceptance: 'Acceptance Details',
};
const periods: Record<DriverPerformancePeriod, string> = {
  today: 'Today',
  week: 'This week',
  month: 'This month',
  all: 'All time',
};

export function statusPill(percentile: number) {
  const over50 = percentile < 50;
  if (over50 === true) return 'badge badge-deep-red';
  return 'badge badge-deep-green';
}

export const percentile = (
  value?: {
    percentile: number;
    cohortSize: number;
  } | null,
) =>
  value
    ? value.percentile > 50
      ? `Top ${(100 - value.percentile).toFixed(1)}%`
      : `Bottom ${value.percentile.toFixed(1)}%`
    : 'Rank: not enough data';

export function DriverActivityDrawer({
  driverId,
  driverName,
  profilePictureUrl,
  metric,
  period,
  onClose,
}: {
  driverId: string;
  driverName: string;
  profilePictureUrl?: string;
  metric: DriverPerformanceMetric;
  period: DriverPerformancePeriod;
  onClose: () => void;
}) {
  const titleId = useId();
  const summary = useQuery({
    queryKey: ['driverPerformance', driverId, period],
    queryFn: ({ signal }) => getDriverPerformance(driverId, period, signal),
    staleTime: 30_000,
  });
  const data = summary.isError ? undefined : summary.data;
  const stats = data?.metrics;
  const ranks = data?.ranks;
  const rankedNote = (
    note: string | undefined,
    rank?: {
      percentile: number;
      cohortSize: number;
    } | null,
  ) => (
    <>
      {note}
      <span className="block">
        {ranks ? percentile(rank) : 'Rank unavailable'}
      </span>
    </>
  );
  const rate = (value?: number) =>
    value === undefined ? '—' : `${(value * 100).toFixed(1)}%`;

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      size="full"
    >
      <div className="relative z-10 flex min-h-full w-full flex-col overflow-hidden bg-card text-card-foreground">
        <div className="mt-5 flex items-center justify-between gap-4 px-6 max-sm:mt-3 max-sm:px-gutter">
          <div className="flex min-w-0 items-center gap-2">
            {profilePictureUrl ? (
              <img
                src={profilePictureUrl}
                alt=""
                className="h-16 w-16 rounded-full object-cover max-sm:h-11 max-sm:w-11"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground max-sm:h-11 max-sm:w-11">
                {driverName
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join('')}
              </div>
            )}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="admin-text-title break-words"
              >
                {driverName}
              </h2>
              {ranks?.overallPercentile == null ? (
                <p className="text-xs text-foreground">
                  Overall rank: 'Not ranking data'
                </p>
              ) : (
                <p className={statusPill(ranks.overallPercentile)}>
                  Overall rank:{' '}
                  {ranks?.overallPercentile == null
                    ? 'Not ranking data'
                    : percentile({
                        percentile: ranks.overallPercentile,
                        cohortSize: ranks.cohortSize,
                      })}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                {titles[metric]} · {periods[period]}
              </p>
              {/* {ranks && <>
                <p>Rating: {percentile(ranks.metrics.rating)} · Earnings per trip: {percentile(ranks.metrics.earningsPerTrip)}</p>
                <p>{ranks.score == null ? 'Score unavailable' : `Score ${ranks.score.toFixed(2)}/100`} · Updated {formatDate(ranks.calculatedAt)} · Higher percentile is better; at least {ranks.minimumCompletedTrips} completed trips required.</p>
              </>} */}
            </div>
          </div>
          <button
            type="button"
            className="admin-icon-button max-sm:!h-11 max-sm:!w-11 max-sm:shrink-0"
            onClick={onClose}
            aria-label="Close driver activity"
          >
            <CloseOutlinedIcon sx={{ fontSize: 16 }} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          <div className="p-5 max-sm:px-gutter">
            {data && (
              <p className="mb-3 text-xs text-muted-foreground">
                {formatDate(data.periodStartUtc)} –{' '}
                {formatDate(data.periodEndUtc)} · Africa/Blantyre
              </p>
            )}
            <MetricsGridFive>
              <MetricCard
                label="Earnings on trips"
                note={rankedNote(
                  `${data?.completedTrips.toLocaleString() ?? '—'} completed trips`,
                  ranks?.metrics.earnings,
                )}
                value={data ? `${formatMoney(data.earnings)}` : undefined}
              />
              <MetricCard
                label="Effectiveness"
                value={rate(
                  data?.onlineHoursAvailable
                    ? stats?.effectivenessRate
                    : undefined,
                )}
                note={rankedNote(
                  stats
                    ? `${stats.drivenHours.toFixed(1)} h driven / ${data?.onlineHoursAvailable ? `${stats.onlineHours.toFixed(1)} h online` : 'online hours unavailable'}`
                    : undefined,
                  ranks?.metrics.effectiveness,
                )}
              />
              <MetricCard
                label="Cancellation Rate"
                value={rate(stats?.cancelRate)}
                note={rankedNote(
                  stats && data
                    ? `${stats.driverCancelledCount} driver-attributed / ${data.relevantCancelledTrips} cancelled`
                    : undefined,
                  ranks?.metrics.cancellation,
                )}
              />
              <MetricCard
                label="Acceptance Rate"
                value={rate(stats?.acceptanceRate)}
                note={rankedNote(
                  stats
                    ? `${stats.acceptedCount} accepted / ${stats.offeredCount} offered`
                    : undefined,
                  ranks?.metrics.acceptance,
                )}
              />
              <MetricCard
                label="On Time"
                value={rate(stats?.onTimeRate)}
                note={rankedNote(
                  data
                    ? `${data.onTimeTrips} / ${data.onTimeEligibleTrips} eligible trips`
                    : undefined,
                  ranks?.metrics.onTime,
                )}
              />
            </MetricsGridFive>
            {/* <div className="mt-4 space-y-1 text-xs text-muted-foreground">

            </div> */}
            {summary.isError && (
              <InlineNotice
                tone="error"
                className="mt-3"
                action={{
                  label: 'Retry',
                  onClick: () => void summary.refetch(),
                }}
              >
                Statistics are unavailable.
              </InlineNotice>
            )}
            {metric === 'effectiveness' && (
              <p className="mt-3 text-xs text-muted-foreground">
                Completed rides contribute driven hours; online hours come from
                the driver's availability history.
              </p>
            )}
          </div>
          <div className="px-5 pb-6 max-sm:px-gutter">
            <DriverRideList
              driverId={driverId}
              metric={metric}
              period={period}
              title={titles[metric]}
            />
          </div>
        </div>
      </div>
    </AdminSidePanel>
  );
}
