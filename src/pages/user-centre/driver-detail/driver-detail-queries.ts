import { useQuery } from '@tanstack/react-query';
import {
  getAdminDriverAppSettings,
  getDriverAppVersionPolicy,
  getDriverComplianceSummary,
  getDriverPerformance,
  getLiveRides,
} from '../../../api';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../../../utils/admin-query';
import { ENGAGED_RIDE_STATUSES } from './driver-detail-model';

/** One shared poll of the settings the driver app reports (GET /api/admin/drivers/{id}/app-settings). */
export function useDriverAppSettings(driverId: string) {
  return useQuery({
    queryKey: adminQueryKeys.drivers.appSettings(driverId),
    queryFn: ({ signal }) => getAdminDriverAppSettings(driverId, signal),
    refetchInterval: adminPollingTiers.standard,
    refetchIntervalInBackground: false,
    staleTime: adminPollingTiers.standard,
    retry: false,
  });
}

export function useDriverAppVersionPolicy() {
  return useQuery({
    queryKey: adminQueryKeys.configs.driverAppVersionPolicy,
    queryFn: getDriverAppVersionPolicy,
  });
}

/** Holds the block our daily check sets for expired documents. Its key lies under the driver, so each action renews it. */
export function useDriverCompliance(driverId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...adminQueryKeys.drivers.byId(driverId), 'compliance'],
    queryFn: () => getDriverComplianceSummary(driverId),
    enabled,
    staleTime: 30_000,
  });
}

export function useDriverAllTimePerformance(driverId: string) {
  return useQuery({
    queryKey: ['driverPerformance', driverId, 'all'],
    queryFn: ({ signal }) => getDriverPerformance(driverId, 'all', signal),
    staleTime: 30_000,
  });
}

/**
 * The rides the driver has accepted or drives now. We ask for rides, not for the tracking snapshot:
 * our server logs each reading of that snapshot as access to the driver's location.
 */
export function useDriverCurrentRides(driverId: string) {
  const params = {
    driverId,
    status: ENGAGED_RIDE_STATUSES.join(','),
    liveOnly: true,
    limit: 5,
    pageSize: 5,
  };
  return useQuery({
    queryKey: [...adminQueryKeys.dashboard.liveRides, params],
    queryFn: () => getLiveRides(params),
    // Deactivate waits for this answer, so without a network it has to fail and not wait for the network.
    networkMode: 'always',
    retry: shouldRetryAdminQuery,
    staleTime: 0,
    refetchInterval: adminPollingTiers.standard,
    refetchIntervalInBackground: false,
  });
}
