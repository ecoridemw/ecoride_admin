import { useEffect, useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getServerLoad } from '../../api';
import { BorderedPageSection } from '../../components/bordered-page-section';
import { ClickableSelectorTab } from '../../components/clickable-selector-tabs';
import {
  DataPagination,
  TableSurface,
} from '../../components/data-page-primitives';
import { DataState } from '../../components/data-state';
import { InlineNotice } from '../../components/inline-notice';
import { StandardColumnTable } from '../../components/standard-column-table';
import { StatusPill, type StatusPillTone } from '../../components/status-pill';
import type {
  ServerLoad,
  ServerLoadMetric,
  ServerLoadPoint,
  ServerLoadRange,
} from '../../types';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import {
  axisTicks,
  describeDay,
  describeOutage,
  describeServerNow,
  emptyAreas,
  emptyReason,
  formatClock,
  formatDate,
  formatDay,
  lastOf,
  SERVER_LOAD_METRICS,
  serverLoadFreshness,
  serverLoadLevelLabel,
  summarizeMetric,
  timeTicks,
  type ServerLoadArea,
  type ServerLoadFreshness,
  type ServerLoadLevel,
} from './server-load';

const RANGES: { value: ServerLoadRange; label: string }[] = [
  { value: 'hour', label: 'Last hour' },
  { value: 'day', label: 'Last day' },
  { value: 'week', label: 'Last week' },
];
const BUCKETS: Record<ServerLoadRange, string> = {
  hour: 'one minute',
  day: '5 minutes',
  week: 'one hour',
};
const SECTIONS: { title: string; metrics: ServerLoadMetric[] }[] = [
  {
    title: 'Memory, Disk and Processor',
    metrics: ['memory', 'swap', 'disk', 'processor'],
  },
  { title: 'Database', metrics: ['connections', 'opening'] },
  {
    title: 'Requests and Phones',
    metrics: ['requests', 'slow', 'errors', 'phones'],
  },
];
const TABLE_METRICS = SECTIONS.flatMap((section) => section.metrics);
const LEVEL_TONES: Record<ServerLoadLevel, StatusPillTone> = {
  none: 'neutral',
  unknown: 'neutral',
  fine: 'success',
  high: 'warning',
  critical: 'danger',
};
const LISTED_OUTAGES = 5;
const AXIS_TEXT = { fill: 'hsl(var(--muted-foreground))', fontSize: 11 };
const LIMIT_COLOURS = {
  critical: 'var(--status-danger-fg)',
  high: 'var(--status-warning-fg)',
};

/** The time of the browser, so that old figures age while no answer comes. */
function useBrowserNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 15_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return now;
}

