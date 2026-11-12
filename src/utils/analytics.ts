import type {
  AnalyticsAggregationArgs,
  AnalyticsArgument,
  AnalyticsCatalogue,
  AnalyticsColumn,
  AnalyticsDataType,
  AnalyticsDatasetKey,
  AnalyticsDefinition,
  AnalyticsEffectivePeriod,
  AnalyticsField,
  AnalyticsFilter,
  AnalyticsFilterOperator,
  AnalyticsPeriod,
  AnalyticsResultColumn,
} from '../analytics-api';
import { createRequestId } from './request-id';
import { dateInBusinessTimezone, addDays } from './corporate-reporting';
import { formatDate } from './formatters';
import {
  getAdminPeriodBounds,
  type AdminPeriodSelection,
} from './admin-periods';

/** Period field that keeps the original behaviour: the period bounds activity dates. */
export const ANALYTICS_ACTIVITY_PERIOD_FIELD = 'activity_at';

export function analyticsKey(prefix: string): string {
  return `${prefix}_${createRequestId().replace(/-/g, '').toLowerCase()}`;
}

export function newAnalyticsDefinition(
  dataset: AnalyticsDatasetKey = 'drivers',
): AnalyticsDefinition {
  const fields: Record<AnalyticsDatasetKey, string[]> = {
    drivers: [
      'name',
      'completed_rides',
      'cancelled_rides',
      'earnings_mwk',
      'payouts_mwk',
    ],
    riders: [
      'name',
      'completed_rides',
      'cancelled_rides',
      'fare_mwk',
      'wallet_spend_mwk',
    ],
    rides: [
      'id',
      'ride_status',
      'requested_at',
      'fare_mwk',
      'rider_payable_mwk',
    ],
    promotions: [
      'name',
      'code',
      'completed_rides',
      'discount_mwk',
      'acquisitions',
    ],
    rewards: ['name', 'awards', 'awarded_mwk', 'credited_mwk', 'consumed_mwk'],
  };
  return {
    schemaVersion: 1,
    dataset,
    grain: 'entity',
    period: { preset: 'month' },
    rideDateBasis: 'outcome',
    includeZeroActivity: false,
    columns: fields[dataset].map((field) => ({
      key: field,
      field,
      aggregation: 'none',
    })),
    groupings: [],
    formulas: [],
    visibleColumns: fields[dataset],
    sort: [],
    graphs: [],
  };
}

export function analyticsPeriodToSelection(
  period: AnalyticsPeriod,
): AdminPeriodSelection {
  return {
    preset: period.preset,
    from: period.from ? dateInBusinessTimezone(new Date(period.from)) : '',
    to: period.to
      ? addDays(dateInBusinessTimezone(new Date(period.to)), -1)
      : '',
  };
}
export function analyticsPeriodFromSelection(
  selection: AdminPeriodSelection,
): AnalyticsPeriod {
  if (selection.preset !== 'custom') return { preset: selection.preset };
  const bounds = getAdminPeriodBounds(selection);
  if (bounds.error) {
    const from = getAdminPeriodBounds({
      ...selection,
      to: '',
    }).fromUtc;
    const to = getAdminPeriodBounds({
      ...selection,
      from: '',
    }).toUtc;
    return { preset: 'custom', from, to };
  }
  return {
    preset: 'custom',
    from: bounds.fromUtc,
    to: bounds.toUtc,
  };
}
export function analyticsScope(period: AnalyticsEffectivePeriod): string {
  return `${period.from ? formatDate(period.from) : 'All time'} – ${period.to ? `${formatDate(period.to)} (exclusive)` : 'No end'} · Malawi time`;
}
export function analyticsCell(
  value: string | number | boolean | null | undefined,
  column: AnalyticsResultColumn,
): string {
  if (value === null || value === undefined) return 'Unavailable';
  if (column.dataType === 'date')
    return typeof value === 'string' ? formatDate(value) : 'Unavailable';
  if (typeof value === 'number')
    return value.toLocaleString('en-GB', {
      maximumFractionDigits:
        column.unit === 'ride' ||
        column.unit === 'entity' ||
        column.unit === 'record'
          ? 0
          : 2,
    });
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}
export function analyticsFieldOptions(
  catalogue: AnalyticsCatalogue,
  definition: AnalyticsDefinition,
): AnalyticsField[] {
  return (
    catalogue.datasets
      .find((dataset) => dataset.key === definition.dataset)
      ?.fields.filter(
        (field) =>
          field.grains.includes(definition.grain) &&
          (definition.grain !== 'related' ||
            !field.relatedSources ||
            field.relatedSources.includes(definition.relatedSource ?? '')),
      ) ?? []
  );
}
export function analyticsOutputKeys(
  definition: AnalyticsDefinition,
): Array<{ key: string; label: string }> {
  return [
    ...definition.groupings.map((g) => ({
      key: g.key,
      label: g.field,
    })),
    ...definition.columns.map((c) => ({
      key: c.key,
      label: c.label || c.field,
    })),
    ...definition.formulas
      .filter((f) => f.level === 'group')
      .map((f) => ({ key: f.key, label: f.label })),
  ];
}
export function visibleAnalyticsKeys(
  definition: AnalyticsDefinition,
): string[] {
  const keys = analyticsOutputKeys(definition).map((c) => c.key);
  return definition.visibleColumns.length
    ? definition.visibleColumns.filter((key) => keys.includes(key))
    : keys;
}
export function columnForAnalyticsField(
  field: AnalyticsField,
  definition: AnalyticsDefinition,
): AnalyticsColumn {
  const aggregation =
    field.key === 'entities'
      ? 'distinct_count'
      : definition.grain === 'summary'
        ? field.aggregations.includes('sum')
          ? 'sum'
          : 'distinct_count'
        : 'none';
  return {
    key: analyticsKey('column'),
    field: field.key,
    aggregation,
  };
}

