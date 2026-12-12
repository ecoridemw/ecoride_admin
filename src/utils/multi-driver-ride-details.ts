import type {
  AdminLiveRide,
  AdminRideAdjustment,
  AdminRideDriverAssignment,
  RiderCancellationAssessment,
} from '../api.ts';
import {
  formatDate,
  formatDistance,
  formatDuration,
  formatMoney,
  formatRideType,
  formatStatus,
} from './formatters.ts';

/**
 * Chronologically ordered per-driver assignments for a ride.
 * Returns an empty array when the API omits `driverAssignments`.
 */
export function normalizeDriverAssignments(
  ride: Pick<AdminLiveRide, 'driverAssignments'> | null | undefined,
): AdminRideDriverAssignment[] {
  const raw = ride?.driverAssignments;
  if (!Array.isArray(raw) || raw.length === 0) return [];

  return raw
    .map((assignment, index) => ({ assignment, index }))
    .sort((a, b) => {
      const seqDiff =
        (a.assignment.sequence ?? a.index + 1) -
        (b.assignment.sequence ?? b.index + 1);
      if (seqDiff !== 0) return seqDiff;
      const aTime = a.assignment.acceptedAt
        ? Date.parse(a.assignment.acceptedAt)
        : Number.NaN;
      const bTime = b.assignment.acceptedAt
        ? Date.parse(b.assignment.acceptedAt)
        : Number.NaN;
      if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
        return aTime - bTime;
      }
      return a.index - b.index;
    })
    .map(({ assignment }) => assignment);
}

export function isMultiDriverRide(
  ride: Pick<AdminLiveRide, 'driverAssignments'> | null | undefined,
): boolean {
  return normalizeDriverAssignments(ride).length > 1;
}

/**
 * The single earlier driver assignment of a ride that has no current driver,
 * for example a driver who accepted and then withdrew. Returns null for
 * multi-driver rides, which show every assignment side by side, for rides
 * whose driver is still assigned, and for an active or completed assignment.
 */
export function selectPreviousDriverAssignment(
  ride:
    Pick<AdminLiveRide, 'driverAssignments' | 'driverId'> | null | undefined,
): AdminRideDriverAssignment | null {
  if (!ride || ride.driverId) return null;
  const assignments = normalizeDriverAssignments(ride);
  if (assignments.length !== 1) return null;
  const [assignment] = assignments;
  const status = (assignment.status ?? '').trim().toLowerCase();
  return status === 'active' || status === 'completed' ? null : assignment;
}

/** Row-label noun for how a previous driver's assignment ended. */
export function formatPreviousAssignmentEndNoun(
  status: string | null | undefined,
): string {
  switch ((status ?? '').trim().toLowerCase()) {
    case 'withdrawn':
      return 'Withdrawal';
    case 'reassigned':
      return 'Re-assignment';
    case 'cancelled':
      return 'Driver Cancellation';
    default:
      return 'Assignment End';
  }
}

export function formatDriverAttemptStatus(
  status: string | null | undefined,
): string {
  switch ((status ?? '').trim().toLowerCase()) {
    case 'withdrawn':
      return 'Withdrew';
    case 'reassigned':
      return 'Re-assigned';
    case 'cancelled':
      return 'Cancelled';
    case 'completed':
      return 'Completed';
    case 'active':
      return 'Active';
    default:
      return formatStatus(status);
  }
}

export function formatDriverColumnHeader(
  assignment: Pick<
    AdminRideDriverAssignment,
    'sequence' | 'driverName' | 'status'
  >,
  index = 0,
): string {
  const sequence =
    typeof assignment.sequence === 'number' && assignment.sequence > 0
      ? assignment.sequence
      : index + 1;
  const driverName = assignment.driverName?.trim() || 'Unknown driver';
  const statusLabel = formatDriverAttemptStatus(assignment.status);
  return `Driver ${sequence} · ${driverName} · ${statusLabel}`;
}

