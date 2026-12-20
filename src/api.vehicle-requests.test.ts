import { describe, expect, it } from 'vitest';
import { mapVehicleRequestToUi } from './api';

describe('vehicle request plate colour', () => {
  const request = {
    id: 'request',
    driverId: 'driver',
    driverName: 'Test Driver',
    requestType: 'add',
    status: 'pending',
    isFleetVehicle: false,
    licensePlate: 'LL 1234',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  it.each(['blackwhite', null])('preserves %j', (licensePlateColor) => {
    const result = mapVehicleRequestToUi({ ...request, licensePlateColor });
    expect(result.licensePlateColor).toBe(licensePlateColor);
  });

  it('leaves a missing colour undefined', () => {
    expect(mapVehicleRequestToUi(request).licensePlateColor).toBeUndefined();
  });
});
