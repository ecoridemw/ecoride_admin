import type { FleetDriverSummary, FleetVehicle } from '../types';

export function fleetDriverName(driver: FleetDriverSummary): string {
  return driver.name?.trim() || '—';
}

export function fleetDriverInitials(driver: FleetDriverSummary): string {
  return fleetDriverName(driver)
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}

export function fleetVehicleDriverName(vehicle: FleetVehicle): string | null {
  return vehicle.currentDriverName?.trim() || null;
}
