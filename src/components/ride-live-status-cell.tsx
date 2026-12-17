import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  getAdminRideLiveLocations,
  type AdminLiveRide,
  type AdminRideLiveLocation,
} from '../api';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';
import { formatDistance, formatDistanceNoUnit } from '../utils/formatters';
import { getRideStatusPresentation } from '../utils/ride-status';
import { StatusPill } from './status-pill';

/** Accepted family and in progress: the only statuses that show live speed. */
export const RIDE_LIVE_STATUSES = new Set([
  'accepted',
  'driver_en_route',
  'driver_arriving',
  'driver_arrived',
  'in_progress',
]);

/** Above this speed the cell shows speed and heading instead of the status label. */
export const RIDE_LIVE_SPEED_THRESHOLD_KMH = 5;

/**
 * One shared poll per visible page of live rides. Every cell subscribes to the
 * same key with its own `select`, so a poll only re-renders cells whose value changed.
 */
function liveLocationsQuery(liveRideIds: readonly string[], enabled: boolean) {
  return {
    queryKey: adminQueryKeys.rideActivity.liveLocations(liveRideIds),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      getAdminRideLiveLocations([...liveRideIds], signal),
    enabled: enabled && liveRideIds.length > 0,
    refetchInterval: adminPollingTiers.realtime,
    refetchIntervalInBackground: false,
    staleTime: adminPollingTiers.realtime,
    retry: false,
    placeholderData: <T,>(previous: T | undefined) => previous,
  };
}

export const LIVE_TELEMETRY_STALE_MS = 120_000;

function fresh(timestamp?: string | null) {
  return (
    !!timestamp && Date.now() - Date.parse(timestamp) <= LIVE_TELEMETRY_STALE_MS
  );
}

function validDistance(value?: number | null): value is number {
  return value != null && Number.isFinite(value) && value >= 0;
}

/** A recorded counter can outlive the GPS fix. Never reuse a previous driver's row. */
export function useRideLiveTelemetry(
  ride: AdminLiveRide,
  liveRideIds: readonly string[],
  enabled: boolean,
) {
  const query = useQuery({
    ...liveLocationsQuery(liveRideIds, enabled),
    select: (rows: AdminRideLiveLocation[]) =>
      rows.find(
        (row) => row.rideId === ride.id && row.driverId === ride.driverId,
      ),
  });
  const row = enabled && ride.driverId ? query.data : undefined;
  const hasFix =
    !query.isError &&
    fresh(row?.timestamp) &&
    Number.isFinite(row?.latitude) &&
    Number.isFinite(row?.longitude);
  const recorded = row?.travelledDistanceMeters;
  const lastRecorded =
    !hasFix ||
    (row?.travelledDistanceUpdatedAt != null &&
      !fresh(row.travelledDistanceUpdatedAt));
  return {
    location: hasFix ? row : undefined,
    distance: validDistance(recorded)
      ? {
          meters: recorded,
          lastRecorded,
          partial: row?.travelledDistanceHealthy === false,
        }
      : null,
  };
}

/**
 * Status cell for the rides table. Accepted and in-progress rides moving
 * faster than 5 km/hr show live speed and heading below the status pill.
 * In-progress rides also show route progress ("In Progress · 62%") when the API reports it.
 */
