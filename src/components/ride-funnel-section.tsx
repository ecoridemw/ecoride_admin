import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { RideFunnelResponse } from '../api';
import { formatDate, toChartNumber } from '../utils/formatters';
import {
  MetricCard,
  MetricsGrid,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from './data-page-primitives';
import { DataState } from './data-state';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { LINK_STYLE_1 } from './shared-classes-2';
import { StatusPill, type StatusPillTone } from './status-pill';

const settlementLabels: Record<string, string> = {
  fare_applied: 'External payment applied to fare',
  awaiting_payment: 'Awaiting payment',
  refund_pending: 'Refund pending or uncertain',
  returned_or_credited: 'Returned to source or credited to wallet',
  cash_recorded: 'Cash collection recorded',
  wallet_settled: 'Wallet contribution settled',
  zero_payable: 'Completed with zero payable',
  corporate_billing: 'Corporate billing — review invoice settlement',
  unknown: 'Settlement evidence unknown',
};

const settlementPills: Record<string, { text: string; tone: StatusPillTone }> =
  {
    fare_applied: { text: 'Applied', tone: 'success' },
    cash_recorded: { text: 'Cash', tone: 'success' },
    wallet_settled: { text: 'Wallet', tone: 'success' },
    zero_payable: { text: 'Zero payable', tone: 'neutral' },
    awaiting_payment: { text: 'Awaiting', tone: 'warning' },
    refund_pending: { text: 'Review', tone: 'warning' },
    returned_or_credited: { text: 'Returned', tone: 'info' },
    corporate_billing: { text: 'Invoice', tone: 'info' },
    unknown: { text: 'Unknown', tone: 'neutral' },
  };

const stageChartNames: Record<string, string> = {
  requested: 'Requested',
  accepted: 'Accepted',
  started: 'Started',
  completed: 'Completed',
};

const linkButtonClass = `admin-touch-target text-left ${LINK_STYLE_1}`;

const share = (count: number, total: number) =>
  total > 0 ? `${((count / total) * 100).toFixed(1)}%` : '—';

function SectionHeading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <h2 className="admin-section-heading">{title}</h2>
      {children ? <p className="admin-text-caption">{children}</p> : null}
    </div>
  );
}

