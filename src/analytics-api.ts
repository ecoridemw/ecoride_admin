import axios from 'axios';
import api from './api';

export type AnalyticsDatasetKey =
  'drivers' | 'riders' | 'rides' | 'promotions' | 'rewards';

export async function getPromotionPerformancePreset(
  promotionId: string,
  fromUtc?: string | null,
  toUtc?: string | null,
  signal?: AbortSignal,
): Promise<{
  title: string;
  definition: AnalyticsDefinition;
}> {
  return (
    await api.get<{
      title: string;
      definition: AnalyticsDefinition;
    }>('/admin/analytics/presets/promotion-performance', {
      params: {
        promotionId,
        fromUtc: fromUtc || undefined,
        toUtc: toUtc || undefined,
      },
      signal,
    })
  ).data;
}
export type AnalyticsGrain = 'entity' | 'related' | 'summary';
export type AnalyticsDataType = 'string' | 'number' | 'date' | 'boolean';
export type AnalyticsTimeUnit = 'hour' | 'day' | 'week' | 'month' | 'year';
export type AnalyticsPeriod = {
  preset: 'today' | 'week' | 'month' | 'all' | 'custom';
  from?: string | null;
  to?: string | null;
};
export type AnalyticsNormalization = {
  denominator?: string | null;
  timeUnit?: AnalyticsTimeUnit | null;
};
/** Arguments of a typed aggregation. Which ones apply is advertised by the catalogue. */
export type AnalyticsAggregationArgs = {
  from?: string | null;
  to?: string | null;
  match?: string | null;
  value?: string | null;
  caseSensitive?: boolean | null;
};
export type AnalyticsColumn = {
  key: string;
  field: string;
  aggregation: string;
  label?: string | null;
  normalize?: AnalyticsNormalization | null;
  aggregationArgs?: AnalyticsAggregationArgs | null;
};
export type AnalyticsGrouping = {
  key: string;
  field: string;
  bucket?: AnalyticsTimeUnit | null;
};
export type AnalyticsFormula = {
  key: string;
  label: string;
  expression: string;
  level: 'record' | 'group';
  normalize?: AnalyticsNormalization | null;
};
export type AnalyticsFilter = {
  logic?: 'and' | 'or' | null;
  conditions?: AnalyticsFilter[] | null;
  field?: string | null;
  operator?: string | null;
  value?: string | null;
  values?: string[] | null;
  caseSensitive?: boolean | null;
};
export type AnalyticsGraph = {
  key: string;
  title: string;
  type: 'line' | 'bar' | 'area';
  width: 'full' | 'half';
  period?: AnalyticsPeriod | null;
  groupings?: AnalyticsGrouping[] | null;
  columns?: AnalyticsColumn[] | null;
  formulas?: AnalyticsFormula[] | null;
  useReportResultFilter?: boolean;
  resultFilter?: AnalyticsFilter | null;
};
export type AnalyticsDefinition = {
  schemaVersion: 1;
  dataset: AnalyticsDatasetKey;
  grain: AnalyticsGrain;
  relatedSource?: string | null;
  period: AnalyticsPeriod;
  rideDateBasis: 'outcome' | 'request' | 'completion' | 'cancellation';
  /** Date field the period applies to. Absent or `activity_at` keeps the original behaviour. */
  periodField?: string | null;
  includeZeroActivity: boolean;
  columns: AnalyticsColumn[];
  groupings: AnalyticsGrouping[];
  filter?: AnalyticsFilter | null;
  resultFilter?: AnalyticsFilter | null;
  formulas: AnalyticsFormula[];
  visibleColumns: string[];
  sort: Array<{ key: string; direction: 'asc' | 'desc' }>;
  graphs: AnalyticsGraph[];
};
export type AnalyticsField = {
  key: string;
  label: string;
  dataType: AnalyticsDataType;
  unit: string;
  source: string;
  temporalMeaning: string;
  identity: boolean;
  filterable: boolean;
  groupable: boolean;
  aggregations: string[];
  grains: AnalyticsGrain[];
  relatedSources?: string[] | null;
  /** Complete advertised set, legacy and typed. Absent on an API without typed aggregations. */
  aggregationOptions?: AnalyticsAggregationOption[] | null;
  filterOperators?: AnalyticsFilterOperator[] | null;
  usesRideDateBasis?: boolean | null;
};
/** One argument of an aggregation or filter operator. `name` is the JSON property to send. */
export type AnalyticsArgument = {
  name: string;
  dataType: string;
  required: boolean;
  description: string;
  maxLength?: number | null;
  maxLengthByOption?: Record<string, number> | null;
  options?: string[] | null;
  default?: string | null;
  minItems?: number | null;
  maxItems?: number | null;
};
export type AnalyticsAggregationOption = {
  key: string;
  label: string;
  description: string;
  outputDataType: AnalyticsDataType;
  outputUnit?: string | null;
  arguments: AnalyticsArgument[];
};
export type AnalyticsFilterOperator = {
  key: string;
  label: string;
  description: string;
  arguments: AnalyticsArgument[];
};
export type AnalyticsDataset = {
  key: AnalyticsDatasetKey;
  label: string;
  description: string;
  relatedSources: string[];
  fields: AnalyticsField[];
  /** Date fields the period can be applied to. Absent on an API without the date basis. */
  periodFields?: string[] | null;
};
export type AnalyticsLimits = {
  maxExportRows: number;
  concurrentExports: number;
  exportTimeoutMinutes: number;
  queryTimeoutSeconds: number;
  maxGraphs: number;
  maxGraphPoints: number;
  maxExportAttempts: number;
};
export type AnalyticsCatalogue = {
  schemaVersion: number;
  datasets: AnalyticsDataset[];
  timeBuckets: AnalyticsTimeUnit[];
  timeZone: string;
  limits: AnalyticsLimits;
};
export type AnalyticsResultColumn = {
  key: string;
  label: string;
  dataType: AnalyticsDataType;
  unit: string;
  identity: boolean;
  nullReason?: string | null;
};
export type AnalyticsRow = Record<string, string | number | boolean | null>;
export type AnalyticsEffectivePeriod = {
  from?: string | null;
  to?: string | null;
  timeZone: string;
};
export type AnalyticsQueryResult = {
  columns: AnalyticsResultColumn[];
  rows: AnalyticsRow[];
  total: number;
  page: number;
  pageSize: number;
  period: AnalyticsEffectivePeriod;
  generatedAt: string;
  warnings: string[];
};
export type AnalyticsExport = {
  id: string;
  draftId: string;
  revision: number;
  title: string;
  format: 'csv' | 'xlsx';
  status: 'queued' | 'running' | 'ready' | 'failed' | 'expired';
  rowsWritten: number;
  totalRows?: number | null;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  snapshotAt?: string | null;
  persistenceMode: 'expiring' | 'permanent';
  effectiveExpiresAt?: string | null;
  expiredAt?: string | null;
  error?: string | null;
  period: AnalyticsEffectivePeriod;
  graphKey?: string | null;
  warnings?: string[] | null;
};
export type AnalyticsExportsPage = {
  items: AnalyticsExport[];
  total: number;
  page: number;
  pageSize: number;
};

