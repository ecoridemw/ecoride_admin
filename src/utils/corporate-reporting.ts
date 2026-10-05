import type { CorporateReportingQuery } from '../types';
import { formatDate } from './formatters';

export type CorporatePeriodPreset =
  | 'today'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'previous_month'
  | 'custom';

const BUSINESS_TIMEZONE = 'Africa/Blantyre';

export function dateInBusinessTimezone(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

export function addDays(value: string, days: number) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function monthStart(value: string) {
  return `${value.slice(0, 7)}-01`;
}

export function getCorporatePeriodQuery(
  preset: CorporatePeriodPreset,
  now = new Date(),
): CorporateReportingQuery {
  const today = dateInBusinessTimezone(now);
  if (preset === 'today')
    return {
      from: today,
      to: today,
      timezone: BUSINESS_TIMEZONE,
    };
  if (preset === 'last_7_days')
    return {
      from: addDays(today, -6),
      to: today,
      timezone: BUSINESS_TIMEZONE,
    };
  if (preset === 'last_30_days')
    return {
      from: addDays(today, -29),
      to: today,
      timezone: BUSINESS_TIMEZONE,
    };
  if (preset === 'previous_month') {
    const currentMonthStart = new Date(
      `${monthStart(today)}T12:00:00Z`,
    );
    currentMonthStart.setUTCMonth(
      currentMonthStart.getUTCMonth() - 1,
    );
    const from = currentMonthStart
      .toISOString()
      .slice(0, 10);
    const to = new Date(
      Date.UTC(
        currentMonthStart.getUTCFullYear(),
        currentMonthStart.getUTCMonth() + 1,
        0,
      ),
    )
      .toISOString()
      .slice(0, 10);
    return { from, to, timezone: BUSINESS_TIMEZONE };
  }
  return {
    from: monthStart(today),
    to: today,
    timezone: BUSINESS_TIMEZONE,
  };
}

export function formatCorporatePeriod(
  query: CorporateReportingQuery,
) {
  if (!query.from || !query.to) return 'This month';
  return `${formatDate(`${query.from}T00:00:00`)} - ${formatDate(`${query.to}T23:59:59`)}`;
}

export { BUSINESS_TIMEZONE };
