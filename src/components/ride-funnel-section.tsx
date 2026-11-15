import type { UseQueryResult } from '@tanstack/react-query';
import type { RideFunnelResponse } from '../api';
import { formatDate } from '../utils/formatters';
import {
  MetricCard,
  MetricsGrid,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import { ResponsiveDataSurface } from './responsive-data-surface';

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
      <p
        role="status"
        className="p-6 text-xs text-muted-foreground max-sm:px-0"
      >
        Loading the request cohort…
      </p>
    );
  if (query.isError)
    return (
      <p
        role="alert"
        className="p-6 text-xs text-destructive max-sm:px-0"
      >
        The request cohort could not be loaded.{' '}
        <button
          className="btn-secondary"
          onClick={() => void query.refetch()}
        >
          Retry request funnel
        </button>
      </p>
    );
  const data = query.data;
  const duration = (seconds: number | null) =>
    seconds == null
      ? '—'
      : `${(seconds / 60).toLocaleString(undefined, { maximumFractionDigits: 1 })} min`;
  return (
    <section
      className="min-w-0 space-y-4 border-b border-border p-5 max-sm:px-0"
      aria-label="Ride request funnel"
    >
      {data.quotes ? (
        <div
          className="space-y-4 border-b border-border pb-4"
          aria-label="Quote viewing cohort"
        >
          <div>
            <h2 className="text-sm max-sm:text-xs font-medium">
              Displayed quote to booking
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Distinct validated quotes viewed in the selected period. Linked
              outcomes can occur later, as of {formatDate(data.generatedAt)}. A
              reused quote counts once as booked.
            </p>
          </div>
          <MetricsGrid>
            <MetricCard
              label="Organic displayed quotes"
              value={data.quotes.organicViewed.toLocaleString()}
              note={`${data.quotes.clientSources.rider_mobile ?? 0} mobile · ${data.quotes.clientSources.rider_web ?? 0} web`}
            />
            <MetricCard
              label="Quotes with linked requests"
              value={data.quotes.booked.toLocaleString()}
              note={
                data.quotes.requestFiltersApplied
                  ? 'Request outcomes filtered · booking rate unavailable'
                  : data.quotes.bookingRatePercent == null
                    ? 'No measured quote denominator'
                    : `${data.quotes.bookingRatePercent.toFixed(1)}% of measured displayed quotes`
              }
            />
            <MetricCard
              label="Quotes accepted / completed"
              value={`${data.quotes.accepted} / ${data.quotes.completed}`}
              note={`${data.quotes.distinctLinkedRequests} distinct linked requests; a quote may produce several`}
            />
            <MetricCard
              label="Quotes with no request yet"
              value={data.quotes.noRequestYet.toLocaleString()}
              note={`${data.quotes.openLinkedQuotes} quotes have an open linked ride · outcomes are not final`}
            />
          </MetricsGrid>
          <p className="text-xs text-muted-foreground">
            Payment method, corporate/normal scope and search filter linked
            requests only. Abandoned quotes cannot be assigned an eventual
            payment method or company. City uses displayed address text; rider,
            viewing period and schedule filter the quote cohort.
          </p>
          <details className="space-y-2 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-medium text-foreground">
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
          <p className="text-xs text-muted-foreground">
            The activity table below follows the separate request-time cohort
            and its stage buttons.
          </p>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Displayed-quote attribution is unavailable from this API. Request-time
          reporting remains available.
        </p>
      )}
      <div>
        <h2 className="text-sm max-sm:text-xs font-medium">
          Request-to-outcome funnel
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Distinct rides requested in the selected Malawi business period ·
          Current outcomes as of {formatDate(data.generatedAt)}.
        </p>
      </div>
      <MetricsGrid>
        <MetricCard
          label="Requests in cohort"
          value={data.requested.toLocaleString()}
          note={`${data.scheduled} scheduled requests`}
        />
        <MetricCard
          label="Still open"
          value={data.open.toLocaleString()}
          note={`${data.futureScheduled} future scheduled requests remain pending`}
        />
        <MetricCard
          label="Cancelled / expired"
          value={`${data.cancelled.toLocaleString()} / ${data.expired.toLocaleString()}`}
          note="Current terminal outcomes of this cohort"
        />
        <MetricCard
          label="Completion context"
          value={`${data.adminCompleted.toLocaleString()} / ${data.endedEarly.toLocaleString()}`}
          note="Admin completed / early-ended rides"
        />
      </MetricsGrid>
      <ResponsiveDataSurface
        mobile={data.stages.map((item) => (
          <div
            key={item.key}
            className="admin-mobile-data-card"
          >
            <div className="flex items-start justify-between gap-2">
              <button
                className="admin-touch-target text-left text-xs font-medium text-blue-600 underline decoration-blue-400 underline-offset-2"
                aria-pressed={stage === item.key}
                onClick={() => onStageChange(item.key)}
              >
                {item.label}
              </button>
              <p className="admin-mobile-stat-value shrink-0 font-medium">
                {item.count.toLocaleString()}
              </p>
            </div>
            <p className="admin-text-caption">
              {item.denominator === 0
                ? '—'
                : item.ratePercent == null
                  ? 'Unknown'
                  : `${item.ratePercent.toFixed(1)}%`}{' '}
              from preceding stage · {item.count} / {item.denominator ?? '—'}
              {item.missingPrerequisites > 0
                ? ` · ${item.missingPrerequisites} with missing or inconsistent prior-stage evidence`
                : ''}
            </p>
            <p className="admin-text-caption">
              Timestamp coverage: {item.timestampCoverage} / {item.count}
            </p>
          </div>
        ))}
        desktop={
          <TableSurface>
            <StandardTable
              sortMode="none"
              className="w-full min-w-[650px] table-fixed text-sm max-sm:text-xs"
            >
              <StandardTableHead>
                <tr>
                  <StandardHeadCell>Stage attained</StandardHeadCell>
                  <StandardHeadCell>Distinct rides</StandardHeadCell>
                  <StandardHeadCell>Rate from preceding stage</StandardHeadCell>
                  <StandardHeadCell>Timestamp coverage</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody>
                {data.stages.map((item) => (
                  <tr
                    key={item.key}
                    className="border-t border-border"
                  >
                    <td className="px-4 py-3">
                      <button
                        className="text-left text-xs font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                        aria-pressed={stage === item.key}
                        onClick={() => onStageChange(item.key)}
                      >
                        {item.label}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.count.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.denominator === 0
                        ? '—'
                        : item.ratePercent == null
                          ? 'Unknown'
                          : `${item.ratePercent.toFixed(1)}%`}
                      <p className="text-muted-foreground">
                        {item.count} / {item.denominator ?? '—'}
                        {item.missingPrerequisites > 0
                          ? ` · ${item.missingPrerequisites} with missing or inconsistent prior-stage evidence`
                          : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.timestampCoverage} / {item.count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: 'All requested rides' },
          {
            key: 'cancelled',
            label: `Cancelled (${data.cancelled})`,
          },
          {
            key: 'expired',
            label: `Expired (${data.expired})`,
          },
          {
            key: 'open',
            label: `Still open (${data.open})`,
          },
          {
            key: 'admin_completed',
            label: `Admin completed (${data.adminCompleted})`,
          },
          {
            key: 'ended_early',
            label: `Ended early (${data.endedEarly})`,
          },
        ].map((item) => (
          <button
            className="btn-secondary text-xs"
            key={item.key}
            aria-pressed={stage === item.key}
            onClick={() => onStageChange(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <h3 className="text-sm max-sm:text-xs font-medium">
        Settlement evidence — separate from service progression
      </h3>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(data.settlement).map(([key, count]) => (
          <MetricCard
            key={key}
            value={count.toLocaleString()}
            label={settlementLabels[key] ?? key}
          />
        ))}
      </div>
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
                  <StandardHeadCell>Recorded duration</StandardHeadCell>
                  <StandardHeadCell>Valid samples</StandardHeadCell>
                  <StandardHeadCell>Median</StandardHeadCell>
                  <StandardHeadCell>90th percentile</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody>
                {data.durations.map((item) => (
                  <tr
                    key={item.key}
                    className="border-t border-border"
                  >
                    <td className="px-4 py-3 text-xs">{item.label}</td>
                    <td className="px-4 py-3 text-xs">{item.samples}</td>
                    <td className="px-4 py-3 text-xs">
                      {duration(item.medianSeconds)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {duration(item.p90Seconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />
      <p className="text-xs text-muted-foreground">
        Duration summaries require at least five real, nonnegative timestamp
        pairs. Rides without the required timestamps are excluded.
      </p>
      {data.warnings.map((warning) => (
        <p
          key={warning}
          className="text-xs text-muted-foreground"
        >
          {warning}
        </p>
      ))}
      <h3 className="text-sm max-sm:text-xs font-medium">
        Ride records · {stage.replace(/_/g, ' ')}
      </h3>
    </section>
  );
}
