export const DRIVER_PROMOTIONS_CATEGORY = 'Driver Promotions';

export const DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY =
  'DriverPromotions:ShowSubscriptionPreference';
export const DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY =
  'DriverPromotions:WinnerNotificationAudience';

export const DRIVER_PROMOTIONS_WINNER_AUDIENCE_DEFAULT = 'all';

export const DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS = [
  { value: DRIVER_PROMOTIONS_WINNER_AUDIENCE_DEFAULT, label: 'All drivers' },
  { value: 'winner', label: 'Winner only' },
  { value: 'top5', label: 'Top 5' },
  { value: 'top10', label: 'Top 10' },
  { value: 'top20', label: 'Top 20' },
];

export const MAPS_STOP_DOT_UX_STYLE_KEY = 'Maps:StopDotUxStyle';
export const DISPATCH_CHAINED_RIDE_ENABLED_KEY = 'Dispatch:ChainedRideEnabled';
export const DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY =
  'Dispatch:ChainedRideMinProgressPercent';

export type StopDotUxStyle = 'PulsingDot' | 'PinBall';

export const STOP_DOT_UX_STYLE_DEFAULT: StopDotUxStyle = 'PulsingDot';
export const CHAINED_RIDE_ENABLED_DEFAULT = 'false';
export const CHAINED_RIDE_MIN_PROGRESS_DEFAULT = 50;
export const CHAINED_RIDE_MIN_PROGRESS_MIN = 30;
export const CHAINED_RIDE_MIN_PROGRESS_MAX = 95;

export interface StopDotUxStyleOption {
  value: StopDotUxStyle;
  label: string;
  shortLabel: string;
  description: string;
  isDefault: boolean;
}

export const STOP_DOT_UX_STYLE_OPTIONS: readonly StopDotUxStyleOption[] = [
  {
    value: 'PulsingDot',
    label: 'PulsingDot — Concentric radar pulse (road-projected in 3D)',
    shortLabel: 'PulsingDot',
    description:
      'Circular pulsing dot (elliptical ground-plane radar in 3D) + unnumbered white-halo stop dots',
    isDefault: true,
  },
  {
    value: 'PinBall',
    label: 'PinBall — Upright location pinball + stop dots',
    shortLabel: 'PinBall',
    description:
      'Classic upright LocationPinBall (flat: false) + unnumbered white-halo stop dots (z:12)',
    isDefault: false,
  },
] as const;

export interface KnownSystemConfigMetadata {
  key: string;
  label: string;
  description: string;
  dataType: 'string' | 'bool' | 'int';
  defaultValue: string;
}

export const TRACK2_SYSTEM_CONFIG_METADATA: Readonly<
  Record<string, KnownSystemConfigMetadata>
> = {
  [MAPS_STOP_DOT_UX_STYLE_KEY]: {
    key: MAPS_STOP_DOT_UX_STYLE_KEY,
    label: 'Stop-Dot & Marker UX Style',
    description:
      'Selects the map marker style for pickup, dropoff, and intermediate stops across Ecoride Rider and Driver apps (PulsingDot default or PinBall).',
    dataType: 'string',
    defaultValue: STOP_DOT_UX_STYLE_DEFAULT,
  },
  [DISPATCH_CHAINED_RIDE_ENABLED_KEY]: {
    key: DISPATCH_CHAINED_RIDE_ENABLED_KEY,
    label: 'Chained Ride Dispatch Enabled',
    description:
      'Admits eligible in-progress drivers with zero existing queued ride into candidate scoring using remaining dropoff ETA plus dropoff-to-pickup ETA.',
    dataType: 'bool',
    defaultValue: CHAINED_RIDE_ENABLED_DEFAULT,
  },
  [DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY]: {
    key: DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY,
    label: 'Chained Ride Min Progress (%)',
    description:
      'Minimum completed percentage of the active ride (30–95%, default 50%) required before a driver can receive a queued next-ride offer.',
    dataType: 'int',
    defaultValue: String(CHAINED_RIDE_MIN_PROGRESS_DEFAULT),
  },
};

const DRIVER_PROMOTIONS_METADATA: Readonly<
  Record<string, KnownSystemConfigMetadata>
