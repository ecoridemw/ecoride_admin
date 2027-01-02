import type { AdminShellSummary } from '../types';

/** Parts of the admin portal that only a newer API has. */
export type OfferedFeature = 'linked_cases' | 'server_load' | 'sms_providers';

/** An API without the list, or a summary that we do not have, offers nothing. */
export const offersFeature = (
  summary: Pick<AdminShellSummary, 'features'> | undefined,
  feature: OfferedFeature,
): boolean =>
  Array.isArray(summary?.features) && summary.features.includes(feature);
