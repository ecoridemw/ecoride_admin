import { useCallback, useEffect, useState } from 'react';
import { getUserFacingError } from '../../api';
import { Link, useParams } from 'react-router-dom';
import {
  DataState,
  InlineNotice,
  PageHeader,
  StatusPill,
} from '../../components';
import { CoordinateLink } from '../../components/coordinate-link';
import DriverTrackingMap from '../../components/maps/driver-tracking-map';
import { useAdminDriverTracking } from '../../hooks/use-admin-driver-tracking';
import { isValidUuid } from '../../utils/admin-driver-tracking';
import {
  // formatDate,
  formatStatus,
} from '../../utils/formatters';
// import { statusPill } from '@/components/driver-activity-drawer';

function formatLocationAge(
  timestamp: string | null | undefined,
  now: number,
): string {
  if (!timestamp) return 'Timestamp unavailable';
  const ageSeconds = Math.max(
    0,
    Math.floor((now - Date.parse(timestamp)) / 1_000),
  );
  if (!Number.isFinite(ageSeconds)) return 'Timestamp unavailable';
  if (ageSeconds < 60) return `${ageSeconds}s ago`;
  const ageMinutes = Math.floor(ageSeconds / 60);
  if (ageMinutes < 60) return `${ageMinutes}m ago`;
  return `${Math.floor(ageMinutes / 60)}h ${ageMinutes % 60}m ago`;
}

function formatDistance(distanceMeters: number | null): string {
  if (distanceMeters === null) return '—';
  return distanceMeters >= 1_000
    ? `${(distanceMeters / 1_000).toFixed(1)} km`
    : `${distanceMeters} m`;
}

function formatEta(etaSeconds: number | null): string {
  if (etaSeconds === null) return '—';
  const minutes = Math.max(1, Math.ceil(etaSeconds / 60));
  return `${minutes} min`;
}

