import { useState } from 'react';
import type {
  AdminDriverAppSettingsDevice,
  DriverOemConfirmation,
  DriverSettingState,
} from '../../../api';
import {
  BorderedPageSection,
  PageHeader,
  SendDriverUpdateSmsDialog,
  StatusPill,
} from '../../../components';
import type { StatusPillTone } from '../../../components';
import { toTitleCase } from '../../../components/data-page-primitives';
import { DataState } from '../../../components/data-state';
import { DetailItem } from '../../../components/detail-item';
import { LINK_STYLE_1 } from '../../../components/shared-classes-2';
import type { DeviceIdentity, Driver } from '../../../types';
import { formatDate } from '../../../utils/formatters';
import {
  formatAppVersion,
  getAppDownloadUrlForPlatform,
  isDriverVersionOutdated,
} from '../../../utils/version-utils';
import {
  driverDeviceIdentity,
  readinessPill,
  type DriverRights,
  type StatePill,
} from './driver-detail-model';
import {
  useDriverAppSettings,
  useDriverAppVersionPolicy,
} from './driver-detail-queries';
import {
  FACT_GRID,
  Pill,
  SectionTitle,
  SettingGroup,
} from './driver-detail-ui';
import { useLateRefusal } from '../../../hooks/use-late-refusal';

const UNKNOWN: StatePill = { label: 'Unknown', tone: 'neutral' };
const NOT_APPLICABLE: StatePill = { label: 'N/A', tone: 'neutral' };
/** A preference the reporting app build did not send (null). */
const NOT_REPORTED: StatePill = { label: 'Not reported', tone: 'neutral' };

function preferencePill(value: boolean | null | undefined): StatePill {
  if (value == null) return NOT_REPORTED;
  return value
    ? { label: 'On', tone: 'success' }
    : { label: 'Off', tone: 'neutral' };
}

/** `good` is the state value that is healthy for dispatch; the other definite value is a problem. */
function settingPill(
  value: DriverSettingState | null | undefined,
  good: 'enabled' | 'disabled' = 'enabled',
  labels: { on: string; off: string } = { on: 'On', off: 'Off' },
  problemTone: StatusPillTone = 'danger',
): StatePill {
  if (value === 'notApplicable') return NOT_APPLICABLE;
  if (value !== 'enabled' && value !== 'disabled') return UNKNOWN;
  return {
    label: value === 'enabled' ? labels.on : labels.off,
    tone: value === good ? 'success' : problemTone,
  };
}

function oemPill(value: DriverOemConfirmation | null | undefined): StatePill {
  if (value === 'userConfirmed') return { label: 'Confirmed', tone: 'success' };
  if (value === 'notApplicable') return NOT_APPLICABLE;
  return { label: 'Not confirmed', tone: 'neutral' };
}

const AUTHORIZATION: Record<string, StatePill> = {
  always: { label: 'Always', tone: 'success' },
  whileInUse: { label: 'While in use', tone: 'warning' },
  denied: { label: 'Denied', tone: 'danger' },
  deniedForever: { label: 'Denied', tone: 'danger' },
};
const PRECISION: Record<string, StatePill> = {
  precise: { label: 'Precise', tone: 'success' },
  reduced: { label: 'Approximate', tone: 'danger' },
};
const TRACKING: Record<string, StatePill> = {
  running: { label: 'Running', tone: 'success' },
  stopped: { label: 'Stopped', tone: 'danger' },
};
const choicePill = (
  value: string | null | undefined,
  map: Record<string, StatePill>,
): StatePill => (value && map[value]) || UNKNOWN;

/** Raw model code, shown only when the catalogue renamed it. */
function renamedRawModel(identity?: DeviceIdentity | null): string | null {
  return identity?.nameSource === 'catalogue' &&
    identity.rawModel &&
    identity.rawModel !== identity.displayName
    ? identity.rawModel
    : null;
}

