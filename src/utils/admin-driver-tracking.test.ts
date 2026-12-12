import { describe, expect, it } from 'vitest';
import {
  mergeAdminDriverTrackingEvent,
  parseAdminDriverTrackingSnapshot,
  reconcileTrackingSnapshot,
  trackingFixState,
  trackingRecoveryInterval,
  trackingSourceLabel,
  trackingTransitionPending,
} from './admin-driver-tracking';
import type {
  AdminDriverLocationUpdated,
  AdminDriverTrackingSnapshot,
} from '../types';

const now = Date.parse('2026-01-01T12:00:00Z');
const at = (delta: number) => new Date(now + delta).toISOString();
const driverId = '11111111-1111-4111-8111-111111111111';
const rideId = '22222222-2222-4222-8222-222222222222';
const coordinate = { latitude: 1, longitude: 2, heading: null, speed: null };
const location = {
  ...coordinate,
  timestamp: at(-80_000),
  source: 'ride_snapshot' as const,
};
const activeRide = {
  rideId,
  status: 'in_progress',
  rideType: 'standard',
  routePhase: 'dropoff',
  pickup: coordinate,
  destination: coordinate,
  pickupLabel: 'A',
  destinationLabel: 'B',
  routePolyline: null,
  etaSeconds: null,
  distanceMeters: null,
};
const snapshot: AdminDriverTrackingSnapshot = {
  driver: {
    driverId,
    displayName: 'Test',
    status: 'on_trip',
    operationalState: 'engaged',
  },
  activeRide,
  generatedAtUtc: at(-70_000),
  location,
};
const event: AdminDriverLocationUpdated = {
  driverId,
  rideId,
  driverStatus: 'on_trip',
  rideStatus: 'in_progress',
  operationalState: 'engaged',
  location: coordinate,
  routePolyline: null,
  routePhase: 'dropoff',
  etaSeconds: 15,
  distanceMeters: 10,
  source: 'ride_signalr',
  timestamp: at(-10_000),
};

