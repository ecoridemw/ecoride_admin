import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAdminDriverRideMovements, getUserFacingError } from '../../api';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  DataState,
  InlineNotice,
  PageHeader,
  StatusPill,
} from '../../components';
import { CoordinateLink } from '../../components/coordinate-link';
import DriverTrackingMap, {
  type DriverTrackingReplayState,
} from '../../components/maps/driver-tracking-map';
import { useAdminDriverTracking } from '../../hooks/use-admin-driver-tracking';
import {
  isValidUuid,
  trackingFixState,
  trackingSourceLabel,
} from '../../utils/admin-driver-tracking';
import { adminQueryKeys, shouldRetryAdminQuery } from '../../utils/admin-query';
import {
  REPLAY_LIMIT_OPTIONS,
  REPLAY_PLAYBACK_SPEEDS,
  buildRideReplayTimeline,
  formatReplaySpeed,
  formatReplayTimestamp,
  splitTravelledFrames,
  type ReplayPlaybackSpeed,
} from '../../utils/driver-movement-replay';
import { formatDate, formatStatus } from '../../utils/formatters';
import {
  PHASE_ROUTE_COLORS,
  formatRoutePhaseDistance,
} from '../../utils/ride-route-snapshot';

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
  const [searchParams, setSearchParams] = useSearchParams();
  const driverId = id && isValidUuid(id) ? id : undefined;
  const tracking = useAdminDriverTracking(driverId);
  const [followDriver, setFollowDriver] = useState(true);
  const [overviewRequest, setOverviewRequest] = useState(0);
  const [now, setNow] = useState(Date.now);

  const initialReplayParam = searchParams.get('replay');
  const initialReplayRideParam = searchParams.get('replayRide');
  const parsedInitialLimit = Number(initialReplayParam);
  const [isReplayMode, setIsReplayMode] = useState(
    initialReplayParam !== null || initialReplayRideParam !== null,
  );
  const [replayLimit, setReplayLimit] = useState<number>(
    Number.isInteger(parsedInitialLimit) &&
      parsedInitialLimit >= 1 &&
      parsedInitialLimit <= 50
      ? parsedInitialLimit
      : 5,
  );
  const [selectedReplayRideId, setSelectedReplayRideId] = useState<
    string | null
  >(initialReplayRideParam || null);
  const [replayFitRequest, setReplayFitRequest] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<ReplayPlaybackSpeed>(1);
  const [frameIndex, setFrameIndex] = useState(0);

  const handleManualMapInteraction = useCallback(
    () => setFollowDriver(false),
    [],
  );

  const movementsQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.drivers.trackingSnapshot(driverId),
      'rideMovements',
      replayLimit,
    ],
    queryFn: ({ signal }) =>
      getAdminDriverRideMovements(driverId ?? '', replayLimit, signal),
    enabled: Boolean(driverId) && isReplayMode,
    staleTime: 60_000,
    retry: shouldRetryAdminQuery,
    refetchOnWindowFocus: false,
  });

  const replayRides = movementsQuery.data?.rides ?? [];
  const effectiveSelectedRideId = useMemo(() => {
    if (!selectedReplayRideId) return null;
    return replayRides.some((ride) => ride.rideId === selectedReplayRideId)
      ? selectedReplayRideId
      : null;
  }, [replayRides, selectedReplayRideId]);

  const selectedReplayRide = useMemo(
    () =>
      effectiveSelectedRideId
        ? replayRides.find((ride) => ride.rideId === effectiveSelectedRideId) ??
          null
        : null,
    [effectiveSelectedRideId, replayRides],
  );

  const selectedTimeline = useMemo(
    () => (selectedReplayRide ? buildRideReplayTimeline(selectedReplayRide) : null),
    [selectedReplayRide],
  );
  const totalFrames = selectedTimeline?.frames.length ?? 0;
  const clampedFrameIndex =
    totalFrames > 0 ? Math.min(Math.max(0, frameIndex), totalFrames - 1) : 0;

  const { approachTravelled, inProgressTravelled, activeFrame } = useMemo(
    () =>
      selectedTimeline
        ? splitTravelledFrames(selectedTimeline.frames, clampedFrameIndex)
        : { approachTravelled: [], inProgressTravelled: [], activeFrame: null },
    [clampedFrameIndex, selectedTimeline],
  );

  useEffect(() => {
    if (!isReplayMode || !isPlaying || totalFrames <= 1) return undefined;
    const stepMs = Math.max(60, Math.round(600 / playbackSpeed));
    const timer = window.setInterval(() => {
      setFrameIndex((current) => {
        if (current + 1 >= totalFrames) {
          setIsPlaying(false);
          return totalFrames - 1;
        }
        return current + 1;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, isReplayMode, playbackSpeed, totalFrames]);

  const selectReplayRide = useCallback(
    (rideId: string | null) => {
      setSelectedReplayRideId(rideId);
      setIsPlaying(false);
      setFrameIndex(0);
      setReplayFitRequest((value) => value + 1);
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set('replay', String(replayLimit));
          if (rideId) next.set('replayRide', rideId);
          else next.delete('replayRide');
          return next;
        },
        { replace: true },
      );
    },
    [replayLimit, setSearchParams],
  );

  const toggleReplayMode = useCallback(() => {
    setIsReplayMode((current) => {
      const nextMode = !current;
      setIsPlaying(false);
      setFrameIndex(0);
      if (nextMode) {
        setFollowDriver(false);
        setReplayFitRequest((value) => value + 1);
        setSearchParams(
          (params) => {
            const next = new URLSearchParams(params);
            next.set('replay', String(replayLimit));
            return next;
          },
          { replace: true },
        );
      } else {
        setSearchParams(
          (params) => {
            const next = new URLSearchParams(params);
            next.delete('replay');
            next.delete('replayRide');
            return next;
          },
          { replace: true },
        );
      }
      return nextMode;
    });
  }, [replayLimit, setSearchParams]);

  const replayState: DriverTrackingReplayState | null = useMemo(() => {
    if (!isReplayMode) return null;
    return {
      rides: replayRides,
      selectedRideId: effectiveSelectedRideId,
      currentFrame: activeFrame,
      approachTravelled,
      inProgressTravelled,
      fitRequest: replayFitRequest,
      onSelectRide: selectReplayRide,
    };
  }, [
    activeFrame,
    approachTravelled,
    effectiveSelectedRideId,
    inProgressTravelled,
    isReplayMode,
    replayFitRequest,
    replayRides,
    selectReplayRide,
  ]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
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
  const connectionLabel = tracking.connectionStatus === 'live'
    ? 'Connected'
    : formatStatus(tracking.connectionStatus);
  const fix = trackingFixState(snapshot.location, now);
  const gpsLabel = {
    missing: 'No GPS fix',
    unknown: 'GPS age unknown',
    stale: 'GPS stale',
    recorded: 'Recorded GPS',
    recent: 'Recent GPS',
  }[fix];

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
              <StatusPill tone={fix === 'recent' ? 'success' : fix === 'recorded' ? 'info' : 'warning'}>
                {gpsLabel}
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
                className={
                  isReplayMode ? 'btn-primary text-xs' : 'btn-secondary text-xs'
                }
                aria-pressed={isReplayMode}
                onClick={toggleReplayMode}
              >
                {isReplayMode ? 'Exit replay' : 'Replay rides'}
              </button>
              {!isReplayMode && (
                <>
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
                </>
              )}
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
            replay={replayState}
          />
        </div>

        <aside
          id="driver-live-tracking-state"
          className="absolute right-0 top-0 z-[1000] max-h-[calc(100%-1.5rem)] w-[min(360px,100%)] overflow-y-auto border-b border-l border-border bg-card p-4 text-card-foreground max-sm:static max-sm:max-h-none max-sm:w-auto max-sm:overflow-visible max-sm:border-0 max-sm:border-t max-sm:px-gutter"
        >
          {isReplayMode ? (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium uppercase tracking-wide text-muted-foreground">
                    Movement replay
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    Last {replayLimit} rides
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {REPLAY_LIMIT_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={
                        replayLimit === option
                          ? 'btn-primary px-2 py-1 text-xs'
                          : 'btn-secondary px-2 py-1 text-xs'
                      }
                      aria-pressed={replayLimit === option}
                      onClick={() => {
                        setReplayLimit(option);
                        setIsPlaying(false);
                        setFrameIndex(0);
                        setReplayFitRequest((value) => value + 1);
                        setSearchParams(
                          (params) => {
                            const next = new URLSearchParams(params);
                            next.set('replay', String(option));
                            return next;
                          },
                          { replace: true },
                        );
                      }}
                    >
                      {option}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-xs"
                    disabled={replayRides.length === 0}
                    onClick={() => setReplayFitRequest((value) => value + 1)}
                  >
                    Fit view
                  </button>
                </div>
              </div>

              {movementsQuery.isPending ? (
                <DataState
                  kind="loading"
                  label="Loading ride movements…"
                />
              ) : movementsQuery.isError ? (
                <InlineNotice
                  tone="error"
                  action={{
                    label: 'Retry',
                    onClick: () => void movementsQuery.refetch(),
                  }}
                >
                  {getUserFacingError(
                    movementsQuery.error,
                    'Unable to load ride movements.',
                  )}
                </InlineNotice>
              ) : replayRides.length === 0 ? (
                <DataState
                  kind="empty"
                  title="No ride movements recorded for this driver."
                />
              ) : (
                <>
                  <div className="max-h-52 divide-y divide-border overflow-y-auto border-y border-border">
                    <button
                      type="button"
                      className={`flex w-full items-center justify-between gap-2 px-1 py-2 text-left ${
                        effectiveSelectedRideId === null
                          ? 'bg-muted/60 font-medium text-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                      aria-pressed={effectiveSelectedRideId === null}
                      onClick={() => selectReplayRide(null)}
                    >
                      <span>All rides ({replayRides.length})</span>
                      <span>Overview</span>
                    </button>
                    {replayRides.map((ride) => {
                      const isSelected =
                        effectiveSelectedRideId === ride.rideId;
                      return (
                        <button
                          key={ride.rideId}
                          type="button"
                          className={`block w-full space-y-1 px-1 py-2 text-left ${
                            isSelected ? 'bg-muted/60' : 'hover:bg-muted/30'
                          }`}
                          aria-pressed={isSelected}
                          onClick={() => selectReplayRide(ride.rideId)}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <StatusPill status={ride.status}>
                              {formatStatus(ride.status)}
                            </StatusPill>
                            <span className="font-mono text-muted-foreground">
                              {formatDate(ride.acceptedAt ?? ride.endedAt)}
                            </span>
                          </div>
                          <p className="truncate font-medium text-foreground">
                            {ride.pickupLabel} → {ride.destinationLabel}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="inline-block h-2 w-2 rounded-full"
                                style={{
                                  backgroundColor: PHASE_ROUTE_COLORS.approach,
                                }}
                                aria-hidden="true"
                              />
                              {formatRoutePhaseDistance(
                                ride.approachDistanceMeters,
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="inline-block h-2 w-2 rounded-full"
                                style={{
                                  backgroundColor:
                                    PHASE_ROUTE_COLORS.inProgress,
                                }}
                                aria-hidden="true"
                              />
                              {formatRoutePhaseDistance(
                                ride.inProgressDistanceMeters,
                              )}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedReplayRide && selectedTimeline && (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-foreground">
                          {selectedReplayRide.pickupLabel} →{' '}
                          {selectedReplayRide.destinationLabel}
                        </p>
                        <Link
                          to={`/rides-activity?search=${encodeURIComponent(selectedReplayRide.rideId)}`}
                          className="btn-secondary shrink-0 text-xs"
                        >
                          Audit ride
                        </Link>
                      </div>

                      {selectedTimeline.isPolylineOnly && (
                        <p
                          role="status"
                          className="text-muted-foreground"
                        >
                          Polyline-only replay — speed/timestamps unavailable
                          for this historical ride
                        </p>
                      )}

                      {totalFrames > 0 ? (
                        <div className="space-y-2 border-t border-border pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                className="btn-primary text-xs"
                                disabled={totalFrames <= 1}
                                onClick={() => {
                                  if (clampedFrameIndex + 1 >= totalFrames) {
                                    setFrameIndex(0);
                                  }
                                  setIsPlaying((playing) => !playing);
                                }}
                              >
                                {isPlaying ? 'Pause' : 'Play'}
                              </button>
                              <button
                                type="button"
                                className="btn-secondary text-xs"
                                onClick={() => {
                                  setIsPlaying(false);
                                  setFrameIndex(0);
                                }}
                              >
                                Reset
                              </button>
                            </div>
                            <div className="flex items-center gap-1">
                              {REPLAY_PLAYBACK_SPEEDS.map((speed) => (
                                <button
                                  key={speed}
                                  type="button"
                                  className={
                                    playbackSpeed === speed
                                      ? 'btn-primary px-2 py-1 text-xs'
                                      : 'btn-secondary px-2 py-1 text-xs'
                                  }
                                  aria-pressed={playbackSpeed === speed}
                                  onClick={() => setPlaybackSpeed(speed)}
                                >
                                  {speed}x
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1">
                            <input
                              type="range"
                              aria-label="Replay timeline"
                              min={0}
                              max={Math.max(0, totalFrames - 1)}
                              value={clampedFrameIndex}
                              onChange={(event) => {
                                setIsPlaying(false);
                                setFrameIndex(Number(event.target.value));
                              }}
                              className="w-full accent-primary"
                            />
                            <div className="flex justify-between font-mono text-muted-foreground">
                              <span>
                                Frame {clampedFrameIndex + 1} / {totalFrames}
                              </span>
                              <span>
                                {formatReplayTimestamp(activeFrame?.recordedAt)}
                              </span>
                            </div>
                          </div>

                          <dl className="grid grid-cols-2 gap-2 border-t border-border pt-3">
                            <div>
                              <dt className="text-muted-foreground">Phase</dt>
                              <dd className="mt-1">
                                <StatusPill
                                  tone={
                                    activeFrame?.phase === 'approach'
                                      ? 'success'
                                      : 'danger'
                                  }
                                >
                                  {activeFrame?.phase === 'approach'
                                    ? 'Acceptance → pickup'
                                    : selectedReplayRide.status.toLowerCase() ===
                                        'cancelled'
                                      ? 'Pickup → cancelled'
                                      : 'Pickup → drop-off'}
                                </StatusPill>
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted-foreground">Speed</dt>
                              <dd className="mt-1 font-medium text-foreground">
                                {formatReplaySpeed(activeFrame?.speedKmh)}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted-foreground">Heading</dt>
                              <dd className="mt-1 font-medium text-foreground">
                                {activeFrame?.heading != null
                                  ? `${Math.round(activeFrame.heading)}°`
                                  : '—'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted-foreground">
                                Recorded at
                              </dt>
                              <dd className="mt-1 font-mono text-foreground">
                                {formatReplayTimestamp(activeFrame?.recordedAt)}
                              </dd>
                            </div>
                          </dl>
                        </div>
                      ) : (
                        <p className="border-t border-border pt-3 text-muted-foreground">
                          No movement coordinates were recorded for this ride.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <>
          {fix === 'stale' || fix === 'unknown' || fix === 'recorded' ? (
            <InlineNotice tone={fix === 'recorded' ? 'info' : 'warning'} className="mb-3">
              {fix === 'stale'
                ? 'GPS is stale. The map shows the last known position.'
                : fix === 'recorded'
                  ? 'The map shows a recorded ride sample.'
                  : 'The age of the last known position is unavailable.'}
            </InlineNotice>
          ) : null}
          {tracking.error && (
            <InlineNotice tone="error" className="mb-3">
              Location refresh failed. Showing the last available report.
            </InlineNotice>
          )}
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
                {formatDate(lastLocationAt)}
                {lastLocationAt && fix !== 'unknown' && (
                  <span className="block text-muted-foreground">
                    {formatLocationAge(lastLocationAt, now)}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Location source</dt>
              <dd className="mt-1 font-medium text-foreground">
                {snapshot.location ? trackingSourceLabel(snapshot.location) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Reported speed</dt>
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
            </>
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