/** The System Configs "Server Load" tab: how busy our server and database are. */
export function ServerLoadSection() {
  const queryClient = useQueryClient();
  const [range, setRange] = useState<ServerLoadRange>('hour');
  const browserNow = useBrowserNow();
  const { data, error, isError, refetch } = useQuery({
    queryKey: adminQueryKeys.configs.serverLoad(range),
    queryFn: ({ signal }) => getServerLoad(range, signal),
    refetchInterval: adminPollingTiers.standard,
    refetchIntervalInBackground: false,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
  });

  // The line at the top and the levels are the same in all ranges, so they use
  // the newest answer that we have, also while another range loads.
  const newest = RANGES.map(({ value }) =>
    queryClient.getQueryState<ServerLoad>(
      adminQueryKeys.configs.serverLoad(value),
    ),
  ).reduce((best, entry) =>
    entry?.data && entry.dataUpdatedAt > (best?.data ? best.dataUpdatedAt : 0)
      ? entry
      : best,
  );
  const load = newest?.data;
  // Also when the request for another period was the one that failed.
  const isFailed =
    isError ||
    RANGES.some(({ value }) => {
      const state = queryClient.getQueryState(
        adminQueryKeys.configs.serverLoad(value),
      );
      return (state?.errorUpdatedAt ?? 0) > (newest?.dataUpdatedAt ?? 0);
    });

  if (isError && isAxiosError(error) && error.response?.status === 404)
    return (
      <DataState
        kind="empty"
        title="This tab needs a newer version of our API"
        description="The figures show here after we have updated the API. The other tabs work as before."
      />
    );
  if (!load)
    return isError ? (
      <DataState
        kind="error"
        message="Could not load the server load. If other pages fail too, our server may be down."
        onRetry={() => void refetch()}
      />
    ) : (
      <DataState
        kind="loading"
        label="Loading server load"
      />
    );

  const freshness = serverLoadFreshness(load, {
    fetchedAt: newest.dataUpdatedAt,
    // The clock ticks every 15 seconds, so an answer can be newer than it.
    browserNow: Math.max(browserNow, newest.dataUpdatedAt),
    failed: isFailed,
  });
  const failure = isFailed ? (
    <InlineNotice
      tone="warning"
      action={{ label: 'Try again', onClick: () => void refetch() }}
    >
      {load.lastMeasuredAt
        ? `Could not load new figures. The last ones are from ${formatClock(Date.parse(load.lastMeasuredAt))}, ${freshness.ageMinutes === 1 ? '1 minute' : `${freshness.ageMinutes} minutes`} ago.`
        : 'Could not load new figures.'}
    </InlineNotice>
  ) : null;

  if (load.state === 'none' || !load.lastMeasuredAt)
    return (
      <div className="space-y-4">
        {failure}
        {load.historyAvailable ? (
          <DataState
            kind="empty"
            title="No measurements yet"
            description="We measure once a minute. The first figures show here a few minutes after the measuring starts."
          />
        ) : (
          <DataState
            kind="empty"
            title="The figures are not known"
            description="Our store of figures does not answer, so we cannot say how busy our server is."
          />
        )}
      </div>
    );

  const now = describeServerNow(load, freshness);
  const measuredAt = Date.parse(load.lastMeasuredAt);
  return (
    <div className="space-y-4">
      <BorderedPageSection
        dividers="none"
        padding="none"
        title="Is Our Server All Right Now?"
        contentClassName="space-y-2"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <StatusPill tone={LEVEL_TONES[now.level]}>
            Now: {serverLoadLevelLabel(now.level)}
          </StatusPill>
          <p className="min-w-0 text-sm text-foreground max-sm:text-xs">
            {now.text}
          </p>
        </div>
        {failure}
        {!load.historyAvailable && (
          <InlineNotice tone="warning">
            Our store of figures does not answer. We show only what our API
            still remembers, so older figures and outages are not known.
          </InlineNotice>
        )}
      </BorderedPageSection>

      <BorderedPageSection contentClassName="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <ClickableSelectorTab<ServerLoadRange>
          ariaLabel="Period"
          items={RANGES}
          activeValue={range}
          onChange={setRange}
        />
        <p className="text-xs text-muted-foreground">
          Each point is the worst value of {BUCKETS[range]}. Last measured{' '}
          <span className="whitespace-nowrap">
            {formatDate(measuredAt)} {formatClock(measuredAt)}
          </span>
          .
        </p>
      </BorderedPageSection>

      {data ? (
        <RangeFigures
          key={range}
          load={data}
          newest={load}
          freshness={freshness}
        />
      ) : isError ? (
        <DataState
          kind="error"
          message="Could not load the figures of this period."
          onRetry={() => void refetch()}
        />
      ) : (
        <DataState
          kind="loading"
          label="Loading server load"
        />
      )}
    </div>
  );
}

function RangeFigures({
  load,
  newest,
  freshness,
}: {
  load: ServerLoad;
  newest: ServerLoad;
  freshness: ServerLoadFreshness;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <>
      {load.range === 'week' ? (
        <OutageDays load={load} />
      ) : (
        <OutageList load={load} />
      )}
      {SECTIONS.map((section) => (
        <BorderedPageSection
          key={section.title}
          title={section.title}
          contentClassName="grid grid-cols-1 gap-x-10 gap-y-6 pt-2 lg:grid-cols-2"
        >
          {section.metrics.map((metric) => (
            <MetricChart
              key={metric}
              metric={metric}
              load={load}
              newest={newest}
              freshness={freshness}
            />
          ))}
        </BorderedPageSection>
      ))}
      <BorderedPageSection contentClassName="space-y-3">
        <button
          type="button"
          className="btn-secondary"
          aria-expanded={showTable}
          onClick={() => setShowTable((shown) => !shown)}
        >
          {showTable ? 'Hide the figures' : 'Show the figures as a table'}
        </button>
        {showTable && <FiguresTable load={load} />}
      </BorderedPageSection>
    </>
  );
}