export function RideFunnelSection({
  query,
  invalidPeriod,
  stage,
  onStageChange,
}: {
  query: UseQueryResult<RideFunnelResponse, Error>;
  invalidPeriod?: string;
  stage: string;
  onStageChange: (stage: string) => void;
}) {
  if (invalidPeriod) return null;
  if (query.isPending)
    return (
      <DataState
        kind="loading"
        label="Loading the request cohort"
      />
    );
  if (query.isError)
    return (
      <DataState
        kind="error"
        message="The request cohort could not be loaded."
        onRetry={() => void query.refetch()}
      />
    );
  const data = query.data;
  const duration = (seconds: number | null) =>
    seconds == null
      ? '—'
      : `${(seconds / 60).toLocaleString(undefined, { maximumFractionDigits: 1 })} min`;

  const completedStage = data.stages.find((item) => item.key === 'completed');
  const stageRows = data.stages.map((item, index) => {
    const conversion =
      item.denominator === 0
        ? '—'
        : item.ratePercent == null
          ? 'Unknown'
          : `${item.ratePercent.toFixed(1)}%`;
    const dropOff =
      index === 0 || item.denominator === 0
        ? '—'
        : item.ratePercent == null || item.denominator == null
          ? 'Unknown'
          : `${Math.max(0, item.denominator - item.count).toLocaleString()} · ${(100 - item.ratePercent).toFixed(1)}%`;
    return {
      ...item,
      conversion,
      dropOff,
      requestShare: share(item.count, data.requested),
      evidence:
        item.missingPrerequisites > 0
          ? `${item.missingPrerequisites} with missing or inconsistent prior-stage evidence`
          : null,
    };
  });
  const chartData = stageRows.map((item) => ({
    name: stageChartNames[item.key] ?? item.label,
    count: item.count,
  }));

  const outcomeRows: {
    key: string;
    label: string;
    status: string;
    count: number;
    note?: string;
  }[] = [
    {
      key: 'open',
      label: 'Still open',
      status: 'pending',
      count: data.open,
      note: `${data.futureScheduled} future scheduled requests remain pending`,
    },
    {
      key: 'cancelled',
      label: 'Cancelled',
      status: 'cancelled',
      count: data.cancelled,
    },
    {
      key: 'expired',
      label: 'Expired',
      status: 'expired',
      count: data.expired,
    },
    {
      key: 'admin_completed',
      label: 'Admin completed',
      status: 'completed',
      count: data.adminCompleted,
    },
    {
      key: 'ended_early',
      label: 'Ended early',
      status: 'ended',
      count: data.endedEarly,
    },
  ];
  const settlementRows = Object.entries(data.settlement).map(
    ([key, count]) => ({
      key,
      count,
      label: settlementLabels[key] ?? key,
      pill: settlementPills[key] ?? { text: key, tone: 'neutral' as const },
    }),
  );
  const stageSelected = (key: string) =>
    stage === key || (key === 'requested' && stage === 'all');

  return (
    <section
      className="min-w-0 space-y-6 border-b border-border pb-6"
      aria-label="Ride request funnel"
    >
      {data.quotes ? (
        <div
          className="space-y-4"
          aria-label="Quote viewing cohort"
        >
          <SectionHeading title="Displayed quote to booking">
            Distinct validated quotes viewed in the selected period. Linked
            outcomes can occur later, as of {formatDate(data.generatedAt)}. A
            reused quote counts once as booked.
          </SectionHeading>
          <MetricsGrid extraClass="pt-0">
            <MetricCard
              label="Organic displayed quotes"
              value={data.quotes.organicViewed.toLocaleString()}
              note={
                <span className="max-sm:hidden">{`${data.quotes.clientSources.rider_mobile ?? 0} mobile · ${data.quotes.clientSources.rider_web ?? 0} web`}</span>
              }
            />
            <MetricCard
              label="Quotes with linked requests"
              value={data.quotes.booked.toLocaleString()}
              note={
                <span className="max-sm:hidden">
                  {data.quotes.requestFiltersApplied
                    ? 'Request outcomes filtered · booking rate unavailable'
                    : data.quotes.bookingRatePercent == null
                      ? 'No measured quote denominator'
                      : `${data.quotes.bookingRatePercent.toFixed(1)}% of measured displayed quotes`}
                </span>
              }
            />
            <MetricCard
              label="Quotes accepted / completed"
              value={`${data.quotes.accepted} / ${data.quotes.completed}`}
              note={
                <span className="max-sm:hidden">{`${data.quotes.distinctLinkedRequests} distinct linked requests; a quote may produce several`}</span>
              }
            />
            <MetricCard
              label="Quotes with no request yet"
              value={data.quotes.noRequestYet.toLocaleString()}
              note={
                <span className="max-sm:hidden">{`${data.quotes.openLinkedQuotes} quotes have an open linked ride · outcomes are not final`}</span>
              }
            />
          </MetricsGrid>
          <p className="admin-text-caption">
            Payment method, corporate/normal scope and search filter linked
            requests only. Abandoned quotes cannot be assigned an eventual
            payment method or company. City uses displayed address text; rider,
            viewing period and schedule filter the quote cohort.
          </p>
          <details className="admin-text-caption space-y-2">
            <summary className="admin-touch-target cursor-pointer font-medium text-foreground">
              Quote attribution coverage and definitions
            </summary>
            <p>
              {data.quotes.requestsWithoutObservedQuote} requests in the
              separate request-time cohort have no measured organic quote.{' '}
              {data.quotes.unknownSourceQuotes} valid quote observations have an
              unknown source and are excluded;{' '}
              {data.quotes.missingClientVersionQuotes} organic observations lack
              release metadata.
            </p>
            <p>
              {data.quotes.deletedLinkedRequests} linked requests were deleted;
              their booking evidence is retained and subsequent outcomes are
              unknown. {data.quotes.legacyDestinationIntents} destination
              browsing records and {data.quotes.excludedSeededIntents} seeded
              records are excluded from quote conversion. These legacy counts
              support period/rider filters only.
            </p>
            {data.quotes.notes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </details>
        </div>
      ) : (
        <p className="admin-text-caption">
          Displayed-quote attribution is unavailable from this API. Request-time
          reporting remains available.
        </p>
      )}

      <div className="space-y-4">
        <SectionHeading title="Request-to-outcome funnel">
          Distinct rides requested in the selected Malawi business period ·
          Current outcomes as of {formatDate(data.generatedAt)}.
        </SectionHeading>
        <MetricsGrid extraClass="pt-0">
          <MetricCard
            label="Requests in cohort"
            value={data.requested.toLocaleString()}
            note={
              <span className="max-sm:hidden">{`${data.scheduled} scheduled requests`}</span>
            }
          />
          <MetricCard
            label="Completed"
            value={(completedStage?.count ?? 0).toLocaleString()}
            note={
              <span className="max-sm:hidden">{`${share(completedStage?.count ?? 0, data.requested)} of requests`}</span>
            }
          />
          <MetricCard
            label="Cancelled / expired"
            value={`${data.cancelled.toLocaleString()} / ${data.expired.toLocaleString()}`}
            note={
              <span className="max-sm:hidden">
                Current terminal outcomes of this cohort
              </span>
            }
          />
          <MetricCard
            label="Still open"
            value={data.open.toLocaleString()}
            note={
              <span className="max-sm:hidden">{`${data.futureScheduled} future scheduled requests remain pending`}</span>
            }
          />
        </MetricsGrid>

        <div className="grid min-w-0 grid-cols-1 gap-4">
          <div
            className="h-[160px] min-w-0 sm:h-[200px]"
            role="img"
            aria-label={`Requests by stage: ${chartData.map((item) => `${item.name} ${item.count}`).join(', ')}`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 6, right: 8, left: 8, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--admin-chart-grid)"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  hide
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={80}
                  tick={{ fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => toChartNumber(value).toLocaleString()}
                />
                <Bar
                  dataKey="count"
                  name="Distinct rides"
                  fill="var(--chart-primary)"
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ResponsiveDataSurface
            mobile={stageRows.map((item) => (
              <div
                key={item.key}
                className="admin-mobile-data-card"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    className={linkButtonClass}
                    aria-pressed={stageSelected(item.key)}
                    onClick={() => onStageChange(item.key)}
                  >
                    {item.label}
                  </button>
                  <p className="admin-mobile-stat-value shrink-0 font-medium">
                    {item.count.toLocaleString()}
                  </p>
                </div>
                <div className="mt-1 grid grid-cols-3 gap-x-2">
                  <div>
                    <p className="admin-mobile-stat-label">Of requests</p>
                    <p className="admin-mobile-stat-value">
                      {item.requestShare}
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">From previous</p>
                    <p className="admin-mobile-stat-value">{item.conversion}</p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">Drop-off</p>
                    <p className="admin-mobile-stat-value">{item.dropOff}</p>
                  </div>
                </div>
                {item.evidence ? (
                  <p className="admin-text-caption mt-1">{item.evidence}</p>
                ) : null}
                <p className="admin-text-caption">
                  Timestamp coverage: {item.timestampCoverage} / {item.count}
                </p>
              </div>
            ))}
            desktop={
              <TableSurface>
                <StandardTable
                  sortMode="none"
                  className="w-full min-w-[720px] table-fixed text-sm max-sm:text-xs"
                >
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[30%]">
                        Stage attained
                      </StandardHeadCell>
                      <StandardHeadCell numeric>
                        Distinct rides
                      </StandardHeadCell>
                      <StandardHeadCell numeric>Of requests</StandardHeadCell>
                      <StandardHeadCell numeric>
                        From previous stage
                      </StandardHeadCell>
                      <StandardHeadCell numeric>Drop-off</StandardHeadCell>
                      <StandardHeadCell numeric>
                        Timestamp coverage
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody>
                    {stageRows.map((item) => (
                      <tr
                        key={item.key}
                        className="border-t border-border"
                      >
                        <td className="px-4 py-3">
                          <button
                            className={linkButtonClass}
                            aria-pressed={stageSelected(item.key)}
                            onClick={() => onStageChange(item.key)}
                          >
                            {item.label}
                          </button>
                          {item.evidence ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {item.evidence}
                            </p>
                          ) : null}
                        </td>
                        <td
                          className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs font-medium`}
                        >
                          {item.count.toLocaleString()}
                        </td>
                        <td
                          className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs`}
                        >
                          {item.requestShare}
                        </td>
                        <td
                          className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs`}
                        >
                          {item.conversion}
                          <p className="text-muted-foreground">
                            {item.count} / {item.denominator ?? '—'}
                          </p>
                        </td>
                        <td
                          className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs`}
                        >
                          {item.dropOff}
                        </td>
                        <td
                          className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs`}
                        >
                          {item.timestampCoverage} / {item.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        </div>
      </div>

      <div className="space-y-4">
        <SectionHeading title="Outcomes of requested rides">
          Current state of the same cohort. Select an outcome to list those
          rides below.
        </SectionHeading>
        <ResponsiveDataSurface
          mobile={outcomeRows.map((item) => (
            <div
              key={item.key}
              className="admin-mobile-data-card"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  className="admin-touch-target text-left"
                  aria-pressed={stage === item.key}
                  onClick={() => onStageChange(item.key)}
                >
                  <StatusPill status={item.status}>{item.label}</StatusPill>
                </button>
                <p className="admin-mobile-stat-value shrink-0">
                  <span className="font-medium">
                    {item.count.toLocaleString()}
                  </span>{' '}
                  <span className="text-muted-foreground">
                    · {share(item.count, data.requested)}
                  </span>
                </p>
              </div>
            </div>
          ))}
          desktop={
            <TableSurface>
              <StandardTable
                sortMode="none"
                className="w-full min-w-[600px] table-fixed text-sm max-sm:text-xs"
              >
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell className="w-[28%]">
                      Outcome
                    </StandardHeadCell>
                    <StandardHeadCell numeric>Distinct rides</StandardHeadCell>
                    <StandardHeadCell numeric>Of requests</StandardHeadCell>
                    <StandardHeadCell>Note</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody>
                  {outcomeRows.map((item) => (
                    <tr
                      key={item.key}
                      className="border-t border-border"
                    >
                      <td className="px-4 py-3">
                        <button
                          className="text-left"
                          aria-pressed={stage === item.key}
                          onClick={() => onStageChange(item.key)}
                        >
                          <StatusPill status={item.status}>
                            {item.label}
                          </StatusPill>
                        </button>
                      </td>
                      <td
                        className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs font-medium`}
                      >
                        {item.count.toLocaleString()}
                      </td>
                      <td className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs`}>
                        {share(item.count, data.requested)}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {item.note ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
      </div>

      <div className="space-y-4">
        <SectionHeading title="Settlement evidence">
          Separate from service progression.
        </SectionHeading>
        <ResponsiveDataSurface
          mobile={settlementRows.map((item) => (
            <div
              key={item.key}
              className="admin-mobile-data-card"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="admin-text-body min-w-0 font-medium">
                  {item.label}
                </p>
                <p className="admin-mobile-stat-value shrink-0 font-medium">
                  {item.count.toLocaleString()}
                </p>
              </div>
              <div className="mt-1">
                <StatusPill tone={item.pill.tone}>{item.pill.text}</StatusPill>
              </div>
            </div>
          ))}
          desktop={
            <TableSurface>
              <StandardTable
                sortMode="none"
                className="w-full min-w-[600px] table-fixed text-sm max-sm:text-xs"
              >
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell className="w-[50%]">
                      Evidence
                    </StandardHeadCell>
                    <StandardHeadCell numeric>Distinct rides</StandardHeadCell>
                    <StandardHeadCell>State</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody>
                  {settlementRows.map((item) => (
                    <tr
                      key={item.key}
                      className="border-t border-border"
                    >
                      <td className="px-4 py-3 text-xs">{item.label}</td>
                      <td
                        className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs font-medium`}
                      >
                        {item.count.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill tone={item.pill.tone}>
                          {item.pill.text}
                        </StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
      </div>

      <div className="space-y-4">
        <SectionHeading title="Recorded durations">
          Duration summaries require at least five real, nonnegative timestamp
          pairs. Rides without the required timestamps are excluded.
        </SectionHeading>
        <ResponsiveDataSurface
          mobile={data.durations.map((item) => (
            <div
              key={item.key}
              className="admin-mobile-data-card"
            >
              <p className="admin-text-body font-medium">{item.label}</p>
              <div className="mt-2 grid grid-cols-3 gap-x-2">
                <div>
                  <p className="admin-mobile-stat-label">Valid samples</p>
                  <p className="admin-mobile-stat-value">{item.samples}</p>
                </div>
                <div>
                  <p className="admin-mobile-stat-label">Median</p>
                  <p className="admin-mobile-stat-value">
                    {duration(item.medianSeconds)}
                  </p>
                </div>
                <div>
                  <p className="admin-mobile-stat-label">90th percentile</p>
                  <p className="admin-mobile-stat-value">
                    {duration(item.p90Seconds)}
                  </p>
                </div>
              </div>
            </div>
          ))}
          desktop={
            <TableSurface>
              <StandardTable
                sortMode="none"
                className="w-full min-w-[600px] table-fixed text-sm max-sm:text-xs"
              >
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell className="w-[40%]">
                      Recorded duration
                    </StandardHeadCell>
                    <StandardHeadCell numeric>Valid samples</StandardHeadCell>
                    <StandardHeadCell numeric>Median</StandardHeadCell>
                    <StandardHeadCell numeric>90th percentile</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody>
                  {data.durations.map((item) => (
                    <tr
                      key={item.key}
                      className="border-t border-border"
                    >
                      <td className="px-4 py-3 text-xs">{item.label}</td>
                      <td className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs`}>
                        {item.samples}
                      </td>
                      <td className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs`}>
                        {duration(item.medianSeconds)}
                      </td>
                      <td className={`px-4 py-3 ${TABLE_NUMERIC_CELL} text-xs`}>
                        {duration(item.p90Seconds)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
        {data.warnings.map((warning) => (
          <p
            key={warning}
            className="admin-text-caption"
          >
            {warning}
          </p>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="admin-text-section">
          Ride records · {stage.replace(/_/g, ' ')}
        </h2>
        {stage !== 'all' ? (
          <button
            className="btn-secondary text-xs"
            onClick={() => onStageChange('all')}
          >
            Show all requested rides
          </button>
        ) : null}
      </div>
    </section>
  );
}
