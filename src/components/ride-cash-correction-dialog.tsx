import { useState } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { useMutation } from '@tanstack/react-query';
// import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import {
  adminCorrectCashOvercharge,
  type AdminCorrectCashOverchargeResponse,
  type AdminLiveRide,
} from '../api';
import {
  NumberInputField,
  TextAreaField,
} from './form-controls';
import {
  PageHeader,
  // TextAreaField,
} from './data-page-primitives';
import { EcorideCloseIcon } from '@/icons-barrel';
import {
  PANEL_BOTTOM_STYLE,
  // SUBTITLE_STYLE_3,
} from './shared-classes-2';

type ApiError = {
  response?: { data?: { error?: string } };
  message?: string;
};

function getErrorMessage(error: unknown): string {
  const apiError = error as ApiError;
  return (
    apiError.response?.data?.error ??
    apiError.message ??
    'Could not correct this ride.'
  );
}

function formatMoney(
  value: number | null | undefined,
): string {
  return value === null || value === undefined
    ? '—'
    : `MWK ${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

/** Completed cash rides with settled wallet credit are the only correctable rides. */
export function canCorrectCashOvercharge(
  ride: AdminLiveRide,
): boolean {
  const isCash =
    !ride.paymentType ||
    ride.paymentType.toLowerCase() === 'cash';
  return (
    ride.status.toLowerCase() === 'completed' &&
    isCash &&
    (ride.referralBalanceUsed ?? 0) > 0 &&
    ride.walletReservationStatus?.toLowerCase() ===
      'settled' &&
    Boolean(ride.driverId)
  );
}

export function RideCashCorrectionDialog({
  ride,
  onClose,
  onCorrected,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onCorrected: (
    response: AdminCorrectCashOverchargeResponse,
  ) => void;
}) {
  const [reason, setReason] = useState('');
  const [cashKept, setCashKept] = useState<
    number | undefined
  >(ride.actualCashCollected ?? undefined);
  const [error, setError] = useState('');

  // Preview only; the server recomputes every amount from the ledger and wallet history.
  const walletUsed = ride.referralBalanceUsed ?? 0;
  const recordedRetained = Math.max(
    0,
    (ride.actualCashCollected ?? 0) -
      (ride.changeGiven ?? 0),
  );
  const cashDue =
    (ride.actualFare ?? ride.fare ?? 0) + walletUsed;
  const custodyIncrease =
    cashKept === undefined
      ? 0
      : cashKept - recordedRetained;
  const shortfall =
    cashKept === undefined
      ? 0
      : Math.max(0, cashDue - cashKept);
  const excess =
    cashKept === undefined
      ? 0
      : Math.max(0, cashKept - cashDue);
  const canSubmit =
    !Number.isNaN(cashKept ?? Number.NaN) &&
    custodyIncrease > 0 &&
    reason.trim().length >= 3;

  const mutation = useMutation({
    mutationFn: () =>
      adminCorrectCashOvercharge(ride.id, {
        reason: reason.trim(),
        cashKeptByDriver: cashKept ?? 0,
      }),
    onSuccess: onCorrected,
    onError: (mutationError) =>
      setError(getErrorMessage(mutationError)),
  });

  return (
    <AdminSidePanel
      labelledBy="correct-cash-title"
      onClose={onClose}
      closeDisabled={mutation.isPending}
      size="lg"
    >
      <form
        className="space-y-4 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!mutation.isPending && canSubmit)
            mutation.mutate();
        }}
      >
        <div className="mr-5">
          <PageHeader
            right={
              <button
                type="button"
                className="btn-secondary-round transition"
                aria-label="Close"
                disabled={mutation.isPending}
                onClick={onClose}
              >
                <EcorideCloseIcon sx={{ fontSize: 20 }} />
              </button>
            }
            title="Correct cash overcharge"
            subtitle={
              <p className="text-muted-foreground">
                Use when the driver collected the fare in
                cash while wallet credit was also applied.
                The wallet credit is refunded to the rider,
                the trip is recorded as cash, and the driver
                ledger is reduced so the wallet share is not
                paid to the driver twice. Your identity and
                reason are recorded in the audit trail.
              </p>
            }
          />
        </div>

        <div className="-mx-4 px-4 border-t border-border pt-4">
          <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-4 text-xs sm:grid-cols-2">
            <p>
              <span className="font-semibold">Ride:</span>{' '}
              <span className="font-mono">{ride.id}</span>
            </p>
            <p>
              <span className="font-semibold">Driver:</span>{' '}
              {ride.driverName || 'Unassigned'}
            </p>
            <p>
              <span className="font-semibold">
                Wallet used:
              </span>{' '}
              {formatMoney(walletUsed)}
            </p>
            <p>
              <span className="font-semibold">
                Cash collected:
              </span>{' '}
              {formatMoney(ride.actualCashCollected)}
            </p>
            <p>
              <span className="font-semibold">
                Change recorded:
              </span>{' '}
              {formatMoney(ride.changeGiven)}
            </p>
            <p>
              <span className="font-semibold">
                Recorded as kept:
              </span>{' '}
              {formatMoney(recordedRetained)}
            </p>
          </div>
        </div>

        <TextAreaField
          label="Correction reason (required)"
          value={reason}
          onChange={(value) => {
            setReason(value);
            setError('');
          }}
          rows={4}
          maxLength={1000}
          disabled={mutation.isPending}
          placeholder="Describe how the overcharge was confirmed (rider report, driver statement, receipt)"
        />

        <div>
          <NumberInputField
            label="Cash the driver actually kept (MWK)"
            value={cashKept}
            onChange={(value) => {
              setCashKept(value);
              setError('');
            }}
            min={0}
            step="0.01"
            max={999999999.99}
            disabled={mutation.isPending}
            placeholder="Full cash collected if no change was returned"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Must be more than the{' '}
            {formatMoney(recordedRetained)} already
            recorded. A shortfall against the full fare
            becomes RideHub debt; an excess is credited to
            the rider wallet.
          </p>
        </div>

        <div
          className="space-y-3 rounded-lg border border-border bg-muted/40 p-4 text-xs"
          aria-live="polite"
        >
          <p>
            Refund to rider wallet:{' '}
            <strong>{formatMoney(walletUsed)}</strong>
          </p>
          <p>
            Driver ledger correction:{' '}
            <strong>
              {custodyIncrease > 0
                ? `− ${formatMoney(custodyIncrease)}`
                : '—'}
            </strong>
          </p>
          <p>
            Fare due in cash:{' '}
            <strong>{formatMoney(cashDue)}</strong>
            {shortfall > 0
              ? ` · rider debt ${formatMoney(shortfall)}`
              : ''}
            {excess > 0
              ? ` · rider credit ${formatMoney(excess)}`
              : ''}
          </p>
        </div>

        {error ? (
          <p
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <div className={PANEL_BOTTOM_STYLE}>
          <button
            type="button"
            className="btn-secondary"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={mutation.isPending || !canSubmit}
          >
            {mutation.isPending
              ? 'Correcting ride…'
              : 'Confirm correction'}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}
