import { useId, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AdminSidePanel } from './admin-side-panel';
import {
  getAdminRideRestorePreview,
  requestAdminRideRestoreOtp,
  restoreAdminCancelledRide,
  type AdminLiveRide,
  type AdminRestoreCancelledRideResponse,
  type AdminRestoreWalletCreditResolution,
  getUserFacingError,
} from '../api';
import { adminQueryKeys, shouldRetryAdminQuery } from '../utils/admin-query';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import { PageHeader } from './data-page-primitives';
import {
  CheckboxField,
  FORM_LABEL_CLASS,
  InputControl,
  NumberInputField,
  TextAreaField,
  TextInputField,
} from './form-controls';
import { DateInputField } from './date-controls';
import { DataSelector } from './data-selector';
import { EcorideCloseIcon, EcorideInfoIcon } from '@/icons-barrel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import {
  EMPTY_EXTERNAL_DRIVER_PAYOUT,
  RESTORE_WALLET_CREDIT_OPTIONS,
  canSendRideRestoreCode,
  describeRestoreCashConfirmation,
  describeRestorePromo,
  describeRestoreWalletCredit,
  describeRestoreWalletCreditConfirmation,
  describeRestoreWalletCreditOption,
  formatRestoreWalletCreditBuckets,
  getRestorePromo,
  getRestoreWalletCredit,
  getRideRestoreGate,
  isRestoreWalletCreditChoiceValid,
  EXTERNAL_PAYOUT_BANK_NAME_MAX,
  EXTERNAL_PAYOUT_BANK_REFERENCE_MAX,
  EXTERNAL_PAYOUT_NOTE_MAX,
  buildRideRestoreRequest,
  getRestorableDrivers,
  isMobileMoneyPayment,
  toLocalDateTimeInputValue,
  validateExternalDriverPayout,
  type ExternalDriverPayoutForm,
} from '../utils/ride-restore';

export {
  canRestoreCancelledRide,
  getRestorableDrivers,
} from '../utils/ride-restore';

/** Error line under one field, as in the suspend and revoke driver dialogs. */
function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p
      id={id}
      className="mt-1 text-xs text-destructive"
    >
      {message}
    </p>
  ) : null;
}

