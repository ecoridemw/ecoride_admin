import { Fragment, useState } from 'react';
import type { AdminRideRating } from '../types';
import { useAuth } from '../context/auth-context';
import { hasAdminTier } from '../utils/admin-access';
import { RatingForgivenessDialog } from './rating-forgiveness-dialog';
import { AdminUserDetailsDialog } from './admin-user-details-dialog';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { getRideAuditHistory, type AdminRideAuditEntry } from '../api';
import { formatDate } from '../utils/formatters';
import {
  StandardTable,
  StandardTableHead,
  StandardHeadCell,
  TableSurface,
} from './data-page-primitives';
import { StatusPill } from './status-pill';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { setSelectedRiderId } from '../utils/common-functions';
import { CoordinateLink } from './coordinate-link';
import {
  AUTOMATIC_TRIP_ATTEMPT_EVENT,
  findRideAuditDescriptionCoordinates,
  formatAutomaticTripAttemptLabel,
  formatRideAuditDescription,
  getAutomaticTripAttemptReason,
  getRideAuditEntryLocation,
  getRideAuditStatus,
  parseAutomaticTripAttemptDetails,
} from '../utils/ride-audit-labels';
import { getRideStatusPresentation } from '../utils/ride-status';

const stageLabels: Record<string, string> = {
  dropoff: 'Drop-off',
  scheduled: 'Scheduled pickup',
  admin_reassign: 'Reassignment',
  admin_redispatch: 'Re-dispatch',
  ride_dispatch_retry: 'Dispatch retry',
  auto_match_ttl_exceeded: 'Dispatch expired',
  ride_rated: 'Ride rated',
  rider_rating_forgiven: 'Forgiven rider rating',
  rating_forgiveness_applied: 'Rating forgiveness',
  low_rider_rating_review_pending: 'Rating review flagged',
  low_rider_rating_email_sent: 'Review email sent',
  rider_rated_by_driver: 'Rider rated by driver',
  driver_auto_rated: 'Automatic driver rating',
  ride_ended_early: 'Ended early',
  early_end_penalty_applied: 'Automatic early-end penalty',
  driver_cancellation_penalty_applied: 'Driver cancellation penalty',
  rider_cancellation_penalty_applied: 'Rider cancellation penalty',
  waiting_fee_applied: 'Waiting fee charged',
  waiting_fee_forgiven: 'Waiting fee forgiven',
  cash_collected: 'Cash collected',
  cash_recorded: 'Cash recorded',
  payment_initiated: 'Payment requested',
  payment_collected: 'Payment collected',
  payment_outcome: 'Payment outcome',
  wallet_payment: 'Wallet payment',
  wallet_overdrive_payment: 'Overdrive wallet payment',
  wallet_credit: 'Wallet credit',
  wallet_debit: 'Wallet debit',
  wallet_refund: 'Wallet refund',
  wallet_reversal: 'Wallet reversal',
  wallet_released: 'Wallet reservation released',
  wallet_settled: 'Wallet reservation settled',
  fare_debt: 'Unpaid fare recorded',
  outstanding_fare_settled: 'Prior fare settled',
  overdrive_detected: 'Overdrive detected',
  overdrive_selection: 'Overdrive payment selected',
  overdrive_resolution: 'Overdrive settlement',
  fare_recovery_selection: 'Payment retry selected',
  refund_requested: 'Refund requested',
  refund_completed: 'Refund completed',
  refund_outcome: 'Refund outcome',
  corporate_invoiced: 'Corporate ride invoiced',
  corporate_payment_recorded: 'Invoice payment recorded',
  corporate_payment_outcome: 'Invoice payment outcome',
};
function stageLabel(entry: AdminRideAuditEntry): string {
  if (entry.eventType === AUTOMATIC_TRIP_ATTEMPT_EVENT) {
    return formatAutomaticTripAttemptLabel(
      parseAutomaticTripAttemptDetails(entry.details),
    );
  }
  return Object.prototype.hasOwnProperty.call(stageLabels, entry.eventType)
    ? stageLabels[entry.eventType]
    : getRideStatusPresentation(entry.eventType).label;
}

