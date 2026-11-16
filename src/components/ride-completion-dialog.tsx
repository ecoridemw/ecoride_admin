import { useState } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import {
  adminCompleteRide,
  getAdminCompletionPreview,
  type AdminCompleteRideResponse,
  type AdminLiveRide,
} from '../api';
import {
  CheckboxField,
  FORM_LABEL_CLASS,
  InputControl,
  NumberInputField,
  TextAreaField,
} from './form-controls';
import { FieldHelpButton } from './field-help-button';
import { InlineNotice } from './inline-notice';
import { StatusPill } from './status-pill';
import {
  formatDistance,
  formatDuration,
  formatMKDecimal,
} from '../utils/formatters';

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

/** 0.1–500 km with at most one decimal place, matching the API. */
function validKilometres(value: number | undefined) {
  return (
    value !== undefined &&
    value >= 0.1 &&
    value <= 500 &&
    Math.round(value * 10) === value * 10
  );
}

export function RideCompletionDialog({
  ride,
  onClose,
  onCompleted,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onCompleted: (response: AdminCompleteRideResponse) => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [removeWalletCredit, setRemoveWalletCredit] = useState(false);
  const [recordAsCash, setRecordAsCash] = useState(false);
  const [addOverdrive, setAddOverdrive] = useState(false);
  const [overdrivenKilometres, setOverdrivenKilometres] = useState<number>();
  const isCash = !ride.paymentType || ride.paymentType.toLowerCase() === 'cash';
  const canRecordAsCash =
    !isCash && ride.paymentType.toLowerCase() !== 'corporate';
  // A converted ride follows the same cash collection rules as a cash booking.
  const collectsCash = isCash || (canRecordAsCash && recordAsCash);
  const kilometresValid = validKilometres(overdrivenKilometres);
  const previewKilometres =
    addOverdrive && kilometresValid ? overdrivenKilometres : undefined;
  const preview = useQuery({
    queryKey: ['adminCompletionPreview', ride.id, previewKilometres ?? null],
    queryFn: ({ signal }) =>
      getAdminCompletionPreview(ride.id, previewKilometres, signal),
    placeholderData: keepPreviousData,
  });
  const fareToCharge =
    previewKilometres !== undefined
      ? preview.data?.repricedFare
      : preview.data?.bookedFare;
  const liveDifference = preview.data
    ? preview.data.liveEstimatedFare - preview.data.bookedFare
    : 0;

  const mutation = useMutation({
    mutationFn: () =>
      adminCompleteRide(ride.id, {
        reason: reason.trim(),
        ...(canRecordAsCash && recordAsCash ? { recordAsCash: true } : {}),
        ...(collectsCash && removeWalletCredit
          ? { removeWalletCredit: true }
          : {}),
        ...(addOverdrive && kilometresValid ? { overdrivenKilometres } : {}),
      }),
    onSuccess: onCompleted,
    onError: (mutationError) => setError(getErrorMessage(mutationError)),
  });
  const canSubmit =
    !mutation.isPending &&
    reason.trim().length >= 3 &&
    (!addOverdrive || kilometresValid) &&
    !preview.data?.overdriveAlreadyPaid;

  return (
    <AdminSidePanel
      labelledBy="complete-ride-title"
      onClose={onClose}
      closeDisabled={mutation.isPending}
      size="md"
    >
      <form
        className="space-y-4 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) mutation.mutate();
        }}
      >
        <div className="flex items-start gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--status-success-bg)] text-[color:var(--status-success-fg)]">
            <TaskAltOutlinedIcon sx={{ fontSize: 16 }} />
          </span>
          <div>
            <h2
              id="complete-ride-title"
              className="text-base font-medium"
            >
              Complete ride
            </h2>
            <p className="mt-1 text-sm max-sm:text-xs text-muted-foreground">
              Charges the booked fare, never more unless you add overdriven
              kilometres. Releases the driver and records your identity and
              reason in the audit trail.
            </p>
          </div>
        </div>

        <div className="grid items-center gap-2 border-y border-border py-4 text-xs sm:grid-cols-2">
          <p>
            <span className="font-medium">Ride:</span>{' '}
            <span className="font-mono">{ride.id}</span>
          </p>
          <p>
            <span className="font-medium">Driver:</span>{' '}
            {ride.driverName || 'Unassigned'}
          </p>
          <p>
            <span className="font-medium">Status:</span>{' '}
            <StatusPill status={ride.status} />
          </p>
          <p>
            <span className="font-medium">Payment:</span>{' '}
            {ride.paymentType.replace(/_/g, ' ')}
          </p>
        </div>

        <section
          aria-labelledby="completion-fare-title"
          className="space-y-2 border-b border-border pb-4 text-sm max-sm:text-xs"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <h3
              id="completion-fare-title"
              className="text-xs font-medium"
            >
              Fare
            </h3>
            <FieldHelpButton
              title="Admin completion fare"
              description="Admin completion charges the booked fare: the quote plus rider-approved route edits and any frozen waiting fee. The live estimate is what automatic repricing would have charged and is shown for audit only."
            />
          </div>
          {preview.isError ? (
            <InlineNotice tone="error">
              Fare details could not be loaded. {getErrorMessage(preview.error)}
            </InlineNotice>
          ) : (
            <>
              <p className="flex justify-between gap-2">
                <span>
                  {previewKilometres !== undefined
                    ? 'Fare to charge (with overdrive)'
                    : 'Booked fare to charge'}
                </span>
                <strong>
                  {preview.isLoading
                    ? 'Loading…'
                    : formatMKDecimal(fareToCharge)}
                </strong>
              </p>
              <p className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span>Live system estimate (audit only)</span>
                <span>{formatMKDecimal(preview.data?.liveEstimatedFare)}</span>
              </p>
              <p className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span>Booked route / measured</span>
                <span>
                  {formatDistance(preview.data?.estimatedDistanceMeters)} /{' '}
                  {formatDistance(preview.data?.measuredDistanceMeters)}
                </span>
              </p>
              <p className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span>Time since pickup</span>
                <span>{formatDuration(preview.data?.elapsedSeconds)}</span>
              </p>
              {liveDifference > 0 ? (
                <InlineNotice tone="warning">
                  The live estimate is {formatMKDecimal(liveDifference)} above
                  the booked fare. It will not be charged.
                </InlineNotice>
              ) : null}
              {preview.data?.overdriveAlreadyPaid ? (
                <InlineNotice tone="error">
                  Part of this ride's over-distance charge is already paid.
                  Resolve it through a fare dispute instead.
                </InlineNotice>
              ) : null}
            </>
          )}
        </section>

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
          <fieldset className="space-y-2">
            <legend className={`mb-1 ${FORM_LABEL_CLASS}`}>
              Payment method
            </legend>
            {[
              {
                value: false,
                label: `Keep original payment method (${ride.paymentType.replace(/_/g, ' ')})`,
              },
              { value: true, label: 'Record as cash' },
            ].map((option) => (
              <label
                key={String(option.value)}
                className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
              >
                <InputControl
                  type="radio"
                  name="completion-payment-method"
                  checked={recordAsCash === option.value}
                  disabled={mutation.isPending}
                  onChange={() => {
                    setRecordAsCash(option.value);
                    setError('');
                  }}
                  className="h-4 w-4 border-border text-primary focus:ring-primary/30"
                />
                <span>{option.label}</span>
              </label>
            ))}
            <p className="text-[11px] text-muted-foreground">
              {recordAsCash
                ? 'The ride switches to cash and the mobile-money markup is removed. Any completed mobile-money payment is refunded to the rider wallet. The driver is recorded as holding the fare in cash.'
                : `The ride stays on ${ride.paymentType.replace(/_/g, ' ')}. Rides with a payment awaiting confirmation cannot be completed.`}
            </p>
          </fieldset>
        ) : null}

        {collectsCash ? (
          <div className="space-y-1">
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
                ? 'Wallet credit returns to the rider. The cash recorded rises by the credit removed; the driver’s earnings do not change.'
                : `Applied wallet credit: ${formatMKDecimal(ride.referralBalanceUsed ?? 0)}. It stays applied unless you select this option.`}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Cash recorded equals the fare to charge exactly.
            </p>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <CheckboxField
              label="Add overdriven kilometres"
              checked={addOverdrive}
              onChange={(checked) => {
                setAddOverdrive(checked);
                setError('');
              }}
              disabled={mutation.isPending}
            />
            <FieldHelpButton
              title="Overdriven kilometres"
              description="The only way to raise the fare here. Enter extra kilometres you have confirmed the driver drove beyond the booked route. They are priced on distance only; time a ride was left open is never charged."
            />
          </div>
          {addOverdrive ? (
            <NumberInputField
              label="Extra kilometres driven"
              value={overdrivenKilometres}
              onChange={(value) => {
                setOverdrivenKilometres(value);
                setError('');
              }}
              min={0.1}
              step="0.1"
              max={500}
              disabled={mutation.isPending}
              placeholder="e.g. 3.5"
            />
          ) : null}
          {addOverdrive &&
          overdrivenKilometres !== undefined &&
          !kilometresValid ? (
            <InlineNotice tone="error">
              Enter 0.1 to 500 km with at most one decimal place.
            </InlineNotice>
          ) : null}
        </div>

        {error ? <InlineNotice tone="error">{error}</InlineNotice> : null}

        <div className={`${PANEL_BOTTOM_STYLE} max-sm:flex-wrap`}>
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
            disabled={!canSubmit}
          >
            {mutation.isPending ? 'Completing ride…' : 'Confirm completion'}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}
