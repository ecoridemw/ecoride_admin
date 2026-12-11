import { describe, expect, it } from 'vitest';
import type { AdminRideStop } from '../api';
import {
  countCompletedRideStops,
  formatRideStopLabel,
  formatRideStopStatus,
  orderRideStops,
} from './ride-stops';

function makeStop(overrides: Partial<AdminRideStop> = {}): AdminRideStop {
  return {
    order: 1,
    latitude: -13.97,
    longitude: 33.78,
    name: 'Shoprite',
    isCompleted: false,
    ...overrides,
  };
}

describe('orderRideStops', () => {
  it('sorts by stop order and keeps list order for ties', () => {
    const ordered = orderRideStops([
      makeStop({ order: 2, name: 'B' }),
      makeStop({ order: 1, name: 'A' }),
      makeStop({ order: 2, name: 'C' }),
    ]);
    expect(ordered.map(({ stop }) => stop.name)).toEqual(['A', 'B', 'C']);
    expect(ordered.map(({ order }) => order)).toEqual([1, 2, 2]);
  });

  it('falls back to the list position for a missing or invalid order', () => {
    const ordered = orderRideStops([
      makeStop({ order: 0, name: 'first' }),
      makeStop({ order: Number.NaN, name: 'second' }),
    ]);
    expect(ordered.map(({ order }) => order)).toEqual([1, 2]);
  });

  it('returns an empty list for rides without stops', () => {
    expect(orderRideStops(undefined)).toEqual([]);
    expect(orderRideStops(null)).toEqual([]);
    expect(orderRideStops([])).toEqual([]);
  });
});

describe('countCompletedRideStops', () => {
  const ordered = orderRideStops([
    makeStop({ isCompleted: true }),
    makeStop({ order: 2 }),
  ]);

  it('uses the API count, clamped to the stop count', () => {
    expect(countCompletedRideStops({ completedStopCount: 5 }, ordered)).toBe(2);
    expect(countCompletedRideStops({ completedStopCount: -1 }, ordered)).toBe(0);
  });

  it('counts flagged stops when the API count is absent', () => {
    expect(countCompletedRideStops({}, ordered)).toBe(1);
  });
});

describe('formatRideStopLabel', () => {
  it('prefers the name, then the POI city, then a dash', () => {
    expect(formatRideStopLabel({ name: ' Shoprite ' })).toBe('Shoprite');
    expect(formatRideStopLabel({ name: ' ', poiNameCity: 'Area 3' })).toBe(
      'Area 3',
    );
    expect(formatRideStopLabel({})).toBe('—');
  });
});

describe('formatRideStopStatus', () => {
  it('reports completed stops, including ones with only a completion time', () => {
    expect(formatRideStopStatus({ isCompleted: true }, 'in_progress')).toBe(
      'Completed',
    );
    expect(
      formatRideStopStatus(
        { isCompleted: false, completedAt: '2026-12-11T09:30:00Z' },
        'in_progress',
      ),
    ).toBe('Completed');
  });

  it('reports open stops as pending or not completed by ride status', () => {
    expect(formatRideStopStatus({ isCompleted: false }, 'in_progress')).toBe(
      'Pending',
    );
    expect(formatRideStopStatus({ isCompleted: false }, 'Completed')).toBe(
      'Not completed',
    );
    expect(formatRideStopStatus({ isCompleted: false }, 'cancelled')).toBe(
      'Not completed',
    );
  });
});
