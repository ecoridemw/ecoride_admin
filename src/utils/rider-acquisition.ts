import type { ListRidersQuery } from '../types';
import type {
  AdminPeriodBounds,
  AdminPeriodSelection,
} from './admin-periods';

export type RiderAcquisitionMetrics = {
  acquisitionWindowDays: number;
  acquisitionMode: 'selected_period' | 'legacy_rolling';
  acquisitionFromUtc: string | null;
  acquisitionToUtc: string | null;
  recentlyAcquiredRiders: number;
  recentAcquisitionPercentage: number;
};

export function acquisitionDays(
  bounds: AdminPeriodBounds,
): number {
  if (!bounds.fromUtc || !bounds.toUtc || bounds.error)
    return 0;
  return Math.round(
    (Date.parse(bounds.toUtc) -
      Date.parse(bounds.fromUtc)) /
      86_400_000,
  );
}

/** A TypeScript response annotation does not validate incoming JSON. */
export function parseRiderAcquisitionMetrics(
  value: unknown,
): RiderAcquisitionMetrics | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const data = value as Record<string, unknown>;
  const days = data.acquisitionWindowDays;
  const count = data.recentlyAcquiredRiders;
  const percentage = data.recentAcquisitionPercentage;
  const mode = data.acquisitionMode;
  const validBound = (
    bound: unknown,
  ): bound is string | null =>
    bound === null ||
    (typeof bound === 'string' &&
      Number.isFinite(Date.parse(bound)));
  if (
    typeof days !== 'number' ||
    !Number.isSafeInteger(days) ||
    days < 0 ||
    typeof count !== 'number' ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    typeof percentage !== 'number' ||
    !Number.isFinite(percentage) ||
    percentage < 0 ||
    percentage > 100 ||
    (mode !== 'selected_period' &&
      mode !== 'legacy_rolling') ||
    !validBound(data.acquisitionFromUtc) ||
    !validBound(data.acquisitionToUtc)
  )
    return undefined;
  return {
    acquisitionWindowDays: days,
    acquisitionMode: mode,
    acquisitionFromUtc: data.acquisitionFromUtc,
    acquisitionToUtc: data.acquisitionToUtc,
    recentlyAcquiredRiders: count,
    recentAcquisitionPercentage: percentage,
  };
}

export function acquisitionMatchesSelection(
  metrics: RiderAcquisitionMetrics | undefined,
  request: ListRidersQuery,
): boolean {
  const sameBound = (
    actual: string | null,
    expected: string | undefined,
  ) =>
    expected
      ? actual !== null &&
        Date.parse(actual) === Date.parse(expected)
      : actual === null;
  return (
    !!metrics &&
    metrics.acquisitionMode === 'selected_period' &&
    metrics.acquisitionWindowDays ===
      request.acquisitionWindowDays &&
    sameBound(
      metrics.acquisitionFromUtc,
      request.fromUtc,
    ) &&
    sameBound(metrics.acquisitionToUtc, request.toUtc)
  );
}

export function acquisitionPeriodLabel(
  period: AdminPeriodSelection,
): string {
  return {
    today: 'today',
    week: 'this week',
    month: 'this month',
    all: 'across all time',
    custom:
      period.from && period.to
        ? 'in the selected custom range'
        : 'in the selected range',
  }[period.preset];
}