/** Value shown in a `datetime-local` input for a stored instant, in Malawi time. */
export function analyticsDateInputValue(value?: string | null): string {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return '';
  return `${dateInBusinessTimezone(date)}T${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date)}`;
}
/** Instant (ISO 8601 with an explicit offset) for a Malawi-time `datetime-local` value; empty when unset. */
export function analyticsDateFromInput(local: string): string {
  if (!local) return '';
  const date = new Date(`${local}+02:00`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
}

export type AnalyticsAggregationChoice = {
  key: string;
  label: string;
  arguments: AnalyticsArgument[];
  outputDataType?: AnalyticsDataType;
};
const legacyAggregationKeys = ['none', 'sum', 'avg', 'min', 'max', 'count'];

/** Catalogue aggregation options for a field; the legacy `aggregations` list when the API does not advertise options. */
export function analyticsAggregationChoices(
  field: AnalyticsField | undefined,
  grain: AnalyticsDefinition['grain'],
): AnalyticsAggregationChoice[] {
  const choices: AnalyticsAggregationChoice[] = field?.aggregationOptions
    ?.length
    ? field.aggregationOptions.map((option) => ({
        key: option.key,
        label: option.label,
        arguments: option.arguments ?? [],
        outputDataType: option.outputDataType,
      }))
    : (field?.aggregations ?? legacyAggregationKeys).map((aggregation) => ({
        key: aggregation,
        label:
          aggregation === 'none'
            ? 'Detail value'
            : aggregation.replace(/_/g, ' '),
        arguments: [],
      }));
  return choices.filter(
    (choice) => grain !== 'summary' || choice.key !== 'none',
  );
}

type ArgumentRecord = Record<string, string | boolean | null | undefined>;
const argumentLabels: Record<string, string> = {
  from: 'From (Malawi time)',
  to: 'Until (Malawi time)',
  match: 'Match',
  value: 'Text to match',
  caseSensitive: 'Case-sensitive',
};
export const analyticsMatchLabels: Record<string, string> = {
  equals: 'equals',
  contains: 'contains',
  starts_with: 'starts with',
  ends_with: 'ends with',
  regex: 'matches expression',
};
export function analyticsArgumentLabel(argument: AnalyticsArgument): string {
  return (
    argumentLabels[argument.name] ??
    argument.name
      .replace(/([A-Z])/g, ' $1')
      .replace(/_/g, ' ')
      .replace(/^./, (c) => c.toUpperCase())
  );
}
export function analyticsArgumentValue(
  args: AnalyticsAggregationArgs | null | undefined,
  name: string,
): string | boolean | undefined {
  const value = (args as ArgumentRecord | null | undefined)?.[name];
  return value === null ? undefined : value;
}
/** Longest value an argument accepts, honouring limits that depend on a selected option (for example regex). */
export function analyticsArgumentMaxLength(
  argument: AnalyticsArgument,
  all: AnalyticsArgument[],
  args: AnalyticsAggregationArgs | null | undefined,
): number | undefined {
  for (const selector of all.filter((a) => a.options?.length)) {
    const chosen = analyticsArgumentValue(args, selector.name);
    const limit =
      typeof chosen === 'string'
        ? argument.maxLengthByOption?.[chosen]
        : undefined;
    if (limit !== undefined) return limit;
  }
  return argument.maxLength ?? undefined;
}
/** Sets or clears one argument; returns undefined once no argument remains so the column omits `aggregationArgs`. */
export function analyticsSetArgument(
  args: AnalyticsAggregationArgs | null | undefined,
  name: string,
  value: string | boolean | undefined,
): AnalyticsAggregationArgs | undefined {
  const next: ArgumentRecord = { ...(args as ArgumentRecord | undefined) };
  if (value === undefined || value === '' || value === false) delete next[name];
  else next[name] = value;
  return Object.keys(next).length
    ? (next as AnalyticsAggregationArgs)
    : undefined;
}
/** Arguments for a newly chosen aggregation: keeps the ones it also declares, adds required selector defaults, drops the rest. */
export function analyticsInitialArguments(
  choice: AnalyticsAggregationChoice | undefined,
  previous?: AnalyticsAggregationArgs | null,
): AnalyticsAggregationArgs | undefined {
  let args: AnalyticsAggregationArgs | undefined;
  for (const argument of choice?.arguments ?? []) {
    const kept = analyticsArgumentValue(previous, argument.name);
    const initial =
      kept ??
      (argument.options?.length && argument.required
        ? (argument.default ?? argument.options[0])
        : undefined);
    args = analyticsSetArgument(args, argument.name, initial);
  }
  return args;
}
/** Messages shown beside the argument inputs; the API still validates the request. */
export function analyticsArgumentErrors(
  args: AnalyticsAggregationArgs | null | undefined,
  choice: AnalyticsAggregationChoice | undefined,
): string[] {
  const list = choice?.arguments ?? [];
  const errors: string[] = [];
  const dates = list.filter((a) => a.dataType === 'date');
  const dateValues = dates.map((a) => analyticsArgumentValue(args, a.name));
  if (
    dates.length &&
    dates.every((a) => !a.required) &&
    dateValues.every((v) => !v)
  )
    errors.push('Enter a start, an end or both.');
  else if (
    dateValues.length === 2 &&
    typeof dateValues[0] === 'string' &&
    typeof dateValues[1] === 'string' &&
    new Date(dateValues[0]) >= new Date(dateValues[1])
  )
    errors.push('The start must be before the end.');
  for (const argument of list) {
    const value = analyticsArgumentValue(args, argument.name);
    if (argument.required && argument.dataType !== 'boolean' && !value)
      errors.push(`${analyticsArgumentLabel(argument)} is required.`);
    const limit = analyticsArgumentMaxLength(argument, list, args);
    if (
      typeof value === 'string' &&
      limit !== undefined &&
      value.length > limit
    )
      errors.push(
        `${analyticsArgumentLabel(argument)}: use at most ${limit} characters.`,
      );
  }
  return errors;
}
/** Output type of a column: the advertised aggregation output, else the legacy rule (counts are numbers). */
export function analyticsColumnOutputType(
  column: AnalyticsColumn,
  field: AnalyticsField | undefined,
): AnalyticsDataType {
  const option = field?.aggregationOptions?.find(
    (o) => o.key === column.aggregation,
  );
  if (option) return option.outputDataType;
  return ['count', 'distinct_count'].includes(column.aggregation)
    ? 'number'
    : (field?.dataType ?? 'number');
}
/** Default label for a typed aggregation, describing its arguments. Empty for legacy aggregations. */
export function analyticsDefaultColumnLabel(
  field: AnalyticsField | undefined,
  choice: AnalyticsAggregationChoice | undefined,
  args: AnalyticsAggregationArgs | null | undefined,
): string {
  if (!field || !choice || field.aggregations.includes(choice.key)) return '';
  const parts: string[] = [];
  const from = analyticsArgumentValue(args, 'from');
  const to = analyticsArgumentValue(args, 'to');
  if (typeof from === 'string' && from) parts.push(`from ${formatDate(from)}`);
  if (typeof to === 'string' && to) parts.push(`before ${formatDate(to)}`);
  const match = analyticsArgumentValue(args, 'match');
  const text = analyticsArgumentValue(args, 'value');
  if (typeof match === 'string' && typeof text === 'string' && text)
    parts.push(`${analyticsMatchLabels[match] ?? match} "${text}"`);
  return `${field.label}: ${choice.label}${parts.length ? ` (${parts.join(', ')})` : ''}`.slice(
    0,
    120,
  );
}
/** Operators for a result-filter output of this type, taken from any catalogue field of the same type (the API derives them from type alone). */
export function analyticsOperatorsForType(
  fields: AnalyticsField[],
  dataType: AnalyticsDataType,
): AnalyticsFilterOperator[] | undefined {
  return (
    fields.find(
      (field) =>
        field.filterable &&
        field.dataType === dataType &&
        field.filterOperators?.length,
    )?.filterOperators ?? undefined
  );
}
function filterFieldKeys(filter?: AnalyticsFilter | null): string[] {
  if (!filter) return [];
  return [
    ...(filter.field ? [filter.field] : []),
    ...(filter.conditions ?? []).flatMap(filterFieldKeys),
  ];
}
/** Whether "Ride date basis" matters: a field in the report depends on it, or the API does not say (older API). */
export function analyticsUsesRideDateBasis(
  definition: AnalyticsDefinition,
  fields: AnalyticsField[],
): boolean {
  if (
    !fields.some(
      (f) => f.usesRideDateBasis !== undefined && f.usesRideDateBasis !== null,
    )
  )
    return definition.dataset !== 'rewards';
  const formulaKeys = (key: string) => {
    const formula = definition.formulas.find(
      (f) => f.level === 'record' && f.key === key,
    );
    return formula
      ? [...formula.expression.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1])
      : [key];
  };
  const keys = [
    ...definition.columns.flatMap((c) => formulaKeys(c.field)),
    ...definition.groupings.map((g) => g.field),
    ...filterFieldKeys(definition.filter),
  ];
  return keys.some(
    (key) => fields.find((f) => f.key === key)?.usesRideDateBasis === true,
  );
}
/** Mirrors the API warning for an entity date basis so it can be shown before the report runs. */
export function analyticsPeriodFieldWarning(label: string): string {
  return `The period is applied to ${label}. Entities with no value for it are excluded, and activity is not limited to the period.`;
}

