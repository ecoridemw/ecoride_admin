import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { getDriverPerformance, getDriverPerformanceRides } from '../api';
import type {
  DriverPerformanceMetric,
  DriverPerformancePeriod,
} from '../types';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import {
  MetricCard,
  MetricsGridFive,
  StandardHeadCell,
  StandardTable,
} from './data-page-primitives';
import { RouteSnapshotImage } from './route-snapshot-image';
import { StatusPill } from './status-pill';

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
  const [page, setPage] = useState(1);
  const summary = useQuery({
    queryKey: ['driverPerformance', driverId, period],
    queryFn: ({ signal }) => getDriverPerformance(driverId, period, signal),
    staleTime: 30_000,
  });
  const activity = useQuery({
    queryKey: ['driverPerformanceRides', driverId, period, metric, page],
    queryFn: ({ signal }) =>
      getDriverPerformanceRides(driverId, period, metric, page, signal),
    staleTime: 30_000,
  });
  const data = summary.isError ? undefined : summary.data;
  const stats = data?.metrics;
  const rate = (value?: number) =>
    value === undefined ? '—' : `${(value * 100).toFixed(1)}%`;
  return (
    <AdminSidePanel labelledBy={titleId} onClose={onClose} size="xl">
      <div className="relative z-10 flex min-h-full w-full flex-col overflow-hidden bg-card text-card-foreground">
        <div className="mt-5 flex items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-2">
            {profilePictureUrl ? (
              <img
                src={profilePictureUrl}
                alt=""
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                {driverName
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join('')}
              </div>
            )}
            <div>
              <h2
                id={titleId}
                className="text-lg font-semibold text-foreground"
              >
                {driverName}
              </h2>
              <p className="text-xs text-muted-foreground">
                {titles[metric]} · {periods[period]}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="admin-icon-button"
            onClick={onClose}
            aria-label="Close driver activity"
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          <div className="p-5">
            {data && (
              <p className="mb-3 text-xs text-muted-foreground">
                {formatDate(data.periodStartUtc)} –{' '}
                {formatDate(data.periodEndUtc)} · Africa/Blantyre
              </p>
            )}
            <MetricsGridFive>
              <MetricCard
                label="Completed Trips"
                value={data?.completedTrips.toLocaleString() ?? '—'}
                note={data ? formatMoney(data.earnings) : undefined}
              />
              <MetricCard
                label="Effectiveness"
                value={rate(
                  data?.onlineHoursAvailable
                    ? stats?.effectivenessRate
                    : undefined,
                )}
                note={
                  stats
                    ? `${stats.drivenHours.toFixed(1)} h driven / ${data?.onlineHoursAvailable ? `${stats.onlineHours.toFixed(1)} h online` : 'online hours unavailable'}`
                    : undefined
                }
              />
              <MetricCard
                label="Cancellation Rate"
                value={rate(stats?.cancelRate)}
                note={
                  stats && data
                    ? `${stats.driverCancelledCount} driver-attributed / ${data.relevantCancelledTrips} cancelled`
                    : undefined
                }
              />
              <MetricCard
                label="Acceptance Rate"
                value={rate(stats?.acceptanceRate)}
                note={
                  stats
                    ? `${stats.acceptedCount} accepted / ${stats.offeredCount} offered`
                    : undefined
                }
              />
              <MetricCard
                label="On Time"
                value={rate(stats?.onTimeRate)}
                note={
                  data
                    ? `${data.onTimeTrips} / ${data.onTimeEligibleTrips} eligible trips`
                    : undefined
                }
              />
            </MetricsGridFive>
            {summary.isError && (
              <p role="alert" className="mt-3 text-xs text-destructive">
                Statistics are unavailable.{' '}
                <button
                  className="btn-secondary"
                  onClick={() => void summary.refetch()}
                >
                  Retry
                </button>
              </p>
            )}
            {metric === 'effectiveness' && (
              <p className="mt-3 text-xs text-muted-foreground">
                Completed rides contribute driven hours; online hours come from
                the driver's availability history.
              </p>
            )}
          </div>
          <div className="px-5 pb-6">
            <h3 className="mb-3 text-xs font-semibold tracking-wider text-muted-foreground">
              {titles[metric]}{' '}
              {activity.data
                ? `(${activity.data.totalCount.toLocaleString()})`
                : ''}
            </h3>
            {activity.isPending ? (
              <p role="status" className="text-xs text-muted-foreground">
                Loading rides…
              </p>
            ) : activity.isError ? (
              <div role="alert" className="text-xs text-destructive">
                Unable to load ride activity.{' '}
                <button
                  className="btn-secondary"
                  onClick={() => void activity.refetch()}
                >
                  Retry
                </button>
              </div>
            ) : !activity.data.rides.length ? (
              <div className="rounded-md border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
                No matching rides in this period.
              </div>
            ) : (
              <>
                <div className="admin-table-surface overflow-x-auto rounded-md border border-border">
                  <StandardTable className="standard-data-table min-w-full table-fixed text-sm">
                    <thead className="table-head-standard">
                      <tr>
                        <StandardHeadCell className="w-[216px]">
                          Ride Detail
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[144px]">
                          Timeline
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[132px]">
                          Route Details
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[102px] text-right">
                          Fare
                        </StandardHeadCell>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {activity.data.rides.map((ride) => (
                        <tr key={ride.rideId} className="align-top">
                          <td className="px-4 py-4">
                            <div className="flex items-start gap-3">
                              {ride.routeSnapshotUrl ? (
                                <RouteSnapshotImage
                                  src={ride.routeSnapshotUrl}
                                  className="h-32 w-32 rounded-md border border-border object-cover"
                                />
                              ) : (
                                <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-md border border-dashed border-border bg-muted text-[11px] text-muted-foreground">
                                  No map
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold">
                                    {formatStatus(ride.rideType)}
                                  </span>
                                  <StatusPill status={ride.status} />
                                </div>
                                <p className="mt-2 text-xs text-muted-foreground">
                                  Rider: {ride.riderName || 'Unknown rider'}
                                </p>
                                {metric === 'acceptance' && (
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {[
                                      ride.offered && 'Offered',
                                      ride.accepted && 'Accepted',
                                      ride.declined && 'Declined',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                )}
                                {ride.status === 'cancelled' && (
                                  <>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      Cancelled by{' '}
                                      {ride.cancelledBy === 'user'
                                        ? 'rider'
                                        : ride.cancelledBy || 'unknown'}
                                    </p>
                                    <p className="mt-1 text-xs">
                                      {ride.cancellationReason ||
                                        formatStatus(
                                          ride.cancellationReasonCode ||
                                            'Reason not recorded',
                                        )}
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      {ride.driverAttributedCancellation
                                        ? 'Driver-attributed'
                                        : 'Not driver-attributed'}
                                    </p>
                                  </>
                                )}
                              </div>
                            </div>
                          </td>
                          <td
                            className="px-4 py-4 text-xs font-mono text-muted-foreground"
                            data-sort-type="date"
                            data-sort-value={ride.requestedAt}
                          >
                            <div>Requested: {formatDate(ride.requestedAt)}</div>
                            {ride.cancelledAt && (
                              <div className="mt-1">
                                Cancelled: {formatDate(ride.cancelledAt)}
                              </div>
                            )}
                            {ride.completedAt && (
                              <div className="mt-1">
                                Completed: {formatDate(ride.completedAt)}
                              </div>
                            )}
                            {metric === 'effectiveness' && (
                              <div className="mt-2 font-sans font-medium text-foreground">
                                {ride.drivenHours.toFixed(2)} h driven
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-4 text-xs text-muted-foreground">
                            <div className="break-words font-medium text-foreground">
                              {ride.pickupLabel}
                            </div>
                            <div className="mt-1 break-words">
                              to {ride.destinationLabel}
                            </div>
                          </td>
                          <td className="px-4 py-4 text-right text-xs font-semibold text-foreground">
                            {ride.fare == null ? '—' : formatMoney(ride.fare)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </div>
                {activity.data.totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      Page {page} of {activity.data.totalPages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        className="btn-secondary"
                        disabled={page === 1 || activity.isFetching}
                        onClick={() => setPage(page - 1)}
                      >
                        Previous
                      </button>
                      <button
                        className="btn-secondary"
                        disabled={
                          page >= activity.data.totalPages ||
                          activity.isFetching
                        }
                        onClick={() => setPage(page + 1)}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </AdminSidePanel>
  );
}
