import { expect, it, vi } from 'vitest';
import { getRideActivity, type AdminRideActivityResponse } from '../api';
import { loadPeriodDistance, loadRideContext } from './driver-ride-context';

vi.mock('../api', () => ({ getRideActivity: vi.fn() }));
const activity = vi.mocked(getRideActivity);
const { signal } = new AbortController();
const summary = {
  driverId: 'driver',
  periodStartUtc: '2026-12-16T22:00:00Z',
  periodEndUtc: '2026-12-17T22:00:00Z',
  completedTrips: 2,
};

function ride(
  id: string,
  actualDistanceMeters: number | null,
  dropoffTime = summary.periodStartUtc,
) {
  return {
    activityType: 'ride',
    ride: {
      id,
      driverId: 'driver',
      actualDistanceMeters,
      dropoffTime,
      status: 'completed',
    },
    passengerSummary: { activePassengerCount: 2 },
  };
}

function page(items: ReturnType<typeof ride>[], totalPages = 1) {
  activity.mockResolvedValueOnce({
    items,
    totalPages,
  } as AdminRideActivityResponse);
}

it('counts each completed trip once across pages using the half-open completion window', async () => {
  page([ride('later', 400, summary.periodEndUtc), ride('one', 1234)], 2);
  page([ride('one', 1234), ride('two', 123)], 2);
  expect(await loadPeriodDistance(summary, signal)).toBe(1357);
});

it('keeps zero trips distinct from missing distances and partial responses', async () => {
  expect(
    await loadPeriodDistance({ ...summary, completedTrips: 0 }, signal),
  ).toBe(0);
  page([ride('one', 1234), ride('two', null)]);
  expect(await loadPeriodDistance(summary, signal)).toBeNull();
  page([ride('one', 1234)]);
  expect(await loadPeriodDistance(summary, signal)).toBeNull();
});

it('matches by ride ID and looks up reassigned offers missing from the driver feed', async () => {
  page([ride('two', 500)]);
  page([ride('one', 300)]);
  const rows = ['one', 'two'].map((rideId) => ({
    rideId,
    requestedAt: summary.periodStartUtc,
  }));
  const context = await loadRideContext(
    'driver',
    rows as Parameters<typeof loadRideContext>[1],
    signal,
  );
  expect(context.get('one')?.ride.actualDistanceMeters).toBe(300);
  expect(context.get('two')?.passengerSummary?.activePassengerCount).toBe(2);
  expect(activity).toHaveBeenLastCalledWith(
    { search: 'one', activityType: 'ride' },
    signal,
  );
});
