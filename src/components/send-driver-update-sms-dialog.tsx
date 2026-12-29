import { ContactPhone } from './active-contact-details';
import { useId } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { useMemo, useState } from 'react';
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { sendDriverAppUpdateSms, getUserFacingError } from '../api';
import { useAdminDialog } from '../context/admin-dialog-context';
import {
  buildVersionUpdateSmsText,
  getAppDownloadUrlForPlatform,
  formatAppVersion,
} from '../utils/version-utils';
import {
  FORM_LABEL_CLASS,
  InputControl,
  TextAreaControl,
} from './form-controls';
import { mayHaveWorked } from '../utils/answer-limit';
import {
  stillUnclear,
  summarizeUpdateSms,
  type UpdateSmsBatch,
} from '../utils/update-sms';
import { InlineNotice } from './inline-notice';
import { StatusPill } from './status-pill';

export type DriverSmsTarget = {
  id: string;
  fullName: string;
  phone?: string;
  platform?: string;
  appVersion?: string;
};

type SupportedDriverPlatform = 'android' | 'ios';

const DOWNLOAD_URL_TOKEN = '{DownloadUrl}';

function resolveSupportedDriverPlatform(
  platform?: string,
): SupportedDriverPlatform | null {
  const normalizedPlatform = (platform ?? '').trim().toLowerCase();
  if (
    normalizedPlatform.includes('ios') ||
    normalizedPlatform.includes('apple') ||
    normalizedPlatform.includes('iphone')
  ) {
    return 'ios';
  }
  if (normalizedPlatform.includes('android')) return 'android';
  return null;
}

function insertPlatformDownloadUrl(
  messageText: string,
  platform: SupportedDriverPlatform,
): string {
  const downloadUrl = getAppDownloadUrlForPlatform(platform);
  return messageText.replace(/\{DownloadUrl\}/gi, () => downloadUrl);
}

const UNCLEAR_SMS_KEY = ['driverUpdateSmsUnclear'] as const;

