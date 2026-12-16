import { replaceEqualDeep } from '@tanstack/react-query';
import type {
  AdminAdditionalPaymentAttemptStatus,
  AdminCompletionPreview,
} from '../api';

export const additionalAttemptLabels: Record<
  AdminAdditionalPaymentAttemptStatus,
  string
> = {
  none: 'No charge created',
  pending: 'Queued · not sent',
  processing: 'Processing',
  verification_timeout: 'Verification timed out',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

const settlementStates = new Set([
  'not_assessed',
  'unpaid',
  'selecting',
  'cash_due',
  'payment_pending',
  'paid',
  'waived',
  'cancelled',
]);

export function validKilometres(value: number | undefined) {
  return (
    value !== undefined &&
    value >= 0.1 &&
    value <= 500 &&
    Math.round(value * 10) === value * 10
  );
}

function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function reviewCompletionEvidence(
  preview: AdminCompletionPreview | undefined,
  rideId: string,
) {
  const data = preview?.rideId === rideId ? preview : undefined;
  const booking = data?.originalFare;
  const settlement = data?.additionalFare;
  const eligibility = data?.completionEligibility;
  const blockers = Array.isArray(eligibility?.blockers)
    ? eligibility.blockers
    : undefined;
  const originalFare =
    booking &&
    [
      booking.bookedTotal,
      booking.walletApplied,
      booking.netPayable,
      booking.balanceDue,
    ].every(isAmount) &&
    booking.balanceDue <= booking.netPayable
      ? booking
      : undefined;
  const additionalFare =
    settlement &&
    [
      settlement.assessedAmount,
      settlement.walletApplied,
      settlement.externalApplied,
      settlement.cashApplied,
      settlement.balanceDue,
    ].every(isAmount) &&
    settlementStates.has(settlement.settlementState)
      ? settlement
      : undefined;
  const attempt = data?.additionalPaymentAttemptStatus;
  const attemptStatus =
    typeof attempt === 'string' &&
    Object.prototype.hasOwnProperty.call(additionalAttemptLabels, attempt)
      ? attempt
      : undefined;
  const paymentType =
    typeof data?.paymentType === 'string'
      ? data.paymentType.trim().toLowerCase()
      : '';
  const additionalPaymentMethod = data?.additionalPaymentMethod;
  const disposition = data?.additionalPaymentAttemptDisposition;
  const applied =
    blockers?.includes('additional_fare_applied') === true ||
    data?.overdriveAlreadyPaid === true ||
    additionalFare?.settlementState === 'paid' ||
    disposition === 'applied' ||
    disposition === 'partially_credited' ||
    (additionalFare?.walletApplied ?? 0) > 0 ||
    (additionalFare?.externalApplied ?? 0) > 0 ||
    (additionalFare?.cashApplied ?? 0) > 0;
  const processing =
    blockers?.includes('additional_payment_processing') === true ||
    attemptStatus === 'processing';
  const rideNotCompletable =
    blockers?.includes('ride_not_completable') === true ||
    data?.status === 'completed';
  const unavailable =
    !originalFare ||
    !additionalFare ||
    !attemptStatus ||
    !paymentType ||
    typeof data?.status !== 'string' ||
    !data.status.trim() ||
    !isAmount(data.bookedFare) ||
    // The completion charge can use legacy whole-MWK rounding.
    (data.bookedFare !== originalFare.netPayable &&
      data.bookedFare !== Math.ceil(originalFare.netPayable)) ||
    !blockers ||
    (additionalPaymentMethod != null &&
      additionalPaymentMethod !== 'cash' &&
      additionalPaymentMethod !== 'mobile_money') ||
    (attemptStatus === 'completed'
      ? disposition !== 'credited' &&
        disposition !== 'partially_credited' &&
        disposition !== 'applied'
      : disposition != null) ||
    (additionalFare.settlementState === 'payment_pending' &&
      attemptStatus !== 'pending' &&
      attemptStatus !== 'processing') ||
    blockers.includes('fare_evidence_unavailable') ||
    blockers.some(
      (blocker) =>
        ![
          'additional_fare_applied',
          'additional_payment_processing',
          'ride_not_completable',
        ].includes(blocker),
    ) ||
    (eligibility?.allowed !== true &&
      !applied &&
      !processing &&
      !rideNotCompletable);

  return {
    data,
    originalFare,
    additionalFare,
    attemptStatus,
    paymentType,
    additionalPaymentMethod,
    applied,
    processing,
    rideNotCompletable,
    unavailable,
    allowed:
      eligibility?.allowed === true &&
      !unavailable &&
      !applied &&
      !processing &&
      !rideNotCompletable,
  };
}

export function completionQuote(
  preview: AdminCompletionPreview | undefined,
  distance: number | undefined,
) {
  if (!preview || (preview.overdrivenKilometres ?? undefined) !== distance)
    return undefined;
  const quote =
    distance === undefined ? preview.bookedFare : preview.repricedFare;
  return isAmount(quote) ? quote : undefined;
}

/** Ignore changing route telemetry when comparing the evidence the operator reviewed. */
export function sameCompletionEvidence(
  previous: AdminCompletionPreview,
  current: AdminCompletionPreview,
) {
  return (
    previous.status === current.status &&
    previous.paymentType === current.paymentType &&
    previous.bookedFare === current.bookedFare &&
    previous.estimatedDistanceMeters === current.estimatedDistanceMeters &&
    previous.repricedFare === current.repricedFare &&
    previous.additionalPaymentMethod === current.additionalPaymentMethod &&
    previous.additionalPaymentAttemptStatus ===
      current.additionalPaymentAttemptStatus &&
    previous.additionalPaymentAttemptDisposition ===
      current.additionalPaymentAttemptDisposition &&
    replaceEqualDeep(previous.originalFare, current.originalFare) ===
      previous.originalFare &&
    replaceEqualDeep(previous.additionalFare, current.additionalFare) ===
      previous.additionalFare
  );
}
