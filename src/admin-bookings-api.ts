import api from './api';

export type BookingPassenger = {
  userId?: string;
  phone?: string;
  name?: string;
  createAccount?: boolean;
};
export type BookingRider = {
  userId: string;
  name: string;
  phone: string;
  isCorporate: boolean;
};
export type BookingLocation = {
  latitude: number;
  longitude: number;
  address: string;
  placeId?: string;
  name?: string;
};
/**
 * Special reward (non-withdrawable ride credit) for the lead rider. Absent means no reward; the API
 * refuses it on corporate bookings and checks the amount against `AdminBooking:MaxPreparedRewardMwk`.
 */
export type BookingPreparedReward = {
  amountMwk: number;
  /** When true and the ride is cancelled, the unused part of the reward is taken back. */
  removeIfNotHonored: boolean;
};
export type BookingRequest = {
  idempotencyKey: string;
  kind: 'individual' | 'group' | 'corporate';
  leadPassenger: BookingPassenger;
  passengers: BookingPassenger[];
  corporatePayerUserId?: string;
  maximumFare?: number;
  ride: {
    origin: BookingLocation;
    destination: BookingLocation;
    stops: BookingLocation[];
    rideType: string;
    paymentType: string;
    mobileMoneyProviderCode?: string;
    mobileMoneyPhoneNumber?: string;
    scheduledAt?: string;
    driverSelectionMode: string;
    selectedDriverId?: string;
    corporateRidePurpose?: string;
    corporateCostCentreCode?: string;
    autoApplyRideHubBalance: boolean;
  };
  preparedReward?: BookingPreparedReward;
};
/** `state` is prepared, credited, discarded or revoked (booking), or pending_approval or rejected (held). */
export type BookingRewardStatus = {
  amountMwk: number;
  state: string;
  removeIfNotHonored: boolean;
  creditedAt?: string | null;
  appliedToRideMwk?: number | null;
  revokedMwk?: number | null;
  revokedAt?: string | null;
  authorizedByUserId?: string | null;
};
/** A place on the booking route: pickup, a stop or the drop-off. */
export type BookingRoutePoint = {
  label?: string | null;
  latitude: number;
  longitude: number;
};
export type BookingRoutePlaces = {
  pickup: BookingRoutePoint;
  stops: BookingRoutePoint[];
  dropoff: BookingRoutePoint;
};
export type BookingResult = {
  bookingId: string;
  rideId: string;
  kind: string;
  status: string;
  /** Payable after wallet and promotion funding. */
  fare: number;
  paymentType: string;
  /** Fare composition (additive): the full cost and how it is funded. */
  serviceFare?: number | null;
  originalFare?: number | null;
  walletApplied?: number | null;
  promoDiscount?: number | null;
  corporateUserId?: string | null;
  /** Set when a reward is attached. A held booking has status `pending_approval` and no ride. */
  preparedReward?: BookingRewardStatus | null;
  invitations: {
    id: string;
    name: string;
    maskedPhone: string;
    isLead: boolean;
    setupRequested: boolean;
    deliveryStatus: string;
    lastDeliveryAttemptAt?: string;
  }[];
};
/** The quote's pricing: `totalFare` is payable after wallet and promotion funding. */
export type BookingQuotePricing = {
  totalFare: number;
  /** Fare before promotion and wallet funding; set when either applies. */
  originalFare?: number | null;
  promoDiscount?: number;
  /** Wallet balance (referral, restricted and RideHub) applied to the quote. */
  referralBalanceUsed?: number;
  outstandingBalanceApplied?: number;
};
export type BookingEstimate = {
  expiresAt?: string;
  /** Pickup, stops and drop-off with label and coordinates, for the review panel. */
  places?: BookingRoutePlaces | null;
  options: {
    rideType: string;
    pricing: BookingQuotePricing;
  }[];
};
export const searchBookingRiders = async (
  search: string,
  signal?: AbortSignal,
) =>
  (
    await api.get<BookingRider[]>('/admin/ride-bookings/riders', {
      params: { search },
      signal,
    })
  ).data;
export const searchBookingDrivers = async (
  search: string,
  partySize: number,
  corporatePayerUserId?: string,
  signal?: AbortSignal,
  rideType?: string,
) =>
  (
    await api.get<
      {
        driverId: string;
        name: string;
        vehicle: string;
        capacity: number;
      }[]
    >('/admin/ride-bookings/drivers', {
      params: {
        search,
        partySize,
        corporatePayerUserId,
        rideType,
      },
      signal,
    })
  ).data;