export async function getAnalyticsCatalogue(
  signal?: AbortSignal,
): Promise<AnalyticsCatalogue> {
  return (
    await api.get<AnalyticsCatalogue>('/admin/analytics/catalogue', { signal })
  ).data;
}
export async function queryAnalytics(
  draftId: string,
  revision: number,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<AnalyticsQueryResult> {
  return (
    await api.post<AnalyticsQueryResult>(
      '/admin/analytics/query',
      { draftId, revision, page, pageSize },
      { signal },
    )
  ).data;
}
export async function queryAnalyticsGraph(
  draftId: string,
  revision: number,
  graphKey: string,
  signal?: AbortSignal,
): Promise<AnalyticsQueryResult> {
  return (
    await api.post<AnalyticsQueryResult>(
      '/admin/analytics/graphs/query',
      { draftId, revision, graphKey },
      { signal },
    )
  ).data;
}
export async function queueAnalyticsExport(request: {
  requestId: string;
  draftId: string;
  revision: number;
  format: 'csv' | 'xlsx';
  graphKey?: string;
}): Promise<AnalyticsExport> {
  return (await api.post<AnalyticsExport>('/admin/analytics/exports', request))
    .data;
}
export async function getAnalyticsExports(
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<AnalyticsExportsPage> {
  return (
    await api.get<AnalyticsExportsPage>('/admin/analytics/exports', {
      params: { page, pageSize },
      signal,
    })
  ).data;
}
export async function downloadAnalyticsExport(id: string): Promise<void> {
  const response = await api.get<Blob>(
    `/admin/analytics/exports/${encodeURIComponent(id)}/download`,
    { responseType: 'blob' },
  );
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = url;
  const contentType = response.headers['content-type'];
  anchor.download = `analytics-${id}.${typeof contentType === 'string' && contentType.includes('spreadsheetml') ? 'xlsx' : 'csv'}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function analyticsError(error: unknown): string {
  if (axios.isAxiosError<{ error?: unknown }>(error)) {
    const value = error.response?.data?.error;
    if (typeof value === 'string' && value.length <= 1000) return value;
    if (error.response?.status === 410)
      return 'This export has expired. Generate it again to create a new file.';
    if (error.response?.status === 403)
      return 'Your access has changed. An active platform administrator is required.';
  }
  return 'Analytics could not be loaded. Your report settings have been kept; please try again.';
}