> = {
  'DriverPromotions:Enabled': {
    key: 'DriverPromotions:Enabled',
    label: 'Driver Promotions Enabled',
    description: 'Controls whether Driver Promotions is available to drivers.',
    dataType: 'bool',
    defaultValue: 'true',
  },
  'DriverPromotions:PauseSettlement': {
    key: 'DriverPromotions:PauseSettlement',
    label: 'Pause Award Settlement',
    description: 'Holds award settlement across Driver Promotions.',
    dataType: 'bool',
    defaultValue: 'false',
  },
  'DriverPromotions:WinnerNotificationsEnabled': {
    key: 'DriverPromotions:WinnerNotificationsEnabled',
    label: 'Winner Notifications Enabled',
    description: 'Allows winner notifications when enabled for a campaign.',
    dataType: 'bool',
    defaultValue: 'true',
  },
  'DriverPromotions:ShowPreviousWinners': {
    key: 'DriverPromotions:ShowPreviousWinners',
    label: 'Show Previous Winners',
    description: 'Shows previous winners in the Driver app.',
    dataType: 'bool',
    defaultValue: 'true',
  },
  [DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY]: {
    key: DRIVER_PROMOTIONS_SUBSCRIPTION_VISIBILITY_KEY,
    label: 'Show Subscribe to Driver Promotions',
    description:
      'Shows the subscription setting in the Driver app. Hiding it preserves each driver’s saved choice.',
    dataType: 'bool',
    defaultValue: 'true',
  },
  [DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY]: {
    key: DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY,
    label: 'Notification to Drivers of Campaign Winners',
    description:
      'Sets who receives winner announcements among subscribed drivers. Mark inactive to turn optional winner announcements off.',
    dataType: 'string',
    defaultValue: DRIVER_PROMOTIONS_WINNER_AUDIENCE_DEFAULT,
  },
};

export const DRIVER_PROMOTIONS_SETTINGS = Object.values(DRIVER_PROMOTIONS_METADATA);

function getKnownMetadata(key: string): KnownSystemConfigMetadata | undefined {
  return TRACK2_SYSTEM_CONFIG_METADATA[key] ?? DRIVER_PROMOTIONS_METADATA[key];
}

export function isDriverPromotionsConfig(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(DRIVER_PROMOTIONS_METADATA, key);
}

type ConfigRevision = { id: string; updatedAt: string };

export function isCatalogueConfig(row: ConfigRevision): boolean {
  return row.id.startsWith('catalogue:');
}

export function isStagedConfigCreate(row: ConfigRevision): boolean {
  return row.id.startsWith('pending:');
}

export function getConfigEdit(
  editing: ConfigRevision | null,
  current: ConfigRevision | undefined,
): { operation: 'create' | 'update'; expectedUpdatedAt?: string } | null {
  const reviewed =
    editing && !isCatalogueConfig(editing) && !isStagedConfigCreate(editing)
      ? editing
      : undefined;
  if (
    reviewed?.id !== current?.id ||
    reviewed?.updatedAt !== current?.updatedAt
  ) {
    return null;
  }
  return reviewed
    ? { operation: 'update', expectedUpdatedAt: reviewed.updatedAt }
    : { operation: 'create' };
}

export function validateDriverPromotionsConfig(
  key: string,
  value: string,
): string | null {
  const trimmed = value.trim();
  if (
    DRIVER_PROMOTIONS_METADATA[key]?.dataType === 'bool' &&
    !['true', 'false'].includes(trimmed)
  ) {
    return 'Choose true or false.';
  }
  if (
    key === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY &&
    !DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS.some(
      (option) => option.value === trimmed,
    )
  ) {
    return 'Choose All drivers, Winner only, Top 5, Top 10 or Top 20.';
  }
  return null;
}

export function isTrack2ConfigKey(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(
    TRACK2_SYSTEM_CONFIG_METADATA,
    key,
  );
}

