import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useQuery } from '@tanstack/react-query';
import { getAdminRidePassengers, getDriverPerformanceRides } from '../api';
import type {
  DriverPerformanceMetric,
  DriverPerformancePeriod,
} from '../types';
import { adminQueryKeys, shouldRetryAdminQuery } from '../utils/admin-query';
import {
  formatDate,
  formatDistance,
  formatMoney,
  formatStatus,
} from '../utils/formatters';
import {
  DataPagination,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
} from './data-page-primitives';
import { DataState } from './data-state';
import { loadRideContext } from './driver-ride-context';
import { InlineNotice } from './inline-notice';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { RideRatingDetails } from './ride-audit-timeline';
import { RouteSnapshotImage } from './route-snapshot-image';
import { StatusPill } from './status-pill';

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
      {passengers.isPending
        ? 'Loading riders…'
        : !passengers.data?.passengers.length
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
                ) : (
                  person.displayName
                )}
              </p>
            ))}
    </div>
  );
}

/** The rides behind a driver's performance figures: in the activity drawer and on the driver page. */
export function DriverRideList({
  driverId,
  metric,
  period,
  title,
  canOpenRide = false,
}: {
  driverId: string;
  metric: DriverPerformanceMetric;
  period: DriverPerformancePeriod;
  title: string;
  /** Adds a link to the ride on Rides Activity. */
  canOpenRide?: boolean;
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
  const [page, setPage] = useState(1);
  // The page sits beside our sidebar, so the five columns need a wider window there than in the drawer.
  const isNarrow = useMediaQuery('(max-width: 1279px)', { noSsr: true });
  const isCompact = canOpenRide && isNarrow;
  const activity = useQuery({
    queryKey: ['driverPerformanceRides', driverId, period, metric, page],
    queryFn: ({ signal }) =>
      getDriverPerformanceRides(driverId, period, metric, page, signal),
    staleTime: 30_000,
  });
  const rides = activity.data?.rides;
  const context = useQuery({
    queryKey: [
      'driverRideContext',
      driverId,
      rides?.map((ride) => ride.rideId),
    ],
    queryFn: ({ signal }) => loadRideContext(driverId, rides ?? [], signal),
    enabled: !!rides?.length,
    staleTime: 30_000,
    retry: false,
  });
  const distanceFor = (id: string) =>
    context.data?.get(id)?.ride.actualDistanceMeters;
  const openRideLink = (id: string) => {
    // Rides Activity keeps corporate rides apart, so the link waits for the ride's context.
    const ride = canOpenRide ? context.data?.get(id)?.ride : undefined;
    return ride ? (
      <Link
        to={`/rides-activity?scope=${ride.corporateUserId ? 'corporate' : 'normal'}&period=all&search=${encodeURIComponent(id)}`}
        className="btn-secondary text-xs"
      >
        Open ride
      </Link>
    ) : null;
  };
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
        {(context.data?.get(ride.rideId)?.passengerSummary
          ?.activePassengerCount ?? 0) > 1 ? (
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

  const rideRows = (rides ?? []).map((ride) => (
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
        {openRideLink(ride.rideId)}
      </div>
      {expandedRatings.has(ride.rideId) && (
        <RideRatingDetails rideId={ride.rideId} />
      )}
    </div>
  ));
  return (
    <>
      <h3 className="admin-section-heading mb-3">
        {title}{' '}
        {activity.data ? `(${activity.data.totalCount.toLocaleString()})` : ''}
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
            mobile={rideRows}
            desktop={
              isCompact ? (
                <div className="divide-y divide-border">{rideRows}</div>
              ) : (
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
                        <StandardHeadCell
                          className="w-[96px]"
                          numeric
                        >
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
                                {openRideLink(ride.rideId)}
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
                              {ride.fare == null ? '—' : formatMoney(ride.fare)}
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
              )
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
    </>
  );
}
