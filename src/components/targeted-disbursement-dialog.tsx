import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { ActionSnackbar } from './action-snackbar';
import {
  describeDriverPayoutHolds,
  describeHoldTiming,
} from '../utils/disbursement-hold-feedback';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  executeTargetedDriverDisbursementRun,
  getDriver,
  getDriverDisbursementBatch,
  requestDisbursementOtp,
  verifyDisbursementOtp,
} from '../api';
import { useAuth } from '../context/auth-context';
import type { DriverFinancialPositionCandidate } from '../types';
import { formatMoney } from '../utils/formatters';
import { createRequestId } from '../utils/request-id';
import OtpCodeInput, { OTP_LENGTH, formatOtpCountdown } from './otp-code-input';

export function TargetedDisbursementDialog({
  drivers,
  onClose,
  onCompleted,
}: {
  drivers: DriverFinancialPositionCandidate[];
  onClose: () => void;
  onCompleted?: (message: string) => void;
}) {
  const panelTitleId = useId();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const adminEmail = user?.email ?? '';

  const [snackbarError, setSnackbarError] = useState<string | null>(null);
  const dismissSnackbar = useCallback(() => setSnackbarError(null), []);
  const driverDetails = useQueries({
    queries: drivers.map((driver) => ({
      queryKey: ['driver', driver.driverId],
      queryFn: () => getDriver(driver.driverId),
      staleTime: 0,
    })),
  });
  const [requestId, setRequestId] = useState(createRequestId);
  const [otpSent, setOtpSent] = useState(false);
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpRequestedAt, setOtpRequestedAt] = useState<number | null>(null);
  const [clock, setClock] = useState<number>(Date.now());

  const total = drivers.reduce(
    (sum, driver) => sum + Math.max(0, driver.matureAvailableBalance),
    0,
  );
  const warnings = drivers.flatMap((driver, index) => {
    const detail = driverDetails[index];
    const holds = detail.data
      ? describeDriverPayoutHolds(detail.data, clock)
      : [];
    const messages = [...holds];
    if (driver.ineligibilityReason && !holds.length) {
      messages.push(
        driver.ineligibilityReason +
          (driver.disbursementHoldUntil
            ? ` ${describeHoldTiming(driver.disbursementHoldUntil, clock)}`
            : ''),
      );
    }
    if (detail.isError)
      messages.push(
        'Unable to refresh hold details. The server will recheck restrictions when triggered.',
      );
    return messages.map((message) => ({
      driverId: driver.driverId,
      driverName: driver.driverName,
      message,
    }));
  });

  const maskedEmail = useMemo(() => {
    if (!adminEmail) return 'your administrator email';
    const at = adminEmail.indexOf('@');
    if (at <= 1) return adminEmail;
    return `${adminEmail.slice(0, 2)}***${adminEmail.slice(at)}`;
  }, [adminEmail]);

  const resendAvailableInSeconds = otpRequestedAt
    ? Math.max(0, Math.ceil((otpRequestedAt + 60 * 1000 - clock) / 1000))
    : 0;

  useEffect(() => {
    setClock(Date.now());
    const timerId = window.setInterval(() => {
      setClock(Date.now());
    }, 1000);
    return () => window.clearInterval(timerId);
  }, []);

  const sendOtpMutation = useMutation({
    mutationFn: async () => {
      setOtpError(null);
      if (!adminEmail) {
        throw new Error(
          'Your administrator account is missing an email address.',
        );
      }
      return requestDisbursementOtp(adminEmail);
    },
    onSuccess: () => {
      setOtpSent(true);
      setDigits(Array(OTP_LENGTH).fill(''));
      const requestedAt = Date.now();
      setOtpRequestedAt(requestedAt);
      setClock(requestedAt);
      setOtpError(null);
    },
    onError: (err: unknown) => {
      setOtpError(
        (err as Error).message || 'Failed to send verification code.',
      );
    },
  });

  const triggerMutation = useMutation({
    mutationFn: async () => {
      setOtpError(null);
      const code = digits.join('');
      if (code.length !== OTP_LENGTH) {
        throw new Error(
          `Please enter the complete ${OTP_LENGTH}-digit verification code.`,
        );
      }

      // Step 1: Verify OTP code
      const verification = await verifyDisbursementOtp(adminEmail, code);
      if (!verification.verified) {
        throw new Error(
          'Invalid or expired verification code. Please request a new code and try again.',
        );
      }

      // Step 2: Execute targeted payout run
      const batch = await executeTargetedDriverDisbursementRun(
        drivers.map((driver) => driver.driverId),
        requestId,
      );
      // A successful HTTP response can still contain individual payout failures.
      const detail = batch.status.includes('dry_run')
        ? null
        : await getDriverDisbursementBatch(batch.id);
      const failures =
        detail?.disbursements
          .filter(
            (payout) =>
              ['failed', 'requires_review', 'unknown'].includes(
                payout.status,
              ) ||
              (payout.status === 'reserved' && payout.failureMessage),
          )
          .map(
            (payout) =>
              `${payout.driverName}: ${payout.failureMessage || `Payout ${payout.status.replace(/_/g, ' ')}; review this disbursement before retrying.`}`,
          ) ?? [];
      return { batch, failures };
    },
    onSuccess: async ({ batch, failures }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['driverFinancialPositions'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['driverDisbursements'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['driverDisbursementBatches'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['drivers'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['driver'],
        }),
      ]);
      if (failures.length) {
        const message = failures.join(' ');
        setOtpError(message);
        setSnackbarError(message);
        return;
      }
      onCompleted?.(
        batch.status.includes('dry_run')
          ? `Dry run created for ${batch.eligibleDriverCount} driver${batch.eligibleDriverCount === 1 ? '' : 's'}.`
          : `Payout run created for ${batch.eligibleDriverCount} driver${batch.eligibleDriverCount === 1 ? '' : 's'}.`,
      );
      onClose();
    },
    onError: (err: unknown) => {
      const message =
        err instanceof Error
          ? err.message
          : 'Disbursement payout request failed.';
      setOtpError(message);
      setSnackbarError(message);
    },
  });

  const busy = sendOtpMutation.isPending || triggerMutation.isPending;

  const handleResetOtp = () => {
    setOtpSent(false);
    setDigits(Array(OTP_LENGTH).fill(''));
    setOtpError(null);
    setRequestId(createRequestId());
    sendOtpMutation.reset();
    triggerMutation.reset();
  };

  return (
    <>
      <AdminSidePanel
        labelledBy={panelTitleId + '-1'}
        onClose={onClose}
        size="md"
        closeDisabled={busy}
      >
        <div
          className="w-full overflow-y-auto bg-white dark:bg-slate-950 min-h-full max-sm:flex max-sm:flex-col"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="border-b border-border p-5 max-sm:!px-gutter">
            <h3
              id={panelTitleId + '-1'}
              className="text-base font-medium text-foreground"
            >
              Trigger selected driver disbursement
              {drivers.length === 1 ? '' : 's'}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              The system recalculates each driver’s full mature available
              balance and validates payout accounts before reserving funds.
              Administrative OTP verification is required.
            </p>
          </div>

          <div className="space-y-4 p-5 max-sm:!px-gutter">
            <div className="grid grid-cols-2 gap-2">
              <div className="admin-panel-muted p-3 max-sm:!rounded-none max-sm:!border-0 max-sm:!bg-transparent max-sm:!p-0">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  Selected drivers
                </div>
                <div className="mt-1 text-xl font-medium text-foreground max-sm:text-base">
                  {drivers.length}
                </div>
              </div>
              <div className="admin-panel-muted p-3 max-sm:!rounded-none max-sm:!border-0 max-sm:!bg-transparent max-sm:!p-0">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  Current mature total
                </div>
                <div className="mt-1 text-xl font-medium text-foreground max-sm:text-base">
                  {formatMoney(total)}
                </div>
              </div>
            </div>

            <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border max-sm:!rounded-none max-sm:border-x-0">
              {drivers.map((driver) => (
                <div
                  key={driver.driverId}
                  className="flex items-start justify-between gap-4 px-3 py-3 max-sm:px-0"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/drivers/${driver.driverId}`}
                      className="block truncate text-sm font-medium text-foreground hover:text-blue-700 hover:underline max-sm:text-xs"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {driver.driverName}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {driver.payoutMethodType?.replace(/_/g, ' ') ??
                        (driver.eligibleForDisbursement
                          ? 'Verified payout method'
                          : 'No payout method')}{' '}
                      {driver.payoutMethodMasked ?? ''}
                    </div>
                    {!driver.eligibleForDisbursement ? (
                      <div className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                        {driver.ineligibilityReason}
                      </div>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right text-sm font-medium text-foreground max-sm:text-xs">
                    {formatMoney(driver.matureAvailableBalance)}
                  </div>
                </div>
              ))}
            </div>

            {warnings.length > 0 ? (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0">
                <span className="font-medium">
                  Payout eligibility and holds:
                </span>
                <ul className="mt-1 space-y-2">
                  {warnings.map((warning, index) => (
                    <li key={`${warning.driverId}-${index}`}>
                      <span className="font-medium">{warning.driverName}:</span>{' '}
                      {warning.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {otpSent ? (
              <div className="space-y-3 rounded-md border border-blue-200 bg-blue-50 p-4 dark:border-blue-900/50 dark:bg-blue-950/30 max-sm:!rounded-none max-sm:border-x-0 max-sm:bg-transparent max-sm:px-0">
                <div className="flex items-center justify-between gap-2 max-sm:flex-wrap">
                  <p className="text-xs font-medium text-blue-950 dark:text-blue-200">
                    Enter the {OTP_LENGTH}-digit code sent to{' '}
                    <span className="font-bold">{maskedEmail}</span>.
                  </p>
                  <button
                    type="button"
                    disabled={busy || resendAvailableInSeconds > 0}
                    onClick={() => sendOtpMutation.mutate()}
                    className="text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline disabled:text-muted-foreground disabled:no-underline dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    {resendAvailableInSeconds > 0
                      ? `Resend in ${formatOtpCountdown(resendAvailableInSeconds)}`
                      : 'Resend code'}
                  </button>
                </div>
                <OtpCodeInput
                  digits={digits}
                  onDigitsChange={setDigits}
                  autoFocusKey={otpRequestedAt ?? undefined}
                  disabled={busy}
                  extraClasses="otp-code-input-alt"
                />
              </div>
            ) : null}

            {otpError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300 max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0"
              >
                {otpError}
              </div>
            ) : null}
          </div>

          <div className="flex flex-row-reverse flex-wrap gap-2 border-t border-border bg-gray-50 p-4 dark:bg-slate-900 max-sm:mt-auto max-sm:px-gutter max-sm:[&>*]:flex-1">
            {!otpSent ? (
              <>
                <button
                  type="button"
                  className="btn-red"
                  disabled={drivers.length === 0 || busy}
                  onClick={() => sendOtpMutation.mutate()}
                >
                  {sendOtpMutation.isPending
                    ? 'Sending verification code…'
                    : 'Send verification code'}
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={onClose}
                  disabled={busy}
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-red"
                  disabled={
                    drivers.length === 0 ||
                    digits.join('').length !== OTP_LENGTH ||
                    busy
                  }
                  onClick={() => triggerMutation.mutate()}
                >
                  {triggerMutation.isPending
                    ? 'Processing payout run…'
                    : 'Trigger disbursement'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleResetOtp}
                  disabled={busy}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={onClose}
                  disabled={busy}
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>
      </AdminSidePanel>
      {snackbarError && (
        <ActionSnackbar
          tone="error"
          title="Disbursement could not complete"
          description={snackbarError}
          onDismiss={dismissSnackbar}
        />
      )}
    </>
  );
}
