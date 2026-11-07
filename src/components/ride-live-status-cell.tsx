import { useQuery } from '@tanstack/react-query';
import {
  getAdminRideLiveLocations,
  type AdminRideLiveLocation,
} from '../api';
import {
  adminPollingTiers,
  adminQueryKeys,
} from '../utils/admin-query';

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
 * One shared poll per visible page of live rides. Every cell subscribes with
 * `select`, so a poll only re-renders the cells whose speed or heading changed.
 */
function useRideLiveLocation(
  rideId: string,
  liveRideIds: readonly string[],
  enabled: boolean,
) {
  return useQuery({
    queryKey:
      adminQueryKeys.rideActivity.liveLocations(
        liveRideIds,
      ),
    queryFn: ({ signal }) =>
      getAdminRideLiveLocations([...liveRideIds], signal),
    enabled: enabled && liveRideIds.length > 0,
    refetchInterval: adminPollingTiers.realtime,
    refetchIntervalInBackground: false,
    staleTime: adminPollingTiers.realtime,
    retry: false,
    placeholderData: (previous) => previous,
    select: (rows: AdminRideLiveLocation[]) => {
      const row = rows.find(
        (item) => item.rideId === rideId,
      );
      if (!row) return null;
      // In-progress route progress from the live telemetry contract, 0–100.
      const progress =
        row.progressPercent != null &&
        Number.isFinite(row.progressPercent)
          ? `${Math.round(Math.min(100, Math.max(0, row.progressPercent)))}%`
          : null;
      if (row.speed == null && !progress) return null;
      // Same formatting as the driver live-tracking page: m/s to km/hr, whole degrees.
      return {
        kmh: row.speed == null ? null : row.speed * 3.6,
        heading:
          row.heading == null
            ? null
            : Math.round(row.heading),
        progress,
      };
    },
  }).data;
}

/**
 * Status cell for the rides table. Accepted and in-progress rides moving
 * faster than 5 km/hr show live speed and heading in the status's own pill.
 * In-progress rides also show route progress ("In Progress · 62%") when the API reports it.
 */
export function RideLiveStatusCell({
  rideId,
  status,
  label,
  pillClassName,
  liveRideIds,
  enabled,
}: {
  rideId: string;
  status: string;
  label: string;
  pillClassName: string;
  liveRideIds: readonly string[];
  enabled: boolean;
}) {
  const isLiveStatus = RIDE_LIVE_STATUSES.has(
    status.toLowerCase(),
  );
  const live = useRideLiveLocation(
    rideId,
    liveRideIds,
    enabled && isLiveStatus,
  );

  const progress = isLiveStatus
    ? (live?.progress ?? null)
    : null;
  if (
    !isLiveStatus ||
    !live ||
    live.kmh == null ||
    !(live.kmh > RIDE_LIVE_SPEED_THRESHOLD_KMH)
  ) {
    return progress ? (
      <span
        className={`${pillClassName} whitespace-nowrap`}
        title={`${label} · ${progress} of route`}
        aria-label={`${label} · ${progress} of route`}
      >
        {label} · {progress}
      </span>
    ) : (
      <span className={pillClassName}>{label}</span>
    );
  }

  const speed = `${live.kmh.toFixed(1)} km/hr`;
  const heading =
    live.heading == null ? null : `${live.heading}°`;
  const description = `${label} · ${speed}${
    heading ? ` · heading ${heading}` : ''
  }${progress ? ` · ${progress} of route` : ''}`;
  return (
    <span
      className={`${pillClassName} whitespace-nowrap font-mono`}
      title={description}
      aria-label={description}
    >
      {speed}
      {heading ? ` · ${heading}` : ''}
      {progress ? ` · ${progress}` : ''}
    </span>
  );
}
