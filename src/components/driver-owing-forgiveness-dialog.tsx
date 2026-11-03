import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import {
  confirmDriverOwingForgiveness,
  previewDriverOwingForgiveness,
  requestDriverOwingForgivenessOtp,
} from '../api';
import type {
  DriverFinancialPositionCandidate,
  DriverOwingForgivenessOperation,
  WalletAllocationOtp,
} from '../types';
import { AdminSidePanel } from './admin-side-panel';
import { TextAreaControl } from './form-controls';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import { createRequestId } from '../utils/request-id';
import { formatMoney } from '../utils/formatters';
import { MetricCard } from './data-page-primitives';

function errorMessage(error: unknown, fallback: string) {
  const response = error as {
    response?: { data?: { error?: string } };
    message?: string;
  };
  return (
    response.response?.data?.error ??
    response.message ??
    fallback
  );
}

export function DriverOwingForgivenessDialog({
  drivers,
  onClose,
  onApplied,
}: {
  drivers: DriverFinancialPositionCandidate[];
  onClose: () => void;
  onApplied: (
    operation: DriverOwingForgivenessOperation,
  ) => void;
}) {
  const [requestId, setRequestId] =
    useState(createRequestId);
  const [reason, setReason] = useState('');
  const [operation, setOperation] =
    useState<DriverOwingForgivenessOperation>();
  const [otp, setOtp] = useState<WalletAllocationOtp>();
  const [digits, setDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill(''),
  );

  const preview = useMutation({
    mutationFn: () =>
      previewDriverOwingForgiveness({
        requestId,
        driverIds: drivers.map((driver) => driver.driverId),
        reason: reason.trim(),
      }),
    onSuccess: (value) => {
      setOperation(value);
      setOtp(undefined);
      setDigits(Array(OTP_LENGTH).fill(''));
    },
  });
  const sendOtp = useMutation({
    mutationFn: () => {
      if (!operation)
        throw new Error(
          'Review the forgiveness before requesting verification.',
        );
      return requestDriverOwingForgivenessOtp(operation.id);
    },
    onSuccess: (value) => {
      setOtp(value);
      setDigits(Array(OTP_LENGTH).fill(''));
    },
  });
  const confirm = useMutation({
    mutationFn: () => {
      if (!operation || !otp)
        throw new Error(
          'Request the verification code first.',
        );
      return confirmDriverOwingForgiveness(
        operation.id,
        otp.otpId,
        digits.join(''),
      );
    },
    onSuccess: onApplied,
  });

  const busy =
    preview.isPending ||
    sendOtp.isPending ||
    confirm.isPending;
  const error =
    preview.error ?? sendOtp.error ?? confirm.error;
  const total =
    operation?.totalAmountMwk ??
    drivers.reduce(
      (sum, driver) =>
        sum + Math.abs(driver.currentNetBalance),
      0,
    );
  const reviewItems =
    operation?.items ??
    drivers.map((driver) => ({
      driverId: driver.driverId,
      driverName: driver.driverName,
      currentNetBalance: driver.currentNetBalance,
      forgivenessAmountMwk: Math.abs(
        driver.currentNetBalance,
      ),
    }));
  const resetReview = () => {
    setOperation(undefined);
    setOtp(undefined);
    setDigits(Array(OTP_LENGTH).fill(''));
    setRequestId(createRequestId());
    preview.reset();
    sendOtp.reset();
    confirm.reset();
  };

  return (
    <AdminSidePanel
      labelledBy="driver-owing-forgiveness-title"
      onClose={onClose}
      closeDisabled={busy}
      size="md"
    >
      <header className="flex items-start justify-between gap-2 border-b border-border p-5">
        <div>
          <h2
            id="driver-owing-forgiveness-title"
            className="text-base font-semibold text-foreground"
          >
            Forgive Driver Owing Balance
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            This clears the selected drivers’ money owed to
            Ecoride. The action is permanent, audited, and
            requires an OTP sent to your admin email.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={onClose}
          disabled={busy}
        >
          Close
        </button>
      </header>

      <div className="space-y-5 p-5">
        <div className="space-y-2">
          {reviewItems.map((item) => (
            <MetricCard
              key={item.driverId}
              label={item.driverName}
              value={formatMoney(item.forgivenessAmountMwk)}
              note="Forgiveness amount"
            />
          ))}
        </div>
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <div className="font-semibold">
            {drivers.length} driver
            {drivers.length === 1 ? '' : 's'} selected
          </div>
          <div className="mt-1">
            Current reviewed amount: {formatMoney(total)}
          </div>
        </div>

        {!operation ? (
          <div>
            <label
              className="mb-2 block text-sm font-semibold text-foreground"
              htmlFor="driver-owing-reason"
            >
              Reason for forgiveness
            </label>
            <TextAreaControl
              id="driver-owing-reason"
              className="input-corporate min-h-28 py-2"
              value={reason}
              onChange={(event) =>
                setReason(event.target.value)
              }
              placeholder="Record the approved business reason for clearing this driver owing balance."
              disabled={busy}
              maxLength={500}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Use at least 3 characters. This reason is
              retained in the ledger audit.
            </p>
          </div>
        ) : (
          <div className="rounded-md border border-border bg-muted/30 p-3 text-xs">
            <div className="font-semibold text-foreground">
              Review reason
            </div>
            <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
              {operation.reason}
            </p>
          </div>
        )}

        {otp ? (
          <div className="space-y-3 rounded-md border border-blue-200 bg-blue-50 p-3">
            <p className="text-xs text-blue-900">
              Enter the {OTP_LENGTH}-digit code sent to{' '}
              <span className="font-semibold">
                {otp.destinationMasked}
              </span>
              .
            </p>
            <OtpCodeInput
              digits={digits}
              onDigitsChange={setDigits}
              autoFocusKey={otp.destinationMasked}
              disabled={busy}
              extraClasses="otp-code-input-alt"
            />
          </div>
        ) : null}

        {error ? (
          <p
            className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            role="alert"
          >
            {errorMessage(
              error,
              'The forgiveness action could not be completed.',
            )}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          {operation ? (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={resetReview}
                disabled={busy}
              >
                Edit review
              </button>
              {!otp ? (
                <button
                  type="button"
                  className="btn-red"
                  onClick={() => sendOtp.mutate()}
                  disabled={busy}
                >
                  {sendOtp.isPending
                    ? 'Sending code…'
                    : 'Send verification code'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-red"
                  onClick={() => confirm.mutate()}
                  disabled={
                    busy ||
                    digits.join('').length !== OTP_LENGTH
                  }
                >
                  {confirm.isPending
                    ? 'Applying forgiveness…'
                    : 'Forgive selected drivers'}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className="btn-red"
              onClick={() => preview.mutate()}
              disabled={
                busy ||
                reason.trim().length < 3 ||
                drivers.length === 0
              }
            >
              {preview.isPending
                ? 'Reviewing balances…'
                : 'Review forgiveness'}
            </button>
          )}
        </div>
      </div>
    </AdminSidePanel>
  );
}
