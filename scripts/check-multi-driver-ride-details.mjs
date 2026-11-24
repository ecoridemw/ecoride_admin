import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  deduplicateRideAdjustments,
  formatDriverAcceptedAt,
  formatDriverAttemptStatus,
  formatDriverCancellationCode,
  formatDriverCancellationRating,
  formatDriverCancellationReason,
  formatDriverCancelledBy,
  formatDriverColumnHeader,
  formatDriverDrivenToPickup,
  formatDriverWaitAtPickup,
  formatRiderCancellationPenalty,
  isMultiDriverRide,
  normalizeDriverAssignments,
  shouldShowMultiDriverCancellationRating,
  shouldShowMultiDriverDrivenToPickup,
  shouldShowMultiDriverRiderPenalty,
} from '../src/utils/multi-driver-ride-details.ts';

function sampleTwoDriverRide() {
  return {
    driverAssignments: [
      {
        sequence: 2,
        driverId: '3c11730c-32d5-4d47-973-5530d9097f67',
        driverName: 'Aubrey Mayenda',
        vehicleId: 'veh-2',
        status: 'cancelled',
        acceptedAt: '2026-11-24T07:57:27.145526Z',
        cancelledBy: 'user',
        cancellationReasonCode: 'changed_mind',
        cancellationReason: 'Changed my mind',
        driverWaitSeconds: null,
        cancelledLatitude: -15.8028583,
        cancelledLongitude: 35.003575,
        approachDistanceMeters: 0,
        driverCancellationPenaltyApplied: false,
        riderCancellationFee: 0,
        riderCancellationPenaltyAssessment: {
          applies: false,
          reason: 'inside_free_window',
          amount: 0,
          freeWindowSeconds: 180,
          drivenDistanceMeters: 0,
          secondsSinceApproachStart: 106,
          initialDistanceMeters: 8670,
          remainingDistanceMeters: 8573,
        },
      },
      {
        sequence: 1,
        driverId: '1a8997d4-4dd2-4433-8ad1-a48eb803db30',
        driverName: 'Righteousness Mwandama',
        vehicleId: '123bea04-0000-0000-0000-000000000001',
        status: 'withdrawn',
        acceptedAt: '2026-11-24T07:51:21.237Z',
        cancelledBy: 'driver',
        cancellationReasonCode: 'driver_other',
        cancellationReason: 'Chose to cancel for other issues',
        driverWaitSeconds: 180,
        cancelledLatitude: -15.8031683,
        cancelledLongitude: 35.040005,
        approachDistanceMeters: 1242,
        driverCancellationPenaltyApplied: true,
        riderCancellationFee: null,
        riderCancellationPenaltyAssessment: null,
      },
    ],
  };
}

test('single-driver and absent driverAssignments stay non-multi-driver', () => {
  assert.equal(isMultiDriverRide({}), false);
  assert.equal(isMultiDriverRide({ driverAssignments: [] }), false);
  assert.equal(
    isMultiDriverRide({
      driverAssignments: [sampleTwoDriverRide().driverAssignments[1]],
    }),
    false,
  );
  assert.deepEqual(normalizeDriverAssignments({}), []);
});

