import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getAdminRideLiveLocations, type AdminRideLiveLocation } from '../api';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';
import { formatDistanceNoUnit } from '../utils/formatters';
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

function useRideLiveLocation(
  rideId: string,
  liveRideIds: readonly string[],
  enabled: boolean,
) {
  return useQuery({
    ...liveLocationsQuery(liveRideIds, enabled),
    select: (rows: AdminRideLiveLocation[]) => {
      const row = rows.find((item) => item.rideId === rideId);
      if (!row) return null;
      // In-progress route progress from the live telemetry contract, 0–100.
      const progress =
        row.progressPercent != null && Number.isFinite(row.progressPercent)
          ? `${Math.round(Math.min(100, Math.max(0, row.progressPercent)))}%`
          : null;
      if (row.speed == null && !progress) return null;
      // Same formatting as the driver live-tracking page: m/s to km/hr, whole degrees.
      return {
        kmh: row.speed == null ? null : row.speed * 3.6,
        heading: row.heading == null ? null : Math.round(row.heading),
        progress,
      };
    },
  }).data;
}

/**
 * Status cell for the rides table. Accepted and in-progress rides moving
 * faster than 5 km/hr show live speed and heading below the status pill.
 * In-progress rides also show route progress ("In Progress · 62%") when the API reports it.
 */
export function RideLiveStatusCell({
  rideId,
  status,
  label: labelOverride,
  liveRideIds,
  enabled,
}: {
  rideId: string;
  status: string;
  label?: string;
  liveRideIds: readonly string[];
  enabled: boolean;
}) {
  const { label: statusLabel, tone } = getRideStatusPresentation(status);
  const label = labelOverride ?? statusLabel;
  const isLiveStatus = RIDE_LIVE_STATUSES.has(status.toLowerCase());
  const live = useRideLiveLocation(
    rideId,
    liveRideIds,
    enabled && isLiveStatus,
  );

  const progress = isLiveStatus ? (live?.progress ?? null) : null;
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
      <StatusPill tone={tone} className="sm:whitespace-nowrap">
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
          <> · <span className="sr-only">heading </span>{heading}</>
        )}
        {progress && (
          <> · {progress}<span className="sr-only"> of route</span></>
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

/**
 * Distance difference next to the trip distance in the rides table. Completed
 * rides compare the actual distance with the estimate. In-progress rides
 * compare the live travelled distance from the shared poll, and count to each
 * new value: red while short of the estimate, green once past it.
 */
export function RideLiveDistanceDelta({
  rideId,
  status,
  estimatedDistanceMeters,
  actualDistanceMeters,
  liveRideIds,
  enabled,
}: {
  rideId: string;
  status: string;
  estimatedDistanceMeters?: number | null;
  actualDistanceMeters?: number | null;
  liveRideIds: readonly string[];
  enabled: boolean;
}) {
  const inProgress = status.toLowerCase() === 'in_progress';
  const live = useQuery({
    ...liveLocationsQuery(liveRideIds, enabled && inProgress),
    select: (rows: AdminRideLiveLocation[]) => {
      const row = rows.find((item) => item.rideId === rideId);
      const travelled = row?.travelledDistanceMeters;
      if (travelled == null || !Number.isFinite(travelled)) return null;
      return {
        travelled,
        healthy: row?.travelledDistanceHealthy !== false,
      };
    },
  }).data;

  const estimate = estimatedDistanceMeters ?? 0;
  const isLive = inProgress && live != null;
  const target = isLive
    ? live.travelled - estimate
    : (actualDistanceMeters ?? 0) - estimate;
  const diff = useAnimatedNumber(target);
  if (diff === 0) return null;

  const sign = diff > 0 ? '+' : '-';
  const amount = formatDistanceNoUnit(Math.abs(diff), 2);
  const description = isLive
    ? `${sign}${amount} km vs estimate, live${
        live.healthy ? '' : ', partial tracking'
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