/** Human-readable label only; never use this in place of a persisted configuration key. */
export function formatConfigName(name: string): string {
  const trimmed = name.trim();
  const known = getKnownMetadata(trimmed);
  if (known) {
    return known.label;
  }
  const leaf = trimmed.slice(trimmed.lastIndexOf(':') + 1).trim();
  return leaf
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function campaignCategory(key: string): string | undefined {
  const normalized = key.trim().toLowerCase();
  if (normalized.startsWith('shortrideschampion:')) return 'Short Rides Champion';
  if (normalized.startsWith('mostridescampaign:')) return 'Most Rides';
}

export function configCategory(key: string, category?: string | null): string {
  return isDriverPromotionsConfig(key) ? DRIVER_PROMOTIONS_CATEGORY : category ?? 'Other';
}

export function isDriverPromotionCampaignConfig(
  key: string,
  campaignManaged?: boolean,
): boolean {
  return campaignManaged === true || Boolean(campaignCategory(key));
}

export function configOptionLabel(entry: {key: string; label: string; category: string}) {
  const label = getConfigDisplayLabel(entry.key, entry.label);
  return campaignCategory(entry.key) ? label : `${configCategory(entry.key, entry.category)} · ${label}`;
}

export function getConfigDisplayLabel(
  key: string,
  label?: string | null,
): string {
  const known = getKnownMetadata(key.trim());
  if (known) {
    return known.label;
  }
  const campaign = campaignCategory(key);
  if (campaign) {
    // Older catalogues supply only the leaf label.
    return label?.startsWith(campaign + ' · ') ? label : `${campaign} · ${formatConfigName(label || key)}`;
  }
  // Preserve the subject of labels such as "Stop: required travel" and "Drop-off: required travel".
  if (label && label !== key && label.includes(':')) return label.trim();
  return formatConfigName(label || key);
}

export function getConfigDisplayDescription(
  key: string,
  description?: string | null,
): string {
  const trimmed = description?.trim();
  if (trimmed) {
    return trimmed;
  }
  return getKnownMetadata(key.trim())?.description ?? '';
}

export function normalizeStopDotUxStyle(
  value: string | null | undefined,
): StopDotUxStyle {
  const normalized = value?.trim().toLowerCase();
  if (normalized === 'pinball') {
    return 'PinBall';
  }
  if (normalized === 'pulsingdot') {
    return 'PulsingDot';
  }
  return STOP_DOT_UX_STYLE_DEFAULT;
}

export function validateStopDotUxStyle(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === 'PulsingDot' || trimmed === 'PinBall') {
    return null;
  }
  return 'Choose PulsingDot or PinBall for Maps:StopDotUxStyle.';
}

export function validateChainedRideEnabled(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === 'true' || trimmed === 'false') {
    return null;
  }
  return 'Use true or false for Dispatch:ChainedRideEnabled.';
}

export function validateChainedRideMinProgressPercent(
  value: string,
): string | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return `Enter a whole percentage from ${CHAINED_RIDE_MIN_PROGRESS_MIN} to ${CHAINED_RIDE_MIN_PROGRESS_MAX}.`;
  }
  const parsed = Number(trimmed);
  if (
    !Number.isInteger(parsed) ||
    parsed < CHAINED_RIDE_MIN_PROGRESS_MIN ||
    parsed > CHAINED_RIDE_MIN_PROGRESS_MAX
  ) {
    return `Enter a whole percentage from ${CHAINED_RIDE_MIN_PROGRESS_MIN} to ${CHAINED_RIDE_MIN_PROGRESS_MAX}.`;
  }
  return null;
}

export function formatConfigDisplayValue(key: string, value: string): string {
  const trimmedKey = key.trim();
  const trimmedValue = value.trim();

  if (trimmedKey === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY) {
    return (
      DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS.find(
        (option) => option.value === trimmedValue,
      )?.label ?? value
    );
  }

  if (trimmedKey === MAPS_STOP_DOT_UX_STYLE_KEY) {
    const matched = STOP_DOT_UX_STYLE_OPTIONS.find(
      (option) => option.value.toLowerCase() === trimmedValue.toLowerCase(),
    );
    if (matched) {
      return matched.isDefault
        ? `${matched.shortLabel} (Default)`
        : matched.shortLabel;
    }
    return value;
  }

  if (trimmedKey === DISPATCH_CHAINED_RIDE_MIN_PROGRESS_PERCENT_KEY) {
    if (/^\d+$/.test(trimmedValue)) {
      return `${trimmedValue}%`;
    }
    return value;
  }

  return value;
}
