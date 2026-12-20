import type { AdminLiveRide, GetLiveRidesQuery } from '../../api';
import type { AdminDriverTrackingSnapshot } from '../../types';
import { isValidUuid } from '../../utils/admin-driver-tracking';
import { RIDE_LIVE_STATUSES } from '../../utils/ride-status';

export type Selection = { id: string; driverId: string };
type Ride = Pick<
  AdminLiveRide,
  'id' | 'driverId' | 'status' | 'corporateUserId'
>;

export function liveParams(
  page: number,
  pageSize: number,
  status: string,
): GetLiveRidesQuery {
  const statuses = status.split(',');
  return {
    scope: 'normal',
    liveOnly: true,
    page,
    pageSize,
    limit: pageSize,
    status: statuses.every((value) => RIDE_LIVE_STATUSES.has(value))
      ? status
      : [...RIDE_LIVE_STATUSES].join(','),
  };
}

export function isLiveRide(ride: Ride) {
  return (
    !ride.corporateUserId && RIDE_LIVE_STATUSES.has(ride.status.toLowerCase())
  );
}

export function selectedRide<T extends Ride>(
  rides: T[],
  selection: Selection | null,
  visible: boolean,
) {
  if (!visible || !selection || !isValidUuid(selection.driverId))
    return undefined;
  return rides.find(
    (ride) =>
      isLiveRide(ride) &&
      ride.id === selection.id &&
      ride.driverId === selection.driverId,
  );
}

export function matchesSnapshot(
  selection: Selection,
  snapshot: Pick<AdminDriverTrackingSnapshot, 'driver' | 'activeRide'>,
) {
  return (
    snapshot.driver.driverId === selection.driverId &&
    snapshot.activeRide?.rideId === selection.id &&
    RIDE_LIVE_STATUSES.has(snapshot.activeRide.status.toLowerCase())
  );
}

export function filterPage<
  T extends Pick<
    AdminLiveRide,
    | 'id'
    | 'riderName'
    | 'driverName'
    | 'pickupAddress'
    | 'destinationAddress'
    | 'pickupLabel'
    | 'destinationLabel'
  >,
>(rides: T[], city: string | string[], search: string) {
  const cities = Array.isArray(city) ? city : city ? [city] : [];
  const term = search.trim().toLowerCase();
  return rides.filter(
    (ride) =>
      (!cities.length ||
        [
          ride.pickupAddress,
          ride.destinationAddress,
          ride.pickupLabel,
          ride.destinationLabel,
        ].some((address) =>
          cities.some((value) =>
            address?.toLowerCase().includes(value.toLowerCase()),
          ),
        )) &&
      (!term ||
        [ride.id, ride.riderName, ride.driverName].some((value) =>
          value?.toLowerCase().includes(term),
        )),
  );
}
