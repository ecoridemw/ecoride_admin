import { useState } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import {
  keepPreviousData,
  useMutation,
  useQuery,
} from '@tanstack/react-query';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import {
  adminCompleteRide,
  getAdminCompletionPreview,
  type AdminCompleteRideResponse,
  type AdminLiveRide,
} from '../api';
import {
  CheckboxField,
  InputControl,
  NumberInputField,
  TextAreaField,
} from './form-controls';
import { FieldHelpButton } from './field-help-button';
import {
  formatDistance,
  formatDuration,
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

function formatMoney(
  value: number | null | undefined,
): string {
  return value === null || value === undefined
    ? '—'
    : `MWK ${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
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
  onCompleted: (
    response: AdminCompleteRideResponse,
  ) => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [removeWalletCredit, setRemoveWalletCredit] =
    useState(false);
  const [recordAsCash, setRecordAsCash] = useState(false);
  const [addOverdrive, setAddOverdrive] = useState(false);
  const [overdrivenKilometres, setOverdrivenKilometres] =
    useState<number>();
  const isCash =
    !ride.paymentType ||
    ride.paymentType.toLowerCase() === 'cash';
  const canRecordAsCash =
    !isCash &&
    ride.paymentType.toLowerCase() !== 'corporate';
  // A converted ride follows the same cash collection rules as a cash booking.
  const collectsCash =
    isCash || (canRecordAsCash && recordAsCash);
  const kilometresValid = validKilometres(
    overdrivenKilometres,
  );
  const previewKilometres =
    addOverdrive && kilometresValid
      ? overdrivenKilometres
      : undefined;
  const preview = useQuery({
    queryKey: [
      'adminCompletionPreview',
      ride.id,
      previewKilometres ?? null,
    ],
    queryFn: ({ signal }) =>
      getAdminCompletionPreview(
        ride.id,
        previewKilometres,
        signal,
      ),
    placeholderData: keepPreviousData,
  });
  const fareToCharge =
    previewKilometres !== undefined
      ? preview.data?.repricedFare
      : preview.data?.bookedFare;
  const liveDifference = preview.data
    ? preview.data.liveEstimatedFare -
      preview.data.bookedFare
    : 0;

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
        ...(addOverdrive && kilometresValid
          ? { overdrivenKilometres }
          : {}),
      }),
    onSuccess: onCompleted,
    onError: (mutationError) =>
      setError(getErrorMessage(mutationError)),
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
        className="space-y-4 p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) mutation.mutate();
        }}
      >
        <div className="flex items-start gap-2">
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
              Charges the booked fare, never more unless you
              add overdriven kilometres. Releases the driver
              and records your identity and reason in the
              audit trail.
            </p>
          </div>
        </div>

        <div className="grid gap-2 border-y border-border py-4 text-xs sm:grid-cols-2">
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
        </div>

        <section
          aria-labelledby="completion-fare-title"
          className="space-y-2 border-b border-border pb-4 text-sm"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <h3
              id="completion-fare-title"
              className="text-xs font-semibold"
            >
              Fare
            </h3>
            <FieldHelpButton
              title="Admin completion fare"
              description="Admin completion charges the booked fare: the quote plus rider-approved route edits and any frozen waiting fee. The live estimate is what automatic repricing would have charged and is shown for audit only."
            />
          </div>
          {preview.isError ? (
            <p
              className="text-xs text-red-700"
              role="alert"
            >
              Fare details could not be loaded.{' '}
              {getErrorMessage(preview.error)}
            </p>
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
                    : formatMoney(fareToCharge)}
                </strong>
              </p>
              <p className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  Live system estimate (audit only)
                </span>
                <span>
                  {formatMoney(
                    preview.data?.liveEstimatedFare,
                  )}
                </span>
              </p>
              <p className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span>Booked route / measured</span>
                <span>
                  {formatDistance(
                    preview.data?.estimatedDistanceMeters,
                  )}{' '}
                  /{' '}
                  {formatDistance(
                    preview.data?.measuredDistanceMeters,
                  )}
                </span>
              </p>
              <p className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span>Time since pickup</span>
                <span>
                  {formatDuration(
                    preview.data?.elapsedSeconds,
                  )}
                </span>
              </p>
              {liveDifference > 0 ? (
                <p
                  role="status"
                  className="text-xs text-amber-600"
                >
                  The live estimate is{' '}
                  {formatMoney(liveDifference)} above the
                  booked fare. It will not be charged.
                </p>
              ) : null}
              {preview.data?.overdriveAlreadyPaid ? (
                <p
                  className="text-xs text-red-700"
                  role="alert"
                >
                  Part of this ride's over-distance charge
                  is already paid. Resolve it through a fare
                  dispute instead.
                </p>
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
            <legend className="mb-1 block text-xs font-semibold text-foreground">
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
                : `Applied wallet credit: ${formatMoney(ride.referralBalanceUsed ?? 0)}. It stays applied unless you select this option.`}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Cash recorded equals the fare to charge
              exactly.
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
            <p className="text-[11px] text-red-700">
              Enter 0.1 to 500 km with at most one decimal
              place.
            </p>
          ) : null}
        </div>

        {error ? (
          <p
            className="text-sm text-red-700"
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
            disabled={!canSubmit}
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
