import type {
  AdminLiveRide,
  AdminRestoreCancelledRideRequest,
  AdminRestoreCancelledRideResponse,
  AdminRestoreWalletCreditResolution,
  AdminRideRestorePreview,
  AdminRideRestorePromoPreview,
  AdminRideRestoreWalletCreditPreview,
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
  walletCreditResolution,
}: {
  reason: string;
  otpCode: string;
  driverId?: string;
  externalDriverPayout?: ExternalDriverPayoutForm | null;
  /** Sent only when the restore preview reported wallet credit. */
  walletCreditResolution?: AdminRestoreWalletCreditResolution | null;
}): AdminRestoreCancelledRideRequest {
  const request: AdminRestoreCancelledRideRequest = {
    reason: reason.trim(),
    otpCode,
    driverId: driverId || undefined,
    ...(walletCreditResolution ? { walletCreditResolution } : {}),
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

/** Where the restore check stands, for the Send code button. */
export type RideRestoreGate =
  | { kind: 'checking' }
  | { kind: 'failed' }
  /** Ineligible; the preview's wallet and promo details stay visible. */
  | { kind: 'blocked'; reason: string; preview: AdminRideRestorePreview }
  /** The API does not serve the preview yet: keep the earlier flow. */
  | { kind: 'unavailable' }
  | { kind: 'eligible'; preview: AdminRideRestorePreview };

export function getRideRestoreGate({
  isPending,
  isError,
  fetchStatus = 'idle',
  preview,
}: {
  isPending: boolean;
  isError: boolean;
  /**
   * React Query's fetch status. A running ('fetching') or offline-paused
   * ('paused') check never lets a cached result enable actions.
   */
  fetchStatus?: 'fetching' | 'paused' | 'idle';
  preview: AdminRideRestorePreview | null | undefined;
}): RideRestoreGate {
  if (isError) return { kind: 'failed' };
  if (isPending || fetchStatus !== 'idle' || preview === undefined) {
    return { kind: 'checking' };
  }
  if (preview === null) return { kind: 'unavailable' };
  if (!preview.eligible) {
    return {
      kind: 'blocked',
      reason: preview.blockReason?.trim() || 'This ride cannot be restored.',
      preview,
    };
  }
  return { kind: 'eligible', preview };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseWalletCreditPreview(
  value: unknown,
): AdminRideRestoreWalletCreditPreview | null | undefined {
  if (value === null || value === undefined) return null;
  if (!isRecord(value)) return undefined;
  const {
    amount,
    referral,
    restricted,
    rideHub,
    refundedAtCancellation,
    riderAvailable,
    canReclaim,
    cashFareIfDriverCollected,
  } = value;
  if (
    !isFiniteNumber(amount) ||
    !isFiniteNumber(referral) ||
    !isFiniteNumber(restricted) ||
    !isFiniteNumber(rideHub) ||
    typeof refundedAtCancellation !== 'boolean' ||
    !isFiniteNumber(riderAvailable) ||
    typeof canReclaim !== 'boolean' ||
    !isFiniteNumber(cashFareIfDriverCollected)
  ) {
    return undefined;
  }
  return {
    amount,
    referral,
    restricted,
    rideHub,
    refundedAtCancellation,
    riderAvailable,
    canReclaim,
    cashFareIfDriverCollected,
  };
}

function parsePromoPreview(
  value: unknown,
): AdminRideRestorePromoPreview | null | undefined {
  if (value === null || value === undefined) return null;
  if (!isRecord(value)) return undefined;
  const { code, discount, releasedAtCancellation, canReconsume } = value;
  if (
    (code !== null && code !== undefined && typeof code !== 'string') ||
    !isFiniteNumber(discount) ||
    typeof releasedAtCancellation !== 'boolean' ||
    typeof canReconsume !== 'boolean'
  ) {
    return undefined;
  }
  return {
    code: typeof code === 'string' ? code : null,
    discount,
    releasedAtCancellation,
    canReconsume,
  };
}

/**
 * Validates a successful restore-preview body against contract C1. Returns
 * null for a null or malformed body, which the caller treats as a failed
 * check (never as the earlier flow).
 */
export function parseRideRestorePreview(
  data: unknown,
): AdminRideRestorePreview | null {
  if (!isRecord(data)) return null;
  const { eligible, blockReason, bookedFare } = data;
  if (
    typeof eligible !== 'boolean' ||
    (blockReason !== null &&
      blockReason !== undefined &&
      typeof blockReason !== 'string') ||
    !isFiniteNumber(bookedFare)
  ) {
    return null;
  }
  const walletCredit = parseWalletCreditPreview(data.walletCredit);
  const promo = parsePromoPreview(data.promo);
  if (walletCredit === undefined || promo === undefined) return null;
  return {
    eligible,
    blockReason: typeof blockReason === 'string' ? blockReason : null,
    bookedFare,
    walletCredit,
    promo,
  };
}

/** A verification code may be sent only after the check passes or is unavailable. */
export function canSendRideRestoreCode(gate: RideRestoreGate): boolean {
  return gate.kind === 'eligible' || gate.kind === 'unavailable';
}

/** The preview's wallet credit, shown when eligible or blocked; else null. */
export function getRestoreWalletCredit(
  gate: RideRestoreGate,
): AdminRideRestoreWalletCreditPreview | null {
  return gate.kind === 'eligible' || gate.kind === 'blocked'
    ? (gate.preview.walletCredit ?? null)
    : null;
}

/** The preview's promotion, shown when eligible or blocked; else null. */
export function getRestorePromo(
  gate: RideRestoreGate,
): AdminRideRestorePromoPreview | null {
  return gate.kind === 'eligible' || gate.kind === 'blocked'
    ? (gate.preview.promo ?? null)
    : null;
}

/**
 * True for a 404 that does not come from the preview endpoint itself: an API
 * that does not serve it yet answers without an `error` body. The endpoint's
 * own 404 (for example a missing ride) carries `{ error }` and is shown.
 */
export function isMissingRestorePreviewEndpoint(
  status: number | undefined,
  data: unknown,
): boolean {
  if (status !== 404) return false;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return true;
  const apiError = (data as Record<string, unknown>).error;
  return !(typeof apiError === 'string' && apiError.trim());
}

/** "MWK X of wallet credit was used and refunded to the rider at cancellation." */
export function describeRestoreWalletCredit(
  walletCredit: AdminRideRestoreWalletCreditPreview,
): string {
  const amount = formatMK(walletCredit.amount);
  return walletCredit.refundedAtCancellation
    ? `${amount} of wallet credit was used and refunded to the rider at cancellation.`
    : `${amount} of wallet credit was used and was not refunded at cancellation.`;
}

/** The wallet buckets that held the credit, e.g. "Restricted MWK 10,000". */
export function formatRestoreWalletCreditBuckets(
  walletCredit: AdminRideRestoreWalletCreditPreview,
): string {
  const buckets = [
    ['Referral', walletCredit.referral],
    ['Restricted', walletCredit.restricted],
    ['RideHub', walletCredit.rideHub],
  ] as const;
  const used = buckets.filter(([, amount]) => amount > 0);
  return used.length > 0
    ? used.map(([name, amount]) => `${name} ${formatMK(amount)}`).join(' · ')
    : '—';
}

/** Why the credit cannot be taken back from the rider, or null when it can. */
export function getReclaimUnavailableReason(
  walletCredit: AdminRideRestoreWalletCreditPreview,
): string | null {
  if (walletCredit.canReclaim) return null;
  if (walletCredit.riderAvailable >= walletCredit.amount) {
    return 'The fare cannot take the credit back.';
  }
  return `The rider's wallet holds only ${formatMK(walletCredit.riderAvailable)} of the ${formatMK(walletCredit.amount)} in the same buckets now.`;
}

export const RESTORE_WALLET_CREDIT_OPTIONS: ReadonlyArray<{
  value: AdminRestoreWalletCreditResolution;
  label: string;
}> = [
  {
    value: 'reclaim_from_wallet',
    label: "Take it back from the rider's wallet",
  },
  { value: 'driver_collected_cash', label: 'The driver collected it in cash' },
];

/** Help text under each wallet-credit option. */
export function describeRestoreWalletCreditOption(
  value: AdminRestoreWalletCreditResolution,
  walletCredit: AdminRideRestoreWalletCreditPreview,
): string {
  if (value === 'reclaim_from_wallet') {
    return (
      getReclaimUnavailableReason(walletCredit) ??
      `${formatMK(walletCredit.amount)} is debited from the rider's wallet as this ride's wallet spend.`
    );
  }
  const keeps = walletCredit.refundedAtCancellation
    ? 'The rider keeps the refund.'
    : 'The rider keeps the wallet credit.';
  return `${keeps} The driver is recorded as holding ${formatMK(walletCredit.cashFareIfDriverCollected)} cash.`;
}

/** The cash-ride confirmation sentence for the chosen resolution. */
export function describeRestoreCashConfirmation(
  walletCredit: AdminRideRestoreWalletCreditPreview | null,
  resolution: AdminRestoreWalletCreditResolution | null,
): string {
  if (walletCredit && resolution === 'driver_collected_cash') {
    return `The ride is marked Completed and credited to the driver you choose, who is recorded as holding ${formatMK(walletCredit.cashFareIfDriverCollected)} cash, including the ${formatMK(walletCredit.amount)} of wallet credit the rider keeps.`;
  }
  return 'The ride is marked Completed at its booked cash fare and credited to the driver you choose, who is recorded as holding that cash.';
}

/** What the chosen resolution does to the rider's wallet, or null. */
export function describeRestoreWalletCreditConfirmation(
  walletCredit: AdminRideRestoreWalletCreditPreview | null,
  resolution: AdminRestoreWalletCreditResolution | null,
): string | null {
  if (!walletCredit || !resolution) return null;
  if (resolution === 'reclaim_from_wallet') {
    return `${formatMK(walletCredit.amount)} of wallet credit is taken back from the rider's wallet as this ride's wallet spend.`;
  }
  return walletCredit.refundedAtCancellation
    ? `The rider keeps the ${formatMK(walletCredit.amount)} wallet credit refund.`
    : `The rider keeps the ${formatMK(walletCredit.amount)} of wallet credit.`;
}

/** True when the restore can be sent with the chosen wallet-credit resolution. */
export function isRestoreWalletCreditChoiceValid(
  walletCredit: AdminRideRestoreWalletCreditPreview | null,
  resolution: AdminRestoreWalletCreditResolution | null,
): boolean {
  if (!walletCredit) return true;
  if (resolution === 'driver_collected_cash') return true;
  return resolution === 'reclaim_from_wallet' && walletCredit.canReclaim;
}

/** What happens to the ride's promotion on restore, or null when it used none. */
export function describeRestorePromo(
  promo: AdminRideRestorePromoPreview | null,
): string | null {
  if (!promo) return null;
  const code = promo.code?.trim();
  const name = code ? `Promotion ${code}` : 'The promotion';
  const discount = `${formatMK(promo.discount)} discount`;
  if (!promo.releasedAtCancellation) {
    return `${name} (${discount}) stays applied.`;
  }
  return promo.canReconsume
    ? `${name} (${discount}) was released at cancellation and is used again by the restore.`
    : `${name} (${discount}) was released at cancellation and can no longer be used by this rider.`;
}
