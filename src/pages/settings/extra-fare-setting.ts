// How we collect the extra fare when a trip becomes longer than booked
// (ecoridemw/ecoride#775). The API stores it as one system configuration.
import type {
  ConfigCatalogueEntry,
  PendingSystemConfigurationChange,
  SystemConfiguration,
} from '../../api';

export const EXTRA_FARE_KEY = 'Overdrive:CollectionMode';
export type ExtraFareMode = 'persistent' | 'loose';
export const EXTRA_FARE_DEFAULT: ExtraFareMode = 'persistent';
export const EXTRA_FARE_NAMES: Record<ExtraFareMode, string> = {
  persistent: 'Persistent',
  loose: 'Loose',
};

/** Not in the comparison, because both settings do the same here. */
export const EXTRA_FARE_CASH_RIDES =
  'Cash rides work the same with both settings: the driver collects the whole fare in cash.';

const CHANGED_BY_SOMEONE_ELSE =
  'Someone else changed how we collect the extra fare, so we saved nothing. We load the setting again. Please check it before you change it.';
const CONFLICT_CHANGED = `Config key '${EXTRA_FARE_KEY}' changed by another admin. Refresh and retry.`;
const CONFLICT_EXISTS = `Config key '${EXTRA_FARE_KEY}' already exists.`;

/** The answers of the API about this setting, in words for the page. */
export const EXTRA_FARE_CONFLICTS: Record<string, string> = {
  [CONFLICT_CHANGED]: CHANGED_BY_SOMEONE_ELSE,
  [CONFLICT_EXISTS]: CHANGED_BY_SOMEONE_ELSE,
  [`Configuration '${EXTRA_FARE_KEY}' requires super-admin approval.`]:
    'Only super administrators can change how we collect the extra fare.',
  'Extra fare collection must be persistent or loose (string).':
    'Choose Persistent or Loose for the extra fare.',
  'Keep the extra fare setting active and choose persistent or loose.':
    'We always need a setting for the extra fare. Choose Persistent or Loose.',
};

/** Another administrator saved first, so our staged change is out of date. */
export const isExtraFareOutdated = (conflicts: unknown): boolean =>
  Array.isArray(conflicts) &&
  conflicts.some(
    (entry) => entry === CONFLICT_CHANGED || entry === CONFLICT_EXISTS,
  );

const toMode = (value: string | undefined): ExtraFareMode | null => {
  const text = value?.trim().toLowerCase();
  return text === 'persistent' || text === 'loose' ? text : null;
};

/** What we know about the setting now, and the revision that an edit starts from. */
export type ExtraFareSetting = {
  /** The saved value; the default while nobody has saved one; `null` for a value we do not know. */
  saved: ExtraFareMode | null;
  /** The staged value, before Confirm Changes. */
  staged: ExtraFareMode | null;
  /** `null` while nobody has saved the setting. */
  updatedAt: string | null;
};

/**
 * `null` when our API has not offered the setting: an API without it would accept
 * a value and ignore it. `undefined` when it does, but we could not read the
 * saved settings. We do not show our default as if we knew it then.
 */
export function readExtraFare(
  catalogue: Pick<ConfigCatalogueEntry, 'key'>[] | undefined,
  configs: SystemConfiguration[] | undefined,
  changes: PendingSystemConfigurationChange[],
): ExtraFareSetting | null | undefined {
  if (!catalogue?.some(({ key }) => key === EXTRA_FARE_KEY)) return null;
  if (!configs) return undefined;
  const row = configs.find(({ key }) => key === EXTRA_FARE_KEY);
  const change = changes.find(({ key }) => key === EXTRA_FARE_KEY);
  return {
    saved: row ? toMode(row.value) : EXTRA_FARE_DEFAULT,
    staged: change ? toMode(change.value) : null,
    updatedAt: row?.updatedAt ?? null,
  };
}

/**
 * The change for Confirm Changes, or `null` when the choice is the saved value.
 * `start` is the setting from when the panel opened, so that a change of
 * somebody else in the meantime is refused and never overwritten.
 */
export function extraFareChange(
  mode: ExtraFareMode,
  start: ExtraFareSetting,
  change: PendingSystemConfigurationChange | undefined,
): PendingSystemConfigurationChange | null {
  if (mode === start.saved) return null;
  const expectedUpdatedAt = change
    ? change.expectedUpdatedAt
    : (start.updatedAt ?? undefined);
  return {
    operation: expectedUpdatedAt ? 'update' : 'create',
    key: EXTRA_FARE_KEY,
    value: mode,
    dataType: 'string',
    isActive: true,
    ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
  };
}