function ReportedDevice({
  device,
  advisory,
}: {
  device: AdminDriverAppSettingsDevice;
  /** We do not enforce readiness now: an issue does not stop rides. */
  advisory: boolean;
}) {
  const name =
    device.device.identity?.displayName ??
    (device.device.model || device.device.manufacturer || 'Unknown device');
  const rawModel = renamedRawModel(device.device.identity);
  const readiness = readinessPill(device);
  const preferences = device.preferences;
  const row = (label: string, pill: StatePill): [string, React.ReactNode] => [
    label,
    <Pill
      key={label}
      pill={pill}
    />,
  ];

  return (
    <section aria-label={`Settings reported by ${name}`}>
      <BorderedPageSection padding="y">
        <SectionTitle>
          <span className="inline-flex flex-wrap items-center gap-2">
            {name}
            {rawModel ? (
              <span className="text-xs font-normal text-muted-foreground">
                {rawModel}
              </span>
            ) : null}
            {device.isCurrent ? (
              <StatusPill tone="info">Latest</StatusPill>
            ) : null}
            <Pill pill={readiness} />
          </span>
        </SectionTitle>
        <p className="mb-3 text-xs text-muted-foreground">
          Last reported {formatDate(device.receivedAtUtc)}
          {advisory && readiness.tone === 'danger'
            ? '. This is advice only: it does not stop ride offers.'
            : ''}
        </p>
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
          <SettingGroup
            title="Location"
            rows={[
              row(
                'Location Permission',
                choicePill(device.location?.authorization, AUTHORIZATION),
              ),
              row(
                'Precision',
                choicePill(device.location?.precision, PRECISION),
              ),
              row(
                'Background Location',
                settingPill(device.location?.backgroundGrant, 'enabled', {
                  on: 'Allowed',
                  off: 'Not allowed',
                }),
              ),
              row('Tracking', choicePill(device.tracking?.stream, TRACKING)),
            ]}
          />
          <SettingGroup
            title="Ride offers"
            rows={[
              row(
                'Notifications',
                settingPill(device.notifications?.permission),
              ),
              row(
                'Ride-Offer Channel',
                settingPill(device.notifications?.channel),
              ),
              row(
                'Full-Screen Intent',
                settingPill(device.notifications?.fullScreen, 'enabled', {
                  on: 'Allowed',
                  off: 'Not allowed',
                }),
              ),
              row(
                'Ride Sound Alerts',
                preferencePill(preferences?.pendingRideSoundAlerts),
              ),
            ]}
          />
          <SettingGroup
            title="Battery and background"
            rows={[
              row(
                'Autostart',
                oemPill(
                  preferences?.oemAutostart ??
                    device.notifications?.oemBackground,
                ),
              ),
              row(
                'Battery Optimisation',
                settingPill(
                  device.diagnostics?.ignoringBatteryOptimizations,
                  'enabled',
                  { on: 'Exempt', off: 'Optimised' },
                ),
              ),
              row(
                'Background Restriction',
                settingPill(
                  device.diagnostics?.backgroundRestricted,
                  'disabled',
                  { on: 'Restricted', off: 'Not restricted' },
                ),
              ),
              row(
                'Power Save',
                settingPill(
                  device.diagnostics?.powerSaveMode,
                  'disabled',
                  { on: 'On', off: 'Off' },
                  'warning',
                ),
              ),
              row(
                'Battery Saver (OEM)',
                preferences?.oemBatterySaver == null
                  ? NOT_REPORTED
                  : oemPill(preferences.oemBatterySaver),
              ),
            ]}
          />
          <SettingGroup
            title="App preferences"
            rows={[
              [
                'Theme',
                preferences?.themeMode
                  ? toTitleCase(preferences.themeMode)
                  : 'Not reported',
              ],
              row(
                'Favourite Riders & Chat',
                preferencePill(preferences?.favoriteRidersAndChat),
              ),
              [
                'External Map Apps',
                preferences?.externalMapClients == null
                  ? 'Not reported'
                  : 'Feature not enabled',
              ],
            ]}
          />
        </div>
      </BorderedPageSection>
    </section>
  );
}

