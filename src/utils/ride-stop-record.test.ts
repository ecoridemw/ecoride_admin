import { describe, expect, it } from 'vitest';
import type { AdminLiveRide, AdminRideStop } from '../api';
import {
  getNextRecordableRideStop,
  isSameRecordableStop,
} from './ride-stop-record';

type RideInput = Pick<AdminLiveRide, 'status' | 'stops' | 'completedStopCount'>;

function makeStop(overrides: Partial<AdminRideStop> = {}): AdminRideStop {
  return {
    order: 1,
    latitude: -13.97,
    longitude: 33.78,
    name: 'Shoprite',
    address: 'Area 3, Lilongwe',
    isCompleted: false,
    ...overrides,
  };
}

function makeRide(overrides: Partial<RideInput> = {}): RideInput {
  return {
    status: 'in_progress',
    stops: [
      makeStop({ order: 1, isCompleted: true }),
      makeStop({ order: 2, name: 'Game Stores', address: 'City Mall' }),
    ],
    completedStopCount: 1,
    ...overrides,
  };
}

describe('getNextRecordableRideStop', () => {
  it('returns the next pending stop of an in-progress ride', () => {
    expect(getNextRecordableRideStop(makeRide())).toEqual({
      index: 1,
      order: 2,
      label: 'Game Stores',
      address: 'City Mall',
    });
    expect(
      getNextRecordableRideStop(
        makeRide({
          status: 'IN_PROGRESS',
          stops: [
            makeStop({ order: 1 }),
            makeStop({ order: 2, name: 'Game Stores', address: 'City Mall' }),
          ],
          completedStopCount: 0,
        }),
      ),
    ).toMatchObject({ index: 0, order: 1, label: 'Shoprite' });
  });

  it('follows completedStopCount when it conflicts with the isCompleted flags', () => {
    // The API accepts only stopIndex === completedStopCount, so the count wins.
    const stops = [
      makeStop({ order: 1, isCompleted: false }),
      makeStop({ order: 2, name: 'Game Stores', isCompleted: true }),
    ];
    expect(
      getNextRecordableRideStop(makeRide({ stops, completedStopCount: 1 })),
    ).toMatchObject({ index: 1, order: 2, label: 'Game Stores' });
    expect(
      getNextRecordableRideStop(makeRide({ stops, completedStopCount: 0 })),
    ).toMatchObject({ index: 0, order: 1, label: 'Shoprite' });
  });

  it('falls back to the list position and placeholders for missing stop fields', () => {
    const stop = {
      latitude: 0,
      longitude: 0,
      isCompleted: false,
    } as unknown as AdminRideStop;
    expect(
      getNextRecordableRideStop(
        makeRide({ stops: [stop], completedStopCount: 0 }),
      ),
    ).toEqual({ index: 0, order: 1, label: '—', address: '—' });
  });

  it('returns null when every stop is completed', () => {
    expect(
      getNextRecordableRideStop(makeRide({ completedStopCount: 2 })),
    ).toBeNull();
  });

  it('returns null when the ride is not in progress', () => {
    for (const status of [
      'accepted',
      'driver_arrived',
      'completed',
      'cancelled',
    ]) {
      expect(getNextRecordableRideStop(makeRide({ status }))).toBeNull();
    }
  });

  it('returns null when the ride has no stops', () => {
    expect(getNextRecordableRideStop(makeRide({ stops: [] }))).toBeNull();
    expect(
      getNextRecordableRideStop(makeRide({ stops: undefined })),
    ).toBeNull();
  });

  it('returns null for malformed counts', () => {
    for (const completedStopCount of [
      undefined,
      -1,
      0.5,
      Number.NaN,
      Infinity,
    ]) {
      expect(
        getNextRecordableRideStop(makeRide({ completedStopCount })),
      ).toBeNull();
    }
    expect(
      getNextRecordableRideStop(
        makeRide({ completedStopCount: '1' as unknown as number }),
      ),
    ).toBeNull();
  });

  it('returns null for a malformed stop entry', () => {
    expect(
      getNextRecordableRideStop(
        makeRide({
          stops: [null as unknown as AdminRideStop],
          completedStopCount: 0,
        }),
      ),
    ).toBeNull();
  });
});

describe('isSameRecordableStop', () => {
  it('allows submitting while the ride is still eligible for the selected stop', () => {
    expect(isSameRecordableStop(makeRide(), { index: 1 })).toBe(true);
  });

  it('blocks submitting when the stop progress moved on', () => {
    expect(isSameRecordableStop(makeRide(), { index: 0 })).toBe(false);
    expect(
      isSameRecordableStop(makeRide({ completedStopCount: 2 }), { index: 1 }),
    ).toBe(false);
  });

  it('blocks submitting when the ride is no longer in progress', () => {
    expect(
      isSameRecordableStop(makeRide({ status: 'completed' }), { index: 1 }),
    ).toBe(false);
  });
});
