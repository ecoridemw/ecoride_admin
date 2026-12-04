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
