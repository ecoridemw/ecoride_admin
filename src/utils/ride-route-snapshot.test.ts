import { describe, expect, it } from 'vitest';
import type { AdminLiveRide, AdminRideRouteSnapshot } from '../api';
import {
  buildFallbackRouteSnapshotFromLiveRide,
  hasRenderableRouteSnapshotData,
  mergeRouteSnapshotWithFallback,
  resolveDefaultRouteBounds,
  resolveMaxRouteBounds,
  resolveSharedRideStops,
} from './ride-route-snapshot';

function makeLiveRide(overrides: Partial<AdminLiveRide> = {}): AdminLiveRide {
  return {
    id: 'ride-1',
    riderId: 'rider-1',
    riderName: 'Chisomo Banda',
    driverId: 'driver-1',
    driverName: 'Kondwani Phiri',
    lastAssignedDriverId: 'driver-1',
    lastAssignedDriverName: 'Kondwani Phiri',
    dispatchOffers: [],
    status: 'Completed',
    completionOutcome: 'completed',
    rideType: 'Standard',
    driverSelectionMode: 'Auto',
    pickupLabel: 'Area 3',
    pickupAddress: 'Area 3, Lilongwe',
    destinationLabel: 'Area 47',
    destinationAddress: 'Area 47, Lilongwe',
    fare: 5000,
    actualFare: 5000,
    fareCollected: 5000,
    baseFare: 1500,
    distanceFare: 3000,
    timeFare: 500,
    serviceFare: 0,
    originalFare: 5000,
    driverEarnings: 4000,
    promoDiscount: 0,
    appliedPromotionId: null,
    referralBalanceUsed: 0,
    rideHubBalanceReservedAmount: 0,
    walletReservationStatus: 'None',
    distanceMeters: 4200,
    estimatedDistanceMeters: 4000,
    actualDistanceMeters: 4200,
    etaMinutes: 12,
    estimatedDurationSeconds: 720,
    actualDurationSeconds: 780,
    requestedAt: '2026-11-25T10:00:00Z',
    acceptedAt: '2026-11-25T10:01:00Z',
    scheduledAt: null,
    driverArrivedAt: '2026-11-25T10:04:00Z',
    pickupTime: '2026-11-25T10:05:00Z',
    dropoffTime: '2026-11-25T10:18:00Z',
    createdAt: '2026-11-25T10:00:00Z',
    updatedAt: '2026-11-25T10:18:00Z',
    cancelledAt: null,
    originLatitude: -13.98,
    originLongitude: 33.77,
    destinationLatitude: -13.95,
    destinationLongitude: 33.77,
    paymentType: 'Cash',
    paymentStatus: 'Completed',
    paymentId: null,
    paymentMethodId: null,
    actualCashCollected: 5000,
    changeGiven: 0,
    creditedToRider: 0,
    isOverDriven: false,
    overdrivenOriginalFare: null,
    overdrivenFare: null,
    overdrivenExtraDistanceMeters: null,
    overdrivenDetectedAt: null,
    pendingAdditionalFare: null,
    outstandingBalanceAppliedAmount: 0,
    cancellationReason: null,
    cancellationReasonCode: null,
    cancelledBy: null,
    corporateUserId: null,
    vehicleId: 'veh-1',
    routeSnapshotUrl: null,
    ...overrides,
  };
}

function makeSnapshot(
  overrides: Partial<AdminRideRouteSnapshot> = {},
): AdminRideRouteSnapshot {
  return {
    rideId: 'ride-1',
    status: 'Completed',
    cancelledBy: null,
    cancellationReason: null,
    approachPolyline: null,
    inProgressPolyline: null,
    approachDistanceMeters: null,
    inProgressDistanceMeters: null,
    hasRecordedMovement: false,
    staticSnapshotUrl: null,
    timestamps: {
      requestedAt: '2026-11-25T10:00:00Z',
      acceptedAt: '2026-11-25T10:01:00Z',
      driverArrivedAt: '2026-11-25T10:04:00Z',
      pickupAt: '2026-11-25T10:05:00Z',
      dropoffAt: '2026-11-25T10:18:00Z',
      cancelledAt: null,
    },
    pointsOfInterest: {
      accepted: null,
      pickup: {
        latitude: -13.98,
        longitude: 33.77,
        label: 'Area 3',
        address: 'Area 3, Lilongwe',
        recordedAt: '2026-11-25T10:05:00Z',
      },
      destination: {
        latitude: -13.95,
        longitude: 33.77,
        label: 'Area 47',
        address: 'Area 47, Lilongwe',
        recordedAt: null,
      },
      actualDropoff: null,
      cancelled: null,
    },
    defaultBounds: null,
    maxBounds: null,
    approachPoints: [],
    inProgressPoints: [],
    driverSegments: [],
    ...overrides,
  };
}