/** Plain-language reason for a rider cancellation that was not charged (ride_cancelled details). */
export function riderNoChargeLabel(
  assessment: RiderCancellationAssessment | null | undefined,
  unassignedAtCancellation = false,
): string {
  if (!assessment) return 'Not charged';
  const progress =
    assessment.progressPercent != null
      ? `${assessment.progressPercent}% of the approach`
      : null;
  switch (assessment.reason) {
    case 'driver_late':
      return `Not charged · Driver late (${formatDuration(
        assessment.secondsSinceApproachStart,
      )} since acceptance, expected ${formatDuration(
        assessment.expectedArrivalSeconds,
      )})`;
    case 'below_threshold':
      return `Not charged · Driver had covered ${progress ?? 'too little of the approach'} (threshold ${assessment.approachThresholdPercent ?? '—'}%)`;
    case 'no_fresh_driver_position':
      return `Not charged · Driver position too old (${formatDuration(
        assessment.driverPositionAgeSeconds,
      )})`;
    case 'no_acceptance_position':
    case 'no_approach_distance':
      return 'Not charged · Approach could not be measured';
    case 'inside_free_window':
      return 'Not charged · Within the free cancellation window';
    case 'driver_fault':
      return 'Not charged · Driver at fault (rider reason)';
    case 'corporate_ride':
      return 'Not charged · Corporate ride';
    case 'not_on_the_way':
      return unassignedAtCancellation
        ? 'Not charged · No driver assigned when the rider cancelled'
        : 'Not charged · Ride status at cancellation was exempt';
    case 'disabled':
      return 'Not charged · Penalty off for this ride type';
    default:
      return 'Not charged';
  }
}

function isRiderCancellation(actor: string | null | undefined): boolean {
  return ['user', 'rider'].includes(actor?.trim().toLowerCase() ?? '');
}

export function formatDriverCancelledBy(
  assignment: Pick<AdminRideDriverAssignment, 'cancelledBy'>,
): string {
  const actor = assignment.cancelledBy?.trim().toLowerCase();
  return isRiderCancellation(actor) ? 'Rider' : formatRideType(actor);
}

export function cancellationActor(
  ride: Pick<
    AdminLiveRide,
    'riderId' | 'riderName' | 'driverId' | 'driverName' | 'cancelledBy'
  >,
  assignment?: AdminRideDriverAssignment,
): { role: string; name?: string; id?: string } {
  // A missing assignment actor must never inherit the later ride cancellation.
  const role = formatDriverCancelledBy(assignment ?? ride);
  switch (role) {
    case 'Rider':
      return { role, name: ride.riderName?.trim(), id: ride.riderId };
    case 'Driver': {
      const driver = assignment ?? ride;
      return {
        role,
        name: driver.driverName?.trim(),
        id: driver.driverId ?? undefined,
      };
    }
    default:
      return { role };
  }
}

export function formatRideCancellationPenalty(
  ride: Pick<
    AdminLiveRide,
    | 'driverId'
    | 'status'
    | 'cancelledBy'
    | 'riderCancellationFee'
    | 'riderCancellationAssessment'
  >,
): string | null {
  if (ride.riderCancellationFee != null && ride.riderCancellationFee > 0) {
    return `Charged · ${formatMoney(ride.riderCancellationFee)}`;
  }
  if (!isRiderCancellation(ride.cancelledBy)) return null;
  return riderNoChargeLabel(
    ride.riderCancellationAssessment,
    ride.status.toLowerCase() === 'cancelled' && !ride.driverId,
  );
}

export function rideCancellationReason(
  ride: Pick<
    AdminLiveRide,
    'cancelledBy' | 'cancellationReasonCode' | 'cancellationReason'
  >,
): string {
  const reason = ride.cancellationReason?.trim();
  if (
    isRiderCancellation(ride.cancelledBy) &&
    ride.cancellationReasonCode === 'user_cancelled_no_drivers' &&
    (!reason || reason === 'User declined to keep searching')
  ) {
    return 'Rider declined to keep searching for a driver';
  }
  return reason || '—';
}

