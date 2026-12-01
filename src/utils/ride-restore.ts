import type {
  AdminLiveRide,
  AdminRestoreCancelledRideRequest,
  AdminRestoreCancelledRideResponse,
} from '../api';
import type { DataSelectorOption } from '../components/data-selector';
import { formatMK } from './formatters';

/** Column limits of the driver disbursement the API records for an external payout. */
export const EXTERNAL_PAYOUT_BANK_NAME_MAX = 150;
export const EXTERNAL_PAYOUT_BANK_REFERENCE_MAX = 180;
export const EXTERNAL_PAYOUT_NOTE_MAX = 500;

export function isMobileMoneyPayment(paymentType?: string | null): boolean {
  return paymentType?.trim().toLowerCase() === 'mobile_money';
}

/**
 * Drivers who accepted the ride, in acceptance order, plus the assigned driver.
 * The API credits only one of these.
 */
export function getRestorableDrivers(
  ride: AdminLiveRide,
): DataSelectorOption[] {
  const drivers = new Map<string, string>();
  for (const offer of ride.dispatchOffers ?? []) {
    if (offer.outcome === 'accepted' && offer.driverId) {
      drivers.set(offer.driverId, offer.driverName || 'Unnamed driver');
    }
  }
  if (ride.driverId && !drivers.has(ride.driverId)) {
    drivers.set(ride.driverId, ride.driverName || 'Unnamed driver');
  }
  return [...drivers].map(([value, name]) => ({
    value,
    label: value === ride.driverId ? `${name} (assigned now)` : name,
  }));
}

/**
 * Cancelled cash or mobile-money rides with a driver who accepted them. The API
 * makes the final eligibility decision and explains any refusal.
 */
export function canRestoreCancelledRide(ride: AdminLiveRide): boolean {
  return (
    ride.status.toLowerCase() === 'cancelled' &&
    getRestorableDrivers(ride).length > 0 &&
    (!ride.paymentType ||
      ride.paymentType.toLowerCase() === 'cash' ||
      isMobileMoneyPayment(ride.paymentType))
  );
}

/** "Driver already paid outside Ecoride" form values, as entered. */
export type ExternalDriverPayoutForm = {
  amountMwk?: number;
  /** `datetime-local` value in the admin's local time. */
  paidAtLocal: string;
  bankName: string;
  bankTransactionReference: string;
  note: string;
};

export type ExternalDriverPayoutErrors = Partial<
  Record<keyof ExternalDriverPayoutForm, string>
>;

export const EMPTY_EXTERNAL_DRIVER_PAYOUT: ExternalDriverPayoutForm = {
  amountMwk: undefined,
  paidAtLocal: '',
  bankName: '',
  bankTransactionReference: '',
  note: '',
};

function parseLocalDateTime(value: string): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** `datetime-local` value for an instant, in the browser's local time. */
export function toLocalDateTimeInputValue(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Field errors for the external payout section. The API also caps the amount at
 * 125% of the ride fare and refuses a bank reference already used by another
 * disbursement; those refusals come back as the dialog error.
 */
export function validateExternalDriverPayout(
  form: ExternalDriverPayoutForm,
  now: Date = new Date(),
): ExternalDriverPayoutErrors {
  const errors: ExternalDriverPayoutErrors = {};

  const amount = form.amountMwk;
  if (amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    errors.amountMwk = 'Enter the amount paid, greater than MWK 0.';
  } else if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
    errors.amountMwk = 'Use at most two decimal places.';
  }

  const paidAt = parseLocalDateTime(form.paidAtLocal);
  if (!paidAt) {
    errors.paidAtLocal = 'Enter the date and time the driver was paid.';
  } else if (paidAt.getTime() > now.getTime()) {
    errors.paidAtLocal = 'The payment time cannot be in the future.';
  }

  const bankName = form.bankName.trim();
  if (!bankName) {
    errors.bankName = 'Enter the bank that made the payment.';
  } else if (bankName.length > EXTERNAL_PAYOUT_BANK_NAME_MAX) {
    errors.bankName = `Use at most ${EXTERNAL_PAYOUT_BANK_NAME_MAX} characters.`;
  }

  const reference = form.bankTransactionReference.trim();
  if (!reference) {
    errors.bankTransactionReference = 'Enter the bank transaction reference.';
  } else if (reference.length > EXTERNAL_PAYOUT_BANK_REFERENCE_MAX) {
    errors.bankTransactionReference = `Use at most ${EXTERNAL_PAYOUT_BANK_REFERENCE_MAX} characters.`;
  }

  if (form.note.trim().length > EXTERNAL_PAYOUT_NOTE_MAX) {
    errors.note = `Use at most ${EXTERNAL_PAYOUT_NOTE_MAX} characters.`;
  }

  return errors;
}

/**
 * Restore request body. `externalDriverPayout` is omitted entirely unless the
 * section is on; call only after `validateExternalDriverPayout` passes.
 */
export function buildRideRestoreRequest({
  reason,
  otpCode,
  driverId,
  externalDriverPayout,
}: {
  reason: string;
  otpCode: string;
  driverId?: string;
  externalDriverPayout?: ExternalDriverPayoutForm | null;
}): AdminRestoreCancelledRideRequest {
  const request: AdminRestoreCancelledRideRequest = {
    reason: reason.trim(),
    otpCode,
    driverId: driverId || undefined,
  };
  if (!externalDriverPayout) return request;

  const paidAt = parseLocalDateTime(externalDriverPayout.paidAtLocal);
  if (externalDriverPayout.amountMwk === undefined || !paidAt) {
    throw new Error('Validate the external driver payout before sending it.');
  }
  const note = externalDriverPayout.note.trim();
  request.externalDriverPayout = {
    amountMwk: externalDriverPayout.amountMwk,
    paidAtUtc: paidAt.toISOString(),
    bankName: externalDriverPayout.bankName.trim(),
    bankTransactionReference:
      externalDriverPayout.bankTransactionReference.trim(),
    ...(note ? { note } : {}),
  };
  return request;
}

/** Success notice shown on the rides page after a restore. */
export function describeRideRestore(
  ride: Pick<AdminLiveRide, 'paymentType'>,
  response: AdminRestoreCancelledRideResponse,
  creditedDriverName: string,
): string {
  const parts = [
    `Ride restored as completed and credited to ${creditedDriverName}.`,
    isMobileMoneyPayment(ride.paymentType)
      ? `The rider's mobile-money payment of ${formatMK(response.chargedFare)} pays the fare.`
      : `Recorded ${formatMK(response.chargedFare)} cash.`,
  ];

  const payout = response.externalDriverPayout;
  if (payout) {
    parts.push(
      `Recorded an external driver payout of ${formatMK(payout.amountMwk)}.`,
    );
    if (payout.absorbedAdjustmentMwk > 0) {
      parts.push(
        `Ecoride absorbed ${formatMK(payout.absorbedAdjustmentMwk)} above the driver's ${formatMK(payout.entitlementMwk)} entitlement.`,
      );
    } else if (payout.entitlementMwk > payout.amountMwk) {
      parts.push(
        `${formatMK(payout.entitlementMwk - payout.amountMwk)} of the driver's entitlement stays payable.`,
      );
    }
  }

  return parts.join(' ');
}