function OutageDays({ load }: { load: ServerLoad }) {
  if (!load.days.length) return null;
  return (
    <BorderedPageSection title="Days With Outages">
      <ul className="grid grid-cols-1 text-xs sm:grid-cols-7 sm:divide-x sm:divide-border">
        {load.days.map((day) => {
          const { tone, text } = describeDay(day, load.historyAvailable);
          return (
            <li
              key={day.at}
              className="flex items-center justify-between gap-2 py-2 max-sm:border-b max-sm:border-border sm:flex-col sm:items-start sm:justify-start sm:px-3 sm:first:pl-0"
            >
              <span className="font-medium text-foreground">
                {formatDay(Date.parse(day.at))}
              </span>
              <StatusPill tone={tone}>{text}</StatusPill>
            </li>
          );
        })}
      </ul>
    </BorderedPageSection>
  );
}

function OutageList({ load }: { load: ServerLoad }) {
  const [showAll, setShowAll] = useState(false);
  if (!load.outages.length) return null;
  const listed = showAll ? load.outages : load.outages.slice(-LISTED_OUTAGES);
  const total = Math.max(load.outageCount, load.outages.length);
  return (
    <BorderedPageSection title="Outages">
      <ul className="divide-y divide-border text-xs">
        {listed.map((outage) => {
          const { when, text } = describeOutage(outage, load);
          return (
            <li
              key={outage.at}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
            >
              <span className="font-medium tabular-nums text-foreground">
                {when}
              </span>
              <span className="min-w-0 text-muted-foreground">{text}</span>
            </li>
          );
        })}
      </ul>
      {total > listed.length && (
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <p className="text-xs text-muted-foreground">
            The newest {listed.length} of {total} outages.
          </p>
          {!showAll && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowAll(true)}
            >
              Show more outages
            </button>
          )}
        </div>
      )}
    </BorderedPageSection>
  );
}

const AREA_LABELS: Record<ServerLoadArea['reason'], string> = {
  gap: 'Not measured',
  lost: 'Not known',
  outage: 'Could not connect',
};
const areaFill = (reason: ServerLoadArea['reason']) =>
  reason === 'outage' ? 'var(--status-danger-fg)' : 'hsl(var(--muted))';
const areaOpacity = (reason: ServerLoadArea['reason']) =>
  reason === 'outage' ? 0.25 : 1;

type ChartPoint = {
  at: number;
  value: number | null;
  failedAt: number | null;
  /** No figure on either side, so a line alone would not show it. */
  alone: boolean;
  source: ServerLoadPoint;
};

