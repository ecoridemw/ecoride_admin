import { formatDate } from '../utils/formatters';

/**
 * The time shown on a Live Chat conversation row. Today's messages show the
 * time (`HH:mm`); older ones show the date (`DD-MM-YYYY`). Both come from the
 * shared `formatDate`, so they use the browser's local time zone.
 */
export function formatConversationTime(
  value: string,
  now: Date = new Date(),
): string {
  const day = formatDate(value, { mode: 'date' });
  if (day !== formatDate(now.toISOString(), { mode: 'date' })) return day;
  // `formatDate` returns `DD-MM-YYYY, HH:mm:ss`; keep `HH:mm`.
  return formatDate(value).slice(day.length + 2, day.length + 7);
}
