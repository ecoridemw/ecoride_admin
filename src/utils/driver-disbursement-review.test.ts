import { describe, expect, it } from 'vitest';
import {
  clampReviewPage,
  reviewQueueParams,
} from './driver-disbursement-review';

describe('driver disbursement review queue', () => {
  it('returns to the last available page when the queue shrinks', () => {
    expect(clampReviewPage(2, 25, 25)).toBe(1);
    expect(clampReviewPage(3, 0, 25)).toBe(1);
    expect(clampReviewPage(2, 26, 25)).toBe(2);
  });

  it('requests the full open queue and preserves server pagination', () => {
    expect(reviewQueueParams(3, 25)).toEqual({
      status: 'requires_review',
      kind: 'driver_payout',
      dateBasis: 'created',
      page: 3,
      pageSize: 25,
    });
  });
});
