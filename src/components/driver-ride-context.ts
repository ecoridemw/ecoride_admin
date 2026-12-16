import { getRideActivity, type AdminRideActivityItem } from '../api';
import type { DriverPerformance, DriverPerformanceRide } from '../types';

type RideItem = Extract<AdminRideActivityItem, { activityType: 'ride' }>;

export async function loadRideContext(
  driverId: string,
  rides: DriverPerformanceRide[],
  signal: AbortSignal,
) {
  const times = rides.map((ride) => Date.parse(ride.requestedAt));
  const result = new Map<string, RideItem>();
  if (!times.length) return result;
  const { items } = await getRideActivity(
    {
      search: driverId,
      activityType: 'ride',
      fromUtc: new Date(Math.min(...times)).toISOString(),
      toUtc: new Date(Math.max(...times) + 1).toISOString(),
      pageSize: 100,
    },
    signal,
  );
  for (const item of items) {
    if (item.activityType === 'ride') result.set(item.ride.id, item);
  }
  // Offers and reassignments can belong to another driver's activity feed.
  for (const { rideId } of rides) {
    if (result.has(rideId)) continue;
    const response = await getRideActivity(
      { search: rideId, activityType: 'ride' },
      signal,
    );
    for (const item of response.items) {
      if (item.activityType === 'ride' && item.ride.id === rideId)
        result.set(rideId, item);
    }
  }
  return result;
}

export async function loadPeriodDistance(
  summary: Pick<
    DriverPerformance,
    'driverId' | 'completedTrips' | 'periodStartUtc' | 'periodEndUtc'
  >,
  signal: AbortSignal,
) {
  const { driverId, completedTrips, periodStartUtc, periodEndUtc } = summary;
  if (!completedTrips) return 0;
  const start = Date.parse(periodStartUtc);
  const end = Date.parse(periodEndUtc);
  const seen = new Set<string>();
  let metres = 0;
  // The activity date filter uses request time. A trip can start before the
  // period, so match completion timestamps until the summary count is met.
  for (let page = 1; ; page++) {
    const response = await getRideActivity(
      {
        activityType: 'ride',
        search: driverId,
        status: 'completed',
        page,
        pageSize: Math.min(200, Math.max(20, completedTrips)),
        sortBy: 'activity',
        sortOrder: 'desc',
      },
      signal,
    );
    for (const item of response.items) {
      if (item.activityType !== 'ride') continue;
      const ride = item.ride;
      if (
        ride.driverId !== driverId ||
        ride.status !== 'completed' ||
        seen.has(ride.id)
      )
        continue;
      const completed = Date.parse(ride.dropoffTime ?? ride.updatedAt);
      if (!(completed >= start && completed < end)) continue;
      if (ride.actualDistanceMeters == null || ride.actualDistanceMeters < 0)
        return null;
      seen.add(ride.id);
      metres += ride.actualDistanceMeters;
    }
    if (seen.size >= completedTrips)
      return seen.size === completedTrips ? metres : null;
    if (page >= response.totalPages || !response.items.length) return null;
  }
}
