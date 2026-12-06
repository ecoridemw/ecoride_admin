import { describe, expect, it } from 'vitest';
import { getRideFareBeforeWallet } from './ride-fare';

describe('getRideFareBeforeWallet', () => {
  it('restores the applied wallet amount while keeping the promotion discount', () => {
    const ride = {
      serviceFare: 14_000,
      promoDiscount: 2_800,
      actualFare: 1_200,
      fare: 1_200,
      referralBalanceUsed: 10_000,
    };

    expect(getRideFareBeforeWallet(ride)).toBe(11_200);
  });

  it('uses the total wallet contribution once when it already includes RideHub', () => {
    const ride = {
      fare: 1_200,
      referralBalanceUsed: 10_000,
      rideHubBalanceReservedAmount: 3_000,
    };

    expect(getRideFareBeforeWallet(ride)).toBe(11_200);
  });

  it('preserves a zero payable amount for a fully wallet-funded ride', () => {
    expect(
      getRideFareBeforeWallet({
        actualFare: 0,
        fare: 1_200,
        referralBalanceUsed: 11_200,
      }),
    ).toBe(11_200);
  });

  it('keeps the payable amount when there is no applied wallet contribution', () => {
    expect(
      getRideFareBeforeWallet({ actualFare: 11_200, referralBalanceUsed: null }),
    ).toBe(11_200);
    expect(getRideFareBeforeWallet({ fare: 0 })).toBe(0);
  });

  it('does not infer a missing payable fare from the wallet contribution', () => {
    expect(
      getRideFareBeforeWallet({
        actualFare: null,
        fare: null,
        referralBalanceUsed: 10_000,
      }),
    ).toBeUndefined();
  });
});
