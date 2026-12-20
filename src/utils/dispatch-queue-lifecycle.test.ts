import { describe, expect, it } from 'vitest';
import type { AdminRideDispatchOffer, AdminRideDriverAssignment } from '../api';
import {
  buildDispatchOfferLifecycle,
  formatDispatchLifecycleEventTime,
  matchDispatchOfferAssignments,
  observedWaitSeconds,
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

describe('matchDispatchOfferAssignments with dispatch generations', () => {
  it('matches on driver and generation when both carry one', () => {
    // Acceptance times alone would pair these the other way round.
    const generation3 = makeAssignment({
      sequence: 1,
      dispatchGeneration: 3,
      acceptedAt: '2026-12-11T08:17:36Z',
    });
    const generation5 = makeAssignment({
      sequence: 2,
      dispatchGeneration: 5,
      acceptedAt: '2026-12-11T09:10:00Z',
    });
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [
        makeOffer({
          offerId: 'offer-g5',
          dispatchGeneration: 5,
          offeredAt: '2026-12-11T08:00:00Z',
        }),
        makeOffer({
          offerId: 'offer-g3',
          dispatchGeneration: 3,
          offeredAt: '2026-12-11T09:00:00Z',
        }),
      ],
      driverAssignments: [generation3, generation5],
    });
    expect(matches.get('offer-g3')).toBe(generation3);
    expect(matches.get('offer-g5')).toBe(generation5);
  });

  it('never pairs a keyed offer with an assignment of another generation', () => {
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [makeOffer({ dispatchGeneration: 4 })],
      driverAssignments: [makeAssignment({ dispatchGeneration: 2 })],
    });
    expect(matches.size).toBe(0);
  });

  it('leaves a legacy offer unmatched when several untimed assignments fit', () => {
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [makeOffer()],
      driverAssignments: [
        makeAssignment({ acceptedAt: null }),
        makeAssignment({ sequence: 2, acceptedAt: null }),
      ],
    });
    expect(matches.size).toBe(0);
  });

  it('takes a single untimed assignment', () => {
    const assignment = makeAssignment({ acceptedAt: null });
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [makeOffer()],
      driverAssignments: [assignment],
    });
    expect(matches.get('offer-1')).toBe(assignment);
  });
});

describe('matchDispatchOfferAssignments legacy time bounds', () => {
  it('never swaps a withdrawn untimed assignment with a later accepted one', () => {
    const withdrawn = makeAssignment({
      sequence: 1,
      acceptedAt: null,
      endedAt: '2026-12-11T08:40:00Z',
    });
    const completed = makeAssignment({
      sequence: 2,
      status: 'completed',
      acceptedAt: '2026-12-11T09:01:00Z',
      endedAt: '2026-12-11T09:30:00Z',
    });
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [
        makeOffer({ offerId: 'offer-1', offeredAt: '2026-12-11T08:00:00Z' }),
        makeOffer({ offerId: 'offer-2', offeredAt: '2026-12-11T09:00:00Z' }),
      ],
      driverAssignments: [withdrawn, completed],
    });
    expect(matches.get('offer-2')).toBe(completed);
    expect(matches.get('offer-1')).not.toBe(completed);
    expect(matches.has('offer-1')).toBe(false);
  });

  it('bounds a timed match by the next accepted offer of the same driver', () => {
    const late = makeAssignment({ acceptedAt: '2026-12-11T09:05:00Z' });
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [
        makeOffer({ offerId: 'offer-1', offeredAt: '2026-12-11T08:00:00Z' }),
        makeOffer({ offerId: 'offer-2', offeredAt: '2026-12-11T09:00:00Z' }),
      ],
      driverAssignments: [late],
    });
    expect(matches.get('offer-2')).toBe(late);
    expect(matches.has('offer-1')).toBe(false);
  });

  it('rejects a lone untimed assignment that ended before the offer', () => {
    const matches = matchDispatchOfferAssignments({
      dispatchOffers: [makeOffer({ offeredAt: '2026-12-11T09:00:00Z' })],
      driverAssignments: [
        makeAssignment({ acceptedAt: null, endedAt: '2026-12-11T08:40:00Z' }),
      ],
    });
    expect(matches.size).toBe(0);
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

  it('shows the timed arrival and omits the undated approach milestone', () => {
    const { events } = buildDispatchOfferLifecycle(
      makeAssignment({
        status: 'active',
        approachDistanceMeters: 450,
        driverArrivedAt: '2026-12-11T08:22:00Z',
      }),
    );
    expect(events.slice(1)).toEqual([
      {
        key: 'arrived',
        label: 'Driver arrived',
        at: '2026-12-11T08:22:00Z',
        latitude: null,
        longitude: null,
        automatic: false,
      },
    ]);
  });

  it('keeps an arrival without inferring an en-route milestone or a payment event', () => {
    const { events } = buildDispatchOfferLifecycle(makeAssignment({
      status: 'active',
      approachDistanceMeters: 0,
      driverArrivedAt: '2026-12-11T08:22:00Z',
      pickupAt: '2026-12-11T08:25:00Z',
    }));
    expect(events.map(({ key }) => key)).toEqual(['accept', 'arrived', 'pickup']);
  });
});

