import type { HotspotHexagon, HotspotVisualizationRequest } from '../api';
import { addDays } from './corporate-reporting';

type HotspotDateRange = { startDate: string; endDate: string };
const MILLISECONDS_PER_DAY = 86_400_000;

function parseCalendarDay(value?: string): number | null {
  if (!value || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? date.getTime()
    : null;
}

export function getPreviousHotspotRequest(
  request: HotspotVisualizationRequest,
): (HotspotVisualizationRequest & HotspotDateRange) | null {
  const { startDate, endDate } = request;
  if (!startDate || !endDate) return null;
  const start = parseCalendarDay(startDate);
  const end = parseCalendarDay(endDate);
  if (start === null || end === null || end < start) return null;
  const inclusiveDays = (end - start) / MILLISECONDS_PER_DAY + 1;
  const previousStartDate = addDays(startDate, -inclusiveDays);
  if (
    parseCalendarDay(previousStartDate) === null ||
    previousStartDate < '0001-01-01'
  ) {
    return null;
  }

  return {
    ...request,
    startDate: previousStartDate,
    endDate: addDays(startDate, -1),
  };
}

export function getHotspotComparisonValues(
  hexagons: readonly Pick<HotspotHexagon, 'h3Index' | 'rawValue'>[],
): ReadonlyMap<string, number> {
  return new Map(hexagons.map(({ h3Index, rawValue }) => [h3Index, rawValue]));
}

const changeFormatter = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

export function formatHotspotPeriodChange(
  current: number,
  previous: number | undefined,
): { text: string; tone: 'positive' | 'negative' | 'neutral' } {
  if (
    previous === undefined ||
    !Number.isFinite(previous) ||
    !Number.isFinite(current)
  ) {
    return { text: 'No baseline', tone: 'neutral' };
  }
  if (previous === 0) {
    return { text: current === 0 ? 'No change' : 'From zero', tone: 'neutral' };
  }

  const change = (current - previous) / Math.abs(previous);
  return {
    text: changeFormatter.format(change),
    tone: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
  };
}
