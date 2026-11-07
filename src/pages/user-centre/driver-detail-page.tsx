import { useVehicleCatalog } from '../../hooks/use-vehicle-catalog';
import { PayoutAccountNumber } from '../../components/payout-account-number';
import {
  formatMK,
  formatRegistrationOrigin,
} from '../../utils/formatters';
import { DriverActivityDrawer } from '../../components/driver-activity-drawer';
import { SuspendDriverDialog } from '../../components/suspend-driver-dialog';
import type {
  DriverPerformanceMetric,
  DriverPerformancePeriod,
} from '../../types';
import { PhoneInputControl } from '@/components/phone-input-control';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useId } from 'react';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { ProfilePicturePortal } from '../../components/profile-picture-portal';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  useParams,
  Link,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import {
  DataSelector,
  DateInputField,
  DocumentPreviewPortal,
  PageHeader,
  TargetedDisbursementDialog,
  RestrictDriverAccessDialog,
  SendDriverUpdateSmsDialog,
} from '../../components';
import {
  statusPill,
  percentile,
} from '../../components/driver-activity-drawer';
import {
  getAdminDriverAppSettings,
  type AdminDriverAppSettingsDevice,
  type DriverOemConfirmation,
  type DriverSettingState,
  downloadDriverReportPdf,
  getDriver,
  getDriverPerformance,
  updateDriver,
  sendDriverOffline,
  activateDriver,
  addVehicle,
  deactivateVehicle,
  activateVehicle,
  approveDriver,
  reverseDriverRejection,
  rejectDriver,
  approveDocument,
  getDriverAppVersionPolicy,
  getInsuranceCompanies,
  uploadVehicleComplianceDocument,
  getVehicleRequests,
  reviewVehicleRequest,
} from '../../api';
import { SelectorMenu } from '../../components/selector-menu';
import type {
  DriverVehicleRequest,
  DriverFinancialPositionCandidate,
  DriverRegistrationCorrectionCode,
  UpdateDriverRequest,
  Vehicle,
  VehicleRequest,
  VehicleDocument,
  VehicleDocumentRequest,
  InsuranceCompany,
} from '../../types';
import { useAuth } from '../../context/auth-context';
import {
  hasAdminTier,
  hasAnyAdminTier,
} from '../../utils/admin-access';
import {
  adminPollingTiers,
  adminQueryKeys,
} from '../../utils/admin-query';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import {
  getCarMakes,
  getModelsForMake,
  findModelSpec,
} from '../../utils/car-makes-loader';
import {
  getInsuranceDisplayName,
  getLocalInsuranceCompanies,
} from '../../utils/insurance-companies-loader';
import { toUpperCase } from '../../utils/input-formatters';
import {
  LICENSE_PLATE_COLOR_OPTIONS,
  PASSENGER_CAPACITY_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
} from '../../utils/selector-options';
import { VEHICLE_COLORS } from '../../utils/vehicle-colors';
import { formatDate } from '../../utils/formatters';
import {
  isDriverVersionOutdated,
  formatAppVersion,
  getAppDownloadUrlForPlatform,
} from '../../utils/version-utils';
import {
  VehicleDetailDialog,
  type VehicleDialogView,
} from '../../components/vehicle-detail-dialog';
import { RowActionsMenu } from '../../components/row-actions-menu';
import { vehicleActionError } from '../../utils/admin-vehicle';
import { EcorideStarIcon } from '@/icons-barrel';
import { DriverPerformanceCards } from '../../components/driver-performance-cards';
import { toTitleCase } from '../../components/data-page-primitives';
import { PANEL_BOTTOM_STYLE } from '@/components/shared-classes-2';

const DRIVER_POSITION_THRESHOLD_MWK = 100;
const registrationCorrectionOptions = [
  { value: 'licence', label: "Driver's licence" },
  { value: 'profile', label: 'Driver profile' },
  { value: 'vehicle', label: 'Vehicle information' },
  {
    value: 'support',
    label: 'Support-assisted correction',
  },
];

function isDriverOwed(balance: number | null | undefined) {
  return (balance ?? 0) >= DRIVER_POSITION_THRESHOLD_MWK;
}

function isDriverOwing(balance: number | null | undefined) {
  return (balance ?? 0) <= -DRIVER_POSITION_THRESHOLD_MWK;
}

const BANNER_STYLE =
  'mt-3 px-4 py-3 rounded text-xs font-medium';
const BADGE_CARD_STYLE = 'p-4 rounded-lg min-w-0';

const plateColorLookup: Record<string, string> = {
  black: '#111827',
  white: '#ffffff',
  red: '#dc2626',
  blue: '#2196f3',
  yellow: '#facc15',
};

const knownPlateColorPairs: Record<
  string,
  [string, string]
> = {
  blackyellow: ['black', 'yellow'],
  blackwhite: ['black', 'white'],
  redwhite: ['red', 'white'],
  bluewhite: ['blue', 'white'],
};

// Logic to parse license plate color input and determine appropriate colors for display on the driver report PDF
function parsePlateColorToken(token?: string | null) {
  if (!token) return null;
  return (
    plateColorLookup[token.trim().toLowerCase()] ?? null
  );
}

// Logic to handle various formats of license plate color input
function getPlateColorTokens(
  raw?: string | null,
): [string, string] | null {
  const normalized = raw?.trim().toLowerCase();
  if (!normalized) return null;

  const compact = normalized.replace(/[^a-z]/g, '');
  if (knownPlateColorPairs[compact]) {
    return knownPlateColorPairs[compact];
  }

  const separated = normalized
    .split(/[\s/|,_-]+/)
    .filter(Boolean);
  if (separated.length >= 2) {
    return [separated[0], separated[1]];
  }

  return null;
}

// Given a raw license plate color input, attempt to determine the most likely background and text colors
// for the license plate display on the driver report PDF
function getLicensePlatePalette(raw?: string | null) {
  const tokens = getPlateColorTokens(raw);
  const borderAndTextColor =
    parsePlateColorToken(tokens?.[0]) ??
    plateColorLookup.black;
  const backgroundColor =
    parsePlateColorToken(tokens?.[1]) ??
    plateColorLookup.yellow;

  return {
    backgroundColor,
    borderColor: borderAndTextColor,
    textColor: borderAndTextColor,
  };
}

// Logic to split license plate into multiple lines and calculate appropriate width based on longest line
function splitLicensePlateLines(
  licensePlate?: string | null,
) {
  const raw = licensePlate?.trim() ?? '';
  if (!raw) return [];

  const segments = raw.match(/[A-Za-z]+|[0-9]+/g);
  if (!segments || segments.length === 0) return [raw];
  if (segments.length === 1) return segments;

  return [segments[0], segments.slice(1).join(' ')];
}

function getLicensePlateWidth(lines: string[]) {
  const longestLineLength = lines.reduce(
    (longest, line) => Math.max(longest, line.length),
    0,
  );
  const relativeWidth =
    longestLineLength <= 4 ? 1 : longestLineLength / 4;
  return Math.min(220, 120 * Math.sqrt(relativeWidth));
}

// Logic to estimate license plate width and split into multiple lines if it contains both letters and numbers,
// to improve readability and better utilize space on the driver report PDF
function formatLicensePlateColorLabel(raw?: string | null) {
  if (!raw) return 'Plate color unavailable';

  const fromOptions = LICENSE_PLATE_COLOR_OPTIONS.find(
    (option) => option.value === raw,
  )?.label;
  if (fromOptions) return fromOptions;

  const tokens = getPlateColorTokens(raw);
  if (!tokens) return raw;

  return `${tokens[0].charAt(0).toUpperCase()}${tokens[0].slice(1)} / ${tokens[1].charAt(0).toUpperCase()}${tokens[1].slice(1)}`;
}

// Given a license plate color string, determine the appropriate background, border,
// and text colors to ensure good contrast and readability. The function is designed to
// handle various input formats for the license plate color
function LicensePlateDisplay({
  licensePlate,
  licensePlateColor,
}: {
  licensePlate?: string | null;
  licensePlateColor?: string | null;
}) {
  const lines = splitLicensePlateLines(licensePlate);

  if (lines.length === 0) {
    return (
      <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-[10px] border border-dashed border-gray-300 bg-gray-50 px-2 text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        No plate
      </div>
    );
  }

  const palette = getLicensePlatePalette(licensePlateColor);
  const plateWidth = getLicensePlateWidth(lines);

  return (
    <div
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-[8px] border-[4px] p-1 shadow-sm"
      style={{
        width: `${plateWidth}px`,
        maxWidth: '220px',
        backgroundColor: palette.backgroundColor,
        borderColor: palette.borderColor,
      }}
      aria-label={`License plate ${licensePlate}`}
      title={`${licensePlate} • ${formatLicensePlateColorLabel(licensePlateColor)}`}
    >
      <div className="flex w-full flex-col items-center justify-center">
        {lines.map((line) => (
          <span
            key={`${licensePlate}-${line}`}
            className="block max-w-full truncate text-center text-3xl font-black uppercase"
            style={{
              color: palette.textColor,
              lineHeight: 0.9,
              fontFamily: '"Chakra Petch", sans-serif',
              fontWeight: 700,
              letterSpacing: '0.06em',
            }}
          >
            {line}
          </span>
        ))}
      </div>
    </div>
  );
}

type SettingPill = { label: string; tone: string };
const PILL_UNKNOWN: SettingPill = {
  label: 'Unknown',
  tone: 'badge-gray',
};
const PILL_NA: SettingPill = {
  label: 'N/A',
  tone: 'badge-gray',
};
/** A preference the reporting app build did not send (null). */
const PILL_NOT_REPORTED: SettingPill = {
  label: 'Not reported',
  tone: 'badge-gray',
};

function preferencePill(
  value: boolean | null | undefined,
): SettingPill {
  if (value == null) return PILL_NOT_REPORTED;
  return value
    ? { label: 'On', tone: 'badge-green' }
    : { label: 'Off', tone: 'badge-gray' };
}

/** `good` is the state value that is healthy for dispatch; the other definite value is a problem. */
function statePill(
  value: DriverSettingState | null | undefined,
  good: 'enabled' | 'disabled' = 'enabled',
  labels: { on: string; off: string } = {
    on: 'On',
    off: 'Off',
  },
  problemTone = 'badge-red',
): SettingPill {
  if (value === 'notApplicable') return PILL_NA;
  if (value !== 'enabled' && value !== 'disabled')
    return PILL_UNKNOWN;
  const label =
    value === 'enabled' ? labels.on : labels.off;
  return {
    label,
    tone: value === good ? 'badge-green' : problemTone,
  };
}

function oemPill(
  value: DriverOemConfirmation | null | undefined,
): SettingPill {
  if (value === 'userConfirmed')
    return { label: 'Confirmed', tone: 'badge-green' };
  if (value === 'notApplicable') return PILL_NA;
  return { label: 'Not confirmed', tone: 'badge-gray' };
}

function choicePill(
  value: string | null | undefined,
  map: Record<string, SettingPill>,
): SettingPill {
  return (value && map[value]) || PILL_UNKNOWN;
}

const READINESS_LABELS: Record<string, string> = {
  LOCATION_SERVICE_DISABLED: 'Location services off',
  LOCATION_PERMISSION_REQUIRED:
    'Location permission needed',
  LOCATION_PRECISE_REQUIRED: 'Precise location needed',
  LOCATION_BACKGROUND_REQUIRED:
    'Background location needed',
  LOCATION_FIX_UNAVAILABLE: 'No recent GPS fix',
  NOTIFICATIONS_REQUIRED: 'Notifications needed',
  RIDE_OFFER_CHANNEL_REQUIRED: 'Ride-offer channel needed',
  FULL_SCREEN_ACCESS_REQUIRED: 'Full-screen access needed',
};

function readinessPill(
  device: AdminDriverAppSettingsDevice,
): SettingPill {
  if (!device.isFresh)
    return { label: 'Stale report', tone: 'badge-gray' };
  if (device.issueCode === 'ready')
    return { label: 'Ready', tone: 'badge-green' };
  const label = READINESS_LABELS[device.issueCode];
  return label
    ? { label, tone: 'badge-red' }
    : { label: 'Settings unknown', tone: 'badge-gray' };
}

function SettingRow({
  label,
  pill,
}: {
  label: string;
  pill: SettingPill;
}) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5">
        <span className={`badge ${pill.tone}`}>
          {pill.label}
        </span>
      </dd>
    </div>
  );
}

/** Read-only device settings reported by the driver app (GET /api/admin/drivers/{id}/app-settings). */
/** One shared poll of the driver's app settings for both device cards. */
function useDriverAppSettings(
  driverId: string | undefined,
) {
  return useQuery({
    queryKey: adminQueryKeys.drivers.appSettings(driverId),
    queryFn: ({ signal }) =>
      getAdminDriverAppSettings(driverId!, signal),
    enabled: Boolean(driverId),
    refetchInterval: adminPollingTiers.standard,
    refetchIntervalInBackground: false,
    staleTime: adminPollingTiers.standard,
    retry: false,
  });
}

/** Model only: enough to tell reported devices apart (identity lives in the Intelligence card). */
function reportedDeviceName(
  device: AdminDriverAppSettingsDevice,
): string {
  return (
    device.device.model ||
    device.device.manufacturer ||
    'Unknown device'
  );
}

