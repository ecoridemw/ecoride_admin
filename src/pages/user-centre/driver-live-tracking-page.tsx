import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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
  if (!Number.isFinite(ageSeconds))
    return 'Timestamp unavailable';
  if (ageSeconds < 60) return `${ageSeconds}s ago`;
  const ageMinutes = Math.floor(ageSeconds / 60);
  if (ageMinutes < 60) return `${ageMinutes}m ago`;
  return `${Math.floor(ageMinutes / 60)}h ${ageMinutes % 60}m ago`;
}

function formatDistance(
  distanceMeters: number | null,
): string {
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

function getOnlineStatusBadge(status: string | undefined) {
  return status === 'Online'
    ? 'badge badge-green'
    : 'badge badge-red';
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
    const timer = window.setInterval(
      () => setNow(Date.now()),
      15_000,
    );
    return () => window.clearInterval(timer);
  }, []);

  if (!driverId) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 text-card-foreground">
        <h1 className="text-lg font-semibold text-foreground">
          Invalid driver tracking link
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The driver identifier in this URL is not valid.
        </p>
        <Link
          to="/"
          className="btn-secondary mt-4 inline-flex text-xs"
        >
          Return to dashboard
        </Link>
      </section>
    );
  }

  if (tracking.isLoading && !tracking.snapshot) {
    return (
      <section className="grid h-[calc(100dvh-7rem)] min-h-[560px] place-items-center bg-background">
        <div
          className="text-center"
          role="status"
        >
          <span
            className="spinner h-7 w-7 border-2 text-foreground"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm text-muted-foreground">
            Loading privileged driver tracking…
          </p>
        </div>
      </section>
    );
  }

  if (tracking.error && !tracking.snapshot) {
    return (
      <section className="grid h-[calc(100dvh-7rem)] min-h-[560px] place-items-center bg-background">
        <div className="max-w-md rounded-xl border border-destructive/20 bg-card p-6 text-center">
          <h1 className="text-lg font-semibold text-foreground">
            Driver tracking unavailable
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {tracking.error.message}
          </p>
          <div className="mt-4 flex justify-center gap-2">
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
        </div>
      </section>
    );
  }

  const snapshot = tracking.snapshot;
  if (!snapshot) return null;

  const lastLocationAt = snapshot.location?.timestamp;
  const activeRide = snapshot.activeRide;
  const connectionLabel = formatStatus(
    tracking.connectionStatus,
  );

  return (
    <section
      className="-m-4 flex h-[calc(100dvh-4.8rem)] min-h-[640px] flex-col overflow-hidden bg-background lg:-m-5"
      data-tour="page-content"
    >
      <header
        className="z-30 flex flex-col gap-2 border-b border-border bg-card px-4 py-3 text-card-foreground lg:flex-row lg:items-center lg:justify-between lg:px-5"
        data-tour="page-header"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link
              to="/"
              className="font-medium text-foreground hover:underline"
            >
              Hotspot map
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              to={`/drivers/${driverId}`}
              className="font-medium text-foreground hover:underline"
            >
              Driver profile
            </Link>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="truncate text-lg font-semibold text-foreground">
              {snapshot.driver.displayName}
            </h1>
            <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
              {formatStatus(
                snapshot.driver.operationalState,
              )}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2 py-0.5 text-xs text-foreground">
              <span
                className={`admin-tracking-connection-dot admin-tracking-connection-dot--${tracking.connectionStatus}`}
                aria-hidden="true"
              />
              {connectionLabel}
            </span>
            {activeRide != null ? (
              <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                On ride · {formatStatus(activeRide.status)}
              </span>
            ) : (
              <span
                className={getOnlineStatusBadge(
                  formatStatus(snapshot.driver.status),
                )}
              >
                {formatStatus(snapshot.driver.status)}
              </span>
            )}
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          data-tour="page-primary-action"
        >
          <button
            type="button"
            className="btn-green text-xs"
            disabled={!activeRide && !snapshot.location}
            onClick={() => {
              setFollowDriver(false);
              setOverviewRequest((value) => value + 1);
            }}
          >
            {activeRide?.routePolyline
              ? 'Show route'
              : 'Trip locations'}
          </button>
          <button
            type="button"
            className={
              followDriver
                ? 'btn-primary text-xs'
                : 'btn-secondary text-xs'
            }
            aria-pressed={followDriver}
            onClick={() =>
              setFollowDriver((current) => !current)
            }
          >
            {followDriver
              ? 'Following driver'
              : 'Follow driver'}
          </button>
          <button
            type="button"
            className="btn-secondary text-xs"
            disabled={tracking.isRefetching}
            onClick={() => void tracking.resync()}
          >
            {tracking.isRefetching
              ? 'Resyncing…'
              : 'Resync'}
          </button>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          id="driver-live-tracking-map"
          className="absolute inset-0"
          data-tour="page-data"
        >
          <DriverTrackingMap
            snapshot={snapshot}
            breadcrumbs={tracking.breadcrumbs}
            followDriver={followDriver}
            overviewRequest={overviewRequest}
            onManualMapInteraction={
              handleManualMapInteraction
            }
          />
        </div>

        <aside
          id="driver-live-tracking-state"
          className="absolute right-5 top-5 z-[1000] max-h-[calc(100%-1.5rem)] w-[min(360px,calc(100%-1.5rem))] overflow-y-auto rounded-xl border border-border bg-card/95 p-4 text-card-foreground shadow-xl backdrop-blur-sm"
        >
          {/* <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                Current state
              </p>
              <p className="text-sm font-semibold text-foreground">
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
              <dt className="text-muted-foreground">
                Last location
              </dt>
              <dd className="mt-1 font-medium text-foreground">
                <CoordinateLink
                  latitude={snapshot.location?.latitude}
                  longitude={snapshot.location?.longitude}
                />
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Reported at
              </dt>
              <dd className="mt-1 font-medium text-foreground">
                {formatLocationAge(lastLocationAt, now)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Speed
              </dt>
              <dd className="mt-1 font-medium text-foreground">
                {snapshot.location?.speed === null ||
                snapshot.location?.speed === undefined
                  ? '—'
                  : `${(snapshot.location.speed * 3.6).toFixed(1)} km/hr`}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                Heading
              </dt>
              <dd className="mt-1 font-medium text-foreground">
                {snapshot.location?.heading === null ||
                snapshot.location?.heading === undefined
                  ? '—'
                  : `${Math.round(snapshot.location.heading)}°`}
              </dd>
            </div>
          </dl>

          {!snapshot.location && (
            <p
              className="mt-4 rounded-md border border-border bg-muted p-3 text-xs text-muted-foreground"
              role="status"
            >
              This driver has no valid location fix yet. The
              map will update when the driver app reports
              one.
            </p>
          )}

          {activeRide ? (
            <div className="mt-4 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Active ride
                  </p>
                  <p className="mt-1 font-medium text-foreground">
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
                  <dt className="text-muted-foreground">
                    Ride ID
                  </dt>
                  <dd className="mt-1 break-all font-mono text-foreground">
                    {activeRide.rideId}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Ride type
                  </dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {formatStatus(activeRide.rideType)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Route phase
                  </dt>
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
                  <dt className="text-muted-foreground">
                    ETA
                  </dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {activeRide.etaSource === 'booked'
                      ? `${formatEta(activeRide.etaSeconds)} (booked trip)`
                      : formatEta(activeRide.etaSeconds)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    Distance
                  </dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {formatDistance(
                      activeRide.distanceMeters,
                    )}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 space-y-2 text-xs">
                <div>
                  <p className="text-muted-foreground">
                    Pickup
                  </p>
                  <p className="font-medium text-foreground">
                    {activeRide.pickupLabel}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">
                    Destination
                  </p>
                  <p className="font-medium text-foreground">
                    {activeRide.destinationLabel}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">
              No active ride. Location updates follow the
              driver app’s off-ride reporting cadence.
            </p>
          )}

          {tracking.subscriptionError && (
            <p
              className="mt-4 rounded-md border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive"
              role="alert"
            >
              {tracking.subscriptionError}
            </p>
          )}
          {tracking.ignoredEventCount > 0 && (
            <p
              className="mt-3 text-xs text-muted-foreground"
              role="status"
            >
              Ignored {tracking.ignoredEventCount} invalid,
              duplicate, or out-of-order tracking event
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
