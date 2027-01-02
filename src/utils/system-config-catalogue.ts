import type { ConfigCatalogueEntry, SystemConfiguration } from '../api';
import {
  configOptionLabel,
  getConfigDisplayDescription,
  getConfigDisplayLabel,
  isCatalogueConfig,
  isDriverPromotionCampaignConfig,
  isDriverPromotionsConfig,
  isStagedConfigCreate,
} from './system-config-display';

// A key's namespace is more stable than its editable description or translated label.
// Classify specific features before broader namespaces such as Driver and Platform.
const groups = [
  ['Dispatch', /^(Dispatch:|DriverMatching:|AcceptanceThreshold$)/i],
  ['Ride Actions', /^(RideActions:|RideStops:|RideTypeChanges:|GroupRides:|Features:GroupRides)/i],
  ['Automatic Trips', /^(AutomaticTrip:|DriverAutomaticTripTransitions:|Features:DriverAutomaticTripTransitions)/i],
  ['Fares & Fees', /^(CancellationPenalty:|WaitingFee:|OverDrivenDistanceMultiplier$|Rides:LockUnderdriving|Platform:.*CommissionRate|Payments:MobileMoneyFeeRate)/i],
  ['Payments & Payouts', /^(Payments:|WalletWithdrawals:|Disbursements:)/i],
  ['Drivers', /^(Drivers?:|Driver(App|Registration|Presence|Ranking|AutoRating|Rating|Version)|CorporateDriverHub:|Vehicles:|VehicleCatalog:|(Current|Latest|Minimum)DriverAppVersion|EnforceMinimumDriverVersion)/i],
  ['Rider Experience', /^(Account:|Home:|Rider:|Nudges:|Features:FavoriteDriver(?!.*PhoneNumberHiding))/i],
  ['Maps & Tracking', /^(Maps:|GoogleMaps:|DriverHotspots:|Tracking:|Ecoride:MalawiGeofence:)/i],
  ['Promotions', /^(DriverPromotions:|SpecialRewards:|AdminBooking:MaxPreparedReward|Showcase:|Promotions:)/i],
  ['Safety & Support', /^(Safety:|Support:|Sms:|NotifyPrimaryAdminOperations|Features:.*(PhoneNumberHiding|WidgetMessages))/i],
] as const;

export type ConfigGroup = typeof groups[number][0] | 'Platform';
export const configGroups: ConfigGroup[] = [...groups.map(([name]) => name), 'Platform'];

export function configGroup(key: string): ConfigGroup {
  return groups.find(([, pattern]) => pattern.test(key))?.[0] ?? 'Platform';
}

export function configGroupTabs(rows: readonly Pick<SystemConfiguration, 'key'>[]) {
  const counts = new Map<ConfigGroup, number>();
  for (const { key } of rows) {
    const group = configGroup(key);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return [
    { value: 'All' as const, label: 'All', count: rows.length },
    ...configGroups.filter(group => counts.has(group))
      .map(group => ({ value: group, label: group, count: counts.get(group) })),
  ];
}

export function configMatches(
  row: SystemConfiguration,
  entry: ConfigCatalogueEntry | undefined,
  category: string,
  query: string,
) {
  const text = query.trim().toLowerCase();
  return !text || [
    row.key, configGroup(row.key), category, row.label, entry?.label,
    getConfigDisplayLabel(row.key, row.label || entry?.label),
    getConfigDisplayDescription(row.key, row.description), entry?.description,
  ].some(field => field?.toLowerCase().includes(text));
}

export const SOURCE_UNKNOWN = 'The server does not say yet whether this value was changed.';

/**
 * True when our API does not send where the value of an unsaved setting comes from. Then the default can differ from
 * what the server uses. The Driver Promotions settings are read only from a saved entry, so there the default holds.
 */
export const isSourceUnknown = (entry: ConfigCatalogueEntry) =>
  !entry.fallbackSource && !isDriverPromotionsConfig(entry.key);

/** Empty while we do not know the value that the server uses. */
export function catalogueValue(entry: ConfigCatalogueEntry) {
  if (isSourceUnknown(entry)) return '';
  return entry.fallbackSource === 'environment' ? entry.deploymentValue ?? '' : entry.defaultValue;
}

export function campaignFilter(
  entries: readonly ConfigCatalogueEntry[],
  saved: readonly SystemConfiguration[],
) {
  const managed = new Set([...entries, ...saved].filter(row => row.campaignManaged).map(row => row.key));
  return (key: string) => isDriverPromotionCampaignConfig(key, managed.has(key));
}

export function catalogueRows(
  entries: readonly ConfigCatalogueEntry[],
  saved: readonly SystemConfiguration[],
  campaignConfig = campaignFilter(entries, saved),
): SystemConfiguration[] {
  const rows = new Map(saved
    .filter(row => !campaignConfig(row.key))
    .map(row => [row.key, row]));
  for (const entry of entries) {
    if (rows.has(entry.key) || campaignConfig(entry.key)) continue;
    const value = catalogueValue(entry);
    rows.set(entry.key, {
      id: `catalogue:${entry.key}`, key: entry.key, value,
      label: entry.label, category: entry.category, description: entry.description,
      dataType: entry.dataType, effectiveValue: value, effectiveSource: isSourceUnknown(entry) ? undefined : entry.fallbackSource ?? 'default',
      isActive: false, createdAt: '', updatedAt: '',
    });
  }
  return [...rows.values()];
}

export function configSource(row: SystemConfiguration) {
  if (isStagedConfigCreate(row)) return 'New override';
  if (isCatalogueConfig(row) && !row.effectiveSource) return SOURCE_UNKNOWN;
  if (row.effectiveSource === 'unavailable') return 'Unavailable';
  if (row.effectiveSource === 'environment') return 'Deployment override';
  if (row.effectiveSource === 'default' || isCatalogueConfig(row)) return 'Default';
  return row.effectiveSource === 'database' || row.isActive ? 'Database override' : 'Inactive';
}

export function configOptions(entries: readonly ConfigCatalogueEntry[], preferred: ConfigGroup | 'All') {
  const order = preferred === 'All' ? configGroups : [preferred, ...configGroups.filter(g => g !== preferred)];
  return entries.filter(entry => !isDriverPromotionsConfig(entry.key) &&
    !isDriverPromotionCampaignConfig(entry.key, entry.campaignManaged)).map(entry => {
    const source = entry.fallbackSource === 'environment'
      ? `deployment ${entry.deploymentValue ?? 'override'}`
      : isSourceUnknown(entry) ? '' : `default ${entry.defaultValue}`;
    return {
      value: entry.key,
      group: configGroup(entry.key),
      label: configOptionLabel(entry),
      description: [entry.key, entry.dataType, source].filter(Boolean).join(' · '),
      searchText: `${entry.label} ${entry.description}`,
    };
  }).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.label.localeCompare(b.label));
}