describe('admin start evidence', () => {
  const start = makeAssignment({
    status: 'active',
    startedByAdmin: true,
    pickupAt: '2026-12-11T08:25:00Z',
    pickupLatitude: -13.99,
    pickupLongitude: 33.79,
    driverWaitSeconds: 0,
  });
  const fix = {
    driverAtStartLatitude: -13.983,
    driverAtStartLongitude: 33.791,
    driverAtStartCapturedAt: '2026-12-11T08:24:58Z',
    driverAtStartSource: 'hub',
  };

  it('separates the driver observation from the start and ignores the booked pin', () => {
    const { events } = buildDispatchOfferLifecycle({ ...start, ...fix });
    expect(events.slice(1)).toEqual([
      {
        key: 'admin-start',
        label: 'Started by admin',
        at: start.pickupAt,
        latitude: null,
        longitude: null,
        automatic: false,
      },
      {
        key: 'driver-position',
        label: 'Driver position (hub)',
        at: fix.driverAtStartCapturedAt,
        latitude: fix.driverAtStartLatitude,
        longitude: fix.driverAtStartLongitude,
        automatic: false,
      },
    ]);
    expect(observedWaitSeconds(start)).toBeNull();
  });

  it.each([
    {},
    { ...fix, driverAtStartLongitude: null },
    { ...fix, driverAtStartLatitude: 91 },
    { ...fix, driverAtStartCapturedAt: 'invalid' },
    { ...fix, driverAtStartCapturedAt: '2026-12-11T08:00:00Z' },
    { ...fix, driverAtStartCapturedAt: '2026-12-11T08:25:01Z' },
  ])('keeps the start without borrowing a position for missing or invalid evidence %j', (observation) => {
    const { events } = buildDispatchOfferLifecycle({ ...start, ...observation });
    expect(events.map(event => event.key)).toEqual(['accept', 'admin-start']);
  });

  it.each(['2026-12-11T08:23:00Z', '2026-12-11T08:25:00Z'])(
    'preserves an observed arrival at %s even when the wait is zero',
    driverArrivedAt => {
      const assignment = { ...start, ...fix, driverAtStartSource: 'rest', driverArrivedAt };
      const { events } = buildDispatchOfferLifecycle(assignment);
      expect(events[1]).toMatchObject({ key: 'arrived', at: driverArrivedAt });
      expect(events[3].label).toBe('Driver position (REST)');
      expect(observedWaitSeconds(assignment)).toBe(0);
    },
  );

  it('keeps a historical driver pickup when the admin flag is absent', () => {
    const legacy = { ...start, startedByAdmin: undefined, ...fix };
    const { events } = buildDispatchOfferLifecycle(legacy);
    expect(events.map(event => event.key)).toEqual(['accept', 'pickup']);
    expect(events[1].latitude).toBe(legacy.pickupLatitude);
    expect(observedWaitSeconds(legacy)).toBe(0);
  });
});

describe('pickup evidence', () => {
  it('shows the pickup row for a partial payload, with missing values empty', () => {
    const lifecycle = buildDispatchOfferLifecycle(
      makeAssignment({ pickupLatitude: -13.99, pickupLongitude: 33.79 }),
    );
    expect(lifecycle.events.find((event) => event.key === 'pickup')).toEqual({
      key: 'pickup',
      label: 'Picked up',
      at: null,
      latitude: -13.99,
      longitude: 33.79,
      automatic: false,
    });
    expect(formatDispatchLifecycleEventTime(null)).toBe('—');
  });

  it('shows the pickup row when only the automatic flag is set', () => {
    const pickup = buildDispatchOfferLifecycle(
      makeAssignment({ automaticPickup: true }),
    ).events.find((event) => event.key === 'pickup');
    expect(pickup).toMatchObject({ at: null, latitude: null, automatic: true });
  });

  it('omits the pickup row without evidence before completion', () => {
    const keys = buildDispatchOfferLifecycle(makeAssignment()).events.map(
      (event) => event.key,
    );
    expect(keys).toEqual(['accept', 'end']);
  });
});

describe('formatDispatchLifecycleEventTime', () => {
  it('formats as DD-MM-YYYY, HH:mm:ss', () => {
    // A local time without an offset keeps the test timezone-independent.
    expect(formatDispatchLifecycleEventTime('2026-12-11T10:17:36')).toBe(
      '11-12-2026, 10:17:36',
    );
  });

  it('falls back to a dash for missing or invalid times', () => {
    expect(formatDispatchLifecycleEventTime(null)).toBe('—');
    expect(formatDispatchLifecycleEventTime(undefined)).toBe('—');
    expect(formatDispatchLifecycleEventTime('not a date')).toBe('—');
  });
});