function MetricChart({
  metric,
  load,
  newest,
  freshness,
}: {
  metric: ServerLoadMetric;
  load: ServerLoad;
  newest: ServerLoad;
  freshness: ServerLoadFreshness;
}) {
  const titleId = useId();
  const view = SERVER_LOAD_METRICS[metric];
  const summary = summarizeMetric(metric, load, newest, freshness);
  const step = load.bucketMinutes * 60_000;
  const unit = view.axisUnit ?? 1;
  const from = Date.parse(load.from);
  const last = lastOf(load.points);
  const to = last ? Date.parse(last.at) + step : Date.parse(load.now);

  const chartPoints: ChartPoint[] = load.points.map((point, index) => {
    const value = point[metric];
    return {
      at: Date.parse(point.at),
      value: value === null ? null : value / unit,
      failedAt:
        metric === 'opening' && (point.failed ?? 0) > 0 ? (value ?? 0) : null,
      alone:
        value !== null &&
        (load.points[index - 1]?.[metric] ?? null) === null &&
        (load.points[index + 1]?.[metric] ?? null) === null,
      source: point,
    };
  });
  const scale = axisTicks(
    Math.max(
      view.top(load) / unit,
      ...chartPoints.map((point) => point.value ?? 0),
    ),
  );
  const top = scale[scale.length - 1];
  const limits = load.limits[metric];
  const shownLimit = limits
    ? (['critical', 'high'] as const).find(
        (level) => limits[level] / unit <= top,
      )
    : undefined;
  const areas = emptyAreas(metric, load);
  const reasons = [...new Set(areas.map((area) => area.reason))];
  const hasFailures = chartPoints.some((point) => point.failedAt !== null);

  return (
    <section
      className="flex min-w-0 flex-col gap-1"
      aria-labelledby={titleId}
    >
      <div className="flex min-h-[26px] items-start justify-between gap-2">
        <h4
          id={titleId}
          className="text-xs font-medium text-foreground"
        >
          {view.title}
        </h4>
        {summary.level !== 'none' && (
          <StatusPill
            tone={LEVEL_TONES[summary.level]}
            className="shrink-0"
          >
            {serverLoadLevelLabel(summary.level)}
          </StatusPill>
        )}
      </div>
      <p className="text-lg font-semibold leading-6 text-foreground">
        {summary.value ?? '—'}{' '}
        {summary.size && (
          <span className="text-xs font-normal text-muted-foreground">
            {summary.size}
          </span>
        )}
      </p>
      <p className="text-xs text-muted-foreground">
        {summary.text}
        {summary.peak && (
          <span className="text-foreground"> {summary.peak}</span>
        )}
      </p>
      <div
        className="mt-auto h-44 w-full pt-2"
        role="img"
        aria-label={`${view.title}, chart. The table at the end of the page has the figures.`}
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
        >
          <ComposedChart
            data={chartPoints}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            accessibilityLayer
          >
            <CartesianGrid
              stroke="var(--admin-chart-grid)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="at"
              type="number"
              scale="time"
              domain={[from, to]}
              ticks={timeTicks(load.range, from, to)}
              interval="equidistantPreserveStart"
              minTickGap={12}
              tickFormatter={load.range === 'week' ? formatDay : formatClock}
              tickLine={false}
              axisLine={false}
              tick={AXIS_TEXT}
            />
            <YAxis
              width={44}
              domain={[0, top]}
              ticks={scale}
              interval={0}
              tickFormatter={(value: number) => value.toLocaleString('en-GB')}
              tickLine={false}
              axisLine={false}
              tick={AXIS_TEXT}
            />
            {areas.map((area) => (
              <ReferenceArea
                key={area.from}
                x1={area.from}
                x2={area.to}
                fill={areaFill(area.reason)}
                fillOpacity={areaOpacity(area.reason)}
              />
            ))}
            {limits && shownLimit && (
              <ReferenceLine
                y={limits[shownLimit] / unit}
                stroke={LIMIT_COLOURS[shownLimit]}
                strokeWidth={2}
                strokeDasharray="4 4"
                // Whole pixels, so that the line looks the same in every chart.
                shapeRendering="crispEdges"
              />
            )}
            <Tooltip
              isAnimationActive={false}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as ChartPoint | undefined;
                return active && point ? (
                  <ChartTooltip
                    metric={metric}
                    load={load}
                    point={point.source}
                  />
                ) : null;
              }}
            />
            {view.chart === 'bar' ? (
              <Bar
                dataKey="value"
                fill="var(--chart-primary)"
                barSize={load.range === 'hour' ? 4 : 2}
                isAnimationActive={false}
              />
            ) : (
              <Line
                type="linear"
                dataKey="value"
                stroke="var(--chart-primary)"
                strokeWidth={load.range === 'day' ? 1.5 : 2}
                dot={({ cx, cy, index, payload }) =>
                  payload?.alone && cx != null && cy != null ? (
                    <circle
                      key={index}
                      cx={cx}
                      cy={cy}
                      r={2}
                      fill="var(--chart-primary)"
                    />
                  ) : (
                    <g key={index} />
                  )
                }
                activeDot={{ r: 5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            )}
            {hasFailures && (
              <Scatter
                dataKey="failedAt"
                fill="var(--status-danger-fg)"
                stroke="hsl(var(--card))"
                strokeWidth={2}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="flex min-h-4 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {limits && shownLimit && (
          <span className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              width="20"
              height="2"
            >
              <line
                x2="20"
                y1="1"
                y2="1"
                stroke={LIMIT_COLOURS[shownLimit]}
                strokeWidth="2"
                strokeDasharray="4 4"
              />
            </svg>
            {serverLoadLevelLabel(shownLimit)} {view.limit(limits[shownLimit])}
          </span>
        )}
        {hasFailures && (
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{ background: 'var(--status-danger-fg)' }}
            />
            Connections failed
          </span>
        )}
        {reasons.map((reason) => (
          <span
            key={reason}
            className="flex items-center gap-2"
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 border border-border"
            >
              <span
                className="block h-full w-full"
                style={{
                  background: areaFill(reason),
                  opacity: areaOpacity(reason),
                }}
              />
            </span>
            {AREA_LABELS[reason]}
          </span>
        ))}
      </p>
    </section>
  );
}

