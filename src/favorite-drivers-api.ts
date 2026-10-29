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

export interface FavoriteRelation {
  id: string;
  status: 'active' | 'pending';
  createdAt: string;
  riderId: string;
  riderName: string;
  riderPhone: string | null;
  riderEmail: string | null;
  driverId: string;
  driverName: string;
  driverPhone: string | null;
  driverEmail: string | null;
}

export interface FavoriteRelationsQuery {
  search: string;
  status: 'all' | 'active' | 'pending';
  page: number;
  pageSize: number;
}

export interface FavoriteRelationsResponse {
  items: FavoriteRelation[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  activeCount: number;
  pendingCount: number;
}

export async function getFavoriteRelations(
  query: FavoriteRelationsQuery,
  signal?: AbortSignal,
): Promise<FavoriteRelationsResponse> {
  const response = await api.get<FavoriteRelationsResponse>(
    '/admin/relations/favorite-drivers',
    { params: query, signal },
  );
  return response.data;
}

export async function removeFavoriteRelation(
  relation: FavoriteRelation,
): Promise<void> {
  if (relation.status === 'active') {
    await api.delete(
      `/admin/relations/favorite-drivers/${encodeURIComponent(relation.id)}`,
    );
  } else {
    await api.post(
      `/admin/relations/favorite-driver-requests/${encodeURIComponent(relation.id)}/cancel`,
    );
  }
}
