import { afterEach, expect, it, vi } from 'vitest';
import api, {
  releaseHeldDriverDisbursement,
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
