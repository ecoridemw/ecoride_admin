import { describe, expect, it } from 'vitest';
import {
  clampReviewPage,
  payoutAwaitingVerification,
  reviewQueueParams,
  payoutActionMessage,
  scheduledPayoutRetry,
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

describe('driver disbursement detail refresh', () => {
  it('uses retry timing only for a failed payout with a valid schedule', () => {
    const nextAutomaticRetryAt = '2026-12-05T18:30:00Z';
    expect(
      scheduledPayoutRetry({ status: 'failed', nextAutomaticRetryAt }),
    ).toBe(nextAutomaticRetryAt);
    expect(
      scheduledPayoutRetry({ status: 'succeeded', nextAutomaticRetryAt }),
    ).toBeNull();
    expect(scheduledPayoutRetry({ status: 'failed' })).toBeNull();
    expect(
      scheduledPayoutRetry({ status: 'failed', nextAutomaticRetryAt: null }),
    ).toBeNull();
    expect(
      scheduledPayoutRetry({ status: 'failed', nextAutomaticRetryAt: 'invalid' }),
    ).toBeNull();
  });

  it('follows only payouts that the worker can still verify', () => {
    for (const status of ['submitted', 'processing', 'unknown']) {
      expect(payoutAwaitingVerification({ status })).toBe(true);
    }
    expect(
      payoutAwaitingVerification({
        status: 'requires_review',
        failureCode: 'operator_released_transfer_pending',
      }),
    ).toBe(true);
    for (const status of ['requires_review', 'failed', 'succeeded', 'cancelled', 'reversed']) {
      expect(payoutAwaitingVerification({ status })).toBe(false);
    }
  });
});
