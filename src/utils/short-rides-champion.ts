import { formatDate } from './formatters';

const PREFIX = 'ShortRidesChampion:';
export const CHAMPION_CATEGORY = 'Short Rides Champion';

const presentation = {
  Title: ['Title', 'string'],
  Description: ['Description', 'string'],
  Icon: ['Icon', 'string'],
} as const;

const rules = {
  ...presentation,
  Enabled: ['Enabled', 'bool'],
  CampaignId: ['Campaign ID', 'string'],
  StartDate: ['Start date', 'string'],
  EndDate: ['End date', 'string'],
  TimeZone: ['Time zone', 'string', 'Africa/Blantyre'],
  Currency: ['Currency', 'string', 'MWK'],
  DailyPrizeMwk: ['Daily prize', 'decimal'],
  BudgetMwk: ['Budget', 'decimal'],
  MinCompletedRides: ['Minimum completed rides', 'int'],
  MaxTripDistanceMetersExclusive: ['Exclusive distance limit', 'int'],
  DistanceBasis: ['Distance basis', 'string', 'accepted_offer_estimate'],
  Scope: ['Scope', 'string', 'national'],
  TiePolicy: ['Tie policy', 'string', 'first_to_final_count'],
  RideScope: ['Ride scope', 'string', 'immediate_consumer_normal'],
  CountingCutoffLocalTime: ['Counting cutoff', 'string'],
  PaymentLocalTime: ['Payment time', 'string'],
  PauseSettlement: ['Pause settlement', 'bool'],
  AnnounceEnabled: ['Advance notice enabled', 'bool'],
  NotifyWinnerEnabled: ['Winner notification enabled', 'bool'],
  ReportFareThresholdMwk: ['Reporting fare threshold', 'decimal'],
  ReportAcceptanceMinutes: ['Reporting acceptance minutes', 'int'],
} as const;

type Rule = keyof typeof rules;
type ChampionRow = {
  key: string;
  value: string;
  dataType: string;
  isActive: boolean;
};
type Schedule = {
  first: { start: string; close: string; payment: string };
  last: { start: string; close: string; payment: string };
};

function formatCalendarDate(value: string): string {
  return formatDate(value + 'T12:00:00', { mode: 'date' });
}

function parseDate(value: string): number {
  if (
    value.length !== 10 ||
    !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) ||
    value.startsWith('0000')
  ) {
    return NaN;
  }
  const date = new Date(value + 'T00:00:00Z');
  const timestamp = date.getTime();
  return Number.isFinite(timestamp) && date.toISOString().slice(0, 10) === value
    ? timestamp
    : NaN;
}

function isLocalTime(value: string): boolean {
  return value.length === 5 && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
}

export function isChampionKey(key: string): boolean {
  return key.trim().toLowerCase().startsWith(PREFIX.toLowerCase());
}

export function validateChampionValue(
  key: string,
  dataType: string,
  value: string,
): string | null {
  const name = key.slice(PREFIX.length);
  if (
    !key.startsWith(PREFIX) ||
    !Object.prototype.hasOwnProperty.call(rules, name)
  ) {
    return 'Use the exact Short Rides Champion configuration key from the catalogue.';
  }
  const [label, type, token] = rules[name as Rule];
  if (dataType !== type)
    return `Use the ${type} data type for ${label.toLowerCase()}.`;
  if (name === 'Title' || name === 'Description') {
    const limit = name === 'Title' ? 100 : 500;
    return value && value === value.trim() && value.length <= limit
      ? null
      : `Enter 1–${limit} characters without leading or trailing spaces.`;
  }
  if (name === 'Icon') {
    return /^[a-zA-Z0-9_-]{1,40}$/.test(value)
      ? null
      : 'Use up to 40 letters, digits, hyphens or underscores.';
  }
  if (token) return token === value ? null : `Enter ${token}.`;
  if (name === 'CountingCutoffLocalTime' || name === 'PaymentLocalTime') {
    return isLocalTime(value)
      ? null
      : 'Enter a CAT time in 24-hour HH:mm format.';
  }
  if (name === 'StartDate' || name === 'EndDate') {
    return Number.isFinite(parseDate(value))
      ? null
      : 'Enter a valid date in YYYY-MM-DD format.';
  }
  if (type === 'bool') {
    return value === 'true' || value === 'false'
      ? null
      : 'Enter true or false.';
  }
  if (name === 'CampaignId') {
    return /^[a-z0-9](?:[a-z0-9_-]{0,98}[a-z0-9])?$/i.test(value) &&
      value === value.trim()
      ? null
      : 'Enter up to 100 ASCII letters, digits, hyphens or underscores, starting and ending with a letter or digit.';
  }
  if (type === 'int') {
    return /^[0-9]+$/.test(value) &&
      value === value.trim() &&
      Number(value) > 0 &&
      Number(value) <= 2147483647
      ? null
      : 'Enter a positive whole number up to 2,147,483,647.';
  }
  const decimalLimit = 79228162514264337593543950335n;
  if (name === 'ReportFareThresholdMwk') {
    if (
      /^[0-9]+(?:\.[0-9]+)?$/.test(value) &&
      value === value.trim() &&
      Number(value) > 0 &&
      BigInt(value.split('.')[0]) <= decimalLimit
    )
      return null;
    return 'Enter a positive reporting fare in MWK.';
  }
  if (!/^[0-9]+(?:\.0+)?$/.test(value) || value !== value.trim()) {
    return 'Enter a positive whole amount in MWK.';
  }
  const wholeAmount = BigInt(value.split('.')[0]);
  if (wholeAmount <= 0n || wholeAmount > decimalLimit) {
    return 'Enter a positive whole amount in MWK.';
  }
  return name === 'DailyPrizeMwk' && wholeAmount > 9_999_999_999n
    ? 'Enter a daily prize no greater than MWK 9,999,999,999.'
    : null;
}

