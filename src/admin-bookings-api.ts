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
    await api.get<BookingRider[]>(
      '/admin/ride-bookings/riders',
      {
        params: { search },
        signal,
      },
    )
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
export const estimateAdminBooking = async (
  request: BookingRequest,
) =>
  (
    await api.post<BookingEstimate>(
      '/admin/ride-bookings/estimate',
      request,
    )
  ).data;
export const createAdminBooking = async (
  request: BookingRequest,
) =>
  (
    await api.post<BookingResult>(
      '/admin/ride-bookings',
      request,
    )
  ).data;
export const getAdminBooking = async (id: string) =>
  (
    await api.get<BookingResult>(
      `/admin/ride-bookings/${encodeURIComponent(id)}`,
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
export const getBookingPlace = async (
  id: string,
): Promise<BookingLocation> => {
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
