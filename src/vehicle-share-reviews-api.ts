import api from './api';
import type { VehicleRegisterDriver } from './types';

export interface VehicleShareReview {
  id: string;
  vehicleId: string;
  licensePlate: string;
  licensePlateColor?: string | null;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  color?: string | null;
  capacity?: number | null;
  owner: VehicleRegisterDriver;
  guest: VehicleRegisterDriver;
  createdAt: string;
  acceptedAt?: string | null;
  reviewedAt?: string | null;
  status: string;
  canReview: boolean;
  canReject: boolean;
}

interface ShareReviewQuery {
  status: 'pending' | 'reviewed';
  page: number;
  pageSize: number;
  search?: string;
  countOnly?: boolean;
}

interface ShareReviewPage {
  items: VehicleShareReview[];
  totalCount: number;
  totalPages: number;
  pendingCount: number;
}

export async function getShareReviews(
  params: ShareReviewQuery,
  signal: AbortSignal,
) {
  const response = await api.get<ShareReviewPage>('/vehicle-shares/reviews', {
    params,
    signal,
  });
  return response.data;
}

export async function decideVehicleShare({
  request,
  approved,
}: {
  request: VehicleShareReview;
  approved: boolean;
}) {
  const { data } = await api.post<{ id: string; status: string }>(
    `/vehicle-shares/${encodeURIComponent(request.id)}/review`,
    { approved },
  );
  if (
    data?.id !== request.id ||
    data.status !== (approved ? 'approved' : 'rejected')
  ) {
    throw new Error('We could not confirm the sharing decision.');
  }
}
