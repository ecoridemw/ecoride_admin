import { useEffect, useId, useSyncExternalStore } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  restrictDriverAccess,
  liftDriverRestriction,
  sendDriverAppUpdateSms,
  getUserFacingError,
} from '../api';
import type {
  DriverCapability,
  DriverRestrictionReasonType,
  RestrictDriverAccessRequest,
} from '../types';
import { useLateRefusal } from '../hooks/use-late-refusal';
import { useUpdateSmsDoubt } from '../hooks/use-update-sms-doubt';
import {
  mayHaveWorked,
  OUTCOME_UNKNOWN,
  withAnswerLimit,
} from '../utils/answer-limit';
import {
  buildVersionUpdateSmsText,
  isDriverVersionOutdated,
} from '../utils/version-utils';
import {
  confirmedDriverAccess,
  runningDriverAccess,
  subscribeDriverAccess,
  trackDriverAccess,
  type DriverAccessAction,
} from '../utils/driver-access-requests';
import { bindToLogin } from '../utils/same-login';
import {
  FORM_LABEL_CLASS,
  InputControl,
  TextAreaControl,
} from './form-controls';
import { InlineNotice } from './inline-notice';
import { DataSelector } from './data-selector';
import { DateInputField } from './date-controls';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';

const RESTRICT_FAILED = 'Failed to restrict driver access.';
const LIFT_FAILED = 'Failed to lift driver restriction.';
const SMS_NOT_SENT = 'restricted, but the SMS could not be sent.';
const SMS_UNKNOWN = "restricted. We don't know whether the SMS was sent.";

