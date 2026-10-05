import { useId } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { useState } from 'react';
import {
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import {
  restrictDriverAccess,
  liftDriverRestriction,
  sendDriverAppUpdateSms,
} from '../api';
import type {
  DriverCapability,
  DriverRestrictionReasonType,
  RestrictDriverAccessRequest,
} from '../types';
import {
  buildVersionUpdateSmsText,
  isDriverVersionOutdated,
} from '../utils/version-utils';
import {
  InputControl,
  TextAreaControl,
} from './form-controls';
import { DataSelector } from './data-selector';
import { DateInputField } from './date-controls';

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
}) {
  const panelTitleId = useId();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'restrict' | 'lift'>(
    isCurrentlyRestricted ? 'lift' : 'restrict',
  );
  const normalizedRequiredVersion =
    requiredAppVersion?.trim() || null;

  const [reasonType, setReasonType] =
    useState<DriverRestrictionReasonType>(
      normalizedRequiredVersion &&
        isDriverVersionOutdated(
          currentAppVersion,
          normalizedRequiredVersion,
        )
        ? 'outdated_app_version'
        : 'arbitrary_block',
    );
  const [customReason, setCustomReason] = useState(
    existingReason || '',
  );
  const [restrictionNotes, setRestrictionNotes] =
    useState('');
  const [isIndefinite, setIsIndefinite] = useState(true);
  const [restrictedUntil, setRestrictedUntil] =
    useState('');
  const [capabilities, setCapabilities] = useState<
    DriverCapability[]
  >(['all']);
  const [sendSmsNotice, setSendSmsNotice] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const restrictMutation = useMutation({
    mutationFn: async () => {
      const shouldSendVersionSms =
        reasonType === 'outdated_app_version' &&
        sendSmsNotice &&
        Boolean(phoneNumber);
      if (
        shouldSendVersionSms &&
        !normalizedRequiredVersion
      ) {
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
        restrictionNotes:
          restrictionNotes.trim() || undefined,
        restrictedCapabilities: capabilities,
      };

      const updated = await restrictDriverAccess(
        driverId,
        payload,
      );

      if (
        shouldSendVersionSms &&
        phoneNumber &&
        normalizedRequiredVersion
      ) {
        const smsText = buildVersionUpdateSmsText({
          driverName,
          currentVersion: currentAppVersion,
          requiredVersion: normalizedRequiredVersion,
          platform,
        });
        await sendDriverAppUpdateSms({
          driverIds: [driverId],
          messageText: smsText,
          targetVersion: normalizedRequiredVersion,
        });
      }

      return updated;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['driver', driverId],
      });
      queryClient.invalidateQueries({
        queryKey: ['drivers'],
      });
      queryClient.invalidateQueries({
        queryKey: ['stats'],
      });
      onSuccess?.(`Driver access restricted successfully.`);
      onClose();
    },
    onError: (err: Error) =>
      setErrorMsg(
        err.message || 'Failed to restrict driver access.',
      ),
  });

  const liftMutation = useMutation({
    mutationFn: () =>
      liftDriverRestriction(
        driverId,
        restrictionNotes.trim() || undefined,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['driver', driverId],
      });
      queryClient.invalidateQueries({
        queryKey: ['drivers'],
      });
      queryClient.invalidateQueries({
        queryKey: ['stats'],
      });
      onSuccess?.(
        'Driver access restriction lifted successfully.',
      );
      onClose();
    },
    onError: (err: Error) =>
      setErrorMsg(
        err.message || 'Failed to lift driver restriction.',
      ),
  });

  const toggleCapability = (cap: DriverCapability) => {
    if (cap === 'all') {
      setCapabilities(['all']);
      return;
    }
    const filtered = capabilities.filter(
      (c) => c !== 'all',
    );
    if (filtered.includes(cap)) {
      const next = filtered.filter((c) => c !== cap);
      setCapabilities(next.length === 0 ? ['all'] : next);
    } else {
      setCapabilities([...filtered, cap]);
    }
  };

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-1'}
      onClose={onClose}
      size="md"
    >
      <div
        className="w-full overflow-y-auto bg-white dark:bg-slate-950 min-h-full"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-border p-5">
          <div className="flex items-center justify-between">
            <h3
              id={panelTitleId + '-1'}
              className="text-base font-semibold text-foreground"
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
          <div className="flex border-b border-border bg-gray-50 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setMode('lift')}
              className={`flex-1 py-2.5 text-center text-xs font-semibold ${
                mode === 'lift'
                  ? 'border-b-2 border-primary text-primary bg-white dark:bg-slate-950'
                  : 'text-muted-foreground'
              }`}
            >
              Lift Restriction
            </button>
            <button
              type="button"
              onClick={() => setMode('restrict')}
              className={`flex-1 py-2.5 text-center text-xs font-semibold ${
                mode === 'restrict'
                  ? 'border-b-2 border-primary text-primary bg-white dark:bg-slate-950'
                  : 'text-muted-foreground'
              }`}
            >
              Update Restriction Rules
            </button>
          </div>
        )}

        <div className="space-y-4 p-5">
          {errorMsg ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}

          {mode === 'lift' ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <span className="font-semibold">
                  Current Restriction:
                </span>{' '}
                {existingReason ||
                  'Arbitrary Administrative Hold'}
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Audit / Resolution Notes
                </label>
                <TextAreaControl
                  value={restrictionNotes}
                  onChange={(e) =>
                    setRestrictionNotes(e.target.value)
                  }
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
                  setReasonType(
                    value as DriverRestrictionReasonType,
                  )
                }
                options={[
                  {
                    value: 'outdated_app_version',
                    label:
                      'Outdated App Version (Enforce Upgrade)',
                  },
                  {
                    value: 'arbitrary_block',
                    label: 'Arbitrary Administrative Block',
                  },
                  {
                    value: 'compliance_pending',
                    label:
                      'Compliance / Document Verification Pending',
                  },
                  {
                    value: 'safety_flag',
                    label:
                      'Safety / Incident Investigation',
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
                <label className="block text-xs font-medium text-foreground mb-1">
                  Detailed Reason (Visible to Driver)
                </label>
                <InputControl
                  type="text"
                  value={customReason}
                  onChange={(e) =>
                    setCustomReason(e.target.value)
                  }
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
                <label className="block text-xs font-medium text-foreground mb-1">
                  Restricted Capabilities
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 rounded border border-border p-2 cursor-pointer hover:bg-muted/40">
                    <InputControl
                      type="checkbox"
                      checked={capabilities.includes('all')}
                      onChange={() =>
                        toggleCapability('all')
                      }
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
                        capabilities.includes(
                          'accept_rides',
                        ) || capabilities.includes('all')
                      }
                      disabled={capabilities.includes(
                        'all',
                      )}
                      onChange={() =>
                        toggleCapability('accept_rides')
                      }
                      className="rounded text-primary"
                    />
                    <span>Accept Rides</span>
                  </label>
                  <label className="flex items-center gap-2 rounded border border-border p-2 cursor-pointer hover:bg-muted/40">
                    <InputControl
                      type="checkbox"
                      checked={
                        capabilities.includes(
                          'go_online',
                        ) || capabilities.includes('all')
                      }
                      disabled={capabilities.includes(
                        'all',
                      )}
                      onChange={() =>
                        toggleCapability('go_online')
                      }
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
                      disabled={capabilities.includes(
                        'all',
                      )}
                      onChange={() =>
                        toggleCapability('payouts')
                      }
                      className="rounded text-primary"
                    />
                    <span>Disbursements / Payouts</span>
                  </label>
                </div>
              </div>

              {/* Duration / Expiry */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-foreground">
                  Restriction Duration
                </label>
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <InputControl
                      type="radio"
                      name="duration"
                      checked={isIndefinite}
                      onChange={() => setIsIndefinite(true)}
                    />
                    <span>
                      Indefinite (Until manually lifted or
                      app updated)
                    </span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <InputControl
                      type="radio"
                      name="duration"
                      checked={!isIndefinite}
                      onChange={() =>
                        setIsIndefinite(false)
                      }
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
              {reasonType === 'outdated_app_version' &&
                phoneNumber && (
                  <label className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900 cursor-pointer">
                    <InputControl
                      type="checkbox"
                      checked={sendSmsNotice}
                      onChange={(e) =>
                        setSendSmsNotice(e.target.checked)
                      }
                      className="rounded text-blue-600"
                    />
                    <div>
                      <span className="font-semibold block">
                        Send Enforcement SMS Notification
                      </span>
                      <span className="text-blue-700">
                        Auto-detects driver&apos;s OS (
                        {platform || 'Android'}) and appends
                        correct download link.
                      </span>
                    </div>
                  </label>
                )}

              {/* Internal Notes */}
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Internal Admin Notes
                </label>
                <TextAreaControl
                  value={restrictionNotes}
                  onChange={(e) =>
                    setRestrictionNotes(e.target.value)
                  }
                  placeholder="Internal notes for operations team..."
                  className="input w-full h-16 text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-row-reverse gap-2 border-t border-border bg-gray-50 p-4 dark:bg-slate-900">
          {mode === 'lift' ? (
            <button
              type="button"
              onClick={() => liftMutation.mutate()}
              disabled={liftMutation.isPending}
              className="btn-green"
            >
              {liftMutation.isPending
                ? 'Lifting Restriction...'
                : 'Lift Access Restriction'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => restrictMutation.mutate()}
              disabled={restrictMutation.isPending}
              className="btn-red"
            >
              {restrictMutation.isPending
                ? 'Applying Restriction...'
                : 'Apply Access Restriction'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-outline"
          >
            Cancel
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}
