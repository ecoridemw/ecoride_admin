import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { getCriticalityCases, getFareDisputeSummary } from '../../api';
import {
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  ScrollableTabNav,
  type ScrollableTabNavItem,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from '../../components';
import { PAGE_TAB_NAV, PAGE_TAB_WRAPPER } from '@/components/shared-classes-2';
import type { CriticalityCase } from '../../types';
import { useAuth } from '../../context/auth-context';
import { hasAnyAdminTier } from '../../utils/admin-access';
import { adminPollingTiers } from '../../utils/admin-query';
import { formatDate, formatMoney, formatStatus } from '../../utils/formatters';

const CLOSED = ['resolved', 'dismissed'];

function actorNames(
  item: CriticalityCase,
  role: NonNullable<CriticalityCase['actors']>[number]['role'],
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
  const allowed = hasAnyAdminTier(user, ['admin', 'super_admin']);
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
  const items = useMemo(() => cases.data?.items ?? [], [cases.data]);
  const tabs: ScrollableTabNavItem<string>[] = useMemo(
    () => [
      {
        value: 'open',
        label: 'Open',
        count: cases.data
          ? items.filter((item) => !CLOSED.includes(item.status)).length
          : undefined,
      },
      {
        value: 'closed',
        label: 'Resolved',
        count: cases.data
          ? items.filter((item) => CLOSED.includes(item.status)).length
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
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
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
        <InlineNotice tone="error">
          Dispute metrics could not be loaded.
        </InlineNotice>
      ) : null}
      <MetricsGrid gridSize={3}>
        <MetricCard
          label="Open disputes"
          value={metric(metrics?.open)}
          note={
            <span className="max-sm:hidden">
              {metric(metrics?.awaitingProvider)} awaiting a provider
            </span>
          }
        />
        <MetricCard
          label="Opened (30 days)"
          value={metric(metrics?.openedLast30Days)}
          note={
            <span className="max-sm:hidden">
              {metric(metrics?.resolvedLast30Days)} resolved in 30 days
            </span>
          }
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
          note={
            <span className="max-sm:hidden">
              Disputes resolved in the last 30 days
            </span>
          }
        />
        <MetricCard
          label="Reported on open disputes"
          value={money(metrics?.openReportedAmount)}
          note={
            <span className="max-sm:hidden">
              Amounts riders say they were overcharged
            </span>
          }
        />
        <MetricCard
          label="Refunded to riders"
          value={money(metrics?.refundedToRidersAmount)}
          note={
            <span className="max-sm:hidden">
              Completed refunds linked to disputes
            </span>
          }
        />
        <MetricCard
          label="Recovered from drivers"
          value={money(metrics?.clawedBackFromDriversAmount)}
          note={
            <span className="max-sm:hidden">
              Payouts reversed so the driver owes them
            </span>
          }
        />
      </MetricsGrid>
      <p className="text-xs text-muted-foreground">
        Open a dispute from Rides Activity: choose a ride, then “Open fare
        dispute”.
      </p>

      <ResponsiveDataSurface
        mobile={
          cases.isLoading ? (
            <DataState
              kind="loading"
              label="Loading fare disputes…"
            />
          ) : cases.isError ? (
            <DataState
              kind="error"
              message="Fare disputes could not be loaded."
              onRetry={() => void cases.refetch()}
            />
          ) : displayed.length === 0 ? (
            <DataState
              kind="empty"
              title="No fare disputes in this stage."
            />
          ) : (
            displayed.map((item) => (
              <div
                key={item.id}
                role="link"
                tabIndex={0}
                aria-label={`Open fare dispute CR-${item.caseNumber}`}
                onClick={() => navigate(`/fare-disputes/${item.id}`)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter')
                    navigate(`/fare-disputes/${item.id}`);
                }}
                className="admin-mobile-data-card cursor-pointer focus:bg-muted/40 focus:outline-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="admin-text-body font-medium">
                      CR-{item.caseNumber}
                    </p>
                    <p className="admin-text-caption truncate">
                      {formatStatus(item.fareDispute?.complaintType ?? '') ||
                        '—'}
                    </p>
                  </div>
                  <StatusPill
                    status={item.status}
                    className="whitespace-nowrap"
                  >
                    {formatStatus(item.status)}
                  </StatusPill>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Reported</p>
                    <p className="admin-mobile-stat-value font-medium">
                      {item.fareDispute?.reportedAmount == null
                        ? '—'
                        : formatMoney(
                            item.fareDispute.reportedAmount,
                            item.currency,
                          )}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Opened</p>
                    <p className="admin-mobile-stat-value font-mono">
                      {formatDate(item.createdAt)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Rider</p>
                    <p className="admin-mobile-stat-value truncate">
                      {actorNames(item, 'rider')}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Driver</p>
                    <p className="admin-mobile-stat-value truncate">
                      {actorNames(item, 'driver')}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Owner</p>
                    <p className="admin-mobile-stat-value truncate">
                      {actorNames(item, 'owner')}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Updated</p>
                    <p className="admin-mobile-stat-value font-mono">
                      {formatDate(item.updatedAt)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )
        }
        desktop={
          <TableSurface id="table-fare-disputes">
            <StandardTable className="w-full min-w-[1080px] table-fixed text-xs">
              <StandardTableHead>
                <tr>
                  <StandardHeadCell className="w-24">Case</StandardHeadCell>
                  <StandardHeadCell className="w-28">
                    Complaint
                  </StandardHeadCell>
                  <StandardHeadCell
                    className="w-28"
                    numeric
                  >
                    Reported
                  </StandardHeadCell>
                  <StandardHeadCell>Rider</StandardHeadCell>
                  <StandardHeadCell>Driver</StandardHeadCell>
                  <StandardHeadCell>Opened by</StandardHeadCell>
                  <StandardHeadCell>Owner</StandardHeadCell>
                  <StandardHeadCell className="w-36">
                    Contributors
                  </StandardHeadCell>
                  <StandardHeadCell className="w-40">Status</StandardHeadCell>
                  <StandardHeadCell className="w-32">Opened</StandardHeadCell>
                  <StandardHeadCell className="w-32">Updated</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody>
                {cases.isLoading ? (
                  <tr>
                    <td colSpan={11}>
                      <DataState
                        kind="loading"
                        label="Loading fare disputes…"
                      />
                    </td>
                  </tr>
                ) : cases.isError ? (
                  <tr>
                    <td colSpan={11}>
                      <DataState
                        kind="error"
                        message="Fare disputes could not be loaded."
                        onRetry={() => void cases.refetch()}
                      />
                    </td>
                  </tr>
                ) : displayed.length === 0 ? (
                  <tr>
                    <td colSpan={11}>
                      <DataState
                        kind="empty"
                        title="No fare disputes in this stage."
                      />
                    </td>
                  </tr>
                ) : (
                  displayed.map((item) => (
                    <tr
                      key={item.id}
                      tabIndex={0}
                      onClick={() => navigate(`/fare-disputes/${item.id}`)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter')
                          navigate(`/fare-disputes/${item.id}`);
                      }}
                      className="cursor-pointer border-t border-border hover:bg-muted/40 focus:bg-muted/40 focus:outline-none"
                    >
                      <td className="px-4 py-2 font-medium">
                        CR-{item.caseNumber}
                      </td>
                      <td className="px-4 py-2">
                        {formatStatus(item.fareDispute?.complaintType ?? '') ||
                          '—'}
                      </td>
                      <td
                        data-sort-type="number"
                        data-sort-value={item.fareDispute?.reportedAmount ?? 0}
                        className={`px-4 py-2 font-medium ${TABLE_NUMERIC_CELL}`}
                      >
                        {item.fareDispute?.reportedAmount == null
                          ? '—'
                          : formatMoney(
                              item.fareDispute.reportedAmount,
                              item.currency,
                            )}
                      </td>
                      <td
                        className="truncate px-4 py-2"
                        title={actorNames(item, 'rider')}
                      >
                        {actorNames(item, 'rider')}
                      </td>
                      <td
                        className="truncate px-4 py-2"
                        title={actorNames(item, 'driver')}
                      >
                        {actorNames(item, 'driver')}
                      </td>
                      <td
                        className="truncate px-4 py-2"
                        title={actorNames(item, 'opened_by')}
                      >
                        {actorNames(item, 'opened_by')}
                      </td>
                      <td
                        className="truncate px-4 py-2"
                        title={actorNames(item, 'owner')}
                      >
                        {actorNames(item, 'owner')}
                      </td>
                      <td
                        className="truncate px-4 py-2"
                        title={actorNames(item, 'contributor')}
                      >
                        {actorNames(item, 'contributor')}
                      </td>
                      <td className="px-4 py-2">
                        <StatusPill
                          status={item.status}
                          className="whitespace-nowrap"
                        >
                          {formatStatus(item.status)}
                        </StatusPill>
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
        }
      />
    </div>
  );
}