export function RideLiveStatusCell({
  ride,
  label: labelOverride,
  liveRideIds,
  enabled,
}: {
  ride: AdminLiveRide;
  label?: string;
  liveRideIds: readonly string[];
  enabled: boolean;
}) {
  const status = ride.status ?? '';
  const { label: statusLabel, tone } = getRideStatusPresentation(status);
  const label = labelOverride ?? statusLabel;
  const isLiveStatus = RIDE_LIVE_STATUSES.has(status.toLowerCase());
  const { location } = useRideLiveTelemetry(
    ride,
    liveRideIds,
    enabled && isLiveStatus,
  );
  const live = location && {
    kmh: location.speed == null ? null : location.speed * 3.6,
    heading: location.heading == null ? null : Math.round(location.heading),
  };
  const percent = location?.progressPercent;
  const progress =
    percent != null && Number.isFinite(percent)
      ? `${Math.round(Math.min(100, Math.max(0, percent)))}%`
      : null;
  if (
    !isLiveStatus ||
    !live ||
    live.kmh == null ||
    !(live.kmh > RIDE_LIVE_SPEED_THRESHOLD_KMH)
  ) {
    return progress ? (
      <StatusPill
        tone={tone}
        className="whitespace-nowrap"
        title={`${label} · ${progress} of route`}
        aria-label={`${label} · ${progress} of route`}
      >
        {label} · {progress}
      </StatusPill>
    ) : (
      <StatusPill
        tone={tone}
        className="sm:whitespace-nowrap"
      >
        {label}
      </StatusPill>
    );
  }

  const speed = `${live.kmh.toFixed(1)} km/hr`;
  const heading = live.heading == null ? null : `${live.heading}°`;
  const description = `${label} · ${speed}${
    heading ? ` · heading ${heading}` : ''
  }${progress ? ` · ${progress} of route` : ''}`;
  return (
    <span
      className="inline-flex max-w-full flex-col items-start gap-0.5"
      title={description}
    >
      <StatusPill tone={tone}>{label}</StatusPill>
      <span className="text-xs tabular-nums text-muted-foreground">
        {speed}
        {heading && (
          <>
            {' '}
            · <span className="sr-only">heading </span>
            {heading}
          </>
        )}
        {progress && (
          <>
            {' '}
            · {progress}
            <span className="sr-only"> of route</span>
          </>
        )}
      </span>
    </span>
  );
}

/** Animates a number to each new target over [durationMs]; instant on mount and under reduced motion. */
function useAnimatedNumber(target: number, durationMs = 1000) {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = reduceMotion ? 1 : Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = t >= 1 ? target : from + (target - from) * eased;
      current.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);
  return value;
}

export function RideDistanceCell({
  ride,
  estimateOnly,
  liveRideIds,
  enabled,
}: {
  ride: AdminLiveRide;
  estimateOnly: boolean;
  liveRideIds: readonly string[];
  enabled: boolean;
}) {
  const inProgress = ride.status?.toLowerCase() === 'in_progress';
  const { distance } = useRideLiveTelemetry(
    ride,
    liveRideIds,
    enabled && inProgress,
  );
  const estimate = ride.estimatedDistanceMeters;
  const measured = estimateOnly
    ? null
    : inProgress
      ? distance?.meters
      : ride.actualDistanceMeters;
  if (!validDistance(measured)) {
    return validDistance(estimate) ? (
      <>Est. {formatDistance(estimate, 2)}</>
    ) : (
      <>—</>
    );
  }
  return (
    <>
      {formatDistance(measured, 2)}
      {validDistance(estimate) && (
        <DistanceDelta
          key={ride.driverId}
          target={measured - estimate}
          source={
            distance
              ? distance.lastRecorded
                ? 'last recorded'
                : 'live'
              : undefined
          }
          partial={distance?.partial}
        />
      )}
      {distance && (distance.lastRecorded || distance.partial) && (
        <span className="block text-xs text-muted-foreground">
          {distance.lastRecorded ? 'Last recorded' : 'Partial tracking'}
          {distance.lastRecorded && distance.partial && ' · Partial tracking'}
        </span>
      )}
    </>
  );
}

function DistanceDelta({
  target,
  source,
  partial,
}: {
  target: number;
  source?: string;
  partial?: boolean;
}) {
  const diff = useAnimatedNumber(target);
  if (diff === 0) return null;

  const sign = diff > 0 ? '+' : '-';
  const amount = formatDistanceNoUnit(Math.abs(diff), 2);
  const description = source
    ? `${sign}${amount} km vs estimate, ${source}${
        partial ? ', partial tracking' : ''
      }`
    : undefined;
  return (
    <span
      className={`${diff > 0 ? 'text-green-600' : 'text-red-600'} tabular-nums`}
      title={description}
      aria-label={description}
    >
      {' '}
      {sign}
      {amount}
    </span>
  );
}
