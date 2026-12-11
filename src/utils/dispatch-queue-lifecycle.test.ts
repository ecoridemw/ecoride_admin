import { describe, expect, it } from 'vitest';
import type { AdminRideDispatchOffer, AdminRideDriverAssignment } from '../api';
import {
  buildDispatchOfferLifecycle,
  matchDispatchOfferAssignments,
} from './dispatch-queue-lifecycle';

function makeOffer(
  overrides: Partial<AdminRideDispatchOffer> = {},
): AdminRideDispatchOffer {
  return {
    offerId: 'offer-1',
    driverUserId: 'user-1',
    driverId: 'driver-1',
    driverName: 'Sylvester Zangalama',
    offeredAt: '2026-12-11T08:17:20Z',
    expiresAt: null,
    etaSeconds: 300,
    pickupDistanceMeters: 1200,
    radiusMeters: 3000,
    offerIndex: 0,
    dispatchTier: 'primary',
    driverStatusAtOffer: 'online',
    driverLocationUpdatedAt: null,
    outcome: 'accepted',
    ...overrides,
  };
}

function makeAssignment(
  overrides: Partial<AdminRideDriverAssignment> = {},
): AdminRideDriverAssignment {
  return {
    sequence: 1,
    driverId: 'driver-1',
    driverUserId: 'user-1',
    status: 'withdrawn',
    acceptedAt: '2026-12-11T08:17:36Z',
    acceptedLatitude: -13.98,
    acceptedLongitude: 33.78,
    endedAt: '2026-12-11T09:01:46Z',
    cancelledLatitude: -13.97,
    cancelledLongitude: 33.77,
    ...overrides,
  };
}

describe('matchDispatchOfferAssignments', () => {
  it('matches an accepted offer to the same driver assignment', () => {
    const assignment = makeAssignment();
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [makeOffer()],
      driverAssignments: [assignment],
    });
    expect(matches.get('offer-1')).toBe(assignment);
  });

  it('ignores offers that were not accepted', () => {
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [makeOffer({ outcome: 'expired' })],
      driverAssignments: [makeAssignment()],
    });
    expect(matches.size).toBe(0);
  });

  it('matches by driver user ID when the offer has no driver ID', () => {
    const assignment = makeAssignment();
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [makeOffer({ driverId: null })],
      driverAssignments: [assignment],
    });
    expect(matches.get('offer-1')).toBe(assignment);
  });

  it('pairs a driver accepting twice with each assignment in time order', () => {
    const first = makeAssignment();
    const second = makeAssignment({
      sequence: 2,
      status: 'completed',
      acceptedAt: '2026-12-11T09:10:00Z',
    });
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [
        makeOffer({ offerId: 'offer-2', offeredAt: '2026-12-11T09:09:40Z' }),
        makeOffer({ offerId: 'offer-1' }),
      ],
      driverAssignments: [second, first],
    });
    expect(matches.get('offer-1')).toBe(first);
    expect(matches.get('offer-2')).toBe(second);
  });

  it('keeps drivers apart and tolerates missing assignments', () => {
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [
        makeOffer({
          offerId: 'offer-a',
          driverId: 'driver-2',
          driverUserId: 'user-2',
        }),
      ],
      driverAssignments: [makeAssignment()],
    });
    expect(matches.size).toBe(0);
    expect(
      matchDispatchOfferAssignments({ dispatchOffers: [makeOffer()] }).size,
    ).toBe(0);
  });
});

describe('buildDispatchOfferLifecycle', () => {
  it('shows Accepted then Withdrawn with accept and end places', () => {
    const lifecycle = buildDispatchOfferLifecycle(makeAssignment());
    expect(lifecycle.pills.map((pill) => [pill.label, pill.tone])).toEqual([
      ['Accepted', 'info'],
      ['Withdrawn', 'warning'],
    ]);
    expect(lifecycle.events).toEqual([
      {
        key: 'accept',
        label: 'Accepted',
        at: '2026-12-11T08:17:36Z',
        latitude: -13.98,
        longitude: 33.78,
        automatic: false,
      },
      {
        key: 'end',
        label: 'Withdrew',
        at: '2026-12-11T09:01:46Z',
        latitude: -13.97,
        longitude: 33.77,
        automatic: false,
      },
    ]);
  });

  it('shows only Accepted while the assignment is active', () => {
    const lifecycle = buildDispatchOfferLifecycle(
      makeAssignment({ status: 'active', endedAt: null }),
    );
    expect(lifecycle.pills.map((pill) => pill.label)).toEqual(['Accepted']);
    expect(lifecycle.events.map((event) => event.key)).toEqual(['accept']);
  });

  it('uses pickup and completion places and automatic flags for completed trips', () => {
    const lifecycle = buildDispatchOfferLifecycle(
      makeAssignment({
        status: 'completed',
        pickupAt: '2026-12-11T08:25:00Z',
        pickupLatitude: -13.99,
        pickupLongitude: 33.79,
        automaticPickup: true,
        completedLatitude: -13.95,
        completedLongitude: 33.75,
        automaticDropoff: true,
      }),
    );
    expect(lifecycle.pills.map((pill) => [pill.label, pill.tone])).toEqual([
      ['Accepted', 'info'],
      ['Completed', 'success'],
    ]);
    expect(lifecycle.events.slice(1)).toEqual([
      {
        key: 'pickup',
        label: 'Picked up',
        at: '2026-12-11T08:25:00Z',
        latitude: -13.99,
        longitude: 33.79,
        automatic: true,
      },
      {
        key: 'end',
        label: 'Dropped off',
        at: '2026-12-11T09:01:46Z',
        latitude: -13.95,
        longitude: 33.75,
        automatic: true,
      },
    ]);
  });

  it('keeps a completed pickup row with empty values before the API ships C3', () => {
    const lifecycle = buildDispatchOfferLifecycle(
      makeAssignment({ status: 'completed' }),
    );
    const pickup = lifecycle.events.find((event) => event.key === 'pickup');
    expect(pickup).toMatchObject({ at: null, latitude: null, longitude: null });
    const end = lifecycle.events.find((event) => event.key === 'end');
    expect(end).toMatchObject({ latitude: null, longitude: null });
  });

  it('labels cancelled and reassigned endings', () => {
    expect(
      buildDispatchOfferLifecycle(makeAssignment({ status: 'cancelled' }))
        .pills[1],
    ).toMatchObject({ label: 'Cancelled', tone: 'danger' });
    expect(
      buildDispatchOfferLifecycle(makeAssignment({ status: 'reassigned' }))
        .pills[1],
    ).toMatchObject({ label: 'Reassigned', tone: 'warning' });
  });
});
