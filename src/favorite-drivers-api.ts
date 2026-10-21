import api from './api';

export interface FavoriteDriverMetrics {
  totalTrips: number;
  totalKm: number;
  totalSeconds: number;
  totalSpent: number;
  averageRatingGiven: number | null;
  averageRatingReceived: number | null;
  includesEstimates: boolean;
}
export interface RiderFavoriteDrivers {
  drivers: {
    id: string;
    addedAt: string;
    canRequest: boolean;
    driver: {
      id: string;
      firstName: string;
      lastName: string;
      status: string;
    };
    metrics: FavoriteDriverMetrics;
  }[];
  requests: {
    id: string;
    driverId: string;
    driverName: string;
    status: string;
    createdAt: string;
    decidedAt: string | null;
    reminderAvailableAt: string;
  }[];
}
export async function getRiderFavoriteDrivers(
  riderId: string,
  signal?: AbortSignal,
): Promise<RiderFavoriteDrivers> {
  const response = await api.get<RiderFavoriteDrivers>(
    `/admin/riders/${riderId}/favorite-drivers`,
    { signal },
  );
  return response.data;
}