export default function DriverLiveTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const driverId = id && isValidUuid(id) ? id : undefined;
  const tracking = useAdminDriverTracking(driverId);
  const [followDriver, setFollowDriver] = useState(true);
  const [overviewRequest, setOverviewRequest] = useState(0);
  const [now, setNow] = useState(Date.now);
  const handleManualMapInteraction = useCallback(
    () => setFollowDriver(false),
    [],
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!driverId) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Invalid driver tracking link"
          subtitle="The driver identifier in this URL is not valid."
          right={
            <Link
              to="/"
              className="btn-secondary inline-flex text-xs"
            >
              Return to dashboard
            </Link>
          }
        />
      </div>
    );
  }

  if (tracking.isLoading && !tracking.snapshot) {
    return (
      <DataState
        kind="loading"
        label="Loading privileged driver tracking…"
      />
    );
  }

  if (tracking.error && !tracking.snapshot) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Driver tracking unavailable"
          right={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/"
                className="btn-secondary text-xs"
              >
                Back to dashboard
              </Link>
              <button
                type="button"
                className="btn-primary text-xs"
                onClick={() => void tracking.resync()}
              >
                Retry
              </button>
            </div>
          }
        />
        <InlineNotice tone="error">
          {getUserFacingError(
            tracking.error,
            'Driver tracking could not be loaded. Try again.',
          )}
        </InlineNotice>
      </div>
    );
  }

  const snapshot = tracking.snapshot;
  if (!snapshot) return null;

  const lastLocationAt = snapshot.location?.timestamp;
  const activeRide = snapshot.activeRide;
  const connectionLabel = formatStatus(tracking.connectionStatus);

  return (
    <section
      className="-m-4 flex h-[calc(100dvh-4.8rem)] min-h-[640px] flex-col overflow-hidden bg-background max-sm:h-auto max-sm:min-h-0 max-sm:overflow-visible lg:-m-5"
      data-tour="page-content"
    >
      <div className="z-30 border-b border-border bg-card px-gutter pb-1 pt-3 text-card-foreground sm:px-4 lg:px-5">
        <PageHeader
          title={snapshot.driver.displayName}
          subtitle={
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <StatusPill status={snapshot.driver.operationalState}>
                {formatStatus(snapshot.driver.operationalState)}
              </StatusPill>
              <StatusPill
                tone="neutral"
                className="gap-1.5"
              >
                <span
                  className={`admin-tracking-connection-dot admin-tracking-connection-dot--${tracking.connectionStatus}`}
                  aria-hidden="true"
                />
                {connectionLabel}
              </StatusPill>
              {activeRide != null ? (
                <StatusPill tone="neutral">
                  On ride · {formatStatus(activeRide.status)}
                </StatusPill>
              ) : (
                <StatusPill status={snapshot.driver.status}>
                  {formatStatus(snapshot.driver.status)}
                </StatusPill>
              )}
            </div>
          }
          right={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/drivers/${driverId}`}
                className="btn-secondary text-xs"
              >
                Driver profile
              </Link>
              <Link
                to="/"
                className="btn-secondary text-xs"
              >
                Hotspot map
              </Link>
              <button
                type="button"
                className="btn-green text-xs"
                disabled={!activeRide && !snapshot.location}
                onClick={() => {
                  setFollowDriver(false);
                  setOverviewRequest((value) => value + 1);
                }}
              >
                {activeRide?.routePolyline ? 'Show route' : 'Trip locations'}
              </button>
              <button
                type="button"
                className={
                  followDriver
                    ? 'btn-primary text-xs'
                    : 'btn-secondary text-xs'
                }
                aria-pressed={followDriver}
                onClick={() => setFollowDriver((current) => !current)}
              >
                {followDriver ? 'Following driver' : 'Follow driver'}
              </button>
              <button
                type="button"
                className="btn-secondary text-xs"
                disabled={tracking.isRefetching}
                onClick={() => void tracking.resync()}
              >
                {tracking.isRefetching ? 'Resyncing…' : 'Resync'}
              </button>
            </div>
          }
        />
      </div>

      <div className="relative min-h-0 flex-1 max-sm:flex-none">
        <div
          id="driver-live-tracking-map"
          className="absolute inset-0 max-sm:relative max-sm:inset-auto max-sm:h-[50dvh] max-sm:min-h-64"
          data-tour="page-data"
        >
          <DriverTrackingMap
            snapshot={snapshot}
            breadcrumbs={tracking.breadcrumbs}
            followDriver={followDriver}
            overviewRequest={overviewRequest}
            onManualMapInteraction={handleManualMapInteraction}
          />
        </div>

        <aside
          id="driver-live-tracking-state"
          className="absolute right-0 top-0 z-[1000] max-h-[calc(100%-1.5rem)] w-[min(360px,100%)] overflow-y-auto border-b border-l border-border bg-card p-4 text-card-foreground max-sm:static max-sm:max-h-none max-sm:w-auto max-sm:overflow-visible max-sm:border-0 max-sm:border-t max-sm:px-gutter"
        >
          {/* <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Current state
              </p>
              <p className="text-sm font-medium text-foreground">
                {formatStatus(
                  snapshot.driver.operationalState,
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                Driver status:{' '}
                <span className={getOnlineStatusBadge(formatStatus(snapshot.driver.status))}>
                  {formatStatus(snapshot.driver.status)}
                </span>
              </p>
            </div>
            <span className="rounded-md border border-border bg-muted px-2 py-1 text-xs text-foreground">
              {snapshot.location
                ? formatStatus(snapshot.location.source)
                : 'No fix'}
            </span>
          </div> */}

          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <dt className="text-muted-foreground">Last location</dt>
              <dd className="mt-1 font-medium text-foreground">
                <CoordinateLink
                  latitude={snapshot.location?.latitude}
                  longitude={snapshot.location?.longitude}
                />
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Reported at</dt>
              <dd className="mt-1 font-medium text-foreground">
                {formatLocationAge(lastLocationAt, now)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Speed</dt>
              <dd className="mt-1 font-medium text-foreground">
                {snapshot.location?.speed === null ||
                snapshot.location?.speed === undefined
                  ? '—'
                  : `${(snapshot.location.speed * 3.6).toFixed(1)} km/hr`}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Heading</dt>
              <dd className="mt-1 font-medium text-foreground">
                {snapshot.location?.heading === null ||
                snapshot.location?.heading === undefined
                  ? '—'
                  : `${Math.round(snapshot.location.heading)}°`}
              </dd>
            </div>
          </dl>

          {!snapshot.location && (
            <InlineNotice
              tone="info"
              className="mt-4"
            >
              This driver has no valid location fix yet. The map will update
              when the driver app reports one.
            </InlineNotice>
          )}

          {activeRide ? (
            <div className="mt-4 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Active ride
                  </p>
                  <p className="mt-1 font-medium text-foreground max-sm:text-xs">
                    {formatStatus(activeRide.status)}
                  </p>
                </div>
                <Link
                  to={`/rides-activity?search=${encodeURIComponent(activeRide.rideId)}`}
                  className="btn-secondary text-xs"
                >
                  Audit ride
                </Link>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="col-span-2">
                  <dt className="text-muted-foreground">Ride ID</dt>
                  <dd className="mt-1 break-all font-mono text-foreground">
                    {activeRide.rideId}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Ride type</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {formatStatus(activeRide.rideType)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Route phase</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {formatStatus(activeRide.routePhase)}
                  </dd>
                  <dd className="mt-1 text-xs text-muted-foreground">
                    {!activeRide.routePolyline
                      ? 'Route unavailable'
                      : activeRide.routeSource === 'booked'
                        ? 'Booked route'
                        : 'Current route'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">ETA</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {activeRide.etaSource === 'booked'
                      ? `${formatEta(activeRide.etaSeconds)} (booked trip)`
                      : formatEta(activeRide.etaSeconds)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Distance</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {formatDistance(activeRide.distanceMeters)}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 space-y-2 text-xs">
                <div>
                  <p className="text-muted-foreground">Pickup</p>
                  <p className="font-medium text-foreground">
                    {activeRide.pickupLabel}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Destination</p>
                  <p className="font-medium text-foreground">
                    {activeRide.destinationLabel}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">
              No active ride. Location updates follow the driver app’s off-ride
              reporting cadence.
            </p>
          )}

          {tracking.subscriptionError && (
            <InlineNotice
              tone="error"
              className="mt-4"
            >
              {tracking.subscriptionError}
            </InlineNotice>
          )}
          {tracking.ignoredEventCount > 0 && (
            <p
              className="mt-3 text-xs text-muted-foreground"
              role="status"
            >
              Ignored {tracking.ignoredEventCount} invalid, duplicate, or
              out-of-order tracking event
              {tracking.ignoredEventCount === 1 ? '' : 's'}.
            </p>
          )}
        </aside>

        <p
          className="sr-only"
          aria-live="polite"
        >
          Connection {connectionLabel}. Driver{' '}
          {formatStatus(snapshot.driver.operationalState)}.
          {activeRide
            ? ` Active ride ${formatStatus(activeRide.status)}.`
            : ' No active ride.'}
        </p>
      </div>
    </section>
  );
}
