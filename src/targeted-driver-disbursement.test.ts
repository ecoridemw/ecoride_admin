import { expect, it } from 'vitest';
import { targetedDriverDisbursementCandidate } from './utils/targeted-driver-disbursement';

const driver = {
  id: 'driver-example',
  fullName: 'Test Driver',
  email: 'driver@example.test',
  currentNetBalance: 28691,
  matureAvailableBalance: 12535,
  pendingDisbursementAmount: 16156,
  defaultPayoutMethodType: 'mobile_money',
  defaultPayoutMethodMasked: '•••• 1234',
};

it('keeps newer mature earnings available while an older payout is pending', () => {
  expect(targetedDriverDisbursementCandidate(driver, false)).toMatchObject({
    eligibleForDisbursement: true,
    pendingReservedAmount: 16156,
    matureAvailableBalance: 12535,
    ineligibilityReason: null,
  });
});

it.each([
  [{ matureAvailableBalance: 0 }, false],
  [{ currentNetBalance: -500 }, false],
  [{ disbursementHoldUntil: '2099-01-01T00:00:00Z' }, false],
  [{}, true],
] as const)(
  'keeps other payout restrictions in place %j %j',
  (change, missingMethod) => {
    const candidate = targetedDriverDisbursementCandidate(
      { ...driver, ...change },
      missingMethod,
    );
    expect(candidate.eligibleForDisbursement).toBe(false);
    expect(candidate.ineligibilityReason).toBeTruthy();
  },
);
