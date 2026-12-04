import { describe, expect, it } from 'vitest';
import { reviewQueueParams } from './driver-disbursement-review';

describe('driver disbursement review queue', () => {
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
