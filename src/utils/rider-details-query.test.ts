import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRider } from '../api';
import type { RiderAccountAudit, RiderDetails } from '../types';
import { riderDetailsQueryOptions } from './rider-details-query';

vi.mock('../api', () => ({ getRider: vi.fn() }));

const riderId = '2abcdef0-2222-4222-8222-222222222222';
const otherRiderId = '3abcdef0-3333-4333-8333-333333333333';
const previousSession = 'previous-admin-login';
const currentSession = 'current-admin-login';

function rider(
  id: string,
  mfaEnabled: boolean,
  email = 'rider@example.test',
): RiderDetails {
  const channel = {
    hasContact: true,
    verifiedAt: null,
    mfaEnabled,
    mfaConfirmedAt: null,
  };
  const accountAudit: RiderAccountAudit = {
    phone: channel,
    email: channel,
    isActive: true,
    accountContext: 'consumer',
    role: 'rider',
    kycStatus: 'pending',
    isCorporate: false,
    deletionState: 'none',
    deletionRequestedAt: null,
    createdAt: null,
    updatedAt: null,
    hasPassword: true,
    linkedProviders: [],
    rideHubPassEnabled: false,
    sharePhoneNumberWithDriver: false,
    rideSuggestionsEnabled: false,
    autoApplyRideHubBalance: false,
    settleOverdriveFromWalletWhenEligible: false,
    refundsToRideHubWallet: false,
  };
  return {
    id,
    email,
    firstName: 'Demo',
    lastName: 'Rider',
    fullName: 'Demo Rider',
    isActive: true,
    totalRides: 1,
    totalAmountSpent: 0,
    createdAt: '2026-12-01T00:00:00Z',
    createdAtSAST: '2026-12-01T02:00:00+02:00',
    rides: [],
    accountAudit,
  };
}

function pendingRider() {
  let resolve!: (data: RiderDetails) => void;
  const promise = new Promise<RiderDetails>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

describe('rider account audit refresh', () => {
  let client: QueryClient;
  const fetchRider = vi.mocked(getRider);

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    fetchRider.mockReset();
  });

  afterEach(() => client.clear());

  it('shares one rider query across GUID casing and accepts either response casing', async () => {
    const linked = riderDetailsQueryOptions(
      riderId.toUpperCase(),
      currentSession,
    );
    const canonical = riderDetailsQueryOptions(riderId, currentSession);
    const data = rider(riderId, false);
    fetchRider.mockResolvedValueOnce(data);

    expect(linked.queryKey).toEqual(canonical.queryKey);
    await expect(client.fetchQuery(linked)).resolves.toBe(data);
    expect(client.getQueryData(canonical.queryKey)).toBe(data);
    expect(fetchRider).toHaveBeenCalledWith(riderId, {
      signal: expect.any(AbortSignal),
      adminLoginSessionId: currentSession,
    });

    const upperResponse = rider(riderId.toUpperCase(), true);
    fetchRider.mockResolvedValueOnce(upperResponse);
    await expect(
      client.fetchQuery({ ...canonical, staleTime: 0 }),
    ).resolves.toEqual(upperResponse);
  });

  it('updates the summary with fresh evidence despite a late parent request', async () => {
    const options = riderDetailsQueryOptions(riderId, currentSession);
    const initial = rider(riderId, false);
    const fresh = rider(riderId, true);
    const old = pendingRider();
    client.setQueryData(options.queryKey, initial);
    fetchRider.mockReturnValueOnce(old.promise).mockResolvedValueOnce(fresh);

    const view = new QueryObserver(client, options);
    const unsubscribe = view.subscribe(() => undefined);
    try {
      const parentRefresh = view.refetch();
      const firstSignal = fetchRider.mock.calls[0][1]?.signal;
      const auditRefresh = await view.refetch({ cancelRefetch: true });
      expect(firstSignal?.aborted).toBe(true);
      expect(auditRefresh.data).toEqual(fresh);

      old.resolve(initial);
      await parentRefresh;
      expect(view.getCurrentResult().data?.accountAudit?.phone.mfaEnabled).toBe(
        true,
      );
      expect(client.getQueryData(options.queryKey)).toEqual(fresh);
    } finally {
      unsubscribe();
    }
  });

  it('rejects another rider’s response and preserves the last matching summary', async () => {
    const options = riderDetailsQueryOptions(riderId, currentSession);
    const initial = rider(riderId, false);
    client.setQueryData(options.queryKey, initial);
    fetchRider.mockResolvedValueOnce(rider(otherRiderId, true));

    const view = new QueryObserver(client, options);
    const result = await view.refetch({ cancelRefetch: true });
    expect(result.isError).toBe(true);
    expect(result.data).toEqual(initial);
    expect(client.getQueryData(options.queryKey)).toEqual(initial);
  });

  it.each([
    ['rider', otherRiderId, previousSession],
    ['session', riderId, currentSession],
  ])(
    'keeps a delayed refresh out of the next %s scope',
    async (_, nextId, nextSession) => {
      const previous = riderDetailsQueryOptions(riderId, previousSession);
      const next = riderDetailsQueryOptions(nextId, nextSession);
      const old = pendingRider();
      const nextRider = rider(nextId, false, 'next@example.test');
      client.setQueryData(previous.queryKey, rider(riderId, false));
      client.setQueryData(next.queryKey, nextRider);
      fetchRider.mockReturnValueOnce(old.promise);

      const view = new QueryObserver(client, previous);
      const unsubscribe = view.subscribe(() => undefined);
      try {
        const oldRefresh = view.refetch();
        const oldSignal = fetchRider.mock.calls[0][1]?.signal;
        view.setOptions(next);
        old.resolve(rider(riderId, true, 'stale@example.test'));
        await oldRefresh;

        expect(oldSignal?.aborted).toBe(true);
        expect(view.getCurrentResult().data).toEqual(nextRider);
        expect(client.getQueryData(next.queryKey)).toEqual(nextRider);
      } finally {
        unsubscribe();
      }
    },
  );
});