describe('buildFallbackRouteSnapshotFromLiveRide with stops', () => {
  it('maps ride.stops into pointsOfInterest.stops with label fallback and orders by stop.order', () => {
    const ride = makeLiveRide({
      stops: [
        {
          order: 2,
          latitude: -13.965,
          longitude: 33.84,
          name: null,
          poiNameCity: 'City Centre, Lilongwe',
          address: 'Independence Drive',
          isCompleted: false,
        },
        {
          order: 1,
          latitude: -13.97,
          longitude: 33.81,
          name: 'Gateway Mall',
          poiNameCity: 'Lilongwe',
          address: 'M1 Road',
          isCompleted: true,
        },
        {
          order: 3,
          latitude: -13.955,
          longitude: 33.79,
          name: '  ',
          poiNameCity: null,
          address: 'Area 18 Roundabout',
          isCompleted: false,
        },
        {
          order: 4,
          latitude: -13.952,
          longitude: 33.775,
          name: null,
          poiNameCity: null,
          address: null,
          isCompleted: true,
        },
      ],
    });

    const snapshot = buildFallbackRouteSnapshotFromLiveRide(ride);

    expect(snapshot.pointsOfInterest.stops).toEqual([
      {
        order: 1,
        latitude: -13.97,
        longitude: 33.81,
        label: 'Gateway Mall',
        address: 'M1 Road',
        isCompleted: true,
        recordedAt: null,
      },
      {
        order: 2,
        latitude: -13.965,
        longitude: 33.84,
        label: 'City Centre, Lilongwe',
        address: 'Independence Drive',
        isCompleted: false,
        recordedAt: null,
      },
      {
        order: 3,
        latitude: -13.955,
        longitude: 33.79,
        label: 'Area 18 Roundabout',
        address: 'Area 18 Roundabout',
        isCompleted: false,
        recordedAt: null,
      },
      {
        order: 4,
        latitude: -13.952,
        longitude: 33.775,
        label: null,
        address: null,
        isCompleted: true,
        recordedAt: null,
      },
    ]);

    // Computed bounds on the fallback snapshot must frame the off-axis stop at lng 33.84
    expect(snapshot.defaultBounds?.northEast.longitude).toBeGreaterThan(33.84);
    expect(snapshot.maxBounds?.northEast.longitude).toBeGreaterThan(33.84);
  });

  it('keeps zero-stop rides backward compatible without inventing stops', () => {
    const ride = makeLiveRide();
    const snapshot = buildFallbackRouteSnapshotFromLiveRide(ride);

    expect(snapshot.pointsOfInterest.stops).toBeUndefined();
    expect(resolveSharedRideStops(snapshot)).toEqual([]);
  });
});

describe('mergeRouteSnapshotWithFallback with stops', () => {
  it('prefers non-empty snapshot stops over fallback stops', () => {
    const fallback = buildFallbackRouteSnapshotFromLiveRide(
      makeLiveRide({
        stops: [
          {
            order: 1,
            latitude: -13.97,
            longitude: 33.8,
            name: 'Fallback Stop',
            isCompleted: false,
          },
        ],
      }),
    );

    const primary = makeSnapshot({
      pointsOfInterest: {
        ...makeSnapshot().pointsOfInterest,
        stops: [
          {
            order: 1,
            latitude: -13.97,
            longitude: 33.8,
            label: 'Snapshot Stop',
            address: 'M1',
            isCompleted: true,
            recordedAt: '2026-11-25T10:10:00Z',
          },
        ],
      },
    });

    const merged = mergeRouteSnapshotWithFallback(primary, fallback);
    expect(merged.pointsOfInterest.stops).toHaveLength(1);
    expect(merged.pointsOfInterest.stops?.[0]?.label).toBe('Snapshot Stop');
    expect(merged.pointsOfInterest.stops?.[0]?.recordedAt).toBe(
      '2026-11-25T10:10:00Z',
    );
  });

  it('falls back to fallback stops when primary snapshot omits stops or returns an empty array', () => {
    const fallback = buildFallbackRouteSnapshotFromLiveRide(
      makeLiveRide({
        stops: [
          {
            order: 1,
            latitude: -13.97,
            longitude: 33.82,
            name: 'Fallback Stop',
            isCompleted: true,
          },
        ],
      }),
    );

    const omittedMerged = mergeRouteSnapshotWithFallback(makeSnapshot(), fallback);
    expect(omittedMerged.pointsOfInterest.stops).toHaveLength(1);
    expect(omittedMerged.pointsOfInterest.stops?.[0]?.label).toBe('Fallback Stop');

    const emptyMerged = mergeRouteSnapshotWithFallback(
      makeSnapshot({
        pointsOfInterest: {
          ...makeSnapshot().pointsOfInterest,
          stops: [],
        },
      }),
      fallback,
    );
    expect(emptyMerged.pointsOfInterest.stops).toHaveLength(1);
    expect(emptyMerged.pointsOfInterest.stops?.[0]?.label).toBe('Fallback Stop');
  });

  it('preserves zero-stop compatibility when neither primary nor fallback has stops', () => {
    const fallback = buildFallbackRouteSnapshotFromLiveRide(makeLiveRide());
    const merged = mergeRouteSnapshotWithFallback(makeSnapshot(), fallback);
    expect(merged.pointsOfInterest.stops).toBeUndefined();
  });
});