/** Definitions arrive from shared drafts; reject unsupported versions and unsafe container shapes before editing. */
export function isAnalyticsDefinition(
  value: unknown,
): value is AnalyticsDefinition {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  const object = (entry: unknown): entry is Record<string, unknown> =>
    !!entry && typeof entry === 'object' && !Array.isArray(entry);
  const date = (entry: unknown) =>
    entry === undefined ||
    entry === null ||
    (typeof entry === 'string' && Number.isFinite(Date.parse(entry)));
  const list = (key: string, valid: (entry: unknown) => boolean) =>
    Array.isArray(item[key]) && item[key].every(valid);
  return (
    item.schemaVersion === 1 &&
    ['drivers', 'riders', 'rides', 'promotions', 'rewards'].includes(
      String(item.dataset),
    ) &&
    ['entity', 'related', 'summary'].includes(String(item.grain)) &&
    object(item.period) &&
    ['today', 'week', 'month', 'all', 'custom'].includes(
      String(item.period.preset),
    ) &&
    date(item.period.from) &&
    date(item.period.to) &&
    (item.periodField === undefined ||
      item.periodField === null ||
      typeof item.periodField === 'string') &&
    typeof item.includeZeroActivity === 'boolean' &&
    ['outcome', 'request', 'completion', 'cancellation'].includes(
      String(item.rideDateBasis),
    ) &&
    list(
      'columns',
      (c) =>
        object(c) &&
        typeof c.key === 'string' &&
        typeof c.field === 'string' &&
        typeof c.aggregation === 'string' &&
        (c.aggregationArgs === undefined ||
          c.aggregationArgs === null ||
          object(c.aggregationArgs)),
    ) &&
    list(
      'groupings',
      (g) =>
        object(g) && typeof g.key === 'string' && typeof g.field === 'string',
    ) &&
    list(
      'formulas',
      (f) =>
        object(f) &&
        typeof f.key === 'string' &&
        typeof f.label === 'string' &&
        typeof f.expression === 'string' &&
        ['record', 'group'].includes(String(f.level)),
    ) &&
    list(
      'graphs',
      (g) =>
        object(g) &&
        typeof g.key === 'string' &&
        typeof g.title === 'string' &&
        ['line', 'bar', 'area'].includes(String(g.type)) &&
        ['full', 'half'].includes(String(g.width)),
    ) &&
    list('visibleColumns', (key) => typeof key === 'string') &&
    list(
      'sort',
      (s) =>
        object(s) &&
        typeof s.key === 'string' &&
        ['asc', 'desc'].includes(String(s.direction)),
    )
  );
}
