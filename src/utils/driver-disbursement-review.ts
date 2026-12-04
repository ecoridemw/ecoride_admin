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
