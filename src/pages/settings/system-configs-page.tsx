import { PhoneInputControl } from '@/components/phone-input-control';
import axios from 'axios';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useCallback, useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { ConfigSwitch, PromotionControls } from './driver-promotion-controls';
import { compareTableValues } from '../../utils/table-sort';
import { GoogleMapsLimitsSettings } from './google-maps-limits-settings';
import {
  FORM_LABEL_CLASS,
  InputControl,
  SearchInputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { useEffect, useMemo, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ConfigChangelogEntry,
  ConfigCatalogueEntry,
  ConfirmSystemChangesAuthError,
  ConfirmSystemChangesRequest,
  SettingsConfirmationUnavailableError,
  CreateUpdatePricingRuleDto,
  CreateUpdateSystemConfigurationDto,
  PendingPricingRuleChange,
  PendingSystemConfigurationChange,
  PricingRule,
  SystemConfiguration,
  checkSettingsConfirmationCapability,
  confirmSystemChanges,
  prepareSettingsConfirmation,
  resolveSettingsConfirmation,
  requiresKeyedConfirmation,
  QA_DUMMY_USER_PAIRS_KEY,
  QA_DUMMY_USERS_ENABLED_KEY,
  settingsConfirmationEnabled,
  getConfigCatalogue,
  getShortRidesChampionPreview,
  getPaymentProviders,
  getPricingRuleChangelog,
  getPricingRules,
  getStoredAdminLoginSessionId,
  isStoredAdminLogin,
  getSystemConfigurationChangelog,
  getSystemConfigurations,
  setPaymentProviderActive,
  subscribeAdminLoginChanges,
  getDriverAppVersionPolicy,
  getDriverAppVersionPolicyStatus,
  updateDriverAppVersionPolicy,
  type AdminDocumentSlug,
} from '../../api';
import { AdminDocumentPortal } from '../../components/admin-document-portal';
import {
  DateInputField,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  ScrollableTabNav,
  SelectorMenu,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  type ScrollableTabNavItem,
  type RowActionItem,
  CorporateBillingSettings,
  DataSelector,
  MetricsGrid,
  MetricsGridFive,
  MetricCard,
  InlineNotice,
  DataState,
  StatusPill,
  BorderedPageSection,
} from '../../components';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { useAuth } from '../../context/auth-context';
import { hasAdminTier } from '../../utils/admin-access';
import { UserFacingError } from '../../utils/user-facing-error';
import { adminQueryKeys } from '../../utils/admin-query';
import { formatDate, formatMKDecimal, formatMoney } from '../../utils/formatters';
import {
  finishDriverPromotionAttempt,
  hasDriverPromotionAttempt,
  rememberDriverPromotionAttempt,
  type DriverPromotionReview,
} from '../../utils/driver-promotions';
import {
  CHAINED_RIDE_ENABLED_DEFAULT,
  CHAINED_RIDE_MIN_PROGRESS_DEFAULT,
  CHAINED_RIDE_MIN_PROGRESS_MAX,
  CHAINED_RIDE_MIN_PROGRESS_MIN,
  DISPATCH_CHAINED_RIDE_ENABLED_KEY,
  DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
  DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY,
  DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY,
  DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS,
  MAPS_STOP_DOT_UX_STYLE_KEY,
  STOP_DOT_UX_STYLE_DEFAULT,
  STOP_DOT_UX_STYLE_OPTIONS,
  TRACK2_SYSTEM_CONFIG_METADATA,
  campaignCategory,
  configCategory,
  configOptionLabel,
  formatConfigDisplayValue,
  getConfigDisplayDescription,
  getConfigDisplayLabel,
  getDriverPromotionsConfigEdit,
  isCatalogueConfig,
  isStagedConfigCreate,
  isDriverPromotionsConfig,
  isTrack2ConfigKey,
  normalizeStopDotUxStyle,
  validateChainedRideEnabled,
  validateChainedRideMinProgressPercent,
  validateDriverPromotionsConfig,
  validateStopDotUxStyle,
  type StopDotUxStyle,
} from '../../utils/system-config-display';
import {
  discardPricingRuleUpdate,
  pricingRuleEditorDates,
  pricingUpdatesWithoutRule,
  stagePricingRuleDraft,
  type LocalPendingPricingChange,
} from '../../utils/pricing-rule-draft';
import {
  DEFAULT_STOP_SURCHARGE_PERCENT,
  STOP_SURCHARGE_NOT_A_NUMBER_MESSAGE,
  formatStopSurchargePercent,
  parseStopSurchargePercent,
  stopSurchargeInputFor,
  validateStopSurchargePercent,
} from '../../utils/stop-surcharge';
import {
  imageUploadSizeKey,
  imageUploadSizeUnits,
  validateImageUploadSize,
} from '../../utils/image-upload-config';
import type {
  DriverAppEnforcementMode,
  DriverAppVersionPolicy,
  User,
} from '../../types';
import { ClickableSelectorTab } from '../../components/clickable-selector-tabs';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { EcorideAddIcon } from '@/icons-barrel';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
  PANEL_BOTTOM_STYLE,
} from '@/components/shared-classes-2';

import {
  claimSettingsConfirmation,
  finishSettingsConfirmation,
  readSettingsConfirmation,
  subscribeSettingsConfirmation,
  withLegacySettingsLock,
} from '../../utils/admin-browser-storage';
import { createRequestId } from '../../utils/request-id';
import {
  CHAMPION_CATEGORY,
  formatChampionLocalDateTime,
  isChampionKey,
  reviewChampionRows,
  validateChampionValue,
} from '../../utils/short-rides-champion';

type TabType =
  | 'configs'
  | 'pricing'
  | 'corporate_billing'
  | 'mobile_money'
  | 'app_version'
  | 'maps_limits';
type ChangelogTarget =
  | { type: 'config'; key: string; title: string }
  | { type: 'pricing'; id: string; title: string };
type ConfigCategory = 'all' | string;

// The stop surcharge is held as text so an edited rule an older API returned
// without one can stay blank and be omitted from the request.
type PricingFormState = Omit<
  CreateUpdatePricingRuleDto,
  'stopSurchargePercent'
> & {
  stopSurchargePercent: string;
};

function watchAdminLoginEnd(isCurrentLogin: () => boolean, end: () => void) {
  const unsubscribe = subscribeAdminLoginChanges(() => {
    if (!isCurrentLogin()) end();
  });
  window.addEventListener('admin-logout', end);
  window.addEventListener('admin-auth-expired', end);
  return () => {
    unsubscribe();
    window.removeEventListener('admin-logout', end);
    window.removeEventListener('admin-auth-expired', end);
  };
}

const RIDE_TYPE_LABELS: Record<string, string> = {
  ecoride_fast: 'Ecoride Fast',
  ecoride_luxury: 'Ecoride Luxury',
};

const pricingRideTypeOptions = Object.entries(RIDE_TYPE_LABELS).map(
  ([value, label]) => ({ value, label }),
);

// Mirrors the API's AutomaticTripConfiguration keys and bounds.

const AUTOMATIC_TRIP_ALLOWED_DRIVERS_KEY =
  'DriverAutomaticTripTransitions:AllowedDriverIds';
const AUTOMATIC_TRIP_ROLLOUT_MODE_KEY =
  'DriverAutomaticTripTransitions:RolloutMode';
const AUTOMATIC_TRIP_FLAG_KEYS = [
  'Features:DriverAutomaticTripTransitionsEnabled',
  'Features:DriverAutomaticTripTransitionsObserveOnly',
];
const AUTOMATIC_TRIP_LIMITS: Record<
  string,
  {
    min: number;
    max: number;
    whole: boolean;
    label: string;
    unit: string;
  }
> = {
  'AutomaticTrip:StopDwellSeconds': {
    min: 10,
    max: 120,
    whole: true,
    label: 'Stop duration',
    unit: 'seconds',
  },
  'AutomaticTrip:StopSpeedKmh': {
    min: 1,
    max: 15,
    whole: false,
    label: 'Stopped speed',
    unit: 'km/h',
  },
  'AutomaticTrip:ZoneRadiusMeters': {
    min: 30,
    max: 300,
    whole: true,
    label: 'Zone radius',
    unit: 'metres',
  },
  'AutomaticTrip:DropoffDepartureMeters': {
    min: 50,
    max: 1000,
    whole: true,
    label: 'Drop-off departure distance',
    unit: 'metres',
  },
  'AutomaticTrip:DepartureSpeedKmh': {
    min: 5,
    max: 60,
    whole: false,
    label: 'Pickup departure speed',
    unit: 'km/h',
  },
  'AutomaticTrip:PickupProgressPercent': {
    min: 10,
    max: 90,
    whole: true,
    label: 'Pickup confirmation progress',
    unit: 'percent',
  },
  'AutomaticTrip:CountdownSeconds': {
    min: 5,
    max: 45,
    whole: true,
    label: 'Countdown',
    unit: 'seconds',
  },
  'AutomaticTrip:MaximumAccuracyMeters': {
    min: 5,
    max: 50,
    whole: true,
    label: 'Maximum GPS accuracy',
    unit: 'metres',
  },
};
const DRIVER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isAutomaticTripConfig(key: string): boolean {
  return (
    key === AUTOMATIC_TRIP_ALLOWED_DRIVERS_KEY ||
    key === AUTOMATIC_TRIP_ROLLOUT_MODE_KEY ||
    AUTOMATIC_TRIP_FLAG_KEYS.includes(key) ||
    key in AUTOMATIC_TRIP_LIMITS
  );
}

function requiresSuperAdminConfig(
  key: string,
  category?: string | null,
): boolean {
  return (
    category === 'Disbursements' ||
    requiresKeyedConfirmation(key) ||
    key.startsWith('SpecialRewards:') ||
    isChampionKey(key) ||
    isDriverPromotionsConfig(key) ||
    key.startsWith('MostRidesCampaign:') ||
    // Owner decision: penalty money settings, enforced by the API too.
    key.startsWith('CancellationPenalty:') ||
    key.startsWith('DriverAutoRating:') ||
    // Automatic trips move fare cutoffs.
    isAutomaticTripConfig(key) ||
    key.startsWith('AutomaticTrip:') ||
    // Ride action settings move fares (free cancellation, early end, repricing radius); the API enforces it too.
    category === 'Ride Actions' ||
    key.startsWith('RideActions:') ||
    key === 'RideStops:CompletionRadiusMeters' ||
    key === 'Safety:DistressPhoneNumber'
  );
}

// Mirrors the API's WaitingFeePolicy.Validate so admins see the error beside the field.
function validateWaitingFeeValue(
  configKey: string,
  value: string,
): string | null {
  const text = value.trim();
  const whole = /^[0-9]+$/.test(text) ? Number(text) : Number.NaN;
  switch (configKey) {
    case 'WaitingFee:Enabled':
      return text === 'true' || text === 'false'
        ? null
        : 'Use true or false for this feature flag.';
    case 'WaitingFee:FreeMinutes':
      return whole >= 1 && whole <= 30
        ? null
        : 'Free waiting must be a whole number from 1 to 30 minutes.';
    case 'WaitingFee:Tier1MaxMinutes':
      return whole >= 1 && whole <= 120
        ? null
        : 'First tier must be a whole number from 1 to 120 minutes.';
    case 'WaitingFee:Tier1Amount':
    case 'WaitingFee:Tier2Amount': {
      const amount = Number(text);
      return text !== '' &&
        Number.isFinite(amount) &&
        amount >= 0 &&
        amount <= 100000
        ? null
        : 'Waiting fee must be an MWK amount from 0 to 100,000.';
    }
    default:
      return null;
  }
}

// Mirrors the API's CancellationPenaltyPolicy. Each setting is read from the
// ride-type key CancellationPenalty:{rideType}:{Setting} first, then the global
// CancellationPenalty:{Setting}; both are ordinary system configurations.
const PENALTY_PREFIX = 'CancellationPenalty:';
const PENALTY_ENABLED_SETTING = 'Enabled' as const;
const PENALTY_SETTINGS = [
  PENALTY_ENABLED_SETTING,
  'ServiceFarePercent',
  'BaseSource',
  'FixedBaseAmount',
  'ApproachThresholdPercent',
  'FreeWindowSeconds',
  'LateArrivalGraceSeconds',
] as const;
type PenaltySetting = (typeof PENALTY_SETTINGS)[number];
type PenaltyValues = Record<PenaltySetting, string>;
const PENALTY_SETTING_INFO: Record<
  PenaltySetting,
  { label: string; dataType: string; defaultValue: string }
> = {
  Enabled: {
    label: 'Rider cancellation penalty',
    dataType: 'bool',
    defaultValue: 'false',
  },
  ServiceFarePercent: {
    label: 'Service fare share (%)',
    dataType: 'decimal',
    defaultValue: '5',
  },
  BaseSource: {
    label: 'Penalty base',
    dataType: 'string',
    defaultValue: 'pricing_rule_base_fare',
  },
  FixedBaseAmount: {
    label: 'Fixed base (MWK)',
    dataType: 'decimal',
    defaultValue: '2500',
  },
  ApproachThresholdPercent: {
    label: 'Approach threshold (%)',
    dataType: 'decimal',
    defaultValue: '50',
  },
  FreeWindowSeconds: {
    label: 'Free cancellation window (seconds)',
    dataType: 'int',
    defaultValue: '180',
  },
  LateArrivalGraceSeconds: {
    label: 'Late arrival grace (seconds)',
    dataType: 'int',
    defaultValue: '600',
  },
};

function penaltyKey(setting: PenaltySetting, rideType?: string): string {
  return rideType
    ? `${PENALTY_PREFIX}${rideType}:${setting}`
    : `${PENALTY_PREFIX}${setting}`;
}

// Mirrors the API's CancellationPenaltyPolicy.Validate bounds.
function validatePenaltyValue(setting: string, value: string): string | null {
  const text = value.trim();
  // Plain digits only, as decimal.TryParse(NumberStyles.Number) needs;
  // Number() would also accept 1e2 and 0x10.
  const number = /^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)
    ? Number(text)
    : Number.NaN;
  switch (setting) {
    case 'Enabled':
      return text === 'true' || text === 'false'
        ? null
        : 'Use true or false for this feature flag.';
    case 'ServiceFarePercent':
    case 'ApproachThresholdPercent':
      return Number.isFinite(number) && number >= 0 && number <= 100
        ? null
        : 'Use a percentage from 0 to 100.';
    case 'FixedBaseAmount':
      return Number.isFinite(number) && number >= 0 && number <= 100000
        ? null
        : 'Use an MWK amount from 0 to 100,000.';
    case 'BaseSource':
      return text === 'pricing_rule_base_fare' || text === 'fixed'
        ? null
        : 'Use pricing_rule_base_fare or fixed.';
    case 'FreeWindowSeconds':
      return /^[0-9]+$/.test(text) && number >= 0 && number <= 1800
        ? null
        : 'Use whole seconds from 0 to 1,800.';
    case 'LateArrivalGraceSeconds':
      return /^[0-9]+$/.test(text) && number >= 0 && number <= 3600
        ? null
        : 'Use whole seconds from 0 to 3,600.';
    default:
      return 'Unknown cancellation penalty setting.';
  }
}

const WAITING_FEE_FIELDS = [
  {
    key: 'WaitingFee:FreeMinutes',
    label: 'Free waiting (minutes)',
    dataType: 'int',
    defaultValue: '5',
  },
  {
    key: 'WaitingFee:Tier1MaxMinutes',
    label: 'First fee tier (minutes)',
    dataType: 'int',
    defaultValue: '15',
  },
  {
    key: 'WaitingFee:Tier1Amount',
    label: 'First tier fee (MWK)',
    dataType: 'decimal',
    defaultValue: '2500',
  },
  {
    key: 'WaitingFee:Tier2Amount',
    label: 'Second tier fee (MWK)',
    dataType: 'decimal',
    defaultValue: '5000',
  },
] as const;
const WAITING_FEE_ENABLED_KEY = 'WaitingFee:Enabled';

function formatWindowSeconds(value: string): string {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return value;
  return seconds > 0 && seconds % 60 === 0
    ? `${seconds / 60} min`
    : `${seconds} s`;
}

function FlagBadge({ on }: { on: boolean }) {
  return (
    <StatusPill status={on ? 'active' : 'inactive'}>
      {on ? 'On' : 'Off'}
    </StatusPill>
  );
}

function isValidNonZeroUuid(value: string): boolean {
  const compact = value.replace(/-/g, '');
  return (
    (DRIVER_ID_PATTERN.test(value) || /^[0-9a-f]{32}$/i.test(value)) &&
    !/^0{32}$/.test(compact)
  );
}

function validateQaDummyUserPairs(
  dataType: string,
  value: string,
): string | null {
  if (dataType.trim().toLowerCase() !== 'string') {
    return 'Acceptance account pairs must use the string data type.';
  }
  if (!value.trim()) {
    return null;
  }

  const seenMembers = new Set<string>();
  const lines = value.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) continue;

    const parts = line.split(':');
    if (parts.length !== 2) {
      return `Line ${index + 1}: enter a valid rider user UUID:driver user UUID pair.`;
    }

    const riderId = parts[0].trim();
    const driverId = parts[1].trim();
    if (!isValidNonZeroUuid(riderId) || !isValidNonZeroUuid(driverId)) {
      return `Line ${index + 1}: enter a valid rider user UUID:driver user UUID pair.`;
    }

    const riderKey = riderId.replace(/-/g, '').toLowerCase();
    const driverKey = driverId.replace(/-/g, '').toLowerCase();
    if (riderKey === driverKey) {
      return `Line ${index + 1}: rider and driver user UUIDs must be different.`;
    }
    if (seenMembers.has(riderKey) || seenMembers.has(driverKey)) {
      return `Line ${index + 1}: each rider and driver user UUID can only appear once.`;
    }
    seenMembers.add(riderKey);
    seenMembers.add(driverKey);
  }

  return null;
}

const CONFIRM_CHANGES_FALLBACK_ERROR = 'Failed to confirm pending changes.';

const RECOGNIZED_CONFIRM_ERRORS: Record<string, string> = {
  'Acceptance account pairs must contain unique rider user UUID:driver user UUID pairs, one per line.':
    'Acceptance account pairs must contain unique rider user UUID:driver user UUID pairs, one per line.',
  'Acceptance dummy users requires a boolean value and bool data type.':
    'Acceptance dummy users requires a boolean value and bool data type.',
};

function formatSafeServerConflicts(conflicts: unknown): string | null {
  if (!Array.isArray(conflicts)) return null;
  const safe = Array.from(
    new Set(conflicts.map((entry) => {
      if (typeof entry !== 'string') return CONFIRM_CHANGES_FALLBACK_ERROR;
      if (entry.startsWith('Short Rides Champion: ') || entry.startsWith('Most rides: ')) return entry;
      if (entry === 'Most rides management is unavailable until the campaign workers finish upgrading.')
        return 'Most Rides settings are temporarily unavailable during the upgrade.';
      return Object.prototype.hasOwnProperty.call(RECOGNIZED_CONFIRM_ERRORS, entry)
        ? RECOGNIZED_CONFIRM_ERRORS[entry]
        : CONFIRM_CHANGES_FALLBACK_ERROR;
    })),
  );
  return safe.length > 0 ? safe.join(' | ') : null;
}

function getConfirmChangesErrorMessage(error: unknown): string {
  if (error instanceof ConfirmSystemChangesAuthError || error instanceof SettingsConfirmationUnavailableError) return error.message;
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status !== undefined && status >= 500) {
      return CONFIRM_CHANGES_FALLBACK_ERROR;
    }
    const data = error.response?.data;
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      const conflictSummary = formatSafeServerConflicts(record.conflicts);
      if (conflictSummary) return conflictSummary;
      if (
        record.errors &&
        typeof record.errors === 'object' &&
        !Array.isArray(record.errors)
      ) {
        const validationSummary = formatSafeServerConflicts(
          Object.values(record.errors as Record<string, unknown>).flat(),
        );
        if (validationSummary) return validationSummary;
      }
    }
    return CONFIRM_CHANGES_FALLBACK_ERROR;
  }
  if (error instanceof UserFacingError) {
    return (
      formatSafeServerConflicts([error.message]) ?? CONFIRM_CHANGES_FALLBACK_ERROR
    );
  }
  return CONFIRM_CHANGES_FALLBACK_ERROR;
}

