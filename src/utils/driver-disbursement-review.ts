import type { DriverDisbursementDetail } from '../types';

export function scheduledPayoutRetry(
  payout: Pick<DriverDisbursementDetail, 'status' | 'nextAutomaticRetryAt'>,
) {
  const scheduledAt = payout.nextAutomaticRetryAt;
  return payout.status === 'failed' &&
    scheduledAt &&
    Number.isFinite(Date.parse(scheduledAt))
    ? scheduledAt
    : null;
}

export function payoutAwaitingVerification(
  payout: Pick<DriverDisbursementDetail, 'status' | 'failureCode'>,
) {
  return (
    ['submitted', 'processing', 'unknown'].includes(payout.status) ||
    (payout.status === 'requires_review' &&
      (payout.failureCode === 'operator_released_transfer_pending' ||
        payout.failureCode === 'provider_transfer_pending' ||
        payout.failureCode === 'provider_evidence_mismatch'))
  );
}

/** Request the complete open review queue, including old unresolved payouts. */
export function reviewQueueParams(page: number, pageSize: number) {
  return {
    status: 'requires_review',
    kind: 'driver_payout' as const,
    dateBasis: 'created' as const,
    page,
    pageSize,
  };
}

export function clampReviewPage(
  page: number,
  totalCount: number,
  pageSize: number,
) {
  return Math.min(page, Math.max(1, Math.ceil(totalCount / pageSize)));
}

export function payoutActionMessage(status: string | undefined): string {
  switch (status?.toLowerCase()) {
    case 'unknown':
    case 'submitted':
    case 'processing':
      return 'Payout action completed. Awaiting provider confirmation.';
    case 'requires_review':
      return 'Payout action completed. The payout still requires review.';
    default:
      return 'Payout action completed.';
  }
}

/**
 * False only when the loaded details of exactly this payout say that our server does not need the word of our payment
 * provider. The details can close while the dialog stays open, and then we ask.
 */
export const asksForProviderFailure = (
  id: string,
  payout:
    | Pick<DriverDisbursementDetail, 'id' | 'releaseNeedsProviderFailure'>
    | undefined,
) => payout?.id !== id || payout.releaseNeedsProviderFailure !== false;

/** Our server posts the payout instead, when another try of it was paid. Then nothing was released. */
export const isHoldReleased = (status: string | undefined) =>
  status?.toLowerCase() === 'cancelled';

// Reopening the same payout creates a new dialog object with its own evidence.
export function ownsPayoutDialog(
  active: object | null,
  origin?: object,
): boolean {
  return Boolean(origin && active === origin);
}

export function payoutResendSeconds(sentAt: number | undefined, now: number) {
  return sentAt === undefined
    ? 0
    : Math.max(0, Math.ceil((sentAt + 60_000 - now) / 1000));
}
