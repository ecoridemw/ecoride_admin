import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import {
  deleteAdminRide,
  requestAdminRideDeletionOtp,
  type AdminLiveRide,
} from '../api';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';

type ApiError = {
  response?: { data?: { error?: string } };
  message?: string;
};

function getErrorMessage(error: unknown, fallback: string): string {
  const apiError = error as ApiError;
  return apiError.response?.data?.error ?? apiError.message ?? fallback;
}

export function RideDeletionDialog({
  ride,
  onClose,
  onDeleted,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
  onDeleted: (driverReleasedFromOnTrip: boolean) => void;
}) {
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [emailHint, setEmailHint] = useState('');
  const [error, setError] = useState('');

  const requestOtp = useMutation({
    mutationFn: () => requestAdminRideDeletionOtp(ride.id),
    onSuccess: (response) => {
      setEmailHint(response.emailHint);
      setError('');
      setOtpDigits(Array(OTP_LENGTH).fill(''));
    },
    onError: (mutationError) => {
      setError(getErrorMessage(mutationError, 'Could not send the verification code.'));
    },
  });

  const deleteRide = useMutation({
    mutationFn: () => deleteAdminRide(ride.id, otpDigits.join('')),
    onSuccess: (response) => onDeleted(response.driverReleasedFromOnTrip),
    onError: (mutationError) => {
      setError(getErrorMessage(mutationError, 'Could not permanently delete this ride.'));
    },
  });

  const isBusy = requestOtp.isPending || deleteRide.isPending;
  const otpCode = otpDigits.join('');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isBusy, onClose]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-ride-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        aria-label="Close permanent ride deletion dialog"
        onClick={isBusy ? undefined : onClose}
      />
      <div className="relative z-10 w-full max-w-lg rounded-t-2xl bg-white p-6 shadow-2xl dark:bg-slate-950 sm:rounded-2xl">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/40">
            <DeleteForeverOutlinedIcon sx={{ fontSize: 22 }} />
          </span>
          <div>
            <h2 id="delete-ride-title" className="text-base font-semibold text-foreground">
              Permanently delete ride?
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              This removes the ride and all linked operational, payment, corporate, safety, and
              financial records. A linked driver currently marked On Trip will be returned Online.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-border bg-muted/40 p-3 text-xs">
          <p><span className="font-semibold">Ride:</span> <span className="font-mono">{ride.id}</span></p>
          <p className="mt-1"><span className="font-semibold">Rider:</span> {ride.riderName || '—'}</p>
          <p className="mt-1"><span className="font-semibold">Driver:</span> {ride.driverName || 'Unassigned'}</p>
        </div>

        {emailHint ? (
          <div className="mt-5 space-y-3">
            <p className="text-sm text-muted-foreground">
              Enter the 6-digit code sent to <span className="font-semibold text-foreground">{emailHint}</span>.
            </p>
            <OtpCodeInput
              digits={otpDigits}
              onDigitsChange={setOtpDigits}
              autoFocusKey={emailHint}
              disabled={isBusy}
            />
          </div>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">
            To continue, send a single-use verification code to your super-admin email.
          </p>
        )}

        {error ? (
          <p className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" disabled={isBusy} onClick={onClose}>
            Cancel
          </button>
          {!emailHint ? (
            <button
              type="button"
              className="btn-danger"
              disabled={isBusy}
              onClick={() => requestOtp.mutate()}
            >
              {requestOtp.isPending ? 'Sending code...' : 'Send verification code'}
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
                className="btn-danger"
                disabled={isBusy || otpCode.length !== OTP_LENGTH}
                onClick={() => deleteRide.mutate()}
              >
                {deleteRide.isPending ? 'Deleting ride...' : 'Permanently delete'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
