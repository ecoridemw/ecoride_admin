import { describe, expect, it } from 'vitest';
import {
  fleetDriverInitials,
  fleetDriverName,
  fleetVehicleDriverName,
} from './fleet-names';

describe('fleet driver list', () => {
  // GET /fleets/{id}/drivers returns a projection, not the manager directory DTO.
  const driver = {
    id: 'driver',
    userId: 'user',
    name: 'Test Middle Driver',
    email: null,
    phone: null,
    status: 'offline' as const,
    rating: 5,
    totalTrips: 0,
    isApproved: true,
    vehicle: null,
    createdAt: '2026-01-01T00:00:00.0000000Z',
  };

  it('keeps the full name and uses the first two words for initials', () => {
    expect(fleetDriverName(driver)).toBe('Test Middle Driver');
    expect(fleetDriverInitials(driver)).toBe('TM');
  });

  it('handles a single name with surrounding spaces', () => {
    const row = { ...driver, name: ' test ' };
    expect(fleetDriverName(row)).toBe('test');
    expect(fleetDriverInitials(row)).toBe('T');
  });

  it('shows a dash when both parts of the name are blank', () => {
    const row = { ...driver, name: ' ' };
    expect(fleetDriverName(row)).toBe('—');
    expect(fleetDriverInitials(row)).toBe('—');
  });
});

describe('fleet vehicle list', () => {
  const vehicle = {
    id: 'vehicle',
    vehicleCode: 'TEST-01',
    make: 'Test',
    model: 'Model',
    year: 2026,
    color: 'White',
    licensePlate: 'TEST',
    vehicleType: 'sedan',
    isActive: true,
    currentDriverName: 'Test Driver',
  };

  it('reads the current driver from FleetVehicleSummary', () => {
    expect(fleetVehicleDriverName(vehicle)).toBe('Test Driver');
  });

  it.each([null, '', ' '])('has no driver line for %j', (currentDriverName) => {
    expect(fleetVehicleDriverName({ ...vehicle, currentDriverName })).toBeNull();
  });
});
