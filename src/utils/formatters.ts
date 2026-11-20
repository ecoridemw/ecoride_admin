type DateFormatMode = 'date' | 'dateTime' | 'dateTimeWithYear';

type FormatDateOptions = {
  locale?: string;
  emptyText?: string;
  mode?: DateFormatMode;
};

const NO_VALUE = '—';

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Money formatter for any currency. Use it when the currency comes from data.
 * MWK output is the same string as `formatMK` (`MWK 1,234`, joined by a no-break space so the
 * currency never wraps away from the amount in narrow cells) and never depends
 * on the browser locale. A missing amount prints as zero. Other currencies keep
 * the locale-aware Intl output with no decimals.
 * For a known MWK amount that may be missing, prefer `formatMK` (missing -> em dash).
 */
export function formatMoney(amount: number | null, currency = 'MWK'): string {
  if (currency.trim().toUpperCase() === 'MWK') return formatMK(amount ?? 0);

  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount ?? 0);
  } catch {
    return `${currency} ${(amount ?? 0).toFixed(0)}`;
  }
}

export function formatMK(value: number | null | undefined): string {
  if (value === null || value === undefined) return NO_VALUE;

  return `MWK\u00a0${
    value?.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }) ?? NO_VALUE
  }`;
}

export function formatMKDecimal(value: number | null | undefined): string {
  if (value === null || value === undefined) return NO_VALUE;

  return `MWK\u00a0${
    value?.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) ?? NO_VALUE
  }`;
}

export function toChartNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  if (Array.isArray(value) && value.length > 0) return toChartNumber(value[0]);

  return 0;
}

/**
 * Admin date format. `mode: 'date'` returns `DD-MM-YYYY`; every other mode
 * (and the default) returns `DD-MM-YYYY, HH:mm:ss`. Date-only strings such as
 * `2026-11-01` are read as UTC midnight by `Date`; append `T12:00:00` first
 * when the value is a calendar date.
 */
export function formatDate(
  dateStr: string | undefined | null,
  { emptyText = NO_VALUE, mode }: FormatDateOptions = {},
): string {
  if (!dateStr) return emptyText;

  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return emptyText;

  const day = `${pad2(date.getDate())}-${pad2(date.getMonth() + 1)}-${date.getFullYear()}`;
  if (mode === 'date') return day;

  return `${day}, ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

export const formatDateTime = formatDate;

export function formatStatus(
  status: string | null | undefined,
  fallback = NO_VALUE,
): string {
  if (!status) return fallback;

  return status
    .toString()
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * One "platform + OS" label for a device, with the platform named once. The OS text
 * from the API or a device report often already starts with the platform ("iOS 26.5"),
 * so the platform is only prefixed when the OS text does not already begin with it
 * (case-insensitive). `ios` and `android` print as `iOS` and `Android`.
 */
export function formatOsLabel(
  platform: string | null | undefined,
  osVersion: string | null | undefined,
): string | null {
  const os = osVersion?.trim() ?? '';
  const rawPlatform = platform?.trim() ?? '';
  const lower = rawPlatform.toLowerCase();
  const platformLabel =
    lower === 'ios' ? 'iOS' : lower === 'android' ? 'Android' : rawPlatform;
  if (!os) return platformLabel || null;
  if (!platformLabel) return os;
  return os.toLowerCase().startsWith(platformLabel.toLowerCase())
    ? os
    : `${platformLabel} ${os}`;
}

export function formatLocalDateTimeForInput(date: Date): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const mm = pad2(date.getMinutes());

  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function formatDateForInput(dateStr: string | undefined): string {
  if (!dateStr) return '';

  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';

  return formatLocalDateTimeForInput(date);
}

export function dateStrToUtcIsoStart(
  dateStr: string | null,
): string | undefined {
  if (!dateStr) return undefined;

  const [year, month, day] = dateStr.split('-').map((part) => Number(part));
  if (!year || !month || !day) return undefined;

  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0)).toISOString();
}

export function dateStrToUtcIsoNextDay(
  dateStr: string | null,
): string | undefined {
  if (!dateStr) return undefined;

  const [year, month, day] = dateStr.split('-').map((part) => Number(part));
  if (!year || !month || !day) return undefined;

  return new Date(Date.UTC(year, month - 1, day + 1, 0, 0, 0)).toISOString();
}

export function formatRideType(value: string | null | undefined): string {
  if (!value) return '—';
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatDistanceNoUnit(
  distanceMeters: number | null | undefined,
  decimalPlaces = 1,
): string {
  if (
    distanceMeters === null ||
    distanceMeters === undefined ||
    !Number.isFinite(distanceMeters)
  )
    return '—';
  return `${(distanceMeters / 1000).toFixed(decimalPlaces)}`;
}

export function formatDistance(
  distanceMeters: number | null | undefined,
  decimalPlaces = 1,
): string {
  if (
    distanceMeters === null ||
    distanceMeters === undefined ||
    !Number.isFinite(distanceMeters)
  )
    return '—';
  return `${(distanceMeters / 1000).toFixed(decimalPlaces)} km`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds))
    return '—';
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} hr` : `${hours} hr ${remainder} min`;
}

// function formatMoney(value: number | null | undefined): string {
//   return value === null || value === undefined ? '—' : formatMK(value);
// }
export function formatSpeed(kmh: number | null | undefined): string {
  if (kmh === null || kmh === undefined || !Number.isFinite(kmh)) return '—';
  return `${kmh.toFixed(1)} km/h`;
}

export function formatCoordinates(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): string {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return '—';
  }
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

export function formatYesNo(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return value ? 'Yes' : 'No';
}

/** Original request origin. IP city is approximate; historical missing data stays unknown. */
export function formatRegistrationOrigin(driver: {
  registrationCity?: string | null;
  registrationCountryCode?: string | null;
  registrationRequestIp?: string | null;
  registrationSource?: string | null;
}): string {
  const place = driver.registrationCity
    ? `${driver.registrationCity} (approx.)${driver.registrationCountryCode ? `, ${driver.registrationCountryCode}` : ''}`
    : 'Unknown city';
  const ip = driver.registrationRequestIp ?? 'Unknown IP';
  const source =
    driver.registrationSource === 'admin_portal' ? ' · admin registration' : '';
  return `${place} · ${ip}${source}`;
}

/** Admin label for a rider showcase telemetry placement. */
export function showcasePlacementLabel(placement: string): string {
  switch (placement) {
    case 'web_home':
      return 'Web Rider';
    case 'mobile_ride':
      return 'Mobile ride tracking';
    default:
      return 'Mobile Rider';
  }
}