export function SendDriverUpdateSmsDialog({
  driverId,
  driverName,
  phoneNumber,
  platform,
  currentAppVersion,
  defaultTargetVersion,
  bulkDrivers,
  driverOptions,
  onClose,
  onSuccess,
  onRefused,
}: {
  driverId?: string;
  driverName?: string;
  phoneNumber?: string;
  platform?: string;
  currentAppVersion?: string;
  defaultTargetVersion?: string;
  bulkDrivers?: DriverSmsTarget[];
  driverOptions?: DriverSmsTarget[];
  onClose: () => void;
  onSuccess?: (msg: string) => void;
  /** The text of a refusal, for a page that shows it when we have left this panel. */
  onRefused?: (reason: string) => void;
}) {
  const panelTitleId = useId();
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
    return [...drivers.values()].sort((left, right) =>
      left.fullName.localeCompare(right.fullName),
    );
  }, [
    bulkDrivers,
    currentAppVersion,
    driverId,
    driverName,
    driverOptions,
    phoneNumber,
    platform,
  ]);
  const [selectedDriverIds, setSelectedDriverIds] = useState<Set<string>>(
    () =>
      new Set(
        (bulkDrivers ?? availableDrivers)
          .filter((driver) => driver.phone?.trim())
          .map((driver) => driver.id),
      ),
  );
  const [phonePortalOpen, setPhonePortalOpen] = useState(false);
  const selectedDrivers = availableDrivers.filter((driver) =>
    selectedDriverIds.has(driver.id),
  );
  const targetDriverName = isBulk
    ? `${selectedDrivers.length} Selected Drivers`
    : driverName || 'Driver';
  const primaryPlatform = isBulk ? selectedDrivers[0]?.platform : platform;
  const selectedPlatforms = new Set(
    selectedDrivers
      .map((driver) => resolveSupportedDriverPlatform(driver.platform))
      .filter(
        (driverPlatform): driverPlatform is SupportedDriverPlatform =>
          driverPlatform !== null,
      ),
  );
  const unrecognizedPlatformCount = isBulk
    ? selectedDrivers.filter(
        (driver) => resolveSupportedDriverPlatform(driver.platform) === null,
      ).length
    : 0;

  const detectedPlatform = isBulk
    ? selectedPlatforms.size > 1
      ? 'Mixed'
      : selectedPlatforms.has('ios')
        ? 'iOS'
        : selectedPlatforms.has('android')
          ? 'Android'
          : 'Unknown'
    : resolveSupportedDriverPlatform(primaryPlatform) === 'ios'
      ? 'iOS'
      : 'Android';
  const downloadUrl = getAppDownloadUrlForPlatform(primaryPlatform);
  const initialTargetVersion = defaultTargetVersion?.trim() || '';

  const [targetVersion, setTargetVersion] = useState(initialTargetVersion);
  const [smsText, setSmsText] = useState(() =>
    initialTargetVersion
      ? buildVersionUpdateSmsText({
          driverName: '{FirstName}',
          currentVersion: isBulk ? undefined : currentAppVersion,
          requiredVersion: initialTargetVersion,
          platform: primaryPlatform,
          customLink: isBulk ? DOWNLOAD_URL_TOKEN : undefined,
        })
      : '',
  );
  const [errorMsg, setErrorMsg] = useState('');
  // Closing the panel does not answer whether an SMS arrived, so these drivers stay known until we sign out.
  const { data: unknownIds = [] } = useQuery<string[]>({
    queryKey: UNCLEAR_SMS_KEY,
    queryFn: skipToken,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const dialog = useAdminDialog();

  const sendBatch = async (
    drivers: DriverSmsTarget[],
    messageText: string,
  ): Promise<UpdateSmsBatch> => {
    const driverIds = drivers.map((driver) => driver.id);
    try {
      return {
        driverIds,
        response: await sendDriverAppUpdateSms({
          driverIds,
          messageText,
          targetVersion,
        }),
      };
    } catch (error) {
      return { driverIds, error };
    }
  };

  const sendMutation = useMutation({
    onMutate: () => setErrorMsg(''),
    mutationFn: async () => {
      if (!targetVersion.trim()) {
        throw new Error(
          'Enter the target driver app version before sending the update SMS.',
        );
      }
      if (selectedDrivers.length === 0) {
        throw new Error('Select at least one driver with a phone number.');
      }

      if (!isBulk) {
        const batch = await sendBatch(selectedDrivers, smsText.trim());
        if (batch.error !== undefined && !mayHaveWorked(batch.error))
          throw batch.error;
        return summarizeUpdateSms([batch]);
      }
      if (!/\{DownloadUrl\}/i.test(smsText)) {
        throw new Error(
          `Keep ${DOWNLOAD_URL_TOKEN} in the bulk message so each driver receives the correct platform link.`,
        );
      }

      const driversByPlatform: Record<
        SupportedDriverPlatform,
        DriverSmsTarget[]
      > = {
        android: [],
        ios: [],
      };
      const locallySkippedDriverIds: string[] = [];

      selectedDrivers.forEach((driver) => {
        const driverPlatform = resolveSupportedDriverPlatform(driver.platform);
        if (driverPlatform === null) {
          locallySkippedDriverIds.push(driver.id);
          return;
        }
        driversByPlatform[driverPlatform].push(driver);
      });

      const platformBatches = (
        Object.entries(driversByPlatform) as Array<
          [SupportedDriverPlatform, DriverSmsTarget[]]
        >
      ).filter(([, drivers]) => drivers.length > 0);
      if (platformBatches.length === 0) {
        throw new Error(
          'The selected drivers do not have a recognized active Android or iOS platform.',
        );
      }

      const batches = await Promise.all(
        platformBatches.map(([driverPlatform, drivers]) =>
          sendBatch(
            drivers,
            insertPlatformDownloadUrl(smsText.trim(), driverPlatform),
          ),
        ),
      );
      const refusal = batches.find(({ error }) => error !== undefined)?.error;
      if (
        batches.every(
          ({ error }) => error !== undefined && !mayHaveWorked(error),
        )
      )
        throw refusal;

      return summarizeUpdateSms(batches, locallySkippedDriverIds);
    },
    onSuccess: (outcome) => {
      queryClient.setQueryData<string[]>(UNCLEAR_SMS_KEY, (before = []) =>
        stillUnclear(
          before,
          selectedDrivers.map((driver) => driver.id),
          outcome,
        ),
      );
      queryClient.invalidateQueries({
        queryKey: ['driver'],
      });
      queryClient.invalidateQueries({
        queryKey: ['drivers'],
      });
      if (outcome.isComplete) {
        onSuccess?.(outcome.text);
        onClose();
        return;
      }
      setErrorMsg(outcome.text);
      onRefused?.(outcome.text);
      // Who got the SMS must not get it again with the next press.
      setSelectedDriverIds(
        new Set([...outcome.failedIds, ...outcome.unknownIds]),
      );
    },
    onError: (err) => {
      const reason = getUserFacingError(err, 'Failed to send update SMS.');
      setErrorMsg(reason);
      onRefused?.(reason);
    },
  });

  const send = async () => {
    if (
      selectedDrivers.some((driver) => unknownIds.includes(driver.id)) &&
      !(await dialog.confirm(
        "We don't know whether the last update SMS arrived. The same driver can get a second one. Send it again?",
        { confirmLabel: 'Send again' },
      ))
    )
      return;
    sendMutation.mutate();
  };

  const handleResetTemplate = (newTargetVer: string) => {
    setTargetVersion(newTargetVer);
    setSmsText(
      buildVersionUpdateSmsText({
        driverName: '{FirstName}',
        currentVersion: currentAppVersion,
        requiredVersion: newTargetVer,
        platform,
        customLink: isBulk ? DOWNLOAD_URL_TOKEN : undefined,
      }),
    );
  };

  const panel = (
    <AdminSidePanel
      labelledBy={panelTitleId + '-1'}
      onClose={onClose}
      closeDisabled={sendMutation.isPending}
      size="md"
    >
      <div
        className="flex min-h-full w-full flex-col space-y-4 bg-card p-4 text-card-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-border pb-4">
          <div className="flex items-center justify-between max-sm:flex-col max-sm:items-start max-sm:gap-1">
            <h3
              id={panelTitleId + '-1'}
              className="text-base font-medium text-foreground"
            >
              Send Driver App Update SMS
            </h3>
            <StatusPill tone="info">{detectedPlatform}</StatusPill>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Enforce driver app update by sending an SMS with the
            platform-specific download link.
          </p>
        </div>

        <div className="space-y-4">
          {errorMsg ? (
            <InlineNotice tone="error">{errorMsg}</InlineNotice>
          ) : null}

          {/* Intelligence summary */}
          <div className="grid grid-cols-3 gap-2 text-xs max-sm:grid-cols-2 sm:border-b sm:border-border sm:pb-3">
            <div className="max-sm:col-span-2">
              <div className="admin-text-caption uppercase">Driver</div>
              <div className="font-medium text-foreground truncate">
                {targetDriverName}
              </div>
            </div>
            <div>
              <div className="admin-text-caption uppercase">
                Current Installed
              </div>
              <div className="font-medium text-[color:var(--status-warning-fg)]">
                {isBulk ? 'Per driver' : formatAppVersion(currentAppVersion)}
              </div>
            </div>
            <div>
              <div className="admin-text-caption uppercase">Target Version</div>
              <div className="font-medium text-[color:var(--status-success-fg)]">
                {formatAppVersion(targetVersion)}
              </div>
            </div>
          </div>

          {/* Platform & Download Link detection banner */}
          {isBulk ? (
            <>
              <InlineNotice
                tone="info"
                title="Per-driver platform links enabled"
              >
                Android drivers receive the Google Play link and iOS drivers
                receive the Apple App Store link.
              </InlineNotice>
              {unrecognizedPlatformCount > 0 ? (
                <InlineNotice tone="warning">
                  {unrecognizedPlatformCount} selected driver
                  {unrecognizedPlatformCount === 1 ? '' : 's'} with an unknown
                  platform will be skipped.
                </InlineNotice>
              ) : null}
            </>
          ) : (
            <InlineNotice
              tone="info"
              title={`Detected Platform: ${detectedPlatform}`}
            >
              <div className="font-mono truncate max-sm:whitespace-normal max-sm:break-all">
                Link:{' '}
                <a
                  href={downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  {downloadUrl}
                </a>
              </div>
            </InlineNotice>
          )}

          {/* Target version input */}
          <div>
            <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
              Target Version Reference
            </label>
            <InputControl
              type="text"
              value={targetVersion}
              onChange={(e) => handleResetTemplate(e.target.value)}
              className="input w-full text-xs"
              placeholder="e.g. configured current version"
            />
          </div>

          {/* Phone number selection */}
          <div>
            <span className={`mb-1 ${FORM_LABEL_CLASS}`}>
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
                Selected {selectedDrivers.length} Phone Number
                {selectedDrivers.length === 1 ? '' : 's'}
              </button>
            ) : (
              <div
                className="input w-full text-xs"
                aria-label="Driver phone number"
              >
                <ContactPhone phone={phoneNumber} fallbackText="No phone number on file" />
              </div>
            )}
          </div>

          {/* Message Text */}
          <div>
            <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
              SMS Message Body
            </label>
            <TextAreaControl
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              rows={4}
              className="input w-full text-xs font-mono"
            />
            <div className="admin-text-caption mt-1 flex justify-between">
              <span>
                {isBulk
                  ? `${DOWNLOAD_URL_TOKEN} is personalized per driver`
                  : `Characters: ${smsText.length}`}
              </span>
              <button
                type="button"
                onClick={() =>
                  setSmsText(
                    buildVersionUpdateSmsText({
                      driverName: '{FirstName}',
                      currentVersion: currentAppVersion,
                      requiredVersion: targetVersion,
                      platform,
                      customLink: isBulk ? DOWNLOAD_URL_TOKEN : undefined,
                    }),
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
        <div className={`${PANEL_BOTTOM_STYLE} !mt-auto`}>
          <button
            type="button"
            onClick={onClose}
            disabled={sendMutation.isPending}
            className="btn-outline"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void send()}
            disabled={
              sendMutation.isPending ||
              !targetVersion.trim() ||
              !smsText.trim() ||
              selectedDrivers.length === 0
            }
            className="btn-blue"
          >
            {sendMutation.isPending ? 'Sending SMS...' : 'Send Update SMS'}
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );

  const phoneSelectionPortal =
    isBulk && phonePortalOpen ? (
      <AdminSidePanel
        labelledBy="phone-selection-title"
        onClose={() => setPhonePortalOpen(false)}
        size="md"
      >
        <section
          className="w-full overflow-y-auto bg-card p-6 text-card-foreground space-y-4 min-h-full"

          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3
                id="phone-selection-title"
                className="text-base font-medium text-foreground"
              >
                Driver phone numbers
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Add or remove recipients before sending the personalized SMS.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setPhonePortalOpen(false)}
            >
              Done
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border py-3 text-xs">
            <span className="font-medium text-foreground">
              {selectedDrivers.length} selected
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  setSelectedDriverIds(
                    new Set(
                      availableDrivers
                        .filter((driver) => driver.phone?.trim())
                        .map((driver) => driver.id),
                    ),
                  )
                }
              >
                Select all with phone
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelectedDriverIds(new Set())}
              >
                Clear
              </button>
            </div>
          </div>
          <div className="divide-y divide-border border-b border-border">
            {availableDrivers.map((driver) => {
              const hasPhone = Boolean(driver.phone?.trim());
              const driverPlatform = resolveSupportedDriverPlatform(
                driver.platform,
              );
              return (
                <label
                  key={driver.id}
                  className={`flex items-center gap-2 py-3 ${hasPhone ? 'cursor-pointer hover:bg-muted/40' : 'cursor-not-allowed opacity-60'}`}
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
                    <span className="block truncate text-xs font-medium text-foreground">
                      {driver.fullName}
                    </span>
                    <span className="block truncate font-mono text-xs text-muted-foreground">
                      {driver.phone || 'No phone number on file'}
                    </span>
                    <span className="admin-text-caption block">
                      {driverPlatform === 'ios'
                        ? 'iOS'
                        : driverPlatform === 'android'
                          ? 'Android'
                          : 'Unknown platform — skipped'}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>
      </AdminSidePanel>
    ) : null;

  return (
    <>
      {panel}
      {phoneSelectionPortal}
    </>
  );
}
