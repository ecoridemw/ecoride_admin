import { afterEach, expect, it, vi } from 'vitest';
import api, {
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

it('includes independent evidence and its reference in a resolution', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { id: 'payout-1' } });
  await resolveDriverDisbursementReview(
    'payout-1',
    'succeeded',
    'Confirmed by support',
    'case-42',
    'provider_support',
  );
  expect(post).toHaveBeenCalledWith(
    '/admin/finances/disbursements/payout-1/resolve-review',
    {
      status: 'succeeded',
      reason: 'Confirmed by support',
      providerReference: 'case-42',
      independentEvidenceSource: 'provider_support',
    },
  );
});