function validateConfigValue(
  configKey: string,
  dataType: string,
  value: string,
): string | null {
  if (configKey.startsWith('MostRidesCampaign:')) {
    return validateChampionValue(configKey.replace('MostRidesCampaign:', 'ShortRidesChampion:'), dataType, value)
      ?.replace('Short Rides Champion', 'Most Rides') ?? null;
  }
  if (isChampionKey(configKey)) {
    return validateChampionValue(configKey, dataType, value);
  }
  if (isDriverPromotionsConfig(configKey)) {
    return validateDriverPromotionsConfig(configKey, value);
  }
  if (configKey === QA_DUMMY_USER_PAIRS_KEY) {
    return validateQaDummyUserPairs(dataType, value);
  }
  if (configKey.startsWith(PENALTY_PREFIX))
    return validatePenaltyValue(
      configKey.slice(configKey.lastIndexOf(':') + 1),
      value,
    );
  if (configKey === AUTOMATIC_TRIP_ALLOWED_DRIVERS_KEY) {
    // Blank uses the deployment list.
    const ids = value.split(/[\s,;]+/).filter(Boolean);
    if (ids.length > 200) return 'Enter at most 200 driver IDs.';
    const invalid = ids.find(
      (id) =>
        !DRIVER_ID_PATTERN.test(id) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id),
    );
    return invalid
      ? `'${invalid}' is not a valid driver ID. Use comma-separated driver IDs.`
      : null;
  }
  const automaticTripLimit = AUTOMATIC_TRIP_LIMITS[configKey];
  if (automaticTripLimit) {
    const { min, max, whole, label, unit } = automaticTripLimit;
    const number = Number(value);
    if (
      !value.trim() ||
      !Number.isFinite(number) ||
      (whole && !Number.isInteger(number)) ||
      number < min ||
      number > max
    ) {
      return whole
        ? `${label} must be a whole number from ${min} to ${max} ${unit}.`
        : `${label} must be from ${min} to ${max} ${unit}.`;
    }
  }
  if (configKey.startsWith('Analytics:')) {
    if (configKey === 'Analytics:Exports:PersistenceMode')
      return dataType === 'string' && ['expiring', 'permanent'].includes(value)
        ? null
        : 'Choose expiring or permanent using the string data type.';
    const limits: Record<string, number> = {
      'Analytics:Exports:RetentionHours': 876000,
      'Analytics:Exports:MaxRows': 1000000,
      'Analytics:Exports:ConcurrentWorkers': 16,
      'Analytics:Exports:TimeoutMinutes': 1440,
      'Analytics:Exports:MaxAttempts': 10,
      'Analytics:Queries:TimeoutSeconds': 600,
      'Analytics:Graphs:MaxPerReport': 48,
      'Analytics:Graphs:MaxPoints': 10000,
    };
    const maximum = limits[configKey];
    return maximum &&
      dataType === 'int' &&
      /^[0-9]+$/.test(value) &&
      Number(value) >= 1 &&
      Number(value) <= maximum
      ? null
      : `Use the int data type and a whole number from 1 to ${maximum ?? 'the catalogue limit'}.`;
  }
  if (configKey === 'Payments:MobileMoneyConfirmationTimeoutSeconds') {
    const seconds = Number(value);
    return dataType === 'int' &&
      /^[0-9]+$/.test(value.trim()) &&
      Number.isInteger(seconds) &&
      seconds >= 1 &&
      seconds <= 3600
      ? null
      : 'Enter whole seconds from 1 to 3600 using the int data type.';
  }
  if (
    configKey === 'Payments:OverdrivePaymentSelectionTimeoutSeconds' ||
    configKey === 'Payments:MethodReselectionTimeoutSeconds'
  ) {
    const seconds = Number(value);
    return dataType === 'int' &&
      /^[0-9]+$/.test(value.trim()) &&
      Number.isInteger(seconds) &&
      seconds >= 1 &&
      seconds <= 300
      ? null
      : 'Enter whole seconds from 1 to 300 using the int data type.';
  }
  if (configKey === imageUploadSizeKey)
    return validateImageUploadSize(value, dataType);
  if (configKey.startsWith('WaitingFee:'))
    return validateWaitingFeeValue(configKey, value);
  if (
    configKey === 'Sms:MalawiPhoneNumberSmsRouter' &&
    !["Africa's Talking", 'Twilio'].includes(value)
  ) {
    return "Choose Africa's Talking or Twilio for Malawi phone verification.";
  }
  if (
    configKey === AUTOMATIC_TRIP_ROLLOUT_MODE_KEY &&
    !['Pilot', 'AllDrivers'].includes(value)
  ) {
    return 'Use Pilot or AllDrivers for the rollout mode.';
  }
  if (configKey === 'NotifyPrimaryAdminOperations') {
    if (!value.trim()) return null;
    const addresses = value.split(',').map((address) => address.trim());
    if (addresses.length > 20) return 'Enter at most 20 email addresses.';
    if (
      addresses.some(
        (address) =>
          address.length > 254 ||
          !/^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/.test(address),
      )
    ) {
      return 'Enter valid email addresses separated by commas, without display names or empty entries.';
    }
    return null;
  }
  if (configKey === MAPS_STOP_DOT_UX_STYLE_KEY) {
    return validateStopDotUxStyle(value);
  }
  if (configKey === DISPATCH_CHAINED_RIDE_ENABLED_KEY) {
    return validateChainedRideEnabled(value);
  }
  if (configKey === DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY) {
    return validateChainedRideMinProgressPercent(value);
  }
  if (
    configKey === 'DriverPresence:OnlinePresenceType' &&
    !['Persist', 'Normal', 'Strict'].includes(value)
  ) {
    return 'Choose Persist, Normal or Strict.';
  }
  if (
    [
      'Dispatch:FirstRoundMinutes',
      'Dispatch:RetryRoundMinutes',
      'Dispatch:PreferredFirstRoundMinutes',
      'Dispatch:MaxRedispatches',
    ].includes(configKey)
  ) {
    const number = Number(value);
    const retryCount = configKey === 'Dispatch:MaxRedispatches';
    if (
      !/^\d+$/.test(value.trim()) ||
      !Number.isInteger(number) ||
      number < (retryCount ? 0 : 1) ||
      number > (retryCount ? 3 : 20)
    ) {
      return retryCount
        ? 'Choose 0 to 3 redispatches.'
        : 'Choose a whole number of minutes from 1 to 20.';
    }
  }
  if (configKey === 'DriverPresence:OnlineDurationHours') {
    const hours = Number(value);
    if (
      !/^\d+$/.test(value.trim()) ||
      !Number.isInteger(hours) ||
      hours < 1 ||
      hours > 168
    ) {
      return 'Driver online duration must be a whole number of hours from 1 to 168.';
    }
  }
  if (configKey === 'Disbursements:MethodChangeCooldownHours') {
    return /^\d+$/.test(value.trim())
      ? null
      : 'Enter a non-negative whole number of hours.';
  }

  if (
    configKey === 'Safety:DistressPhoneNumber' &&
    !/^\+[1-9][0-9 ()-]{7,20}$/.test(value)
  ) {
    return 'Enter the distress number in international format, for example +265 893 236 026.';
  }

  if (
    configKey.startsWith('Support:') &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  ) {
    return 'Enter a valid support email address.';
  }

  if (dataType === 'bool' && value !== 'true' && value !== 'false') {
    return 'Boolean values must be either true or false.';
  }

  if (dataType === 'int') {
    const parsed = Number(value);
    if (!Number.isInteger(parsed)) {
      return 'Integer values must be whole numbers.';
    }
  }

  if (dataType === 'decimal') {
    const parsed = Number(value);
    if (Number.isNaN(parsed)) {
      return 'Decimal values must be numeric.';
    }
  }

  return null;
}