function AuditStage({ entry }: { entry: AdminRideAuditEntry }) {
  const status = getRideAuditStatus(entry.eventType);
  if (!status) return stageLabel(entry);
  const { label, tone } = getRideStatusPresentation(status);
  return <StatusPill tone={tone}>{label}</StatusPill>;
}
/** Reason and location of an automatic-trip attempt, after its description. */
function AutomaticTripAttemptExtras({
  entry,
  inlineCoordinates,
}: {
  entry: AdminRideAuditEntry;
  inlineCoordinates: ReturnType<typeof findRideAuditDescriptionCoordinates>;
}) {
  if (entry.eventType !== AUTOMATIC_TRIP_ATTEMPT_EVENT) return null;
  const reason = getAutomaticTripAttemptReason(
    parseAutomaticTripAttemptDetails(entry.details),
  );
  const location = getRideAuditEntryLocation(entry);
  const alreadyLinked =
    location &&
    inlineCoordinates.some(
      (coordinate) =>
        coordinate.latitude === location.latitude &&
        coordinate.longitude === location.longitude,
    );
  return (
    <>
      {reason ? <> Reason: {reason}.</> : null}
      {location && !alreadyLinked ? (
        <>
          {' '}
          <span className="font-mono">
            <CoordinateLink
              latitude={location.latitude}
              longitude={location.longitude}
            />
          </span>
        </>
      ) : null}
    </>
  );
}
const actorLink =
  'font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300';
