export type TableSortValue = {
  value: string;
  type?: 'date' | 'text';
};
export type TableSortDirection = 'ascending' | 'descending';

/** Display dates are day-first. Never pass them to the browser's locale-dependent parser. */
export function tableDateTimestamp(
  value: string,
): number | null {
  const text = value.trim();
  const display =
    /^(\d{2})[-/](\d{2})[-/](\d{4})(?:,?\s+(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/.exec(
      text,
    );
  if (display) {
    const [
      ,
      day,
      month,
      year,
      hour = '0',
      minute = '0',
      second = '0',
      fraction = '0',
    ] = display;
    const date = new Date(0);
    date.setUTCFullYear(
      Number(year),
      Number(month) - 1,
      Number(day),
    );
    date.setUTCHours(
      Number(hour),
      Number(minute),
      Number(second),
      Number(fraction.padEnd(3, '0')),
    );
    return date.getUTCFullYear() === Number(year) &&
      date.getUTCMonth() === Number(month) - 1 &&
      date.getUTCDate() === Number(day) &&
      date.getUTCHours() === Number(hour) &&
      date.getUTCMinutes() === Number(minute) &&
      date.getUTCSeconds() === Number(second)
      ? date.getTime()
      : null;
  }
  if (
    !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(
      text,
    )
  )
    return null;
  const timestamp = Date.parse(text);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function compareTableValues(
  left: TableSortValue,
  right: TableSortValue,
  direction: TableSortDirection,
): number {
  const leftDate =
    left.type === 'text'
      ? null
      : tableDateTimestamp(left.value);
  const rightDate =
    right.type === 'text'
      ? null
      : tableDateTimestamp(right.value);
  const multiplier = direction === 'ascending' ? 1 : -1;
  if (
    left.type === 'date' ||
    right.type === 'date' ||
    leftDate !== null ||
    rightDate !== null
  ) {
    // Missing/invalid dates stay last in either direction; equal values keep source order.
    if (leftDate === null)
      return rightDate === null ? 0 : 1;
    if (rightDate === null) return -1;
    return (leftDate - rightDate) * multiplier;
  }
  const numericPattern =
    /^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?$/;
  const a = left.value
    .replace(/^(?:MWK|MK|\$)\s*/i, '')
    .trim();
  const b = right.value
    .replace(/^(?:MWK|MK|\$)\s*/i, '')
    .trim();
  if (numericPattern.test(a) && numericPattern.test(b)) {
    return (
      (Number(a.replace(/[,%]/g, '')) -
        Number(b.replace(/[,%]/g, ''))) *
      multiplier
    );
  }
  return (
    left.value.localeCompare(right.value, undefined, {
      numeric: true,
      sensitivity: 'base',
    }) * multiplier
  );
}
