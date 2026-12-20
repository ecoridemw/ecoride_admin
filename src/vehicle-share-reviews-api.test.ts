import { afterEach, describe, expect, it, vi } from 'vitest';
import api from './api';
import {
  decideVehicleShare,
  getShareReviews,
  type VehicleShareReview,
} from './vehicle-share-reviews-api';

const request: VehicleShareReview = {
  id: 'share-1',
  vehicleId: 'v-1',
  licensePlate: 'BL 4821',
  owner: { driverId: 'primary', name: 'Alice', role: 'primary' },
  guest: { driverId: 'guest', name: 'Bob', role: 'guest' },
  createdAt: '2026-12-02T10:00:00Z',
  acceptedAt: '2026-12-03T10:00:00Z',
  status: 'pending',
  canReview: true,
  canReject: true,
};

afterEach(() => vi.restoreAllMocks());

describe('Vehicle sharing verification', () => {
  it('loads a page independently from vehicle additions and passes cancellation through', async () => {
    const params = {
      page: 2,
      pageSize: 20,
      status: 'reviewed',
      search: 'BL',
    } as const;
    const { signal } = new AbortController();
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValue({
        data: { items: [], totalCount: 29, totalPages: 2, pendingCount: 3 },
      });
    expect((await getShareReviews(params, signal)).totalCount).toBe(29);
    expect(get).toHaveBeenCalledWith('/vehicle-shares/reviews', {
      params,
      signal,
    });
  });

  it.each([true, false])(
    'sends an explicit decision and checks acknowledgement (%s)',
    async (approved) => {
      const post = vi
        .spyOn(api, 'post')
        .mockResolvedValue({
          data: { id: request.id, status: approved ? 'approved' : 'rejected' },
        });
      await decideVehicleShare({ request, approved });
      expect(post).toHaveBeenCalledWith('/vehicle-shares/share-1/review', {
        approved,
      });
    },
  );

  it.each([
    null,
    { id: 'other', status: 'approved' },
    { id: request.id, status: 'pending' },
  ])('does not report success without matching evidence %j', async (data) => {
    vi.spyOn(api, 'post').mockResolvedValue({ data });
    await expect(
      decideVehicleShare({ request, approved: true }),
    ).rejects.toThrow('could not confirm');
  });
  it('does not retry or convert a denial into a success', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockRejectedValueOnce(new Error('forbidden'));
    await expect(
      decideVehicleShare({ request, approved: false }),
    ).rejects.toThrow('forbidden');
    expect(post).toHaveBeenCalledTimes(1);
  });
});
