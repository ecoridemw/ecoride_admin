import type { AdminLiveRide } from '../api.ts';
import { formatRideStopLabel } from './ride-stops.ts';

export type NextRecordableRideStop = {
  /** Zero-based position in the ride's stop list, sent as the API's `stopIndex`. */
  index: number;
  /** Display number: the API order when positive, otherwise the list position. */
  order: number;
  label: string;
  address: string;
};

/**
 * The next pending stop an admin may record for the driver, or `null`.
 * Mirrors the API rule: the ride is in progress and the stop index equals
 * `completedStopCount`. Malformed or missing values give `null`.
 */
export function getNextRecordableRideStop(
  ride: Pick<AdminLiveRide, 'status' | 'stops' | 'completedStopCount'>,
): NextRecordableRideStop | null {
  if (
    typeof ride.status !== 'string' ||
    ride.status.trim().toLowerCase() !== 'in_progress'
  )
    return null;
  const stops: unknown = ride.stops;
  if (!Array.isArray(stops) || stops.length === 0) return null;
  const completed = ride.completedStopCount;
  if (
    typeof completed !== 'number' ||
    !Number.isInteger(completed) ||
    completed < 0 ||
    completed >= stops.length
  )
    return null;
  const stop: unknown = stops[completed];
  if (typeof stop !== 'object' || stop === null) return null;
  const { order, name, poiNameCity, address } = stop as Record<string, unknown>;
  return {
    index: completed,
    order:
      typeof order === 'number' && Number.isInteger(order) && order > 0
        ? order
        : completed + 1,
    label: formatRideStopLabel({
      name: typeof name === 'string' ? name : null,
      poiNameCity: typeof poiNameCity === 'string' ? poiNameCity : null,
    }),
    address: (typeof address === 'string' && address.trim()) || '—',
  };
}

/**
 * Whether a freshly fetched ride still has `selected` as its next recordable
 * stop: the ride is in progress and the pending stop index is unchanged.
 */
export function isSameRecordableStop(
  current: Pick<AdminLiveRide, 'status' | 'stops' | 'completedStopCount'>,
  selected: Pick<NextRecordableRideStop, 'index'>,
): boolean {
  return getNextRecordableRideStop(current)?.index === selected.index;
}
