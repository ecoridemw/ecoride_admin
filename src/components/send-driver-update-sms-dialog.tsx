import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { sendDriverAppUpdateSms } from '../api';
import {
  DEFAULT_CURRENT_DRIVER_VERSION,
  buildVersionUpdateSmsText,
  getAppDownloadUrlForPlatform,
  formatAppVersion,
} from '../utils/version-utils';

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
  onClose,
  onSuccess,
}: {
  driverId?: string;
  driverName?: string;
  phoneNumber?: string;
  platform?: string;
  currentAppVersion?: string;
  bulkDrivers?: DriverSmsTarget[];
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const isBulk = Boolean(bulkDrivers && bulkDrivers.length > 0);
  const targetDriverId = isBulk ? bulkDrivers![0]?.id || '' : driverId || '';
  const targetDriverName = isBulk ? `${bulkDrivers!.length} Selected Drivers` : driverName || 'Driver';
  const primaryPlatform = isBulk ? bulkDrivers![0]?.platform : platform;

  const detectedPlatform = (primaryPlatform || '').toLowerCase().includes('ios') ? 'iOS' : 'Android';
  const downloadUrl = getAppDownloadUrlForPlatform(primaryPlatform);
  
  const [targetVersion, setTargetVersion] = useState(DEFAULT_CURRENT_DRIVER_VERSION);
  const [customPhone, setCustomPhone] = useState(phoneNumber || '');
  const [smsText, setSmsText] = useState(() =>
    buildVersionUpdateSmsText({
      driverName: isBulk ? 'Driver' : targetDriverName,
      currentVersion: isBulk ? undefined : currentAppVersion,
      requiredVersion: DEFAULT_CURRENT_DRIVER_VERSION,
      platform: primaryPlatform,
    })
  );
  const [errorMsg, setErrorMsg] = useState('');

  const sendMutation = useMutation({
    mutationFn: async () => {
      if (isBulk && bulkDrivers) {
        for (const drv of bulkDrivers) {
          const dlUrl = getAppDownloadUrlForPlatform(drv.platform);
          const txt = buildVersionUpdateSmsText({
            driverName: drv.fullName,
            currentVersion: drv.appVersion,
            requiredVersion: targetVersion,
            platform: drv.platform,
          });
          await sendDriverAppUpdateSms({
            driverId: drv.id,
            phoneNumber: drv.phone,
            messageText: txt,
            targetVersion,
            platform: drv.platform,
            downloadUrl: dlUrl,
          });
        }
        return { count: bulkDrivers.length };
      }

      const res = await sendDriverAppUpdateSms({
        driverId: targetDriverId,
        phoneNumber: customPhone.trim() || undefined,
        messageText: smsText.trim(),
        targetVersion,
        platform,
        downloadUrl,
      });
      return { count: 1, sentTo: res.sentTo || targetDriverName };
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['driver'] });
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      onSuccess?.(
        isBulk
          ? `Update SMS sent successfully to ${res.count} selected drivers.`
          : `Update SMS sent to ${res.sentTo || targetDriverName}.`
      );
      onClose();
    },
    onError: (err: Error) => setErrorMsg(err.message || 'Failed to send update SMS.'),
  });

  const handleResetTemplate = (newTargetVer: string) => {
    setTargetVersion(newTargetVer);
    setSmsText(
      buildVersionUpdateSmsText({
        driverName: targetDriverName,
        currentVersion: currentAppVersion,
        requiredVersion: newTargetVer,
        platform,
      })
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[1400] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-border p-5">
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

        <div className="space-y-4 p-5">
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
            <input
              type="text"
              value={targetVersion}
              onChange={(e) => handleResetTemplate(e.target.value)}
              className="input w-full text-xs"
              placeholder="e.g. 1.0.25.77"
            />
          </div>

          {/* Phone number */}
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">Driver Phone Number</label>
            <input
              type="tel"
              value={customPhone}
              onChange={(e) => setCustomPhone(e.target.value)}
              className="input w-full text-xs"
              placeholder="+265..."
            />
          </div>

          {/* Message Text */}
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">SMS Message Body</label>
            <textarea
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
                      driverName: targetDriverName,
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
        <div className="flex flex-row-reverse gap-2 border-t border-border bg-gray-50 p-4 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => sendMutation.mutate()}
            disabled={sendMutation.isPending || !smsText.trim()}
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
    document.body
  );
}
