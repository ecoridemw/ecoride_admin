import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { RideRatingDetails } from './ride-audit-timeline';
import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { loadRideContext } from './driver-ride-context';
import { adminQueryKeys, shouldRetryAdminQuery } from '../utils/admin-query';
import { getAdminRidePassengers, getDriverPerformance, getDriverPerformanceRides } from '../api';
import type {
  DriverPerformanceMetric,
  DriverPerformancePeriod,
} from '../types';
import { formatDistance, formatDate, formatMoney, formatStatus } from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import {
  DataPagination,
  MetricCard,
  MetricsGridFive,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
} from './data-page-primitives';
import { DataState } from './data-state';
import { InlineNotice } from './inline-notice';
import { RouteSnapshotImage } from './route-snapshot-image';
import { ResponsiveDataSurface } from './responsive-data-surface';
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

function GroupRiders({ rideId }: { rideId: string }) {
  const passengers = useQuery({
    queryKey: adminQueryKeys.rideActivity.passengers(rideId),
    queryFn: ({ signal }) => getAdminRidePassengers(rideId, signal),
    retry: shouldRetryAdminQuery,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  return (
    <div className="mt-2 space-y-1 text-xs text-muted-foreground">
      {passengers.isPending ? 'Loading riders…' : !passengers.data?.passengers.length
        ? 'Riders unavailable'
        : passengers.data.passengers.map((person, index) => (
          <p key={person.key}>
            Rider {index + 1}:{' '}
            {person.riderId ? (
              <Link
                className="text-blue-600 underline dark:text-blue-400"
                to={`/riders?riderId=${encodeURIComponent(person.riderId)}`}
              >
                {person.displayName}
              </Link>
            ) : person.displayName}
          </p>
        ))}
    </div>
  );
}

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
  const [expandedRatings, setExpandedRatings] = useState<Set<string>>(
    new Set(),
  );
  const toggleRatings = (id: string) =>
    setExpandedRatings((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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
  const rides = activity.data?.rides;
  const context = useQuery({
    queryKey: ['driverRideContext', driverId, rides?.map((ride) => ride.rideId)],
    queryFn: ({ signal }) => loadRideContext(driverId, rides ?? [], signal),
    enabled: !!rides?.length,
    staleTime: 30_000,
    retry: false,
  });
  const distanceFor = (id: string) => context.data?.get(id)?.ride.actualDistanceMeters;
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
  type ActivityRide = NonNullable<typeof activity.data>['rides'][number];
  const renderRideSummary = (
    ride: ActivityRide,
    snapshotClassName = 'h-32 w-32 rounded-md border border-border object-cover',
    snapshotPlaceholderClassName = 'h-32 w-32 rounded-md',
  ) => (
    <div className="flex items-start gap-2">
      {ride.routeSnapshotUrl ? (
        <RouteSnapshotImage
          src={ride.routeSnapshotUrl}
          className={snapshotClassName}
        />
      ) : (
        <div
          className={`flex shrink-0 items-center justify-center border border-dashed border-border bg-muted admin-text-caption ${snapshotPlaceholderClassName}`}
        >
          No map
        </div>
      )}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">
            {formatStatus(ride.rideType)}
          </span>
          <StatusPill status={ride.status} />
        </div>
        {(context.data?.get(ride.rideId)?.passengerSummary?.activePassengerCount ?? 0) > 1 ? (
          <GroupRiders rideId={ride.rideId} />
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            Rider:{' '}
            <Link
              className="text-blue-600 underline dark:text-blue-400"
              to={`/riders?riderId=${encodeURIComponent(ride.riderId)}`}
            >
              {ride.riderName || 'Unknown rider'}
            </Link>
          </p>
        )}
        {(ride.ratings ?? []).map((rating) => (
          <p
            key={rating.eventId}
            className="mt-1 text-xs text-muted-foreground"
          >
            {rating.direction === 'driver_to_rider'
              ? 'Rating given'
              : 'Rating received'}
            : {rating.rating}/5
            {rating.source === 'automatic' ? ' · Automatic' : ''}
            {rating.forgiven ? ' · Forgiven' : ''}
          </p>
        ))}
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
                  ride.cancellationReasonCode || 'Reason not recorded',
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
  );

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
            <h3 className="admin-section-heading mb-3">
              {titles[metric]}{' '}
              {activity.data
                ? `(${activity.data.totalCount.toLocaleString()})`
                : ''}
            </h3>
            {activity.isPending ? (
              <DataState
                kind="loading"
                label="Loading rides…"
              />
            ) : activity.isError ? (
              <InlineNotice
                tone="error"
                action={{
                  label: 'Retry',
                  onClick: () => void activity.refetch(),
                }}
              >
                Unable to load ride activity.
              </InlineNotice>
            ) : !activity.data.rides.length ? (
              <DataState
                kind="empty"
                title="No matching rides in this period."
              />
            ) : (
              <>
                <ResponsiveDataSurface
                  mobile={activity.data.rides.map((ride) => (
                    <div
                      key={ride.rideId}
                      className="admin-mobile-data-card space-y-3"
                    >
                      {renderRideSummary(
                        ride,
                        'h-16 w-16 border border-border object-cover',
                        'h-16 w-16',
                      )}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="admin-mobile-stat-label">Distance</p>
                          <p className="admin-mobile-stat-value font-medium">
                            {formatDistance(distanceFor(ride.rideId), 2)}
                          </p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Fare</p>
                          <p className="admin-mobile-stat-value font-medium">
                            {ride.fare == null ? '—' : formatMoney(ride.fare)}
                          </p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Requested</p>
                          <p className="admin-mobile-stat-value font-mono">
                            {formatDate(ride.requestedAt)}
                          </p>
                        </div>
                        {ride.cancelledAt && (
                          <div>
                            <p className="admin-mobile-stat-label">Cancelled</p>
                            <p className="admin-mobile-stat-value font-mono">
                              {formatDate(ride.cancelledAt)}
                            </p>
                          </div>
                        )}
                        {ride.completedAt && (
                          <div>
                            <p className="admin-mobile-stat-label">Completed</p>
                            <p className="admin-mobile-stat-value font-mono">
                              {formatDate(ride.completedAt)}
                            </p>
                          </div>
                        )}
                        {metric === 'effectiveness' && (
                          <div>
                            <p className="admin-mobile-stat-label">Driven</p>
                            <p className="admin-mobile-stat-value font-medium">
                              {ride.drivenHours.toFixed(2)} h
                            </p>
                          </div>
                        )}
                        <div className="col-span-2">
                          <p className="admin-mobile-stat-label">Route</p>
                          <p className="admin-mobile-stat-value break-words font-medium">
                            {ride.pickupLabel}
                          </p>
                          <p className="admin-mobile-stat-value break-words">
                            to {ride.destinationLabel}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className="btn-secondary text-xs"
                          aria-expanded={expandedRatings.has(ride.rideId)}
                          onClick={() => toggleRatings(ride.rideId)}
                        >
                          {expandedRatings.has(ride.rideId)
                            ? 'Hide ratings & comments'
                            : 'View ratings & comments'}
                        </button>
                        <Link
                          to={`/drivers/${encodeURIComponent(driverId)}/live-tracking?replay=5&replayRide=${encodeURIComponent(ride.rideId)}`}
                          className="btn-secondary text-xs"
                        >
                          Replay on map
                        </Link>
                      </div>
                      {expandedRatings.has(ride.rideId) && (
                        <RideRatingDetails rideId={ride.rideId} />
                      )}
                    </div>
                  ))}
                  desktop={
                    <div className="admin-table-surface overflow-x-auto rounded-md border border-border">
                      <StandardTable className="standard-data-table min-w-full table-fixed text-sm">
                        <StandardTableHead>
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
                            <StandardHeadCell className="w-[96px]" numeric>
                              Distance
                            </StandardHeadCell>
                            <StandardHeadCell
                              className="w-[102px]"
                              numeric
                            >
                              Fare
                            </StandardHeadCell>
                          </tr>
                        </StandardTableHead>
                        <tbody className="divide-y divide-border">
                          {activity.data.rides.map((ride) => (
                            <Fragment key={ride.rideId}>
                              <tr className="align-top">
                                <td className="px-4 py-4">
                                  {renderRideSummary(ride)}
                                  <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      className="btn-secondary text-xs"
                                      aria-expanded={expandedRatings.has(
                                        ride.rideId,
                                      )}
                                      onClick={() => toggleRatings(ride.rideId)}
                                    >
                                      {expandedRatings.has(ride.rideId)
                                        ? 'Hide ratings & comments'
                                        : 'View ratings & comments'}
                                    </button>
                                    <Link
                                      to={`/drivers/${encodeURIComponent(driverId)}/live-tracking?replay=5&replayRide=${encodeURIComponent(ride.rideId)}`}
                                      className="btn-secondary text-xs"
                                    >
                                      Replay on map
                                    </Link>
                                  </div>
                                </td>
                                <td
                                  className="px-4 py-4 text-xs font-mono text-muted-foreground"
                                  data-sort-type="date"
                                  data-sort-value={ride.requestedAt}
                                >
                                  <div>
                                    Requested: {formatDate(ride.requestedAt)}
                                  </div>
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
                                <td
                                  className={`px-4 py-4 ${TABLE_NUMERIC_CELL} text-xs font-medium text-foreground`}
                                  data-sort-type="number"
                                  data-sort-value={distanceFor(ride.rideId) ?? ''}
                                >
                                  {formatDistance(distanceFor(ride.rideId), 2)}
                                </td>
                                <td
                                  className={`px-4 py-4 ${TABLE_NUMERIC_CELL} text-xs font-medium text-foreground`}
                                >
                                  {ride.fare == null
                                    ? '—'
                                    : formatMoney(ride.fare)}
                                </td>
                              </tr>
                              {expandedRatings.has(ride.rideId) && (
                                <tr>
                                  <td colSpan={5}>
                                    <RideRatingDetails rideId={ride.rideId} />
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          ))}
                        </tbody>
                      </StandardTable>
                    </div>
                  }
                />
                {activity.data.totalPages > 1 && (
                  <div className="mt-4">
                    <DataPagination
                      page={page}
                      totalPages={activity.data.totalPages}
                      canPrev={page > 1 && !activity.isFetching}
                      canNext={
                        page < activity.data.totalPages && !activity.isFetching
                      }
                      onPrev={() => setPage(page - 1)}
                      onNext={() => setPage(page + 1)}
                    />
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
