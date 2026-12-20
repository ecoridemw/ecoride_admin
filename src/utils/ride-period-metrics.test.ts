import { describe, expect, it } from 'vitest';
import { getAdminPeriodBounds } from './admin-periods';
import {
  addPeriodRide,
  createRidePeriodMetrics,
  ridePeriodSeries,
} from './ride-period-metrics';

const now = new Date('2026-12-12T01:15:00Z');
const today = getAdminPeriodBounds({ preset: 'today', from: '', to: '' }, now);
const ride = {
  status: 'completed',
  requestedAt: '2026-12-11T22:00:00Z',
  scheduledAt: null,
  serviceFare: 1200,
  originalFare: 1500,
  fare: 900,
};

describe('Ride Activity and dashboard period metrics', () => {
  it('separates completed fares, cancelled fares and outstanding requests', () => {
    const metrics = createRidePeriodMetrics();
    for (const status of [
      'completed',
      'CANCELLED',
      'in_progress',
      'accepted',
      'expired',
    ]) {
      addPeriodRide(metrics, { ...ride, status }, today);
    }
    expect(metrics).toMatchObject({
      requestedCount: 5,
      completedCount: 1,
      inProgressCount: 1,
      unresolvedCount: 3,
      totalSpend: 1200,
      unresolvedSpend: 3600,
      cancelledSpend: 1200,
    });
    expect(ridePeriodSeries(metrics, today, true, now.getTime())[0]).toEqual({
      date: '2026-12-12T00:00:00+02:00',
      requested: 5,
      value: 1,
    });
  });

  it('counts all unresolved rides and fares while keeping the activity filter exact', () => {
    const metrics = createRidePeriodMetrics();
    for (const [status, serviceFare] of [
      ['IN_PROGRESS', 1250],
      ['awaiting_payment', null],
      ['awaiting_additional_payment', 800],
      ['awaiting_payment', 0],
      ['accepted', 400],
      ['requested', 100],
      ['scheduled', 250],
      ['matching', 100],
      ['driver_arrived', 600],
      ['driver_arriving', 300],
      [' ESTIMATED ', 9000],
      ['cancelled', 350],
      ['completed', 500],
    ] as const) {
      addPeriodRide(metrics, { ...ride, status, serviceFare }, today);
    }
    expect(metrics).toMatchObject({
      requestedCount: 12,
      completedCount: 1,
      inProgressCount: 1,
      unresolvedCount: 10,
      unresolvedSpend: 5300,
      cancelledSpend: 350,
      totalSpend: 500,
    });
  });

  it('uses the same legacy fare fallback and honours a zero service fare', () => {
    const metrics = createRidePeriodMetrics();
    for (const serviceFare of [null, 0]) {
      addPeriodRide(
        metrics,
        { ...ride, status: 'cancelled', serviceFare },
        today,
      );
    }
    expect(metrics.cancelledSpend).toBe(1500);
    expect(metrics.completedCount).toBe(0);
    expect(metrics.totalSpend).toBe(0);
  });

  it('aligns elapsed Malawi hours and fills gaps for both lines', () => {
    const metrics = createRidePeriodMetrics();
    addPeriodRide(metrics, ride, today);
    addPeriodRide(
      metrics,
      { ...ride, status: 'cancelled', requestedAt: '2026-12-12T00:47:00Z' },
      today,
    );
    const series = ridePeriodSeries(metrics, today, true, now.getTime());
    expect(series.map((p) => [p.value, p.requested])).toEqual([
      [1, 1],
      [0, 0],
      [0, 1],
      [0, 0],
    ]);
    expect(series[3].date).toBe('2026-12-12T03:00:00+02:00');
    expect(ridePeriodSeries(metrics, today, false, now.getTime())).toEqual([
      { date: '2026-12-12', requested: 2, value: 1 },
    ]);
  });

  it('counts a booking once and uses its scheduled date only when requested outside the window', () => {
    const bounds = getAdminPeriodBounds({
      preset: 'custom',
      from: '2026-12-12',
      to: '2026-12-14',
    });
    const metrics = createRidePeriodMetrics();
    const scheduledAt = '2026-12-14T21:59:59Z';
    addPeriodRide(metrics, { ...ride, scheduledAt }, bounds);
    addPeriodRide(
      metrics,
      { ...ride, requestedAt: '2026-12-11T21:59:59Z', scheduledAt },
      bounds,
    );
    expect(ridePeriodSeries(metrics, bounds, false)).toEqual([
      { date: '2026-12-12', requested: 1, value: 1 },
      { date: '2026-12-13', requested: 0, value: 0 },
      { date: '2026-12-14', requested: 1, value: 1 },
    ]);
  });

  it('keeps a later scheduled booking in the same Today total', () => {
    const metrics = createRidePeriodMetrics();
    addPeriodRide(
      metrics,
      {
        ...ride,
        status: 'scheduled',
        requestedAt: '2026-12-09T12:00:00Z',
        scheduledAt: '2026-12-12T08:20:00Z',
      },
      today,
    );
    const points = ridePeriodSeries(metrics, today, true, now.getTime());
    expect(points).toHaveLength(11);
    expect(points[10]).toMatchObject({ requested: 1, value: 0 });
  });

  it('starts all time at the first request and handles an empty period', () => {
    const metrics = createRidePeriodMetrics();
    expect(ridePeriodSeries(metrics, {}, false, now.getTime())).toEqual([
      { date: '2026-12-12', requested: 0, value: 0 },
    ]);
    addPeriodRide(
      metrics,
      { ...ride, requestedAt: '2026-12-09T22:00:00Z' },
      {},
    );
    expect(
      ridePeriodSeries(metrics, {}, false, now.getTime()).map((p) => p.value),
    ).toEqual([1, 0, 0]);
  });
});
