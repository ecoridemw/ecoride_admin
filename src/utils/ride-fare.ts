import type { AdminLiveRide } from '../api';

/** Fare before payment funding; a wallet payment does not reduce the value of a ride. */
export function getRideFare(ride: {
  serviceFare?: number | null;
  originalFare?: number | null;
  fare?: number | null;
}): number | undefined {
  if (ride.serviceFare != null) return ride.serviceFare;
  if (ride.originalFare == null && ride.fare == null) return undefined;
  return Math.max(ride.originalFare ?? 0, ride.fare ?? 0);
}

/** The payable fare already reflects promotions. Add the total applied wallet funding, including RideHub. */
export function getRideFareBeforeWallet(
  ride: Partial<
    Pick<AdminLiveRide, 'actualFare' | 'fare' | 'referralBalanceUsed'>
  >,
): number | undefined {
  const payableFare = ride.actualFare ?? ride.fare;
  if (payableFare == null) return undefined;
  return payableFare + (ride.referralBalanceUsed ?? 0);
}
