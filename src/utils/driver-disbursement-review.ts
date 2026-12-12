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
      payout.failureCode === 'operator_released_transfer_pending')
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
