import { describe, expect, it } from 'vitest';
import {
  clampReviewPage,
  reviewQueueParams,
  payoutActionMessage,
} from './driver-disbursement-review';

describe('driver disbursement review queue', () => {
  it('returns to the last available page when the queue shrinks', () => {
    expect(clampReviewPage(2, 25, 25)).toBe(1);
    expect(clampReviewPage(3, 0, 25)).toBe(1);
    expect(clampReviewPage(2, 26, 25)).toBe(2);
  });

  it('does not report an unconfirmed provider outcome as settled', () => {
    expect(payoutActionMessage('unknown')).toContain(
      'Awaiting provider confirmation',
    );
    expect(payoutActionMessage('requires_review')).toContain(
      'still requires review',
    );
    expect(payoutActionMessage('succeeded')).toBe('Payout action completed.');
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