describe('driver tracking recovery', () => {
  it('distinguishes connection-independent GPS age at the sixty-second boundary', () => {
    expect(trackingFixState({ ...location, timestamp: at(-59_999) }, now)).toBe(
      'recent',
    );
    expect(trackingFixState({ ...location, timestamp: at(-60_000) }, now)).toBe(
      'stale',
    );
    expect(trackingFixState(null, now)).toBe('missing');
    for (const timestamp of [null, 'invalid', at(10_000)]) {
      expect(trackingFixState({ ...location, timestamp }, now)).toBe('unknown');
    }
  });

  it('recognises recorded samples in both response casings and accepts legacy snapshots', () => {
    for (const extra of [
      { isRecordedSample: true },
      { IsRecordedSample: true },
    ]) {
      const { location: point } = parseAdminDriverTrackingSnapshot({
        ...snapshot,
        location: { ...location, ...extra, timestamp: at(-1_000) },
      });
      expect(trackingFixState(point, now)).toBe('recorded');
      expect(point && trackingSourceLabel(point)).toBe('Recorded ride sample');
    }
    const legacy = parseAdminDriverTrackingSnapshot(snapshot);
    expect(legacy.location && trackingSourceLabel(legacy.location)).toBe(
      'Ride snapshot',
    );
    expect(trackingFixState(legacy.location, now)).toBe('stale');
  });

  it('retains a newer fix when recovery expires without restoring expired ETA', () => {
    const live = mergeAdminDriverTrackingEvent(snapshot, event);
    const incoming = { ...snapshot, generatedAtUtc: at(0) };
    for (const older of [location, null, { ...location, timestamp: null }]) {
      const result = reconcileTrackingSnapshot(live, {
        ...incoming,
        location: older,
      });
      expect(result.location?.timestamp).toBe(event.timestamp);
      expect(result.activeRide?.etaSeconds).toBeNull();
      expect(result.generatedAtUtc).toBe(incoming.generatedAtUtc);
    }
  });

  it('advances to newer recorded evidence while rejecting delayed events', () => {
    const incoming = {
      ...snapshot,
      location: { ...location, timestamp: at(-2000), isRecordedSample: true },
    };
    expect(reconcileTrackingSnapshot(snapshot, incoming)).toBe(incoming);
    expect(mergeAdminDriverTrackingEvent(incoming, event)).toBe(incoming);
    expect(
      mergeAdminDriverTrackingEvent(snapshot, {
        ...event,
        timestamp: location.timestamp,
      }),
    ).toBe(snapshot);
  });

  it('keeps the newer ride phase when a buffered event advances only the fix', () => {
    const current = { ...snapshot, generatedAtUtc: at(0) };
    const result = mergeAdminDriverTrackingEvent(current, {
      ...event,
      rideStatus: 'accepted',
      routePhase: 'pickup',
    });
    expect(result?.location?.timestamp).toBe(event.timestamp);
    expect(result?.activeRide).toBe(current.activeRide);
    expect(result?.generatedAtUtc).toBe(current.generatedAtUtc);
    expect(reconcileTrackingSnapshot(result, snapshot)).toBe(result);
  });

  it('isolates drivers and assignments during reconnect and terminal transitions', () => {
    const live = mergeAdminDriverTrackingEvent(snapshot, event);
    for (const incoming of [
      { ...snapshot, activeRide: null },
      { ...snapshot, activeRide: { ...activeRide, rideId: 'other' } },
      { ...snapshot, driver: { ...snapshot.driver, driverId: 'other' } },
    ]) {
      expect(reconcileTrackingSnapshot(live, incoming)).toBe(incoming);
      expect(mergeAdminDriverTrackingEvent(incoming, event)).toBe(incoming);
    }
  });

  it('recovers a state-only assignment after a failed or pre-transition response', () => {
    const hint = { driverId, activeRideId: rideId, timestamp: event.timestamp };
    const idle = { ...snapshot, activeRide: null, location: null };
    for (const response of [
      undefined,
      idle,
      { ...idle, generatedAtUtc: at(60_000) },
    ]) {
      const pending = trackingTransitionPending(response, hint, now);
      expect(trackingRecoveryInterval(idle, now, pending)).toBe(30_000);
    }
    const confirmed = { ...snapshot, location: null, generatedAtUtc: at(0) };
    expect(trackingTransitionPending(confirmed, hint, now)).toBe(false);
    const superseded = { ...idle, generatedAtUtc: at(0) };
    expect(trackingTransitionPending(superseded, hint, now)).toBe(false);
  });

  it('retries a pending assignment after failure even while the cache is idle', () => {
    const idle = { ...snapshot, activeRide: null };
    expect(trackingRecoveryInterval(idle, now)).toBe(false);
    expect(trackingRecoveryInterval(idle, now, true)).toBe(30_000);
    expect(trackingRecoveryInterval(undefined, now, true)).toBe(30_000);
    const confirmed = reconcileTrackingSnapshot(idle, snapshot, now);
    const live = mergeAdminDriverTrackingEvent(confirmed, event, now);
    expect(live?.location?.timestamp).toBe(event.timestamp);
    expect(trackingRecoveryInterval(live, now, false)).toBe(50_000);
    expect(trackingRecoveryInterval(idle, now, false)).toBe(false);
  });

  it('rejects future events and never lets a future fix win over a valid one', () => {
    const timestamp = at(5_001);
    const future = {
      ...snapshot,
      generatedAtUtc: timestamp,
      location: { ...location, timestamp },
    };
    expect(
      mergeAdminDriverTrackingEvent(snapshot, { ...event, timestamp }, now),
    ).toBe(snapshot);
    expect(
      mergeAdminDriverTrackingEvent(future, event, now)?.location?.timestamp,
    ).toBe(event.timestamp);
    expect(reconcileTrackingSnapshot(future, snapshot, now)).toBe(snapshot);
    expect(reconcileTrackingSnapshot(snapshot, future, now).location).toBe(
      location,
    );
  });

  it('bounds recovery for silent active rides and stops after completion', () => {
    expect(trackingRecoveryInterval(snapshot, now)).toBe(30_000);
    expect(trackingRecoveryInterval({ ...snapshot, location: null }, now)).toBe(
      30_000,
    );
    expect(
      trackingRecoveryInterval(
        mergeAdminDriverTrackingEvent(snapshot, event),
        now,
      ),
    ).toBe(50_000);
    expect(
      trackingRecoveryInterval({ ...snapshot, activeRide: null }, now),
    ).toBe(false);
    expect(trackingRecoveryInterval(undefined, now)).toBe(false);
  });
});
