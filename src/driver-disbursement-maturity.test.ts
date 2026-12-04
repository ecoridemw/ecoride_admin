import { afterEach, describe, expect, it, vi } from 'vitest';
import api, {
  confirmDriverMaturityRelease,
  previewDriverMaturityRelease,
} from './api';
import {
  canOfferMaturityRelease,
  canConfirmMaturityRelease,
  maturityReleaseCloseBlocked,
  maturityReleaseRequest,
} from './utils/driver-maturity-release';

afterEach(() => vi.restoreAllMocks());

describe('driver disbursement maturity release', () => {
  it('uses the super-admin preview and confirmation endpoints', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValue({ data: { eligibleAmount: 500 } });
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue({ data: { releaseId: 'release-1' } });
    const signal = new AbortController().signal;
    const request = {
      amountMwk: 500,
      reason: 'Early release',
      requestId: '00000000-0000-4000-8000-000000000001',
    };
    expect(await previewDriverMaturityRelease('driver/1', signal)).toEqual({
      eligibleAmount: 500,
    });
    expect(get).toHaveBeenCalledWith(
      '/admin/finances/drivers/driver%2F1/maturity-release/preview',
      { signal },
    );
    expect(await confirmDriverMaturityRelease('driver/1', request)).toEqual({
      releaseId: 'release-1',
    });
    expect(post).toHaveBeenCalledWith(
      '/admin/finances/drivers/driver%2F1/maturity-release',
      request,
    );
  });

  it('offers release only when a super admin has possibly eligible unreserved immature earnings', () => {
    const driver = {
      driverId: 'd1',
      driverName: 'Test Driver',
      currentNetBalance: 1000,
      matureAvailableBalance: 0,
      pendingReservedAmount: 200,
      immatureBalance: 800,
      position: 'owed' as const,
      eligibleForDisbursement: false,
    };
    expect(canOfferMaturityRelease(true, driver)).toBe(true);
    expect(canOfferMaturityRelease(false, driver)).toBe(false);
    expect(
      canOfferMaturityRelease(true, { ...driver, immatureBalance: undefined }),
    ).toBe(false);
    expect(
      canOfferMaturityRelease(true, { ...driver, immatureBalance: 0 }),
    ).toBe(false);
    expect(
      canOfferMaturityRelease(true, { ...driver, pendingReservedAmount: 1000 }),
    ).toBe(false);
    expect(
      canOfferMaturityRelease(true, { ...driver, position: 'owing' }),
    ).toBe(false);
  });

  it('validates maturity reasons by Unicode characters', () => {
    expect(canConfirmMaturityRelease(null, '😀😀😀', 100, false)).toBe(true);
    expect(canConfirmMaturityRelease(null, '😀😀', 100, false)).toBe(false);
    expect(canConfirmMaturityRelease(null, '😀'.repeat(500), 100, false)).toBe(
      true,
    );
    expect(canConfirmMaturityRelease(null, '😀'.repeat(501), 100, false)).toBe(
      false,
    );
  });

  it('keeps an uncertain request open until replay or a definitive conflict', () => {
    const request = {
      amountMwk: 0.49,
      reason: 'Reason',
      requestId: 'original',
    };
    expect(maturityReleaseCloseBlocked(null, false, false)).toBe(false);
    expect(maturityReleaseCloseBlocked(request, true, false)).toBe(true);
    expect(maturityReleaseCloseBlocked(request, false, false)).toBe(true);
    expect(maturityReleaseCloseBlocked(request, false, true)).toBe(false);
  });

  it('replays an uncertain request after eligibility changes or preview failure', () => {
    const request = { amountMwk: 500, reason: 'Reason', requestId: 'original' };
    expect(canConfirmMaturityRelease(request, 'Reason', 0, false)).toBe(true);
    expect(canConfirmMaturityRelease(request, 'Reason', undefined, true)).toBe(
      true,
    );
    expect(canConfirmMaturityRelease(null, 'Reason', 0, false)).toBe(false);
    expect(canConfirmMaturityRelease(null, 'ab', 500, false)).toBe(false);
  });

  it('freezes the original request on retry and allocates a new ID for a new operation', () => {
    const createId = vi
      .fn()
      .mockReturnValueOnce('first')
      .mockReturnValueOnce('second');
    const first = maturityReleaseRequest(null, 500, '  Reason  ', createId);
    expect(first).toEqual({
      amountMwk: 500,
      reason: 'Reason',
      requestId: 'first',
    });
    expect(maturityReleaseRequest(first, 1000, 'Changed', createId)).toBe(
      first,
    );
    expect(maturityReleaseRequest(null, 200, 'Next', createId).requestId).toBe(
      'second',
    );
    expect(createId).toHaveBeenCalledTimes(2);
  });
});