export function RestrictDriverAccessDialog({
  driverId,
  driverName,
  phoneNumber,
  platform,
  currentAppVersion,
  requiredAppVersion,
  isCurrentlyRestricted,
  existingReason,
  onClose,
  onSuccess,
  onSmsProblem,
}: {
  driverId: string;
  driverName: string;
  phoneNumber?: string;
  platform?: string;
  currentAppVersion?: string;
  requiredAppVersion?: string;
  isCurrentlyRestricted?: boolean;
  existingReason?: string;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
  /** The restriction is saved, but its SMS is not confirmed. The page shows this, because the panel closes. */
  onSmsProblem: (message: string) => void;
}) {
  const panelTitleId = useId();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'restrict' | 'lift'>(
    isCurrentlyRestricted ? 'lift' : 'restrict',
  );
  const normalizedRequiredVersion = requiredAppVersion?.trim() || null;

  const [reasonType, setReasonType] = useState<DriverRestrictionReasonType>(
    normalizedRequiredVersion &&
      isDriverVersionOutdated(currentAppVersion, normalizedRequiredVersion)
      ? 'outdated_app_version'
      : 'arbitrary_block',
  );
  const [customReason, setCustomReason] = useState(existingReason || '');
  const [restrictionNotes, setRestrictionNotes] = useState('');
  const [isIndefinite, setIsIndefinite] = useState(true);
  const [restrictedUntil, setRestrictedUntil] = useState('');
  const [capabilities, setCapabilities] = useState<DriverCapability[]>(['all']);
  const [sendSmsNotice, setSendSmsNotice] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const reportRefusal = useLateRefusal(driverName);
  const refresh = () => {
    for (const queryKey of [['driver', driverId], ['drivers'], ['stats']])
      void queryClient.invalidateQueries({ queryKey });
  };
  const showFailure = (error: unknown, fallback: string) => {
    const reason = mayHaveWorked(error)
      ? OUTCOME_UNKNOWN
      : getUserFacingError(error, fallback);
    setErrorMsg(reason);
    reportRefusal('Access restriction of', reason);
    refresh();
  };
  const running = useSyncExternalStore(subscribeDriverAccess, () =>
    runningDriverAccess(driverId),
  );
  /**
   * After the limit the panel can close, but no second request goes out before this one has ended. What our server
   * says later replaces "We don't know".
   */
  const waitForAnswer = <T,>(
    action: DriverAccessAction,
    request: Promise<T>,
    fallback: string,
    onLateSuccess: () => void,
  ) => {
    let isConfirmed = false;
    const tracked = trackDriverAccess(driverId, action, request);
    tracked.then(
      () => {
        isConfirmed = true;
      },
      () => undefined,
    );
    return withAnswerLimit(tracked, (refusal) => {
      if (refusal) showFailure(refusal, fallback);
      else refresh();
      if (isConfirmed) onLateSuccess();
    });
  };

  const showRestricted = (smsProblem: string | null) =>
    smsProblem
      ? onSmsProblem(`${driverName} is ${smsProblem}`)
      : onSuccess?.('Driver access restricted successfully.');
  const showLifted = () =>
    onSuccess?.('Driver access restriction lifted successfully.');

  const shouldSendVersionSms =
    reasonType === 'outdated_app_version' &&
    sendSmsNotice &&
    Boolean(phoneNumber);
  const doubt = useUpdateSmsDoubt();
  const restrictMutation = useMutation({
    mutationFn: async () => {
      if (shouldSendVersionSms && !normalizedRequiredVersion) {
        throw new Error(
          'The current driver app-version policy is unavailable. Reload the page before sending SMS.',
        );
      }

      const payload: RestrictDriverAccessRequest = {
        driverId,
        isRestricted: true,
        reasonType,
        customReason: customReason.trim() || undefined,
        restrictedUntil: isIndefinite
          ? null
          : restrictedUntil
            ? new Date(restrictedUntil).toISOString()
            : null,
        restrictionNotes: restrictionNotes.trim() || undefined,
        restrictedCapabilities: capabilities,
      };

      const checkLogin = bindToLogin();
      const settleDoubt = shouldSendVersionSms
        ? doubt.start([driverId])
        : undefined;
      const notSent = { sentIds: [], unknownIds: [] };
      // An answer after the limit never sends the SMS: we have said by then that we do not know.
      try {
        await waitForAnswer(
          'restrict',
          restrictDriverAccess(driverId, payload),
          RESTRICT_FAILED,
          () => showRestricted(shouldSendVersionSms ? SMS_NOT_SENT : null),
        );
      } catch (error) {
        settleDoubt?.(notSent);
        throw error;
      }

      if (shouldSendVersionSms && phoneNumber && normalizedRequiredVersion) {
        const smsText = buildVersionUpdateSmsText({
          driverName,
          currentVersion: currentAppVersion,
          requiredVersion: normalizedRequiredVersion,
          platform,
        });
        // The restriction is saved by now, so a failed SMS must not look like a failed restriction.
        try {
          checkLogin();
          const sms = await withAnswerLimit(
            sendDriverAppUpdateSms({
              driverIds: [driverId],
              messageText: smsText,
              targetVersion: normalizedRequiredVersion,
            }),
            () => undefined,
          );
          // Our server answers with success also when it could not send.
          const wasSent = sms.sentCount > 0;
          settleDoubt?.({ ...notSent, sentIds: wasSent ? [driverId] : [] });
          if (!wasSent) return SMS_NOT_SENT;
        } catch (error) {
          const isUnknown = mayHaveWorked(error);
          settleDoubt?.({
            ...notSent,
            unknownIds: isUnknown ? [driverId] : [],
          });
          return isUnknown ? SMS_UNKNOWN : SMS_NOT_SENT;
        }
      }
      return null;
    },
    onSuccess: (smsProblem) => {
      refresh();
      showRestricted(smsProblem);
      onClose();
    },
    onError: (err) => showFailure(err, RESTRICT_FAILED),
  });

  const liftMutation = useMutation({
    mutationFn: () =>
      waitForAnswer(
        'lift',
        liftDriverRestriction(driverId, restrictionNotes.trim() || undefined),
        LIFT_FAILED,
        showLifted,
      ),
    onSuccess: () => {
      refresh();
      showLifted();
      onClose();
    },
    onError: (err) => showFailure(err, LIFT_FAILED),
  });

  const restrict = async () => {
    if (
      !shouldSendVersionSms ||
      (await doubt.maySend(
        [driverId],
        ' To restrict without an SMS, clear “Send Enforcement SMS Notification” first.',
      ))
    )
      restrictMutation.mutate();
  };

  const toggleCapability = (cap: DriverCapability) => {
    if (cap === 'all') {
      setCapabilities(['all']);
      return;
    }
    const filtered = capabilities.filter((c) => c !== 'all');
    if (filtered.includes(cap)) {
      const next = filtered.filter((c) => c !== cap);
      setCapabilities(next.length === 0 ? ['all'] : next);
    } else {
      setCapabilities([...filtered, cap]);
    }
  };

  const busy = restrictMutation.isPending || liftMutation.isPending;
  const isLocked = busy || !!running;
  const confirmed = useSyncExternalStore(subscribeDriverAccess, () =>
    confirmedDriverAccess(driverId),
  );
  const [confirmedBefore] = useState(confirmed);
  // Our server confirmed a request after the limit, so this panel must not offer a second one.
  useEffect(() => {
    if (!busy && confirmed !== confirmedBefore) onClose();
  }, [busy, confirmed, confirmedBefore, onClose]);

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-1'}
      onClose={onClose}
      closeDisabled={busy}
      size="md"
    >
      <div
        className="w-full bg-card px-4 flex min-h-full flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="-mx-4 border-b border-border px-4 py-5">
          <div className="flex items-center justify-between max-sm:flex-col max-sm:items-start max-sm:gap-1">
            <h3
              id={panelTitleId + '-1'}
              className="text-base font-medium text-foreground"
            >
              {mode === 'restrict'
                ? 'Restrict Driver Access'
                : 'Lift Access Restriction'}
            </h3>
            <span className="text-xs font-medium text-muted-foreground">
              {driverName}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {mode === 'restrict'
              ? 'Arbitrarily restrict driver access or enforce minimum app version compliance before accepting rides.'
              : 'Restore driver access and clear active restriction holds on platform capabilities.'}
          </p>
        </div>

        {/* Tab switcher if restricted */}
        {isCurrentlyRestricted && (
          <div className="-mx-4 flex border-b border-border bg-muted">
            <button
              type="button"
              disabled={isLocked}
              onClick={() => setMode('lift')}
              className={`flex-1 py-2.5 text-center text-xs font-medium max-sm:min-h-11 ${
                mode === 'lift'
                  ? 'border-b-2 border-primary text-primary bg-card'
                  : 'text-muted-foreground'
              }`}
            >
              Lift Restriction
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => setMode('restrict')}
              className={`flex-1 py-2.5 text-center text-xs font-medium max-sm:min-h-11 ${
                mode === 'restrict'
                  ? 'border-b-2 border-primary text-primary bg-card'
                  : 'text-muted-foreground'
              }`}
            >
              Update Restriction Rules
            </button>
          </div>
        )}

        {/* What we type while a request runs would be lost when the panel closes. */}
        <fieldset
          disabled={isLocked}
          className="min-w-0 space-y-4 py-5"
        >
          {errorMsg ? (
            <InlineNotice tone="error">{errorMsg}</InlineNotice>
          ) : null}

          {mode === 'lift' ? (
            <div className="space-y-4">
              <InlineNotice
                tone="warning"
                title="Current Restriction"
              >
                {existingReason || 'Arbitrary Administrative Hold'}
              </InlineNotice>
              <div>
                <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
                  Audit / Resolution Notes
                </label>
                <TextAreaControl
                  value={restrictionNotes}
                  onChange={(e) => setRestrictionNotes(e.target.value)}
                  placeholder="Reason for lifting restriction (e.g. Driver updated to the configured current version or compliance verified)..."
                  className="input w-full h-24 text-xs"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Reason Type */}
              <DataSelector
                label="Restriction Reason Category"
                value={reasonType}
                onChange={(value) =>
                  setReasonType(value as DriverRestrictionReasonType)
                }
                options={[
                  {
                    value: 'outdated_app_version',
                    label: 'Outdated App Version (Enforce Upgrade)',
                  },
                  {
                    value: 'arbitrary_block',
                    label: 'Arbitrary Administrative Block',
                  },
                  {
                    value: 'compliance_pending',
                    label: 'Compliance / Document Verification Pending',
                  },
                  {
                    value: 'safety_flag',
                    label: 'Safety / Incident Investigation',
                  },
                  {
                    value: 'administrative_hold',
                    label: 'Administrative Operations Hold',
                  },
                  {
                    value: 'other',
                    label: 'Other Custom Reason',
                  },
                ]}
              />

              {/* Custom Reason */}
              <div>
                <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
                  Detailed Reason (Visible to Driver)
                </label>
                <InputControl
                  type="text"
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder={
                    reasonType === 'outdated_app_version'
                      ? `Driver app version ${currentAppVersion || ''} is below required ${normalizedRequiredVersion || 'the configured current version'}`
                      : 'Enter custom reason for restricting access...'
                  }
                  className="input w-full text-xs"
                />
              </div>

              {/* Restricted Capabilities */}
              <div>
                <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
                  Restricted Capabilities
                </label>
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  <label className="flex items-center gap-2 rounded border border-border p-2 cursor-pointer hover:bg-muted/40">
                    <InputControl
                      type="checkbox"
                      checked={capabilities.includes('all')}
                      onChange={() => toggleCapability('all')}
                      className="rounded text-primary"
                    />
                    <span className="font-medium text-foreground">
                      Block All Access
                    </span>
                  </label>
                  <label className="flex items-center gap-2 rounded border border-border p-2 cursor-pointer hover:bg-muted/40">
                    <InputControl
                      type="checkbox"
                      checked={
                        capabilities.includes('accept_rides') ||
                        capabilities.includes('all')
                      }
                      disabled={capabilities.includes('all')}
                      onChange={() => toggleCapability('accept_rides')}
                      className="rounded text-primary"
                    />
                    <span>Accept Rides</span>
                  </label>
                  <label className="flex items-center gap-2 rounded border border-border p-2 cursor-pointer hover:bg-muted/40">
                    <InputControl
                      type="checkbox"
                      checked={
                        capabilities.includes('go_online') ||
                        capabilities.includes('all')
                      }
                      disabled={capabilities.includes('all')}
                      onChange={() => toggleCapability('go_online')}
                      className="rounded text-primary"
                    />
                    <span>Go Online</span>
                  </label>
                  <label className="flex items-center gap-2 rounded border border-border p-2 cursor-pointer hover:bg-muted/40">
                    <InputControl
                      type="checkbox"
                      checked={
                        capabilities.includes('payouts') ||
                        capabilities.includes('all')
                      }
                      disabled={capabilities.includes('all')}
                      onChange={() => toggleCapability('payouts')}
                      className="rounded text-primary"
                    />
                    <span>Disbursements / Payouts</span>
                  </label>
                </div>
              </div>

              {/* Duration / Expiry */}
              <div className="space-y-2">
                <label className={FORM_LABEL_CLASS}>
                  Restriction Duration
                </label>
                <div className="flex items-center gap-4 text-xs max-sm:flex-col max-sm:items-start max-sm:gap-0">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <InputControl
                      type="radio"
                      name="duration"
                      checked={isIndefinite}
                      onChange={() => setIsIndefinite(true)}
                    />
                    <span>
                      Indefinite (Until manually lifted or app updated)
                    </span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <InputControl
                      type="radio"
                      name="duration"
                      checked={!isIndefinite}
                      onChange={() => setIsIndefinite(false)}
                    />
                    <span>Specific Expiry Date</span>
                  </label>
                </div>
                {!isIndefinite && (
                  <DateInputField
                    label="Restriction expiry"
                    type="datetime-local"
                    value={restrictedUntil}
                    onChange={setRestrictedUntil}
                    containerClassName="mt-1"
                    inputClassName="w-full"
                  />
                )}
              </div>

              {/* SMS Notification */}
              {reasonType === 'outdated_app_version' && phoneNumber && (
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <InputControl
                    type="checkbox"
                    checked={sendSmsNotice}
                    onChange={(e) => setSendSmsNotice(e.target.checked)}
                    className="rounded text-primary"
                  />
                  <div>
                    <span className="font-medium block">
                      Send Enforcement SMS Notification
                    </span>
                    <span className="text-muted-foreground">
                      Auto-detects driver&apos;s OS ({platform || 'Android'})
                      and appends correct download link.
                    </span>
                  </div>
                </label>
              )}

              {/* Internal Notes */}
              <div>
                <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
                  Internal Admin Notes
                </label>
                <TextAreaControl
                  value={restrictionNotes}
                  onChange={(e) => setRestrictionNotes(e.target.value)}
                  placeholder="Internal notes for operations team..."
                  className="input w-full h-16 text-xs"
                />
              </div>
            </div>
          )}
        </fieldset>

        {/* Footer */}
        <div className={`${PANEL_BOTTOM_STYLE} mt-auto`}>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="btn-outline"
          >
            Cancel
          </button>
          {mode === 'lift' ? (
            <button
              type="button"
              onClick={() => liftMutation.mutate()}
              disabled={isLocked}
              className="btn-green"
            >
              {liftMutation.isPending || running === 'lift'
                ? 'Lifting Restriction...'
                : 'Lift Access Restriction'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void restrict()}
              disabled={isLocked}
              className="btn-red"
            >
              {restrictMutation.isPending || running === 'restrict'
                ? 'Applying Restriction...'
                : 'Apply Access Restriction'}
            </button>
          )}
        </div>
      </div>
    </AdminSidePanel>
  );
}
