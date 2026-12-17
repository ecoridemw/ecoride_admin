import type { DriverPromotionAwardCadence } from '../api';
import {
  championSchedule,
  validateChampionValue,
} from './short-rides-champion';

export interface AwardScheduleForm {
  awardCadence: DriverPromotionAwardCadence;
  awardDay: string;
  awardMonth: string;
}

type CalendarForm = AwardScheduleForm & {
  startsOn: string;
  endsOn: string;
  cutoffLocalTime: string;
  paymentLocalTime: string;
};

const dayMs = 86_400_000;
const monthLengths = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function changeAwardCadence<T extends AwardScheduleForm>(
  form: T,
  awardCadence: DriverPromotionAwardCadence,
): T {
  if (form.awardCadence === awardCadence) return form;
  return { ...form, awardCadence, awardDay: '', awardMonth: '' };
}

export function awardScheduleErrors(form: CalendarForm) {
  const errors: Partial<Record<keyof CalendarForm, string>> = {};
  const { awardCadence, awardDay, awardMonth } = form;
  if (!['daily', 'weekly', 'monthly', 'yearly'].includes(awardCadence)) {
    errors.awardCadence = 'Choose a supported award cadence.';
    return errors;
  }
  const valid = (value: string, max: number) =>
    typeof value === 'string' &&
    /^\d{1,2}$/.test(value) &&
    Number(value) >= 1 &&
    Number(value) <= max;
  if (awardCadence === 'yearly') {
    if (!valid(awardMonth, 12))
      errors.awardMonth = 'Enter a month from 1 to 12.';
  } else if (awardMonth !== '') {
    errors.awardMonth = 'Only yearly awards have an award month.';
  }
  if (awardCadence === 'daily') {
    if (awardDay !== '') errors.awardDay = 'Daily awards have no award day.';
  } else {
    const max =
      awardCadence === 'weekly'
        ? 7
        : awardCadence === 'yearly'
          ? (monthLengths[Number(awardMonth) - 1] ?? 31)
          : 31;
    if (!valid(awardDay, max))
      errors.awardDay = `Enter a whole day from 1 to ${max}.`;
    if (form.paymentLocalTime < form.cutoffLocalTime)
      errors.paymentLocalTime =
        'Choose a payment time at or after the counting cutoff.';
  }
  return errors;
}

// UTC represents calendar dates only. The time strings are Blantyre wall times.
export function driverPromotionSchedule(form: CalendarForm) {
  if (Object.keys(awardScheduleErrors(form)).length) return null;
  const { startsOn, endsOn, cutoffLocalTime, paymentLocalTime, awardCadence } =
    form;
  if (awardCadence === 'daily') {
    const daily = championSchedule(
      startsOn,
      endsOn,
      cutoffLocalTime,
      paymentLocalTime,
    );
    return (
      daily && {
        awardCount: (Date.parse(endsOn) - Date.parse(startsOn)) / dayMs + 1,
        firstSettlementLocal: daily.first.payment,
        lastSettlementLocal: daily.last.payment,
      }
    );
  }
  // Validate dates and wall times without applying daily midnight rollover.
  const invalid = (key: string, value: string) =>
    validateChampionValue(`ShortRidesChampion:${key}`, 'string', value);
  if (
    invalid('StartDate', startsOn) ||
    invalid('EndDate', endsOn) ||
    startsOn > endsOn ||
    startsOn === '0001-01-01' ||
    invalid('CountingCutoffLocalTime', cutoffLocalTime) ||
    invalid('PaymentLocalTime', paymentLocalTime)
  )
    return null;

  const day = Number(form.awardDay);
  // Each period has one candidate date. Count by index so even a long
  // campaign needs only its first and last candidate, with no clamping drift.
  const index = (date: Date) => {
    if (awardCadence === 'weekly')
      return Math.floor((date.getTime() / dayMs + 3) / 7);
    const year = date.getUTCFullYear();
    return awardCadence === 'monthly' ? year * 12 + date.getUTCMonth() : year;
  };
  const candidate = (period: number) => {
    if (awardCadence === 'weekly')
      return new Date((period * 7 - 3 + day - 1) * dayMs);
    const yearly = awardCadence === 'yearly';
    const date = new Date(0);
    date.setUTCFullYear(
      yearly ? period : Math.floor(period / 12),
      yearly ? Number(form.awardMonth) : (period % 12) + 1,
      0,
    );
    date.setUTCDate(Math.min(day, date.getUTCDate()));
    return date;
  };
  const start = new Date(startsOn);
  const end = new Date(endsOn);
  let first = index(start);
  const openingCandidate = candidate(first);
  if (
    openingCandidate < start ||
    (openingCandidate.getTime() === start.getTime() &&
      cutoffLocalTime === '00:00')
  )
    first++;
  let last = index(end);
  // An unfinished final interval pays on the next scheduled award date.
  if (candidate(last) < end) last++;
  last = Math.max(first, last);
  if (candidate(last).getUTCFullYear() > 9999) return null;
  const settlement = (period: number) =>
    `${candidate(period).toISOString().slice(0, 10)} ${paymentLocalTime}`;
  return {
    awardCount: last - first + 1,
    firstSettlementLocal: settlement(first),
    lastSettlementLocal: settlement(last),
  };
}
