import axios from 'axios';
import type { VehicleRegisterQuery } from '../api';
import type {
  Driver,
  DriverVehicleRequest,
  Vehicle,
  VehicleRequest,
} from '../types';
import { dateInBusinessTimezone } from './corporate-reporting';
import { formatDate } from './formatters';

export function registerDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return formatDate(`${dateInBusinessTimezone(date)}T00:00:00`, {
    mode: 'date',
  });
}

export function vehicleEditRequest(vehicle: Vehicle): VehicleRequest {
  return {
    make: vehicle.make,
    model: vehicle.model,
    year: vehicle.year,
    color: vehicle.color,
    licensePlate: vehicle.licensePlate,
    licensePlateColor: vehicle.licensePlateColor,
    vehicleType: vehicle.vehicleType,
    capacity: vehicle.capacity,
  };
}

export function vehicleActionError(error: unknown, fallback: string): string {
  if (!axios.isAxiosError(error)) return fallback;
  if (error.response?.status === 403)
    return 'You do not have permission to manage this vehicle.';
  if (error.response?.status === 404)
    return 'Vehicle information is unavailable. Refresh the page and try again.';
  // Only expected validation failures may supply user-facing detail. Provider and
  // server failures use a stable message, never a raw exception or stack trace.
  if (error.response?.status === 400 || error.response?.status === 409) {
    const data: unknown = error.response.data;
    if (data && typeof data === 'object') {
      const message =
        'error' in data ? data.error : 'message' in data ? data.message : null;
      if (typeof message === 'string' && message.trim()) return message;
    }
  }
  return fallback;
}

export function reconcileVehicleRegister<T extends { id: string }>(
  query: VehicleRegisterQuery,
  data: { items: T[]; totalPages: number } | undefined,
  selectedId: string | undefined,
) {
  const page = data
    ? Math.min(query.page, Math.max(1, data.totalPages))
    : query.page;
  return {
    query: page === query.page ? query : { ...query, page },
    selected:
      page === query.page && selectedId
        ? data?.items.find((item) => item.id === selectedId)
        : undefined,
  };
}

export function driverVehicleCards(
  driver: Pick<Driver, 'id' | 'vehicles' | 'guestVehicles'>,
) {
  const cards = new Map<
    string,
    { vehicle: Vehicle; primaryDriverId: string }
  >();
  for (const vehicle of driver.vehicles) {
    cards.set(vehicle.id, { vehicle, primaryDriverId: driver.id });
  }
  for (const vehicle of driver.guestVehicles ?? []) {
    if (
      !vehicle.primaryDriverId?.trim() ||
      !vehicle.id ||
      cards.has(vehicle.id)
    )
      continue;
    cards.set(vehicle.id, {
      vehicle,
      primaryDriverId: vehicle.primaryDriverId,
    });
  }
  return Array.from(cards.values());
}

export function registerUpdateNotice(
  title: string,
  refreshSucceeded: boolean,
  visible: boolean,
) {
  if (!refreshSucceeded)
    return {
      title,
      tone: 'warning' as const,
      description: 'We could not refresh the vehicle register. Please retry.',
    };
  if (!visible)
    return {
      title,
      tone: 'success' as const,
      description: 'The vehicle is no longer visible on this page.',
    };
  return null;
}

/** Whether a request that waits for our review brings a new document of this type for this vehicle. */
export function requestBringsDocument(
  request: DriverVehicleRequest,
  vehicle: Vehicle,
  type: 'cof' | 'insurance',
  driverId?: string,
): boolean {
  return (
    request.status === 'pending' &&
    // An add for the same driver and plate reuses this vehicle on approval.
    (request.requestType === 'update'
      ? request.vehicleId === vehicle.id
      : request.requestType === 'add' &&
        Boolean(driverId) &&
        request.driverId === driverId &&
        (request.licensePlate ?? '').trim().toUpperCase() ===
          vehicle.licensePlate.trim().toUpperCase()) &&
    Boolean(
      type === 'cof' ? request.cofPictureUrl : request.insurancePictureUrl,
    )
  );
}
