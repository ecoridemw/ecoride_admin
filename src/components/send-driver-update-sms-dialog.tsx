import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { sendDriverAppUpdateSms } from '../api';
import {
  DEFAULT_CURRENT_DRIVER_VERSION,
  buildVersionUpdateSmsText,
  getAppDownloadUrlForPlatform,
  formatAppVersion,
} from '../utils/version-utils';
import { InputControl, TextAreaControl } from './form-controls';

export type DriverSmsTarget = {
  id: string;
  fullName: string;
  phone?: string;
  platform?: string;
  appVersion?: string;
};

export function SendDriverUpdateSmsDialog({
  driverId,
  driverName,
  phoneNumber,
  platform,
  currentAppVersion,
  bulkDrivers,
  driverOptions,
  onClose,
  onSuccess,
}: {
  driverId?: string;
  driverName?: string;
  phoneNumber?: string;
  platform?: string;
  currentAppVersion?: string;
  bulkDrivers?: DriverSmsTarget[];
  driverOptions?: DriverSmsTarget[];
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const isBulk = Boolean(bulkDrivers && bulkDrivers.length > 0);
  const availableDrivers = useMemo(() => {
    const drivers = new Map<string, DriverSmsTarget>();
    (driverOptions ?? []).forEach((driver) => drivers.set(driver.id, driver));
    (bulkDrivers ?? []).forEach((driver) => drivers.set(driver.id, driver));
    if (driverId) {
      drivers.set(driverId, {
        id: driverId,
        fullName: driverName || 'Driver',
        phone: phoneNumber,
        platform,
        appVersion: currentAppVersion,
      });
    }
    return [...drivers.values()].sort((left, right) => left.fullName.localeCompare(right.fullName));
  }, [bulkDrivers, currentAppVersion, driverId, driverName, driverOptions, phoneNumber, platform]);
  const [selectedDriverIds, setSelectedDriverIds] = useState<Set<string>>(
    () => new Set((bulkDrivers ?? availableDrivers).filter((driver) => driver.phone?.trim()).map((driver) => driver.id)),
  );
  const [phonePortalOpen, setPhonePortalOpen] = useState(false);
  const selectedDrivers = availableDrivers.filter((driver) => selectedDriverIds.has(driver.id));
  const targetDriverName = isBulk ? `${selectedDrivers.length} Selected Drivers` : driverName || 'Driver';
  const primaryPlatform = isBulk ? selectedDrivers[0]?.platform : platform;
  const selectedPlatforms = new Set(selectedDrivers.map((driver) => driver.platform?.toLowerCase()).filter(Boolean));

  const detectedPlatform = isBulk && selectedPlatforms.size > 1
    ? 'Mixed'
    : (primaryPlatform || '').toLowerCase().includes('ios') ? 'iOS' : 'Android';
  const downloadUrl = getAppDownloadUrlForPlatform(primaryPlatform);
  
  const [targetVersion, setTargetVersion] = useState(DEFAULT_CURRENT_DRIVER_VERSION);
  const [smsText, setSmsText] = useState(() =>
    buildVersionUpdateSmsText({
      driverName: '{FirstName}',
      currentVersion: isBulk ? undefined : currentAppVersion,
      requiredVersion: DEFAULT_CURRENT_DRIVER_VERSION,
      platform: primaryPlatform,
    })
  );
  const [errorMsg, setErrorMsg] = useState('');

  const sendMutation = useMutation({
    mutationFn: async () => {
      if (selectedDrivers.length === 0) {
        throw new Error('Select at least one driver with a phone number.');
      }

      return sendDriverAppUpdateSms({
        driverIds: selectedDrivers.map((driver) => driver.id),
        messageText: smsText.trim(),
        targetVersion,
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['driver'] });
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      onSuccess?.(
        res.failedCount || res.skippedCount
          ? `Update SMS sent to ${res.sentCount} driver${res.sentCount === 1 ? '' : 's'}; ${res.skippedCount} skipped and ${res.failedCount} failed.`
          : `Update SMS sent successfully to ${res.sentCount} driver${res.sentCount === 1 ? '' : 's'}.`
      );
      onClose();
    },
    onError: (err: Error) => setErrorMsg(err.message || 'Failed to send update SMS.'),
  });

  const handleResetTemplate = (newTargetVer: string) => {
    setTargetVersion(newTargetVer);
    setSmsText(
      buildVersionUpdateSmsText({
        driverName: '{FirstName}',
        currentVersion: currentAppVersion,
        requiredVersion: newTargetVer,
        platform,
      })
    );
  };

  const dialog = createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-border pb-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-foreground">Send Driver App Update SMS</h3>
            <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
              {detectedPlatform}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Enforce driver app update by sending an SMS with the platform-specific download link.
          </p>
        </div>

        <div className="space-y-4">
          {errorMsg ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">{errorMsg}</div>
          ) : null}

          {/* Intelligence summary */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="admin-panel-muted p-2.5">
              <div className="text-[10px] uppercase text-muted-foreground">Driver</div>
              <div className="font-semibold text-foreground truncate">{targetDriverName}</div>
            </div>
            <div className="admin-panel-muted p-2.5">
              <div className="text-[10px] uppercase text-muted-foreground">Current Installed</div>
              <div className="font-semibold text-amber-600">{formatAppVersion(currentAppVersion)}</div>
            </div>
            <div className="admin-panel-muted p-2.5">
              <div className="text-[10px] uppercase text-muted-foreground">Target Version</div>
              <div className="font-semibold text-emerald-600">{formatAppVersion(targetVersion)}</div>
            </div>
          </div>

          {/* Platform & Download Link detection banner */}
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900">
            <div className="font-semibold">Detected Platform: {detectedPlatform}</div>
            <div className="mt-1 font-mono text-[11px] text-blue-800 truncate">
              Link: <a href={downloadUrl} target="_blank" rel="noreferrer" className="underline">{downloadUrl}</a>
            </div>
          </div>

          {/* Target version input */}
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">Target Version Reference</label>
            <InputControl
              type="text"
              value={targetVersion}
              onChange={(e) => handleResetTemplate(e.target.value)}
              className="input w-full text-xs"
              placeholder="e.g. 1.0.25.77"
            />
          </div>

          {/* Phone number selection */}
          <div>
            <span className="block text-xs font-medium text-foreground mb-1">
              {isBulk ? 'Driver Phone Numbers' : 'Driver Phone Number'}
            </span>
            {isBulk ? (
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={phonePortalOpen}
                className="badge badge-blue min-h-9 cursor-pointer px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                onClick={() => setPhonePortalOpen(true)}
              >
                Selected {selectedDrivers.length} Phone Number{selectedDrivers.length === 1 ? '' : 's'}
              </button>
            ) : (
              <div className="input w-full text-xs" aria-label="Driver phone number">
                {phoneNumber || 'No phone number on file'}
              </div>
            )}
          </div>

          {/* Message Text */}
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">SMS Message Body</label>
            <TextAreaControl
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              rows={4}
              className="input w-full text-xs font-mono"
            />
            <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
              <span>Characters: {smsText.length}</span>
              <button
                type="button"
                onClick={() =>
                  setSmsText(
                    buildVersionUpdateSmsText({
                      driverName: '{FirstName}',
                      currentVersion: currentAppVersion,
                      requiredVersion: targetVersion,
                      platform,
                    })
                  )
                }
                className="text-primary hover:underline"
              >
                Reset Template
              </button>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-row-reverse gap-2 border-t border-border pt-4">
          <button
            type="button"
            onClick={() => sendMutation.mutate()}
            disabled={sendMutation.isPending || !smsText.trim() || selectedDrivers.length === 0}
            className="btn-blue"
          >
            {sendMutation.isPending ? 'Sending SMS...' : 'Send Update SMS'}
          </button>
          <button type="button" onClick={onClose} className="btn-outline">
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );

  const phoneSelectionPortal = isBulk && phonePortalOpen
    ? createPortal(
        <div
          className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setPhonePortalOpen(false)}
        >
          <section
            className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl space-y-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-selection-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="phone-selection-title" className="text-base font-semibold text-foreground">Driver phone numbers</h3>
                <p className="mt-1 text-xs text-muted-foreground">Add or remove recipients before sending the personalized SMS.</p>
              </div>
              <button type="button" className="btn-secondary" onClick={() => setPhonePortalOpen(false)}>Done</button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border py-3 text-xs">
              <span className="font-semibold text-foreground">{selectedDrivers.length} selected</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setSelectedDriverIds(new Set(availableDrivers.filter((driver) => driver.phone?.trim()).map((driver) => driver.id)))}
                >
                  Select all with phone
                </button>
                <button type="button" className="btn-secondary" onClick={() => setSelectedDriverIds(new Set())}>Clear</button>
              </div>
            </div>
            <div className="space-y-2">
              {availableDrivers.map((driver) => {
                const hasPhone = Boolean(driver.phone?.trim());
                return (
                  <label
                    key={driver.id}
                    className={`flex items-center gap-3 rounded-xl border border-border p-3 ${hasPhone ? 'cursor-pointer hover:bg-muted/40' : 'cursor-not-allowed opacity-60'}`}
                  >
                    <InputControl
                      type="checkbox"
                      className="h-4 w-4 rounded border-border text-primary"
                      checked={selectedDriverIds.has(driver.id)}
                      disabled={!hasPhone}
                      onChange={(event) => {
                        setSelectedDriverIds((current) => {
                          const next = new Set(current);
                          if (event.target.checked) next.add(driver.id);
                          else next.delete(driver.id);
                          return next;
                        });
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-foreground">{driver.fullName}</span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">{driver.phone || 'No phone number on file'}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        </div>,
        document.body,
      )
    : null;

  return <>{dialog}{phoneSelectionPortal}</>;
}