export function RideRestoreDialog({
  ride,
  onClose,
  onRestored,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onRestored: (
    response: AdminRestoreCancelledRideResponse,
    creditedDriverName: string,
  ) => void;
}) {
  const fieldId = useId();
  const isMobileMoney = isMobileMoneyPayment(ride.paymentType);
  const drivers = useMemo(() => getRestorableDrivers(ride), [ride]);
  const [creditedDriverId, setCreditedDriverId] = useState(() =>
    drivers.length === 1 ? drivers[0].value : '',
  );
  const creditedDriver = drivers.find(
    (driver) => driver.value === creditedDriverId,
  );
  const [reason, setReason] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill(''),
  );
  const [emailHint, setEmailHint] = useState('');
  const [error, setError] = useState('');
  const [payoutEnabled, setPayoutEnabled] = useState(false);
  const [payout, setPayout] = useState<ExternalDriverPayoutForm>(
    EMPTY_EXTERNAL_DRIVER_PAYOUT,
  );
  const [payoutSubmitted, setPayoutSubmitted] = useState(false);
  // The external payout section applies to mobile-money rides only; cash is unchanged.
  const sendsPayout = isMobileMoney && payoutEnabled;
  const payoutErrors = sendsPayout ? validateExternalDriverPayout(payout) : {};
  const payoutValid = Object.keys(payoutErrors).length === 0;
  const shownPayoutErrors = payoutSubmitted ? payoutErrors : {};
  const updatePayout = <K extends keyof ExternalDriverPayoutForm>(
    field: K,
    value: ExternalDriverPayoutForm[K],
  ) => {
    setPayout((current) => ({ ...current, [field]: value }));
    setError('');
  };
  const payoutFieldProps = (field: keyof ExternalDriverPayoutForm) => {
    const id = `${fieldId}-${field}`;
    const invalid = Boolean(shownPayoutErrors[field]);
    return {
      id,
      'aria-invalid': invalid,
      'aria-describedby': invalid ? `${id}-error` : undefined,
    };
  };

  const previewQuery = useQuery({
    queryKey: adminQueryKeys.rideActivity.restorePreview(ride.id),
    queryFn: ({ signal }) => getAdminRideRestorePreview(ride.id, signal),
    retry: shouldRetryAdminQuery,
    // Every open checks again: no cached result is reused between opens.
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });
  const gate = getRideRestoreGate({
    // A refetch, or one paused while offline, counts as checking, so a stale
    // result never enables actions.
    isPending: previewQuery.isPending,
    fetchStatus: previewQuery.fetchStatus,
    isError: previewQuery.isError,
    preview: previewQuery.data,
  });
  const codeAllowed = canSendRideRestoreCode(gate);
  const walletCredit = getRestoreWalletCredit(gate);
  const promoStatement = describeRestorePromo(getRestorePromo(gate));
  const [walletCreditResolution, setWalletCreditResolution] =
    useState<AdminRestoreWalletCreditResolution | null>(null);
  const walletCreditConfirmation = describeRestoreWalletCreditConfirmation(
    walletCredit,
    walletCreditResolution,
  );
  const walletChoiceValid = isRestoreWalletCreditChoiceValid(
    walletCredit,
    walletCreditResolution,
  );

  const requestOtp = useMutation({
    mutationFn: () => requestAdminRideRestoreOtp(ride.id),
    onSuccess: (response) => {
      setEmailHint(response.emailHint);
      setError('');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
    },
    onError: (mutationError) => {
      setError(
        getUserFacingError(
          mutationError,
          'Could not send the verification code.',
        ),
      );
    },
  });

  const restoreRide = useMutation({
    mutationFn: () =>
      restoreAdminCancelledRide(
        ride.id,
        buildRideRestoreRequest({
          reason,
          otpCode: otpDigits.join(''),
          driverId: creditedDriverId,
          externalDriverPayout: sendsPayout ? payout : null,
          walletCreditResolution: walletCredit ? walletCreditResolution : null,
        }),
      ),
    onSuccess: (response) =>
      onRestored(
        response,
        (creditedDriver?.label ?? '').replace(' (assigned now)', ''),
      ),
    onError: (mutationError) => {
      setError(
        getUserFacingError(
          mutationError,
          'Could not restore this ride as completed.',
        ),
      );
    },
  });

  const isBusy = requestOtp.isPending || restoreRide.isPending;
  const otpCode = otpDigits.join('');
  const reasonValid = reason.trim().length >= 3;

  return (
    <AdminSidePanel
      labelledBy="restore-ride-title"
      onClose={onClose}
      closeDisabled={isBusy}
      size="lg"
    >
      <div className="space-y-4 p-4">
        <div className="relative mr-5 max-sm:mr-0 max-sm:[&_h1]:pr-12">
          <PageHeader
            right={
              <button
                type="button"
                className="btn-secondary-round transition max-sm:absolute max-sm:right-0 max-sm:top-0"
                aria-label="Close"
                disabled={isBusy}
                onClick={onClose}
              >
                <EcorideCloseIcon sx={{ fontSize: 20 }} />
              </button>
            }
            title="Restore ride as completed?"
            subtitle={
              isMobileMoney ? (
                <p className="text-muted-foreground">
                  Use this only for a ride that was actually taken. The ride is
                  marked Completed at its booked fare and credited to the driver
                  you choose. The refund of the rider&apos;s mobile-money
                  payment to their Ecoride wallet is taken back, and that
                  payment pays the fare.{' '}
                  {walletCreditConfirmation
                    ? `${walletCreditConfirmation} `
                    : ''}
                  The driver&apos;s cancellation penalty for this ride is
                  reversed. The cancellation is kept in the ride log, and no
                  driver&apos;s current status is changed.
                </p>
              ) : (
                <p className="text-muted-foreground">
                  Use this only for a ride that was actually taken.{' '}
                  {describeRestoreCashConfirmation(
                    walletCredit,
                    walletCreditResolution,
                  )}{' '}
                  {walletCreditConfirmation
                    ? `${walletCreditConfirmation} `
                    : ''}
                  The driver&apos;s cancellation penalty for this ride is
                  reversed. The cancellation is kept in the ride log, and no
                  driver&apos;s current status is changed.
                </p>
              )
            }
          />
        </div>

        <div className="-mx-4 px-4 border-t border-border pt-4">
          <div className="rounded-lg border border-border bg-muted/40 p-4 max-sm:!rounded-none max-sm:border-x-0 max-sm:bg-transparent max-sm:px-0 text-xs space-y-3">
            <p>
              <span className="font-medium">Ride:</span>{' '}
              <span className="font-mono">{ride.id}</span>
            </p>
            <p className="mt-1">
              <span className="font-medium">Rider:</span>{' '}
              {ride.riderName || '—'}
            </p>
            <p className="mt-1">
              <span className="font-medium">Driver:</span>{' '}
              {ride.driverName || 'Unassigned'}
            </p>
          </div>
        </div>

        {gate.kind !== 'unavailable' ? (
          <div className="-mx-4 px-4 border-t border-border pt-4 space-y-3">
            {gate.kind === 'checking' ? (
              <p
                className="text-xs text-muted-foreground"
                role="status"
              >
                Checking whether this ride can be restored...
              </p>
            ) : null}
            {gate.kind === 'failed' ? (
              <div className="space-y-2">
                <p
                  className="text-xs text-destructive"
                  role="alert"
                >
                  {getUserFacingError(
                    previewQuery.error,
                    'Could not check whether this ride can be restored.',
                  )}
                </p>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={previewQuery.isFetching}
                  onClick={() => void previewQuery.refetch()}
                >
                  {previewQuery.isFetching ? 'Checking...' : 'Check again'}
                </button>
              </div>
            ) : null}
            {gate.kind === 'blocked' ? (
              <p
                className="text-xs text-destructive"
                role="alert"
              >
                {gate.reason}
              </p>
            ) : null}
            {walletCredit ? (
              <fieldset className="space-y-2">
                <legend className={`mb-1 ${FORM_LABEL_CLASS}`}>
                  Wallet credit (required)
                </legend>
                <p className="text-xs text-foreground">
                  {describeRestoreWalletCredit(walletCredit)}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {formatRestoreWalletCreditBuckets(walletCredit)}
                </p>
                {RESTORE_WALLET_CREDIT_OPTIONS.map((option) => {
                  const optionDisabled =
                    option.value === 'reclaim_from_wallet' &&
                    !walletCredit.canReclaim;
                  const helpId = `${fieldId}-${option.value}-help`;
                  return (
                    <div key={option.value}>
                      <label
                        className={`flex items-center gap-2 text-xs text-foreground ${optionDisabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                      >
                        <InputControl
                          type="radio"
                          name={`${fieldId}-wallet-credit`}
                          checked={walletCreditResolution === option.value}
                          disabled={isBusy || optionDisabled || !codeAllowed}
                          aria-describedby={helpId}
                          onChange={() => {
                            setWalletCreditResolution(option.value);
                            setError('');
                          }}
                          className="h-4 w-4 border-border text-primary focus:ring-primary/30"
                        />
                        <span>{option.label}</span>
                      </label>
                      <p
                        id={helpId}
                        className="ml-6 text-[11px] text-muted-foreground"
                      >
                        {describeRestoreWalletCreditOption(
                          option.value,
                          walletCredit,
                        )}
                      </p>
                    </div>
                  );
                })}
              </fieldset>
            ) : null}
            {promoStatement ? (
              <p className="text-xs text-foreground">{promoStatement}</p>
            ) : null}
            {gate.kind === 'eligible' && !walletCredit && !promoStatement ? (
              <p
                className="text-xs text-muted-foreground"
                role="status"
              >
                This ride can be restored. It used no wallet credit or
                promotion.
              </p>
            ) : null}
          </div>
        ) : null}

        <DataSelector
          label="Driver who completed the ride"
          value={creditedDriverId}
          options={drivers}
          onChange={(value) => {
            setCreditedDriverId(value);
            setError('');
          }}
          disabled={isBusy}
          placeholder="Select the driver to credit"
          helpText="Only drivers who accepted this ride are listed."
        />

        <TextAreaField
          label="Restore reason (required)"
          value={reason}
          onChange={(value) => {
            setReason(value);
            setError('');
          }}
          rows={4}
          maxLength={1000}
          required
          disabled={isBusy}
          placeholder="Describe how you confirmed this ride was taken"
        />

        {isMobileMoney ? (
          <div className="-mx-4 px-4 border-t border-border pt-4 space-y-4">
            <div className="space-y-1">
              <CheckboxField
                label="Driver already paid outside Ecoride"
                checked={payoutEnabled}
                onChange={(checked) => {
                  setPayoutEnabled(checked);
                  setPayoutSubmitted(false);
                  setError('');
                }}
                disabled={isBusy}
              />
              <p className="text-xs text-muted-foreground">
                Record a bank payment the driver already received for this ride,
                so the automated payout does not pay them again. If it is more
                than the driver&apos;s share of the fare, Ecoride absorbs the
                difference.
              </p>
            </div>

            {payoutEnabled ? (
              <>
                <div>
                  <NumberInputField
                    {...payoutFieldProps('amountMwk')}
                    label="Amount paid (MWK)"
                    value={payout.amountMwk}
                    onChange={(value) => updatePayout('amountMwk', value)}
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    disabled={isBusy}
                  />
                  <FieldError
                    id={`${fieldId}-amountMwk-error`}
                    message={shownPayoutErrors.amountMwk}
                  />
                </div>
                <div>
                  <DateInputField
                    {...payoutFieldProps('paidAtLocal')}
                    type="datetime-local"
                    label="Paid at"
                    value={payout.paidAtLocal}
                    onChange={(value) => updatePayout('paidAtLocal', value)}
                    max={toLocalDateTimeInputValue(new Date())}
                    helperText="Your local date and time."
                    inputClassName="w-full"
                    disabled={isBusy}
                  />
                  <FieldError
                    id={`${fieldId}-paidAtLocal-error`}
                    message={shownPayoutErrors.paidAtLocal}
                  />
                </div>
                <div>
                  <TextInputField
                    {...payoutFieldProps('bankName')}
                    label="Bank name"
                    value={payout.bankName}
                    onChange={(value) => updatePayout('bankName', value)}
                    maxLength={EXTERNAL_PAYOUT_BANK_NAME_MAX}
                    disabled={isBusy}
                  />
                  <FieldError
                    id={`${fieldId}-bankName-error`}
                    message={shownPayoutErrors.bankName}
                  />
                </div>
                <div>
                  <TextInputField
                    {...payoutFieldProps('bankTransactionReference')}
                    label="Bank transaction reference"
                    value={payout.bankTransactionReference}
                    onChange={(value) =>
                      updatePayout('bankTransactionReference', value)
                    }
                    maxLength={EXTERNAL_PAYOUT_BANK_REFERENCE_MAX}
                    disabled={isBusy}
                  />
                  <FieldError
                    id={`${fieldId}-bankTransactionReference-error`}
                    message={shownPayoutErrors.bankTransactionReference}
                  />
                </div>
                <div>
                  <TextAreaField
                    {...payoutFieldProps('note')}
                    label="Note (optional)"
                    value={payout.note}
                    onChange={(value) => updatePayout('note', value)}
                    rows={3}
                    maxLength={EXTERNAL_PAYOUT_NOTE_MAX}
                    disabled={isBusy}
                  />
                  <FieldError
                    id={`${fieldId}-note-error`}
                    message={shownPayoutErrors.note}
                  />
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        {emailHint ? (
          <div className="my-4 space-y-3">
            <p className="text-xs text-muted-foreground">
              Enter the 6-digit code sent to{' '}
              <span className="font-medium text-foreground">{emailHint}</span>.
            </p>
            <OtpCodeInput
              digits={otpDigits}
              onDigitsChange={setOtpDigits}
              autoFocusKey={emailHint}
              disabled={isBusy}
              extraClasses="otp-code-input-alt"
            />
          </div>
        ) : (
          <p className="inline-flex items-center gap-2 text-xs text-muted-foreground mt-4">
            <EcorideInfoIcon sx={{ fontSize: 20 }} />
            To continue, send a single-use verification code to your super-admin
            email.
          </p>
        )}

        {error ? (
          <p
            className="mt-4 rounded-md bg-red-50 px-3 py-2 max-sm:!rounded-none max-sm:bg-transparent max-sm:px-0 text-xs text-red-700"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <div className={`${PANEL_BOTTOM_STYLE} max-sm:flex-wrap`}>
          <button
            type="button"
            className="btn-secondary"
            disabled={isBusy}
            onClick={onClose}
          >
            Cancel
          </button>
          {!emailHint ? (
            <button
              type="button"
              className="btn-primary"
              disabled={isBusy || !codeAllowed}
              onClick={() => requestOtp.mutate()}
            >
              {requestOtp.isPending
                ? 'Sending code...'
                : 'Send verification code'}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn-secondary"
                disabled={isBusy || !codeAllowed}
                onClick={() => requestOtp.mutate()}
              >
                {requestOtp.isPending ? 'Sending...' : 'Resend code'}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={
                  isBusy ||
                  !codeAllowed ||
                  !walletChoiceValid ||
                  !reasonValid ||
                  !creditedDriver ||
                  otpCode.length !== OTP_LENGTH
                }
                onClick={() => {
                  setPayoutSubmitted(true);
                  if (payoutValid) restoreRide.mutate();
                }}
              >
                {restoreRide.isPending
                  ? 'Restoring ride...'
                  : 'Restore as completed'}
              </button>
            </>
          )}
        </div>
      </div>
    </AdminSidePanel>
  );
}