export function formatDriverCancellationCode(
  assignment: Pick<AdminRideDriverAssignment, 'cancellationReasonCode'>,
): string {
  return formatRideType(assignment.cancellationReasonCode);
}

export function formatDriverCancellationReason(
  assignment: Pick<AdminRideDriverAssignment, 'cancellationReason'>,
): string {
  return assignment.cancellationReason?.trim() || '—';
}

export function formatDriverWaitAtPickup(
  assignment: Pick<AdminRideDriverAssignment, 'driverWaitSeconds'>,
): string {
  return formatDuration(assignment.driverWaitSeconds ?? null);
}

export function formatDriverDrivenToPickup(
  assignment: Pick<AdminRideDriverAssignment, 'approachDistanceMeters'>,
): string {
  return assignment.approachDistanceMeters != null
    ? formatDistance(assignment.approachDistanceMeters, 2)
    : '—';
}

export function formatDriverAcceptedAt(
  assignment: Pick<AdminRideDriverAssignment, 'acceptedAt'>,
): string {
  return formatDate(assignment.acceptedAt);
}

export function formatDriverCancellationRating(
  assignment: Pick<
    AdminRideDriverAssignment,
    'cancelledBy' | 'driverCancellationPenaltyApplied'
  >,
): string {
  const isDriverCancel =
    (assignment.cancelledBy ?? '').trim().toLowerCase() === 'driver';
  if (!isDriverCancel && !assignment.driverCancellationPenaltyApplied) {
    return '—';
  }
  return assignment.driverCancellationPenaltyApplied
    ? 'Charged'
    : 'Not charged';
}

export function formatRiderCancellationPenalty(
  assignment: Pick<
    AdminRideDriverAssignment,
    | 'cancelledBy'
    | 'riderCancellationFee'
    | 'riderCancellationPenaltyAssessment'
  >,
): string {
  if (
    assignment.riderCancellationFee != null &&
    assignment.riderCancellationFee > 0
  ) {
    return `Charged · ${formatMoney(assignment.riderCancellationFee)}`;
  }

  if (
    isRiderCancellation(assignment.cancelledBy) ||
    assignment.riderCancellationPenaltyAssessment != null
  ) {
    return riderNoChargeLabel(assignment.riderCancellationPenaltyAssessment);
  }

  return '—';
}

export function shouldShowMultiDriverCancellationRating(
  assignments: readonly AdminRideDriverAssignment[],
): boolean {
  return assignments.some(
    (assignment) =>
      (assignment.cancelledBy ?? '').trim().toLowerCase() === 'driver' ||
      Boolean(assignment.driverCancellationPenaltyApplied),
  );
}

export function shouldShowMultiDriverDrivenToPickup(
  assignments: readonly AdminRideDriverAssignment[],
): boolean {
  return assignments.some(
    (assignment) => assignment.approachDistanceMeters != null,
  );
}

export function shouldShowMultiDriverRiderPenalty(
  assignments: readonly AdminRideDriverAssignment[],
): boolean {
  return assignments.some(
    (assignment) =>
      (assignment.riderCancellationFee != null &&
        assignment.riderCancellationFee > 0) ||
      assignment.riderCancellationPenaltyAssessment != null ||
      isRiderCancellation(assignment.cancelledBy),
  );
}

export function deduplicateRideAdjustments<
  T extends Pick<AdminRideAdjustment, 'action' | 'occurredAt' | 'reason'>,
>(adjustments: readonly T[] | null | undefined): T[] {
  if (!adjustments?.length) return [];
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const entry of adjustments) {
    const key = `${entry.action}|${entry.occurredAt ?? ''}|${entry.reason ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(entry);
  }
  return unique;
}