function Description({ entry }: { entry: AdminRideAuditEntry }) {
  const description = formatRideAuditDescription(entry);
  const name =
    entry.relatedDriverName ?? (entry.driverId ? entry.actorName : undefined);
  const id = entry.relatedDriverId ?? entry.driverId;
  const driverStart = name && id ? description.indexOf(name) : -1;
  const driverEnd = driverStart + (name?.length ?? 0);
  const coordinates = findRideAuditDescriptionCoordinates(
    description,
    getRideAuditEntryLocation(entry),
  ).filter(
    ({ start, end }) => driverStart < 0 || end <= driverStart || start >= driverEnd,
  );
  const links = coordinates.map(({ start, end, latitude, longitude }) => ({
    start,
    end,
    content: (
      <span className="font-mono">
        <CoordinateLink latitude={latitude} longitude={longitude} />
      </span>
    ),
  }));
  if (name && id && driverStart >= 0) {
    links.push({
      start: driverStart,
      end: driverEnd,
      content: (
        <Link className={actorLink} to={`/drivers/${id}`}>
          {name}
        </Link>
      ),
    });
    links.sort((a, b) => a.start - b.start);
  }
  return (
    <>
      {links.map(({ start, content }, index) => (
        <Fragment key={start}>
          {description.slice(links[index - 1]?.end ?? 0, start)}
          {content}
        </Fragment>
      ))}
      {description.slice(links[links.length - 1]?.end ?? 0)}
      <AutomaticTripAttemptExtras
        entry={entry}
        inlineCoordinates={coordinates}
      />
    </>
  );
}
export function RideAuditTimeline({
  rideId,
  onAdminSelected,
  showRatings = false,
}: {
  rideId: string;
  onAdminSelected: (id: string) => void;
  showRatings?: boolean;
}) {
  const { user } = useAuth();
  const [forgiving, setForgiving] = useState<AdminRideRating>();
  const query = useQuery({
    queryKey: ['rideAuditHistory', rideId],
    queryFn: ({ signal }) => getRideAuditHistory(rideId, signal),
    refetchInterval: 30_000,
  });

  const [searchParams, setSearchParams] = useSearchParams();

  const handleSelectRider = (id: string | null) => {
    setSelectedRiderId({
      searchParams,
      setSearchParams,
      riderId: id,
    });
  };

  const renderActor = (entry: AdminRideAuditEntry) => (
    <>
      {entry.actorType === 'admin' && entry.actorId ? (
        <button
          type="button"
          className={actorLink}
          onClick={() => onAdminSelected(entry.actorId!)}
        >
          {entry.actorName || 'Admin account'}
        </button>
      ) : entry.driverId ? (
        <Link
          className={actorLink}
          to={`/drivers/${entry.driverId}`}
        >
          {entry.actorName || 'Driver'}
        </Link>
      ) : entry.actorId && entry.actorType !== 'system' ? (
        <button
          type="button"
          className="text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          onClick={(event) => {
            event.stopPropagation();
            handleSelectRider(entry.actorId ?? null);
          }}
        >
          {entry.actorName || entry.actorType || '—'}
          {/* {ride.riderName || 'Unknown rider'} */}
        </button>
      ) : (
        <span>
          {entry.actorType === 'system'
            ? 'System'
            : entry.actorName || entry.actorType || '—'}
        </span>
      )}
    </>
  );

  return (
    <div className="space-y-2">
      {forgiving && (
        <RatingForgivenessDialog
          rating={forgiving}
          onClose={() => setForgiving(undefined)}
        />
      )}
      {showRatings && query.data && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground max-sm:text-xs max-sm:border-b max-sm:border-border max-sm:pb-2">
            Ride Ratings
          </p>
          {query.data.ratings === undefined ? (
            <p className="text-xs text-muted-foreground">
              Rating summaries are unavailable.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {(['rider_to_driver', 'driver_to_rider'] as const).map(
                (direction) => {
                  const ratings =
                    query.data.ratings?.filter(
                      (rating) => rating.direction === direction,
                    ) ?? [];
                  return (
                    <div
                      key={direction}
                      className="text-xs"
                    >
                      <p className="text-xs text-muted-foreground mb-1">
                        {direction === 'rider_to_driver'
                          ? 'Driver rating (from rider / system)'
                          : 'Rider rating (from driver)'}
                      </p>
                      {ratings.length === 0 ? (
                        <p className="font-medium text-foreground">—</p>
                      ) : (
                        ratings.map((rating) => (
                          <div
                            key={rating.eventId}
                            className="inline-flex items-center break-words text-xs text-foreground gap-2 max-sm:flex max-sm:flex-wrap"
                          >
                            <span className="text-foreground">
                              {rating.rating}/5
                              {rating.source === 'automatic'
                                ? ' · Automatic'
                                : ''}
                              {rating.forgiven ? ' · Forgiven' : ''}
                              {rating.targetName
                                ? ` · ${rating.targetName}`
                                : ''}
                            </span>
                            <span className="text-muted-foreground">
                              {formatDate(rating.occurredAt)}
                            </span>
                            {rating.comment && (
                              <p className="whitespace-pre-wrap break-words text-muted-foreground">
                                {rating.comment}
                              </p>
                            )}
                            {rating.reasons && (
                              <p className="break-words text-muted-foreground">
                                Reasons: {rating.reasons}
                              </p>
                            )}
                            {rating.reviewRequired && (
                              <p className="text-muted-foreground">
                                Flagged for follow-up
                              </p>
                            )}
                            {rating.source === 'driver' &&
                              rating.rating < 4 &&
                              !rating.forgiven &&
                              hasAdminTier(user, 'super_admin') && (
                                <button
                                  type="button"
                                  className="btn-green text-xs"
                                  onClick={() => setForgiving(rating)}
                                >
                                  Forgive rating
                                </button>
                              )}
                          </div>
                        ))
                      )}
                    </div>
                  );
                },
              )}
            </div>
          )}
        </div>
      )}
      <p className="text-sm font-medium text-foreground pt-2 max-sm:text-xs max-sm:border-b max-sm:border-border max-sm:pb-2">
        Ride Audit Timeline
      </p>
      {query.isLoading && (
        <p className="text-xs text-muted-foreground">Loading ride history…</p>
      )}
      {query.isError && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 max-sm:!rounded-none max-sm:bg-transparent max-sm:px-0 max-sm:text-xs"
        >
          Ride history is unavailable.{' '}
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() => void query.refetch()}
          >
            Retry
          </button>
        </p>
      )}
      {query.data && (
        <ResponsiveDataSurface
          mobile={query.data.timeline.map((entry) => (
            <div
              key={entry.id}
              className="admin-mobile-data-card"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="admin-text-body font-medium">
                  <AuditStage entry={entry} />
                </p>
                <p className="admin-mobile-stat-value shrink-0 font-mono">
                  {formatDate(entry.occurredAt)}
                </p>
              </div>
              <p className="admin-text-caption mt-1">
                By:{' '}
                <span className="text-foreground">{renderActor(entry)}</span>
              </p>
              <p className="admin-text-caption mt-1 break-words">
                <Description entry={entry} />
              </p>
            </div>
          ))}
          desktop={
            <TableSurface>
              <StandardTable className="w-full min-w-[720px] text-xs">
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell>Date / Time</StandardHeadCell>
                    <StandardHeadCell>Stage / Action</StandardHeadCell>
                    <StandardHeadCell>By</StandardHeadCell>
                    <StandardHeadCell>Description</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {query.data.timeline.map((entry) => (
                    <tr key={entry.id}>
                      <td
                        className="px-4 py-2 font-mono"
                        data-sort-type="date"
                        data-sort-value={entry.occurredAt}
                      >
                        {formatDate(entry.occurredAt)}
                      </td>
                      <td className="px-4 py-2">
                        <AuditStage entry={entry} />
                      </td>
                      <td className="px-4 py-2">{renderActor(entry)}</td>
                      <td className="px-4 py-2 text-muted-foreground">
                        <Description entry={entry} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
      )}
    </div>
  );
}

export function RideRatingDetails({ rideId }: { rideId: string }) {
  const [adminId, setAdminId] = useState<string>();
  return (
    <div className="space-y-4 bg-background/80 p-4 max-sm:px-0">
      <RideAuditTimeline
        rideId={rideId}
        onAdminSelected={setAdminId}
        showRatings
      />
      {adminId && (
        <AdminUserDetailsDialog
          userId={adminId}
          onClose={() => setAdminId(undefined)}
        />
      )}
    </div>
  );
}
