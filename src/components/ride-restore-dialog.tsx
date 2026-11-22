import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AdminSidePanel } from './admin-side-panel';
import {
  requestAdminRideRestoreOtp,
  restoreAdminCancelledRide,
  type AdminCompleteRideResponse,
  type AdminLiveRide,
  getUserFacingError,
} from '../api';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import { PageHeader } from './data-page-primitives';
import { TextAreaField } from './form-controls';
import { DataSelector, type DataSelectorOption } from './data-selector';
import { EcorideCloseIcon, EcorideInfoIcon } from '@/icons-barrel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';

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

/** Cancelled cash rides with a driver who accepted them; the API refuses anything else. */
export function canRestoreCancelledRide(ride: AdminLiveRide): boolean {
  return (
    ride.status.toLowerCase() === 'cancelled' &&
    getRestorableDrivers(ride).length > 0 &&
    (!ride.paymentType || ride.paymentType.toLowerCase() === 'cash')
  );
}

export function RideRestoreDialog({
  ride,
  onClose,
  onRestored,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onRestored: (
    response: AdminCompleteRideResponse,
    creditedDriverName: string,
  ) => void;
}) {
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
      restoreAdminCancelledRide(ride.id, {
        reason: reason.trim(),
        otpCode: otpDigits.join(''),
        driverId: creditedDriverId,
      }),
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
              <p className="text-muted-foreground">
                Use this only for a ride that was actually taken. The ride is
                marked Completed at its booked cash fare and credited to the
                driver you choose, who is recorded as holding that cash. Their
                cancellation penalty for this ride is reversed. The cancellation
                is kept in the ride log, and no driver&apos;s current status is
                changed.
              </p>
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
              disabled={isBusy}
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
                disabled={isBusy}
                onClick={() => requestOtp.mutate()}
              >
                {requestOtp.isPending ? 'Sending...' : 'Resend code'}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={
                  isBusy ||
                  !reasonValid ||
                  !creditedDriver ||
                  otpCode.length !== OTP_LENGTH
                }
                onClick={() => restoreRide.mutate()}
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