export const estimateAdminBooking = async (request: BookingRequest) =>
  (await api.post<BookingEstimate>('/admin/ride-bookings/estimate', request))
    .data;
export const createAdminBooking = async (request: BookingRequest) =>
  (await api.post<BookingResult>('/admin/ride-bookings', request)).data;
export const getAdminBooking = async (id: string) =>
  (
    await api.get<BookingResult>(
      `/admin/ride-bookings/${encodeURIComponent(id)}`,
    )
  ).data;
/** A reward booking held for a super administrator. `id` is also the booking id once approved. */
export type PendingBookingItem = {
  id: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  /** Can no longer be approved (too old, or its scheduled pickup has passed). */
  isStale: boolean;
  requesterUserId: string;
  requesterName: string;
  kind: string;
  leadName: string;
  leadMaskedPhone: string;
  passengerCount: number;
  rewardAmountMwk: number;
  removeIfNotHonored: boolean;
  rideType: string;
  paymentType: string;
  maximumFare?: number | null;
  scheduledAt?: string | null;
  pickup: BookingRoutePoint;
  stops: BookingRoutePoint[];
  dropoff: BookingRoutePoint;
  createdAt: string;
  expiresAt: string;
  decidedByUserId?: string | null;
  decidedAt?: string | null;
  rejectionReason?: string | null;
};
/** `pendingCount` counts bookings that can still be approved (the tab badge). */
export type PendingBookingList = {
  pendingCount: number;
  items: PendingBookingItem[];
};
/** System configuration key for the largest reward one booking may carry. */
export const BOOKING_REWARD_MAX_CONFIG_KEY = 'AdminBooking:MaxPreparedRewardMwk';
/** Rendered route image (PNG) for the review step's quote. Answers 503 when the image is unavailable. */
export const getBookingQuoteRouteImage = async (
  request: BookingRequest,
  signal?: AbortSignal,
) =>
  (
    await api.post<Blob>('/admin/ride-bookings/route-image', request, {
      responseType: 'blob',
      signal,
    })
  ).data;
export const getPendingBookings = async (signal?: AbortSignal) =>
  (
    await api.get<PendingBookingList>('/admin/ride-bookings/pending', {
      signal,
    })
  ).data;
export const getPendingBooking = async (id: string, signal?: AbortSignal) =>
  (
    await api.get<PendingBookingItem>(
      `/admin/ride-bookings/pending/${encodeURIComponent(id)}`,
      { signal },
    )
  ).data;
export const getPendingBookingRouteImage = async (
  id: string,
  signal?: AbortSignal,
) =>
  (
    await api.get<Blob>(
      `/admin/ride-bookings/pending/${encodeURIComponent(id)}/route-image`,
      { responseType: 'blob', signal },
    )
  ).data;
export const approvePendingBooking = async (id: string) =>
  (
    await api.post<BookingResult>(
      `/admin/ride-bookings/pending/${encodeURIComponent(id)}/approve`,
    )
  ).data;
export const rejectPendingBooking = async (id: string, reason: string) =>
  (
    await api.post<PendingBookingItem>(
      `/admin/ride-bookings/pending/${encodeURIComponent(id)}/reject`,
      { reason },
    )
  ).data;
export const revokeBookingReward = async (id: string, reason: string) =>
  (
    await api.post<BookingResult>(
      `/admin/ride-bookings/${encodeURIComponent(id)}/reward/revoke`,
      { reason },
    )
  ).data;
export const resendBookingInvitation = async (
  id: string,
  invitationId: string,
) =>
  (
    await api.post<BookingResult>(
      `/admin/ride-bookings/${encodeURIComponent(id)}/invitations/${encodeURIComponent(invitationId)}/resend`,
    )
  ).data;
export const searchBookingPlaces = async (
  input: string,
  signal?: AbortSignal,
) =>
  (
    await api.get<{
      predictions: {
        placeId: string;
        description: string;
      }[];
    }>('/places/autocomplete', {
      params: { input },
      signal,
    })
  ).data.predictions;
export const getBookingPlace = async (id: string): Promise<BookingLocation> => {
  const { data } = await api.get<{
    latitude: number;
    longitude: number;
    formattedAddress: string;
  }>(`/places/details/${encodeURIComponent(id)}`);
  return {
    latitude: data.latitude,
    longitude: data.longitude,
    address: data.formattedAddress,
    placeId: id,
  };
};
