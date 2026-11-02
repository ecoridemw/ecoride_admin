import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { getCriticalityCases } from '../../api';
import {
  PageHeader,
  ScrollableTabNav,
  type ScrollableTabNavItem,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import { FareDisputeGuide } from '../../components/fare-dispute-guide';
import { useAuth } from '../../context/auth-context';
import { hasAnyAdminTier } from '../../utils/admin-access';
import { adminPollingTiers } from '../../utils/admin-query';
import {
  formatDate,
  formatMoney,
  formatStatus,
} from '../../utils/formatters';

const CLOSED = ['resolved', 'dismissed'];

export default function FareDisputesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stage, setStage] = useState('open');
  const allowed = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const cases = useQuery({
    queryKey: ['criticality', 'fareDisputes'],
    queryFn: ({ signal }) =>
      getCriticalityCases(
        { category: 'fare_dispute', page: 1, pageSize: 100 },
        signal,
      ),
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
          ? items.filter((item) => !CLOSED.includes(item.status))
              .length
          : undefined,
      },
      {
        value: 'closed',
        label: 'Resolved',
        count: cases.data
          ? items.filter((item) => CLOSED.includes(item.status))
              .length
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

  if (!allowed) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        Fare disputes are available to administrators.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div
        data-tour="page-tabs"
        className="mb-0 border-b border-border -mx-5 pb-5"
      >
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
      />
      <FareDisputeGuide />
      <p className="text-xs text-muted-foreground">
        Open a dispute from Rides Activity: choose a ride, then
        “Open fare dispute”.
      </p>
      <TableSurface id="table-fare-disputes">
        <StandardTable className="w-full min-w-[960px] text-xs">
          <StandardTableHead>
            <tr>
              <StandardHeadCell>Opened</StandardHeadCell>
              <StandardHeadCell>Case</StandardHeadCell>
              <StandardHeadCell>Complaint</StandardHeadCell>
              <StandardHeadCell>Rider</StandardHeadCell>
              <StandardHeadCell>Reported amount</StandardHeadCell>
              <StandardHeadCell>Status</StandardHeadCell>
            </tr>
          </StandardTableHead>
          <tbody>
            {cases.isLoading ? (
              <tr>
                <td
                  colSpan={6}
                  className="p-8 text-center text-xs text-muted-foreground"
                >
                  Loading fare disputes…
                </td>
              </tr>
            ) : cases.isError ? (
              <tr>
                <td
                  colSpan={6}
                  role="alert"
                  className="p-8 text-center text-xs text-red-700"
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
                  colSpan={6}
                  className="p-8 text-center text-xs text-muted-foreground"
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
                  <td
                    data-sort-type="date"
                    data-sort-value={item.createdAt}
                    className="px-4 py-2 font-mono"
                  >
                    {formatDate(item.createdAt)}
                  </td>
                  <td className="px-4 py-2 font-semibold">
                    CR-{item.caseNumber}
                  </td>
                  <td className="px-4 py-2">
                    {formatStatus(
                      item.fareDispute?.complaintType ?? '',
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {item.userName || item.userEmail || '—'}
                  </td>
                  <td className="px-4 py-2 font-semibold">
                    {item.fareDispute?.reportedAmount == null
                      ? '—'
                      : formatMoney(
                          item.fareDispute.reportedAmount,
                          item.currency,
                        )}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={
                        CLOSED.includes(item.status)
                          ? 'badge badge-green'
                          : 'badge badge-yellow'
                      }
                    >
                      {formatStatus(item.status)}
                    </span>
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
