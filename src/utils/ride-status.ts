import type { StatusPillTone } from '../components/status-pill.tsx';

const driverEnRoute = { label: 'Driver En Route', tone: 'brand' } as const;

const rideStatuses = {
  pending_payment: { label: 'Pending Payment', tone: 'warning' },
  requested: { label: 'Requested', tone: 'neutral' },
  scheduled: { label: 'Scheduled', tone: 'brand' },
  awaiting_driver_selection: { label: 'Awaiting Driver Selection', tone: 'warning' },
  awaiting_rider_payment: { label: 'Awaiting Rider Payment', tone: 'warning' },
  queued: { label: 'Queued', tone: 'info' },
  accepted: { label: 'Accepted', tone: 'info' },
  driver_arriving: driverEnRoute,
  driver_en_route: driverEnRoute,
  driver_arrived: { label: 'Driver Arrived', tone: 'success' },
  in_progress: { label: 'In Progress', tone: 'active-ride' },
  awaiting_payment: { label: 'Awaiting Payment', tone: 'warning' },
  awaiting_additional_payment: { label: 'Awaiting Additional Payment', tone: 'danger' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  no_drivers_available: { label: 'No Drivers Available', tone: 'danger' },
  expired: { label: 'Expired', tone: 'danger' },
  expired_no_driver: { label: 'Expired Without Driver', tone: 'danger' },
} as const satisfies Record<string, { label: string; tone: StatusPillTone }>;

export type RideStatus = keyof typeof rideStatuses;
const enRouteFilter = 'driver_arriving,driver_en_route';
export type RideStatusFilter =
  | 'all'
  | 'estimated'
  | typeof enRouteFilter
  | Exclude<RideStatus, 'driver_arriving' | 'driver_en_route'>;

export function getRideStatusPresentation(
  status: string | null | undefined,
): { label: string; tone: StatusPillTone } {
  const key = status?.trim().toLowerCase() ?? '';
  if (Object.prototype.hasOwnProperty.call(rideStatuses, key)) {
    return rideStatuses[key as RideStatus];
  }
  const readable = key.replace(/[_-]+/g, ' ').trim();
  return {
    label: readable.replace(/\b\w/g, (character) => character.toUpperCase()) || '—',
    tone: 'neutral',
  };
}

export const rideStatusFilterOptions: { value: RideStatusFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'estimated', label: 'Estimated' },
  ...(Object.keys(rideStatuses) as RideStatus[])
    .filter((status) => status !== 'driver_en_route')
    .map<{ value: RideStatusFilter; label: string }>((status) => ({
      value: status === 'driver_arriving' ? enRouteFilter : status,
      label: rideStatuses[status].label,
    })),
];

/** Accepted family and in progress: the only statuses that show live speed. */
export const RIDE_LIVE_STATUSES = new Set([
  'accepted',
  'driver_en_route',
  'driver_arriving',
  'driver_arrived',
  'in_progress',
]);
