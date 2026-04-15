type DateFormatMode = 'date' | 'dateTime' | 'dateTimeWithYear';

type FormatDateOptions = {
  locale?: string;
  emptyText?: string;
  mode?: DateFormatMode;
};

const NO_VALUE = '—';

const DATE_FORMATS: Record<DateFormatMode, Intl.DateTimeFormatOptions> = {
  date: {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  },
  dateTime: {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  },
  dateTimeWithYear: {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  },
};

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatMoney(amount: number, currency = 'MWK'): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(0)}`;
  }
}

export function formatMK(value: number | null | undefined): string {
  if (value === null || value === undefined) return NO_VALUE;

  return `MWK ${value.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function formatMKDecimal(value: number | null | undefined): string {
  if (value === null || value === undefined) return NO_VALUE;

  return `MWK ${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(
  dateStr: string | undefined | null,
  { locale = 'en-US', emptyText = NO_VALUE, mode = 'date' }: FormatDateOptions = {},
): string {
  if (!dateStr) return emptyText;

  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return emptyText;

  return date.toLocaleString(locale, DATE_FORMATS[mode]);
}

export function formatStatus(status: string | null | undefined, fallback = NO_VALUE): string {
  if (!status) return fallback;

  return status
    .toString()
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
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

export function dateStrToUtcIsoStart(dateStr: string | null): string | undefined {
  if (!dateStr) return undefined;

  const [year, month, day] = dateStr.split('-').map((part) => Number(part));
  if (!year || !month || !day) return undefined;

  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0)).toISOString();
}

export function dateStrToUtcIsoNextDay(dateStr: string | null): string | undefined {
  if (!dateStr) return undefined;

  const [year, month, day] = dateStr.split('-').map((part) => Number(part));
  if (!year || !month || !day) return undefined;

  return new Date(Date.UTC(year, month - 1, day + 1, 0, 0, 0)).toISOString();
}