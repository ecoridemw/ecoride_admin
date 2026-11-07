import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  getCriticalityCases,
  getFareDisputeSummary,
} from '../../api';
import {
  MetricCard,
  MetricsGrid,
  PageHeader,
  ScrollableTabNav,
  type ScrollableTabNavItem,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import type { CriticalityCase } from '../../types';
import { useAuth } from '../../context/auth-context';
import { hasAnyAdminTier } from '../../utils/admin-access';
import { adminPollingTiers } from '../../utils/admin-query';
import {
  formatDate,
  formatMoney,
  formatStatus,
} from '../../utils/formatters';

const CLOSED = ['resolved', 'dismissed'];

function actorNames(
  item: CriticalityCase,
  role: NonNullable<
    CriticalityCase['actors']
  >[number]['role'],
) {
  const names = (item.actors ?? [])
    .filter((actor) => actor.role === role)
    .map((actor) => actor.name);
  return names.length > 0 ? names.join(', ') : '—';
}

export default function FareDisputesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stage, setStage] = useState('open');
  const allowed = hasAnyAdminTier(user, [
    'admin',
    'super_admin',
  ]);
  const cases = useQuery({
    queryKey: ['criticality', 'fareDisputes'],
    queryFn: ({ signal }) =>
      getCriticalityCases(
        {
          category: 'fare_dispute',
          page: 1,
          pageSize: 100,
        },
        signal,
      ),
    enabled: allowed,
    refetchInterval: adminPollingTiers.frequent,
  });
  const summary = useQuery({
    queryKey: ['criticality', 'fareDisputeSummary'],
    queryFn: ({ signal }) => getFareDisputeSummary(signal),
    enabled: allowed,
    refetchInterval: adminPollingTiers.frequent,
  });
  const items = useMemo(
    () => cases.data?.items ?? [],
    [cases.data],
  );
  const tabs: ScrollableTabNavItem<string>[] = useMemo(
    () => [
      {
        value: 'open',
        label: 'Open',
        count: cases.data
          ? items.filter(
              (item) => !CLOSED.includes(item.status),
            ).length
          : undefined,
      },
      {
        value: 'closed',
        label: 'Resolved',
        count: cases.data
          ? items.filter((item) =>
              CLOSED.includes(item.status),
            ).length
          : undefined,
      },
      {
        value: 'all',
        label: 'All',
        count: cases.data ? items.length : undefined,
      },
    ],
    [cases.data, items],
  );
  const displayed = items.filter((item) =>
    stage === 'all'
      ? true
      : stage === 'open'
        ? !CLOSED.includes(item.status)
        : CLOSED.includes(item.status),
  );
  const metrics = summary.data;
  const currency = metrics?.currency ?? 'MWK';
  const metric = (value: number | null | undefined) =>
    summary.isLoading ? '…' : (value ?? '—');
  const money = (value: number | undefined) =>
    summary.isLoading
      ? '…'
      : value === undefined
        ? '—'
        : formatMoney(value, currency);

  if (!allowed) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        Fare disputes are available to administrators.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="mb-0 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between border-b border-border -mx-5 pb-5">
        <ScrollableTabNav
          className="px-5"
          items={tabs}
          activeValue={stage}
          onChange={setStage}
        />
      </div>
      <PageHeader
        title="Fare Disputes"
        subtitle="Review a rider's fare complaint, refund any overcharge, recover it from the driver, and close the case."
        right={
          <Link
            to="/fare-disputes/guide"
            data-tour="page-primary-action"
            className="btn-secondary"
          >
            Learn more
          </Link>
        }
      />
      {summary.isError ? (
        <p
          role="alert"
          className="text-xs text-red-700"
        >
          Dispute metrics could not be loaded.
        </p>
      ) : null}
      <MetricsGrid gridSize={3}>
        <MetricCard
          label="Open disputes"
          value={metric(metrics?.open)}
          note={`${metric(metrics?.awaitingProvider)} awaiting a provider`}
        />
        <MetricCard
          label="Opened (30 days)"
          value={metric(metrics?.openedLast30Days)}
          note={`${metric(metrics?.resolvedLast30Days)} resolved in 30 days`}
        />
        <MetricCard
          label="Average time to resolve"
          value={
            summary.isLoading
              ? '…'
              : metrics?.averageHoursToResolve == null
                ? '—'
                : `${metrics.averageHoursToResolve} h`
          }
          note="Disputes resolved in the last 30 days"
        />
        <MetricCard
          label="Reported on open disputes"
          value={money(metrics?.openReportedAmount)}
          note="Amounts riders say they were overcharged"
        />
        <MetricCard
          label="Refunded to riders"
          value={money(metrics?.refundedToRidersAmount)}
          note="Completed refunds linked to disputes"
        />
        <MetricCard
          label="Recovered from drivers"
          value={money(
            metrics?.clawedBackFromDriversAmount,
          )}
          note="Payouts reversed so the driver owes them"
        />
      </MetricsGrid>
      <p className="text-xs text-muted-foreground">
        Open a dispute from Rides Activity: choose a ride,
        then “Open fare dispute”.
      </p>

      <TableSurface id="table-fare-disputes">
        <StandardTable className="w-full min-w-[1280px] table-fixed text-xs">
          <StandardTableHead>
            <tr>
              <StandardHeadCell className="w-24">
                Case
              </StandardHeadCell>
              <StandardHeadCell className="w-32">
                Complaint
              </StandardHeadCell>
              <StandardHeadCell className="w-28">
                Reported
              </StandardHeadCell>
              <StandardHeadCell>Rider</StandardHeadCell>
              <StandardHeadCell>Driver</StandardHeadCell>
              <StandardHeadCell>Opened by</StandardHeadCell>
              <StandardHeadCell>Owner</StandardHeadCell>
              <StandardHeadCell className="w-36">
                Contributors
              </StandardHeadCell>
              <StandardHeadCell className="w-40">
                Status
              </StandardHeadCell>
              <StandardHeadCell className="w-40">
                Opened
              </StandardHeadCell>
              <StandardHeadCell className="w-40">
                Updated
              </StandardHeadCell>
            </tr>
          </StandardTableHead>
          <tbody>
            {cases.isLoading ? (
              <tr>
                <td
                  colSpan={11}
                  className="p-8 text-center text-muted-foreground"
                >
                  Loading fare disputes…
                </td>
              </tr>
            ) : cases.isError ? (
              <tr>
                <td
                  colSpan={11}
                  role="alert"
                  className="p-8 text-center text-red-700"
                >
                  Fare disputes could not be loaded.{' '}
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() => void cases.refetch()}
                  >
                    Retry
                  </button>
                </td>
              </tr>
            ) : displayed.length === 0 ? (
              <tr>
                <td
                  colSpan={11}
                  className="p-8 text-center text-muted-foreground"
                >
                  No fare disputes in this stage.
                </td>
              </tr>
            ) : (
              displayed.map((item) => (
                <tr
                  key={item.id}
                  tabIndex={0}
                  onClick={() =>
                    navigate(`/fare-disputes/${item.id}`)
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter')
                      navigate(`/fare-disputes/${item.id}`);
                  }}
                  className="cursor-pointer border-t border-border hover:bg-muted/40 focus:bg-muted/40 focus:outline-none"
                >
                  <td className="px-4 py-2 font-semibold">
                    CR-{item.caseNumber}
                  </td>
                  <td className="px-4 py-2">
                    {formatStatus(
                      item.fareDispute?.complaintType ?? '',
                    ) || '—'}
                  </td>
                  <td
                    data-sort-type="number"
                    data-sort-value={
                      item.fareDispute?.reportedAmount ?? 0
                    }
                    className="px-4 py-2 font-semibold"
                  >
                    {item.fareDispute?.reportedAmount ==
                    null
                      ? '—'
                      : formatMoney(
                          item.fareDispute.reportedAmount,
                          item.currency,
                        )}
                  </td>
                  <td className="truncate px-4 py-2">
                    {actorNames(item, 'rider')}
                  </td>
                  <td className="truncate px-4 py-2">
                    {actorNames(item, 'driver')}
                  </td>
                  <td className="truncate px-4 py-2">
                    {actorNames(item, 'opened_by')}
                  </td>
                  <td className="truncate px-4 py-2">
                    {actorNames(item, 'owner')}
                  </td>
                  <td className="truncate px-4 py-2">
                    {actorNames(item, 'contributor')}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`whitespace-nowrap ${
                        CLOSED.includes(item.status)
                          ? 'badge badge-green'
                          : 'badge badge-yellow'
                      }`}
                    >
                      {formatStatus(item.status)}
                    </span>
                  </td>
                  <td
                    data-sort-type="date"
                    data-sort-value={item.createdAt}
                    className="px-4 py-2 font-mono"
                  >
                    {formatDate(item.createdAt)}
                  </td>
                  <td
                    data-sort-type="date"
                    data-sort-value={item.updatedAt}
                    className="px-4 py-2 font-mono"
                  >
                    {formatDate(item.updatedAt)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </StandardTable>
      </TableSurface>
    </div>
  );
}
