import { describe, expect, it } from 'vitest';
import {
  driverVehicleCards,
  reconcileVehicleRegister,
  registerDate,
  registerUpdateNotice,
} from './admin-vehicle';

describe('vehicle register dates', () => {
  it('changes the display day at midnight in Malawi', () => {
    expect(registerDate('2026-12-31T21:59:59Z')).toBe('31-12-2026');
    expect(registerDate('2026-12-31T22:00:00Z')).toBe('01-01-2027');
  });

  it('leaves missing and invalid timestamps unknown', () => {
    expect(registerDate(null)).toBe('—');
    expect(registerDate('invalid')).toBe('—');
  });
});

describe('vehicle register refresh', () => {
  const query = {
    page: 3,
    pageSize: 10,
    search: 'ABC',
    status: 'active',
    sharing: 'shared',
    sortBy: 'licensePlate',
    sortDirection: 'asc',
  } as const;
  const vehicle = { id: 'edited' };

  it('drops a vehicle that moved off the page after a plate edit', () => {
    const result = reconcileVehicleRegister(
      query,
      { items: [{ id: 'another' }], totalPages: 3 },
      vehicle.id,
    );
    expect(result.selected).toBeUndefined();
    expect(result.query).toBe(query);
  });

  it('keeps the refreshed vehicle when still visible', () => {
    const result = reconcileVehicleRegister(
      query,
      { items: [vehicle], totalPages: 3 },
      vehicle.id,
    );
    expect(result.selected).toBe(vehicle);
  });

  it.each([
    [2, 2],
    [0, 1],
  ])(
    'preserves filters and sort when the result shrinks to %i pages',
    (totalPages, page) => {
      const result = reconcileVehicleRegister(
        query,
        { items: [], totalPages },
        vehicle.id,
      );
      expect(result.query).toEqual({ ...query, page });
      expect(result.selected).toBeUndefined();
    },
  );

  it('disables edits without current data and leaves the page alone', () => {
    const result = reconcileVehicleRegister(query, undefined, vehicle.id);
    expect(result.query).toBe(query);
    expect(result.selected).toBeUndefined();
  });
});

describe('driver vehicle cards', () => {
  const guest = {
    id: 'vehicle',
    make: 'Toyota',
    model: 'Vitz',
    year: 2020,
    color: 'White',
    licensePlate: 'ABC123',
    licensePlateColor: 'blackwhite',
    vehicleType: 'compact',
    capacity: 4,
    isActive: true,
    createdAt: '2025-01-01',
    primaryDriverId: 'primary',
    isShared: true,
  } as const;

  it('shows a shared vehicle on a guest-only profile without changing ownership', () => {
    const profile = { id: 'guest', vehicles: [], guestVehicles: [guest] };
    expect(driverVehicleCards(profile)).toEqual([
      { vehicle: guest, primaryDriverId: 'primary' },
    ]);
    expect(profile.vehicles).toEqual([]);
  });

  it('supports older responses without guest vehicles', () => {
    expect(driverVehicleCards({ id: 'driver', vehicles: [] })).toEqual([]);
  });

  it('skips guest records without a primary driver', () => {
    expect(
      driverVehicleCards({
        id: 'guest',
        vehicles: [],
        guestVehicles: [{ ...guest, primaryDriverId: '' }],
      }),
    ).toEqual([]);
  });

  it('keeps owned entries first and suppresses duplicate assignments', () => {
    const owned = { ...guest, id: 'owned', isShared: false };
    expect(
      driverVehicleCards({
        id: 'driver',
        vehicles: [owned],
        guestVehicles: [guest, guest, { ...guest, id: owned.id }],
      }),
    ).toEqual([
      { vehicle: owned, primaryDriverId: 'driver' },
      { vehicle: guest, primaryDriverId: 'primary' },
    ]);
  });
});

describe('register update notices', () => {
  it('reports failed refresh separately from a confirmed removal', () => {
    expect(
      registerUpdateNotice('Vehicle updated.', false, false),
    ).toMatchObject({
      title: 'Vehicle updated.',
      tone: 'warning',
      description: expect.stringContaining('could not refresh'),
    });
    expect(registerUpdateNotice('Vehicle updated.', true, false)).toMatchObject(
      {
        tone: 'success',
        description: expect.stringContaining('no longer visible'),
      },
    );
    expect(registerUpdateNotice('Vehicle updated.', true, true)).toBeNull();
  });
});