const DAY_MS = 86_400_000;

export function championSchedule(
  startDate: string,
  endDate: string,
  cutoff: string,
  payment: string,
): Schedule | null {
  const firstDay = parseDate(startDate);
  const lastDay = parseDate(endDate);
  if (
    !Number.isFinite(firstDay) ||
    !Number.isFinite(lastDay) ||
    startDate === '0001-01-01' ||
    firstDay > lastDay ||
    !isLocalTime(cutoff) ||
    !isLocalTime(payment)
  )
    return null;

  const at = (day: number, time: string) => {
    const iso = new Date(day).toISOString();
    return iso.length === 24 ? `${iso.slice(0, 10)} ${time}` : '';
  };
  const scheduleFor = (day: number) => {
    const closeDay = cutoff === '00:00' ? day + DAY_MS : day;
    const paymentDay = payment < cutoff ? closeDay + DAY_MS : closeDay;
    return {
      start: at(day, '00:00'),
      close: at(closeDay, cutoff),
      payment: at(paymentDay, payment),
    };
  };
  const last = scheduleFor(lastDay);
  return last.close && last.payment
    ? { first: scheduleFor(firstDay), last }
    : null;
}

export function formatChampionLocalDateTime(value: string): string {
  const [date, time] = value.split(' ');
  return `${formatCalendarDate(date)}, ${time}`;
}

export function reviewChampionRows(rows: readonly ChampionRow[]) {
  const values = new Map<Rule, string>();
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const { key, value, dataType, isActive } of rows) {
    if (!isChampionKey(key)) continue;
    const name = key.slice(PREFIX.length) as Rule;
    const normalizedKey = key.trim().toLowerCase();
    if (seen.has(normalizedKey))
      errors.push('Short Rides Champion contains duplicate keys.');
    seen.add(normalizedKey);
    const error = validateChampionValue(key, dataType, value);
    if (error)
      errors.push(`${rules[name]?.[0] ?? 'Configuration key'}: ${error}`);
    else if (isActive) values.set(name, value);
  }
  const missing = (Object.keys(rules) as Rule[]).filter(
    (name) => !(name in presentation) && !values.has(name),
  );
  if (missing.length) {
    errors.push(
      `Set active database values for ${missing.map((name) => rules[name][0].toLowerCase()).join(', ')}.`,
    );
  }
  const start = values.get('StartDate');
  const end = values.get('EndDate');
  const cutoff = values.get('CountingCutoffLocalTime');
  const payment = values.get('PaymentLocalTime');
  const schedule =
    start && end && cutoff && payment
      ? championSchedule(start, end, cutoff, payment)
      : null;
  const dayCount =
    start && end && start <= end
      ? (parseDate(end) - parseDate(start)) / DAY_MS + 1
      : null;
  if (start && end && !dayCount)
    errors.push('End date must be on or after the start date.');
  if (dayCount && cutoff && payment && !schedule)
    errors.push(
      'The final counting or payment date is outside the supported calendar.',
    );

  const prize = values.get('DailyPrizeMwk');
  const rawBudget = values.get('BudgetMwk');
  const liability =
    dayCount && prize ? BigInt(dayCount) * BigInt(prize.split('.')[0]) : null;
  const budget = rawBudget ? BigInt(rawBudget.split('.')[0]) : null;
  if (liability !== null && budget !== null && liability > budget) {
    errors.push('Projected maximum spend exceeds the configured budget.');
  }

  const enabled = values.get('Enabled') === 'true';
  const pauseSettlement = values.get('PauseSettlement') !== 'false';
  const minimum = values.get('MinCompletedRides');
  const distance = values.get('MaxTripDistanceMetersExclusive');
  const closeText =
    cutoff === '00:00' ? 'the following midnight' : `${cutoff} CAT`;
  const notice =
    !errors.length && start && end && schedule && prize && minimum && distance
      ? [
          `Short Rides Champion runs across Malawi from ${formatCalendarDate(start)} through ${formatCalendarDate(end)} CAT.`,
          `Each day, complete at least ${Number(minimum)} eligible on-demand trips to qualify.`,
          `Trips count from midnight until ${closeText}, exclusive, if the accepted offer trip estimate was below ${Number(distance).toLocaleString('en-GB')} metres.`,
          'The driver with the most qualifying trips wins. In a tie, the driver who reached that count first wins.',
          'An exact timestamp tie goes to review. If nobody qualifies, there is no award.',
          `The winner receives a MWK ${BigInt(prize.split('.')[0]).toLocaleString('en-GB')} Driver balance credit at the first scheduled ${payment} CAT at or after counting closes.`,
          'Existing owings may reduce the amount available for payout. Standard payout rules apply.',
        ].join(' ')
      : null;

  return {
    enabled,
    pauseSettlement,
    errors,
    schedule,
    dayCount,
    liability,
    budget,
    notice,
  };
}