function StopDotStylePreviewChips({
  selectedStyle,
  onSelect,
  disabled = false,
  compact = false,
}: {
  selectedStyle: StopDotUxStyle;
  onSelect: (style: StopDotUxStyle) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={`grid gap-2 ${compact ? 'mt-2 grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}
      role="radiogroup"
      aria-label="Map marker style preview options"
    >
      {STOP_DOT_UX_STYLE_OPTIONS.map((option) => {
        const isSelected = selectedStyle === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled}
            onClick={() => onSelect(option.value)}
            className={`rounded-lg border p-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50 ${
              isSelected
                ? 'border-teal-600 bg-teal-50/70 dark:border-teal-400 dark:bg-teal-950/30'
                : 'border-border bg-card hover:bg-muted/40'
            }`}
          >
            <div className="mb-2 flex h-12 items-center justify-center rounded-md bg-muted/60 px-2">
              {option.value === 'PulsingDot' ? (
                <svg
                  viewBox="0 0 116 40"
                  className="h-9 w-full max-w-[116px]"
                  aria-hidden="true"
                >
                  <path
                    d="M12 31 Q52 24 96 15"
                    fill="none"
                    stroke="#0643DD"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <rect
                    x="44"
                    y="17"
                    width="10"
                    height="10"
                    rx="2.5"
                    fill="#15803D"
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                  />
                  <ellipse
                    cx="96"
                    cy="15"
                    rx="15"
                    ry="8"
                    fill="rgba(15, 118, 110, 0.22)"
                  />
                  <ellipse
                    cx="96"
                    cy="15"
                    rx="9.5"
                    ry="5"
                    fill="rgba(15, 118, 110, 0.35)"
                  />
                  <ellipse
                    cx="96"
                    cy="15"
                    rx="5"
                    ry="3"
                    fill="#0F766E"
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                  />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 116 40"
                  className="h-9 w-full max-w-[116px]"
                  aria-hidden="true"
                >
                  <path
                    d="M12 31 Q52 24 96 18"
                    fill="none"
                    stroke="#0643DD"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <rect
                    x="44"
                    y="17"
                    width="10"
                    height="10"
                    rx="2.5"
                    fill="#15803D"
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                  />
                  <line
                    x1="96"
                    y1="14"
                    x2="96"
                    y2="24"
                    stroke="#1E293B"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="96"
                    cy="10"
                    r="6"
                    fill="#EF4444"
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                  />
                  <circle cx="94" cy="8.5" r="1.6" fill="#FFFFFF" opacity="0.8" />
                </svg>
              )}
            </div>
            <div className="flex items-center justify-between gap-1.5">
              <span
                className={`text-xs font-medium ${
                  isSelected
                    ? 'text-teal-800 dark:text-teal-200'
                    : 'text-foreground'
                }`}
              >
                {option.shortLabel}
                {isSelected ? ' · Active' : ''}
              </span>
              {option.isDefault ? (
                <StatusPill status="info">Default</StatusPill>
              ) : null}
            </div>
            {!compact ? (
              <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                {option.description}
              </p>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function ConfigValueInput({
  configKey,
  dataType,
  value,
  onChange,
  helpText,
  ariaInvalid,
  ariaDescribedBy,
}: {
  helpText?: string;
  configKey: string;
  dataType: string;
  value: string;
  onChange: (nextValue: string) => void;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}) {
  if (isDriverPromotionsConfig(configKey)) {
    return (
      <DataSelector
        ariaLabel={getConfigDisplayLabel(configKey)}
        value={value}
        onChange={onChange}
        helpText={helpText}
        options={configKey === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY
          ? DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS
          : [
              { value: 'true', label: 'True' },
              { value: 'false', label: 'False' },
            ]}
      />
    );
  }
  if (configKey === QA_DUMMY_USER_PAIRS_KEY) {
    return (
      <TextAreaControl
        helpText={helpText}
        helpTitle={configKey}
        aria-label="Acceptance rider and driver user pairs"
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={4}
        className="input-corporate"
        placeholder="rider user UUID:driver user UUID, one pair per line"
      />
    );
  }
  if (configKey === 'Analytics:Exports:PersistenceMode')
    return (
      <DataSelector
        helpText={helpText}
        ariaLabel="Export persistence"
        value={value}
        onChange={onChange}
        options={[
          {
            value: 'expiring',
            label: 'Expiring — use retention duration',
          },
          {
            value: 'permanent',
            label: 'Permanent — keep indefinitely',
          },
        ]}
      />
    );
  if (configKey === imageUploadSizeKey) {
    return (
      <InputControl
        helpText={helpText}
        helpTitle={configKey}
        aria-label="Maximum image upload size"
        type="number"
        step="any"
        min="0"
        className="input-corporate"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    );
  }
  if (configKey === 'Sms:MalawiPhoneNumberSmsRouter') {
    return (
      <DataSelector
        helpText={helpText}
        ariaLabel="Malawi Phone Number SMS Router"
        value={value}
        onChange={onChange}
        options={[
          {
            value: "Africa's Talking",
            label: "Africa's Talking",
          },
          { value: 'Twilio', label: 'Twilio' },
        ]}
      />
    );
  }
  if (configKey === AUTOMATIC_TRIP_ROLLOUT_MODE_KEY) {
    return (
      <DataSelector
        helpText={helpText}
        ariaLabel="Automatic trips: rollout mode"
        value={value}
        onChange={onChange}
        options={[
          { value: 'Pilot', label: 'Pilot' },
          { value: 'AllDrivers', label: 'AllDrivers' },
        ]}
      />
    );
  }
  if (configKey === 'NotifyPrimaryAdminOperations') {
    return (
      <InputControl
        helpText={helpText}
        helpTitle={configKey}
        aria-label="Primary admin operations emails"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="operations@example.com, manager@example.com"
      />
    );
  }
  if (configKey === AUTOMATIC_TRIP_ALLOWED_DRIVERS_KEY) {
    // Not required: blank falls back to the deployment list.
    return (
      <InputControl
        helpText={helpText}
        helpTitle={configKey}
        aria-label="Automatic trip pilot driver IDs"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Driver ID, driver ID"
      />
    );
  }
  if (configKey === MAPS_STOP_DOT_UX_STYLE_KEY) {
    const selectedStyle = normalizeStopDotUxStyle(value);
    return (
      <div>
        <DataSelector
          helpText={helpText}
          ariaLabel="Stop-Dot & Marker UX Style"
          value={selectedStyle}
          onChange={onChange}
          options={STOP_DOT_UX_STYLE_OPTIONS.map((option) => ({
            value: option.value,
            label: option.label,
          }))}
        />
        <StopDotStylePreviewChips
          selectedStyle={selectedStyle}
          onSelect={onChange}
          compact
        />
      </div>
    );
  }
  if (configKey === DISPATCH_CHAINED_RIDE_ENABLED_KEY) {
    return (
      <DataSelector
        helpText={helpText}
        ariaLabel="Chained Ride Dispatch Enabled"
        value={value.trim().toLowerCase() === 'true' ? 'true' : 'false'}
        onChange={onChange}
        options={[
          { value: 'true', label: 'True' },
          { value: 'false', label: 'False' },
        ]}
      />
    );
  }
  if (configKey === DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY) {
    return (
      <InputControl
        helpText={helpText}
        helpTitle={configKey}
        aria-label="Chained ride minimum progress percent"
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        type="number"
        step="1"
        min={CHAINED_RIDE_MIN_PROGRESS_MIN}
        max={CHAINED_RIDE_MIN_PROGRESS_MAX}
        className="input-corporate"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    );
  }
  if (configKey === 'DriverPresence:OnlinePresenceType') {
    return (
      <DataSelector
        helpText={helpText}
        ariaLabel="Online Presence Type"
        value={value}
        onChange={onChange}
        options={['Persist', 'Normal', 'Strict'].map((mode) => ({
          value: mode,
          label: mode,
        }))}
      />
    );
  }
  if (configKey === 'Safety:DistressPhoneNumber') {
    return (
      <PhoneInputControl
        aria-label="Distress phone number"
        value={value}
        onChange={onChange}
        required
      />
    );
  }

  if (
    configKey === 'Disbursements:Cadence' ||
    configKey === 'DriverAutoRating:Cadence'
  ) {
    return (
      <DataSelector
        helpText={helpText}
        ariaLabel="Configuration value"
        value={value}
        onChange={onChange}
        options={[
          { value: 'daily', label: 'daily' },
          { value: 'weekly', label: 'weekly' },
          { value: 'hourly', label: 'hourly' },
          ...(configKey === 'Disbursements:Cadence'
            ? [
                {
                  value: 'instant',
                  label: 'instant (1 minute after completion)',
                },
              ]
            : []),
        ]}
      />
    );
  }

  if (
    configKey === 'Disbursements:WeeklyRunDay' ||
    configKey === 'DriverAutoRating:WeeklyRunDay'
  ) {
    return (
      <DataSelector
        helpText={helpText}
        ariaLabel="Configuration value"
        value={value}
        onChange={onChange}
        options={[
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
          'Sunday',
        ].map((day) => ({
          value: day,
          label: day,
        }))}
      />
    );
  }

  if (
    configKey === 'Disbursements:RunLocalTime' ||
    configKey === 'DriverAutoRating:RunLocalTime'
  ) {
    return (
      <DateInputField
        label="Configuration value"
        labelClassName="sr-only"
        type="time"
        value={value}
        onChange={onChange}
        required
      />
    );
  }

  if (dataType === 'bool') {
    return (
      <DataSelector
        helpText={helpText}
        ariaLabel="Configuration value"
        value={value}
        onChange={onChange}
        options={[
          { value: 'true', label: 'True' },
          { value: 'false', label: 'False' },
        ]}
      />
    );
  }

  if (dataType === 'int') {
    return (
      <InputControl
        helpText={helpText}
        helpTitle={configKey}
        aria-label="Configuration value"
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        type="number"
        step="1"
        min={
          configKey === 'Dispatch:MaxRedispatches'
            ? 0
            : [
                  'Dispatch:FirstRoundMinutes',
                  'Dispatch:RetryRoundMinutes',
                  'Dispatch:PreferredFirstRoundMinutes',
                ].includes(configKey)
              ? 1
              : undefined
        }
        max={
          configKey === 'Dispatch:MaxRedispatches'
            ? 3
            : [
                  'Dispatch:FirstRoundMinutes',
                  'Dispatch:RetryRoundMinutes',
                  'Dispatch:PreferredFirstRoundMinutes',
                ].includes(configKey)
              ? 20
              : undefined
        }
        className="input-corporate"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    );
  }

  if (dataType === 'decimal') {
    return (
      <InputControl
        helpText={helpText}
        helpTitle={configKey}
        aria-label="Configuration value"
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        type="number"
        step="0.01"
        className="input-corporate"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    );
  }

  return (
    <InputControl
      helpText={helpText}
      helpTitle={configKey}
      aria-label="Configuration value"
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      type="text"
      className="input-corporate"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      required
    />
  );
}

function ConfigValue({
  configKey,
  value,
}: {
  configKey?: string;
  value: string;
}) {
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === 'false') {
    return (
      <StatusPill status={normalized === 'true' ? 'active' : 'inactive'}>
        {normalized === 'true' ? 'True' : 'False'}
      </StatusPill>
    );
  }
  return <>{configKey ? formatConfigDisplayValue(configKey, value) : value}</>;
}

function formatChangelogLine(entry: ConfigChangelogEntry) {
  const oldVal = entry.oldValue ?? '—';
  const newVal = entry.newValue ?? '—';
  return `${entry.action.toUpperCase()}: ${oldVal} -> ${newVal}`;
}

export default function SystemConfigsPage() {
  const { user, isAuthenticated } = useAuth();
  const loginSessionId = useSyncExternalStore(
    subscribeAdminLoginChanges,
    getStoredAdminLoginSessionId,
  );
  const sessionKey = JSON.stringify([user?.id, loginSessionId]);
  return isAuthenticated && user && isStoredAdminLogin(loginSessionId, user.id) ? (
    <SystemConfigsForAdmin
      key={sessionKey}
      user={user}
      loginSessionId={loginSessionId}
      sessionKey={sessionKey}
    />
  ) : null;
}

const EMPTY_CONFIG_DRAFTS: PendingSystemConfigurationChange[] = [];
const EMPTY_PRICING_DRAFTS: LocalPendingPricingChange[] = [];

function SystemConfigsForAdmin({
  user,
  loginSessionId,
  sessionKey,
}: {
  user: User;
  loginSessionId: string | null;
  sessionKey: string;
}) {
  const panelTitleId = useId();
  const dialog = useAdminDialog();
  const confirmInFlight = useRef(false);
  const refreshInFlight = useRef<AbortSignal | null>(null);
  const sessionSignal = useRef<AbortSignal | null>(null);
  const queryClient = useQueryClient();
  const confirmedRowsKeys = useMemo(
    () => [
      [...adminQueryKeys.configs.system, sessionKey],
      [...adminQueryKeys.configs.pricing, sessionKey],
    ] as const,
    [sessionKey],
  );
  const [systemConfigsKey, pricingRulesKey] = confirmedRowsKeys;
  const adminId = user.id;
  const isCurrentLogin = useCallback(
    () => isStoredAdminLogin(loginSessionId, adminId),
    [adminId, loginSessionId],
  );
  const isCurrentSession = useCallback(
    (signal: AbortSignal) => !signal.aborted && isCurrentLogin(),
    [isCurrentLogin],
  );
  const [confirmation, setConfirmation] = useState<
    Awaited<ReturnType<typeof readSettingsConfirmation>> | null
  >(null);
  const [coordinationFailed, setCoordinationFailed] = useState(false);
  const [rowsRevision, setRowsRevision] = useState<number | null>(null);
  const [observeRows, setObserveRows] = useState(false);
  const [resolvingAttempt, setResolvingAttempt] = useState(false);
  const [recoveringLegacy, setRecoveringLegacy] = useState(false);
  const [legacyRecoveryMessage, setLegacyRecoveryMessage] = useState('');
  const legacyRecoveryInFlight = useRef(false);
  const resolutionInFlight = useRef(false);
  const [resolutionMessage, setResolutionMessage] = useState('');
  const [resolutionOutcome, setResolutionOutcome] = useState<'committed' | 'closed' | null>(null);
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const location = useLocation();
  const navigate = useNavigate();
  const [driverPromotionReview, setDriverPromotionReview] = useState<DriverPromotionReview>();
  const incomingReview: DriverPromotionReview | undefined = location.state?.driverPromotionReview;
  useEffect(() => {
    if (!incomingReview) return;
    if (isSuperAdmin && incomingReview.loginSessionId === loginSessionId) {
      setDriverPromotionReview(incomingReview);
    }
    void navigate(location.pathname + location.search, { replace: true, state: null });
  }, [incomingReview, isSuperAdmin, loginSessionId, location.pathname, location.search, navigate]);
  const pricingRideTypeMenu = useDropdownMenu();
  const configKeyMenu = useDropdownMenu();
  const configCategoryMenu = useDropdownMenu();

  const [activeTab, setActiveTab] = useState<TabType>('configs');
  const [openDocument, setOpenDocument] = useState<AdminDocumentSlug | null>(
    null,
  );
  const documentSlug: AdminDocumentSlug | null =
    activeTab === 'configs'
      ? 'system-configs'
      : activeTab === 'pricing'
        ? 'pricing-rules'
        : null;
  const [selectedConfigCategory, setSelectedConfigCategory] =
    useState<ConfigCategory>('all');
  const [configSearchInput, setConfigSearchInput] = useState('');
  const [sendEmailNotification, setSendEmailNotification] = useState(false);
  const [rowsRefresh, setRowsRefresh] = useState<'idle' | 'pending' | 'failed'>('idle');

  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] =
    useState<SystemConfiguration | null>(null);
  const [configFormError, setConfigFormError] = useState('');
  const [configValueError, setConfigValueError] = useState('');
  const [chainedProgressOverride, setChainedProgressOverride] = useState<
    string | null
  >(null);
  const [chainedProgressError, setChainedProgressError] = useState<
    string | null
  >(null);
  const [configForm, setConfigForm] =
    useState<CreateUpdateSystemConfigurationDto>({
      key: '',
      value: '',
      description: '',
      dataType: 'string',
      isActive: true,
    });

  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<PricingRule | null>(null);
  const [pricingForm, setPricingForm] = useState<PricingFormState>({
    rideType: 'ecoride_fast',
    baseFare: 1500,
    perKmRate: 750,
    perMinuteRate: 150,
    minimumFare: 3500,
    surgeMultiplier: 1.0,
    luxuryMarkupPercent: 65,
    stopSurchargePercent: String(DEFAULT_STOP_SURCHARGE_PERCENT),
    isActive: true,
    effectiveFrom: null,
    effectiveUntil: null,
  });
  const [stopSurchargeError, setStopSurchargeError] = useState<string | null>(
    null,
  );

  const [pendingConfigChanges, setPendingConfigChanges] = useState<
    PendingSystemConfigurationChange[]
  >([]);
  const driverCampaignChanges = driverPromotionReview?.preview.configChanges;
  const combinedConfigChanges = useMemo(
    () => driverCampaignChanges ? [...pendingConfigChanges, ...driverCampaignChanges] : pendingConfigChanges,
    [driverCampaignChanges, pendingConfigChanges],
  );
  const conflictsWithCampaign = (key: string) =>
    Boolean(driverCampaignChanges?.some(change => change.key === key)) ||
    Boolean(driverPromotionReview && campaignCategory(key) &&
      isChampionKey(key) !== (driverPromotionReview.draft.kind === 'shortRidesChampion'));
  const campaignHasConflictingDraft = pendingConfigChanges.some(({ key }) => conflictsWithCampaign(key));
  const [pendingPricingChanges, setPendingPricingChanges] = useState<
    LocalPendingPricingChange[]
  >([]);

  const [changelogTarget, setChangelogTarget] =
    useState<ChangelogTarget | null>(null);

  const [penaltyRule, setPenaltyRule] = useState<PricingRule | null>(null);
  const [penaltyUsesRideType, setPenaltyUsesRideType] = useState(false);
  const [penaltyForm, setPenaltyForm] = useState<PenaltyValues | null>(null);
  const [penaltyErrors, setPenaltyErrors] = useState<
    Partial<Record<PenaltySetting, string>>
  >({});
  const [isWaitingFeeOpen, setIsWaitingFeeOpen] = useState(false);
  const [waitingFeeForm, setWaitingFeeForm] = useState<Record<string, string>>(
    {},
  );
  const [waitingFeeErrors, setWaitingFeeErrors] = useState<
    Record<string, string>
  >({});

  const rowRequestScope = { adminLoginSessionId: loginSessionId };
  const confirmationCapabilityKey = ['settings-confirmation-capability', sessionKey];
  const confirmationCapability = useQuery({
    queryKey: confirmationCapabilityKey,
    queryFn: ({ signal }) => checkSettingsConfirmationCapability(loginSessionId, signal),
    enabled: settingsConfirmationEnabled,
    retry: false,
    refetchOnMount: 'always',
  });
  const configsQuery = useQuery({
    queryKey: systemConfigsKey,
    queryFn: ({ signal }) => getSystemConfigurations(signal, rowRequestScope),
    enabled: observeRows || confirmation?.legacy === true,
  });
  const pricingQuery = useQuery({
    queryKey: pricingRulesKey,
    queryFn: ({ signal }) => getPricingRules(signal, rowRequestScope),
    enabled: observeRows || confirmation?.legacy === true,
  });
  const { data: configs = [], isLoading: configsLoading } = configsQuery;
  const { data: pricingRules = [], isLoading: pricingLoading } = pricingQuery;
  const confirmedRowsReady =
    configsQuery.data !== undefined && pricingQuery.data !== undefined;
  const initialRowsFailed = rowsRefresh === 'idle' && (
    (configsQuery.data === undefined && configsQuery.isError) ||
    (pricingQuery.data === undefined && pricingQuery.isError)
  );

  const {
    data: remoteConfigCatalogue = [],
    isLoading: configCatalogueLoading,
  } = useQuery({
    queryKey: adminQueryKeys.configs.catalogue,
    queryFn: getConfigCatalogue,
  });
  // Keep these safety controls discoverable while an older API catalogue is
  // still deployed. Persisted DB rows remain the authoritative values.
  const configCatalogue = useMemo(() => {
    const entries: ConfigCatalogueEntry[] = [
      {
        key: 'Disbursements:MethodChangeCooldownHours',
        label: 'Payout Detail Security Hold (Hours)',
        description:
          'Security hold after payout-detail changes; 0 disables it. Existing-method switches do not create this hold.',
        dataType: 'int',
        defaultValue: '24',
        layer: 'db',
        category: 'Disbursements',
      },
      {
        key: 'Disbursements:MethodSwitchCooldownMinutes',
        label: 'Payout Method Switch Interval (Minutes)',
        description:
          'Wait between default-method switches, 0–10080 minutes; 0 disables the wait.',
        dataType: 'int',
        defaultValue: '0',
        layer: 'db',
        category: 'Disbursements',
      },
      {
        key: 'SpecialRewards:RequireSecondApproval',
        label: 'Require second reward approval',
        description:
          'Require a different super administrator after OTP for new multi-award rewards.',
        dataType: 'bool',
        defaultValue: 'false',
        layer: 'db',
        category: 'Promotions & Discounts',
      },
      {
        key: 'Features:DriverAutomaticTripTransitionsEnabled',
        label: 'Automatic pickup and drop-off',
        description:
          'Pilot switch. Only drivers in the pilot driver list take part; turning it off cancels pending automatic work.',
        dataType: 'bool',
        defaultValue: 'false',
        layer: 'db',
        category: 'Automatic Trips',
      },
      {
        key: 'Features:DriverAutomaticTripTransitionsObserveOnly',
        label: 'Automatic trips: observe only',
        description:
          'true records evidence without countdowns or trip changes. Set false only after reviewing observed pilot rides.',
        dataType: 'bool',
        defaultValue: 'true',
        layer: 'db',
        category: 'Automatic Trips',
      },
    ];
    return [
      ...remoteConfigCatalogue,
      ...entries.filter(
        (entry) =>
          !remoteConfigCatalogue.some((remote) => remote.key === entry.key),
      ),
    ];
  }, [remoteConfigCatalogue]);

  const { data: paymentProviders = [], isLoading: paymentProvidersLoading } =
    useQuery({
      queryKey: adminQueryKeys.configs.paymentProviders,
      queryFn: getPaymentProviders,
    });

  const { data: configChangelog = [], isLoading: configChangelogLoading } =
    useQuery({
      queryKey: adminQueryKeys.configs.systemChangelog(
        changelogTarget?.type === 'config' ? changelogTarget.key : null,
      ),
      queryFn: () =>
        getSystemConfigurationChangelog(
          (changelogTarget as { type: 'config'; key: string }).key,
        ),
      enabled: !!changelogTarget && changelogTarget.type === 'config',
    });

  const { data: pricingChangelog = [], isLoading: pricingChangelogLoading } =
    useQuery({
      queryKey: adminQueryKeys.configs.pricingChangelog(
        changelogTarget?.type === 'pricing' ? changelogTarget.id : null,
      ),
      queryFn: () =>
        getPricingRuleChangelog(
          (changelogTarget as { type: 'pricing'; id: string }).id,
        ),
      enabled: !!changelogTarget && changelogTarget.type === 'pricing',
    });

  const tabs: ScrollableTabNavItem<TabType>[] = [
    {
      value: 'configs',
      label: 'General Settings',
      count: configs.length,
    },
    {
      value: 'pricing',
      label: 'Pricing Rules',
      count: pricingRules.length,
    },
    {
      value: 'corporate_billing',
      label: 'Corporate Billing',
      count: 1,
    },
    {
      value: 'mobile_money',
      label: 'Mobile Money Settings',
      count: paymentProviders.length,
    },
    {
      value: 'app_version',
      label: 'Driver App Version Policy',
      count: 1,
    },
    { value: 'maps_limits', label: 'Maps Limits + Policy' },
  ];

  const configuredKeys = useMemo(
    () =>
      new Set([
        ...configs.map((config) => config.key),
        ...combinedConfigChanges
          .filter((change) => change.operation === 'create')
          .map((change) => change.key),
      ]),
    [configs, combinedConfigChanges],
  );

  const configCatalogueOptions = configCatalogue
    .filter((entry) => !configuredKeys.has(entry.key))
    .filter((entry) => settingsConfirmationEnabled || !requiresKeyedConfirmation(entry.key))
    .filter(
      (entry) =>
        isSuperAdmin || !requiresSuperAdminConfig(entry.key, entry.category),
    )
    .map((entry) => ({
      value: entry.key,
      label: configOptionLabel(entry),
      description: `${entry.key} · ${entry.dataType} · default ${entry.defaultValue}`,
    }));

  const selectedCatalogueEntry =
    configCatalogue.find((entry) => entry.key === configForm.key) ?? null;

  const syncConfirmation = useCallback(async (signal = sessionSignal.current) => {
    if (!signal || !isCurrentSession(signal)) return;
    try {
      const next = await readSettingsConfirmation();
      if (!isCurrentSession(signal)) return;
      setConfirmation(next);
      setCoordinationFailed(false);
    } catch {
      if (isCurrentSession(signal)) setCoordinationFailed(true);
    }
  }, [isCurrentSession]);

  const refreshConfirmedRows = useCallback(async (
    revision: number,
    signal = sessionSignal.current,
  ) => {
    if (!signal || !isCurrentSession(signal) || refreshInFlight.current === signal) return;
    refreshInFlight.current = signal;
    setRowsRefresh('pending');
    try {
      const revisions = confirmedRowsKeys.map(
        (key) => queryClient.getQueryState(key)?.dataUpdateCount,
      );
      const rowsChanged = () => confirmedRowsKeys.some(
        (key, index) => queryClient.getQueryState(key)?.dataUpdateCount !== revisions[index],
      );
      // Keep these reads independent of toolbar refetches and query retries.
      const scope = { adminLoginSessionId: loginSessionId };
      const [configsResult, pricingResult] = await Promise.allSettled([
        getSystemConfigurations(signal, scope),
        getPricingRules(signal, scope),
      ]);
      if (!isCurrentSession(signal)) return;

      if (
        // A completed refetch may carry newer rows. Keep them and require a fresh pair.
        rowsChanged() ||
        configsResult.status !== 'fulfilled' ||
        pricingResult.status !== 'fulfilled' ||
        !Array.isArray(configsResult.value) ||
        !Array.isArray(pricingResult.value) ||
        !configsResult.value.every(
          (row) => row && typeof row.key === 'string' && row.key &&
            typeof row.updatedAt === 'string' && row.updatedAt,
        ) ||
        !pricingResult.value.every(
          (row) => row && typeof row.id === 'string' && row.id &&
            typeof row.updatedAt === 'string' && row.updatedAt,
        )
      ) {
        setRowsRefresh('failed');
        return;
      }

      const latest = await readSettingsConfirmation();
      if (!isCurrentSession(signal)) return;
      if (latest.revision !== revision || latest.attemptId) {
        setConfirmation(latest);
        setRowsRefresh('idle');
        return;
      }
      // Stop refetches still in flight so their results cannot replace this pair.
      await Promise.all(
        confirmedRowsKeys.map((queryKey) =>
          queryClient.cancelQueries({ queryKey, exact: true }),
        ),
      );
      if (!isCurrentSession(signal)) return;
      if (rowsChanged()) {
        setRowsRefresh('failed');
        return;
      }
      queryClient.setQueryData(systemConfigsKey, configsResult.value);
      queryClient.setQueryData(pricingRulesKey, pricingResult.value);
      setRowsRevision(revision);
      setObserveRows(true);
      setRowsRefresh('idle');
      return true;
    } catch {
      if (isCurrentSession(signal)) setRowsRefresh('failed');
    } finally {
      if (refreshInFlight.current === signal) refreshInFlight.current = null;
    }
  }, [confirmedRowsKeys, isCurrentSession, loginSessionId, pricingRulesKey, queryClient, systemConfigsKey]);

  useLayoutEffect(() => {
    const scope = new AbortController();
    sessionSignal.current = scope.signal;
    const endSession = () => scope.abort();
    const unwatchLogin = watchAdminLoginEnd(isCurrentLogin, endSession);
    const unsubscribe = queryClient.getQueryCache().subscribe(({ type, query }) => {
      if (
        type === 'removed' &&
        query.queryKey.length === 2 &&
        query.queryKey[1] === sessionKey &&
        confirmedRowsKeys.some(([key]) => key === query.queryKey[0])
      ) {
        endSession();
      }
    });
    const unsubscribeConfirmation = subscribeSettingsConfirmation(() => void syncConfirmation(scope.signal));
    void syncConfirmation(scope.signal);
    return () => {
      endSession();
      unsubscribe();
      unwatchLogin();
      unsubscribeConfirmation();
    };
  }, [confirmedRowsKeys, isCurrentLogin, queryClient, sessionKey, syncConfirmation]);

  useEffect(() => {
    if (!confirmation || confirmation.attemptId || rowsRevision === confirmation.revision) return;
    if (rowsRevision === null && confirmation.revision === 0) {
      setRowsRevision(0);
      setObserveRows(true);
    } else if (rowsRefresh === 'idle') {
      setPendingConfigChanges([]);
      setPendingPricingChanges([]);
      setSendEmailNotification(false);
      setIsConfigModalOpen(false);
      setIsPricingModalOpen(false);
      setPenaltyRule(null);
      setIsWaitingFeeOpen(false);
      void refreshConfirmedRows(confirmation.revision);
    }
  }, [confirmation, rowsRevision, rowsRefresh, refreshConfirmedRows]);

  const finishCampaignSave = (attemptId: string, committed: boolean) => {
    const token = finishDriverPromotionAttempt(adminId, attemptId, committed);
    if (committed) {
      void queryClient.invalidateQueries({ queryKey: ['adminDriverPromotions'] });
      if (token) {
        setDriverPromotionReview((review) => review?.recovery.token === token ? undefined : review);
      }
    }
  };

  const confirmChangesMutation = useMutation({
    networkMode: 'always',
    mutationFn: ({ post }: {
      post: Promise<{ response: Awaited<ReturnType<typeof confirmSystemChanges>>; revision: number }>;
      signal: AbortSignal;
    }) => post,
    onSuccess: async ({ revision }, { signal }) => {
      if (!isCurrentSession(signal)) return;
      void queryClient.invalidateQueries({ queryKey: adminQueryKeys.shell.summary });
      await refreshConfirmedRows(revision, signal);
      if (!isCurrentSession(signal)) return;
      setPendingConfigChanges([]);
      setPendingPricingChanges([]);
      setSendEmailNotification(false);
    },
    onSettled: (_data, _error, { signal }) => {
      if (isCurrentSession(signal)) confirmInFlight.current = false;
    },
  });

  const checkSaveOutcome = async () => {
    const signal = sessionSignal.current;
    const attemptId = confirmation?.attemptId;
    if (!signal || !attemptId || confirmation.legacy || resolutionInFlight.current || !isCurrentSession(signal)) return;
    resolutionInFlight.current = true;
    setResolvingAttempt(true);
    setResolutionMessage('');
    try {
      // Resolving an older attempt is allowed with the build gate off.
      // This path never submits the draft again.
      const outcome = await resolveSettingsConfirmation(attemptId, loginSessionId, signal);
      if (!isCurrentSession(signal)) return;
      if (outcome === 'pending') {
        setResolutionMessage('The save is still pending. Check the outcome again.');
        return;
      }
      finishCampaignSave(attemptId, outcome === 'committed');
      const settled = await finishSettingsConfirmation(
        { ...confirmation, attemptId }, true, () => isCurrentSession(signal),
      );
      if (isCurrentSession(signal)) {
        if (settled) setResolutionOutcome(outcome);
        void syncConfirmation(signal);
      }
    } catch {
      if (isCurrentSession(signal)) {
        setResolutionMessage('The save outcome could not be checked. Try again.');
      }
    } finally {
      resolutionInFlight.current = false;
      if (isCurrentSession(signal)) setResolvingAttempt(false);
    }
  };

  const recoverLegacySave = async () => {
    const signal = sessionSignal.current;
    if (!signal || !confirmation?.legacy || !confirmation.attemptId ||
      legacyRecoveryInFlight.current || !isCurrentSession(signal)) return;
    const reservation = { ...confirmation, attemptId: confirmation.attemptId };
    legacyRecoveryInFlight.current = true;
    setRecoveringLegacy(true);
    setLegacyRecoveryMessage('');
    try {
      const campaignAttempt = hasDriverPromotionAttempt(adminId, reservation.attemptId);
      const verified = await dialog.confirm(
        'Close or reload any older Admin tabs. Confirm only after authoritative server evidence shows that the original request has finished and you have reconciled its outcome. You can use the read-only rows to compare with that evidence.',
        campaignAttempt
          ? { title: 'Recover interrupted campaign save?', confirmLabel: 'Verified as saved', secondaryLabel: 'Verified as not applied' }
          : { title: 'Recover interrupted settings save?', confirmLabel: 'I verified the server outcome' },
      );
      if (verified === null || !isCurrentSession(signal)) return;
      const recovery = await withLegacySettingsLock(reservation, async () => {
        const settled = await finishSettingsConfirmation(reservation, true, () => isCurrentSession(signal));
        if (settled && campaignAttempt && isCurrentSession(signal)) {
          finishCampaignSave(reservation.attemptId, verified);
          setResolutionOutcome(verified ? 'committed' : 'closed');
        }
        return settled;
      });
      if (!isCurrentSession(signal)) return;
      if (recovery.status === 'busy') {
        setLegacyRecoveryMessage('The original browser save is still running. Try again after it finishes.');
      } else if (recovery.status === 'unavailable') {
        setLegacyRecoveryMessage('This browser context cannot safely recover the save. Open Admin over HTTPS in a supported browser.');
      } else if (!recovery.value) {
        setLegacyRecoveryMessage('The pending reservation changed. Review the current save before trying again.');
      }
      void syncConfirmation(signal);
    } catch {
      if (isCurrentSession(signal)) {
        setLegacyRecoveryMessage('The legacy save could not be recovered. Try again after verifying its server outcome.');
      }
    } finally {
      legacyRecoveryInFlight.current = false;
      if (isCurrentSession(signal)) setRecoveringLegacy(false);
    }
  };

  const confirmationResponse = confirmChangesMutation.data?.response;
  const savingChanges = confirmChangesMutation.isPending;
  const refreshingRows = rowsRefresh === 'pending';
  const legacyLockAvailable = typeof navigator.locks?.request === 'function';
  const capabilityRequired = settingsConfirmationEnabled && confirmationCapability.data !== true;
  const draftsLocked =
    !confirmedRowsReady || savingChanges || refreshingRows || recoveringLegacy || coordinationFailed ||
    rowsRefresh === 'failed' || !confirmation || !!confirmation.attemptId ||
    rowsRevision !== confirmation.revision || capabilityRequired ||
    (!settingsConfirmationEnabled && !legacyLockAvailable);
  const hasKeyedChanges = pendingConfigChanges.some(({ key }) => requiresKeyedConfirmation(key));
  const legacyBatchBlocked = !settingsConfirmationEnabled && hasKeyedChanges;
  const configWriteLocked = (key: string) =>
    draftsLocked ||
    conflictsWithCampaign(key) ||
    (!isSuperAdmin && (
      isChampionKey(key) ||
      isDriverPromotionsConfig(key) ||
      key.startsWith('MostRidesCampaign:')
    )) ||
    (!settingsConfirmationEnabled && requiresKeyedConfirmation(key));
  const editorOpen =
    isConfigModalOpen ||
    isPricingModalOpen ||
    Boolean(penaltyRule) ||
    isWaitingFeeOpen;
  const canChangeDraft = () =>
    !confirmInFlight.current && !draftsLocked && isCurrentLogin();

  const toggleProviderMutation = useMutation({
    mutationFn: ({ code, isActive }: { code: string; isActive: boolean }) =>
      setPaymentProviderActive(code, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.configs.paymentProviders,
      });
    },
  });

  const resetConfigForm = () => {
    setEditingConfig(null);
    setConfigFormError('');
    setConfigValueError('');
    setConfigForm({
      key: '',
      value: '',
      description: '',
      dataType: 'string',
      isActive: true,
    });
  };

  const resetPricingForm = () => {
    setEditingRule(null);
    setStopSurchargeError(null);
    setPricingForm({
      rideType: 'ecoride_fast',
      baseFare: 1500,
      perKmRate: 750,
      perMinuteRate: 150,
      minimumFare: 3500,
      surgeMultiplier: 1.0,
      luxuryMarkupPercent: 65,
      stopSurchargePercent: String(DEFAULT_STOP_SURCHARGE_PERCENT),
      isActive: true,
      effectiveFrom: null,
      effectiveUntil: null,
    });
  };

  const upsertPendingConfigChange = (
    nextChange: PendingSystemConfigurationChange,
  ) => {
    if (!canChangeDraft() || configWriteLocked(nextChange.key)) return;
    confirmChangesMutation.reset();
    setPendingConfigChanges((current) => {
      const withoutKey = current.filter(
        (change) => change.key !== nextChange.key,
      );
      return [...withoutKey, nextChange];
    });
  };

  const upsertPendingPricingChange = (
    nextChange: LocalPendingPricingChange,
  ) => {
    if (!canChangeDraft()) return;
    confirmChangesMutation.reset();
    setPendingPricingChanges((current) => {
      const withoutKey = current.filter(
        (change) => change.localKey !== nextChange.localKey,
      );
      return [...withoutKey, nextChange];
    });
  };

  const handleSubmitConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canChangeDraft() || configWriteLocked(configForm.key)) return;
    setConfigFormError('');
    setConfigValueError('');

    if (!configForm.key.trim()) {
      setConfigFormError('Select a configuration key before staging.');
      return;
    }

    const value = configForm.key === QA_DUMMY_USER_PAIRS_KEY || campaignCategory(configForm.key)
      ? configForm.value
      : configForm.value.trim();
    const validationError = validateConfigValue(configForm.key, configForm.dataType, value);
    if (validationError) {
      if (
        configForm.key === QA_DUMMY_USER_PAIRS_KEY ||
        campaignCategory(configForm.key) ||
        isDriverPromotionsConfig(configForm.key) ||
        isTrack2ConfigKey(configForm.key)
      ) {
        setConfigValueError(validationError);
      } else {
        setConfigFormError(validationError);
      }
      return;
    }

    const driverPromotionEdit = isDriverPromotionsConfig(configForm.key) || campaignCategory(configForm.key)
      ? getDriverPromotionsConfigEdit(editingConfig, configs.find(({ key }) => key === configForm.key))
      : undefined;
    if (driverPromotionEdit === null) {
      setConfigFormError('This setting changed while the editor was open. Review the latest value before staging again.');
      return;
    }
    const operation = driverPromotionEdit?.operation ?? (editingConfig ? 'update' : 'create');
    upsertPendingConfigChange({
      operation,
      key: configForm.key.trim(),
      value,
      description: configForm.description.trim(),
      dataType: configForm.dataType,
      isActive: configForm.isActive,
      expectedUpdatedAt: driverPromotionEdit ? driverPromotionEdit.expectedUpdatedAt : editingConfig?.updatedAt,
    });

    setIsConfigModalOpen(false);
    resetConfigForm();
  };

  const handleSubmitPricing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canChangeDraft()) return;

    // Blank is allowed only when editing a confirmed server rule with no
    // stored value, so the request omits the field and the server keeps what
    // it has. Judged on the server rule, not a staged draft, so a blank can
    // be staged again after an earlier draft set a value.
    const confirmedRule = editingRule
      ? pricingRules.find((rule) => rule.id === editingRule.id)
      : undefined;
    const stopSurcharge = parseStopSurchargePercent(
      pricingForm.stopSurchargePercent,
      {
        allowEmpty:
          confirmedRule !== undefined &&
          confirmedRule.stopSurchargePercent == null,
      },
    );
    if (!stopSurcharge.ok) {
      setStopSurchargeError(stopSurcharge.message);
      return;
    }
    setStopSurchargeError(null);

    upsertPendingPricingChange(
      stagePricingRuleDraft(
        editingRule ?? { localKey: `create:${Date.now()}` },
        {
          ...pricingForm,
          stopSurchargePercent: stopSurcharge.value,
          effectiveFrom: pricingForm.effectiveFrom ?? null,
          effectiveUntil: pricingForm.effectiveUntil ?? null,
        },
        pendingPricingChanges,
      ),
    );

    setIsPricingModalOpen(false);
    resetPricingForm();
  };

  const handleStageConfigDelete = (config: SystemConfiguration) => {
    if (isCatalogueConfig(config)) return;
    if (isStagedConfigCreate(config) || (isChampionKey(config.key) && !configs.some(({ key }) => key === config.key))) {
      if (!canChangeDraft() || configWriteLocked(config.key)) return;
      confirmChangesMutation.reset();
      setPendingConfigChanges((drafts) => drafts.filter(({ key }) => key !== config.key));
      return;
    }
    upsertPendingConfigChange({
      operation: 'delete',
      key: config.key,
      expectedUpdatedAt: config.updatedAt,
    });
  };

  const configDeleteActions = (config: SystemConfiguration): RowActionItem[] =>
    isCatalogueConfig(config) ? [] : [{
      label: isStagedConfigCreate(config) ? 'Discard staged create' : 'Stage Delete',
      disabled: configWriteLocked(config.key),
      tone: 'danger',
      onSelect: () => handleStageConfigDelete(config),
    }];

  const handleDiscardPricingUpdate = async (localKey: string) => {
    const signal = sessionSignal.current;
    if (!signal || !isCurrentSession(signal) || !canChangeDraft() || rowsRevision === null) return;
    const selected = pendingPricingChanges.find(
      (draft) => draft.localKey === localKey && draft.operation === 'update',
    );
    if (!selected) return;
    const confirmed = await dialog.confirm(
      `Discard the staged update for ${RIDE_TYPE_LABELS[selected.rideType] || selected.rideType} and refresh pricing rules? Other staged changes will be kept.`,
      { title: 'Discard pricing update?', confirmLabel: 'Discard update' },
    );
    if (!confirmed || !isCurrentSession(signal) || !canChangeDraft()) return;

    // Refresh checks the shared save lock and revision again after the dialog.
    const refreshed = await refreshConfirmedRows(rowsRevision, signal);
    if (!refreshed || !isCurrentSession(signal)) return;
    confirmChangesMutation.reset();
    setPendingPricingChanges((current) =>
      discardPricingRuleUpdate(current, selected),
    );
  };

  const handleStagePricingDelete = (rule: PricingRule) => {
    upsertPendingPricingChange({
      localKey: rule.id,
      operation: 'delete',
      id: rule.id,
      rideType: rule.rideType,
      baseFare: rule.baseFare,
      perKmRate: rule.perKmRate,
      perMinuteRate: rule.perMinuteRate,
      minimumFare: rule.minimumFare,
      surgeMultiplier: rule.surgeMultiplier,
      luxuryMarkupPercent: rule.luxuryMarkupPercent,
      stopSurchargePercent: rule.stopSurchargePercent ?? undefined,
      isActive: rule.isActive,
      effectiveFrom: rule.effectiveFrom,
      effectiveUntil: rule.effectiveUntil,
      expectedUpdatedAt: rule.updatedAt,
    });
  };

  const confirmPendingChanges = () => {
    const signal = sessionSignal.current;
    if (
      !signal ||
      !isCurrentSession(signal) ||
      !canChangeDraft() ||
      legacyBatchBlocked ||
      (championActivationBlocked || campaignHasConflictingDraft) ||
      editorOpen ||
      (combinedConfigChanges.length === 0 && pendingPricingChanges.length === 0)
    ) {
      return;
    }

    const payload: ConfirmSystemChangesRequest = {
      configChanges: combinedConfigChanges,
      ...(driverPromotionReview ? {
        expectedDriverCampaignRevisionId: driverPromotionReview.expectedRevisionId,
        driverCampaignKind: driverPromotionReview.draft.kind,
      } : {}),
      pricingRuleChanges: pendingPricingChanges.map((change) => {
        const { localKey, ...rest } = change;
        void localKey;
        return rest as PendingPricingRuleChange;
      }),
      sendEmailNotification,
    };

    if (rowsRevision === null) return;
    confirmInFlight.current = true;
    setResolutionMessage('');
    setResolutionOutcome(null);
    setLegacyRecoveryMessage('');
    const revision = rowsRevision;
    const post = (async () => {
      try {
        await prepareSettingsConfirmation(loginSessionId);
      } catch (error) {
        if (error instanceof SettingsConfirmationUnavailableError && isCurrentSession(signal)) {
          queryClient.setQueryData(confirmationCapabilityKey, false);
        }
        throw error;
      }
      if (!isCurrentSession(signal)) throw new ConfirmSystemChangesAuthError();
      if (!globalThis.crypto?.getRandomValues) throw new SettingsConfirmationUnavailableError();
      const attemptId = createRequestId();
      const legacy = !settingsConfirmationEnabled;
      const submit = async () => {
        if (!isCurrentSession(signal)) throw new ConfirmSystemChangesAuthError();
        const claimed = await claimSettingsConfirmation(
          revision, attemptId, legacy, () => isCurrentSession(signal),
        );
        if (!claimed) {
          if (!isCurrentSession(signal)) throw new ConfirmSystemChangesAuthError();
          void syncConfirmation(signal);
          throw new SettingsConfirmationUnavailableError();
        }

        if (isCurrentSession(signal)) setConfirmation(claimed);
        if (driverPromotionReview && !rememberDriverPromotionAttempt(adminId, attemptId, driverPromotionReview.recovery)) {
          await finishSettingsConfirmation(claimed, false);
          void syncConfirmation(signal);
          throw new SettingsConfirmationUnavailableError();
        }

        let response;
        try {
          response = await confirmSystemChanges(
            payload, loginSessionId, claimed, () => isCurrentSession(signal),
          );
        } catch (error) {
          const response = axios.isAxiosError(error) ? error.response : undefined;
          const rejected = error instanceof ConfirmSystemChangesAuthError ||
            (response?.status === 409 && response.data?.code !== 'confirmation_attempt_finalized' &&
              Array.isArray(response.data?.conflicts) && response.data.conflicts.length > 0);
          if (rejected) {
            finishCampaignSave(attemptId, false);
            await finishSettingsConfirmation(claimed, false);
          } else if (isCurrentSession(signal)) {
            // Ambiguous outcomes leave the reservation parked. A fresh draft
            // must never be built by replaying the submitted changes.
            setDriverPromotionReview(undefined);
            setPendingConfigChanges([]);
            setPendingPricingChanges([]);
            setSendEmailNotification(false);
          }
          void syncConfirmation(signal);
          throw error;
        }

        if (driverPromotionReview && isCurrentSession(signal)) finishCampaignSave(attemptId, true);
        const settled = await finishSettingsConfirmation(claimed, true);
        void syncConfirmation(signal);
        if (!settled) throw new SettingsConfirmationUnavailableError();
        return { response, revision: settled.revision };
      };
      if (!legacy) return submit();
      const result = await withLegacySettingsLock({ revision, attemptId }, submit);
      if (result.status === 'unavailable') {
        throw new UserFacingError('Legacy settings saves require HTTPS and a browser that supports shared locks.');
      }
      if (result.status === 'busy') {
        void syncConfirmation(signal);
        throw new SettingsConfirmationUnavailableError();
      }
      return result.value;
    })();
    confirmChangesMutation.mutate({ post, signal });
  };

  // Function which is const (i.e. can;t be runtime changed in signature) uses useMemo from react
  // Use memo 'memoises' a value for a changed dependency
  const visibleConfigDrafts = confirmation?.legacy ? EMPTY_CONFIG_DRAFTS : combinedConfigChanges;
  const visiblePricingDrafts = confirmation?.legacy ? EMPTY_PRICING_DRAFTS : pendingPricingChanges;
  const displayConfigs = useMemo(() => {
    // Declare by key to store a mapped object
    // new Map each config to an array built like this:
    // key: config.key, value: { shallow spread (shallow copied the original config object) => config.value, description: config.description, dataType: config.dataType, isActive: config.isActive, createdAt: config.createdAt, updatedAt: config.updatedAt, pendingOperation: null or any 3 of valid values }
    const byKey = new Map(
      configs.map((c) => [
        c.key,
        {
          ...c,
          pendingOperation: null as null | 'create' | 'update' | 'delete',
        },
      ]),
    );

    for (const entry of remoteConfigCatalogue) {
      if (!byKey.has(entry.key) && isDriverPromotionsConfig(entry.key)) {
        byKey.set(entry.key, {
          id: `catalogue:${entry.key}`,
          key: entry.key,
          value: entry.defaultValue,
          effectiveValue: entry.defaultValue,
          effectiveSource: 'default',
          label: entry.label,
          category: entry.category,
          description: entry.description,
          dataType: entry.dataType,
          isActive: false,
          createdAt: '',
          updatedAt: '',
          pendingOperation: null,
        });
      }
    }

    // Loop through the pending changes and apply them to the byKey map
    for (const pending of visibleConfigDrafts) {
      if (pending.operation === 'create') {
        byKey.set(pending.key, {
          id: `pending:${pending.key}`,
          key: pending.key,
          value: pending.value ?? '',
          description: pending.description ?? '',
          dataType: pending.dataType ?? 'string',
          isActive: pending.isActive ?? true,
          createdAt: '',
          updatedAt: '',
          pendingOperation: 'create',
        });
        continue;
      }

      const current = byKey.get(pending.key);
      if (!current) continue;

      if (pending.operation === 'delete') {
        byKey.set(pending.key, {
          ...current,
          pendingOperation: 'delete',
        });
      } else {
        byKey.set(pending.key, {
          ...current,
          value: pending.value ?? current.value,
          description: pending.description ?? current.description,
          dataType: pending.dataType ?? current.dataType,
          isActive: pending.isActive ?? current.isActive,
          pendingOperation: 'update',
        });
      }
    }

    return Array.from(byKey.values()).sort((a, b) =>
      compareTableValues(
        { value: a.updatedAt || a.createdAt || '', type: 'date' },
        { value: b.updatedAt || b.createdAt || '', type: 'date' },
        'descending',
      ) || a.key.localeCompare(b.key),
    );
  }, [configs, remoteConfigCatalogue, visibleConfigDrafts]);

  const championHasDrafts = visibleConfigDrafts.some(({ key }) => isChampionKey(key));
  const championReview = useMemo(
    () => reviewChampionRows(displayConfigs.filter(({ pendingOperation }) => pendingOperation !== 'delete')),
    [displayConfigs],
  );
  const championAvailable = configs.some(({ key }) => isChampionKey(key)) ||
    remoteConfigCatalogue.some(({ key }) => isChampionKey(key));
  // A focus refetch can replace configs without advancing the browser save revision.
  const championPreview = useQuery({
    queryKey: [...systemConfigsKey, 'short-rides-champion-preview', configsQuery.dataUpdatedAt],
    queryFn: ({ signal }) => getShortRidesChampionPreview(signal, rowRequestScope),
    enabled: championAvailable && confirmedRowsReady && !configsQuery.isFetching && activeTab === 'configs',
    refetchOnWindowFocus: false,
    retry: false,
  });
  const savedChampionPreview = configsQuery.isFetching || configsQuery.isError || championPreview.isError
    ? undefined
    : championPreview.data;
  const championEnabled = championReview.enabled &&
    (championHasDrafts || (savedChampionPreview?.enabled === true && championReview.errors.length === 0));
  const championPauseSettlement = championReview.pauseSettlement ||
    (!championHasDrafts && savedChampionPreview?.pauseSettlement !== false);
  const championSchedule = championReview.schedule;
  const championActivationBlocked = championHasDrafts &&
    (!isSuperAdmin || (championReview.enabled && championReview.errors.length > 0));

  const discardChampionDrafts = async () => {
    const signal = sessionSignal.current;
    if (driverPromotionReview?.draft.kind === 'shortRidesChampion' ||
      !signal || !canChangeDraft() || !isCurrentSession(signal) || !isSuperAdmin) return;
    const confirmed = await dialog.confirm('Discard all staged Short Rides Champion changes?', {
      title: 'Discard campaign changes?',
      confirmLabel: 'Discard changes',
    });
    if (!confirmed || !isCurrentSession(signal) || !canChangeDraft()) return;
    confirmChangesMutation.reset();
    setPendingConfigChanges((drafts) => drafts.filter(({ key }) => !isChampionKey(key)));
  };

  // Staged values count, so a pricing rule shows what Confirm Changes will apply.
  const stagedConfigValue = (key: string): string | undefined => {
    const config = displayConfigs.find(
      (candidate) =>
        candidate.key === key && candidate.pendingOperation !== 'delete',
    );
    if (!config) return undefined;
    return config.isActive
      ? config.value
      : (config.effectiveValue ?? undefined);
  };

  const penaltyFor = (rideType: string) => {
    const values = {} as PenaltyValues;
    const defaults = {} as PenaltyValues;
    const overridden: PenaltySetting[] = [];
    for (const setting of PENALTY_SETTINGS) {
      const fallback =
        stagedConfigValue(penaltyKey(setting)) ??
        PENALTY_SETTING_INFO[setting].defaultValue;
      const override = stagedConfigValue(penaltyKey(setting, rideType));
      defaults[setting] = fallback;
      values[setting] = override ?? fallback;
      if (override !== undefined) overridden.push(setting);
    }
    // The API reads the flag case-insensitively; the selector uses true/false.
    const enabled = values.Enabled.trim().toLowerCase() === 'true';
    values.Enabled = String(enabled);
    defaults.Enabled = String(defaults.Enabled.trim().toLowerCase() === 'true');
    // The API trims and lower-cases the source; anything but fixed is the rule base fare.
    for (const form of [values, defaults])
      form.BaseSource =
        form.BaseSource.trim().toLowerCase() === 'fixed'
          ? 'fixed'
          : 'pricing_rule_base_fare';
    return { enabled, values, defaults, overridden };
  };

  const stageConfigValue = (
    key: string,
    value: string,
    dataType: string,
    description: string,
  ) => {
    const existing = configs.find((config) => config.key === key);
    upsertPendingConfigChange(
      existing
        ? {
            operation: 'update',
            key,
            value,
            description: existing.description,
            dataType: existing.dataType,
            isActive: true,
            expectedUpdatedAt: existing.updatedAt,
          }
        : {
            operation: 'create',
            key,
            value,
            description,
            dataType,
            isActive: true,
          },
    );
  };

  const stageOrRevertInlineConfig = (
    key: string,
    nextValue: string,
    dataType: string,
    description: string,
  ) => {
    if (!canChangeDraft() || configWriteLocked(key)) return;
    const existing = configs.find((config) => config.key === key);
    if (existing && existing.isActive && existing.value === nextValue) {
      setPendingConfigChanges((current) =>
        current.filter((change) => change.key !== key),
      );
      return;
    }
    stageConfigValue(
      key,
      nextValue,
      dataType,
      catalogueByKey.get(key)?.description ?? description,
    );
  };

  const openPenaltyPanel = (rule: PricingRule) => {
    if (!canChangeDraft()) return;
    const penalty = penaltyFor(rule.rideType);
    setPenaltyRule(rule);
    setPenaltyUsesRideType(penalty.overridden.length > 0);
    setPenaltyForm(penalty.values);
    setPenaltyErrors({});
  };

  const closePenaltyPanel = () => {
    if (!canChangeDraft()) return;
    setPenaltyRule(null);
    setPenaltyForm(null);
    setPenaltyErrors({});
  };

  const handleStagePenalty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canChangeDraft() || !penaltyRule || !penaltyForm) return;
    const rideType = penaltyRule.rideType;
    const rideTypeLabel = RIDE_TYPE_LABELS[rideType] || rideType;

    if (!penaltyUsesRideType) {
      // Default values: remove this ride type's overrides.
      for (const setting of PENALTY_SETTINGS) {
        const key = penaltyKey(setting, rideType);
        const existing = configs.find((config) => config.key === key);
        if (existing) {
          upsertPendingConfigChange({
            operation: 'delete',
            key,
            expectedUpdatedAt: existing.updatedAt,
          });
        } else {
          setPendingConfigChanges((current) =>
            current.filter((change) => change.key !== key),
          );
        }
      }
      closePenaltyPanel();
      return;
    }

    const errors: Partial<Record<PenaltySetting, string>> = {};
    for (const setting of PENALTY_SETTINGS) {
      const error = validatePenaltyValue(setting, penaltyForm[setting]);
      if (error) errors[setting] = error;
    }
    setPenaltyErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const current = penaltyFor(rideType);
    for (const setting of PENALTY_SETTINGS) {
      const value = penaltyForm[setting].trim();
      // Stage only changes: an unchanged override stays, and a setting equal
      // to the global value keeps following it.
      if (
        current.overridden.includes(setting)
          ? current.values[setting] === value
          : current.defaults[setting] === value
      )
        continue;
      stageConfigValue(
        penaltyKey(setting, rideType),
        value,
        PENALTY_SETTING_INFO[setting].dataType,
        `${PENALTY_SETTING_INFO[setting].label} for ${rideTypeLabel}. Overrides ${penaltyKey(setting)}.`,
      );
    }
    closePenaltyPanel();
  };

  const openWaitingFeePanel = () => {
    if (!canChangeDraft()) return;
    const values: Record<string, string> = {
      [WAITING_FEE_ENABLED_KEY]:
        stagedConfigValue(WAITING_FEE_ENABLED_KEY) ?? 'false',
    };
    for (const field of WAITING_FEE_FIELDS) {
      values[field.key] = stagedConfigValue(field.key) ?? field.defaultValue;
    }
    setWaitingFeeForm(values);
    setWaitingFeeErrors({});
    setIsWaitingFeeOpen(true);
  };

  const handleStageWaitingFee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canChangeDraft()) return;
    const keys = [
      WAITING_FEE_ENABLED_KEY,
      ...WAITING_FEE_FIELDS.map((field) => field.key),
    ];
    const errors: Record<string, string> = {};
    for (const key of keys) {
      const error = validateWaitingFeeValue(key, waitingFeeForm[key] ?? '');
      if (error) errors[key] = error;
    }
    // Mirrors the API's cross-field check.
    if (
      !errors['WaitingFee:Tier2Amount'] &&
      !errors['WaitingFee:Tier1Amount'] &&
      Number(waitingFeeForm['WaitingFee:Tier2Amount']) <
        Number(waitingFeeForm['WaitingFee:Tier1Amount'])
    ) {
      errors['WaitingFee:Tier2Amount'] =
        'Second-tier waiting fee must be at least the first-tier fee.';
    }
    setWaitingFeeErrors(errors);
    if (Object.keys(errors).length > 0) return;

    for (const key of keys) {
      const value = (waitingFeeForm[key] ?? '').trim();
      if (stagedConfigValue(key) === value) continue;
      const field = WAITING_FEE_FIELDS.find(
        (candidate) => candidate.key === key,
      );
      stageConfigValue(
        key,
        value,
        field?.dataType ?? 'bool',
        catalogueByKey.get(key)?.description ?? field?.label ?? 'Waiting fee',
      );
    }
    setIsWaitingFeeOpen(false);
  };

  const catalogueByKey = useMemo(
    () => new Map(configCatalogue.map((entry) => [entry.key, entry])),
    [configCatalogue],
  );

  const configCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const config of displayConfigs) {
      const category =
        configCategory(config.key, config.category ?? catalogueByKey.get(config.key)?.category);
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }

    return Array.from(counts.entries())
      .sort(([left], [right]) => {
        if (left === 'Disbursements') return -1;
        if (right === 'Disbursements') return 1;
        return left.localeCompare(right);
      })
      .map(([category, count]) => ({ category, count }));
  }, [catalogueByKey, displayConfigs]);

  const configCategoryOptions = [
    {
      value: 'all',
      label: `All categories (${displayConfigs.length})`,
      description: 'Show every persisted system configuration.',
    },
    ...configCategories.map(({ category, count }) => ({
      value: category,
      label: `${category} (${count})`,
      description:
        category === 'Disbursements'
          ? 'Driver payout master switches, schedule, limits, and safeguards.'
          : `Configurations in the ${category} category.`,
    })),
  ];

  const selectedCategoryLabel =
    selectedConfigCategory === 'all'
      ? `All categories (${displayConfigs.length})`
      : `${selectedConfigCategory} (${configCategories.find(({ category }) => category === selectedConfigCategory)?.count ?? 0})`;

  const filteredDisplayConfigs = useMemo(() => {
    const normalizedSearch = configSearchInput.trim().toLowerCase();

    return displayConfigs.filter((config) => {
      const catalogueEntry = catalogueByKey.get(config.key);
      const category = configCategory(config.key, config.category ?? catalogueEntry?.category);

      if (
        selectedConfigCategory !== 'all' &&
        category !== selectedConfigCategory
      ) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      const formattedName = getConfigDisplayLabel(
        config.key,
        config.label || catalogueEntry?.label,
      );
      const rawKey = config.key;
      const configLabel = config.label ?? '';
      const catalogueLabel = catalogueEntry?.label ?? '';
      const configDesc = getConfigDisplayDescription(
        config.key,
        config.description,
      );
      const catalogueDesc = catalogueEntry?.description ?? '';

      return (
        category.toLowerCase().includes(normalizedSearch) ||
        rawKey.toLowerCase().includes(normalizedSearch) ||
        configLabel.toLowerCase().includes(normalizedSearch) ||
        catalogueLabel.toLowerCase().includes(normalizedSearch) ||
        formattedName.toLowerCase().includes(normalizedSearch) ||
        configDesc.toLowerCase().includes(normalizedSearch) ||
        catalogueDesc.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [
    catalogueByKey,
    displayConfigs,
    selectedConfigCategory,
    configSearchInput,
  ]);

  // Existing rows can retain old seed descriptions. Use the current catalogue
  // for campaign guidance without overwriting the saved text in the editor.
  const tableDescription = (row: SystemConfiguration & { pendingOperation: string | null }) =>
    getConfigDisplayDescription(row.key,
      campaignCategory(row.key) && !row.pendingOperation
        ? catalogueByKey.get(row.key)?.description || row.description
        : row.description);
  const showPromotionGroup = (category: string) =>
    confirmedRowsReady && filteredDisplayConfigs.some(row =>
      configCategory(row.key, row.category) === category);
  const controlProps = {
    rows: displayConfigs,
    catalogue: catalogueByKey,
    locked: (key: string) => configWriteLocked(key) || editorOpen || configsQuery.isFetching || configsQuery.isError,
    stage: (row: SystemConfiguration, value: string) => {
      const { key } = row;
      if (!canChangeDraft() || configWriteLocked(key)) return;
      const original = configs.find(item => item.key === key);
      const draft = pendingConfigChanges.find(item => item.key === key);
      const entry = catalogueByKey.get(key);
      const baseline = original?.isActive ? original.value :
        !original && isDriverPromotionsConfig(key) ? entry?.defaultValue : undefined;
      if (value === baseline && row.description === (original ?? entry)?.description &&
          row.dataType === (original ?? entry)?.dataType) {
        confirmChangesMutation.reset();
        setPendingConfigChanges(current => current.filter(change => change.key !== key));
      } else if (draft) {
        // Keep the original concurrency token and any staged metadata edits.
        upsertPendingConfigChange({ ...draft, value, isActive: true });
      } else {
        stageConfigValue(key, value, row.dataType, row.description);
      }
    },
  };
  const championSetup = savedChampionPreview?.isUnconfigured && !championHasDrafts;
  const mostRidesIncomplete = [
    'Enabled', 'PauseSettlement', 'CampaignId', 'StartDate', 'EndDate',
    'DailyPrizeMwk', 'BudgetMwk', 'MinCompletedRides', 'CountingCutoffLocalTime', 'PaymentLocalTime',
  ].some(field => !displayConfigs.some(row => row.key === 'MostRidesCampaign:' + field &&
    row.isActive && row.pendingOperation !== 'delete' && !validateConfigValue(row.key, row.dataType, row.value)));
  const setupLink = isSuperAdmin
    ? <Link className="btn-secondary text-xs" to="/driver-promotions">Set up campaign</Link>
    : null;

  const displayPricingRules = useMemo(() => {
    const byId = new Map(
      pricingRules.map((r) => [
        r.id,
        {
          ...r,
          pendingOperation: null as null | 'create' | 'update' | 'delete',
        },
      ]),
    );

    for (const pending of visiblePricingDrafts) {
      if (pending.operation === 'create') {
        byId.set(pending.localKey, {
          id: pending.localKey,
          rideType: pending.rideType,
          baseFare: pending.baseFare,
          perKmRate: pending.perKmRate,
          perMinuteRate: pending.perMinuteRate,
          minimumFare: pending.minimumFare,
          surgeMultiplier: pending.surgeMultiplier,
          luxuryMarkupPercent: pending.luxuryMarkupPercent,
          stopSurchargePercent: pending.stopSurchargePercent,
          isActive: pending.isActive,
          effectiveFrom: pending.effectiveFrom ?? new Date().toISOString(),
          effectiveUntil: pending.effectiveUntil ?? null,
          createdAt: '',
          updatedAt: '',
          pendingOperation: 'create',
        });
        continue;
      }

      const existing = byId.get(pending.localKey);
      if (!existing) continue;

      if (pending.operation === 'delete') {
        byId.set(pending.localKey, {
          ...existing,
          pendingOperation: 'delete',
        });
      } else {
        byId.set(pending.localKey, {
          ...existing,
          rideType: pending.rideType,
          baseFare: pending.baseFare,
          perKmRate: pending.perKmRate,
          perMinuteRate: pending.perMinuteRate,
          minimumFare: pending.minimumFare,
          surgeMultiplier: pending.surgeMultiplier,
          luxuryMarkupPercent: pending.luxuryMarkupPercent,
          stopSurchargePercent:
            pending.stopSurchargePercent ?? existing.stopSurchargePercent,
          isActive: pending.isActive,
          effectiveFrom: pending.effectiveFrom ?? existing.effectiveFrom,
          effectiveUntil: pending.effectiveUntil ?? existing.effectiveUntil,
          pendingOperation: 'update',
        });
      }
    }

    return Array.from(byId.values());
  }, [pricingRules, visiblePricingDrafts]);

  // Mirrors the API's penalty base: the active rule in effect now for the ride
  // type, latest effective-from first. Staged updates and deletes count; a
  // staged create counts only after Confirm Changes.
  const activePricingRuleFor = (rideType: string) => {
    const now = Date.now();
    let active: (typeof displayPricingRules)[number] | undefined;
    for (const rule of displayPricingRules) {
      if (
        rule.rideType !== rideType ||
        !rule.isActive ||
        rule.pendingOperation === 'create' ||
        rule.pendingOperation === 'delete'
      )
        continue;
      const from = Date.parse(rule.effectiveFrom);
      if (!(from <= now)) continue;
      if (rule.effectiveUntil && !(Date.parse(rule.effectiveUntil) > now))
        continue;
      if (!active || from > Date.parse(active.effectiveFrom)) active = rule;
    }
    return active;
  };

  // The penalty is per ride type: show it on the active rule's card, or on the
  // ride type's first saved rule when none is active. Never on a staged create.
  const penaltyCardIdFor = (rideType: string) =>
    (
      activePricingRuleFor(rideType) ??
      displayPricingRules.find(
        (candidate) =>
          candidate.rideType === rideType &&
          candidate.pendingOperation !== 'create' &&
          candidate.pendingOperation !== 'delete',
      )
    )?.id;

  const pendingTotal =
    combinedConfigChanges.length + pendingPricingChanges.length;
  const changelogEntries =
    changelogTarget?.type === 'config' ? configChangelog : pricingChangelog;
  const changelogLoading =
    changelogTarget?.type === 'config'
      ? configChangelogLoading
      : pricingChangelogLoading;

  return (
    <div className="space-y-4">
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
          items={tabs}
          activeValue={activeTab}
          onChange={setActiveTab}
        />
      </div>

      {/* <div className="mb-4 flex items-start justify-between gap-4"> */}
      <PageHeader
        title="System Configurations"
        subtitle="Manage system-wide settings and pricing rules."
        right={
          documentSlug || activeTab === 'configs' || activeTab === 'pricing' ? (
            <div className="flex flex-wrap items-center gap-2">
              {documentSlug ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setOpenDocument(documentSlug)}
                >
                  Documentation
                </button>
              ) : null}
              {activeTab === 'configs' ? (
                <button
                  type="button"
                  disabled={draftsLocked}
                  onClick={() => {
                    if (!canChangeDraft()) return;
                    resetConfigForm();
                    setIsConfigModalOpen(true);
                  }}
                  className="btn-green"
                >
                  <EcorideAddIcon
                    aria-hidden="true"
                    sx={{ fontSize: 16 }}
                  />
                  Add Configuration
                </button>
              ) : null}
              {activeTab === 'pricing' ? (
                <button
                  type="button"
                  disabled={draftsLocked}
                  onClick={() => {
                    if (!canChangeDraft()) return;
                    resetPricingForm();
                    setIsPricingModalOpen(true);
                  }}
                  className="btn-green"
                >
                  <EcorideAddIcon
                    aria-hidden="true"
                    sx={{ fontSize: 16 }}
                  />
                  Add Pricing Rule
                </button>
              ) : null}
            </div>
          ) : undefined
        }
      />
      {openDocument ? (
        <AdminDocumentPortal
          slug={openDocument}
          onClose={() => setOpenDocument(null)}
        />
      ) : null}
      {/* <div className="flex flex-col items-end gap-2"> */}
      {/* </div> */}
      {/* </div> */}

      {/* <div className="mb-4 rounded-2xl border border-slate-200 bg-white/80 px-4 py-2 text-xs text-slate-600 shadow-sm">
        AdminHub notifications are always sent after a successful confirmation. Email is optional and defaults to off.
      </div> */}

      {savingChanges || refreshingRows ? (
        <InlineNotice tone="info" className="mb-3">
          {savingChanges
            ? 'Saving changes and refreshing settings and pricing rules…'
            : 'Refreshing settings and pricing rules…'}
        </InlineNotice>
      ) : null}

      {initialRowsFailed ? (
        <InlineNotice
          tone="error"
          className="mb-3"
          action={{
            label: 'Retry Refresh',
            onClick: () => {
              if (configsQuery.data === undefined && configsQuery.isError) {
                void configsQuery.refetch();
              }
              if (pricingQuery.data === undefined && pricingQuery.isError) {
                void pricingQuery.refetch();
              }
            },
          }}
        >
          Settings and pricing rules could not be loaded. Refresh to continue editing.
        </InlineNotice>
      ) : null}

      {coordinationFailed ? (
        <InlineNotice tone="error" className="mb-3" action={{
          label: 'Retry',
          onClick: () => void syncConfirmation(),
        }}>
          Settings confirmation could not access shared browser storage.
        </InlineNotice>
      ) : null}

      {confirmation?.attemptId && !confirmation.legacy && !confirmChangesMutation.isPending ? (
        <InlineNotice tone="error" className="mb-3" action={resolvingAttempt ? undefined : {
          label: 'Check save outcome',
          onClick: () => void checkSaveOutcome(),
        }}>
          {resolutionMessage || (resolvingAttempt
            ? 'Checking the save outcome.'
            : 'A settings save is awaiting confirmation. Check its outcome to continue editing.')}
        </InlineNotice>
      ) : null}

      {confirmation?.legacy && !confirmChangesMutation.isPending ? (
        <InlineNotice
          tone={legacyRecoveryMessage ? 'error' : 'info'}
          className="mb-3"
          action={{
            label: 'Recover legacy save',
            onClick: () => void recoverLegacySave(),
            disabled: recoveringLegacy || coordinationFailed || !legacyLockAvailable,
          }}
        >
          A legacy settings save is awaiting reconciliation. Settings and pricing are read-only.
          {legacyRecoveryMessage && <div>{legacyRecoveryMessage}</div>}
        </InlineNotice>
      ) : null}

      {!legacyLockAvailable && (!settingsConfirmationEnabled || confirmation?.legacy) ? (
        <InlineNotice tone="warning" className="mb-3">
          Legacy settings saves and recovery require a secure connection and a browser with Web Locks.
          Settings and pricing can still be viewed.
        </InlineNotice>
      ) : null}

      {!settingsConfirmationEnabled && activeTab === 'configs' && isSuperAdmin ? (
        <InlineNotice tone="info" className="mb-3">
          Acceptance account settings require the upgraded confirmation service.
        </InlineNotice>
      ) : null}

      {!confirmation?.attemptId && !coordinationFailed && settingsConfirmationEnabled &&
        (confirmationCapability.isError || confirmationCapability.data === false) ? (
        <InlineNotice tone="error" className="mb-3" action={{
          label: 'Retry',
          onClick: () => void confirmationCapability.refetch(),
        }}>
          Settings confirmation is unavailable. Settings and pricing can still be viewed.
        </InlineNotice>
      ) : null}

      {rowsRefresh === 'failed' && !confirmation?.attemptId && confirmation ? (
        <InlineNotice
          tone="error"
          className="mb-3"
          action={{
            label: 'Retry Refresh',
            onClick: () => {
              void refreshConfirmedRows(confirmation.revision);
            },
          }}
        >
          {confirmationResponse
            ? 'Changes were saved, but settings and pricing rules could not be refreshed.'
            : 'Settings and pricing rules could not be refreshed.'}
          {' '}Refresh to continue editing.
        </InlineNotice>
      ) : null}

      {resolutionOutcome && !confirmation?.attemptId && rowsRefresh === 'idle' ? (
        <InlineNotice tone={resolutionOutcome === 'committed' ? 'success' : 'info'} className="mb-3">
          {resolutionOutcome === 'committed' ? 'The changes were saved.' : 'The changes were not applied.'}
        </InlineNotice>
      ) : null}

      {confirmChangesMutation.isError && !confirmation?.attemptId && !resolutionOutcome && !capabilityRequired ? (
        <InlineNotice tone="error" className="mb-3">
          {resolutionMessage || getConfirmChangesErrorMessage(confirmChangesMutation.error)}
        </InlineNotice>
      ) : null}

      {confirmChangesMutation.isSuccess && confirmationResponse ? (
        <InlineNotice
          tone="success"
          className="mb-3"
        >
          Applied {confirmationResponse.appliedSummaries.length} staged
          change
          {confirmationResponse.appliedSummaries.length === 1 ? '' : 's'}
          .
          {confirmationResponse.adminHubNotificationSent
            ? ' Admin notification sent.'
            : ' Admin notification could not be sent.'}
          {confirmationResponse.emailNotificationRequested
            ? confirmationResponse.emailNotificationSent
              ? ` Email sent to ${confirmationResponse.emailRecipients.length} recipient${confirmationResponse.emailRecipients.length === 1 ? '' : 's'}.`
              : ' Email was requested but not sent.'
            : ' Email not requested.'}
        </InlineNotice>
      ) : null}

      {confirmationResponse?.conflictCount ? (
        <InlineNotice
          tone="warning"
          className="mb-3"
        >
          {formatSafeServerConflicts(confirmationResponse.conflicts) ??
            CONFIRM_CHANGES_FALLBACK_ERROR}
        </InlineNotice>
      ) : null}

      {driverPromotionReview && !confirmation?.attemptId ? (
        <BorderedPageSection
          title={`Review Driver Promotion · ${driverPromotionReview.draft.title}`}
          padding="y"
          contentClassName="space-y-2"
          right={
            <button type="button" className="btn-secondary" disabled={draftsLocked}
              onClick={() => {
                setDriverPromotionReview(undefined);
                confirmChangesMutation.reset();
              }}>
              Remove from review
            </button>
          }
        >
          <p className="text-xs text-foreground">
            Admission {driverPromotionReview.draft.enabled ? 'enabled' : 'disabled'} · Settlement {driverPromotionReview.draft.pauseSettlement ? 'paused' : 'scheduled'}
          </p>
          {driverPromotionReview.preview.maximumLiabilityMwk != null && (
            <p className="text-xs text-muted-foreground">
              Maximum campaign spend {formatMoney(driverPromotionReview.preview.maximumLiabilityMwk)}
            </p>
          )}
          {driverPromotionReview.preview.firstSettlementLocal && (
            <p className="text-xs text-muted-foreground">
              Settlement (CAT) {driverPromotionReview.preview.firstSettlementLocal}
              {driverPromotionReview.preview.lastSettlementLocal !== driverPromotionReview.preview.firstSettlementLocal
                ? ` to ${driverPromotionReview.preview.lastSettlementLocal}`
                : ''}
            </p>
          )}
          {campaignHasConflictingDraft ? (
            <InlineNotice tone="error">
              Other staged settings overlap these campaign changes. Remove the campaign from review or clear the conflicting staged settings.
            </InlineNotice>
          ) : (
            <p className="text-xs text-muted-foreground">Review the staged settings below, then select Confirm Changes.</p>
          )}
        </BorderedPageSection>
      ) : null}

      {activeTab === 'maps_limits' && <GoogleMapsLimitsSettings />}

      {activeTab === 'corporate_billing' && <CorporateBillingSettings />}

      {activeTab === 'configs' && (
        <div>
          <div className="mb-4 flex flex-col justify-between gap-2 lg:flex-row lg:items-center">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center flex-wrap">
              <SelectorMenu
                menuRef={configCategoryMenu.menuRef}
                isOpen={configCategoryMenu.isOpen}
                selectedLabel={selectedCategoryLabel}
                options={configCategoryOptions}
                onToggle={configCategoryMenu.toggleMenu}
                onSelect={(value) => {
                  setSelectedConfigCategory(value);
                  configCategoryMenu.closeMenu();
                }}
                showDescriptions
                wrapperClassName="w-full sm:w-72"
                menuClassName="max-h-80 overflow-y-auto"
              />
              <SearchInputControl
                wrapperClassName="sm:w-72 lg:w-80"
                placeholder="Search config names or descriptions..."
                value={configSearchInput}
                onValueChange={setConfigSearchInput}
                aria-label="Search configurations by name or description"
              />
            </div>
            {/* Confirmations */}
            <div className="flex justify-end items-center gap-2 shrink-0">
              <span className="px-2 py-0.5 text-xs font-medium text-foreground">
                Pending Changes: {pendingTotal}
              </span>
              <button
                type="button"
                onClick={confirmPendingChanges}
                disabled={pendingTotal === 0 || draftsLocked || legacyBatchBlocked || championActivationBlocked || campaignHasConflictingDraft || editorOpen}
                className="btn-green disabled:opacity-50"
              >
                {savingChanges ? 'Saving...' : 'Confirm Changes'}
              </button>
            </div>
          </div>

          {showPromotionGroup('Driver Promotions') ? (
            <BorderedPageSection
              title={<span className="inline-flex flex-wrap items-center gap-2">
                Driver Promotions <StatusPill status="info">All campaigns</StatusPill>
              </span>}
              right={<span className="text-xs text-muted-foreground">{isSuperAdmin ? 'Review with Confirm Changes' : 'Read only'}</span>}
              padding="y"
              dividers="both"
            >
              <PromotionControls {...controlProps} keys={[
                DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY,
                DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY,
              ]} />
            </BorderedPageSection>
          ) : null}

          {confirmedRowsReady && (championHasDrafts ||
            (championAvailable && (showPromotionGroup(CHAMPION_CATEGORY) ||
              (!configSearchInput.trim() && selectedConfigCategory === 'all')))) ? (
            <BorderedPageSection
              title={CHAMPION_CATEGORY}
              dividers="both"
              padding="y"
              contentClassName="space-y-3"
              right={championSetup ? setupLink : championHasDrafts && isSuperAdmin && driverPromotionReview?.draft.kind !== 'shortRidesChampion' ? (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={draftsLocked || editorOpen}
                  onClick={() => void discardChampionDrafts()}
                >
                  Discard campaign changes
                </button>
              ) : undefined}
            >
              <div className="flex flex-wrap items-center gap-2">
                {!championHasDrafts && !savedChampionPreview ? (
                  <StatusPill status="pending">
                    {configsQuery.isFetching || championPreview.isLoading
                      ? 'Checking saved settings'
                      : 'Saved status unavailable'}
                  </StatusPill>
                ) : (
                  <>
                    <StatusPill status={championEnabled ? 'active' : 'pending'}>
                      {championEnabled ? 'Enabled' : 'Disabled'}
                    </StatusPill>
                    {championPauseSettlement ? (
                      <StatusPill status="pending">Settlement held</StatusPill>
                    ) : null}
                  </>
                )}
                {championHasDrafts ? <StatusPill status="pending">Staged preview</StatusPill> : null}
                {!isSuperAdmin ? <span className="admin-text-caption">Read only</span> : null}
              </div>
              {championSetup ? (
                <p className="admin-text-caption">Short Rides Champion is not configured yet. Set up the campaign in Driver Promotions before enabling it. Awards stay on hold.</p>
              ) : savedChampionPreview?.revisionId ? (
                <p className="admin-text-caption break-all">
                  Saved database revision <span className="font-mono">{savedChampionPreview.revisionId}</span>
                </p>
              ) : savedChampionPreview ? (
                <p className="admin-text-caption">No complete saved database revision.</p>
              ) : null}
              {configsQuery.isError || championPreview.isError ? (
                <InlineNotice
                  tone="error"
                  action={{
                    label: 'Retry',
                    onClick: () => {
                      if (configsQuery.isError) void configsQuery.refetch();
                      else void championPreview.refetch();
                    },
                  }}
                >
                  The saved campaign revision could not be loaded.
                </InlineNotice>
              ) : null}
              {savedChampionPreview?.validationError ? (
                <InlineNotice tone="warning">
                  Saved settings. {savedChampionPreview.validationError}
                </InlineNotice>
              ) : null}
              {(championHasDrafts || (savedChampionPreview && !championSetup && !savedChampionPreview.validationError)) && championReview.errors.length > 0 ? (
                <InlineNotice tone={championActivationBlocked ? 'error' : 'warning'}>
                  {championReview.errors.join(' ')}
                </InlineNotice>
              ) : null}
              {!championSetup && (championHasDrafts || savedChampionPreview) ? (
                <PromotionControls
                  {...controlProps}
                  incomplete={championReview.errors.length > 0 || (!championHasDrafts && Boolean(savedChampionPreview?.validationError))}
                  keys={[
                    'ShortRidesChampion:Enabled', 'ShortRidesChampion:PauseSettlement',
                    'ShortRidesChampion:AnnounceEnabled', 'ShortRidesChampion:NotifyWinnerEnabled',
                  ]}
                />
              ) : null}
              {championSchedule ? (
                <div className="space-y-1 text-xs text-foreground">
                  <p className="admin-text-caption">All times CAT. Trips count from midnight until the cutoff, exclusive.</p>
                  <p>
                    First day opens {formatChampionLocalDateTime(championSchedule.first.start)},{' '}
                    closes {formatChampionLocalDateTime(championSchedule.first.close)},{' '}
                    with payment scheduled for {formatChampionLocalDateTime(championSchedule.first.payment)}.
                  </p>
                  {championSchedule.first.start !== championSchedule.last.start ? (
                    <p>
                      Last day opens {formatChampionLocalDateTime(championSchedule.last.start)},{' '}
                      closes {formatChampionLocalDateTime(championSchedule.last.close)},{' '}
                      with payment scheduled for {formatChampionLocalDateTime(championSchedule.last.payment)}.
                    </p>
                  ) : null}
                </div>
              ) : null}
              {championReview.liability !== null ? (
                <p className="text-xs text-foreground">
                  Projected maximum spend for {championReview.dayCount} {championReview.dayCount === 1 ? 'day' : 'days'} is{' '}
                  MWK {championReview.liability.toLocaleString('en-GB')}.
                  {championReview.budget !== null ? ` Budget is MWK ${championReview.budget.toLocaleString('en-GB')}.` : ''}
                </p>
              ) : null}
              {championReview.notice ? (
                <div className="space-y-1">
                  <h4 className="text-xs font-medium text-foreground">Advance notice preview</h4>
                  <p className="text-xs text-muted-foreground">{championReview.notice}</p>
                </div>
              ) : null}
            </BorderedPageSection>
          ) : null}

          {showPromotionGroup('Most Rides') ? (
            <BorderedPageSection
              title="Most Rides"
              right={mostRidesIncomplete ? setupLink : !isSuperAdmin ? <span className="admin-text-caption">Read only</span> : undefined}
              padding="y"
              dividers="both"
            >
              {mostRidesIncomplete ? (
                <p className="admin-text-caption">Most Rides needs complete settings in Driver Promotions before it can start or pay awards.</p>
              ) : null}
              <PromotionControls
                {...controlProps}
                incomplete={mostRidesIncomplete}
                keys={['MostRidesCampaign:Enabled', 'MostRidesCampaign:PauseSettlement']}
              />
            </BorderedPageSection>
          ) : null}

          {configSearchInput.trim() && filteredDisplayConfigs.length > 0 ? (
            <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
              <span>
                Showing {filteredDisplayConfigs.length} configuration
                {filteredDisplayConfigs.length === 1 ? '' : 's'} matching
                &ldquo;{configSearchInput.trim()}
                &rdquo;
                {selectedConfigCategory !== 'all'
                  ? ` in ${selectedConfigCategory}`
                  : ''}
              </span>
              <button
                type="button"
                onClick={() => setConfigSearchInput('')}
                className="font-medium text-primary hover:underline"
              >
                Clear
              </button>
            </div>
          ) : null}

          {/* {selectedConfigCategory === 'Disbursements' && disbursementMasterSwitches.length > 0 ? (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/70 dark:bg-amber-950/20">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h2 className="text-sm max-sm:text-xs font-medium text-amber-950 dark:text-amber-100">Driver disbursement safety controls</h2>
                  <p className="mt-1 max-w-3xl text-xs text-amber-800 dark:text-amber-200/80">
                    These database-backed master switches override deployment environment defaults while active.
                    Keep automated payouts disabled and dry-run enabled until provider reconciliation has passed.
                    {!isSuperAdmin ? ' These financial controls are read-only for non-super-admin accounts.' : ''}
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {disbursementMasterSwitches.map((config) => {
                    if (!config) return null;
                    const catalogueEntry = catalogueByKey.get(config.key);
                    const enabled = (config.isActive ? config.value : config.effectiveValue ?? config.value).toLowerCase() === 'true';
                    return (
                      <button
                        key={config.key}
                        type="button"
                        className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-left shadow-sm transition hover:border-amber-300 dark:border-amber-900 dark:bg-slate-950"
                        disabled={!isSuperAdmin}
                        onClick={() => {
                          setEditingConfig(config);
                          setConfigForm({
                            key: config.key,
                            value: config.value,
                            description: config.description,
                            dataType: config.dataType,
                            isActive: config.isActive,
                          });
                          setIsConfigModalOpen(true);
                        }}
                      >
                        <span className="block text-xs font-medium text-muted-foreground dark:text-gray-300">
                          {formatConfigName(config.label || catalogueEntry?.label || config.key)}
                        </span>
                        <span className={`mt-1 block text-xs font-medium ${enabled ? 'text-green-700' : 'text-red-700'}`}>
                          {config.isActive ? config.value.toUpperCase() : 'INACTIVE · ENV FALLBACK'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null} */}

          {(() => {
            const normalizedInlineSearch = configSearchInput.trim().toLowerCase();
            const showMapsSection =
              (selectedConfigCategory === 'all' ||
                selectedConfigCategory === 'Maps') &&
              (!normalizedInlineSearch ||
                'maps stop dot ux style pinball pulsingdot marker'.includes(
                  normalizedInlineSearch,
                ) ||
                MAPS_STOP_DOT_UX_STYLE_KEY.toLowerCase().includes(
                  normalizedInlineSearch,
                ));
            const showChainedSection =
              (selectedConfigCategory === 'all' ||
                selectedConfigCategory === 'Dispatch') &&
              (!normalizedInlineSearch ||
                'dispatch chained ride enabled min progress percent queue'.includes(
                  normalizedInlineSearch,
                ) ||
                DISPATCH_CHAINED_RIDE_ENABLED_KEY.toLowerCase().includes(
                  normalizedInlineSearch,
                ) ||
                DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY.toLowerCase().includes(
                  normalizedInlineSearch,
                ));

            if (!showMapsSection && !showChainedSection) {
              return null;
            }

            const stopDotStyleValue = normalizeStopDotUxStyle(
              stagedConfigValue(MAPS_STOP_DOT_UX_STYLE_KEY) ??
                STOP_DOT_UX_STYLE_DEFAULT,
            );
            const stopDotStaged = visibleConfigDrafts.some(
              (draft) => draft.key === MAPS_STOP_DOT_UX_STYLE_KEY,
            );
            const stopDotLocked =
              draftsLocked || configWriteLocked(MAPS_STOP_DOT_UX_STYLE_KEY);

            const chainedEnabledRaw =
              stagedConfigValue(DISPATCH_CHAINED_RIDE_ENABLED_KEY) ??
              CHAINED_RIDE_ENABLED_DEFAULT;
            const chainedEnabled =
              chainedEnabledRaw.trim().toLowerCase() === 'true';
            const chainedEnabledStaged = visibleConfigDrafts.some(
              (draft) => draft.key === DISPATCH_CHAINED_RIDE_ENABLED_KEY,
            );
            const chainedEnabledLocked =
              draftsLocked ||
              configWriteLocked(DISPATCH_CHAINED_RIDE_ENABLED_KEY);

            const chainedProgressCommitted =
              stagedConfigValue(
                DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
              ) ?? String(CHAINED_RIDE_MIN_PROGRESS_DEFAULT);
            const chainedProgressDisplay =
              chainedProgressOverride ?? chainedProgressCommitted;
            const chainedProgressNumeric = Number(chainedProgressDisplay);
            const chainedProgressSliderValue =
              Number.isFinite(chainedProgressNumeric)
                ? Math.min(
                    CHAINED_RIDE_MIN_PROGRESS_MAX,
                    Math.max(
                      CHAINED_RIDE_MIN_PROGRESS_MIN,
                      Math.round(chainedProgressNumeric),
                    ),
                  )
                : CHAINED_RIDE_MIN_PROGRESS_DEFAULT;
            const chainedProgressStaged = visibleConfigDrafts.some(
              (draft) =>
                draft.key === DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
            );
            const chainedProgressLocked =
              draftsLocked ||
              configWriteLocked(
                DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
              );

            const handleChainedProgressInputChange = (raw: string) => {
              const error = validateChainedRideMinProgressPercent(raw);
              if (error) {
                setChainedProgressOverride(raw);
                setChainedProgressError(error);
                return;
              }
              setChainedProgressOverride(null);
              setChainedProgressError(null);
              stageOrRevertInlineConfig(
                DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
                raw.trim(),
                TRACK2_SYSTEM_CONFIG_METADATA[
                  DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY
                ].dataType,
                TRACK2_SYSTEM_CONFIG_METADATA[
                  DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY
                ].description,
              );
            };

            return (
              <div className="mb-4">
                {showMapsSection ? (
                  <BorderedPageSection
                    title={
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>Maps &amp; Navigation Marker Style</span>
                        <StatusPill status="info">
                          Client Runtime Config
                        </StatusPill>
                        {stopDotStaged ? (
                          <StatusPill status="pending">Staged Edit</StatusPill>
                        ) : null}
                      </span>
                    }
                    right={
                      <span className="text-xs text-muted-foreground">
                        Exposed via{' '}
                        <code className="font-mono text-foreground">
                          GET /api/config/client
                        </code>
                      </span>
                    }
                    padding="y"
                  >
                    <div className="mt-3 grid grid-cols-1 gap-5 lg:grid-cols-12">
                      <div className="lg:col-span-7">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <code className="rounded bg-muted px-2 py-0.5 font-mono text-foreground">
                            {MAPS_STOP_DOT_UX_STYLE_KEY}
                          </code>
                          <span className="text-muted-foreground">
                            Enum: PinBall | PulsingDot · Default:{' '}
                            {STOP_DOT_UX_STYLE_DEFAULT}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {getConfigDisplayDescription(
                            MAPS_STOP_DOT_UX_STYLE_KEY,
                            catalogueByKey.get(MAPS_STOP_DOT_UX_STYLE_KEY)
                              ?.description,
                          )}
                        </p>
                        <div className="mt-3 max-w-md">
                          <DataSelector
                            label="Marker UX style"
                            ariaLabel="Maps StopDotUxStyle"
                            value={stopDotStyleValue}
                            disabled={stopDotLocked}
                            onChange={(nextStyle) =>
                              stageOrRevertInlineConfig(
                                MAPS_STOP_DOT_UX_STYLE_KEY,
                                normalizeStopDotUxStyle(nextStyle),
                                TRACK2_SYSTEM_CONFIG_METADATA[
                                  MAPS_STOP_DOT_UX_STYLE_KEY
                                ].dataType,
                                TRACK2_SYSTEM_CONFIG_METADATA[
                                  MAPS_STOP_DOT_UX_STYLE_KEY
                                ].description,
                              )
                            }
                            options={STOP_DOT_UX_STYLE_OPTIONS.map(
                              (option) => ({
                                value: option.value,
                                label: option.label,
                              }),
                            )}
                          />
                        </div>
                      </div>
                      <div className="lg:col-span-5">
                        <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          Live Mobile Map Preview Chips
                        </p>
                        <StopDotStylePreviewChips
                          selectedStyle={stopDotStyleValue}
                          disabled={stopDotLocked}
                          onSelect={(nextStyle) =>
                            stageOrRevertInlineConfig(
                              MAPS_STOP_DOT_UX_STYLE_KEY,
                              nextStyle,
                              TRACK2_SYSTEM_CONFIG_METADATA[
                                MAPS_STOP_DOT_UX_STYLE_KEY
                              ].dataType,
                              TRACK2_SYSTEM_CONFIG_METADATA[
                                MAPS_STOP_DOT_UX_STYLE_KEY
                              ].description,
                            )
                          }
                        />
                      </div>
                    </div>
                  </BorderedPageSection>
                ) : null}

                {showChainedSection ? (
                  <BorderedPageSection
                    title={
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>Chained Ride Dispatch (In-Progress Queueing)</span>
                        <StatusPill status="active">Dispatch Policy</StatusPill>
                      </span>
                    }
                    right={
                      <span className="text-xs text-muted-foreground">
                        Scoped per-request via{' '}
                        <code className="font-mono text-foreground">
                          SystemConfigurationProvider
                        </code>
                      </span>
                    }
                    dividers="both"
                    padding="y"
                  >
                    <div className="mt-3 grid grid-cols-1 divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0">
                      <div className="pb-4 md:pb-0 md:pr-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-foreground">
                            {DISPATCH_CHAINED_RIDE_ENABLED_KEY}
                          </code>
                          <StatusPill
                            status={chainedEnabled ? 'active' : 'inactive'}
                          >
                            {chainedEnabled ? 'Active · true' : 'Inactive · false'}
                          </StatusPill>
                          {chainedEnabledStaged ? (
                            <StatusPill status="pending">Staged</StatusPill>
                          ) : null}
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {getConfigDisplayDescription(
                            DISPATCH_CHAINED_RIDE_ENABLED_KEY,
                            catalogueByKey.get(
                              DISPATCH_CHAINED_RIDE_ENABLED_KEY,
                            )?.description,
                          )}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-medium text-foreground">
                              Enable Chained Ride Dispatch
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Broadcasts privacy-safe preceding dropoff to queued
                              rider
                            </p>
                          </div>
                          <ConfigSwitch
                            checked={chainedEnabled}
                            label="Enable Chained Ride Dispatch"
                            disabled={chainedEnabledLocked}
                            onClick={() =>
                              stageOrRevertInlineConfig(
                                DISPATCH_CHAINED_RIDE_ENABLED_KEY,
                                chainedEnabled ? 'false' : 'true',
                                TRACK2_SYSTEM_CONFIG_METADATA[
                                  DISPATCH_CHAINED_RIDE_ENABLED_KEY
                                ].dataType,
                                TRACK2_SYSTEM_CONFIG_METADATA[
                                  DISPATCH_CHAINED_RIDE_ENABLED_KEY
                                ].description,
                              )
                            }
                          />
                        </div>
                      </div>

                      <div className="pt-4 md:pl-5 md:pt-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-foreground">
                            {DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY}
                          </code>
                          {chainedProgressStaged ? (
                            <StatusPill status="pending">
                              Staged: {chainedProgressCommitted}%
                            </StatusPill>
                          ) : null}
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {getConfigDisplayDescription(
                            DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
                            catalogueByKey.get(
                              DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
                            )?.description,
                          )}
                        </p>
                        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                          <div className="flex items-center gap-1.5 sm:w-28 shrink-0">
                            <InputControl
                              aria-label="Chained ride minimum progress percentage"
                              aria-invalid={Boolean(chainedProgressError)}
                              aria-describedby={
                                chainedProgressError
                                  ? `${panelTitleId}-chained-progress-error`
                                  : undefined
                              }
                              type="number"
                              step="1"
                              min={CHAINED_RIDE_MIN_PROGRESS_MIN}
                              max={CHAINED_RIDE_MIN_PROGRESS_MAX}
                              disabled={chainedProgressLocked}
                              className="input-corporate"
                              value={chainedProgressDisplay}
                              onChange={(event) =>
                                handleChainedProgressInputChange(
                                  event.target.value,
                                )
                              }
                            />
                            <span className="text-xs font-medium text-muted-foreground">
                              %
                            </span>
                          </div>
                          <div className="flex-1">
                            <input
                              type="range"
                              aria-label="Chained ride minimum progress slider"
                              min={CHAINED_RIDE_MIN_PROGRESS_MIN}
                              max={CHAINED_RIDE_MIN_PROGRESS_MAX}
                              step={1}
                              disabled={chainedProgressLocked}
                              value={chainedProgressSliderValue}
                              onChange={(event) =>
                                handleChainedProgressInputChange(
                                  event.target.value,
                                )
                              }
                              className="h-2 w-full cursor-pointer accent-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                            />
                            <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                              <span>Min {CHAINED_RIDE_MIN_PROGRESS_MIN}%</span>
                              <span className="font-medium text-teal-700 dark:text-teal-300">
                                {CHAINED_RIDE_MIN_PROGRESS_DEFAULT}% (Recommended)
                              </span>
                              <span>Max {CHAINED_RIDE_MIN_PROGRESS_MAX}%</span>
                            </div>
                          </div>
                        </div>
                        {chainedProgressError ? (
                          <p
                            id={`${panelTitleId}-chained-progress-error`}
                            role="alert"
                            className="mt-1.5 text-xs text-destructive"
                          >
                            {chainedProgressError}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </BorderedPageSection>
                ) : null}
              </div>
            );
          })()}

          {configsLoading ? (
            <DataState
              kind="loading"
              label="Loading configurations"
            />
          ) : filteredDisplayConfigs.length === 0 ? (
            <DataState
              kind="empty"
              title={
                configSearchInput.trim()
                  ? `No configurations match "${configSearchInput.trim()}"${selectedConfigCategory !== 'all' ? ` in ${selectedConfigCategory}` : ''}.`
                  : 'No configurations are persisted in this category.'
              }
              action={
                configSearchInput.trim() ? (
                  <button
                    type="button"
                    onClick={() => setConfigSearchInput('')}
                    className="btn-secondary text-xs"
                  >
                    Clear search
                  </button>
                ) : undefined
              }
            />
          ) : (
            // ResponsiveDataSurface is a custom component that takes care of rendering a table on desktop and a card layout on mobile. It accepts two props: 'mobile' and 'desktop', which are the respective JSX elements to render for each view.
            <ResponsiveDataSurface
              mobile={filteredDisplayConfigs.map((config) => {
                const catalogueEntry = catalogueByKey.get(config.key);
                const description = tableDescription(config);
                return (
                  <div
                    key={config.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          className="break-words text-sm max-sm:text-xs font-medium text-foreground"
                          title={config.key}
                        >
                          {getConfigDisplayLabel(
                            config.key,
                            config.label || catalogueEntry?.label,
                          )}
                        </p>
                        <p className="mt-1 break-words text-xs font-medium text-muted-foreground">
                          <ConfigValue
                            configKey={config.key}
                            value={
                              isDriverPromotionsConfig(config.key) &&
                              config.isActive &&
                              !config.pendingOperation
                                ? config.effectiveValue ?? config.value
                                : config.key === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY &&
                                    !config.isActive &&
                                    !isCatalogueConfig(config)
                                  ? 'Off'
                                  : config.value
                            }
                          />
                        </p>
                        {!campaignCategory(config.key) && config.key !== DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY && !config.isActive && !isCatalogueConfig(config) && config.effectiveValue ? (
                          <p className="mt-1 text-xs font-medium text-[color:var(--status-info-fg)]">
                            Effective fallback:{' '}
                            <ConfigValue
                              configKey={config.key}
                              value={config.effectiveValue}
                            />
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <StatusPill status={config.isActive ? 'active' : 'pending'}>
                          {config.isActive
                            ? 'Database Override'
                            : isCatalogueConfig(config)
                              ? 'Default'
                              : campaignCategory(config.key) || config.key === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY
                                ? 'Inactive'
                                : `${config.effectiveSource ?? 'Environment'} Fallback`}
                        </StatusPill>
                        {config.pendingOperation ? (
                          <StatusPill status="pending">
                            Pending {config.pendingOperation}
                          </StatusPill>
                        ) : null}
                        <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                          {formatDate(config.updatedAt || config.createdAt)}
                        </span>
                      </div>
                    </div>

                    {description ? (
                      <p className="mt-3 text-xs text-muted-foreground">
                        {description}
                      </p>
                    ) : null}

                    <div className="mt-4 flex items-center justify-end border-t border-border pt-3">
                      <RowActionsMenu
                        items={[
                          {
                            label: 'Changelog',
                            onSelect: () =>
                              setChangelogTarget({
                                type: 'config',
                                key: config.key,
                                title: getConfigDisplayLabel(config.key, config.label || catalogueEntry?.label),
                              }),
                          },
                          ...(!requiresSuperAdminConfig(
                            config.key,
                            config.category ?? catalogueEntry?.category,
                          ) || isSuperAdmin
                            ? [
                                {
                                  label: 'Edit',
                                  disabled: configWriteLocked(config.key),
                                  onSelect: () => {
                                    if (!canChangeDraft() || configWriteLocked(config.key)) return;
                                    setConfigFormError('');
                                    setConfigValueError('');
                                    setEditingConfig(config);
                                    setConfigForm({
                                      key: config.key,
                                      value: config.value,
                                      description: config.description,
                                      dataType: config.dataType,
                                      isActive: config.isActive || isCatalogueConfig(config),
                                    });
                                    setIsConfigModalOpen(true);
                                  },
                                } as const,
                                ...configDeleteActions(config),
                              ]
                            : []),
                        ]}
                      />
                    </div>
                  </div>
                );
              })}
              desktop={
                <TableSurface id="table-system-configs-keys">
                  <StandardTable defaultClientSort={{ column: 4, direction: 'descending' }}>
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell className="w-[200px]">
                          Key
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[230px]">
                          Value
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[300px]">
                          Description
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[120px]">
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[180px]">
                          Last Changed
                        </StandardHeadCell>
                        <StandardActionsHead />
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-card">
                      {filteredDisplayConfigs.map((config) => {
                        const catalogueEntry = catalogueByKey.get(config.key);
                        return (
                          <tr
                            key={config.id}
                            className="hover:bg-muted/40"
                          >
                            <td className="px-4 py-2 text-xs text-foreground">
                              <div
                                className="font-medium text-xs"
                                title={config.key}
                              >
                                {getConfigDisplayLabel(
                                  config.key,
                                  config.label || catalogueEntry?.label,
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2 text-xs font-medium text-foreground">
                              <div>
                                <ConfigValue
                                  configKey={config.key}
                                  value={
                                    isDriverPromotionsConfig(config.key) &&
                                    config.isActive &&
                                    !config.pendingOperation
                                      ? config.effectiveValue ?? config.value
                                      : config.key === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY &&
                                          !config.isActive &&
                                          !isCatalogueConfig(config)
                                        ? 'Off'
                                        : config.value
                                  }
                                />
                              </div>
                              {!campaignCategory(config.key) && config.key !== DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY && !config.isActive && !isCatalogueConfig(config) && config.effectiveValue ? (
                                <div className="mt-1 whitespace-nowrap text-xs font-medium text-[color:var(--status-info-fg)]">
                                  Effective:{' '}
                                  <ConfigValue
                                    configKey={config.key}
                                    value={config.effectiveValue}
                                  />
                                </div>
                              ) : null}
                            </td>
                            <td className="px-4 py-2 whitespace-normal text-xs text-muted-foreground">
                              {tableDescription(config)}
                            </td>
                            {/* Status pill */}
                            <td className="px-4 py-2 whitespace-nowrap text-xs">
                              <div className="flex items-center gap-2">
                                <StatusPill
                                  status={config.isActive ? 'active' : 'pending'}
                                >
                                  {config.isActive
                                    ? 'Database override'
                                    : isCatalogueConfig(config)
                                      ? 'Default'
                                      : campaignCategory(config.key) || config.key === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY
                                        ? 'Inactive'
                                        : `${config.effectiveSource ?? 'environment'} fallback`}
                                </StatusPill>
                                {config.pendingOperation ? (
                                  <StatusPill status="pending">
                                    Pending {config.pendingOperation}
                                  </StatusPill>
                                ) : null}
                              </div>
                            </td>
                            <td
                              className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground"
                              data-sort-type="date"
                              data-sort-value={
                                config.updatedAt || config.createdAt || ''
                              }
                            >
                              {formatDate(config.updatedAt || config.createdAt)}
                            </td>
                            <StandardActionsCell className="whitespace-nowrap text-xs font-medium">
                              <RowActionsMenu
                                items={[
                                  {
                                    label: 'Changelog',
                                    onSelect: () =>
                                      setChangelogTarget({
                                        type: 'config',
                                        key: config.key,
                                        title: getConfigDisplayLabel(config.key, config.label || catalogueEntry?.label),
                                      }),
                                  },
                                  ...(!requiresSuperAdminConfig(
                                    config.key,
                                    config.category ?? catalogueEntry?.category,
                                  ) || isSuperAdmin
                                    ? [
                                        {
                                          label: 'Edit',
                                          disabled: configWriteLocked(config.key),
                                          onSelect: () => {
                                            if (!canChangeDraft() || configWriteLocked(config.key)) return;
                                            setConfigFormError('');
                                            setConfigValueError('');
                                            setEditingConfig(config);
                                            setConfigForm({
                                              key: config.key,
                                              value: config.value,
                                              description: config.description,
                                              dataType: config.dataType,
                                              isActive: config.isActive || isCatalogueConfig(config),
                                            });
                                            setIsConfigModalOpen(true);
                                          },
                                        } as const,
                                        ...configDeleteActions(config),
                                      ]
                                    : []),
                                ]}
                              />
                            </StandardActionsCell>
                          </tr>
                        );
                      })}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )}
        </div>
      )}

      {activeTab === 'pricing' && (
        <div>
          <div className="mb-4 flex items-center justify-end gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-xs font-medium text-foreground">
                Pending Changes: {pendingTotal}
              </span>
              <button
                type="button"
                onClick={confirmPendingChanges}
                disabled={pendingTotal === 0 || draftsLocked || legacyBatchBlocked || championActivationBlocked || campaignHasConflictingDraft || editorOpen}
                className="btn-green disabled:opacity-50"
              >
                {savingChanges ? 'Saving...' : 'Confirm Changes'}
              </button>
            </div>
          </div>

          {championActivationBlocked ? (
            <InlineNotice tone="error" className="mb-3">
              Review the staged Short Rides Champion settings in System Configs before confirming.
            </InlineNotice>
          ) : null}
          {pricingUpdatesWithoutRule(visiblePricingDrafts, pricingQuery.data).map(
            (draft) => (
              <InlineNotice
                key={draft.localKey}
                tone="warning"
                className="mb-3"
                action={{
                  label: 'Discard Update',
                  disabled: draftsLocked,
                  onClick: () => void handleDiscardPricingUpdate(draft.localKey),
                }}
              >
                The saved {RIDE_TYPE_LABELS[draft.rideType] || draft.rideType} rule
                {' '}({draft.localKey}) is missing. Discard its staged update
                before confirming other changes.
              </InlineNotice>
            ),
          )}

          {pricingLoading ? (
            <DataState
              kind="loading"
              label="Loading pricing rules"
            />
          ) : !displayPricingRules.length ? (
            <DataState
              kind="empty"
              title="No pricing rules configured yet."
              description="Add a pricing rule to set base fare, per km rate, etc."
            />
          ) : (
            <div className="space-y-4">
              {displayPricingRules.map((rule) => (
                <BorderedPageSection
                  key={rule.id}
                  dividers="both"
                  padding="y"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="admin-text-section">
                        {RIDE_TYPE_LABELS[rule.rideType] || rule.rideType}
                      </h3>
                      <StatusPill status={rule.isActive ? 'active' : 'inactive'}>
                        {rule.isActive ? 'Active' : 'Inactive'}
                      </StatusPill>
                      {rule.pendingOperation ? (
                        <StatusPill status="pending">
                          Pending {rule.pendingOperation}
                        </StatusPill>
                      ) : null}
                    </div>
                    <div>
                      <RowActionsMenu
                        items={[
                          ...(!rule.id.startsWith('create:')
                            ? [
                                {
                                  label: 'Changelog',
                                  onSelect: () =>
                                    setChangelogTarget({
                                      type: 'pricing',
                                      id: rule.id,
                                      title:
                                        RIDE_TYPE_LABELS[rule.rideType] ||
                                        rule.rideType,
                                    }),
                                },
                              ]
                            : []),
                          {
                            label: 'Edit',
                            disabled: draftsLocked,
                            onSelect: () => {
                              if (!canChangeDraft()) return;
                              setEditingRule(rule as PricingRule);
                              setStopSurchargeError(null);
                              setPricingForm({
                                rideType: rule.rideType,
                                baseFare: rule.baseFare,
                                perKmRate: rule.perKmRate,
                                perMinuteRate: rule.perMinuteRate,
                                minimumFare: rule.minimumFare,
                                surgeMultiplier: rule.surgeMultiplier,
                                luxuryMarkupPercent: rule.luxuryMarkupPercent,
                                stopSurchargePercent: stopSurchargeInputFor(
                                  rule.stopSurchargePercent,
                                ),
                                isActive: rule.isActive,
                                ...pricingRuleEditorDates(
                                  rule,
                                  visiblePricingDrafts,
                                ),
                              });
                              setIsPricingModalOpen(true);
                            },
                          },
                          ...(rule.pendingOperation === 'update'
                            ? [
                                {
                                  label: 'Discard Update',
                                  disabled: draftsLocked,
                                  onSelect: () =>
                                    void handleDiscardPricingUpdate(rule.id),
                                },
                              ]
                            : []),
                          ...(penaltyCardIdFor(rule.rideType) === rule.id
                            ? [
                                ...(isSuperAdmin
                                  ? [
                                      {
                                        label: 'Edit Cancellation Penalty',
                                        disabled: draftsLocked,
                                        onSelect: () =>
                                          openPenaltyPanel(rule as PricingRule),
                                      },
                                    ]
                                  : []),
                                {
                                  label: 'Edit Waiting Fee',
                                  disabled: draftsLocked,
                                  onSelect: openWaitingFeePanel,
                                },
                              ]
                            : []),
                          {
                            label: 'Delete',
                            disabled: draftsLocked,
                            tone: 'danger',
                            onSelect: () =>
                              handleStagePricingDelete(rule as PricingRule),
                          },
                        ]}
                      />
                    </div>
                  </div>

                  <MetricsGrid>
                    <MetricCard
                      label="Base Fare"
                      value={formatMKDecimal(rule.baseFare)}
                    />
                    <MetricCard
                      label="Per Km Rate"
                      value={formatMKDecimal(rule.perKmRate)}
                    />
                    <MetricCard
                      label="Per Minute Rate"
                      value={formatMKDecimal(rule.perMinuteRate)}
                    />
                    <MetricCard
                      label="Minimum Fare"
                      value={formatMKDecimal(rule.minimumFare)}
                    />
                  </MetricsGrid>
                  <MetricsGrid gridSize={5} extraClass="pt-4 mb-3">
                    <MetricCard
                      label="Surge Multiplier"
                      value={`${rule.surgeMultiplier}x`}
                    />
                    <MetricCard
                      label="Luxury Markup"
                      value={`${rule.luxuryMarkupPercent}%`}
                    />
                    <MetricCard
                      label="Stop Surcharge"
                      value={formatStopSurchargePercent(
                        rule.stopSurchargePercent,
                      )}
                    />
                    <MetricCard
                      label="Effective From"
                      value={formatDate(rule.effectiveFrom, { mode: 'date' })}
                    />
                    <MetricCard
                      label="Effective Until"
                      value={formatDate(rule.effectiveUntil, {
                        emptyText: 'No end date',
                        mode: 'date',
                      })}
                    />
                  </MetricsGrid>
                  {penaltyCardIdFor(rule.rideType) === rule.id &&
                    (() => {
                      const penalty = penaltyFor(rule.rideType);
                      const source = (setting: PenaltySetting) =>
                        penalty.overridden.includes(setting)
                          ? 'This ride type'
                          : 'Default';
                      const activeRule = activePricingRuleFor(rule.rideType);
                      const fixedSource = penalty.values.BaseSource === 'fixed';
                      const waitingFeeOn =
                        (
                          stagedConfigValue(WAITING_FEE_ENABLED_KEY) ?? 'false'
                        ).toLowerCase() === 'true';
                      const waitingValue = (index: number) =>
                        stagedConfigValue(WAITING_FEE_FIELDS[index].key) ??
                        WAITING_FEE_FIELDS[index].defaultValue;
                      return (
                        <>
                          <BorderedPageSection title="Cancellation Penalty">
                            <p className="mt-0 text-xs text-muted-foreground">
                              Charged to the rider&apos;s wallet when they
                              cancel after the free window and the driver has
                              covered more than the approach threshold. The
                              driver receives it less commission.
                              {isSuperAdmin
                                ? null
                                : ' Super admin only: read-only for your account.'}
                            </p>
                          </BorderedPageSection>
                          <MetricsGridFive extraClass="mb-3">
                            <MetricCard
                              label="Penalty"
                              value={<FlagBadge on={penalty.enabled} />}
                              note={
                                <span className="max-sm:hidden">
                                  {source('Enabled')}
                                </span>
                              }
                            />
                            <MetricCard
                              label="Service Fare Share"
                              value={`${penalty.values.ServiceFarePercent}%`}
                              note={
                                <span className="max-sm:hidden">
                                  {source('ServiceFarePercent')}
                                </span>
                              }
                            />
                            <MetricCard
                              label="Penalty Base"
                              value={formatMKDecimal(
                                Number(
                                  // No active rule: the API uses the fixed base.
                                  fixedSource || !activeRule
                                    ? penalty.values.FixedBaseAmount
                                    : activeRule.baseFare,
                                ),
                              )}
                              note={
                                <span className="max-sm:hidden">
                                  {fixedSource
                                    ? `Fixed amount · ${source('FixedBaseAmount')}`
                                    : !activeRule
                                      ? `Fixed amount (no active rule) · ${source('FixedBaseAmount')}`
                                      : `Active pricing rule base fare · ${source('BaseSource')}`}
                                </span>
                              }
                            />
                            <MetricCard
                              label="Approach Threshold"
                              value={`${penalty.values.ApproachThresholdPercent}%`}
                              note={
                                <span className="max-sm:hidden">
                                  {source('ApproachThresholdPercent')}
                                </span>
                              }
                            />
                            <MetricCard
                              label="Free Cancellation Window"
                              value={formatWindowSeconds(
                                penalty.values.FreeWindowSeconds,
                              )}
                              note={
                                <span className="max-sm:hidden">
                                  {source('FreeWindowSeconds')} · late after ETA +{' '}
                                  {formatWindowSeconds(
                                    penalty.values.LateArrivalGraceSeconds,
                                  )}
                                </span>
                              }
                            />
                          </MetricsGridFive>
                          <BorderedPageSection title="Waiting Fee">
                            <p className="mt-0 text-xs text-muted-foreground">
                              Charged when the driver waits at pickup beyond the
                              free period. Applies to all ride types; commission
                              applies.
                            </p>
                          </BorderedPageSection>
                          <MetricsGridFive extraClass="mb-3">
                            <MetricCard
                              label="Waiting Fee"
                              value={<FlagBadge on={waitingFeeOn} />}
                              note={
                                <span className="max-sm:hidden">
                                  All ride types
                                </span>
                              }
                            />
                            <MetricCard
                              label="Free Waiting"
                              value={`${waitingValue(0)} min`}
                            />
                            <MetricCard
                              label="First Tier Length"
                              value={`${waitingValue(1)} min`}
                            />
                            <MetricCard
                              label="First Tier Fee"
                              value={formatMKDecimal(Number(waitingValue(2)))}
                            />
                            <MetricCard
                              label="Second Tier Fee"
                              value={formatMKDecimal(Number(waitingValue(3)))}
                            />
                          </MetricsGridFive>
                        </>
                      );
                    })()}
                  <span className="mt-3 text-xs">Last updated:</span>
                  <span className="mt-3 text-xs font-mono text-muted-foreground">
                    {' '}
                    {formatDate(rule.updatedAt)}
                  </span>
                </BorderedPageSection>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'mobile_money' && (
        <div className="space-y-3">
          <BorderedPageSection
            title="Mobile Money Providers"
            right={
              toggleProviderMutation.isPending ? (
                <span
                  role="status"
                  className="shrink-0 text-xs text-muted-foreground"
                >
                  Updating…
                </span>
              ) : undefined
            }
          >
            <p className="mt-0 text-xs text-muted-foreground">
              Enable or disable supported mobile money operators used for rider
              payments and collections.
            </p>
          </BorderedPageSection>

          <ResponsiveDataSurface
            className="border-0 bg-transparent shadow-none"
            mobile={
              paymentProvidersLoading ? (
                <DataState
                  kind="loading"
                  label="Loading mobile money providers"
                />
              ) : !paymentProviders.length ? (
                <DataState
                  kind="empty"
                  title="No mobile money providers found."
                />
              ) : (
                paymentProviders.map((provider) => (
                  <div
                    key={provider.code}
                    className="admin-mobile-data-card"
                  >
                    <label className="flex items-start justify-between gap-2">
                      <span className="min-w-0 break-words text-xs font-medium text-foreground">
                        {provider.name}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <StatusPill
                          status={provider.isActive ? 'active' : 'inactive'}
                        >
                          {provider.isActive ? 'Active' : 'Inactive'}
                        </StatusPill>
                        <InputControl
                          type="checkbox"
                          checked={provider.isActive}
                          onChange={(event) =>
                            toggleProviderMutation.mutate({
                              code: provider.code,
                              isActive: event.target.checked,
                            })
                          }
                          aria-label={`Toggle ${provider.name} active`}
                        />
                      </span>
                    </label>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Code</p>
                        <p className="admin-mobile-stat-value break-all font-mono">
                          {provider.code}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Phone prefix</p>
                        <p className="admin-mobile-stat-value font-mono">
                          {provider.phonePrefix || '—'}
                        </p>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <p className="admin-mobile-stat-label">Operator</p>
                        <p className="admin-mobile-stat-value break-all">
                          {provider.operatorId || '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )
            }
            desktop={
              <TableSurface id="table-mobile-money-providers">
                <StandardTable className="w-full min-w-[720px] text-sm max-sm:text-xs">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[140px]">
                        Provider
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[130px]">
                        Code
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[130px]">
                        Phone Prefix
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[280px]">
                        Operator
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[150px] text-right">
                        Activation
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {paymentProvidersLoading ? (
                      <tr>
                        <td colSpan={5}>
                          <DataState
                            kind="loading"
                            label="Loading mobile money providers"
                          />
                        </td>
                      </tr>
                    ) : !paymentProviders.length ? (
                      <tr>
                        <td colSpan={5}>
                          <DataState
                            kind="empty"
                            title="No mobile money providers found."
                          />
                        </td>
                      </tr>
                    ) : (
                      paymentProviders.map((provider) => (
                        <tr
                          key={provider.code}
                          className="hover:bg-muted/40"
                        >
                          <td className="px-4 py-3 font-medium text-xs text-foreground">
                            {provider.name}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                            {provider.code}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                            {provider.phonePrefix || '—'}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {provider.operatorId || '—'}
                          </td>
                          <td className="px-4 py-3">
                            <label className="flex items-center justify-end gap-2">
                              <StatusPill
                                status={provider.isActive ? 'active' : 'inactive'}
                              >
                                {provider.isActive ? 'Active' : 'Inactive'}
                              </StatusPill>
                              <InputControl
                                type="checkbox"
                                checked={provider.isActive}
                                onChange={(event) =>
                                  toggleProviderMutation.mutate({
                                    code: provider.code,
                                    isActive: event.target.checked,
                                  })
                                }
                                aria-label={`Toggle ${provider.name} active`}
                              />
                            </label>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        </div>
      )}

      {activeTab === 'app_version' && <DriverAppVersionPolicySection />}

      {isConfigModalOpen && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={() => setIsConfigModalOpen(false)}
          size="md"
        >
          <div
            className="relative flex w-full flex-col bg-card text-left min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <form
              onSubmit={handleSubmitConfig}
              className="flex flex-1 flex-col"
            >
              <fieldset
                disabled={draftsLocked}
                className="min-w-0 bg-card p-4 sm:p-5"
              >
                <h3
                  id={panelTitleId + '-1'}
                  className="mb-4 text-base font-medium text-foreground"
                >
                  {editingConfig && (campaignCategory(editingConfig.key) || isDriverPromotionsConfig(editingConfig.key))
                    ? `Edit ${getConfigDisplayLabel(editingConfig.key, editingConfig.label || selectedCatalogueEntry?.label)}`
                    : editingConfig ? 'Edit Configuration' : 'Add Configuration'}
                </h3>
                {configFormError ? (
                  <InlineNotice
                    tone="error"
                    className="mb-4"
                  >
                    {configFormError}
                  </InlineNotice>
                ) : null}
                <div className="mb-4 border-t border-border px-gutter -mx-gutter">
                  <label className={`mb-2 pt-4 ${FORM_LABEL_CLASS}`}>
                    Key
                  </label>
                  {editingConfig ? (
                    <InputControl
                      aria-label="Configuration key"
                      type="text"
                      className="input-corporate"
                      value={configForm.key}
                      required
                      disabled
                    />
                  ) : (
                    <SelectorMenu
                      menuRef={configKeyMenu.menuRef}
                      isOpen={configKeyMenu.isOpen}
                      selectedLabel={
                        selectedCatalogueEntry
                          ? configOptionLabel(selectedCatalogueEntry)
                          : configCatalogueLoading
                            ? 'Loading configuration catalogue...'
                            : 'Select a configuration key'
                      }
                      options={configCatalogueOptions}
                      onToggle={configKeyMenu.toggleMenu}
                      onSelect={(value) => {
                        const entry = configCatalogue.find(
                          (item) => item.key === value,
                        );
                        if (entry) {
                          setConfigFormError('');
                          setConfigValueError('');
                          setConfigForm((current) => ({
                            ...current,
                            key: entry.key,
                            description: entry.description,
                            dataType: entry.dataType,
                            value: campaignCategory(entry.key) ? '' : editingConfig ? current.value : entry.defaultValue,
                          }));
                        }
                        configKeyMenu.closeMenu();
                      }}
                      showDescriptions
                      wrapperClassName="w-full"
                      menuClassName="max-h-72 overflow-y-auto"
                      disabled={
                        configCatalogueLoading ||
                        configCatalogueOptions.length === 0
                      }
                    />
                  )}
                </div>
                <div className="mb-4">
                  <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                    Value
                  </label>
                  <ConfigValueInput
                    helpText={
                      selectedCatalogueEntry &&
                      (configForm.key === QA_DUMMY_USER_PAIRS_KEY ||
                        configForm.key === QA_DUMMY_USERS_ENABLED_KEY ||
                        campaignCategory(configForm.key) ||
                        configForm.key.startsWith('Analytics:') ||
                        configForm.key ===
                          'DriverPresence:OnlinePresenceType' ||
                        isDriverPromotionsConfig(configForm.key) ||
                        isTrack2ConfigKey(configForm.key) ||
                        configForm.key === 'Sms:MalawiPhoneNumberSmsRouter' ||
                        [
                          'Dispatch:FirstRoundMinutes',
                          'Dispatch:RetryRoundMinutes',
                          'Dispatch:PreferredFirstRoundMinutes',
                          'Dispatch:MaxRedispatches',
                          'Dispatch:AutomaticRedispatchEnabled',
                        ].includes(configForm.key) ||
                        isAutomaticTripConfig(configForm.key))
                        ? selectedCatalogueEntry.description
                        : undefined
                    }
                    configKey={configForm.key}
                    dataType={configForm.dataType}
                    value={configForm.value}
                    ariaInvalid={Boolean(configValueError)}
                    ariaDescribedBy={
                      configForm.key === QA_DUMMY_USER_PAIRS_KEY
                        ? `${panelTitleId}-value-help${configValueError ? ` ${panelTitleId}-value-error` : ''}`
                        : configValueError
                          ? `${panelTitleId}-value-error`
                          : undefined
                    }
                    onChange={(value) => {
                      setConfigValueError('');
                      setConfigForm({
                        ...configForm,
                        value,
                      });
                    }}
                  />
                  {configValueError ? (
                    <p
                      id={`${panelTitleId}-value-error`}
                      role="alert"
                      className="mt-1 text-xs text-destructive"
                    >
                      {configValueError}
                    </p>
                  ) : null}
                  {configForm.key === QA_DUMMY_USER_PAIRS_KEY ? (
                    <p
                      id={`${panelTitleId}-value-help`}
                      className="admin-text-caption mt-1"
                    >
                      Enter one rider user UUID:driver user UUID pair per line.
                      Leave blank to clear the registry.
                    </p>
                  ) : null}
                </div>
                <div className="mb-4">
                  <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                    Description
                  </label>
                  <InputControl
                    aria-label="Configuration description"
                    type="text"
                    className="input-corporate"
                    value={configForm.description}
                    onChange={(e) =>
                      setConfigForm({
                        ...configForm,
                        description: e.target.value,
                      })
                    }
                    required
                  />
                </div>
                <div className="mb-4">
                  <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                    Data Type
                  </label>
                  {configForm.key === imageUploadSizeKey ? (
                    <DataSelector
                      ariaLabel="Image upload size unit"
                      value={configForm.dataType}
                      onChange={(dataType) =>
                        setConfigForm({
                          ...configForm,
                          dataType,
                        })
                      }
                      options={imageUploadSizeUnits.map((unit) => ({
                        value: unit,
                        label: unit,
                      }))}
                    />
                  ) : (
                    <InputControl
                      aria-label="Configuration data type"
                      type="text"
                      className="input-corporate"
                      value={configForm.dataType}
                      disabled
                    />
                  )}
                </div>
                <div className="flex items-center">
                  <InputControl
                    aria-label="Configuration active"
                    type="checkbox"
                    className="mr-2 leading-tight"
                    checked={configForm.isActive}
                    onChange={(e) =>
                      setConfigForm({
                        ...configForm,
                        isActive: e.target.checked,
                      })
                    }
                  />
                  <label className={FORM_LABEL_CLASS}>
                    Active
                  </label>
                </div>
                {configForm.key === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY ? (
                  <p className="admin-text-caption mt-1">
                    Mark inactive to turn off optional winner announcements.
                  </p>
                ) : configForm.key === DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY ? (
                  <p className="admin-text-caption mt-1">
                    Select False to hide the subscription setting and keep saved choices.
                  </p>
                ) : null}
              </fieldset>
              <div className={`${PANEL_BOTTOM_STYLE} mt-auto !mx-0 sm:!px-5`}>
                <button
                  type="submit"
                  disabled={draftsLocked}
                  className="btn-green"
                >
                  {savingChanges ? 'Saving...' : 'Stage'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsConfigModalOpen(false)}
                  className="btn-outline"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </AdminSidePanel>
      )}

      {isPricingModalOpen && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-2'}
          onClose={() => setIsPricingModalOpen(false)}
          size="md"
        >
          <div
            className="relative flex w-full flex-col bg-card text-left min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <form
              onSubmit={handleSubmitPricing}
              className="flex flex-1 flex-col"
            >
              <fieldset
                disabled={draftsLocked}
                className="min-w-0 bg-card p-4 sm:p-4"
              >
                <h3
                  id={panelTitleId + '-2'}
                  className="mb-4 text-base font-medium text-foreground"
                >
                  {editingRule ? 'Edit Pricing Rule' : 'Add Pricing Rule'}
                </h3>

                <div className="mb-4 border-t border-border px-gutter -mx-gutter">
                  <label className={`mb-2 mt-4 ${FORM_LABEL_CLASS}`}>
                    Ride Type
                  </label>
                  <SelectorMenu
                    menuRef={pricingRideTypeMenu.menuRef}
                    isOpen={pricingRideTypeMenu.isOpen}
                    selectedLabel={
                      RIDE_TYPE_LABELS[pricingForm.rideType] ?? 'Ecoride Fast'
                    }
                    options={pricingRideTypeOptions}
                    onToggle={pricingRideTypeMenu.toggleMenu}
                    onSelect={(value) => {
                      setPricingForm({
                        ...pricingForm,
                        rideType: value,
                      });
                      pricingRideTypeMenu.closeMenu();
                    }}
                    wrapperClassName="w-full"
                  />
                </div>

                <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                      Base Fare (MWK)
                    </label>
                    <InputControl
                      aria-label="Base fare"
                      type="number"
                      className="input-corporate"
                      value={pricingForm.baseFare}
                      onChange={(e) =>
                        setPricingForm({
                          ...pricingForm,
                          baseFare: parseFloat(e.target.value) || 0,
                        })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                      Per KM Rate (MWK)
                    </label>
                    <InputControl
                      aria-label="Per kilometre rate"
                      type="number"
                      step="0.01"
                      className="input-corporate"
                      value={pricingForm.perKmRate}
                      onChange={(e) =>
                        setPricingForm({
                          ...pricingForm,
                          perKmRate: parseFloat(e.target.value) || 0,
                        })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                      Per Minute Rate (MWK)
                    </label>
                    <InputControl
                      aria-label="Per minute rate"
                      type="number"
                      step="0.01"
                      className="input-corporate"
                      value={pricingForm.perMinuteRate}
                      onChange={(e) =>
                        setPricingForm({
                          ...pricingForm,
                          perMinuteRate: parseFloat(e.target.value) || 0,
                        })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                      Minimum Fare (MWK)
                    </label>
                    <InputControl
                      aria-label="Minimum fare"
                      type="number"
                      step="0.01"
                      className="input-corporate"
                      value={pricingForm.minimumFare}
                      onChange={(e) =>
                        setPricingForm({
                          ...pricingForm,
                          minimumFare: parseFloat(e.target.value) || 0,
                        })
                      }
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                      Surge Multiplier
                    </label>
                    <InputControl
                      aria-label="Surge multiplier"
                      type="number"
                      step="0.01"
                      className="input-corporate"
                      value={pricingForm.surgeMultiplier}
                      onChange={(e) =>
                        setPricingForm({
                          ...pricingForm,
                          surgeMultiplier: parseFloat(e.target.value) || 1,
                        })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                      Luxury Markup %
                    </label>
                    <InputControl
                      aria-label="Luxury markup percent"
                      type="number"
                      step="0.01"
                      className="input-corporate"
                      value={pricingForm.luxuryMarkupPercent}
                      onChange={(e) =>
                        setPricingForm({
                          ...pricingForm,
                          luxuryMarkupPercent: parseFloat(e.target.value) || 0,
                        })
                      }
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`${panelTitleId}-stopSurchargePercent`}
                      className={`mb-2 ${FORM_LABEL_CLASS}`}
                    >
                      Stop surcharge (% per stop)
                    </label>
                    <InputControl
                      id={`${panelTitleId}-stopSurchargePercent`}
                      aria-label="Stop surcharge percent per stop"
                      aria-invalid={Boolean(stopSurchargeError)}
                      aria-describedby={
                        stopSurchargeError
                          ? `${panelTitleId}-stopSurchargePercent-error`
                          : undefined
                      }
                      type="number"
                      step="any"
                      className="input-corporate"
                      value={pricingForm.stopSurchargePercent}
                      onInvalid={(e) => {
                        // Keep native validation (such as badInput for "1e")
                        // in the inline message, not a browser tooltip.
                        e.preventDefault();
                        setStopSurchargeError(
                          e.currentTarget.validity.badInput
                            ? STOP_SURCHARGE_NOT_A_NUMBER_MESSAGE
                            : (validateStopSurchargePercent(
                                e.currentTarget.value,
                              ) ?? STOP_SURCHARGE_NOT_A_NUMBER_MESSAGE),
                        );
                      }}
                      onChange={(e) => {
                        setStopSurchargeError(null);
                        setPricingForm({
                          ...pricingForm,
                          stopSurchargePercent: e.target.value,
                        });
                      }}
                    />
                    {stopSurchargeError ? (
                      <p
                        id={`${panelTitleId}-stopSurchargePercent-error`}
                        role="alert"
                        className="mt-1 text-xs text-destructive"
                      >
                        {stopSurchargeError}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <DateInputField
                    label="Effective From"
                    value={pricingForm.effectiveFrom || ''}
                    onChange={(value) =>
                      setPricingForm({
                        ...pricingForm,
                        effectiveFrom: value || null,
                      })
                    }
                    helperText="Leave blank for immediate effect"
                    labelClassName="mb-2"
                    inputClassName="input-corporate"
                  />
                  <DateInputField
                    label="Effective Until"
                    value={pricingForm.effectiveUntil || ''}
                    onChange={(value) =>
                      setPricingForm({
                        ...pricingForm,
                        effectiveUntil: value || null,
                      })
                    }
                    helperText="Leave blank for no end date"
                    labelClassName="mb-2"
                    inputClassName="input-corporate"
                  />
                </div>

                <div className="mb-0 flex items-center">
                  <InputControl
                    aria-label="Pricing rule active"
                    type="checkbox"
                    className="mr-2 leading-tight"
                    checked={pricingForm.isActive}
                    onChange={(e) =>
                      setPricingForm({
                        ...pricingForm,
                        isActive: e.target.checked,
                      })
                    }
                  />
                  <label className={FORM_LABEL_CLASS}>
                    Active
                  </label>
                </div>
              </fieldset>

              <div className={`${PANEL_BOTTOM_STYLE} mt-auto !mx-0`}>
                <button
                  type="submit"
                  disabled={draftsLocked}
                  className="btn-green"
                >
                  {savingChanges ? 'Saving...' : 'Stage'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsPricingModalOpen(false)}
                  className="btn-outline"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </AdminSidePanel>
      )}

      {penaltyRule && penaltyForm && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-4'}
          onClose={closePenaltyPanel}
          size="md"
        >
          <div
            className="relative flex w-full flex-col bg-card text-left min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <form
              onSubmit={handleStagePenalty}
              noValidate
              className="flex flex-1 flex-col"
            >
              <fieldset
                disabled={draftsLocked}
                className="min-w-0 bg-card p-4 sm:p-4"
              >
                <h3
                  id={panelTitleId + '-4'}
                  className="mb-4 text-base font-medium text-foreground"
                >
                  Cancellation Penalty ·{' '}
                  {RIDE_TYPE_LABELS[penaltyRule.rideType] ||
                    penaltyRule.rideType}
                </h3>

                <div className="mb-4 border-t border-border px-gutter -mx-gutter">
                  <label className={`mb-2 mt-4 ${FORM_LABEL_CLASS}`}>
                    Values
                  </label>
                  <DataSelector
                    ariaLabel="Cancellation penalty values"
                    value={penaltyUsesRideType ? 'ride_type' : 'default'}
                    onChange={(value) => {
                      const useRideType = value === 'ride_type';
                      setPenaltyUsesRideType(useRideType);
                      if (!useRideType)
                        setPenaltyForm(
                          penaltyFor(penaltyRule.rideType).defaults,
                        );
                      setPenaltyErrors({});
                    }}
                    options={[
                      {
                        value: 'ride_type',
                        label: `${RIDE_TYPE_LABELS[penaltyRule.rideType] || penaltyRule.rideType} values`,
                      },
                      {
                        value: 'default',
                        label: 'Default values (all ride types)',
                      },
                    ]}
                  />
                  <p className="mt-2 text-xs text-muted-foreground">
                    Default values remove this ride type&apos;s overrides,
                    including the on/off switch, so the General Settings values
                    apply.
                  </p>
                </div>

                <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                      Penalty
                    </label>
                    <DataSelector
                      ariaLabel="Rider cancellation penalty"
                      value={penaltyForm.Enabled}
                      disabled={!penaltyUsesRideType}
                      onChange={(value) =>
                        setPenaltyForm({
                          ...penaltyForm,
                          Enabled: value,
                        })
                      }
                      options={[
                        { value: 'true', label: 'True' },
                        { value: 'false', label: 'False' },
                      ]}
                    />
                    {penaltyErrors.Enabled ? (
                      <p
                        role="alert"
                        className="text-xs text-destructive"
                      >
                        {penaltyErrors.Enabled}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor={`${panelTitleId}-ServiceFarePercent`}
                      className={`mb-2 ${FORM_LABEL_CLASS}`}
                    >
                      Service Fare Share (%)
                    </label>
                    <InputControl
                      id={`${panelTitleId}-ServiceFarePercent`}
                      aria-label="Service fare share percent"
                      aria-invalid={Boolean(penaltyErrors.ServiceFarePercent)}
                      aria-describedby={
                        penaltyErrors.ServiceFarePercent
                          ? `${panelTitleId}-ServiceFarePercent-error`
                          : undefined
                      }
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      className="input-corporate"
                      value={penaltyForm.ServiceFarePercent}
                      disabled={!penaltyUsesRideType}
                      onChange={(e) =>
                        setPenaltyForm({
                          ...penaltyForm,
                          ServiceFarePercent: e.target.value,
                        })
                      }
                      required
                    />
                    {penaltyErrors.ServiceFarePercent ? (
                      <p
                        id={`${panelTitleId}-ServiceFarePercent-error`}
                        role="alert"
                        className="text-xs text-destructive"
                      >
                        {penaltyErrors.ServiceFarePercent}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor={`${panelTitleId}-ApproachThresholdPercent`}
                      className={`mb-2 ${FORM_LABEL_CLASS}`}
                    >
                      Approach Threshold (%)
                    </label>
                    <InputControl
                      id={`${panelTitleId}-ApproachThresholdPercent`}
                      aria-label="Approach threshold percent"
                      aria-invalid={Boolean(
                        penaltyErrors.ApproachThresholdPercent,
                      )}
                      aria-describedby={
                        penaltyErrors.ApproachThresholdPercent
                          ? `${panelTitleId}-ApproachThresholdPercent-error`
                          : undefined
                      }
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      className="input-corporate"
                      value={penaltyForm.ApproachThresholdPercent}
                      disabled={!penaltyUsesRideType}
                      onChange={(e) =>
                        setPenaltyForm({
                          ...penaltyForm,
                          ApproachThresholdPercent: e.target.value,
                        })
                      }
                      required
                    />
                    {penaltyErrors.ApproachThresholdPercent ? (
                      <p
                        id={`${panelTitleId}-ApproachThresholdPercent-error`}
                        role="alert"
                        className="text-xs text-destructive"
                      >
                        {penaltyErrors.ApproachThresholdPercent}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label className={`mb-2 ${FORM_LABEL_CLASS}`}>
                      Penalty Base
                    </label>
                    <DataSelector
                      ariaLabel="Penalty base"
                      value={penaltyForm.BaseSource}
                      disabled={!penaltyUsesRideType}
                      onChange={(value) =>
                        setPenaltyForm({
                          ...penaltyForm,
                          BaseSource: value,
                        })
                      }
                      options={[
                        {
                          value: 'pricing_rule_base_fare',
                          label: (() => {
                            const activeRule = activePricingRuleFor(
                              penaltyRule.rideType,
                            );
                            return activeRule
                              ? `Active rule base fare (${formatMKDecimal(activeRule.baseFare)})`
                              : 'Active rule base fare (none: fixed)';
                          })(),
                        },
                        {
                          value: 'fixed',
                          label: 'Fixed amount',
                        },
                      ]}
                    />
                    {penaltyErrors.BaseSource ? (
                      <p
                        role="alert"
                        className="text-xs text-destructive"
                      >
                        {penaltyErrors.BaseSource}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor={`${panelTitleId}-FixedBaseAmount`}
                      className={`mb-2 ${FORM_LABEL_CLASS}`}
                    >
                      Fixed Base (MWK)
                    </label>
                    <InputControl
                      id={`${panelTitleId}-FixedBaseAmount`}
                      aria-label="Fixed penalty base"
                      aria-invalid={Boolean(penaltyErrors.FixedBaseAmount)}
                      aria-describedby={
                        penaltyErrors.FixedBaseAmount
                          ? `${panelTitleId}-FixedBaseAmount-error`
                          : undefined
                      }
                      type="number"
                      step="1"
                      min="0"
                      max="100000"
                      className="input-corporate"
                      value={penaltyForm.FixedBaseAmount}
                      disabled={!penaltyUsesRideType}
                      onChange={(e) =>
                        setPenaltyForm({
                          ...penaltyForm,
                          FixedBaseAmount: e.target.value,
                        })
                      }
                      required
                    />
                    {penaltyErrors.FixedBaseAmount ? (
                      <p
                        id={`${panelTitleId}-FixedBaseAmount-error`}
                        role="alert"
                        className="text-xs text-destructive"
                      >
                        {penaltyErrors.FixedBaseAmount}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor={`${panelTitleId}-FreeWindowSeconds`}
                      className={`mb-2 ${FORM_LABEL_CLASS}`}
                    >
                      Free Cancellation Window (seconds)
                    </label>
                    <InputControl
                      id={`${panelTitleId}-FreeWindowSeconds`}
                      aria-label="Free cancellation window in seconds"
                      aria-invalid={Boolean(penaltyErrors.FreeWindowSeconds)}
                      aria-describedby={
                        penaltyErrors.FreeWindowSeconds
                          ? `${panelTitleId}-FreeWindowSeconds-error`
                          : undefined
                      }
                      type="number"
                      step="1"
                      min="0"
                      max="1800"
                      className="input-corporate"
                      value={penaltyForm.FreeWindowSeconds}
                      disabled={!penaltyUsesRideType}
                      onChange={(e) =>
                        setPenaltyForm({
                          ...penaltyForm,
                          FreeWindowSeconds: e.target.value,
                        })
                      }
                      required
                    />
                    {penaltyErrors.FreeWindowSeconds ? (
                      <p
                        id={`${panelTitleId}-FreeWindowSeconds-error`}
                        role="alert"
                        className="text-xs text-destructive"
                      >
                        {penaltyErrors.FreeWindowSeconds}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor={`${panelTitleId}-LateArrivalGraceSeconds`}
                      className={`mb-2 ${FORM_LABEL_CLASS}`}
                    >
                      Late Arrival Grace (seconds)
                    </label>
                    <InputControl
                      id={`${panelTitleId}-LateArrivalGraceSeconds`}
                      aria-label="Late arrival grace in seconds"
                      aria-invalid={Boolean(penaltyErrors.LateArrivalGraceSeconds)}
                      aria-describedby={
                        penaltyErrors.LateArrivalGraceSeconds
                          ? `${panelTitleId}-LateArrivalGraceSeconds-error`
                          : undefined
                      }
                      type="number"
                      step="1"
                      min="0"
                      max="3600"
                      className="input-corporate"
                      value={penaltyForm.LateArrivalGraceSeconds}
                      disabled={!penaltyUsesRideType}
                      onChange={(e) =>
                        setPenaltyForm({
                          ...penaltyForm,
                          LateArrivalGraceSeconds: e.target.value,
                        })
                      }
                      required
                    />
                    {penaltyErrors.LateArrivalGraceSeconds ? (
                      <p
                        id={`${panelTitleId}-LateArrivalGraceSeconds-error`}
                        role="alert"
                        className="text-xs text-destructive"
                      >
                        {penaltyErrors.LateArrivalGraceSeconds}
                      </p>
                    ) : null}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  The fixed base also applies when the ride type has no active
                  pricing rule. No penalty is charged inside the free window.
                </p>
              </fieldset>

              <div className={`${PANEL_BOTTOM_STYLE} mt-auto !mx-0`}>
                <button
                  type="submit"
                  disabled={draftsLocked}
                  className="btn-green"
                >
                  {savingChanges ? 'Saving...' : 'Stage'}
                </button>
                <button
                  type="button"
                  onClick={closePenaltyPanel}
                  className="btn-outline"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </AdminSidePanel>
      )}

      {isWaitingFeeOpen && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-5'}
          onClose={() => setIsWaitingFeeOpen(false)}
          size="md"
        >
          <div
            className="relative flex w-full flex-col bg-card text-left min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <form
              onSubmit={handleStageWaitingFee}
              noValidate
              className="flex flex-1 flex-col"
            >
              <fieldset
                disabled={draftsLocked}
                className="min-w-0 bg-card p-4 sm:p-4"
              >
                <h3
                  id={panelTitleId + '-5'}
                  className="mb-4 text-base font-medium text-foreground"
                >
                  Waiting Fee
                </h3>

                <div className="mb-4 border-t border-border px-gutter -mx-gutter">
                  <label className={`mb-2 mt-4 ${FORM_LABEL_CLASS}`}>
                    Waiting Fee
                  </label>
                  <DataSelector
                    ariaLabel="Waiting fee"
                    value={waitingFeeForm[WAITING_FEE_ENABLED_KEY] ?? 'false'}
                    onChange={(value) =>
                      setWaitingFeeForm({
                        ...waitingFeeForm,
                        [WAITING_FEE_ENABLED_KEY]: value,
                      })
                    }
                    options={[
                      { value: 'true', label: 'True' },
                      { value: 'false', label: 'False' },
                    ]}
                  />
                  <p className="mt-2 text-xs text-muted-foreground">
                    Applies to all ride types. Arrivals after the change use the
                    new settings.
                  </p>
                </div>

                <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {WAITING_FEE_FIELDS.map((field) => (
                    <div key={field.key}>
                      <label
                        htmlFor={`${panelTitleId}-${field.key}`}
                        className={`mb-2 ${FORM_LABEL_CLASS}`}
                      >
                        {field.label}
                      </label>
                      <InputControl
                        id={`${panelTitleId}-${field.key}`}
                        aria-label={field.label}
                        aria-invalid={Boolean(waitingFeeErrors[field.key])}
                        aria-describedby={
                          waitingFeeErrors[field.key]
                            ? `${panelTitleId}-${field.key}-error`
                            : undefined
                        }
                        type="number"
                        step="1"
                        min="0"
                        className="input-corporate"
                        value={waitingFeeForm[field.key] ?? ''}
                        onChange={(e) =>
                          setWaitingFeeForm({
                            ...waitingFeeForm,
                            [field.key]: e.target.value,
                          })
                        }
                        required
                      />
                      {waitingFeeErrors[field.key] ? (
                        <p
                          id={`${panelTitleId}-${field.key}-error`}
                          role="alert"
                          className="text-xs text-destructive"
                        >
                          {waitingFeeErrors[field.key]}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </fieldset>

              <div className={`${PANEL_BOTTOM_STYLE} mt-auto !mx-0`}>
                <button
                  type="submit"
                  disabled={draftsLocked}
                  className="btn-green"
                >
                  {savingChanges ? 'Saving...' : 'Stage'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsWaitingFeeOpen(false)}
                  className="btn-outline"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </AdminSidePanel>
      )}

      {changelogTarget && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-3'}
          onClose={() => setChangelogTarget(null)}
          size="md"
        >
          <div
            className="relative w-full overflow-hidden bg-card min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border px-gutter py-3">
              <h3
                id={panelTitleId + '-3'}
                className="text-sm max-sm:text-xs font-medium text-foreground"
              >
                Changelog: {changelogTarget.title}
              </h3>
              <button
                className="text-sm max-sm:text-xs text-muted-foreground hover:text-foreground"
                onClick={() => setChangelogTarget(null)}
              >
                Close
              </button>
            </div>
            <div className="max-h-[70dvh] overflow-y-auto p-5 max-sm:p-4">
              {changelogLoading ? (
                <DataState
                  kind="loading"
                  label="Loading changelog"
                />
              ) : changelogEntries.length === 0 ? (
                <DataState
                  kind="empty"
                  title="No changelog entries found."
                />
              ) : (
                <div className="space-y-3">
                  {changelogEntries.map((entry) => (
                    <div
                      key={entry.auditId}
                      className=""
                    >
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          {entry.actorName || entry.actorEmail || 'system'}
                        </span>
                        <span className="font-mono">
                          {formatDate(entry.createdAt)}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-medium text-foreground">
                        {entry.description || formatChangelogLine(entry)}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatChangelogLine(entry)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </AdminSidePanel>
      )}
    </div>
  );
}

type PolicySaveError = { field: 'android' | 'ios' | 'general'; message: string };

/** Only a 400 validation answer supplies detail; anything else gets a stable message. */
function driverAppPolicySaveError(error: unknown): PolicySaveError {
  const fallback = 'Could not save the policy. Try again.';
  if (!axios.isAxiosError(error) || error.response?.status !== 400) {
    return { field: 'general', message: fallback };
  }
  const data: unknown = error.response.data;
  let message = '';
  if (data && typeof data === 'object') {
    const body = data as Record<string, unknown>;
    const errors = body.errors;
    if (errors && typeof errors === 'object') {
      message = Object.values(errors as Record<string, unknown>)
        .flat()
        .filter((entry): entry is string => typeof entry === 'string')
        .join(' ');
    }
    if (!message) {
      const direct = body.error ?? body.message ?? body.detail ?? body.title;
      if (typeof direct === 'string') message = direct;
    }
  } else if (typeof data === 'string') {
    message = data;
  }
  message = message.trim();
  if (!message) return { field: 'general', message: fallback };
  const mentionsIos = /(^|[^a-z])ios([^a-z]|$)|versionios|minimumios/i.test(
    message,
  );
  const mentionsAndroid = /android/i.test(message);
  const field =
    mentionsIos && !mentionsAndroid
      ? 'ios'
      : mentionsAndroid && !mentionsIos
        ? 'android'
        : 'general';
  return { field, message };
}

function DriverAppVersionPolicySection() {
  const queryClient = useQueryClient();
  const { data: policy, isLoading } = useQuery({
    queryKey: adminQueryKeys.configs.driverAppVersionPolicy,
    queryFn: getDriverAppVersionPolicy,
  });

  // Counts come from the status endpoint; older APIs have none, so the counts stay hidden.
  const { data: status } = useQuery({
    queryKey: [...adminQueryKeys.configs.driverAppVersionPolicy, 'status'],
    queryFn: getDriverAppVersionPolicyStatus,
    retry: false,
  });
  const dialog = useAdminDialog();

  const [form, setForm] = useState<DriverAppVersionPolicy | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<PolicySaveError | null>(null);

  useEffect(() => {
    if (policy) {
      setForm(policy);
    }
  }, [policy]);

  const updateMutation = useMutation({
    mutationFn: (data: DriverAppVersionPolicy) =>
      updateDriverAppVersionPolicy(data),
    onError: (error) => setSaveError(driverAppPolicySaveError(error)),
    onSuccess: (updated) => {
      setForm(updated);
      setSaveError(null);
      setSaveSuccess(true);
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.configs.driverAppVersionPolicy,
      });
      queryClient.invalidateQueries({
        queryKey: ['system-configurations'],
      });
      setTimeout(() => setSaveSuccess(false), 4000);
    },
  });

  if (isLoading || !form) {
    return (
      <DataState
        kind="loading"
        label="Loading driver app version policy"
      />
    );
  }

  const currentRef = form.currentVersion.trim() || 'Not configured';
  const enforcementMode: DriverAppEnforcementMode =
    form.enforcementMode ?? (form.enforceMinVersion ? 'strict' : 'loose');

  const changeEnforcementMode = async (next: DriverAppEnforcementMode) => {
    if (next === enforcementMode) return;
    if (next === 'strict') {
      const offDispatch = status
        ? status.outdatedAndroid + status.outdatedIos + status.unknownVersion
        : null;
      const confirmed = await dialog.confirm(
        offDispatch === null
          ? "Strict takes drivers on outdated versions, and drivers who report no version, off dispatch. They can't go online or receive rides until they update. The change applies when you save the policy."
          : `Strict takes ${offDispatch} ${offDispatch === 1 ? 'driver' : 'drivers'} off dispatch (${status?.outdatedAndroid} Android and ${status?.outdatedIos} iOS below the minimum, ${status?.unknownVersion} with no reported version). They can't go online or receive rides until they update. The change applies when you save the policy.`,
        { title: 'Switch to Strict?', confirmLabel: 'Switch to Strict' },
      );
      if (confirmed !== true) return;
    }
    setForm((current) =>
      current
        ? {
            ...current,
            enforcementMode: next,
            enforceMinVersion: next === 'strict',
          }
        : current,
    );
  };

  return (
    <div className="space-y-4">
      {saveSuccess && (
        <InlineNotice tone="success">
          ✓ Driver App Version Policy updated successfully.
        </InlineNotice>
      )}

      {/* Main Policy Card */}
      <div className="space-y-2">
        <BorderedPageSection title="Driver App Version Control & Enforcement">
          <p className="text-xs text-muted-foreground">
            Define standard release version reference (
            <span className="font-mono font-medium text-primary">
              {currentRef}
            </span>
            ), platform minimum required versions, and SMS download links.
          </p>
          <StatusPill
            tone="info"
            className="mt-2"
          >
            Current Version: v{currentRef}
          </StatusPill>
        </BorderedPageSection>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSaveError(null);
            updateMutation.mutate(form);
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
                Standard Current Driver Version
              </label>
              <InputControl
                type="text"
                value={form.currentVersion || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    currentVersion: e.target.value,
                  })
                }
                className="input w-full font-mono font-medium"
                placeholder="1.0.26.78"
                required
              />
              <span className="text-xs text-muted-foreground mt-1 block">
                Baseline reference (e.g. 1.0.26.78)
              </span>
            </div>

            <div>
              <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
                Min Required Android Version
              </label>
              <InputControl
                type="text"
                value={form.minVersionAndroid}
                onChange={(e) =>
                  setForm({
                    ...form,
                    minVersionAndroid: e.target.value,
                  })
                }
                className="input w-full font-mono"
                required
              />
              {saveError?.field === 'android' ? (
                <p
                  role="alert"
                  className="text-xs text-destructive mt-1"
                >
                  {saveError.message}
                </p>
              ) : (
                <span className="text-xs text-muted-foreground mt-1 block">
                  Android drivers below this are gated
                </span>
              )}
            </div>

            <div>
              <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
                Min Required iOS Version
              </label>
              <InputControl
                type="text"
                value={form.minVersionIos}
                onChange={(e) =>
                  setForm({
                    ...form,
                    minVersionIos: e.target.value,
                  })
                }
                className="input w-full font-mono"
                required
              />
              {saveError?.field === 'ios' ? (
                <p
                  role="alert"
                  className="text-xs text-destructive mt-1"
                >
                  {saveError.message}
                </p>
              ) : (
                <span className="text-xs text-muted-foreground mt-1 block">
                  iOS drivers below this are gated
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
                Android Driver App Download URL
              </label>
              <InputControl
                type="url"
                value={form.androidDownloadUrl || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    androidDownloadUrl: e.target.value,
                  })
                }
                className="input w-full font-mono text-xs"
                placeholder="https://ecoride.co.za/download/driver/android"
              />
              <span className="text-xs text-muted-foreground mt-1 block">
                Appended to SMS for Android drivers
              </span>
            </div>

            <div>
              <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
                iOS Driver App Download URL
              </label>
              <InputControl
                type="url"
                value={form.iosDownloadUrl || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    iosDownloadUrl: e.target.value,
                  })
                }
                className="input w-full font-mono text-xs"
                placeholder="https://apps.apple.com/za/app/ecoride-driver/id6765518718"
              />
              <span className="text-xs text-muted-foreground mt-1 block">
                Appended to SMS for iOS drivers
              </span>
            </div>
          </div>

          <div>
            <label className={`mb-1 ${FORM_LABEL_CLASS}`}>
              Mandatory Version Update Message
            </label>
            <TextAreaControl
              value={form.mandatoryUpdateMessage || ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  mandatoryUpdateMessage: e.target.value,
                })
              }
              rows={4}
              className="input w-full text-xs"
              placeholder="Please update your Ecoride Driver App to continue accepting rides."
            />
          </div>

          <div>
            <span className={`mb-1 ${FORM_LABEL_CLASS}`}>
              Version Gate Enforcement
            </span>
            <ClickableSelectorTab<DriverAppEnforcementMode>
              items={[
                { value: 'loose', label: 'Loose' },
                { value: 'strict', label: 'Strict' },
              ]}
              activeValue={enforcementMode}
              onChange={(mode) => void changeEnforcementMode(mode)}
              ariaLabel="Version gate enforcement mode"
            />
            <span className="text-xs text-muted-foreground mt-1 block">
              {enforcementMode === 'strict'
                ? "Outdated drivers can't go online or receive rides, and still get the 07:00 reminder."
                : 'Outdated drivers get an update reminder every day at 07:00.'}
            </span>
            {status && (
              <span className="text-xs text-muted-foreground mt-1 block">
                {status.outdatedAndroid} Android and {status.outdatedIos} iOS
                drivers are below the minimum; {status.unknownVersion} report no
                version.
                {status.nextReminderUtc &&
                  ` Next reminder: ${formatDate(status.nextReminderUtc)}.`}
              </span>
            )}
          </div>

          {saveError?.field === 'general' && (
            <p
              role="alert"
              className="text-xs text-destructive"
            >
              {saveError.message}
            </p>
          )}

          <div className="flex justify-end pt-0">
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="btn-primary"
            >
              {updateMutation.isPending
                ? 'Saving Policy...'
                : 'Save App Version Policy'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
