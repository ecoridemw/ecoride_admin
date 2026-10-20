import type {
  AnalyticsCatalogue,
  AnalyticsColumn,
  AnalyticsDatasetKey,
  AnalyticsDefinition,
  AnalyticsEffectivePeriod,
  AnalyticsField,
  AnalyticsPeriod,
  AnalyticsResultColumn,
} from '../analytics-api';
import { createRequestId } from './request-id';
import {
  dateInBusinessTimezone,
  addDays,
} from './corporate-reporting';
import { formatDate } from './formatters';
import {
  getAdminPeriodBounds,
  type AdminPeriodSelection,
} from './admin-periods';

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
    rewards: [
      'name',
      'awards',
      'awarded_mwk',
      'credited_mwk',
      'consumed_mwk',
    ],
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
    from: period.from
      ? dateInBusinessTimezone(new Date(period.from))
      : '',
    to: period.to
      ? addDays(
          dateInBusinessTimezone(new Date(period.to)),
          -1,
        )
      : '',
  };
}
export function analyticsPeriodFromSelection(
  selection: AdminPeriodSelection,
): AnalyticsPeriod {
  if (selection.preset !== 'custom')
    return { preset: selection.preset };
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
export function analyticsScope(
  period: AnalyticsEffectivePeriod,
): string {
  return `${period.from ? formatDate(period.from) : 'All time'} – ${period.to ? `${formatDate(period.to)} (exclusive)` : 'No end'} · Malawi time`;
}
export function analyticsCell(
  value: string | number | boolean | null | undefined,
  column: AnalyticsResultColumn,
): string {
  if (value === null || value === undefined)
    return 'Unavailable';
  if (column.dataType === 'date')
    return typeof value === 'string'
      ? formatDate(value)
      : 'Unavailable';
  if (typeof value === 'number')
    return value.toLocaleString('en-GB', {
      maximumFractionDigits:
        column.unit === 'ride' ||
        column.unit === 'entity' ||
        column.unit === 'record'
          ? 0
          : 2,
    });
  if (typeof value === 'boolean')
    return value ? 'Yes' : 'No';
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
            field.relatedSources.includes(
              definition.relatedSource ?? '',
            )),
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
  const keys = analyticsOutputKeys(definition).map(
    (c) => c.key,
  );
  return definition.visibleColumns.length
    ? definition.visibleColumns.filter((key) =>
        keys.includes(key),
      )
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

/** Definitions arrive from shared drafts; reject unsupported versions and unsafe container shapes before editing. */
export function isAnalyticsDefinition(
  value: unknown,
): value is AnalyticsDefinition {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  const object = (
    entry: unknown,
  ): entry is Record<string, unknown> =>
    !!entry &&
    typeof entry === 'object' &&
    !Array.isArray(entry);
  const date = (entry: unknown) =>
    entry === undefined ||
    entry === null ||
    (typeof entry === 'string' &&
      Number.isFinite(Date.parse(entry)));
  const list = (
    key: string,
    valid: (entry: unknown) => boolean,
  ) => Array.isArray(item[key]) && item[key].every(valid);
  return (
    item.schemaVersion === 1 &&
    [
      'drivers',
      'riders',
      'rides',
      'promotions',
      'rewards',
    ].includes(String(item.dataset)) &&
    ['entity', 'related', 'summary'].includes(
      String(item.grain),
    ) &&
    object(item.period) &&
    ['today', 'week', 'month', 'all', 'custom'].includes(
      String(item.period.preset),
    ) &&
    date(item.period.from) &&
    date(item.period.to) &&
    typeof item.includeZeroActivity === 'boolean' &&
    [
      'outcome',
      'request',
      'completion',
      'cancellation',
    ].includes(String(item.rideDateBasis)) &&
    list(
      'columns',
      (c) =>
        object(c) &&
        typeof c.key === 'string' &&
        typeof c.field === 'string' &&
        typeof c.aggregation === 'string',
    ) &&
    list(
      'groupings',
      (g) =>
        object(g) &&
        typeof g.key === 'string' &&
        typeof g.field === 'string',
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
    list(
      'visibleColumns',
      (key) => typeof key === 'string',
    ) &&
    list(
      'sort',
      (s) =>
        object(s) &&
        typeof s.key === 'string' &&
        ['asc', 'desc'].includes(String(s.direction)),
    )
  );
}
