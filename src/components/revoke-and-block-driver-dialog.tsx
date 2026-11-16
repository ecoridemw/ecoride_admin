import { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import {
  liftDriverRevokeAndBlock,
  previewDriverRevokeAndBlock,
  requestDriverRevokeAndBlockOtp,
  revokeAndBlockDriver,
} from '../api';
import type {
  DriverRevokeAndBlockPreview,
  DriverSignInBlock,
  RevokeAndBlockTermsRequest,
  WalletAllocationOtp,
} from '../types';
import { AdminSidePanel } from './admin-side-panel';
import { DataSelector } from './data-selector';
import { TextAreaControl } from './form-controls';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import { formatDate } from '../utils/formatters';

const INDEFINITE = 'indefinite';
const DURATION_DAYS = [1, 3, 7, 14, 28];
const MAX_REASON_LENGTH = 500;

type ApiError = { response?: { data?: { error?: unknown } } };

// The API returns safe, user-facing text for rejected requests. Anything else
// (network failures, 5xx bodies) falls back to the fixed message.
function apiErrorMessage(error: unknown, fallback: string): string {
  const message = (error as ApiError | null)?.response?.data?.error;
  return typeof message === 'string' && message.trim() ? message : fallback;
}

function toTerms(
  selection: string,
  reason: string,
): RevokeAndBlockTermsRequest {
  const indefinite = selection === INDEFINITE;
  return {
    durationDays: indefinite ? null : Number(selection),
    indefinite,
    reason: reason.trim(),
  };
}

function periodLabel(terms: RevokeAndBlockTermsRequest): string {
  if (terms.indefinite) return 'Indefinite';
  return `${terms.durationDays} ${terms.durationDays === 1 ? 'day' : 'days'}`;
}

function sourceLabel(appSource: string): string {
  if (appSource === 'driver') return 'Driver app';
  if (appSource === 'rider') return 'Rider app';
  if (appSource === 'admin') return 'Admin portal';
  return appSource;
}

function channelLabel(channel: string): string {
  if (channel === 'push') return 'Push notification';
  if (channel === 'email') return 'Email';
  return channel;
}

type Review = {
  terms: RevokeAndBlockTermsRequest;
  preview: DriverRevokeAndBlockPreview;
};

export function RevokeAndBlockDriverDialog({
  driverId,
  driverName,
  activeBlock,
  onClose,
  onSuccess,
}: {
  driverId: string;
  driverName: string;
  activeBlock?: DriverSignInBlock | null;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}) {
  const titleId = useId();
  const reasonId = useId();
  const notesId = useId();
  const queryClient = useQueryClient();
  const lifting = Boolean(activeBlock);
  const [selection, setSelection] = useState('7');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [notes, setNotes] = useState('');
  const [review, setReview] = useState<Review>();
  const [otp, setOtp] = useState<WalletAllocationOtp>();
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));

  const refreshDriver = () => {
    void queryClient.invalidateQueries({ queryKey: ['driver', driverId] });
    void queryClient.invalidateQueries({ queryKey: ['drivers'] });
    void queryClient.invalidateQueries({ queryKey: ['stats'] });
  };

  const preview = useMutation({
    mutationFn: (terms: RevokeAndBlockTermsRequest) =>
      previewDriverRevokeAndBlock(driverId, terms),
    onSuccess: (value, terms) => {
      setReview({ terms, preview: value });
      setOtp(undefined);
      setDigits(Array(OTP_LENGTH).fill(''));
    },
  });
  // The code is requested and confirmed with the exact terms that were
  // previewed, never with the live form values.
  const sendOtp = useMutation({
    mutationFn: () => {
      if (!review)
        throw new Error('Review the block before requesting a code.');
      return requestDriverRevokeAndBlockOtp(driverId, review.terms);
    },
    onSuccess: (value) => {
      setOtp(value);
      setDigits(Array(OTP_LENGTH).fill(''));
      confirm.reset();
    },
  });
  const confirm = useMutation({
    mutationFn: () => {
      if (!review || !otp) throw new Error('Request the approval code first.');
      return revokeAndBlockDriver(driverId, {
        ...review.terms,
        otpId: otp.otpId,
        otpCode: digits.join(''),
      });
    },
    onSuccess: () => {
      refreshDriver();
      onSuccess?.('Driver revoked and blocked successfully.');
      onClose();
    },
  });
  const lift = useMutation({
    mutationFn: () =>
      liftDriverRevokeAndBlock(driverId, notes.trim() || undefined),
    onSuccess: () => {
      refreshDriver();
      onSuccess?.('Driver sign-in block lifted successfully.');
      onClose();
    },
  });

  const busy =
    preview.isPending ||
    sendOtp.isPending ||
    confirm.isPending ||
    lift.isPending;
  const validReason =
    reason.trim().length > 0 && reason.trim().length <= MAX_REASON_LENGTH;
  const validNotes = notes.trim().length <= MAX_REASON_LENGTH;
  const otpComplete = digits.join('').length === OTP_LENGTH;
  const blockedByExisting = review?.preview.alreadyBlocked === true;
  const error = lifting
    ? lift.error
    : (preview.error ?? sendOtp.error ?? confirm.error);
  const errorText = lifting
    ? 'Unable to lift this block. Refresh the driver to check its current state, then try again.'
    : preview.error
      ? 'Unable to review this block. Check the details and try again.'
      : sendOtp.error
        ? 'Unable to send the approval code.'
        : 'Unable to revoke and block this driver.';

  // Changing the terms discards the preview and any issued code, so a new
  // code is always required for new terms.
  const editTerms = () => {
    setReview(undefined);
    setOtp(undefined);
    setDigits(Array(OTP_LENGTH).fill(''));
    preview.reset();
    sendOtp.reset();
    confirm.reset();
  };

  const submitLabel = () => {
    if (lifting)
      return lift.isPending ? 'Lifting block…' : 'Lift sign-in block';
    if (!review)
      return preview.isPending ? 'Reviewing…' : 'Review revoke & block';
    if (!otp) return sendOtp.isPending ? 'Sending code…' : 'Send approval code';
    return confirm.isPending
      ? 'Revoking…'
      : `Revoke & block ${periodLabel(review.terms).toLowerCase()}`;
  };

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      closeDisabled={busy}
      size="md"
    >
      <form
        className="flex min-h-full flex-col bg-card px-4 text-card-foreground"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          if (lifting) {
            if (validNotes) lift.mutate();
            return;
          }
          setSubmitted(true);
          if (!review) {
            if (validReason) preview.mutate(toTerms(selection, reason));
          } else if (!otp) {
            if (!blockedByExisting) sendOtp.mutate();
          } else if (otpComplete) {
            confirm.mutate();
          }
        }}
      >
        <div className="-mx-4 flex items-center justify-between gap-4 border-b border-border px-4 py-5">
          <div>
            <h2
              id={titleId}
              className="text-lg font-medium max-sm:text-base"
            >
              {lifting ? 'Lift Sign-in Block' : 'Revoke & Block Driver'}
            </h2>
            <p className="text-xs text-muted-foreground">{driverName}</p>
          </div>
          <button
            type="button"
            className="admin-icon-button max-sm:!h-11 max-sm:!w-11"
            onClick={onClose}
            disabled={busy}
            aria-label="Close revoke and block"
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </button>
        </div>
        <div className="space-y-4 py-5">
          {lifting ? (
            <>
              <p className="text-xs text-muted-foreground">
                Lifting the block lets the driver sign in to the driver app
                again. Sessions that were revoked are not restored, so the
                driver signs in afresh.
              </p>
              <dl className="divide-y divide-border text-xs">
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Blocked since</dt>
                  <dd className="text-foreground">
                    {formatDate(activeBlock?.blockedAt)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Block ends</dt>
                  <dd className="text-foreground">
                    {activeBlock?.blockedUntil
                      ? formatDate(activeBlock.blockedUntil)
                      : 'Indefinite (until manually lifted)'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Reason</dt>
                  <dd className="text-right text-foreground">
                    {activeBlock?.reason || '—'}
                  </dd>
                </div>
              </dl>
              <div>
                <label
                  htmlFor={notesId}
                  className="mb-1 block text-xs font-medium text-foreground"
                >
                  Audit / resolution notes
                </label>
                <TextAreaControl
                  id={notesId}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  disabled={busy}
                  maxLength={MAX_REASON_LENGTH}
                  className="input w-full"
                  rows={3}
                  aria-invalid={!validNotes}
                />
              </div>
            </>
          ) : !review ? (
            <>
              <p className="text-xs text-muted-foreground">
                This signs the driver out of the driver app on every device and
                refuses driver sign-in for the chosen period. Rider access on
                the same account is not affected. An emailed approval code is
                required.
              </p>
              <DataSelector
                label="Block period"
                disabled={busy}
                value={selection}
                onChange={setSelection}
                options={[
                  ...DURATION_DAYS.map((value) => ({
                    value: String(value),
                    label: `${value} ${value === 1 ? 'day' : 'days'}`,
                  })),
                  { value: INDEFINITE, label: 'Indefinite (until lifted)' },
                ]}
              />
              <div>
                <label
                  htmlFor={reasonId}
                  className="mb-1 block text-xs font-medium text-foreground"
                >
                  Reason
                </label>
                <TextAreaControl
                  id={reasonId}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  disabled={busy}
                  maxLength={MAX_REASON_LENGTH}
                  className="input w-full"
                  rows={3}
                  aria-invalid={submitted && !validReason}
                  aria-describedby={
                    submitted && !validReason ? `${reasonId}-error` : undefined
                  }
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Internal audit reason. It is never shown to the driver.
                </p>
                {submitted && !validReason && (
                  <p
                    id={`${reasonId}-error`}
                    className="mt-1 text-xs text-destructive"
                  >
                    Enter a reason of up to {MAX_REASON_LENGTH} characters.
                  </p>
                )}
              </div>
            </>
          ) : (
            <>
              <dl className="divide-y divide-border text-xs">
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Driver</dt>
                  <dd className="text-foreground">
                    {review.preview.driverName}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Block period</dt>
                  <dd className="text-foreground">
                    {periodLabel(review.terms)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Block starts</dt>
                  <dd className="text-foreground">
                    {formatDate(review.preview.blockStartsAt)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Block ends</dt>
                  <dd className="text-foreground">
                    {review.preview.indefinite
                      ? 'Indefinite (until manually lifted)'
                      : formatDate(review.preview.blockEndsAt)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">
                    Driver-app sessions to revoke
                  </dt>
                  <dd className="text-foreground">
                    {review.preview.driverSessionsToRevoke}
                  </dd>
                </div>
                {review.preview.activeSessions.map((session) => (
                  <div
                    key={session.appSource}
                    className="flex justify-between gap-4 py-2"
                  >
                    <dt className="text-muted-foreground">
                      Active sessions: {sourceLabel(session.appSource)}
                    </dt>
                    <dd className="text-foreground">{session.count}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Rider access</dt>
                  <dd className="text-foreground">
                    {review.preview.riderAccessAffected
                      ? 'Affected'
                      : 'Not affected'}
                  </dd>
                </div>
                {review.preview.notifications.map((notification) => (
                  <div
                    key={notification.channel}
                    className="flex justify-between gap-4 py-2"
                  >
                    <dt className="text-muted-foreground">
                      {channelLabel(notification.channel)}
                    </dt>
                    <dd className="text-right text-foreground">
                      {notification.willSend
                        ? 'Will be sent'
                        : (notification.note ?? 'Will not be sent')}
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Reason</dt>
                  <dd className="whitespace-pre-wrap text-right text-foreground">
                    {review.terms.reason}
                  </dd>
                </div>
              </dl>
              {blockedByExisting && (
                <p
                  role="alert"
                  className="text-xs text-destructive"
                >
                  This driver already has an active block. Lift it before
                  applying a new one.
                </p>
              )}
              {otp ? (
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Enter the {OTP_LENGTH}-digit code sent to{' '}
                    <span className="font-medium text-foreground">
                      {otp.destinationMasked}
                    </span>
                    .
                  </p>
                  <OtpCodeInput
                    digits={digits}
                    onDigitsChange={setDigits}
                    autoFocusKey={otp.otpId}
                    disabled={busy}
                    extraClasses="otp-code-input-alt"
                  />
                </div>
              ) : (
                !blockedByExisting && (
                  <p className="text-xs text-muted-foreground">
                    To continue, send a single-use approval code to your
                    super-admin email.
                  </p>
                )
              )}
            </>
          )}
          {error && (
            <p
              role="alert"
              className="text-xs text-destructive"
            >
              {apiErrorMessage(error, errorText)}
            </p>
          )}
        </div>
        <div className={`${PANEL_BOTTOM_STYLE} mt-auto max-sm:flex-wrap`}>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          {!lifting && review && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={editTerms}
            >
              Edit terms
            </button>
          )}
          {!lifting && otp && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => sendOtp.mutate()}
            >
              {sendOtp.isPending ? 'Sending…' : 'Resend code'}
            </button>
          )}
          <button
            type="submit"
            className={lifting ? 'btn-green' : 'btn-danger'}
            disabled={
              busy ||
              (lifting && !validNotes) ||
              (!lifting && blockedByExisting) ||
              (!lifting && Boolean(otp) && !otpComplete)
            }
          >
            {submitLabel()}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}
