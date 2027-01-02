import { useQuery } from '@tanstack/react-query';
import { getAdminShellSummary } from '../api';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';
import { offersFeature, type OfferedFeature } from '../utils/offered-features';

/**
 * Whether our server offers a feature. It reads the summary that the sidebar
 * already loads, so a server without the feature is never asked for it. After
 * a failed request the last answer counts.
 */
export function useOfferedFeature(feature: OfferedFeature): boolean {
  const { data } = useQuery({
    queryKey: adminQueryKeys.shell.summary,
    queryFn: getAdminShellSummary,
    staleTime: adminPollingTiers.standard,
  });
  return offersFeature(data, feature);
}