function pointTime(load: ServerLoad, point: ServerLoadPoint): string {
  const at = Date.parse(point.at);
  return load.range === 'hour'
    ? formatClock(at)
    : `${formatDay(at)} ${formatClock(at)}`;
}

/** The figure of one point, with the failed connections beside the opening time. */
function pointFigure(metric: ServerLoadMetric, point: ServerLoadPoint): string {
  const value = point[metric];
  const failed = point.failed ?? 0;
  if (value === null) return AREA_LABELS[emptyReason(metric, point)];
  const figure = SERVER_LOAD_METRICS[metric].format(value);
  return metric === 'opening' && failed > 0
    ? `${figure}, ${failed} failed`
    : figure;
}

function ChartTooltip({
  metric,
  load,
  point,
}: {
  metric: ServerLoadMetric;
  load: ServerLoad;
  point: ServerLoadPoint;
}) {
  const end = Date.parse(point.at) + load.bucketMinutes * 60_000;
  const partial = point[metric] !== null && point.missingMinutes > 0;
  return (
    <div className="rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground">
      {pointTime(load, point)}
      {load.range === 'hour' ? '' : `–${formatClock(end)}`} ·{' '}
      {pointFigure(metric, point)}
      {partial && ` · ${point.missingMinutes} min not measured`}
    </div>
  );
}

function FiguresTable({ load }: { load: ServerLoad }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const totalPages = Math.max(1, Math.ceil(load.points.length / pageSize));
  const current = Math.min(page, totalPages);
  const rows = [...load.points]
    .reverse()
    .slice((current - 1) * pageSize, current * pageSize);
  return (
    <>
      <TableSurface>
        <StandardColumnTable<ServerLoadPoint>
          columns={[
            {
              key: 'at',
              label: 'Time',
              sortable: false,
              render: (row) => pointTime(load, row),
            },
            ...TABLE_METRICS.map((metric) => ({
              key: metric,
              label: SERVER_LOAD_METRICS[metric].short,
              sortable: false,
              render: (row: ServerLoadPoint) => pointFigure(metric, row),
            })),
          ]}
          rows={rows}
          visibleKeys={['at', ...TABLE_METRICS]}
          rowKey={(row) => row.at}
          sortMode="none"
          className="w-full min-w-[1080px] text-xs"
        />
      </TableSurface>
      <DataPagination
        page={current}
        pageSize={pageSize}
        totalCount={load.points.length}
        totalPages={totalPages}
        onPageSizeChange={(next) => {
          setPageSize(next);
          setPage(1);
        }}
        canPrev={current > 1}
        canNext={current < totalPages}
        onPrev={() => setPage(current - 1)}
        onNext={() => setPage(current + 1)}
      />
    </>
  );
}
