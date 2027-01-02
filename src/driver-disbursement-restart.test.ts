import { afterEach, expect, it, vi } from 'vitest';
import api, {
  confirmManualPayoutReconciliation,
  releaseHeldDriverDisbursement,
  requestManualPayoutReconciliationOtp,
  restartDriverDisbursementRetryCycle,
  resolveDriverDisbursementReview,
} from './api';

afterEach(() => vi.restoreAllMocks());

it('submits an audited restart against the selected payout', async () => {
  const response = {
    id: 'payout-1',
    status: 'failed',
    nextAutomaticRetryAt: '2026-12-04T09:00:00Z',
  };
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: response });
  await expect(
    restartDriverDisbursementRetryCycle('payout/1', 'Provider recovered'),
  ).resolves.toEqual(response);
  expect(post).toHaveBeenCalledWith(
    '/admin/finances/disbursements/payout%2F1/restart-retry-cycle',
    { reason: 'Provider recovered' },
  );
});

it('preserves the legacy resolution body when independent evidence is unavailable', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { id: 'payout-1' } });
  await resolveDriverDisbursementReview(
    'payout-1',
    'failed',
    'Reviewed',
    'ref',
  );
  expect(post).toHaveBeenCalledWith(
    '/admin/finances/disbursements/payout-1/resolve-review',
    { status: 'failed', reason: 'Reviewed', providerReference: 'ref' },
  );
});

it('submits the payment record attestation for the selected hold', async () => {
  const response = { id: 'payout/1', status: 'cancelled' };
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: response });
  await expect(
    releaseHeldDriverDisbursement(
      'payout/1',
      'Finance reviewed transfers',
      true,
    ),
  ).resolves.toEqual(response);
  expect(post).toHaveBeenCalledWith(
    '/admin/finances/disbursements/payout%2F1/release-hold',
    { reason: 'Finance reviewed transfers', confirmedNoTransfer: true },
  );
});

it.each([
  [true, { confirmedProviderFailed: true }],
  [false, {}],
])(
  'sends the word of our payment provider only when it is given: %s',
  async (isConfirmed, extra) => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} });
    await releaseHeldDriverDisbursement('payout-1', 'Asked', true, isConfirmed);
    expect(post).toHaveBeenCalledWith(
      '/admin/finances/disbursements/payout-1/release-hold',
      { reason: 'Asked', confirmedNoTransfer: true, ...extra },
    );
  },
);

it('requests a payout-bound email code for the manual payment evidence', async () => {
  const evidence = {
    reason: 'Verified the completed transfer',
    providerReference: 'transaction-1',
    paymentMethod: 'Airtel Money',
  };
  const response = {
    otpId: 'challenge-1',
    destinationMasked: 'a***@example.test',
    expiresAt: '2026-12-15T10:00:00Z',
  };
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: response });

  await expect(
    requestManualPayoutReconciliationOtp('payout/1', evidence),
  ).resolves.toEqual(response);
  expect(post).toHaveBeenCalledWith(
    '/admin/finances/disbursements/payout%2F1/manual-reconciliation/otp',
    evidence,
  );
});

it('confirms the manual payout with the same evidence and its email code', async () => {
  const evidence = {
    reason: 'Verified the completed transfer',
    providerReference: 'transaction-1',
    paymentMethod: 'Bank transfer',
    otpId: 'challenge-1',
    otpCode: '012345',
  };
  const response = { id: 'payout/1', status: 'succeeded' };
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: response });

  await expect(
    confirmManualPayoutReconciliation('payout/1', evidence),
  ).resolves.toEqual(response);
  expect(post).toHaveBeenCalledWith(
    '/admin/finances/disbursements/payout%2F1/manual-reconciliation',
    evidence,
  );
});