describe('bounds and invalid coordinate filtering for stops', () => {
  it('frames off-axis stops in resolveDefaultRouteBounds and resolveMaxRouteBounds', () => {
    const snapshot = makeSnapshot({
      pointsOfInterest: {
        ...makeSnapshot().pointsOfInterest,
        stops: [
          {
            order: 1,
            latitude: -13.965,
            longitude: 33.89, // far east off the 33.77 pickup-dropoff axis
            label: 'Off-axis Stop',
            address: null,
            isCompleted: false,
            recordedAt: null,
          },
        ],
      },
    });

    const defaultResult = resolveDefaultRouteBounds(snapshot);
    expect(defaultResult.singlePoint).toBeNull();
    expect(defaultResult.bounds).not.toBeNull();
    expect(defaultResult.bounds![0][1]).toBeLessThanOrEqual(33.77);
    expect(defaultResult.bounds![1][1]).toBeGreaterThanOrEqual(33.89);

    const maxBounds = resolveMaxRouteBounds(snapshot);
    expect(maxBounds).not.toBeNull();
    expect(maxBounds![0][1]).toBeLessThanOrEqual(33.77);
    expect(maxBounds![1][1]).toBeGreaterThanOrEqual(33.89);
  });

  it('filters out stops with invalid coordinates from fallback, bounds, and renderability checks', () => {
    const ride = makeLiveRide({
      stops: [
        {
          order: 1,
          latitude: 95, // invalid latitude
          longitude: 33.99,
          name: 'Bad Lat',
          isCompleted: false,
        },
        {
          order: 2,
          latitude: -13.965,
          longitude: 33.82,
          name: 'Valid Stop',
          isCompleted: true,
        },
        {
          order: 3,
          latitude: Number.NaN,
          longitude: 33.95,
          name: 'NaN Lat',
          isCompleted: false,
        },
      ],
    });

    const fallback = buildFallbackRouteSnapshotFromLiveRide(ride);
    expect(fallback.pointsOfInterest.stops).toHaveLength(1);
    expect(fallback.pointsOfInterest.stops?.[0]).toMatchObject({
      order: 2,
      label: 'Valid Stop',
    });

    const stopsOnlyInvalid = makeSnapshot({
      pointsOfInterest: {
        accepted: null,
        pickup: null,
        destination: null,
        actualDropoff: null,
        cancelled: null,
        stops: [
          {
            order: 1,
            latitude: -91,
            longitude: 200,
            label: 'Invalid',
            address: null,
            isCompleted: false,
            recordedAt: null,
          },
        ],
      },
    });
    expect(hasRenderableRouteSnapshotData(stopsOnlyInvalid)).toBe(false);
    expect(resolveSharedRideStops(stopsOnlyInvalid)).toEqual([]);
    expect(resolveDefaultRouteBounds(stopsOnlyInvalid)).toEqual({
      bounds: null,
      singlePoint: null,
    });
    expect(resolveMaxRouteBounds(stopsOnlyInvalid)).toBeNull();

    const stopsOnlyValid = makeSnapshot({
      pointsOfInterest: {
        accepted: null,
        pickup: null,
        destination: null,
        actualDropoff: null,
        cancelled: null,
        stops: [
          {
            order: 1,
            latitude: -13.965,
            longitude: 33.82,
            label: 'Only Stop',
            address: null,
            isCompleted: false,
            recordedAt: null,
          },
        ],
      },
    });
    expect(hasRenderableRouteSnapshotData(stopsOnlyValid)).toBe(true);
    expect(resolveDefaultRouteBounds(stopsOnlyValid)).toEqual({
      bounds: null,
      singlePoint: [-13.965, 33.82],
    });
  });
});
