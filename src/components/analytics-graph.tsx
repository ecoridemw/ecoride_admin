import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  analyticsError,
  queryAnalyticsGraph,
  type AnalyticsDefinition,
  type AnalyticsGraph as GraphDefinition,
  type AnalyticsRow,
} from '../analytics-api';
import {
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../utils/admin-query';
import {
  analyticsCell,
  analyticsScope,
} from '../utils/analytics';
import { formatDate } from '../utils/formatters';
import { StandardColumnTable } from './standard-column-table';

export type AnalyticsExecution = {
  draftId: string;
  revision: number;
  generation: number;
};

export function AnalyticsGraphView({
  definition,
  graph,
  execution,
  disabled,
  onEdit,
  onRemove,
  onExport,
}: {
  definition: AnalyticsDefinition;
  graph: GraphDefinition;
  execution: AnalyticsExecution;
  disabled: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onExport: (format: 'csv' | 'xlsx') => void;
}) {
  const id = useId();
  const [showTable, setShowTable] = useState(false);
  const query = useQuery({
    queryKey: adminQueryKeys.analytics.graph(
      execution,
      graph.key,
    ),
    queryFn: ({ signal }) =>
      queryAnalyticsGraph(
        execution.draftId,
        execution.revision,
        graph.key,
        signal,
      ),
    refetchOnWindowFocus: false,
    retry: shouldRetryAdminQuery,
  });
  const groupings = graph.groupings ?? definition.groupings;
  const groups = new Set(
    groupings.map((group) => group.key),
  );
  const columns = query.data?.columns ?? [];
  const measures = columns.filter(
    (column) => !groups.has(column.key),
  );
  const rows = query.data?.rows ?? [];
  const data = rows.map((row) => ({
    ...row,
    _label: columns
      .filter((column) => groups.has(column.key))
      .map((column) =>
        analyticsCell(row[column.key], column),
      )
      .join(' · '),
  }));
  const colours = [
    'var(--chart-primary)',
    'var(--chart-secondary)',
    'hsl(var(--foreground))',
  ];
  const scope = query.data
    ? analyticsScope(query.data.period)
    : 'Period and fields from the saved report definition.';
  return (
    <section
      className={`min-w-0 space-y-3 rounded-md border border-border p-4 ${graph.width === 'full' ? 'lg:col-span-2' : ''}`}
      aria-labelledby={id}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3
            id={id}
            className="break-words text-sm font-semibold"
          >
            {graph.title || 'Untitled graph'}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {scope}
          </p>
          {query.data && (
            <p className="text-xs text-muted-foreground">
              {query.data.total.toLocaleString()} groups ·{' '}
              {measures[0]?.unit || 'Unitless'} · Generated{' '}
              {formatDate(query.data.generatedAt)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary"
            disabled={disabled}
            onClick={onEdit}
          >
            Edit
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={disabled}
            onClick={onRemove}
          >
            Remove
          </button>
        </div>
      </div>
      {query.isPending ? (
        <p
          role="status"
          className="p-6 text-xs text-muted-foreground"
        >
          Generating graph…
        </p>
      ) : query.isError ? (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          {analyticsError(query.error)}{' '}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void query.refetch()}
          >
            Retry
          </button>
        </p>
      ) : !rows.length ? (
        <p className="rounded-md border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
          No matching graph data. Adjust this graph’s period
          or groupings.
        </p>
      ) : (
        <>
          {!!query.data.warnings.length && (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {query.data.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
          <div
            className="h-72 w-full"
            role="img"
            aria-label={`${graph.title}. ${measures.map((column) => `${column.label}, ${column.unit || 'unitless'}`).join('; ')}. Use the data table below for exact values.`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <ComposedChart
                data={data}
                margin={{
                  top: 12,
                  right: 12,
                  bottom: 8,
                  left: 4,
                }}
                accessibilityLayer
              >
                <CartesianGrid
                  stroke="var(--admin-chart-grid)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="_label"
                  tickLine={false}
                  axisLine={false}
                  tick={{
                    fill: 'hsl(var(--muted-foreground))',
                    fontSize: 11,
                  }}
                  minTickGap={24}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{
                    fill: 'hsl(var(--muted-foreground))',
                    fontSize: 11,
                  }}
                  width={70}
                  domain={[
                    (minimum: number) =>
                      Math.min(0, minimum),
                    (maximum: number) =>
                      Math.max(0, maximum),
                  ]}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    color: 'hsl(var(--foreground))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: 6,
                  }}
                />
                <Legend />
                {measures.map((column, index) =>
                  graph.type === 'bar' ? (
                    <Bar
                      key={column.key}
                      dataKey={column.key}
                      name={column.label}
                      fill={colours[index % colours.length]}
                      isAnimationActive={false}
                    />
                  ) : graph.type === 'area' ? (
                    <Area
                      key={column.key}
                      type="linear"
                      dataKey={column.key}
                      name={column.label}
                      stroke={
                        colours[index % colours.length]
                      }
                      fill={colours[index % colours.length]}
                      fillOpacity={0.12}
                      strokeDasharray={
                        index >= 2 ? '4 3' : undefined
                      }
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ) : (
                    <Line
                      key={column.key}
                      type="linear"
                      dataKey={column.key}
                      name={column.label}
                      stroke={
                        colours[index % colours.length]
                      }
                      strokeWidth={2}
                      strokeDasharray={
                        index >= 2 ? '4 3' : undefined
                      }
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  ),
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary"
              aria-expanded={showTable}
              onClick={() =>
                setShowTable((current) => !current)
              }
            >
              {showTable
                ? 'Hide graph data'
                : 'Show graph data table'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={disabled}
              onClick={() => onExport('csv')}
            >
              Export graph CSV
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={disabled}
              onClick={() => onExport('xlsx')}
            >
              Export graph XLSX
            </button>
          </div>
          {showTable && (
            <StandardColumnTable<AnalyticsRow>
              columns={columns.map((column) => ({
                key: column.key,
                label: `${column.label}${column.unit ? ` (${column.unit})` : ''}`,
                sortable: false,
                render: (row) => (
                  <span
                    title={
                      row[column.key] == null
                        ? (column.nullReason ?? undefined)
                        : undefined
                    }
                  >
                    {analyticsCell(row[column.key], column)}
                  </span>
                ),
              }))}
              rows={rows}
              visibleKeys={columns.map(
                (column) => column.key,
              )}
              rowKey={(row, index) =>
                String(row._row_key ?? index)
              }
              sortMode="none"
              className="w-full min-w-[480px] text-sm"
            />
          )}
        </>
      )}
    </section>
  );
}
