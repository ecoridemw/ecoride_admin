import { useState } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { useMutation } from '@tanstack/react-query';
// import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import {
  deleteAdminRide,
  requestAdminRideDeletionOtp,
  type AdminLiveRide,
} from '../api';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import {
  PageHeader,
  // TextAreaField,
} from './data-page-primitives';
import { EcorideCloseIcon, EcorideInfoIcon } from '@/icons-barrel';
import {
  PANEL_BOTTOM_STYLE,
  // SUBTITLE_STYLE_3,
} from './shared-classes-2';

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
  const [otpDigits, setOtpDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill(''),
  );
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
      setError(
        getErrorMessage(mutationError, 'Could not send the verification code.'),
      );
    },
  });

  const deleteRide = useMutation({
    mutationFn: () => deleteAdminRide(ride.id, otpDigits.join('')),
    onSuccess: (response) => onDeleted(response.driverReleasedFromOnTrip),
    onError: (mutationError) => {
      setError(
        getErrorMessage(
          mutationError,
          'Could not permanently delete this ride.',
        ),
      );
    },
  });

  const isBusy = requestOtp.isPending || deleteRide.isPending;
  const otpCode = otpDigits.join('');

  return (
    <AdminSidePanel
      labelledBy="delete-ride-title"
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
                // disabled={mutation.isPending}
                onClick={onClose}
              >
                <EcorideCloseIcon sx={{ fontSize: 20 }} />
              </button>
            }
            title="Permanently delete ride?"
            subtitle={
              <p className="text-muted-foreground">
                This removes the ride and all linked operational, payment,
                corporate, safety, and financial records. A linked driver
                currently marked On Trip will be returned Online.
              </p>
            }
          />
        </div>

        {/* <div className="flex items-start gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/40">
            <DeleteForeverOutlinedIcon
              sx={{ fontSize: 22 }}
            />
          </span>
          <div>
            <h2
              id="delete-ride-title"
              className="text-base font-medium text-foreground"
            >
              Permanently delete ride?
            </h2>
            <p className="mt-1 text-sm max-sm:text-xs text-muted-foreground">
              This removes the ride and all linked
              operational, payment, corporate, safety, and
              financial records. A linked driver currently
              marked On Trip will be returned Online.
            </p>
          </div>
        </div> */}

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

        <div
          className={`${PANEL_BOTTOM_STYLE} max-sm:sticky max-sm:bottom-[-1rem] max-sm:z-10 max-sm:flex-wrap`}
        >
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
              className="btn-danger"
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
                className="btn-danger"
                disabled={isBusy || otpCode.length !== OTP_LENGTH}
                onClick={() => deleteRide.mutate()}
              >
                {deleteRide.isPending
                  ? 'Deleting ride...'
                  : 'Permanently delete'}
              </button>
            </>
          )}
        </div>
      </div>
    </AdminSidePanel>
  );
}
