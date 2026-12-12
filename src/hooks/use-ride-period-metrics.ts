import { useQuery } from '@tanstack/react-query';
import { getRideActivity } from '../api';
import type { AdminPeriodBounds } from '../utils/admin-periods';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';
import {
  addPeriodRide,
  createRidePeriodMetrics,
} from '../utils/ride-period-metrics';

export function useRidePeriodMetrics(
  bounds: AdminPeriodBounds,
  scope: 'corporate' | 'normal',
  enabled = true,
  refetchInterval: number = adminPollingTiers.standard,
) {
  const { fromUtc, toUtc } = bounds;
  return useQuery({
    queryKey: [
      ...adminQueryKeys.rideActivity.all,
      'periodMetrics',
      { fromUtc, toUtc, scope },
    ],
    queryFn: async ({ signal }) => {
      const metrics = createRidePeriodMetrics();
      let page = 1;
      let totalPages = 1;
      do {
        const response = await getRideActivity(
          {
            page,
            pageSize: 200,
            activityType: 'ride',
            status: 'all',
            sortOrder: 'asc',
            fromUtc,
            toUtc,
            scope,
            toExclusive: true,
          },
          signal,
        );
        for (const item of response.items) {
          if (item.activityType === 'ride')
            addPeriodRide(metrics, item.ride, bounds);
        }
        totalPages = response.totalPages;
        page++;
      } while (page <= totalPages);
      return metrics;
    },
    enabled: enabled && !bounds.error,
    staleTime: adminPollingTiers.realtime,
    refetchInterval,
  });
}
