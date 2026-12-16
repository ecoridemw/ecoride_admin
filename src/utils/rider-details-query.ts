import { queryOptions } from '@tanstack/react-query';
import { getRider } from '../api';
import { adminQueryKeys } from './admin-query';

const riderGuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeRiderId(id: string): string {
  return riderGuidPattern.test(id) ? id.toLowerCase() : id;
}

export function riderDetailsQueryOptions(
  riderId: string,
  loginSessionId: string | null,
) {
  const id = normalizeRiderId(riderId);
  return queryOptions({
    queryKey: [...adminQueryKeys.riders.byId(id), loginSessionId] as const,
    queryFn: async ({ signal }) => {
      const rider = await getRider(id, {
        signal,
        adminLoginSessionId: loginSessionId ?? undefined,
      });
      if (normalizeRiderId(rider.id) !== id) {
        throw new Error('Rider details did not match the requested rider.');
      }
      return rider;
    },
    gcTime: 0,
    staleTime: 30_000,
  });
}
