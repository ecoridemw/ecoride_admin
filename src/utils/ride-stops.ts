import type { AdminLiveRide, AdminRideStop } from '../api.ts';
import type { StatusPillTone } from '../components/status-pill.tsx';

export type OrderedRideStop = {
  stop: AdminRideStop;
  /** Display order: the API order when positive, otherwise the list position. */
  order: number;
  index: number;
};

/** A ride's stops in stop order, keeping list order for ties. */
export function orderRideStops(
  stops: readonly AdminRideStop[] | null | undefined,
): OrderedRideStop[] {
  return (stops ?? [])
    .map((stop, index) => ({
      stop,
      order:
        typeof stop.order === 'number' &&
        Number.isFinite(stop.order) &&
        stop.order > 0
          ? stop.order
          : index + 1,
      index,
    }))
    .sort((a, b) => a.order - b.order || a.index - b.index);
}

/** Completed stops: the API count when valid, otherwise the flagged stops. */
export function countCompletedRideStops(
  ride: Pick<AdminLiveRide, 'completedStopCount'>,
  orderedStops: readonly OrderedRideStop[],
): number {
  return typeof ride.completedStopCount === 'number' &&
    Number.isFinite(ride.completedStopCount)
    ? Math.min(
        Math.max(Math.trunc(ride.completedStopCount), 0),
        orderedStops.length,
      )
    : orderedStops.filter(({ stop }) => stop.isCompleted).length;
}

export function formatRideStopLabel(
  stop: Pick<AdminRideStop, 'name' | 'poiNameCity'>,
): string {
  return stop.name?.trim() || stop.poiNameCity?.trim() || '—';
}

export type RideStopStatus = {
  label: 'Completed' | 'Pending' | 'Not completed';
  tone: StatusPillTone;
};

/**
 * A stop's status for the shared StatusPill. Only `isCompleted` decides
 * completion; `completedAt` is shown as metadata.
 */
export function formatRideStopStatus(
  stop: Pick<AdminRideStop, 'isCompleted'>,
  rideStatus: string,
): RideStopStatus {
  if (stop.isCompleted) return { label: 'Completed', tone: 'success' };
  const status = rideStatus.trim().toLowerCase();
  return status === 'completed' || status === 'cancelled'
    ? { label: 'Not completed', tone: 'neutral' }
    : { label: 'Pending', tone: 'warning' };
}
