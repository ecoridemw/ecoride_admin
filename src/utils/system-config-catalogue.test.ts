import { describe, expect, it } from 'vitest';
import type { ConfigCatalogueEntry, SystemConfiguration } from '../api';
import {
  catalogueRows, configGroupTabs, configMatches, configOptions, configSource, SOURCE_UNKNOWN,
} from './system-config-catalogue';
import { getConfigEdit } from './system-config-display';

function entry(key: string): ConfigCatalogueEntry {
  return {
    key, label: 'Arrival: entry gate', description: 'Require a fresh fix at pickup',
    layer: 'db', category: 'Ride Actions', dataType: 'bool', defaultValue: 'true',
  };
}

const gate = entry('RideActions:ArrivalGateEnabled');
const stored: SystemConfiguration = {
  ...gate, id: 'saved', isActive: true, value: 'false', effectiveSource: 'database',
  createdAt: 'created', updatedAt: 'reviewed', description: 'Local description',
};

describe('General Settings catalogue', () => {
  it('uses the same groups for tabs and Add and puts the selected group first in Add', () => {
    const entries = [
      'Dispatch:FirstRoundMinutes', 'RideStops:CompletionRadiusMeters',
      'Features:DriverAutomaticTripTransitionsEnabled', 'AutomaticTrip:PickupRouteDeviationMeters',
      'WaitingFee:Enabled', 'Disbursements:Enabled', 'DriverPresence:OnlinePresenceType',
      'Rider:TripBannerInversionEnabled', 'Maps:StopDotUxStyle', 'SpecialRewards:RequireSecondApproval',
      'Safety:DistressPhoneNumber', 'NewNamespace:FutureKey',
    ].map(entry);
    const tabs = configGroupTabs(entries);
    expect(tabs.map(tab => tab.label)).toEqual([
      'All', 'Dispatch', 'Ride Actions', 'Automatic Trips', 'Fares & Fees', 'Payments & Payouts',
      'Drivers', 'Rider Experience', 'Maps & Tracking', 'Promotions', 'Safety & Support', 'Platform',
    ]);
    expect(tabs[0].count).toBe(entries.length);
    expect(tabs[3].count).toBe(2);
    expect([...new Set(configOptions(entries, 'All').map(option => option.group))])
      .toEqual(tabs.slice(1).map(tab => tab.label));
    expect(configOptions(entries, 'Safety & Support')[0].value).toBe('Safety:DistressPhoneNumber');
  });

  it('keeps campaign rules in Driver Promotions and its shared controls out of generic Add', () => {
    const shared = entry('DriverPromotions:ShowSubscriptionPreference');
    const entries = [
      shared, entry('ShortRidesChampion:WinnerCount'), entry('MostRidesCampaign:AwardMonth'),
      { ...entry('AnotherCampaign:Enabled'), campaignManaged: true },
    ];
    const saved = [
      { ...stored, key: 'MostRidesCampaign:Enabled' },
      { ...stored, key: 'AnotherCampaign:Enabled' },
      { ...stored, key: 'Future:Flag', campaignManaged: true },
    ];
    expect(catalogueRows(entries, saved).map(row => row.key)).toEqual([shared.key]);
    expect(configOptions(entries, 'Promotions')).toEqual([]);
  });

  it('resolves a deployment override without mutating defaults and honours saved values', () => {
    const overridden = { ...gate, fallbackSource: 'environment' as const, deploymentValue: 'false' };
    const [fallback] = catalogueRows([overridden], []);
    expect(fallback.value).toBe('false');
    expect(configSource(fallback)).toBe('Deployment override');
    expect(getConfigEdit(fallback, undefined)).toEqual({ operation: 'create' });
    expect(getConfigEdit(fallback, stored)).toBeNull();
    const [original] = catalogueRows([{ ...gate, fallbackSource: 'default' }], []);
    expect(original.value).toBe('true');
    expect(configSource(original)).toBe('Default');
    expect(catalogueRows([overridden], [stored])).toEqual([stored]);
    expect(configSource(stored)).toBe('Database override');
    expect(configSource({ ...stored, isActive: false, effectiveSource: 'default' })).toBe('Default');
  });

  it('names no default while the API does not say where the value comes from', () => {
    const [row] = catalogueRows([gate], []);
    expect(row.value).toBe('');
    expect(row.effectiveValue).toBe('');
    expect(configSource(row)).toBe(SOURCE_UNKNOWN);
    expect(configOptions([gate], 'All')[0].description).not.toContain('default');
    expect(configOptions([{ ...gate, fallbackSource: 'default' }], 'All')[0].description).toContain('default true');
    // The server reads these only from a saved entry, so their default is the value it uses.
    const [promotion] = catalogueRows([entry('DriverPromotions:Enabled')], []);
    expect(promotion.value).toBe('true');
    expect(configSource(promotion)).toBe('Default');
    expect(configSource(stored)).toBe('Database override');
  });

  it('does not substitute the default for a withheld deployment string', () => {
    const [row] = catalogueRows([{ ...gate, dataType: 'string', fallbackSource: 'environment' }], []);
    expect(row.value).toBe('');
    expect(configSource(row)).toBe('Deployment override');
  });

  it('matches keys, labels and both saved and catalogue descriptions', () => {
    for (const text of [gate.key, ' ARRIVAL: entry ', 'fresh fix', 'local DESCRIPTION', 'Ride Actions']) {
      expect(configMatches(stored, gate, gate.category, text)).toBe(true);
    }
    expect(configMatches(stored, gate, gate.category, 'payout')).toBe(false);
    const [option] = configOptions([gate], 'All');
    expect(option.description).toContain(gate.key);
    expect(option.searchText).toContain(gate.description);
    expect(option.label).toContain(gate.label);
  });
});
