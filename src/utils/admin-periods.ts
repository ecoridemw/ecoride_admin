import { addDays, dateInBusinessTimezone } from './corporate-reporting';

export type AdminPeriodPreset = 'today' | 'week' | 'month' | 'all' | 'custom';
export type AdminPeriodSelection = {
  preset: AdminPeriodPreset;
  from: string;
  to: string;
};
export type AdminPeriodBounds = {
  fromUtc?: string;
  toUtc?: string;
  error?: string;
};

export const allAdminPeriods: AdminPeriodSelection = {
  preset: 'all',
  from: '',
  to: '',
};

export const adminCustomPeriodDays = [3, 7, 30, 90, 180] as const;

export function getAdminCustomPresetRange(
  days: (typeof adminCustomPeriodDays)[number],
  today: string,
): AdminPeriodSelection {
  return { preset: 'custom', from: addDays(today, 1 - days), to: today };
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/** Malawi uses UTC+02:00 throughout the year. Bounds include the selected last day. */
export function getAdminPeriodBounds(
  selection: AdminPeriodSelection,
  now = new Date(),
): AdminPeriodBounds {
  if (selection.preset === 'all') return {};
  const today = dateInBusinessTimezone(now);
  let from = selection.from;
  let to = selection.to;
  if (selection.preset === 'today') from = to = today;
  if (selection.preset === 'week') {
    const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
    from = addDays(today, -((weekday + 6) % 7));
    to = addDays(from, 6);
  }
  if (selection.preset === 'month') {
    from = `${today.slice(0, 7)}-01`;
    const date = new Date(`${from}T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + 1);
    to = addDays(date.toISOString().slice(0, 10), -1);
  }
  if ((from && !isCalendarDate(from)) || (to && !isCalendarDate(to))) {
    return { error: 'Enter a valid date.' };
  }
  if (from && to && from > to)
    return {
      error: 'The start date must be on or before the end date.',
    };
  return {
    fromUtc: from
      ? new Date(`${from}T00:00:00+02:00`).toISOString()
      : undefined,
    toUtc: to
      ? new Date(`${addDays(to, 1)}T00:00:00+02:00`).toISOString()
      : undefined,
  };
}
