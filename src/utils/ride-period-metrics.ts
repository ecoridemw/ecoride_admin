import type { AdminLiveRide } from '../api';
import type { AdminPeriodBounds, AdminPeriodPreset } from './admin-periods';
import { getRideFare } from './ride-fare';

export const ridePeriodLabels: Record<AdminPeriodPreset, string> = {
  today: 'Today',
  week: 'This Week',
  month: 'This Month',
  all: 'All Time',
  custom: 'Custom Period',
};

const hour = 3_600_000;
const day = 24 * hour;
// Malawi is UTC+02 year-round. Align bucket starts independently of browser time.
const offset = 2 * hour;

type RideBucket = { requested: number; completed: number };
type PeriodRide = Pick<
  AdminLiveRide,
  | 'requestedAt'
  | 'scheduledAt'
  | 'status'
  | 'serviceFare'
  | 'originalFare'
  | 'fare'
>;

export type RidePeriodMetrics = {
  requestedCount: number;
  completedCount: number;
  inProgressCount: number;
  unresolvedCount: number;
  totalSpend: number;
  unresolvedSpend: number;
  cancelledSpend: number;
  daily: Record<number, RideBucket>;
  hourly: Record<number, RideBucket>;
};

export function createRidePeriodMetrics(): RidePeriodMetrics {
  return {
    requestedCount: 0,
    completedCount: 0,
    inProgressCount: 0,
    unresolvedCount: 0,
    totalSpend: 0,
    unresolvedSpend: 0,
    cancelledSpend: 0,
    daily: {},
    hourly: {},
  };
}

export function addPeriodRide(
  metrics: RidePeriodMetrics,
  ride: PeriodRide,
  bounds: AdminPeriodBounds,
): void {
  const status = ride.status?.trim().toLowerCase();
  if (status === 'estimated') return;
  metrics.requestedCount++;
  // Ride Activity filters by the exact status. The dashboard includes all unresolved rides.
  if (status === 'in_progress') metrics.inProgressCount++;
  const fare = getRideFare(ride) ?? 0;
  if (status === 'completed') {
    metrics.completedCount++;
    metrics.totalSpend += fare;
  } else if (status === 'cancelled') {
    metrics.cancelledSpend += fare;
  } else {
    metrics.unresolvedCount++;
    metrics.unresolvedSpend += fare;
  }

  // Activity also returns bookings scheduled inside the window but requested outside it.
  const start = bounds.fromUtc ? Date.parse(bounds.fromUtc) : -Infinity;
  const end = bounds.toUtc ? Date.parse(bounds.toUtc) : Infinity;
  const requested = Date.parse(ride.requestedAt);
  const at =
    requested >= start && requested < end
      ? requested
      : Date.parse(ride.scheduledAt ?? '');
  if (!Number.isFinite(at) || at < start || at >= end) return;

  const increment = (buckets: Record<number, RideBucket>, key: number) => {
    const bucket = (buckets[key] ??= { requested: 0, completed: 0 });
    bucket.requested++;
    if (status === 'completed') bucket.completed++;
  };
  increment(metrics.daily, Math.floor((at + offset) / day) * day - offset);
  if (end - start === day)
    increment(metrics.hourly, Math.floor(at / hour) * hour);
}

export function ridePeriodSeries(
  metrics: RidePeriodMetrics,
  bounds: AdminPeriodBounds,
  hourly: boolean,
  now = Date.now(),
): Array<{ date: string; value: number; requested: number }> {
  const buckets = hourly ? metrics.hourly : metrics.daily;
  const step = hourly ? hour : day;
  const today = Math.floor((now + offset) / day) * day - offset;
  const end = bounds.toUtc ? Date.parse(bounds.toUtc) : today + day;
  const times = Object.keys(buckets).map(Number);
  const start = bounds.fromUtc
    ? Date.parse(bounds.fromUtc)
    : times.reduce((first, time) => Math.min(first, time), end - step);
  // Today ends at the current hour unless a scheduled booking needs a later bucket.
  const until = hourly
    ? Math.min(
        end,
        times.reduce((last, time) => Math.max(last, time + hour), now + 1),
      )
    : end;
  // Match the dashboard endpoint's upper bound for custom and all-time windows.
  if (until - start > 36_600 * day) return [];
  const points = [];
  for (let time = start; time < until; time += step) {
    const local = new Date(time + offset).toISOString();
    points.push({
      date: hourly ? local.slice(0, 19) + '+02:00' : local.slice(0, 10),
      value: buckets[time]?.completed ?? 0,
      requested: buckets[time]?.requested ?? 0,
    });
  }
  return points;
}
