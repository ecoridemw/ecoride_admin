import axios from 'axios';
import type { Vehicle, VehicleRequest } from '../types';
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
