import type { Driver, DriverFinancialPositionCandidate } from '../types';

const DRIVER_POSITION_THRESHOLD_MWK = 100;

export function targetedDriverDisbursementCandidate(
  driver: Pick<
    Driver,
    | 'id'
    | 'fullName'
    | 'email'
    | 'phone'
    | 'currentNetBalance'
    | 'matureAvailableBalance'
    | 'pendingDisbursementAmount'
    | 'defaultPayoutMethodType'
    | 'defaultPayoutMethodMasked'
    | 'disbursementHoldUntil'
  >,
  payoutMethodRequired: boolean,
): DriverFinancialPositionCandidate {
  const position =
    driver.currentNetBalance >= DRIVER_POSITION_THRESHOLD_MWK
      ? 'owed'
      : driver.currentNetBalance <= -DRIVER_POSITION_THRESHOLD_MWK
        ? 'owing'
        : 'settled';

  // The API subtracts existing reservations from matureAvailableBalance.
  const ineligibilityReason =
    position !== 'owed'
      ? 'This driver is not currently owed money.'
      : driver.matureAvailableBalance <= 0
        ? 'No mature balance is currently available.'
        : payoutMethodRequired
          ? 'A verified default payout method is required.'
          : driver.disbursementHoldUntil
            ? 'An active disbursement hold is applied.'
            : null;

  return {
    driverId: driver.id,
    driverName: driver.fullName,
    email: driver.email,
    phone: driver.phone,
    currentNetBalance: driver.currentNetBalance,
    matureAvailableBalance: driver.matureAvailableBalance,
    pendingReservedAmount: driver.pendingDisbursementAmount,
    position,
    eligibleForDisbursement: ineligibilityReason === null,
    ineligibilityReason,
    payoutMethodType: driver.defaultPayoutMethodType,
    payoutMethodMasked: driver.defaultPayoutMethodMasked,
    disbursementHoldUntil: driver.disbursementHoldUntil,
  };
}
