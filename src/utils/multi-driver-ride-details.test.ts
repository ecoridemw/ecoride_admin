import { describe, expect, it } from 'vitest';
import type { AdminRideDriverAssignment } from '../api';
import {
  cancellationActor,
  formatPreviousAssignmentEndNoun,
  formatRideCancellationPenalty,
  formatRiderCancellationPenalty,
  rideCancellationReason,
  selectPreviousDriverAssignment,
} from './multi-driver-ride-details';

describe('ride cancellation after a driver withdrawal', () => {
  const ride = {
    status: 'cancelled',
    riderId: 'rider-1',
    riderName: 'Test Rider',
    driverId: null,
    driverName: null,
    cancelledBy: 'user',
    riderCancellationAssessment: { reason: 'not_on_the_way' },
  };

  it('names the driver on the withdrawal and the booking rider on the cancellation', () => {
    const driver = makeAssignment({ driverName: 'Previous Driver' });
    expect(cancellationActor(ride, driver)).toEqual({
      role: 'Driver',
      id: driver.driverId,
      name: driver.driverName,
    });
    for (const cancelledBy of ['user', ' Rider ']) {
      expect(cancellationActor({ ...ride, cancelledBy })).toEqual({
        role: 'Rider',
        id: ride.riderId,
        name: ride.riderName,
      });
    }
    expect(formatRiderCancellationPenalty(driver)).toBe('—');
    expect(formatRideCancellationPenalty(ride)).toBe(
      'Not charged · No driver assigned when the rider cancelled',
    );
  });

  it('explains the no-driver prompt without overwriting a custom reason', () => {
    const cancellation = {
      ...ride,
      cancellationReasonCode: 'user_cancelled_no_drivers',
      cancellationReason: 'User declined to keep searching',
    };
    expect(rideCancellationReason(cancellation)).toBe(
      'Rider declined to keep searching for a driver',
    );
    expect(
      rideCancellationReason({
        ...cancellation,
        cancellationReason: 'Custom reason',
      }),
    ).toBe('Custom reason');
  });

  it('keeps missing, admin and driver actors distinct from the rider', () => {
    expect(
      cancellationActor(ride, makeAssignment({ cancelledBy: null })),
    ).toEqual({ role: '—' });
    expect(cancellationActor({ ...ride, cancelledBy: 'admin' })).toEqual({
      role: 'Admin',
    });
    const current = {
      ...ride,
      cancelledBy: 'driver',
      driverId: 'driver-2',
      driverName: 'Current Driver',
    };
    expect(cancellationActor(current)).toEqual({
      role: 'Driver',
      id: 'driver-2',
      name: 'Current Driver',
    });
    expect(formatRideCancellationPenalty(current)).toBeNull();
  });

  it('does not infer an unassigned ride or a stationary driver from the policy code alone', () => {
    expect(
      formatRideCancellationPenalty({ ...ride, driverId: 'driver-2' }),
    ).toBe('Not charged · Ride status at cancellation was exempt');
    expect(
      formatRideCancellationPenalty({
        ...ride,
        riderCancellationAssessment: { reason: 'inside_free_window' },
      }),
    ).toBe('Not charged · Within the free cancellation window');
    expect(
      formatRideCancellationPenalty({ ...ride, riderCancellationFee: 0 }),
    ).toMatch(/^Not charged/);
    expect(
      formatRideCancellationPenalty({ ...ride, riderCancellationFee: 500 }),
    ).toMatch(/^Charged · MWK\s500$/);
  });
});

function makeAssignment(
  overrides: Partial<AdminRideDriverAssignment> = {},
): AdminRideDriverAssignment {
  return {
    sequence: 1,
    driverId: 'driver-1',
    driverName: 'Sylvester Zangalama',
    status: 'withdrawn',
    acceptedAt: '2026-12-11T08:17:36Z',
    endedAt: '2026-12-11T09:01:46Z',
    cancelledBy: 'driver',
    cancellationReason: 'Chose to cancel for other issues',
    acceptedLatitude: -13.98,
    acceptedLongitude: 33.78,
    cancelledLatitude: -13.97,
    cancelledLongitude: 33.77,
    ...overrides,
  };
}

describe('selectPreviousDriverAssignment', () => {
  it('returns the sole withdrawn assignment when the ride has no current driver', () => {
    const assignment = makeAssignment();
    expect(
      selectPreviousDriverAssignment({
        driverId: null,
        driverAssignments: [assignment],
      }),
    ).toBe(assignment);
  });

  it('returns a re-assigned or cancelled sole assignment', () => {
    for (const status of ['reassigned', 'cancelled']) {
      const assignment = makeAssignment({ status });
      expect(
        selectPreviousDriverAssignment({
          driverId: null,
          driverAssignments: [assignment],
        }),
      ).toBe(assignment);
    }
  });

  it('returns null when the ride still has a driver', () => {
    expect(
      selectPreviousDriverAssignment({
        driverId: 'driver-1',
        driverAssignments: [makeAssignment({ status: 'completed' })],
      }),
    ).toBeNull();
  });

  it('returns null for an active or completed sole assignment', () => {
    for (const status of ['active', 'completed', ' Completed ']) {
      expect(
        selectPreviousDriverAssignment({
          driverId: null,
          driverAssignments: [makeAssignment({ status })],
        }),
      ).toBeNull();
    }
  });

  it('returns null for multi-driver rides and rides without assignments', () => {
    expect(
      selectPreviousDriverAssignment({
        driverId: null,
        driverAssignments: [
          makeAssignment(),
          makeAssignment({ sequence: 2, driverId: 'driver-2' }),
        ],
      }),
    ).toBeNull();
    expect(
      selectPreviousDriverAssignment({ driverId: null, driverAssignments: [] }),
    ).toBeNull();
    expect(selectPreviousDriverAssignment({ driverId: null })).toBeNull();
    expect(selectPreviousDriverAssignment(null)).toBeNull();
  });
});

describe('formatPreviousAssignmentEndNoun', () => {
  it('names how the assignment ended', () => {
    expect(formatPreviousAssignmentEndNoun('withdrawn')).toBe('Withdrawal');
    expect(formatPreviousAssignmentEndNoun(' Reassigned ')).toBe(
      'Re-assignment',
    );
    expect(formatPreviousAssignmentEndNoun('cancelled')).toBe(
      'Driver Cancellation',
    );
    expect(formatPreviousAssignmentEndNoun(null)).toBe('Assignment End');
  });
});