function DriverAppSettingsCard({
  driverId,
}: {
  driverId: string;
}) {
  const query = useDriverAppSettings(driverId);
  const settings =
    query.data?.driverId === driverId
      ? query.data
      : undefined;
  const advisory = settings?.enforcementEnabled === false;

  return (
    <div className="card">
      <h2 className="text-sm font-semibold text-foreground mb-2">
        App & Device Settings
      </h2>
      {query.isPending ? (
        <p
          role="status"
          className="text-xs text-muted-foreground"
        >
          Loading…
        </p>
      ) : query.isError && !settings ? (
        <p
          role="alert"
          className="text-xs font-semibold"
        >
          <button
            type="button"
            className="text-primary-600 underline"
            onClick={() => void query.refetch()}
            aria-label="Retry loading app and device settings"
          >
            Unavailable · Retry
          </button>
        </p>
      ) : (
        <>
          {settings?.account.dailyGoalMwk != null ? (
            <dl className="space-y-2 mb-3">
              <div>
                <dt className="text-xs text-muted-foreground">
                  Daily Goal
                </dt>
                <dd className="text-xs font-semibold text-foreground">
                  {formatMK(settings.account.dailyGoalMwk)}
                </dd>
              </div>
            </dl>
          ) : null}
          {!settings?.devices.length ? (
            <p className="text-xs text-muted-foreground">
              No settings reported by the driver app yet.
            </p>
          ) : (
            settings.devices.map((device, index) => {
              const readiness = readinessPill(device);
              const deviceName = reportedDeviceName(device);
              const preferences = device.preferences;
              return (
                <section
                  key={device.sessionId}
                  aria-label={`Settings reported by ${deviceName}`}
                  className={
                    index > 0
                      ? 'mt-3 border-t border-border pt-3'
                      : ''
                  }
                >
                  <div className="mb-2 flex flex-wrap items-center gap-1">
                    <h3 className="text-xs font-semibold text-foreground">
                      {deviceName}
                    </h3>
                    {device.isCurrent ? (
                      <span className="badge badge-blue">
                        Latest
                      </span>
                    ) : null}
                    <span
                      className={`badge ${readiness.tone}`}
                    >
                      {readiness.label}
                    </span>
                    {advisory &&
                    readiness.tone !== 'badge-green' ? (
                      <span
                        className="badge badge-gray"
                        title="Device readiness is not enforced: issues are advisory and do not block dispatch."
                      >
                        Advisory
                      </span>
                    ) : null}
                  </div>
                  <dl className="space-y-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Last Reported
                      </dt>
                      <dd className="text-xs font-mono text-foreground">
                        {formatDate(device.receivedAtUtc)}
                      </dd>
                    </div>
                  </dl>
                  <dl className="mt-2 grid grid-cols-1 gap-2 xl:grid-cols-2">
                    <SettingRow
                      label="Location Permission"
                      pill={choicePill(
                        device.location?.authorization,
                        {
                          always: {
                            label: 'Always',
                            tone: 'badge-green',
                          },
                          whileInUse: {
                            label: 'While in use',
                            tone: 'badge-yellow',
                          },
                          denied: {
                            label: 'Denied',
                            tone: 'badge-red',
                          },
                          deniedForever: {
                            label: 'Denied',
                            tone: 'badge-red',
                          },
                        },
                      )}
                    />
                    <SettingRow
                      label="Precision"
                      pill={choicePill(
                        device.location?.precision,
                        {
                          precise: {
                            label: 'Precise',
                            tone: 'badge-green',
                          },
                          reduced: {
                            label: 'Approximate',
                            tone: 'badge-red',
                          },
                        },
                      )}
                    />
                    <SettingRow
                      label="Background Location"
                      pill={statePill(
                        device.location?.backgroundGrant,
                        'enabled',
                        {
                          on: 'Allowed',
                          off: 'Not allowed',
                        },
                      )}
                    />
                    <SettingRow
                      label="Tracking"
                      pill={choicePill(
                        device.tracking?.stream,
                        {
                          running: {
                            label: 'Running',
                            tone: 'badge-green',
                          },
                          stopped: {
                            label: 'Stopped',
                            tone: 'badge-red',
                          },
                        },
                      )}
                    />
                    <SettingRow
                      label="Notifications"
                      pill={statePill(
                        device.notifications?.permission,
                      )}
                    />
                    <SettingRow
                      label="Ride-Offer Channel"
                      pill={statePill(
                        device.notifications?.channel,
                      )}
                    />
                    <SettingRow
                      label="Full-Screen Intent"
                      pill={statePill(
                        device.notifications?.fullScreen,
                        'enabled',
                        {
                          on: 'Allowed',
                          off: 'Not allowed',
                        },
                      )}
                    />
                    <SettingRow
                      label="Autostart"
                      pill={oemPill(
                        preferences?.oemAutostart ??
                          device.notifications
                            ?.oemBackground,
                      )}
                    />
                    <SettingRow
                      label="Battery Optimisation"
                      pill={statePill(
                        device.diagnostics
                          ?.ignoringBatteryOptimizations,
                        'enabled',
                        { on: 'Exempt', off: 'Optimised' },
                      )}
                    />
                    <SettingRow
                      label="Background Restriction"
                      pill={statePill(
                        device.diagnostics
                          ?.backgroundRestricted,
                        'disabled',
                        {
                          on: 'Restricted',
                          off: 'Not restricted',
                        },
                      )}
                    />
                    <SettingRow
                      label="Power Save"
                      pill={statePill(
                        device.diagnostics?.powerSaveMode,
                        'disabled',
                        { on: 'On', off: 'Off' },
                        'badge-yellow',
                      )}
                    />
                  </dl>
                  {preferences ? (
                    <dl className="mt-3 grid grid-cols-1 gap-2 border-t border-border pt-3 xl:grid-cols-2">
                      <div className="xl:col-span-2">
                        <dt className="text-xs font-semibold text-foreground">
                          App Preferences
                        </dt>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Theme
                        </dt>
                        <dd className="text-xs text-foreground capitalize">
                          {preferences.themeMode ??
                            'Not reported'}
                        </dd>
                      </div>
                      <SettingRow
                        label="Ride Sound Alerts"
                        pill={preferencePill(
                          preferences.pendingRideSoundAlerts,
                        )}
                      />
                      <SettingRow
                        label="Favourite Riders & Chat"
                        pill={preferencePill(
                          preferences.favoriteRidersAndChat,
                        )}
                      />
                      <SettingRow
                        label="Battery Saver (OEM)"
                        pill={
                          preferences.oemBatterySaver ==
                          null
                            ? PILL_NOT_REPORTED
                            : oemPill(
                                preferences.oemBatterySaver,
                              )
                        }
                      />
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Manual Payouts
                        </dt>
                        <dd className="text-xs text-muted-foreground">
                          {preferences.manualPayouts == null
                            ? 'Not reported'
                            : 'Feature not enabled'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          External Map Apps
                        </dt>
                        <dd className="text-xs text-muted-foreground">
                          {preferences.externalMapClients ==
                          null
                            ? 'Not reported'
                            : 'Feature not enabled'}
                        </dd>
                      </div>
                    </dl>
                  ) : null}
                </section>
              );
            })
          )}
        </>
      )}
    </div>
  );
}

export default function DriverDetailPage() {
  const dialog = useAdminDialog();
  const panelTitleId = useId();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const canTriggerDisbursement =
    isSuperAdmin || hasAdminTier(user, 'admin');

  const driverIds =
    (location.state as { driverIds?: string[] } | null)
      ?.driverIds ?? [];
  const currentIndex = driverIds.indexOf(id ?? '');
  const hasPrev = currentIndex > 0;
  const hasNext =
    currentIndex !== -1 &&
    currentIndex < driverIds.length - 1;

  const navigateToIndex = (index: number) => {
    navigate(`/drivers/${driverIds[index]}`, {
      state: { driverIds },
    });
  };
  const [profilePicture, setProfilePicture] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [showAddVehicle, setShowAddVehicle] =
    useState(false);
  const [hasVehicleDraft, setHasVehicleDraft] =
    useState(false);
  const [showRejectModal, setShowRejectModal] =
    useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [
    rejectionCorrectionCode,
    setRejectionCorrectionCode,
  ] = useState<DriverRegistrationCorrectionCode>('support');
  const [error, setError] = useState('');
  const [isDownloadingReport, setIsDownloadingReport] =
    useState(false);
  const [activityView, setActivityView] = useState<{
    metric: DriverPerformanceMetric;
    period: DriverPerformancePeriod;
  } | null>(null);
  const [showSuspension, setShowSuspension] =
    useState(false);
  const [licensePreviewFailed, setLicensePreviewFailed] =
    useState(false);
  const [showLicensePortal, setShowLicensePortal] =
    useState(false);
  const [
    showDisbursementDialog,
    setShowDisbursementDialog,
  ] = useState(false);
  const [showRestrictDialog, setShowRestrictDialog] =
    useState(false);
  const [showSmsDialog, setShowSmsDialog] = useState(false);
  const [
    showPendingVehiclePanel,
    setShowPendingVehiclePanel,
  ] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(
    null,
  );

  const {
    data: driver,
    isLoading,
    error: loadError,
  } = useQuery({
    queryKey: ['driver', id],
    queryFn: () => getDriver(id!),
    enabled: !!id,
  });

  const cancelledTripsQuery = useQuery({
    queryKey: ['driverPerformance', id, 'all'],
    queryFn: ({ signal }) =>
      getDriverPerformance(id!, 'all', signal),
    enabled: !!id,
    staleTime: 30_000,
  });
  const ranks = cancelledTripsQuery.data?.ranks;

  const { data: driverAppVersionPolicy } = useQuery({
    queryKey: adminQueryKeys.configs.driverAppVersionPolicy,
    queryFn: getDriverAppVersionPolicy,
  });
  const currentDriverAppVersion =
    driverAppVersionPolicy?.currentVersion.trim() || null;

  // Single source for device identity and version (Intelligence card). The app's own
  // readiness report wins when it is newer than the sign-in session metadata, so the
  // page never shows two different versions for the same device.
  const appSettingsQuery = useDriverAppSettings(id);
  const appSettings = appSettingsQuery.data;
  const reportedDevice =
    appSettings && appSettings.driverId === id
      ? appSettings.devices.find(
          (device) => device.isCurrent,
        )
      : undefined;
  const reportedAt = reportedDevice?.receivedAtUtc
    ? Date.parse(reportedDevice.receivedAtUtc)
    : Number.NaN;
  const signInSeenAt = driver?.lastSeenAt
    ? Date.parse(driver.lastSeenAt)
    : Number.NaN;
  const useReportedIdentity =
    Boolean(reportedDevice) &&
    Number.isFinite(reportedAt) &&
    (!Number.isFinite(signInSeenAt) ||
      reportedAt > signInSeenAt);
  const deviceIdentity =
    useReportedIdentity && reportedDevice
      ? {
          appVersion: reportedDevice.appVersion,
          buildNumber: reportedDevice.buildNumber,
          platform:
            reportedDevice.device.platform ??
            driver?.platform,
          deviceModel:
            reportedDevice.device.model ??
            driver?.deviceModel,
          operatingSystem:
            [
              reportedDevice.device.platform === 'ios'
                ? 'iOS'
                : reportedDevice.device.platform ===
                    'android'
                  ? 'Android'
                  : reportedDevice.device.platform,
              reportedDevice.device.osVersion,
            ]
              .filter(Boolean)
              .join(' ') || driver?.operatingSystem,
          asOf: reportedDevice.receivedAtUtc,
        }
      : {
          appVersion: driver?.appVersion,
          buildNumber: null,
          platform: driver?.platform,
          deviceModel: driver?.deviceModel,
          operatingSystem: driver?.operatingSystem,
          asOf: null,
        };

  // Same approval rule as the vehicle approvals page.
  const canApproveVehicleRequests =
    isSuperAdmin ||
    hasAdminTier(user, 'fleet_manager') ||
    user?.approvalPrivileges?.canApproveVehicleRequests ===
      true;
  // Shares the approvals page cache; newest-first.
  const { data: vehicleRequests } = useQuery({
    queryKey:
      adminQueryKeys.vehicles.requestsByScope('all'),
    queryFn: () => getVehicleRequests(),
    enabled: !!id && canApproveVehicleRequests,
    staleTime: 30_000,
  });
  const pendingVehicleRequest = vehicleRequests?.find(
    (request) =>
      request.driverId === id &&
      request.status === 'pending',
  );

  const approvePendingVehicleMutation = useMutation({
    mutationFn: (requestId: string) =>
      reviewVehicleRequest(requestId, { approved: true }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['driver', id],
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.vehicles.requests,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setShowPendingVehiclePanel(false);
      setError('');
      setToastMsg(
        'Pending vehicle request approved. Vehicle details and uploaded documents were applied.',
      );
    },
  });

  useEffect(() => {
    setLicensePreviewFailed(false);
    setShowLicensePortal(false);
  }, [driver?.licenseUrl]);

  useEffect(() => {
    if (!id) return;
    setHasVehicleDraft(Boolean(readAddVehicleDraft(id)));
  }, [id, showAddVehicle]);

  const [editForm, setEditForm] =
    useState<UpdateDriverRequest>({});

  const updateMutation = useMutation({
    mutationFn: (data: UpdateDriverRequest) =>
      updateDriver(id!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['driver', id],
      });
      setIsEditing(false);
      setError('');
    },
    onError: (err: Error) => setError(err.message),
  });

  const corporateEnrollmentMutation = useMutation({
    mutationFn: (isCorporateDriver: boolean) =>
      updateDriver(id!, { isCorporateDriver }),
    onSuccess: (updatedDriver, isCorporateDriver) => {
      queryClient.setQueryData(
        ['driver', id],
        updatedDriver,
      );
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporate.requests,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setError('');
      setToastMsg(
        isCorporateDriver
          ? 'Corporate enrolment enabled. The driver can now receive eligible corporate ride requests.'
          : 'Corporate enrolment disabled. The driver has been removed from corporate ride eligibility.',
      );
    },
    onError: (err: Error) => setError(err.message),
  });

  const sendOfflineMutation = useMutation({
    mutationFn: () => sendDriverOffline(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['driver', id],
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      setError('');
      setToastMsg('Driver sent Offline.');
    },
    onError: () =>
      setError(
        'Could not send the driver offline. Check whether they have an active ride and try again.',
      ),
  });

  const activateMutation = useMutation({
    mutationFn: () => activateDriver(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['driver', id],
      });
    },
  });

  const approveMutation = useMutation({
    mutationFn: () => approveDriver(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['driver', id],
      });
      queryClient.invalidateQueries({
        queryKey: ['pendingDrivers'],
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setError('');
    },
    onError: (err: Error) => setError(err.message),
  });

  const reverseRejectionMutation = useMutation({
    mutationFn: () => reverseDriverRejection(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['driver', id],
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.pending,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setError('');
      setToastMsg(
        'Driver is pending review again. Registration fee and ledger records were preserved.',
      );
    },
    onError: (error: Error) => setError(error.message),
  });

  const rejectMutation = useMutation({
    mutationFn: (reason: string) =>
      rejectDriver(id!, reason, rejectionCorrectionCode),
    onSuccess: (updatedDriver) => {
      queryClient.invalidateQueries({
        queryKey: ['driver', id],
      });
      queryClient.invalidateQueries({
        queryKey: ['pendingDrivers'],
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setShowRejectModal(false);
      setRejectReason('');
      setRejectionCorrectionCode('support');
      setError('');
      setToastMsg(
        updatedDriver.registrationFeeSettlementMode ===
          'ledger_deferred'
          ? 'Driver rejected. The existing ledger owing remains and no refund was created.'
          : updatedDriver.registrationFeeStatus !==
                'paid' &&
              updatedDriver.registrationFeeRefundStatus ===
                'not_required'
            ? 'Driver rejected. No paid registration fee required a refund.'
            : `Driver rejected. Registration fee refund status: ${(updatedDriver.registrationFeeRefundStatus ?? 'action pending').replace(/_/g, ' ')}.`,
      );
    },
    onError: (err: Error) => setError(err.message),
  });

  const handleReject = () => {
    if (!rejectReason.trim()) {
      setError('Please provide a reason for rejection');
      return;
    }
    rejectMutation.mutate(rejectReason);
  };

  const startEditing = () => {
    setEditForm({
      email: driver?.email,
      phone: driver?.phone || '',
      firstName: driver?.firstName,
      lastName: driver?.lastName,
      licenseNumber: driver?.licenseNumber,
      licenseExpiry: driver?.licenseExpiry
        ? new Date(driver.licenseExpiry)
            .toISOString()
            .split('T')[0]
        : '',
      isCorporateDriver: Boolean(driver?.isCorporateDriver),
    });
    setIsEditing(true);
  };

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate(editForm);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (loadError || !driver) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold text-foreground">
          Driver not found
        </h2>
        <Link
          to="/drivers"
          className="text-primary-600 hover:text-primary-800 mt-2 inline-block"
        >
          ← Back to drivers
        </Link>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    const badges: Record<string, string> = {
      online: 'badge-green',
      offline: 'badge-yellow',
      busy: 'badge-yellow',
      on_trip: 'badge-blue',
    };
    return badges[status] || 'badge-gray';
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      online: 'Online',
      offline: 'Offline',
      busy: 'Busy',
      on_trip: 'On Trip',
    };
    return (
      labels[status] ||
      status.charAt(0).toUpperCase() + status.slice(1)
    );
  };

  const getApprovalBadge = (status: string) => {
    const badges: Record<
      string,
      { class: string; label: string }
    > = {
      pending_approval: {
        class: 'badge-yellow',
        label: 'Pending Approval',
      },
      approved: { class: 'badge-green', label: 'Approved' },
      rejected: { class: 'badge-red', label: 'Rejected' },
      suspended: { class: 'badge-red', label: 'Suspended' },
    };
    return (
      badges[status] || {
        class: 'badge-gray',
        label: status,
      }
    );
  };

  const isRegistrationFeePaid =
    driver.registrationFeeStatus === 'paid';
  const activeCorporatePreferences = (
    driver.corporatePreferences ?? []
  ).filter(
    (preference) =>
      preference.status.toLowerCase() === 'approved',
  );
  const disbursementIneligibility = !isDriverOwed(
    driver.currentNetBalance,
  )
    ? 'This driver is not currently owed money.'
    : driver.matureAvailableBalance <= 0
      ? 'No mature balance is currently available.'
      : !driver.defaultPayoutMethodMasked
        ? 'A verified default payout method is required.'
        : driver.disbursementHoldUntil
          ? 'An active disbursement hold is applied.'
          : driver.pendingDisbursementAmount > 0
            ? 'A payout is already pending.'
            : null;
  const disbursementCandidate: DriverFinancialPositionCandidate =
    {
      driverId: driver.id,
      driverName: driver.fullName,
      email: driver.email,
      phone: driver.phone,
      currentNetBalance: driver.currentNetBalance,
      matureAvailableBalance: driver.matureAvailableBalance,
      pendingReservedAmount:
        driver.pendingDisbursementAmount,
      position: isDriverOwed(driver.currentNetBalance)
        ? 'owed'
        : isDriverOwing(driver.currentNetBalance)
          ? 'owing'
          : 'settled',
      eligibleForDisbursement:
        disbursementIneligibility == null,
      ineligibilityReason: disbursementIneligibility,
      payoutMethodType: driver.defaultPayoutMethodType,
      payoutMethodMasked: driver.defaultPayoutMethodMasked,
      disbursementHoldUntil: driver.disbursementHoldUntil,
    };

  return (
    <div className="mx-auto">
      {/* Multi-driver navigation bar */}
      {driverIds.length > 1 && (
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-xs dark:bg-blue-950/30">
          <button
            onClick={() =>
              navigateToIndex(currentIndex - 1)
            }
            disabled={!hasPrev}
            className="rounded p-1 text-blue-700 hover:bg-blue-100 disabled:opacity-30 dark:text-blue-300 dark:hover:bg-blue-900"
            aria-label="Previous driver"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
          </button>
          <span className="flex-1 text-center text-blue-700 dark:text-blue-300">
            Driver {currentIndex + 1} of {driverIds.length}
          </span>
          <button
            onClick={() =>
              navigateToIndex(currentIndex + 1)
            }
            disabled={!hasNext}
            className="rounded p-1 text-blue-700 hover:bg-blue-100 disabled:opacity-30 dark:text-blue-300 dark:hover:bg-blue-900"
            aria-label="Next driver"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        </div>
      )}
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          {/* Back Button */}
          {/* <Link to="/drivers" className="text-foreground hover:text-muted-foreground">
            <svg className="w-8 h-8" fill="none" stroke="currentC olor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link> */}
          {/* Name, Picture, Pills */}
          <div className="flex items-center gap-2">
            {driver.profilePictureUrl ? (
              <button
                type="button"
                className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full"
                onClick={() =>
                  setProfilePicture({
                    url: driver.profilePictureUrl!,
                    name: driver.fullName,
                  })
                }
                aria-label={`View ${driver.fullName}'s profile picture`}
              >
                <img
                  src={driver.profilePictureUrl}
                  alt=""
                  className="h-16 w-16 rounded-full object-cover"
                />
              </button>
            ) : (
              <Link
                to={`/drivers/${driver.id}`}
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
                aria-label={`View ${driver.fullName}`}
              >
                <span className="text-xs font-semibold text-muted-foreground hover:underline">
                  {driver.fullName
                    .split(' ')
                    .map((part) => part[0])
                    .join('')}
                </span>
              </Link>
            )}
            <div>
              <PageHeader
                title={driver.fullName}
                subtitle="Driver profile, verification status, and operational controls."
              />
              {/* Status and Approval Pills */}
              <div className="flex flex-wrap items-center gap-2 mt-1">
                {ranks?.overallPercentile != null && (
                  <span
                    className={statusPill(
                      ranks.overallPercentile,
                    )}
                  >
                    {percentile({
                      percentile: ranks.overallPercentile,
                      cohortSize: ranks.cohortSize,
                    })}
                  </span>
                )}
                <span
                  className={`badge ${getStatusBadge(driver.status)}`}
                >
                  {getStatusLabel(driver.status)}
                </span>
                <span
                  className={`badge ${getApprovalBadge(driver.approvalStatus).class}`}
                >
                  {
                    getApprovalBadge(driver.approvalStatus)
                      .label
                  }
                </span>
                <span
                  className={`badge ${isRegistrationFeePaid ? 'badge-green' : 'badge-yellow'}`}
                >
                  {isRegistrationFeePaid
                    ? 'Fee Paid'
                    : 'Fee Unpaid'}
                </span>
                {!driver.isActive && (
                  <span className="badge badge-red">
                    Inactive
                  </span>
                )}
                <span
                  className={`badge ${activeCorporatePreferences.length > 0 ? 'badge-blue' : 'badge-gray'}`}
                >
                  {activeCorporatePreferences.length > 0
                    ? `Preferred by ${activeCorporatePreferences.length} corporate${activeCorporatePreferences.length === 1 ? '' : 's'}`
                    : 'No Corporate Priority'}
                </span>
                {/* App version pill */}
                {(() => {
                  const isOutdated = currentDriverAppVersion
                    ? isDriverVersionOutdated(
                        driver.appVersion,
                        currentDriverAppVersion,
                      )
                    : null;
                  return (
                    <span
                      className={`badge font-mono ${isOutdated === null ? 'badge-gray' : isOutdated ? 'badge-red' : 'badge-green'}`}
                    >
                      App{' '}
                      {formatAppVersion(driver.appVersion)}{' '}
                      {isOutdated === null
                        ? '(Policy unavailable)'
                        : isOutdated
                          ? `(Outdated < v${currentDriverAppVersion})`
                          : '(Current)'}
                    </span>
                  );
                })()}
                {/* Restriction pill */}
                {driver.isAccessRestricted && (
                  <span
                    className="badge badge-red flex items-center gap-1 font-semibold"
                    title={
                      driver.restrictionReason ||
                      'Access Restricted'
                    }
                  >
                    Restricted Access
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canTriggerDisbursement ? (
            <button
              type="button"
              className="btn-blue"
              onClick={() =>
                setShowDisbursementDialog(true)
              }
            >
              Trigger Disbursement
            </button>
          ) : null}
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              navigate(
                `/drivers/${encodeURIComponent(driver.id)}/live-tracking`,
              )
            }
          >
            View Live Map
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setActivityView({
                metric: 'activity',
                period: 'all',
              });
            }}
          >
            View Activity
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={!id || isDownloadingReport}
            onClick={async () => {
              if (!id) return;
              try {
                setIsDownloadingReport(true);
                await downloadDriverReportPdf(
                  id,
                  driver.fullName,
                );
              } finally {
                setIsDownloadingReport(false);
              }
            }}
          >
            {isDownloadingReport
              ? 'Downloading…'
              : 'Download PDF'}
          </button>
          {driver.approvalStatus === 'approved' &&
            !isEditing && (
              <button
                onClick={startEditing}
                className="btn-secondary"
              >
                Edit
              </button>
            )}

          {driver.approvalStatus === 'rejected' &&
            (isSuperAdmin ||
              user?.approvalPrivileges
                ?.canApproveDriverRequests) && (
              <button
                className="btn-secondary"
                disabled={
                  reverseRejectionMutation.isPending
                }
                onClick={async () => {
                  if (
                    await dialog.confirm(
                      `Return ${driver.fullName} to pending review? Their fee, refund status and ledger owing will be preserved. Approval remains a separate action.`,
                    )
                  ) {
                    reverseRejectionMutation.mutate();
                  }
                }}
              >
                Reverse rejection
              </button>
            )}

          {/* Approval actions for pending drivers */}
          {driver.approvalStatus === 'pending_approval' && (
            <>
              {isSuperAdmin ? (
                <>
                  <button
                    onClick={() => {
                      navigate('/pending-drivers', {
                        state: { addToBatch: driver.id },
                      });
                    }}
                    className="btn-secondary"
                  >
                    Add to Schedule Batch
                  </button>
                  <button
                    onClick={() => {
                      if (!isRegistrationFeePaid) {
                        setError(
                          'Registration fee must be paid before approval.',
                        );
                        return;
                      }

                      if (
                        confirm(
                          'Approve this driver? They will be able to log in and accept rides.',
                        )
                      ) {
                        approveMutation.mutate();
                      }
                    }}
                    className="btn-green"
                    disabled={
                      approveMutation.isPending ||
                      !isRegistrationFeePaid
                    }
                  >
                    {approveMutation.isPending
                      ? 'Approving...'
                      : 'Approve'}
                  </button>
                  <button
                    onClick={() => setShowRejectModal(true)}
                    className="btn-danger"
                    disabled={rejectMutation.isPending}
                  >
                    Reject
                  </button>
                </>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Super admin approval required
                </span>
              )}
            </>
          )}

          {/* {driver.approvalStatus === 'approved' &&
          driver.isActive &&
          isSuperAdmin ? (
            <button
              onClick={async () => {
                if (
                  await dialog.confirm(
                    'Send this driver offline? Their account remains active and the selected presence policy controls when they can return online.',
                  )
                ) {
                  sendOfflineMutation.mutate();
                }
              }}
              className="btn-danger"
              disabled={sendOfflineMutation.isPending}
            >
              {sendOfflineMutation.isPending
                ? 'Sending Offline…'
                : 'Send Offline'}
            </button>
          ) : driver.approvalStatus === 'approved' &&
            !driver.isActive &&
            isSuperAdmin ? (
            <button
              onClick={() => activateMutation.mutate()}
              className="btn-green"
              disabled={activateMutation.isPending}
            >
              Activate
            </button>
          ) : null} */}

          <RowActionsMenu
            items={[
              {
                label: sendOfflineMutation.isPending
                  ? 'Sending Offline…'
                  : 'Send Offline',
                onSelect: async () => {
                  if (
                    await dialog.confirm(
                      'Send this driver offline? Their account remains active and the selected presence policy controls when they can return online.',
                    )
                  ) {
                    sendOfflineMutation.mutate();
                  }
                },
              },
              {
                label: 'Temporarily Suspend',
                onSelect: () => setShowSuspension(true),
                disabled: Boolean(
                  driver.suspendedUntil &&
                  new Date(
                    driver.suspendedUntil,
                  ).getTime() > Date.now(),
                ),
              },
              {
                label: 'Activate/Deactivate',
                onSelect: () => activateMutation.mutate(),
                disabled: activateMutation.isPending,
              },
            ]}
          />
        </div>
      </div>

      {activityView && (
        <DriverActivityDrawer
          key={`${driver.id}-${activityView.metric}-${activityView.period}`}
          driverId={driver.id}
          driverName={driver.fullName}
          profilePictureUrl={driver.profilePictureUrl}
          metric={activityView.metric}
          period={activityView.period}
          onClose={() => setActivityView(null)}
        />
      )}
      {showSuspension && (
        <SuspendDriverDialog
          driverId={driver.id}
          driverName={driver.fullName}
          onClose={() => setShowSuspension(false)}
        />
      )}

      {/* Reject Modal */}
      {showRejectModal && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-2'}
          onClose={() => setShowRejectModal(false)}
          size="md"
        >
          <div
            className="w-full space-y-4 overflow-y-auto border border-border bg-card p-5 text-card-foreground min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id={panelTitleId + '-2'}
              className="text-sm font-semibold text-foreground mb-2"
            >
              Reject Driver Registration
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              Choose the correction portal and explain what
              the driver must fix. The financial outcome
              below is applied immediately.
            </p>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Correction required
              </label>
              <DataSelector
                ariaLabel="Registration correction required"
                className="w-full"
                value={rejectionCorrectionCode}
                onChange={(value) =>
                  setRejectionCorrectionCode(
                    value as DriverRegistrationCorrectionCode,
                  )
                }
                options={registrationCorrectionOptions}
              />
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
              <p className="font-semibold text-foreground">
                Registration fee outcome
              </p>
              {driver.registrationFeeStatus !== 'paid' ? (
                <p className="mt-1 text-muted-foreground">
                  No fee was paid, so no refund or ledger
                  change will be created.
                </p>
              ) : driver.registrationFeeSettlementMode ===
                'ledger_deferred' ? (
                <p className="mt-1 text-muted-foreground">
                  The fee remains a single owing ledger
                  balance. No refund or replacement fee is
                  required.
                </p>
              ) : (
                <p className="mt-1 text-red-700">
                  MWK{' '}
                  {(
                    driver.registrationFeeAmountMwk ?? 0
                  ).toLocaleString()}{' '}
                  will be disbursed to the original payer
                  phone, with the verified driver phone as
                  fallback. The driver must pay again after
                  correcting and resubmitting.
                </p>
              )}
            </div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Reason sent to driver
            </label>
            <TextAreaControl
              value={rejectReason}
              onChange={(e) =>
                setRejectReason(e.target.value)
              }
              className="input w-full h-32 resize-none"
              placeholder="Enter rejection reason..."
            />
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectReason('');
                  setRejectionCorrectionCode('support');
                }}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                className="btn-danger"
                disabled={
                  rejectMutation.isPending ||
                  !rejectReason.trim()
                }
              >
                {rejectMutation.isPending
                  ? 'Rejecting...'
                  : 'Reject Driver'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-xs text-red-600">{error}</p>
        </div>
      )}

      {/* Driver Info */}
      <DriverPerformanceCards
        key={driver.id}
        driverId={driver.id}
        onMetricClick={(metric, period) =>
          setActivityView({ metric, period })
        }
      />
      <div className="grid grid-cols-2 md:grid-cols-3 gap-0 mb-4 -mx-5 border-t border-border">
        {/* Personal Info */}
        <div className="card">
          <h2 className="text-sm font-semibold text-foreground mb-2">
            Personal Information
          </h2>
          {isEditing ? (
            <form
              onSubmit={handleUpdate}
              className="space-y-4"
            >
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    First Name
                  </label>
                  <InputControl
                    type="text"
                    value={editForm.firstName || ''}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        firstName: e.target.value,
                      })
                    }
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Last Name
                  </label>
                  <InputControl
                    type="text"
                    value={editForm.lastName || ''}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        lastName: e.target.value,
                      })
                    }
                    className="input"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Email
                </label>
                <InputControl
                  type="email"
                  value={editForm.email || ''}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      email: e.target.value,
                    })
                  }
                  className="input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Phone
                </label>
                <PhoneInputControl
                  aria-label="Phone number"
                  value={editForm.phone || ''}
                  onChange={(phone) =>
                    setEditForm({ ...editForm, phone })
                  }
                  className="input"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 p-3 rounded-lg border border-border bg-gray-50">
                  <InputControl
                    type="checkbox"
                    checked={Boolean(
                      editForm.isCorporateDriver,
                    )}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        isCorporateDriver: e.target.checked,
                      })
                    }
                    className="h-4 w-4"
                  />
                  <div>
                    <div className="text-xs font-medium text-foreground">
                      Corporate driver
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Receives corporate ride requests
                    </div>
                  </div>
                </label>
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={updateMutation.isPending}
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <dl className="space-y-2">
              <div>
                <dt className="text-xs text-muted-foreground">
                  Email
                </dt>
                <dd className="text-xs text-foreground">
                  {driver.email}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Phone
                </dt>
                <dd className="text-xs text-foreground">
                  {driver.phone || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  National ID / Passport
                </dt>
                <dd className="text-xs text-foreground font-mono">
                  {driver.nationalId || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  KYC Status
                </dt>
                <dd>
                  <span
                    className={`badge ${driver.kycStatus === 'verified' ? 'badge-green' : driver.kycStatus === 'rejected' ? 'badge-red' : 'badge-yellow'}`}
                  >
                    {driver.kycStatus
                      .charAt(0)
                      .toUpperCase() +
                      driver.kycStatus.slice(1)}
                  </span>
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted-foreground">
                  Registration Fee
                </dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <span
                    className={`badge ${isRegistrationFeePaid ? 'badge-green' : 'badge-yellow'}`}
                  >
                    {isRegistrationFeePaid
                      ? 'Paid'
                      : 'Unpaid'}
                  </span>
                  {driver.registrationFeeAmountMwk !=
                    null && (
                    <span className="text-xs font-mono text-foreground">
                      MWK{' '}
                      {driver.registrationFeeAmountMwk.toLocaleString()}
                    </span>
                  )}
                  {driver.registrationFeePaidAt && (
                    <span className="text-xs text-muted-foreground">
                      {formatDate(
                        driver.registrationFeePaidAt,
                      )}
                    </span>
                  )}
                  {driver.registrationFeeSettlementMode && (
                    <span className="badge badge-gray">
                      {toTitleCase(
                        driver.registrationFeeSettlementMode.replace(
                          /_/g,
                          ' ',
                        ),
                      )}
                    </span>
                  )}
                  {driver.registrationFeeRefundStatus &&
                    driver.registrationFeeRefundStatus !==
                      'not_required' && (
                      <span
                        className={`badge ${driver.registrationFeeRefundStatus === 'succeeded' ? 'badge-green' : driver.registrationFeeRefundStatus === 'failed' ? 'badge-red' : 'badge-yellow'}`}
                      >
                        Refund{' '}
                        {driver.registrationFeeRefundStatus.replace(
                          /_/g,
                          ' ',
                        )}
                      </span>
                    )}
                  {driver.registrationFeeRefundMaskedDestination && (
                    <span className="text-xs text-muted-foreground">
                      Destination{' '}
                      {
                        driver.registrationFeeRefundMaskedDestination
                      }
                    </span>
                  )}
                  {driver.registrationFeeNotes && (
                    <span className="w-full text-xs text-muted-foreground">
                      *{driver.registrationFeeNotes}
                    </span>
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted-foreground">
                  Corporate Driver
                </dt>
                <dd>
                  <span
                    className={`badge ${driver.isCorporateDriver ? 'badge-blue' : 'badge-gray'}`}
                  >
                    {driver.isCorporateDriver
                      ? 'Yes'
                      : 'No'}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Corporate favourites
                </dt>
                <dd className="mt-1 space-y-2">
                  {activeCorporatePreferences.length ===
                  0 ? (
                    <span className="text-xs text-muted-foreground">
                      Not currently favourited by a
                      corporate account.
                    </span>
                  ) : (
                    activeCorporatePreferences.map(
                      (preference) => (
                        <div
                          key={preference.companyId}
                          className="p-2 text-xs rounded-lg border border-blue-600 bg-blue-50/20 text-blue-600"
                        >
                          <div className="font-semibold">
                            {preference.companyName}
                          </div>
                          <div className="mt-0.5 text-blue-600">
                            Added{' '}
                            {formatDate(preference.addedAt)}
                          </div>
                        </div>
                      ),
                    )
                  )}
                </dd>
              </div>
            </dl>
          )}
        </div>

        {/* License Info */}
        <div className="card">
          <h2 className="text-sm font-semibold text-foreground mb-2">
            License Information
          </h2>
          {isEditing ? (
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-muted-foreground mb-1">
                  Driver ID
                </span>
                <span className="block text-xs text-foreground font-mono select-all break-all bg-muted/40 p-2 rounded border border-border">
                  {driver.id}
                </span>
              </div>
              <div>
                <span className="block text-xs font-medium text-muted-foreground mb-1">
                  User ID
                </span>
                <span className="block text-xs text-foreground font-mono select-all break-all bg-muted/40 p-2 rounded border border-border">
                  {driver.userId}
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  License Number
                </label>
                <InputControl
                  type="text"
                  value={editForm.licenseNumber || ''}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      licenseNumber: e.target.value,
                    })
                  }
                  className="input"
                />
              </div>
              <DateInputField
                label="License Expiry"
                value={editForm.licenseExpiry || ''}
                onChange={(value) =>
                  setEditForm({
                    ...editForm,
                    licenseExpiry: value,
                  })
                }
                inputClassName="input"
              />
            </div>
          ) : (
            <dl className="space-y-2">
              <div>
                <dt className="text-xs text-muted-foreground">
                  Driver ID
                </dt>
                <dd className="text-xs text-foreground font-mono select-all break-all">
                  {driver.id}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  User ID
                </dt>
                <dd className="text-xs text-foreground font-mono select-all break-all">
                  {driver.userId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  License Number
                </dt>
                <dd className="text-xs text-foreground font-mono">
                  {driver.licenseNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  License Expiry
                </dt>
                <dd className="text-xs text-foreground">
                  {formatDate(driver.licenseExpiry)}
                  {new Date(driver.licenseExpiry) <
                    new Date(
                      Date.now() + 30 * 24 * 60 * 60 * 1000,
                    ) && (
                    <span className="badge badge-yellow ml-2">
                      Expiring Soon
                    </span>
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted-foreground">
                  License Document
                </dt>
                <dd className="text-foreground">
                  {driver.licenseUrl ? (
                    <div className="space-y-2 pt-1">
                      <DocumentPreview
                        src={driver.licenseUrl}
                        alt="Driver license"
                        previewFailed={licensePreviewFailed}
                        onError={() =>
                          setLicensePreviewFailed(true)
                        }
                        frameClassName="w-full border"
                        aspectClassName="aspect-[16/10]"
                        imageClassName="h-full w-full object-cover object-top"
                      />
                      <div className="flex justify-end pt-0">
                        <button
                          type="button"
                          onClick={() =>
                            setShowLicensePortal(true)
                          }
                          className="text-xs text-primary-600 hover:text-primary-800 underline"
                          aria-haspopup="dialog"
                        >
                          View Driver&apos;s License
                        </button>
                      </div>
                    </div>
                  ) : driver.hasLicenseOnFile ? (
                    <span className="text-muted-foreground">
                      License on file
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      No license uploaded
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          )}
        </div>

        {/* Performance Info */}
        <div className="card">
          <h2 className="text-sm font-semibold text-foreground mb-2">
            Performance
          </h2>
          <dl className="space-y-2">
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Rating
              </dt>
              <dd className="flex items-center gap-1">
                <EcorideStarIcon
                  className="text-yellow-400"
                  sx={{ fontSize: 16 }}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold">
                  {driver.rating.toFixed(2)}
                </span>
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Total Completed Trips
              </dt>
              <dd className="text-xs font-semibold">
                {driver.totalTrips}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Total Cancelled Trips
              </dt>
              <dd
                className="text-xs font-semibold"
                aria-live="polite"
              >
                {cancelledTripsQuery.isError ? (
                  <button
                    type="button"
                    className="text-primary-600 underline"
                    onClick={() =>
                      void cancelledTripsQuery.refetch()
                    }
                    aria-label="Retry loading total cancelled trips"
                  >
                    Unavailable · Retry
                  </button>
                ) : cancelledTripsQuery.data ? (
                  cancelledTripsQuery.data.relevantCancelledTrips.toLocaleString(
                    'en-US',
                  )
                ) : (
                  'Loading…'
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Total Earnings
              </dt>
              <dd
                className={`text-xs font-semibold ${(driver.totalEarnings ?? 0) > 0 ? 'text-emerald-600' : (driver.totalEarnings ?? 0) > 0 ? 'text-orange-600' : 'text-foreground'}`}
              >
                MWK{' '}
                {driver.totalEarnings.toLocaleString(
                  'en-US',
                  {
                    minimumFractionDigits: 2,
                  },
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Current Net Position
              </dt>
              <dd
                className={`text-xs font-semibold ${(driver.currentNetBalance ?? 0) > 0 ? 'text-emerald-600' : (driver.currentNetBalance ?? 0) > 0 ? 'text-orange-600' : 'text-foreground'}`}
              >
                MWK{' '}
                {Math.abs(
                  driver.currentNetBalance ?? 0,
                ).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                })}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Mature Available
              </dt>
              <dd
                className={`text-xs font-semibold ${(driver.matureAvailableBalance ?? 0) > 0 ? 'text-emerald-600' : (driver.matureAvailableBalance ?? 0) > 0 ? 'text-orange-600' : 'text-foreground'}`}
              >
                MWK{' '}
                {(
                  driver.matureAvailableBalance ?? 0
                ).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                })}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Pending Payout
              </dt>
              <dd
                className={`text-xs font-semibold ${(driver.pendingDisbursementAmount ?? 0) > 0 ? 'text-emerald-600' : (driver.pendingDisbursementAmount ?? 0) > 0 ? 'text-orange-600' : 'text-foreground'}`}
              >
                MWK{' '}
                {(
                  driver.pendingDisbursementAmount ?? 0
                ).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                })}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Lifetime Disbursed
              </dt>
              <dd
                className={`text-xs font-semibold ${(driver.lifetimeDisbursedAmount ?? 0) > 0 ? 'text-emerald-600' : (driver.lifetimeDisbursedAmount ?? 0) > 0 ? 'text-orange-600' : 'text-foreground'}`}
              >
                MWK{' '}
                {(
                  driver.lifetimeDisbursedAmount ?? 0
                ).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                })}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Default Payout Method
              </dt>
              <dd className="text-xs font-semibold capitalize">
                {driver.defaultPayoutMethodMasked ? (
                  <>
                    {(
                      driver.defaultPayoutMethodType ?? ''
                    ).replace(/_/g, ' ')}{' '}
                    <PayoutAccountNumber
                      target={{
                        kind: 'driver',
                        id: driver.id,
                      }}
                      masked={
                        driver.defaultPayoutMethodMasked
                      }
                    />
                  </>
                ) : (
                  'Method required'
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Financial Status
              </dt>
              <dd className="text-xs font-semibold capitalize">
                {(
                  driver.financialPositionStatus ??
                  'settled'
                ).replace(/_/g, ' ')}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Kilometres Driven
              </dt>
              <dd className="text-xs font-semibold">
                {(driver.totalKilometres ?? 0).toFixed(1)}{' '}
                km
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-xs text-muted-foreground">
                Hours Driven
              </dt>
              <dd className="text-xs font-semibold">
                {(driver.totalHours ?? 0).toFixed(1)} hrs
              </dd>
            </div>
          </dl>
        </div>

        {/* App Version & Device Intelligence */}
        <div className="card">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-foreground">
              App Version & Device Intelligence
            </h2>
          </div>
          {deviceIdentity.asOf ? (
            <p className="mb-2 text-xs text-muted-foreground">
              Reported by the driver app as of{' '}
              {formatDate(deviceIdentity.asOf)}
            </p>
          ) : null}
          <dl className="space-y-2">
            <div>
              <dt className="text-xs text-muted-foreground">
                Installed Driver App Version
              </dt>
              <dd className="text-xs font-mono font-semibold text-foreground">
                {formatAppVersion(
                  deviceIdentity.appVersion,
                )}
                {deviceIdentity.buildNumber
                  ? ` (build ${deviceIdentity.buildNumber})`
                  : ''}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                Reference Current Version
              </dt>
              <dd className="text-xs font-mono font-semibold text-foreground">
                {currentDriverAppVersion
                  ? formatAppVersion(
                      currentDriverAppVersion,
                    )
                  : 'Policy unavailable'}
              </dd>
              <span className="mt-1 badge badge-blue">
                {(deviceIdentity.platform || 'Android')
                  .toLowerCase()
                  .includes('ios')
                  ? 'iOS Platform'
                  : 'Android Platform'}
              </span>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                Version Compliance Status
              </dt>
              <dd className="mt-1">
                {!currentDriverAppVersion ? (
                  <span className="badge badge-gray">
                    Policy unavailable
                  </span>
                ) : isDriverVersionOutdated(
                    deviceIdentity.appVersion,
                    currentDriverAppVersion,
                  ) ? (
                  <span className="badge badge-red">
                    Outdated &lt; v{currentDriverAppVersion}
                  </span>
                ) : (
                  <span className="badge badge-green">
                    Up to Date
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                Device Hardware / Model
              </dt>
              <dd className="text-xs text-foreground font-medium">
                {deviceIdentity.deviceModel || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                Operating System
              </dt>
              <dd className="text-xs text-foreground font-medium">
                {deviceIdentity.operatingSystem || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                App Download Link (
                {deviceIdentity.platform || 'Android'})
              </dt>
              <dd className="break-all text-xs underline">
                <a
                  href={getAppDownloadUrlForPlatform(
                    deviceIdentity.platform,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  {getAppDownloadUrlForPlatform(
                    deviceIdentity.platform,
                  )}
                </a>
              </dd>
            </div>
          </dl>
          <div className="pt-3 flex gap-2">
            <button
              type="button"
              className="btn-secondary w-auto text-xs"
              onClick={() => setShowSmsDialog(true)}
            >
              Send App Update Enforcement SMS
            </button>
          </div>
        </div>

        {/* App & Device Settings (driver app reports) */}
        <DriverAppSettingsCard driverId={driver.id} />

        {/* License Info */}

        {/* Stats */}

        {/* Timestamps */}
        <div
          className={`card ${driver.isAccessRestricted ? 'border-red-500 bg-red-50/30' : 'border-emerald-500'}`}
        >
          <h2 className="text-sm font-semibold text-foreground mb-2">
            Account
          </h2>
          <dl className="space-y-2">
            <div>
              <dt className="text-xs text-muted-foreground">
                Registered (SAST)
              </dt>
              <dd className="text-xs font-mono font-medium text-foreground">
                {formatDate(driver.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                Registration origin
              </dt>
              <dd className="text-xs break-all text-foreground">
                {formatRegistrationOrigin(driver)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                Last Updated
              </dt>
              <dd className="text-xs font-mono text-foreground">
                {formatDate(driver.updatedAt)}
              </dd>
            </div>
            {driver.approvalStatus === 'approved' &&
              driver.approvedAt && (
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Approved At
                  </dt>
                  <dd className="text-xs font-mono text-foreground">
                    {formatDate(driver.approvedAt)}
                  </dd>
                </div>
              )}
            {driver.approvalStatus === 'rejected' &&
              driver.rejectedAt && (
                <>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Rejected At
                    </dt>
                    <dd className="text-xs font-mono text-foreground">
                      {formatDate(driver.rejectedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Rejection Reason
                    </dt>
                    <dd className="text-red-600">
                      {driver.rejectionReason}
                    </dd>
                  </div>
                </>
              )}
          </dl>
          {/* Access Restrictions & Deactivation Controls (moved unchanged into the Account card) */}
          <div className="mt-3 border-t border-border pt-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-foreground">
                Access & Arbitrary Restriction Controls
              </h2>
            </div>
            <dl className="space-y-2">
              <div>
                <dt className="text-xs text-muted-foreground">
                  Access Status
                </dt>
                <span
                  className={`badge ${driver.isAccessRestricted ? 'badge-red' : 'badge-green'}`}
                >
                  {driver.isAccessRestricted
                    ? 'Access Restricted'
                    : 'Unrestricted Access'}
                </span>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Account Activation Status
                </dt>
                <span
                  className={`badge ${driver.isActive ? 'badge-green' : 'badge-red'}`}
                >
                  {driver.isActive
                    ? 'Active Account'
                    : 'Deactivated'}
                </span>
                {/* <dd className="font-semibold text-foreground">
                {driver.isActive ? 'Active Account' : 'Deactivated'}
              </dd> */}
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  <span className="block">
                    Corporate Enrolment Status
                  </span>
                </dt>
                <dd className="mt-0">
                  <span
                    className={`badge whitespace-nowrap ${driver.isCorporateDriver ? 'badge-blue' : 'badge-gray'}`}
                  >
                    {driver.isCorporateDriver
                      ? 'Corporate Enabled'
                      : 'Standard Driver'}
                  </span>
                  <span className="mt-2 block max-w-xl text-xs leading-relaxed text-muted-foreground">
                    *Enrolled drivers can receive eligible
                    corporate requests. Company-specific
                    priority assignments are managed
                    separately.
                  </span>
                </dd>
              </div>
              {driver.isAccessRestricted && (
                <>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Active Restriction Reason
                    </dt>
                    <dd className="font-semibold text-red-700">
                      {driver.restrictionReason ||
                        'Arbitrary Administrative Hold'}
                    </dd>
                  </div>
                  {driver.accessRestriction
                    ?.restrictedCapabilities && (
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Blocked Capabilities
                      </dt>
                      <dd className="mt-1 flex flex-wrap gap-1">
                        {driver.accessRestriction.restrictedCapabilities.map(
                          (cap) => (
                            <span
                              key={cap}
                              className="inline-block rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-800"
                            >
                              {cap.replace(/_/g, ' ')}
                            </span>
                          ),
                        )}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Restriction Expiry / Duration
                    </dt>
                    <dd className="text-foreground">
                      {driver.accessRestriction
                        ?.restrictedUntil
                        ? formatDate(
                            driver.accessRestriction
                              .restrictedUntil,
                          )
                        : 'Indefinite (Until manually lifted)'}
                    </dd>
                  </div>
                </>
              )}
            </dl>

            <div className="flex flex-row gap-2 pt-3">
              <button
                type="button"
                className={
                  driver.isCorporateDriver
                    ? 'btn-danger w-auto text-xs'
                    : 'btn-green w-auto text-xs'
                }
                disabled={
                  corporateEnrollmentMutation.isPending ||
                  driver.approvalStatus !== 'approved'
                }
                onClick={() => {
                  const enableCorporate =
                    !driver.isCorporateDriver;
                  const action = enableCorporate
                    ? 'enable'
                    : 'disable';
                  const effect = enableCorporate
                    ? 'This driver will become eligible to receive corporate ride requests.'
                    : 'This driver will stop receiving corporate ride requests. Existing company assignment records will remain available.';

                  if (
                    confirm(
                      `Are you sure you want to ${action} corporate enrolment for ${driver.fullName}? ${effect}`,
                    )
                  ) {
                    corporateEnrollmentMutation.mutate(
                      enableCorporate,
                    );
                  }
                }}
              >
                {corporateEnrollmentMutation.isPending
                  ? 'Updating Corporate Enrolment...'
                  : driver.isCorporateDriver
                    ? 'Disable Corporate Enrolment'
                    : 'Enable Corporate Enrolment'}
              </button>
              {/* {driver.approvalStatus !== 'approved' ? (
              <p className="text-center text-[11px] text-muted-foreground">
                Corporate enrolment can be changed after the
                driver profile is approved.
              </p>
            ) : null} */}
              <button
                type="button"
                className={
                  driver.isAccessRestricted
                    ? 'btn-green w-auto text-xs'
                    : 'btn-danger w-auto text-xs'
                }
                onClick={() => setShowRestrictDialog(true)}
              >
                {driver.isAccessRestricted
                  ? 'Lift Access Restriction'
                  : 'Restrict Access / Block'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Vehicles */}
      <div className="card -mx-5 -my-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-foreground">
            Vehicles
          </h2>
          <div className="flex items-center gap-2">
            {pendingVehicleRequest && (
              <button
                type="button"
                className="btn-green text-xs"
                disabled={
                  approvePendingVehicleMutation.isPending
                }
                onClick={() => {
                  approvePendingVehicleMutation.reset();
                  setShowPendingVehiclePanel(true);
                }}
              >
                {approvePendingVehicleMutation.isPending
                  ? 'Approving…'
                  : 'Approve from pending'}
              </button>
            )}
            <button
              onClick={() => setShowAddVehicle(true)}
              className="btn-secondary text-xs"
            >
              {hasVehicleDraft
                ? 'Continue Vehicle Draft'
                : '+ Add Vehicle'}
            </button>
          </div>
        </div>

        {driver.vehicles.length > 0 ? (
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
            {driver.vehicles.map((vehicle) => (
              <VehicleCard
                key={vehicle.id}
                vehicle={vehicle}
                driverId={driver.id}
              />
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">
            No vehicles registered
          </p>
        )}

        {showPendingVehiclePanel &&
          pendingVehicleRequest && (
            <PendingVehicleRequestPanel
              key={pendingVehicleRequest.id}
              request={pendingVehicleRequest}
              driverName={driver.fullName}
              busy={approvePendingVehicleMutation.isPending}
              error={
                approvePendingVehicleMutation.isError
                  ? vehicleActionError(
                      approvePendingVehicleMutation.error,
                      'The vehicle request could not be approved. Please try again.',
                    )
                  : ''
              }
              onClose={() =>
                setShowPendingVehiclePanel(false)
              }
              onApprove={() =>
                approvePendingVehicleMutation.mutate(
                  pendingVehicleRequest.id,
                )
              }
            />
          )}

        {/* Add Vehicle Modal */}
        {showAddVehicle && (
          <AddVehicleModal
            driverId={driver.id}
            onClose={() => {
              setShowAddVehicle(false);
              setHasVehicleDraft(
                Boolean(readAddVehicleDraft(driver.id)),
              );
            }}
            onSuccess={() => {
              setShowAddVehicle(false);
              setHasVehicleDraft(false);
              queryClient.invalidateQueries({
                queryKey: ['driver', id],
              });
            }}
          />
        )}
        {showDisbursementDialog ? (
          <TargetedDisbursementDialog
            drivers={[disbursementCandidate]}
            onClose={() => setShowDisbursementDialog(false)}
          />
        ) : null}
        {showRestrictDialog && (
          <RestrictDriverAccessDialog
            driverId={driver.id}
            driverName={driver.fullName}
            phoneNumber={driver.phone}
            platform={driver.platform}
            currentAppVersion={driver.appVersion}
            requiredAppVersion={
              currentDriverAppVersion ?? undefined
            }
            isCurrentlyRestricted={
              driver.isAccessRestricted
            }
            existingReason={driver.restrictionReason}
            onClose={() => setShowRestrictDialog(false)}
            onSuccess={(msg) => setToastMsg(msg)}
          />
        )}
        {showSmsDialog && (
          <SendDriverUpdateSmsDialog
            driverId={driver.id}
            driverName={driver.fullName}
            phoneNumber={driver.phone}
            platform={driver.platform}
            currentAppVersion={driver.appVersion}
            defaultTargetVersion={
              currentDriverAppVersion ?? undefined
            }
            onClose={() => setShowSmsDialog(false)}
            onSuccess={(msg) => setToastMsg(msg)}
          />
        )}
        {showLicensePortal && driver.licenseUrl ? (
          <DocumentPreviewPortal
            documentUrl={driver.licenseUrl}
            title="Driver's License"
            description={`${driver.fullName} · ${driver.licenseNumber}`}
            alt={`${driver.fullName}'s driver's license`}
            downloadName={`${
              driver.fullName
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '') || 'driver'
            }-license`}
            onClose={() => setShowLicensePortal(false)}
          />
        ) : null}
        {toastMsg && (
          <div className="fixed bottom-5 right-5 z-[1500] flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-950/90 px-4 py-3 text-xs font-semibold text-emerald-200 shadow-xl backdrop-blur-md">
            <span>✓ {toastMsg}</span>
            <button
              type="button"
              className="text-emerald-400 hover:text-white"
              onClick={() => setToastMsg(null)}
            >
              ✕
            </button>
          </div>
        )}
        <ProfilePicturePortal
          imageUrl={profilePicture?.url ?? null}
          alt={profilePicture?.name ?? 'Driver'}
          onClose={() => setProfilePicture(null)}
        />
      </div>
    </div>
  );
}

// Document preview
function DocumentPreview({
  src,
  alt,
  previewFailed,
  onError,
  frameClassName,
  aspectClassName,
  imageClassName,
}: {
  src?: string | null;
  alt: string;
  previewFailed: boolean;
  onError: () => void;
  frameClassName: string;
  aspectClassName: string;
  imageClassName: string;
}) {
  if (!src) {
    return null;
  }

  if (previewFailed) {
    return (
      <p className="text-xs text-muted-foreground">
        Preview not available. Use the link below.
      </p>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-lg bg-white ${frameClassName}`}
    >
      <div className={aspectClassName}>
        <img
          src={src}
          alt={alt}
          className={imageClassName}
          onError={onError}
        />
      </div>
    </div>
  );
}

// Vehicle Card Component with Compliance Documents & Approval Buttons
// Details of a driver's pending vehicle request, reviewed before approval.
function PendingVehicleRequestPanel({
  request,
  driverName,
  busy,
  error,
  onClose,
  onApprove,
}: {
  request: DriverVehicleRequest;
  driverName: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onApprove: () => void;
}) {
  const titleId = useId();
  const [previewFailures, setPreviewFailures] = useState<
    Record<string, boolean>
  >({});
  const vehicleDetails: Array<[string, string]> = [
    ['License plate', request.licensePlate || '—'],
    [
      'Make / model',
      [request.make, request.model]
        .filter(Boolean)
        .join(' ') || '—',
    ],
    ['Year', request.year ? String(request.year) : '—'],
    ['Colour', request.color || '—'],
    [
      'Vehicle type',
      request.vehicleType
        ? toTitleCase(
            request.vehicleType.replace(/_/g, ' '),
          )
        : '—',
    ],
    [
      'Capacity',
      request.capacity
        ? `${request.capacity} passengers`
        : '—',
    ],
    [
      'Ownership',
      request.isFleetVehicle
        ? 'Fleet vehicle'
        : 'Driver vehicle',
    ],
    ['Vehicle code', request.vehicleCode || '—'],
  ];
  const documents = [
    {
      key: 'cof',
      title: 'Certificate of Fitness',
      url: request.cofPictureUrl,
      rows: [
        ['Number', request.cofNumber || '—'],
        [
          'Expiry date',
          request.cofExpiryDate
            ? formatDate(request.cofExpiryDate).split(
                ',',
              )[0]
            : '—',
        ],
      ],
    },
    {
      key: 'insurance',
      title: 'Insurance',
      url: request.insurancePictureUrl,
      rows: [
        ['Number', request.insuranceNumber || '—'],
        [
          'Provider',
          request.insuranceProvider
            ? getInsuranceDisplayName(
                request.insuranceProvider,
              )
            : '—',
        ],
        [
          'Expiry date',
          request.insuranceDocumentExpiryDate
            ? formatDate(
                request.insuranceDocumentExpiryDate,
              ).split(',')[0]
            : '—',
        ],
      ],
    },
  ];

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={() => {
        if (!busy) onClose();
      }}
      size="md"
      closeDisabled={busy}
    >
      <div
        className="w-full space-y-4 overflow-y-auto border border-border bg-card p-5 text-card-foreground min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        <PageHeader
          title={
            <span id={titleId}>
              Pending vehicle request
            </span>
          }
          subtitle={`${driverName} · ${toTitleCase(request.requestType.replace(/_/g, ' '))} request · Submitted ${formatDate(request.createdAt)}`}
        />
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-foreground">
            Vehicle details
          </h3>
          <dl className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-card p-4 text-xs sm:grid-cols-2">
            {vehicleDetails.map(([label, value]) => (
              <div
                key={label}
                className="min-w-0"
              >
                <dt className="text-muted-foreground">
                  {label}
                </dt>
                <dd className="mt-1 break-words font-medium text-foreground">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {request.notes && (
            <p className="text-xs text-muted-foreground">
              Driver notes: {request.notes}
            </p>
          )}
        </section>
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-foreground">
            Compliance documents
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {documents.map((document) => (
              <div
                key={document.key}
                className="min-w-0 space-y-2 rounded-xl border border-border bg-card p-4 text-xs"
              >
                <p className="font-semibold text-foreground">
                  {document.title}
                </p>
                <dl className="space-y-1">
                  {document.rows.map(([label, value]) => (
                    <div
                      key={label}
                      className="flex justify-between gap-2"
                    >
                      <dt className="text-muted-foreground">
                        {label}
                      </dt>
                      <dd className="break-words text-right font-medium text-foreground">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {document.url ? (
                  <>
                    <DocumentPreview
                      src={document.url}
                      alt={`${document.title} upload`}
                      previewFailed={Boolean(
                        previewFailures[document.key],
                      )}
                      onError={() =>
                        setPreviewFailures((current) => ({
                          ...current,
                          [document.key]: true,
                        }))
                      }
                      frameClassName="w-full border"
                      aspectClassName="aspect-square"
                      imageClassName="h-full w-full object-contain object-center"
                    />
                    <a
                      href={document.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-blue-600 underline hover:underline"
                    >
                      View full document
                    </a>
                  </>
                ) : (
                  <p className="text-muted-foreground">
                    No document uploaded
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
        <p className="text-xs text-muted-foreground">
          Approving applies these vehicle details and any
          uploaded COF/insurance documents. An add request
          for a plate this driver already has updates that
          vehicle.
        </p>
        {error && (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          >
            {error}
          </p>
        )}
        <div className={PANEL_BOTTOM_STYLE}>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-green"
            disabled={busy}
            onClick={onApprove}
          >
            {busy ? 'Approving…' : 'Approve request'}
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}

function VehicleCard({
  vehicle,
  driverId,
}: {
  vehicle: Vehicle;
  driverId: string;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const canManage = hasAnyAdminTier(user, [
    'admin',
    'super_admin',
  ]);
  const [dialogView, setDialogView] =
    useState<VehicleDialogView | null>(null);
  const vehicleCardRef = useRef<HTMLElement>(null);
  const [actionMessage, setActionMessage] = useState('');

  // Document rejection state
  const [rejectingDocId, setRejectingDocId] = useState<
    string | null
  >(null);
  const [rejectReason, setRejectReason] = useState('');
  const [docError, setDocError] = useState('');
  const [
    documentPreviewFailures,
    setDocumentPreviewFailures,
  ] = useState<Record<string, boolean>>({});

  const refreshVehicle = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.byId(driverId),
      }),
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      }),
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.vehicles.activity(
          vehicle.id,
        ),
      }),
      queryClient.invalidateQueries({
        queryKey:
          adminQueryKeys.compliance.pendingDocuments,
      }),
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      }),
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      }),
    ]);
  };
  const statusMutation = useMutation({
    mutationFn: async (active: boolean) => {
      if (active) await activateVehicle(vehicle.id);
      else await deactivateVehicle(vehicle.id);
    },
    onSuccess: async (_, active) => {
      await refreshVehicle();
      setActionMessage(
        active
          ? 'Vehicle reactivated.'
          : 'Vehicle deactivated.',
      );
    },
  });
  const changeStatus = () => {
    if (!canManage) return;
    const active = !vehicle.isActive;
    if (
      confirm(
        `${active ? 'Reactivate' : 'Deactivate'} vehicle ${vehicle.licensePlate}?${active ? ' Valid, reviewed COF and insurance documents are required.' : ''}`,
      )
    ) {
      setActionMessage('');
      statusMutation.mutate(active);
    }
  };

  // Document approval / rejection mutation
  const approveDocMutation = useMutation({
    mutationFn: (variables: {
      id: string;
      approved: boolean;
      rejectionReason?: string;
    }) =>
      approveDocument(variables.id, {
        approved: variables.approved,
        rejectionReason: variables.rejectionReason,
      }),
    onSuccess: async () => {
      await refreshVehicle();
      setRejectingDocId(null);
      setRejectReason('');
      setDocError('');
    },
    onError: (err: Error) =>
      setDocError(
        vehicleActionError(
          err,
          'The document review could not be saved. Please try again.',
        ),
      ),
  });

  const handleApproveDoc = (docId: string) => {
    if (
      confirm(
        'Approve this document? The driver will be marked as compliant for this document.',
      )
    ) {
      approveDocMutation.mutate({
        id: docId,
        approved: true,
      });
    }
  };

  const handleRejectDoc = (docId: string) => {
    if (!rejectReason.trim()) {
      setDocError('Please provide a reason for rejection');
      return;
    }
    approveDocMutation.mutate({
      id: docId,
      approved: false,
      rejectionReason: rejectReason,
    });
  };

  const markPreviewFailed = (previewKey: string) => {
    setDocumentPreviewFailures((current) => ({
      ...current,
      [previewKey]: true,
    }));
  };

  const badgeCardStyle = (
    doc: VehicleDocument | undefined,
  ) => {
    const status =
      doc?.isExpired ||
      (doc?.daysUntilExpiry != null &&
        doc.daysUntilExpiry < 0)
        ? 'expired'
        : doc?.status;
    const conditionStyle =
      status === 'expired'
        ? 'bg-red-100/20 border border-red-600/5'
        : status === 'valid'
          ? 'bg-green-100/20 border border-green-600/5'
          : status === 'pending_review' ||
              status === 'expiring_soon'
            ? 'bg-amber-100/20 border border-amber-600/5'
            : 'bg-gray-100/20 border border-gray-600/5';
    return `${BADGE_CARD_STYLE} ${conditionStyle}`;
  };

  // Helper function to get compliance status badge
  const getStatusBadge = (
    doc: VehicleDocument | undefined,
  ) => {
    const status =
      doc?.isExpired ||
      (doc?.daysUntilExpiry != null &&
        doc.daysUntilExpiry < 0)
        ? 'expired'
        : doc?.status;
    switch (status) {
      case 'valid':
        return (
          <span className="badge badge-green text-xs">
            Valid
          </span>
        );
      case 'expiring_soon':
        return (
          <span className="badge badge-yellow text-xs">
            Expiring Soon
          </span>
        );
      case 'expired':
        return (
          <span className="badge badge-red text-xs">
            Expired
          </span>
        );
      case 'pending_review':
        return (
          <span className="badge badge-blue text-xs">
            Pending Review
          </span>
        );
      default:
        return (
          <span className="badge badge-gray text-xs">
            Missing
          </span>
        );
    }
  };

  // Render approve/reject buttons for a single document
  const renderDocActions = (doc?: VehicleDocument) => {
    if (!doc || doc.status !== 'pending_review')
      return null;

    return (
      <div className="mt-2">
        {docError && rejectingDocId === doc.id && (
          <p className="text-xs text-red-600 mb-1">
            {docError}
          </p>
        )}

        {rejectingDocId === doc.id ? (
          // Inline reject form
          <div className="p-2 bg-red-50 border border-red-200 rounded-lg space-y-2">
            <p className="text-xs text-red-600 font-medium">
              Rejection reason:
            </p>
            <TextAreaControl
              value={rejectReason}
              onChange={(e) =>
                setRejectReason(e.target.value)
              }
              className="w-full text-xs border border-red-200 rounded p-2 resize-none h-16 focus:outline-none focus:ring-1 focus:ring-red-400"
              placeholder="Enter rejection reason..."
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setRejectingDocId(null);
                  setRejectReason('');
                  setDocError('');
                }}
                className="flex-1 px-2 py-0.5 text-xs bg-gray-100 text-muted-foreground rounded hover:bg-gray-200"
              >
                Cancel
              </button>
              <button
                onClick={() => handleRejectDoc(doc.id)}
                disabled={
                  approveDocMutation.isPending ||
                  !rejectReason.trim()
                }
                className="flex-1 px-2 py-0.5 text-xs bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50"
              >
                {approveDocMutation.isPending
                  ? 'Rejecting...'
                  : 'Reject'}
              </button>
            </div>
          </div>
        ) : (
          // Approve / Reject buttons
          <div className="flex gap-2">
            {isSuperAdmin ? (
              <>
                <button
                  onClick={() => handleApproveDoc(doc.id)}
                  disabled={approveDocMutation.isPending}
                  className="flex-1 px-2 py-0.5 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-700 disabled:opacity-50"
                >
                  {approveDocMutation.isPending
                    ? 'Approving...'
                    : '✓ Approve'}
                </button>
                <button
                  onClick={() => setRejectingDocId(doc.id)}
                  disabled={approveDocMutation.isPending}
                  className="flex-1 px-2 py-0.5 text-xs font-medium bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50"
                >
                  Reject
                </button>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">
                Super admin approval required
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  // Find COF and Insurance documents
  const cofDoc = vehicle.documents?.find(
    (document) => document.documentType === 'cof',
  );
  const insuranceDoc = vehicle.documents?.find(
    (document) => document.documentType === 'insurance',
  );
  const insuranceProviderName =
    insuranceDoc?.insuranceProviderDisplayName?.trim() ||
    getInsuranceDisplayName(
      insuranceDoc?.insuranceProvider,
    );

  return (
    <article
      ref={vehicleCardRef}
      aria-label={`Vehicle ${vehicle.licensePlate}`}
      className="min-w-0 rounded-xl border border-border bg-card p-4 space-y-3 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <LicensePlateDisplay
            licensePlate={vehicle.licensePlate}
            licensePlateColor={vehicle.licensePlateColor}
          />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground break-words">
              {vehicle.year} {vehicle.make} {vehicle.model}
            </h3>
            <p className="text-xs text-muted-foreground">
              {vehicle.color} · {vehicle.vehicleType} ·{' '}
              {vehicle.capacity} passengers
            </p>
            <span
              className={`badge mt-2 ${vehicle.isActive ? 'badge-green' : 'badge-red'}`}
            >
              {vehicle.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
        </div>
        {canManage && (
          <RowActionsMenu
            items={[
              {
                label: 'Edit vehicle',
                onSelect: () => {
                  vehicleCardRef.current
                    ?.querySelector<HTMLButtonElement>(
                      'button[aria-label="More actions"]',
                    )
                    ?.focus();
                  setDialogView('edit');
                },
                disabled: statusMutation.isPending,
              },
              {
                label: vehicle.isActive
                  ? 'Deactivate vehicle'
                  : 'Reactivate vehicle',
                onSelect: changeStatus,
                disabled: statusMutation.isPending,
                tone: vehicle.isActive
                  ? 'danger'
                  : 'default',
              },
            ]}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border py-3 -mx-4 px-4">
        <div className="flex flex-wrap gap-4 text-xs">
          <span>
            <strong className="text-foreground">
              {vehicle.totalRides ?? '—'}
            </strong>{' '}
            requested rides
          </span>
          <span>
            <strong className="text-foreground">
              {vehicle.completedRides ?? '—'}
            </strong>{' '}
            completed
          </span>
        </div>
        <button
          type="button"
          className="btn-secondary text-xs"
          disabled={statusMutation.isPending}
          onClick={() => setDialogView('overview')}
        >
          Details, rides &amp; audit
        </button>
      </div>
      {statusMutation.isPending && (
        <p
          role="status"
          className="text-xs text-muted-foreground"
        >
          Updating vehicle status…
        </p>
      )}
      {actionMessage && (
        <p
          role="status"
          className="text-xs text-green-600"
        >
          {actionMessage}
        </p>
      )}
      {statusMutation.isError && (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
        >
          {vehicleActionError(
            statusMutation.error,
            'Vehicle status could not be updated. Please try again.',
          )}
        </p>
      )}
      {docError && (
        <p
          role="alert"
          className="text-xs text-red-600"
        >
          {docError}
        </p>
      )}

      {/* Compliance Status Banner */}
      {vehicle.complianceStatus &&
        vehicle.complianceStatus !== 'compliant' && (
          <div
            className={`${BANNER_STYLE} ${
              vehicle.complianceStatus ===
              'documents_expired'
                ? 'bg-red-100 text-red-700'
                : vehicle.complianceStatus ===
                    'documents_expiring'
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-red-100 text-red-700'
            }`}
          >
            {vehicle.complianceStatus ===
              'documents_expired' &&
              'Documents expired — this vehicle is not eligible for rides'}
            {vehicle.complianceStatus ===
              'documents_expiring' &&
              'Documents expiring soon - Renewal required'}
            {vehicle.complianceStatus ===
              'pending_documents' &&
              'Documents pending review or missing'}
          </div>
        )}

      {/* Compliance Status Banner */}
      {vehicle.complianceStatus &&
        vehicle.complianceStatus == 'compliant' && (
          <div
            className={`${BANNER_STYLE} bg-green-100 text-green-700`}
          >
            Documents are compliant and reviewed
          </div>
        )}

      {/* Compliance Documents Section */}
      <div>
        <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
          {/* COF Document */}
          <div className={badgeCardStyle(cofDoc)}>
            {/* Title */}
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-foreground">
                Certificate of Fitness
              </span>
            </div>
            {/* Status Badge */}
            <div className="flex flex-wrap items-center gap-2">
              {getStatusBadge(cofDoc)}
            </div>
            {canManage && (
              <button
                type="button"
                className="btn-secondary mt-2 text-xs"
                onClick={() => setDialogView('cof')}
              >
                Update COF
              </button>
            )}
            {/* Document Details */}
            {cofDoc ? (
              <div className="flex flex-col items-start gap-2 pt-2">
                <div className="min-w-0 flex-1 text-xs text-muted-foreground space-y-2">
                  {cofDoc.approvedAt && (
                    <p className="text-green-600 font-semibold">
                      Approved{' '}
                      {formatDate(cofDoc.approvedAt)}
                      {cofDoc.approvedByName &&
                        ` by ${cofDoc.approvedByName}`}
                    </p>
                  )}
                  {cofDoc.rejectionReason && (
                    <p className="text-red-600 font-semibold">
                      Rejected: {cofDoc.rejectionReason}
                    </p>
                  )}
                  <p>Number: {cofDoc.cofNumber || 'N/A'}</p>
                  <p>
                    Expires:{' '}
                    {
                      formatDate(
                        cofDoc.cofExpiryDate,
                      ).split(',')[0]
                    }
                  </p>
                  {cofDoc.daysUntilExpiry !== undefined &&
                    cofDoc.daysUntilExpiry !== null && (
                      <p
                        className={
                          cofDoc.daysUntilExpiry <= 14
                            ? 'text-red-600 font-medium'
                            : cofDoc.daysUntilExpiry <= 60
                              ? 'text-amber-600'
                              : ''
                        }
                      >
                        {cofDoc.isExpired
                          ? 'Expired'
                          : cofDoc.daysUntilExpiry === 0
                            ? 'Expires today'
                            : `${cofDoc.daysUntilExpiry} days remaining`}
                      </p>
                    )}
                </div>
                <div className="flex w-full max-w-[296px] flex-col items-start space-y-2">
                  <DocumentPreview
                    src={cofDoc.cofPictureUrl}
                    alt="Certificate of Fitness preview"
                    previewFailed={Boolean(
                      documentPreviewFailures[cofDoc.id],
                    )}
                    onError={() =>
                      markPreviewFailed(cofDoc.id)
                    }
                    frameClassName="w-full"
                    aspectClassName="aspect-square"
                    imageClassName="h-full w-full object-contain object-center"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {cofDoc.cofPictureUrl && (
                      <a
                        href={cofDoc.cofPictureUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-600 underline hover:underline"
                      >
                        View Document
                      </a>
                    )}
                  </div>
                </div>
                {renderDocActions(cofDoc)}
              </div>
            ) : (
              <p className="pt-2 text-xs text-muted-foreground">
                No COF document uploaded
              </p>
            )}
          </div>

          {/* Insurance Document */}
          <div className={badgeCardStyle(insuranceDoc)}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-foreground">
                Insurance Badge
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-start gap-2">
              {getStatusBadge(insuranceDoc)}
              {insuranceDoc ? (
                <span className="badge text-xs">
                  Provider: {insuranceProviderName}
                </span>
              ) : null}
            </div>
            {canManage && (
              <button
                type="button"
                className="btn-secondary mt-2 text-xs"
                onClick={() => setDialogView('insurance')}
              >
                Update insurance
              </button>
            )}
            {insuranceDoc ? (
              <div className="flex flex-col items-start gap-2 pt-2">
                <div className="min-w-0 flex-1 text-xs text-muted-foreground space-y-2">
                  {insuranceDoc.approvedAt && (
                    <p className="text-green-600 font-semibold">
                      Approved{' '}
                      {formatDate(insuranceDoc.approvedAt)}
                      {insuranceDoc.approvedByName &&
                        ` by ${insuranceDoc.approvedByName}`}
                    </p>
                  )}
                  {insuranceDoc.rejectionReason && (
                    <p className="text-red-600 font-semibold">
                      Rejected:{' '}
                      {insuranceDoc.rejectionReason}
                    </p>
                  )}
                  <p>
                    Number:{' '}
                    {insuranceDoc.insuranceNumber || 'N/A'}
                  </p>
                  <p>
                    Expires:{' '}
                    {
                      formatDate(
                        insuranceDoc.insuranceExpiryDate,
                      ).split(',')[0]
                    }
                  </p>
                  {insuranceDoc.daysUntilExpiry !==
                    undefined &&
                    insuranceDoc.daysUntilExpiry !==
                      null && (
                      <p
                        className={
                          insuranceDoc.daysUntilExpiry <= 14
                            ? 'text-red-600 font-medium'
                            : insuranceDoc.daysUntilExpiry <=
                                60
                              ? 'text-amber-600'
                              : ''
                        }
                      >
                        {insuranceDoc.isExpired
                          ? 'Expired'
                          : insuranceDoc.daysUntilExpiry ===
                              0
                            ? 'Expires today'
                            : `${insuranceDoc.daysUntilExpiry} days remaining`}
                      </p>
                    )}
                </div>
                <div className="flex w-full max-w-[296px] flex-col items-start space-y-2">
                  <DocumentPreview
                    src={insuranceDoc.insurancePictureUrl}
                    alt="Insurance document preview"
                    previewFailed={Boolean(
                      documentPreviewFailures[
                        insuranceDoc.id
                      ],
                    )}
                    onError={() =>
                      markPreviewFailed(insuranceDoc.id)
                    }
                    frameClassName="w-full"
                    aspectClassName="aspect-square"
                    imageClassName="h-full w-full object-contain object-center"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {insuranceDoc.insurancePictureUrl && (
                      <a
                        href={
                          insuranceDoc.insurancePictureUrl
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-600 underline hover:underline"
                      >
                        View Document
                      </a>
                    )}
                  </div>
                </div>
                {renderDocActions(insuranceDoc)}
              </div>
            ) : (
              <p className="pt-2 text-xs text-muted-foreground">
                No insurance document uploaded
              </p>
            )}
          </div>
        </div>
      </div>
      {/* {!vehicle.isActive &&
        (!vehicle.hasValidCof ||
          !vehicle.hasValidInsurance) && (
          <p className="text-xs text-muted-foreground">
            To reactivate, update any expired or missing
            documents above and have them approved.
          </p>
        )} */}
      {dialogView && (
        <VehicleDetailDialog
          vehicle={vehicle}
          driverId={driverId}
          initialView={dialogView}
          onClose={() => setDialogView(null)}
          onUpdated={refreshVehicle}
        />
      )}
    </article>
  );
}

const ADD_VEHICLE_DRAFT_VERSION = 1;

type AddVehicleDraft = {
  version: number;
  form: VehicleRequest;
  selectedMake: string;
  includeComplianceDocs: boolean;
  cofData: VehicleDocumentRequest;
  insuranceData: VehicleDocumentRequest;
  savedAt: string;
};

function createEmptyVehicleForm(): VehicleRequest {
  return {
    make: '',
    model: '',
    year: new Date().getFullYear(),
    color: '',
    licensePlate: '',
    licensePlateColor: 'blackyellow',
    vehicleType: 'sedan',
    capacity: 4,
  };
}

function createEmptyCofData(): VehicleDocumentRequest {
  return {
    documentType: 'cof',
    cofNumber: '',
    cofExpiryDate: '',
    cofPictureUrl: '',
  };
}

function createEmptyInsuranceData(): VehicleDocumentRequest {
  return {
    documentType: 'insurance',
    insuranceNumber: '',
    insuranceProvider: '',
    insuranceExpiryDate: '',
    insurancePictureUrl: '',
  };
}

function getAddVehicleDraftKey(driverId: string) {
  return `ecoride_admin:add_vehicle_draft:${driverId}`;
}

function isLicensePlateColor(
  value: unknown,
): value is VehicleRequest['licensePlateColor'] {
  return LICENSE_PLATE_COLOR_OPTIONS.some(
    (option) => option.value === value,
  );
}

function isVehicleType(
  value: unknown,
): value is VehicleRequest['vehicleType'] {
  return VEHICLE_TYPE_OPTIONS.some(
    (option) => option.value === value,
  );
}

function normalizeVehicleDraftForm(
  raw: unknown,
): VehicleRequest {
  const defaults = createEmptyVehicleForm();
  if (!raw || typeof raw !== 'object') return defaults;

  const source = raw as Partial<VehicleRequest>;
  const parsedYear = Number(source.year);
  const parsedCapacity = Number(source.capacity);

  return {
    make:
      typeof source.make === 'string'
        ? source.make
        : defaults.make,
    model:
      typeof source.model === 'string'
        ? source.model
        : defaults.model,
    year: Number.isFinite(parsedYear)
      ? parsedYear
      : defaults.year,
    color:
      typeof source.color === 'string'
        ? source.color
        : defaults.color,
    licensePlate:
      typeof source.licensePlate === 'string'
        ? source.licensePlate
        : defaults.licensePlate,
    licensePlateColor: isLicensePlateColor(
      source.licensePlateColor,
    )
      ? source.licensePlateColor
      : defaults.licensePlateColor,
    vehicleType: isVehicleType(source.vehicleType)
      ? source.vehicleType
      : defaults.vehicleType,
    capacity: Number.isFinite(parsedCapacity)
      ? parsedCapacity
      : defaults.capacity,
  };
}

function normalizeCofDraftData(
  raw: unknown,
): VehicleDocumentRequest {
  const defaults = createEmptyCofData();
  if (!raw || typeof raw !== 'object') return defaults;

  const source = raw as Partial<VehicleDocumentRequest>;
  return {
    documentType: 'cof',
    cofNumber:
      typeof source.cofNumber === 'string'
        ? source.cofNumber
        : defaults.cofNumber,
    cofExpiryDate:
      typeof source.cofExpiryDate === 'string'
        ? source.cofExpiryDate
        : defaults.cofExpiryDate,
    cofPictureUrl:
      typeof source.cofPictureUrl === 'string'
        ? source.cofPictureUrl
        : defaults.cofPictureUrl,
  };
}

function normalizeInsuranceDraftData(
  raw: unknown,
): VehicleDocumentRequest {
  const defaults = createEmptyInsuranceData();
  if (!raw || typeof raw !== 'object') return defaults;

  const source = raw as Partial<VehicleDocumentRequest>;
  return {
    documentType: 'insurance',
    insuranceNumber:
      typeof source.insuranceNumber === 'string'
        ? source.insuranceNumber
        : defaults.insuranceNumber,
    insuranceProvider:
      typeof source.insuranceProvider === 'string'
        ? source.insuranceProvider
        : defaults.insuranceProvider,
    insuranceExpiryDate:
      typeof source.insuranceExpiryDate === 'string'
        ? source.insuranceExpiryDate
        : defaults.insuranceExpiryDate,
    insurancePictureUrl:
      typeof source.insurancePictureUrl === 'string'
        ? source.insurancePictureUrl
        : defaults.insurancePictureUrl,
  };
}

function hasAddVehicleDraftContent(
  draft: Pick<
    AddVehicleDraft,
    'form' | 'cofData' | 'insuranceData'
  >,
) {
  const { form, cofData, insuranceData } = draft;
  return Boolean(
    form.make ||
    form.model ||
    form.color ||
    form.licensePlate ||
    cofData.cofNumber ||
    cofData.cofExpiryDate ||
    insuranceData.insuranceNumber ||
    insuranceData.insuranceProvider ||
    insuranceData.insuranceExpiryDate,
  );
}

function readAddVehicleDraft(
  driverId: string,
): AddVehicleDraft | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(
      getAddVehicleDraftKey(driverId),
    );
    if (!raw) return null;

    const parsed = JSON.parse(
      raw,
    ) as Partial<AddVehicleDraft>;
    const form = normalizeVehicleDraftForm(parsed.form);
    const cofData = normalizeCofDraftData(parsed.cofData);
    const insuranceData = normalizeInsuranceDraftData(
      parsed.insuranceData,
    );
    const selectedMake =
      typeof parsed.selectedMake === 'string'
        ? parsed.selectedMake
        : form.make;

    return {
      version: ADD_VEHICLE_DRAFT_VERSION,
      form,
      selectedMake,
      includeComplianceDocs: Boolean(
        parsed.includeComplianceDocs,
      ),
      cofData,
      insuranceData,
      savedAt:
        typeof parsed.savedAt === 'string'
          ? parsed.savedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeAddVehicleDraft(
  driverId: string,
  draft: Omit<AddVehicleDraft, 'version' | 'savedAt'>,
) {
  if (typeof window === 'undefined') return false;

  try {
    window.localStorage.setItem(
      getAddVehicleDraftKey(driverId),
      JSON.stringify({
        ...draft,
        version: ADD_VEHICLE_DRAFT_VERSION,
        savedAt: new Date().toISOString(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

function removeAddVehicleDraft(driverId: string) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(
      getAddVehicleDraftKey(driverId),
    );
  } catch {
    // Ignore local storage failures.
  }
}

// Add Vehicle Modal
function AddVehicleModal({
  driverId,
  onClose,
  onSuccess,
}: {
  driverId: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const panelTitleId = useId();
  const dialog = useAdminDialog();
  const initialDraft = useMemo(
    () => readAddVehicleDraft(driverId),
    [driverId],
  );
  const [form, setForm] = useState<VehicleRequest>(
    () => initialDraft?.form ?? createEmptyVehicleForm(),
  );
  const [error, setError] = useState('');
  const [draftStatus, setDraftStatus] = useState(
    initialDraft ? 'Draft restored' : '',
  );
  const [includeComplianceDocs, setIncludeComplianceDocs] =
    useState(
      () => initialDraft?.includeComplianceDocs ?? false,
    );
  const [selectedMake, setSelectedMake] = useState(
    () =>
      initialDraft?.selectedMake ??
      initialDraft?.form.make ??
      '',
  );
  const [cofData, setCofData] =
    useState<VehicleDocumentRequest>(
      () => initialDraft?.cofData ?? createEmptyCofData(),
    );
  const [insuranceData, setInsuranceData] =
    useState<VehicleDocumentRequest>(
      () =>
        initialDraft?.insuranceData ??
        createEmptyInsuranceData(),
    );
  const [cofFile, setCofFile] = useState<File | null>(null);
  const [insuranceFile, setInsuranceFile] =
    useState<File | null>(null);
  const [cofUploadError, setCofUploadError] = useState('');
  const [insuranceUploadError, setInsuranceUploadError] =
    useState('');
  const cofInputRef = useRef<HTMLInputElement>(null);
  const insuranceInputRef = useRef<HTMLInputElement>(null);
  const makeMenu = useDropdownMenu();
  const modelMenu = useDropdownMenu();
  const colorMenu = useDropdownMenu();
  const licensePlateColorMenu = useDropdownMenu();
  const vehicleTypeMenu = useDropdownMenu();
  const capacityMenu = useDropdownMenu();
  const insuranceProviderMenu = useDropdownMenu();

  const { data: insuranceCompanies = [] } = useQuery<
    InsuranceCompany[]
  >({
    queryKey: ['insuranceCompanies'],
    queryFn: async () => {
      try {
        return await getInsuranceCompanies();
      } catch {
        return getLocalInsuranceCompanies();
      }
    },
    staleTime: 1000 * 60 * 60,
  });

  const catalogue = useVehicleCatalog();
  const carMakes = useMemo(
    () => getCarMakes(catalogue.data),
    [catalogue.data],
  );
  const carModels = useMemo(() => {
    if (!selectedMake) return [];
    return getModelsForMake(selectedMake, catalogue.data);
  }, [selectedMake, catalogue.data]);

  const makeOptions = carMakes.map((make) => ({
    value: make.id,
    label: make.name,
  }));
  const modelOptions = carModels.map((model) => ({
    value: model.displayName,
    label: model.displayName,
  }));
  const vehicleColorOptions = VEHICLE_COLORS.map(
    (color) => ({
      value: color,
      label: color,
    }),
  );
  const insuranceProviderOptions = insuranceCompanies.map(
    (company) => ({
      value: company.code,
      label: company.displayName,
    }),
  );

  const selectedMakeLabel =
    makeOptions.find(
      (option) => option.value === selectedMake,
    )?.label ?? 'Select Make';
  const selectedModelLabel =
    modelOptions.find(
      (option) => option.value === form.model,
    )?.label ??
    (selectedMake ? 'Select Model' : 'Select Make first');
  const selectedColorLabel =
    vehicleColorOptions.find(
      (option) => option.value === form.color,
    )?.label ?? 'Select Color';
  const licensePlateColorLabel =
    LICENSE_PLATE_COLOR_OPTIONS.find(
      (option) => option.value === form.licensePlateColor,
    )?.label ?? 'Black / Yellow';
  const vehicleTypeLabel =
    VEHICLE_TYPE_OPTIONS.find(
      (option) => option.value === form.vehicleType,
    )?.label ?? 'Sedan';
  const capacityLabel =
    PASSENGER_CAPACITY_OPTIONS.find(
      (option) => option.value === String(form.capacity),
    )?.label ?? `${form.capacity ?? 4} passengers`;
  const insuranceProviderLabel =
    insuranceProviderOptions.find(
      (option) =>
        option.value ===
        (insuranceData.insuranceProvider || ''),
    )?.label ?? 'Select Provider';

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const draft = {
        form,
        selectedMake,
        includeComplianceDocs,
        cofData,
        insuranceData,
      };

      if (hasAddVehicleDraftContent(draft)) {
        writeAddVehicleDraft(driverId, draft);
      } else {
        removeAddVehicleDraft(driverId);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [
    cofData,
    driverId,
    form,
    includeComplianceDocs,
    insuranceData,
    selectedMake,
  ]);

  const persistDraftNow = () => {
    const draft = {
      form,
      selectedMake,
      includeComplianceDocs,
      cofData,
      insuranceData,
    };

    if (!hasAddVehicleDraftContent(draft)) {
      removeAddVehicleDraft(driverId);
      setDraftStatus('Nothing to save');
      return;
    }

    const saved = writeAddVehicleDraft(driverId, draft);
    setDraftStatus(
      saved ? 'Draft saved' : 'Draft could not be saved',
    );
  };

  const clearDraft = () => {
    removeAddVehicleDraft(driverId);
    setForm(createEmptyVehicleForm());
    setSelectedMake('');
    setIncludeComplianceDocs(false);
    setCofData(createEmptyCofData());
    setInsuranceData(createEmptyInsuranceData());
    setCofFile(null);
    setInsuranceFile(null);
    setCofUploadError('');
    setInsuranceUploadError('');
    setError('');
    setDraftStatus('Draft cleared');
    if (cofInputRef.current) cofInputRef.current.value = '';
    if (insuranceInputRef.current)
      insuranceInputRef.current.value = '';
  };

  const handleClose = () => {
    persistDraftNow();
    onClose();
  };

  const validateAndSetFile = (
    file: File | undefined,
    setFile: (value: File | null) => void,
    setFileError: (message: string) => void,
    inputRef: { current: HTMLInputElement | null },
  ) => {
    setFileError('');

    if (!file) {
      setFile(null);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setFileError('File size must be less than 10MB');
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    const validTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/pdf',
    ];
    if (!validTypes.includes(file.type)) {
      setFileError(
        'Only images (JPEG, PNG, GIF, WebP) or PDF files are allowed',
      );
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setFile(file);
  };

  const updateVehicleField = (
    field: keyof VehicleRequest,
    value: string | number,
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleMakeChange = (makeValue: string) => {
    setSelectedMake(makeValue);
    setForm((current) => ({
      ...current,
      make: makeValue,
      model: '',
    }));
  };

  const handleModelChange = (modelValue: string) => {
    setForm((current) => {
      const nextVehicle: VehicleRequest = {
        ...current,
        model: modelValue,
      };

      if (selectedMake && modelValue) {
        const spec = findModelSpec(
          selectedMake,
          modelValue,
          catalogue.data,
        );
        if (spec) {
          const allowedVehicleTypes: Array<
            VehicleRequest['vehicleType']
          > = [
            'compact',
            'hatchback',
            'sedan',
            'suv',
            'van',
            'truck',
            'luxury',
            'other',
          ];
          const normalizedVehicleType = String(
            spec.vehicleType,
          ).toLowerCase();
          nextVehicle.vehicleType =
            allowedVehicleTypes.includes(
              normalizedVehicleType as VehicleRequest['vehicleType'],
            )
              ? (normalizedVehicleType as VehicleRequest['vehicleType'])
              : 'other';
          nextVehicle.capacity = spec.capacity;
        }
      }

      return nextVehicle;
    });
  };

  const mutation = useMutation({
    mutationFn: async (data: VehicleRequest) => {
      const vehicle = await addVehicle(driverId, data);
      const uploadFailures: string[] = [];

      if (includeComplianceDocs) {
        if (
          cofFile &&
          cofData.cofNumber &&
          cofData.cofExpiryDate
        ) {
          try {
            await uploadVehicleComplianceDocument(
              vehicle.id,
              {
                documentType: 'cof',
                file: cofFile,
                cofNumber: cofData.cofNumber,
                cofExpiryDate: cofData.cofExpiryDate,
              },
            );
          } catch (err) {
            console.error('COF upload failed:', err);
            uploadFailures.push('COF upload failed');
          }
        }

        if (
          insuranceFile &&
          insuranceData.insuranceNumber &&
          insuranceData.insuranceProvider &&
          insuranceData.insuranceExpiryDate
        ) {
          try {
            await uploadVehicleComplianceDocument(
              vehicle.id,
              {
                documentType: 'insurance',
                file: insuranceFile,
                insuranceNumber:
                  insuranceData.insuranceNumber,
                insuranceProvider:
                  insuranceData.insuranceProvider,
                insuranceExpiryDate:
                  insuranceData.insuranceExpiryDate,
              },
            );
          } catch (err) {
            console.error('Insurance upload failed:', err);
            uploadFailures.push('Insurance upload failed');
          }
        }
      }

      return { vehicle, uploadFailures };
    },
    onSuccess: async ({ uploadFailures }) => {
      removeAddVehicleDraft(driverId);
      if (uploadFailures.length > 0) {
        await dialog.alert(
          `Vehicle added, but some compliance uploads failed. You can retry from the vehicle section.\n\n- ${uploadFailures.join(
            '\n- ',
          )}`,
        );
      }

      onSuccess();
    },
    onError: (err: Error) => setError(err.message),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.make || !form.model || !form.color) {
      setError(
        'Vehicle make, model and color are required when adding a vehicle.',
      );
      return;
    }

    if (includeComplianceDocs) {
      const wantsCof = Boolean(
        cofData.cofNumber ||
        cofData.cofExpiryDate ||
        cofFile,
      );
      const wantsInsurance = Boolean(
        insuranceData.insuranceNumber ||
        insuranceData.insuranceProvider ||
        insuranceData.insuranceExpiryDate ||
        insuranceFile,
      );

      if (wantsCof) {
        if (!cofData.cofNumber || !cofData.cofExpiryDate) {
          setError(
            'COF number and expiry date are required when uploading COF.',
          );
          return;
        }
        if (!cofFile) {
          setError('Please select a COF file to upload.');
          return;
        }
        if (cofUploadError) {
          setError(cofUploadError);
          return;
        }
      }

      if (wantsInsurance) {
        if (
          !insuranceData.insuranceNumber ||
          !insuranceData.insuranceProvider ||
          !insuranceData.insuranceExpiryDate
        ) {
          setError(
            'Insurance number, provider and expiry date are required when uploading Insurance.',
          );
          return;
        }
        if (!insuranceFile) {
          setError(
            'Please select an Insurance file to upload.',
          );
          return;
        }
        if (insuranceUploadError) {
          setError(insuranceUploadError);
          return;
        }
      }
    }

    mutation.mutate(form);
  };

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-3'}
      onClose={handleClose}
      size="lg"
    >
      <div
        className="w-full overflow-y-auto bg-white p-4 min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 gap-2 sm:flex-row sm:items-start sm:justify-between">
          <PageHeader
            title="Add Vehicle"
            subtitle="Capture vehicle information and optionally upload compliance documents now."
            right={
              <div className="flex flex-wrap items-center gap-2">
                {draftStatus ? (
                  <span className="text-xs text-muted-foreground">
                    {draftStatus}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={persistDraftNow}
                  className="btn-secondary text-xs"
                >
                  Save draft
                </button>
                <button
                  type="button"
                  onClick={clearDraft}
                  className="btn-secondary text-xs"
                >
                  Clear draft
                </button>
              </div>
            }
          />
        </div>

        {error ? (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-xs text-red-600">{error}</p>
          </div>
        ) : null}

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <div className="-mx-4 px-4 border-t border-border">
            <div className="my-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Vehicle Information
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Make *
                </label>
                <SelectorMenu
                  menuRef={makeMenu.menuRef}
                  isOpen={makeMenu.isOpen}
                  selectedLabel={selectedMakeLabel}
                  disabled={!catalogue.data}
                  options={makeOptions}
                  onToggle={makeMenu.toggleMenu}
                  onSelect={(value) => {
                    handleMakeChange(value);
                    makeMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {!catalogue.data && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {catalogue.isPending
                      ? 'Loading car assets…'
                      : 'Car assets could not be loaded.'}
                  </p>
                )}
                {catalogue.isError && (
                  <button
                    type="button"
                    className="btn-secondary text-xs mt-1"
                    onClick={() => void catalogue.refetch()}
                  >
                    Retry car assets
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Model *
                </label>
                <SelectorMenu
                  menuRef={modelMenu.menuRef}
                  isOpen={modelMenu.isOpen}
                  selectedLabel={selectedModelLabel}
                  options={modelOptions}
                  onToggle={modelMenu.toggleMenu}
                  onSelect={(value) => {
                    handleModelChange(value);
                    modelMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                  disabled={
                    !catalogue.data || !selectedMake
                  }
                />
                {!selectedMake ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Select a make first to see models
                  </p>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Year *
                </label>
                <InputControl
                  type="number"
                  required
                  value={form.year}
                  onChange={(e) =>
                    updateVehicleField(
                      'year',
                      parseInt(e.target.value, 10),
                    )
                  }
                  className="input"
                  min={2000}
                  max={new Date().getFullYear() + 1}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Color *
                </label>
                <SelectorMenu
                  menuRef={colorMenu.menuRef}
                  isOpen={colorMenu.isOpen}
                  selectedLabel={selectedColorLabel}
                  options={vehicleColorOptions}
                  onToggle={colorMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField('color', value);
                    colorMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  License Plate *
                </label>
                <InputControl
                  type="text"
                  required
                  value={form.licensePlate}
                  onChange={(e) =>
                    updateVehicleField(
                      'licensePlate',
                      toUpperCase(e.target.value),
                    )
                  }
                  className="input"
                  placeholder="ABC 123 GP"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Auto-formatted to UPPERCASE
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  License Plate Color *
                </label>
                <SelectorMenu
                  menuRef={licensePlateColorMenu.menuRef}
                  isOpen={licensePlateColorMenu.isOpen}
                  selectedLabel={licensePlateColorLabel}
                  options={LICENSE_PLATE_COLOR_OPTIONS}
                  onToggle={
                    licensePlateColorMenu.toggleMenu
                  }
                  onSelect={(value) => {
                    updateVehicleField(
                      'licensePlateColor',
                      value as VehicleRequest['licensePlateColor'],
                    );
                    licensePlateColorMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Vehicle Type *
                </label>
                <SelectorMenu
                  menuRef={vehicleTypeMenu.menuRef}
                  isOpen={vehicleTypeMenu.isOpen}
                  selectedLabel={vehicleTypeLabel}
                  options={VEHICLE_TYPE_OPTIONS}
                  onToggle={vehicleTypeMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField(
                      'vehicleType',
                      value as VehicleRequest['vehicleType'],
                    );
                    vehicleTypeMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {selectedMake && form.model ? (
                  <p className="mt-1 text-xs text-green-600">
                    Auto-selected based on model
                  </p>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Passenger Capacity *
                </label>
                <SelectorMenu
                  menuRef={capacityMenu.menuRef}
                  isOpen={capacityMenu.isOpen}
                  selectedLabel={capacityLabel}
                  options={PASSENGER_CAPACITY_OPTIONS}
                  onToggle={capacityMenu.toggleMenu}
                  onSelect={(value) => {
                    updateVehicleField(
                      'capacity',
                      parseInt(value, 10),
                    );
                    capacityMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
                {selectedMake && form.model ? (
                  <p className="mt-1 text-xs text-green-600">
                    Auto-selected based on model
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="-mx-4 px-4 border-t border-border">
            <div className="my-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Compliance Documents
                </h2>
                <p className="text-xs text-muted-foreground">
                  Certificate of Fitness & Insurance Badge
                </p>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <InputControl
                  type="checkbox"
                  checked={includeComplianceDocs}
                  onChange={(e) =>
                    setIncludeComplianceDocs(
                      e.target.checked,
                    )
                  }
                  className="w-4 h-4 text-primary-600 rounded focus:ring-primary-500"
                />
                <span className="text-xs text-muted-foreground">
                  Add documents now
                </span>
              </label>
            </div>

            {includeComplianceDocs ? (
              <div className="space-y-6">
                <div className="rounded-lg border border-border bg-gray-50 p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-md font-medium text-foreground">
                    <svg
                      className="w-5 h-5 text-blue-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    Certificate of Fitness (COF)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">
                        COF Number
                      </label>
                      <InputControl
                        type="text"
                        value={cofData.cofNumber || ''}
                        onChange={(e) =>
                          setCofData((current) => ({
                            ...current,
                            cofNumber: toUpperCase(
                              e.target.value,
                            ),
                          }))
                        }
                        className="input"
                        placeholder="COF-123456"
                      />
                    </div>
                    <DateInputField
                      label="COF Expiry Date"
                      value={cofData.cofExpiryDate || ''}
                      onChange={(value) =>
                        setCofData((current) => ({
                          ...current,
                          cofExpiryDate: value,
                        }))
                      }
                      inputClassName="input"
                      min={
                        new Date()
                          .toISOString()
                          .split('T')[0]
                      }
                    />
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-muted-foreground mb-1">
                        COF File (Image or PDF)
                      </label>
                      <InputControl
                        ref={cofInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) =>
                          validateAndSetFile(
                            e.target.files?.[0],
                            setCofFile,
                            setCofUploadError,
                            cofInputRef,
                          )
                        }
                        className="input"
                      />
                      {cofUploadError ? (
                        <p className="mt-1 text-xs text-red-600">
                          {cofUploadError}
                        </p>
                      ) : null}
                      <p className="mt-1 text-xs text-muted-foreground">
                        This will be uploaded after the
                        vehicle is created.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-gray-50 p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-md font-medium text-foreground">
                    <svg
                      className="w-5 h-5 text-green-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                      />
                    </svg>
                    Insurance Badge
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">
                        Insurance Number
                      </label>
                      <InputControl
                        type="text"
                        value={
                          insuranceData.insuranceNumber ||
                          ''
                        }
                        onChange={(e) =>
                          setInsuranceData((current) => ({
                            ...current,
                            insuranceNumber: toUpperCase(
                              e.target.value,
                            ),
                          }))
                        }
                        className="input"
                        placeholder="INS-123456"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">
                        Insurance Provider
                      </label>
                      <SelectorMenu
                        menuRef={
                          insuranceProviderMenu.menuRef
                        }
                        isOpen={
                          insuranceProviderMenu.isOpen
                        }
                        selectedLabel={
                          insuranceProviderLabel
                        }
                        options={insuranceProviderOptions}
                        onToggle={
                          insuranceProviderMenu.toggleMenu
                        }
                        onSelect={(value) => {
                          setInsuranceData((current) => ({
                            ...current,
                            insuranceProvider: value,
                          }));
                          insuranceProviderMenu.closeMenu();
                        }}
                        wrapperClassName="w-full"
                      />
                    </div>
                    <DateInputField
                      label="Insurance Expiry Date"
                      value={
                        insuranceData.insuranceExpiryDate ||
                        ''
                      }
                      onChange={(value) =>
                        setInsuranceData((current) => ({
                          ...current,
                          insuranceExpiryDate: value,
                        }))
                      }
                      inputClassName="input"
                      min={
                        new Date()
                          .toISOString()
                          .split('T')[0]
                      }
                    />
                    <div>
                      <label className="block text-xs font-medium text-muted-foreground mb-1">
                        Insurance File (Image or PDF)
                      </label>
                      <InputControl
                        ref={insuranceInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={(e) =>
                          validateAndSetFile(
                            e.target.files?.[0],
                            setInsuranceFile,
                            setInsuranceUploadError,
                            insuranceInputRef,
                          )
                        }
                        className="input"
                      />
                      {insuranceUploadError ? (
                        <p className="mt-1 text-xs text-red-600">
                          {insuranceUploadError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs text-amber-800">
                    <strong>Note:</strong> Documents added
                    here will require admin approval before
                    the driver can go online. Drivers must
                    have valid COF and Insurance documents
                    to accept rides.
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Compliance documents can be added later.
                Drivers cannot go online until documents are
                uploaded and approved.
              </p>
            )}
          </div>

          <div className={PANEL_BOTTOM_STYLE}>
            <button
              type="button"
              onClick={handleClose}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={mutation.isPending}
            >
              {mutation.isPending
                ? 'Adding...'
                : 'Add Vehicle'}
            </button>
          </div>
        </form>
      </div>
    </AdminSidePanel>
  );
}