test('two-driver assignments normalize chronologically and format side-by-side headers and outcomes', () => {
  const ride = sampleTwoDriverRide();
  assert.equal(isMultiDriverRide(ride), true);

  const assignments = normalizeDriverAssignments(ride);
  assert.equal(assignments.length, 2);
  assert.equal(assignments[0].driverName, 'Righteousness Mwandama');
  assert.equal(assignments[1].driverName, 'Aubrey Mayenda');

  assert.equal(
    formatDriverColumnHeader(assignments[0], 0),
    'Driver 1 · Righteousness Mwandama · Withdrew',
  );
  assert.equal(
    formatDriverColumnHeader(assignments[1], 1),
    'Driver 2 · Aubrey Mayenda · Cancelled',
  );

  // DD-MM-YYYY formatting on Accepted At
  assert.match(
    formatDriverAcceptedAt(assignments[0]),
    /^24-11-2026, \d{2}:\d{2}:\d{2}$/,
  );

  // Driver 1 fields
  assert.equal(formatDriverCancelledBy(assignments[0]), 'Driver');
  assert.equal(formatDriverCancellationCode(assignments[0]), 'Driver Other');
  assert.equal(
    formatDriverCancellationReason(assignments[0]),
    'Chose to cancel for other issues',
  );
  assert.equal(formatDriverWaitAtPickup(assignments[0]), '3 min');
  assert.equal(formatDriverDrivenToPickup(assignments[0]), '1.24 km');
  assert.equal(formatDriverCancellationRating(assignments[0]), 'Charged');
  assert.equal(formatRiderCancellationPenalty(assignments[0]), '—');

  // Driver 2 fields
  assert.equal(formatDriverCancelledBy(assignments[1]), 'User');
  assert.equal(formatDriverCancellationCode(assignments[1]), 'Changed Mind');
  assert.equal(
    formatDriverCancellationReason(assignments[1]),
    'Changed my mind',
  );
  assert.equal(formatDriverWaitAtPickup(assignments[1]), '—');
  assert.equal(formatDriverDrivenToPickup(assignments[1]), '0.00 km');
  assert.equal(formatDriverCancellationRating(assignments[1]), '—');
  assert.equal(
    formatRiderCancellationPenalty(assignments[1]),
    'Not charged · Within the free cancellation window',
  );

  assert.equal(shouldShowMultiDriverCancellationRating(assignments), true);
  assert.equal(shouldShowMultiDriverDrivenToPickup(assignments), true);
  assert.equal(shouldShowMultiDriverRiderPenalty(assignments), true);
});

test('three-driver sequence handles reassigned, withdrawn, and completed attempts plus charged rider penalty', () => {
  const assignments = normalizeDriverAssignments({
    driverAssignments: [
      {
        sequence: 1,
        driverId: 'd-1',
        driverName: 'Driver One',
        status: 'reassigned',
        cancelledBy: null,
        approachDistanceMeters: 500,
      },
      {
        sequence: 2,
        driverId: 'd-2',
        driverName: 'Driver Two',
        status: 'withdrawn',
        cancelledBy: 'user',
        riderCancellationFee: 1500,
        approachDistanceMeters: 2100,
      },
      {
        sequence: 3,
        driverId: 'd-3',
        driverName: 'Driver Three',
        status: 'completed',
        cancelledBy: null,
        approachDistanceMeters: 950,
      },
    ],
  });

  assert.equal(assignments.length, 3);
  assert.equal(formatDriverAttemptStatus('reassigned'), 'Re-assigned');
  assert.equal(formatDriverAttemptStatus('completed'), 'Completed');
  assert.equal(
    formatDriverColumnHeader(assignments[0], 0),
    'Driver 1 · Driver One · Re-assigned',
  );
  assert.equal(
    formatDriverColumnHeader(assignments[2], 2),
    'Driver 3 · Driver Three · Completed',
  );
  assert.equal(
    formatRiderCancellationPenalty(assignments[1]),
    'Charged · MWK\u00a01,500',
  );
  assert.equal(formatDriverCancelledBy(assignments[2]), '—');
  assert.equal(shouldShowMultiDriverCancellationRating(assignments), false);
});

test('deduplicateRideAdjustments preserves multiple admin_redispatch and admin_reassign events with distinct timestamps or reasons', () => {
  const deduped = deduplicateRideAdjustments([
    {
      id: 'adj-1',
      action: 'admin_redispatch',
      occurredAt: '2026-11-24T07:55:00Z',
      reason: 'Driver 1 unreachable',
      outcome: 'redispatched',
    },
    {
      id: 'adj-1-dup',
      action: 'admin_redispatch',
      occurredAt: '2026-11-24T07:55:00Z',
      reason: 'Driver 1 unreachable',
      outcome: 'redispatched',
    },
    {
      id: 'adj-2',
      action: 'admin_redispatch',
      occurredAt: '2026-11-24T08:02:00Z',
      reason: 'Driver 2 stuck in traffic',
      outcome: 'redispatched',
    },
    {
      id: 'adj-3',
      action: 'admin_reassign',
      occurredAt: '2026-11-24T08:05:00Z',
      reason: 'Manual override',
      outcome: 'assigned',
    },
  ]);

  assert.equal(deduped.length, 3);
  assert.deepEqual(
    deduped.map((entry) => entry.id),
    ['adj-1', 'adj-2', 'adj-3'],
  );
});
