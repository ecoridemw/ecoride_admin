import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { deactivateDriver, getUserFacingError } from '../api';
import { AdminSidePanel } from './admin-side-panel';
import { FORM_LABEL_CLASS, TextAreaControl } from './form-controls';
import { InlineNotice } from './inline-notice';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { useLateRefusal } from '../hooks/use-late-refusal';
import { withAnswerLimit } from '../utils/answer-limit';
import { bindToLogin } from '../utils/same-login';

const DEACTIVATE_FAILED = 'The account could not be deactivated. Try again.';

export function DeactivateDriverDialog({
  driverId,
  driverName,
  isActive,
  blockedReason,
  checkRide,
  onClose,
  onSuccess,
}: {
  driverId: string;
  driverName: string;
  isActive: boolean;
  /** Set while the driver has a ride, or while we do not know. Our server checks it too with ecoridemw/ecoride#846. */
  blockedReason: string | null;
  /** Asks again whether the driver has a ride: the reason that blocks us, or null when we can go on. */
  checkRide: () => Promise<string | null>;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const titleId = useId();
  const reasonId = useId();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const refresh = () => {
    for (const queryKey of [['driver', driverId], ['drivers'], ['stats']])
      void queryClient.invalidateQueries({ queryKey });
  };
  const reportRefusal = useLateRefusal(driverName);
  /** What our server said after we had stopped waiting. */
  const [lateReason, setLateReason] = useState<string | null>(null);
  const attempts = useRef(0);
  const mutation = useMutation({
    mutationFn: async () => {
      const checkLogin = bindToLogin();
      const attempt = ++attempts.current;
      setLateReason(null);
      // A ride can have started since the panel opened. The panel then shows the reason that blocks us.
      const ride = await withAnswerLimit(checkRide(), () => undefined).catch(
        () => {
          // We have not sent anything yet, so here we do know that it did not work.
          throw new Error('No answer about the ride.');
        },
      );
      if (ride) return false;
      checkLogin();
      await withAnswerLimit(
        deactivateDriver(driverId, reason.trim()),
        (refusal) => {
          refresh();
          // A new try has its own answer.
          if (!refusal || attempt !== attempts.current) return;
          const text = getUserFacingError(refusal, DEACTIVATE_FAILED);
          setLateReason(text);
          reportRefusal('Deactivation of', text);
        },
      );
      return true;
    },
    onSuccess: (isDeactivated) => {
      if (!isDeactivated) return;
      refresh();
      onSuccess('Account deactivated.');
      onClose();
    },
    onError: (error) => {
      reportRefusal(
        'Deactivation of',
        getUserFacingError(error, DEACTIVATE_FAILED),
      );
      // Without an answer the account may be deactivated.
      refresh();
      // Our server can refuse because of a ride that we did not see yet.
      void checkRide();
    },
  });
  // The driver we loaded again is deactivated, so there is nothing left to do here.
  const isDone = mutation.isError && !isActive;
  useEffect(() => {
    if (isDone) onClose();
  }, [isDone, onClose]);
  const validReason = reason.trim().length > 0 && reason.trim().length <= 500;
  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      closeDisabled={mutation.isPending}
      size="md"
    >
      <form
        className="flex min-h-full flex-col bg-card px-4 text-card-foreground"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (validReason && !blockedReason && !mutation.isPending)
            mutation.mutate();
        }}
      >
        <div className="-mx-4 flex items-center justify-between gap-4 border-b border-border px-4 py-5">
          <div>
            <h2
              id={titleId}
              className="text-lg font-medium max-sm:text-base"
            >
              Deactivate Driver
            </h2>
            <p className="text-xs text-muted-foreground">{driverName}</p>
          </div>
          <button
            type="button"
            className="admin-icon-button max-sm:!h-11 max-sm:!w-11"
            onClick={onClose}
            disabled={mutation.isPending}
            aria-label="Close deactivation"
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </button>
        </div>
        <div className="space-y-4 py-5">
          <ul className="list-disc space-y-1 pl-4 text-xs text-foreground">
            <li>The driver goes offline now.</li>
            <li>
              We sign this person out of all our apps, including the Rider app.
            </li>
            <li>
              They cannot sign in or take rides until we activate the account
              again.
            </li>
            <li>
              Our server can refuse to activate the account if the licence or a
              vehicle document has expired.
            </li>
            <li>We do not send the driver a message.</li>
          </ul>
          <div>
            <label
              htmlFor={reasonId}
              className={`mb-1 ${FORM_LABEL_CLASS}`}
            >
              Reason
            </label>
            <TextAreaControl
              id={reasonId}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={mutation.isPending}
              maxLength={500}
              className="input !h-24 w-full py-2"
              aria-invalid={submitted && !validReason}
              aria-describedby={
                submitted && !validReason ? `${reasonId}-error` : undefined
              }
            />
            {submitted && !validReason && (
              <p
                id={`${reasonId}-error`}
                className="mt-1 text-xs text-destructive"
              >
                Enter a reason of up to 500 characters.
              </p>
            )}
          </div>
          {blockedReason && !mutation.isPending ? (
            <InlineNotice tone="warning">{blockedReason}</InlineNotice>
          ) : null}
          {mutation.isError && (
            <InlineNotice tone="error">
              {lateReason ??
                getUserFacingError(mutation.error, DEACTIVATE_FAILED)}
            </InlineNotice>
          )}
        </div>
        <div className={`${PANEL_BOTTOM_STYLE} mt-auto max-sm:flex-wrap`}>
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
            className="btn-outline btn-outline-danger"
            disabled={mutation.isPending || Boolean(blockedReason)}
          >
            {mutation.isPending ? 'Deactivating…' : 'Deactivate account'}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}