export function DriverDevicesTab({
  driver,
  rights,
  onDone,
}: {
  driver: Driver;
  rights: DriverRights;
  onDone: (message: string) => void;
}) {
  const [showSms, setShowSms] = useState(false);
  const reportRefusal = useLateRefusal(driver.fullName);
  const policy = useDriverAppVersionPolicy();
  const query = useDriverAppSettings(driver.id);
  const settings = query.data?.driverId === driver.id ? query.data : undefined;
  const currentVersion = policy.data?.currentVersion.trim() || null;
  const identity = driverDeviceIdentity(driver, settings);
  const isIos = (identity.platform || 'android').toLowerCase().includes('ios');
  const outdated = currentVersion
    ? isDriverVersionOutdated(identity.appVersion, currentVersion)
    : null;
  const rawModel = renamedRawModel(driver.deviceIdentity);

  return (
    <>
      <PageHeader
        title="Devices"
        subtitle="Whether the phone and the app are ready for rides."
        right={
          rights.manage ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowSms(true)}
            >
              Send App Update Enforcement SMS
            </button>
          ) : undefined
        }
      />
      <BorderedPageSection padding="y">
        <SectionTitle>App version</SectionTitle>
        {identity.asOf ? (
          <p className="mb-3 text-xs text-muted-foreground">
            Reported by the driver app as of {formatDate(identity.asOf)}
          </p>
        ) : null}
        <div className={FACT_GRID}>
          <DetailItem
            label="Installed Version"
            value={
              <span className="inline-flex flex-wrap items-center gap-1">
                {formatAppVersion(identity.appVersion)}
                {identity.buildNumber ? ` (build ${identity.buildNumber})` : ''}
                {outdated === null ? null : outdated ? (
                  <StatusPill tone="danger">Outdated</StatusPill>
                ) : (
                  <StatusPill tone="success">Up to Date</StatusPill>
                )}
              </span>
            }
          />
          <DetailItem
            label="Current Version"
            value={
              currentVersion
                ? formatAppVersion(currentVersion)
                : 'Policy unavailable'
            }
          />
          <DetailItem
            label="Device"
            value={
              <>
                {driver.deviceIdentity?.displayName ??
                  (identity.deviceModel || '—')}
                {rawModel ? (
                  <span className="block text-muted-foreground">
                    {rawModel}
                  </span>
                ) : null}
              </>
            }
          />
          <DetailItem
            label="Operating System"
            value={identity.operatingSystem}
          />
          <DetailItem
            label="Platform"
            value={isIos ? 'iOS' : 'Android'}
          />
          <DetailItem
            label="App Download Link"
            value={
              <a
                href={getAppDownloadUrlForPlatform(identity.platform)}
                target="_blank"
                rel="noreferrer"
                className={`${LINK_STYLE_1} max-sm:inline-block max-sm:py-2`}
              >
                Open {isIos ? 'App Store' : 'Google Play'}
              </a>
            }
          />
        </div>
      </BorderedPageSection>
      {query.isPending ? (
        <DataState
          kind="loading"
          label="Loading device settings…"
        />
      ) : query.isError && !settings ? (
        <DataState
          kind="error"
          message="Device settings are unavailable."
          onRetry={() => void query.refetch()}
        />
      ) : !settings?.devices.length ? (
        <DataState
          kind="empty"
          title="No settings reported by the driver app yet."
        />
      ) : (
        settings.devices.map((device) => (
          <ReportedDevice
            key={device.sessionId}
            device={device}
            advisory={!settings.enforcementEnabled}
          />
        ))
      )}
      {showSms ? (
        <SendDriverUpdateSmsDialog
          driverId={driver.id}
          driverName={driver.fullName}
          phoneNumber={driver.phone}
          platform={driver.platform}
          currentAppVersion={driver.appVersion}
          defaultTargetVersion={currentVersion ?? undefined}
          onClose={() => setShowSms(false)}
          onSuccess={onDone}
          onRefused={(reason) => reportRefusal('Update SMS to', reason)}
        />
      ) : null}
    </>
  );
}
