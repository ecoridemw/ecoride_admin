import { describe, expect, it } from 'vitest';
import { validateConfigValue } from './system-configs-page';

const pickupRouteDeviation = 'AutomaticTrip:PickupRouteDeviationMeters';

describe('automatic pickup route deviation', () => {
  it.each(['50', '80', '100'])('accepts %s metres', (value) => {
    expect(validateConfigValue(pickupRouteDeviation, 'int', value)).toBeNull();
  });

  it.each(['', ' ', '49', '50.5', '80.0', '8e1', '0x50', '101'])('rejects %j', (value) => {
    expect(validateConfigValue(pickupRouteDeviation, 'int', value)).toBe(
      'Automatic pickup route deviation must be a whole number from 50 to 100 metres.',
    );
  });

  it('keeps the zone and departure distance on their own ranges', () => {
    expect(validateConfigValue('AutomaticTrip:ZoneRadiusMeters', 'int', '30')).toBeNull();
    expect(validateConfigValue('AutomaticTrip:DropoffDepartureMeters', 'int', '1000')).toBeNull();
  });
});
