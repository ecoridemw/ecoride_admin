import { describe, expect, it } from 'vitest';
import type { AdminRideDriverAssignment } from '../api';
import {
  formatPreviousAssignmentEndNoun,
  selectPreviousDriverAssignment,
} from './multi-driver-ride-details';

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
