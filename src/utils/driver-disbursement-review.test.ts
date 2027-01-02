import { describe, expect, it } from 'vitest';
import {
  ownsPayoutDialog,
  payoutResendSeconds,
  clampReviewPage,
  payoutAwaitingVerification,
  reviewQueueParams,
  payoutActionMessage,
  scheduledPayoutRetry,
  asksForProviderFailure,
  isHoldReleased,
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

describe('manual payout verification', () => {
  it('keeps cleanup scoped to the submitting drawer even after reopening the same payout', () => {
    const origin = { kind: 'resolve', id: 'a' };
    expect(ownsPayoutDialog(origin, origin)).toBe(true);
    expect(ownsPayoutDialog(origin)).toBe(false);
    expect(ownsPayoutDialog({ ...origin, id: 'b' }, origin)).toBe(false);
    expect(ownsPayoutDialog({ ...origin }, origin)).toBe(false);
    expect(ownsPayoutDialog(null, origin)).toBe(false);
  });

  it('enforces the full resend cooldown from the last successful request', () => {
    expect(payoutResendSeconds(undefined, 0)).toBe(0);
    expect(payoutResendSeconds(1000, 1000)).toBe(60);
    expect(payoutResendSeconds(1000, 60999)).toBe(1);
    expect(payoutResendSeconds(1000, 61000)).toBe(0);
    expect(payoutResendSeconds(1000, 70000)).toBe(0);
  });
});

it.each([
  ['asks for it', true, true],
  ['does not need it', false, false],
  ['cannot tell', undefined, true],
])(
  'asks for the word of our payment provider when our server %s',
  (_case, releaseNeedsProviderFailure, expected) => {
    expect(
      asksForProviderFailure('payout-1', {
        id: 'payout-1',
        releaseNeedsProviderFailure,
      }),
    ).toBe(expected);
  },
);

it('asks when the details of this payout are not loaded', () => {
  expect(asksForProviderFailure('payout-1', undefined)).toBe(true);
  expect(
    asksForProviderFailure('payout-1', {
      id: 'payout-2',
      releaseNeedsProviderFailure: false,
    }),
  ).toBe(true);
});

it('says that a hold was released only when the payout was cancelled', () => {
  expect(isHoldReleased('cancelled')).toBe(true);
  expect(isHoldReleased('succeeded')).toBe(false);
  expect(isHoldReleased(undefined)).toBe(false);
});
