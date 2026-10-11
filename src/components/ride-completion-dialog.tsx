import { useState } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { useMutation } from '@tanstack/react-query';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import {
  adminCompleteRide,
  type AdminCompleteRideResponse,
  type AdminLiveRide,
} from '../api';
import {
  CheckboxField,
  NumberInputField,
  TextAreaField,
} from './form-controls';

type ApiError = {
  response?: { data?: { error?: string } };
  message?: string;
};

function getErrorMessage(error: unknown): string {
  const apiError = error as ApiError;
  return (
    apiError.response?.data?.error ??
    apiError.message ??
    'Could not complete this ride.'
  );
}

function formatMoney(
  value: number | null | undefined,
): string {
  return value === null || value === undefined
    ? '—'
    : `MWK ${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

export function RideCompletionDialog({
  ride,
  onClose,
  onCompleted,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onCompleted: (
    response: AdminCompleteRideResponse,
  ) => void;
}) {
  const [reason, setReason] = useState('');
  const [cashReceived, setCashReceived] =
    useState<number>();
  const [error, setError] = useState('');
  const [removeWalletCredit, setRemoveWalletCredit] =
    useState(false);
  const [recordAsCash, setRecordAsCash] = useState(false);
  const isCash =
    !ride.paymentType ||
    ride.paymentType.toLowerCase() === 'cash';
  const canRecordAsCash =
    !isCash &&
    ride.paymentType.toLowerCase() !== 'corporate';
  // A converted ride follows the same cash collection rules as a cash booking.
  const collectsCash =
    isCash || (canRecordAsCash && recordAsCash);

  const mutation = useMutation({
    mutationFn: () =>
      adminCompleteRide(ride.id, {
        reason: reason.trim(),
        ...(canRecordAsCash && recordAsCash
          ? { recordAsCash: true }
          : {}),
        ...(collectsCash && removeWalletCredit
          ? { removeWalletCredit: true }
          : {}),
        ...(collectsCash && cashReceived !== undefined
          ? { cashReceived }
          : {}),
      }),
    onSuccess: onCompleted,
    onError: (mutationError) =>
      setError(getErrorMessage(mutationError)),
  });

  return (
    <AdminSidePanel
      labelledBy="complete-ride-title"
      onClose={onClose}
      closeDisabled={mutation.isPending}
      size="md"
    >
      <form
        className="space-y-4 p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            !mutation.isPending &&
            reason.trim().length >= 3
          )
            mutation.mutate();
        }}
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <TaskAltOutlinedIcon sx={{ fontSize: 22 }} />
          </span>
          <div>
            <h2
              id="complete-ride-title"
              className="text-base font-semibold"
            >
              Complete ride
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              This emergency action finalizes the normal
              ride ledger, waives pending additional fare,
              releases the driver, and records your identity
              and reason in the audit trail.
            </p>
          </div>
        </div>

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
            <span className="font-semibold">Status:</span>{' '}
            {ride.status.replace(/_/g, ' ')}
          </p>
          <p>
            <span className="font-semibold">Payment:</span>{' '}
            {ride.paymentType.replace(/_/g, ' ')}
          </p>
          <p>
            <span className="font-semibold">
              Current fare:
            </span>{' '}
            {formatMoney(ride.actualFare ?? ride.fare)}
          </p>
          <p>
            <span className="font-semibold">
              Pending additional:
            </span>{' '}
            {formatMoney(ride.pendingAdditionalFare)}
          </p>
        </div>

        <TextAreaField
          label="Completion reason (required)"
          value={reason}
          onChange={(value) => {
            setReason(value);
            setError('');
          }}
          rows={4}
          maxLength={1000}
          disabled={mutation.isPending}
          placeholder="Describe the driver-app or operational fault requiring this override"
        />

        {canRecordAsCash ? (
          <div className="space-y-1">
            <CheckboxField
              label="Record entire trip as cash"
              checked={recordAsCash}
              onChange={(checked) => {
                setRecordAsCash(checked);
                setError('');
              }}
              disabled={mutation.isPending}
            />
            <p className="text-[11px] text-muted-foreground">
              {recordAsCash
                ? 'The ride switches to cash before completion and the mobile-money markup is removed. Any completed mobile-money payment is refunded to the rider wallet; unless you remove wallet credit below, the rider’s wallet setting can apply it to the cash fare.'
                : `The ride stays on ${ride.paymentType.replace(/_/g, ' ')}. Rides with a payment awaiting confirmation cannot be completed.`}
            </p>
          </div>
        ) : null}

        {collectsCash ? (
          <div>
            <div className="mb-4 space-y-1">
              <CheckboxField
                label="Remove applied wallet credit and collect cash"
                checked={removeWalletCredit}
                onChange={(checked) => {
                  setRemoveWalletCredit(checked);
                  setError('');
                }}
                disabled={mutation.isPending}
              />
              <p className="text-[11px] text-muted-foreground">
                {removeWalletCredit
                  ? 'Wallet credit will return to its original balances, subject to reward rules. Cash due will increase by the credit removed; discounts and existing debt remain unchanged.'
                  : `Applied wallet credit: ${formatMoney(ride.referralBalanceUsed ?? 0)}. It will remain applied unless you select this option.`}
              </p>
            </div>
            <NumberInputField
              label="Cash received (MWK, optional)"
              value={cashReceived}
              onChange={(value) => {
                setCashReceived(value);
                setError('');
              }}
              min={0}
              step="0.01"
              max={999999999.99}
              disabled={mutation.isPending}
              placeholder="Blank means exact recalculated fare"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              A shortfall becomes RideHub debt; an excess is
              recorded as change returned.
            </p>
            <p
              className="mt-3 rounded-lg border border-border bg-muted/40 p-3 text-sm"
              aria-live="polite"
            >
              {cashReceived === undefined ? (
                removeWalletCredit ? (
                  'Cash collection will equal the final recalculated fare without wallet credit.'
                ) : (
                  'Cash collection will equal the final recalculated fare.'
                )
              ) : (
                <>
                  Cash collection to record:{' '}
                  <strong>
                    {formatMoney(cashReceived)}
                  </strong>
                  .
                </>
              )}
            </p>
          </div>
        ) : null}

        {error ? (
          <p
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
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
            disabled={
              mutation.isPending || reason.trim().length < 3
            }
          >
            {mutation.isPending
              ? 'Completing ride…'
              : 'Confirm completion'}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}
