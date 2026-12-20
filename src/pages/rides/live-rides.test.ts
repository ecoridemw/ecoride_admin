import { reportingParams } from './live-dispatch-query';
import { describe, expect, it } from 'vitest';
import {
  formatLocationAge,
  trackingFixState,
} from '../../utils/admin-driver-tracking';
import {
  filterPage,
  isLiveRide,
  liveParams,
  matchesSnapshot,
  selectedRide,
} from './live-rides-model';

const selection = {
  id: '22222222-2222-4222-8222-222222222222',
  driverId: '11111111-1111-4111-8111-111111111111',
};
const ride = { ...selection, status: 'in_progress', corporateUserId: null };
const point = { latitude: -15, longitude: 35, heading: null, speed: null };
const driver = {
  driverId: selection.driverId,
  displayName: 'Driver',
  operationalState: 'engaged' as const,
  status: 'active',
};
const activeRide = {
  rideId: ride.id,
  status: ride.status,
  rideType: 'fast',
  routePhase: null,
  pickup: point,
  destination: point,
  pickupLabel: 'Pickup',
  destinationLabel: 'Destination',
  routePolyline: null,
  etaSeconds: null,
  distanceMeters: null,
};

describe('Live rides', () => {
  it('leaves live mode without changing the previous history entry or Activity search', () => {
    const current = new URLSearchParams(
      'view=live-dispatches&scope=normal&liveMode=rides&search=Alice',
    );
    const activity = reportingParams(current, 'activity');
    expect(activity.get('search')).toBe('Alice');
    expect(activity.has('liveMode')).toBe(false);
    expect(current.get('liveMode')).toBe('rides');
  });
  it('requests one bounded normal page for only the five live statuses', () => {
    const statuses = [
      'accepted',
      'driver_en_route',
      'driver_arriving',
      'driver_arrived',
      'in_progress',
    ];
    expect(liveParams(2, 20, '')).toEqual({
      scope: 'normal',
      liveOnly: true,
      page: 2,
      pageSize: 20,
      limit: 20,
      status: statuses.join(','),
    });
    expect(liveParams(1, 10, 'driver_arriving,driver_en_route').status).toBe(
      'driver_arriving,driver_en_route',
    );
    expect(liveParams(1, 10, 'requested').status).toBe(statuses.join(','));
    for (const status of statuses)
      expect(isLiveRide({ ...ride, status })).toBe(true);
    for (const status of [
      'requested',
      'awaiting_payment',
      'cancelled',
      'completed',
    ])
      expect(isLiveRide({ ...ride, status })).toBe(false);
    expect(isLiveRide({ ...ride, corporateUserId: 'corporate' })).toBe(false);
  });
  it('drops a removed, reassigned, completed or hidden selection without selecting another ride', () => {
    expect(selectedRide([ride], selection, true)).toBe(ride);
    expect(selectedRide([ride], null, true)).toBeUndefined();
    expect(selectedRide([ride], selection, false)).toBeUndefined();
    expect(selectedRide([], selection, true)).toBeUndefined();
    for (const replacement of [
      { id: 'another' },
      { driverId: null },
      { driverId: 'another' },
      { status: 'completed' },
    ])
      expect(
        selectedRide([{ ...ride, ...replacement }], selection, true),
      ).toBeUndefined();
  });
  it('requires both identities and an active ride on each snapshot', () => {
    expect(matchesSnapshot(selection, { driver, activeRide })).toBe(true);
    expect(
      matchesSnapshot(selection, {
        driver: { ...driver, driverId: 'other' },
        activeRide,
      }),
    ).toBe(false);
    for (const next of [
      null,
      { ...activeRide, rideId: 'other' },
      { ...activeRide, status: 'cancelled' },
    ])
      expect(matchesSnapshot(selection, { driver, activeRide: next })).toBe(
        false,
      );
  });
  it('distinguishes waiting, fresh, recorded and stale fixes', () => {
    const now = Date.parse('2026-01-01T12:00:00Z');
    const location = {
      ...point,
      source: 'ride_signalr' as const,
      timestamp: new Date(now - 6000).toISOString(),
    };
    expect(trackingFixState(null, now)).toBe('missing');
    expect(trackingFixState(location, now)).toBe('recent');
    expect(formatLocationAge(location.timestamp, now)).toBe('6s ago');
    expect(trackingFixState({ ...location, isRecordedSample: true }, now)).toBe(
      'recorded',
    );
    expect(trackingFixState(location, now + 3600000)).toBe('stale');
  });
  it('combines city and text matches within a page', () => {
    const sample = {
      id: 'a12',
      riderName: 'Rider',
      driverName: 'Driver',
      pickupAddress: 'Area 18, Lilongwe',
      destinationAddress: 'Area 1',
      pickupLabel: 'Pickup',
      destinationLabel: 'Destination',
    };
    for (const term of ['rider', 'DRIVER', 'a12'])
      expect(filterPage([sample], 'Lilongwe', term)).toEqual([sample]);
    expect(filterPage([sample], ['Blantyre', 'Lilongwe'], 'rider')).toEqual([
      sample,
    ]);
    expect(filterPage([sample], ['Blantyre', 'Lilongwe'], 'other')).toEqual([]);
    expect(filterPage([sample], 'Blantyre', 'rider')).toEqual([]);
    expect(filterPage([sample], 'Lilongwe', 'other')).toEqual([]);
  });
});
