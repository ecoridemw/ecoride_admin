import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import {
  percentile,
  statusPill,
} from './driver-activity-drawer';
import {
  getDriverLeaderboard,
  type DriverLeaderboardPeriod,
} from '../api';
import {
  adminPollingTiers,
  adminQueryKeys,
} from '../utils/admin-query';
import { formatDate } from '../utils/formatters';

const PERIOD_LABELS: Record<
  DriverLeaderboardPeriod,
  string
> = {
  today: 'today',
  week: 'this week',
  month: 'this month',
  all: 'overall',
};

/**
 * Top drivers by the existing driver ranking score, for today, this week,
 * this month (Malawi time) or all time. Rankings refresh on the API every 15 minutes.
 */
export function DriverLeaderboard() {
  const navigate = useNavigate();
  const [period, setPeriod] =
    useState<DriverLeaderboardPeriod>('week');
  const query = useQuery({
    queryKey: adminQueryKeys.drivers.leaderboard(period),
    queryFn: ({ signal }) =>
      getDriverLeaderboard(period, 10, signal),
    refetchInterval: adminPollingTiers.standard,
  });
  const entries = query.data?.entries ?? [];
  const openDriver = (driverId: string) =>
    navigate(`/drivers/${driverId}`);

  return (
    <section
      aria-labelledby="driver-leaderboard-title"
      className="flex min-w-0 flex-col gap-2 px-5 py-3"
    >
      <div className="flex flex-col items-start justify-between gap-2">
        <h2
          id="driver-leaderboard-title"
          className="text-sm font-semibold text-foreground"
        >
          Driver Leaderboard
        </h2>
        <ClickableSelectorTab<DriverLeaderboardPeriod>
          ariaLabel="Leaderboard period"
          items={[
            { value: 'today', label: 'Today' },
            { value: 'week', label: 'This week' },
            { value: 'month', label: 'This month' },
            { value: 'all', label: 'All time' },
          ]}
          activeValue={period}
          onChange={setPeriod}
        />
      </div>

      <TableSurface id="table-driver-leaderboard">
        <StandardTable className="w-full table-fixed text-sm">
          <StandardTableHead>
            <tr>
              <StandardHeadCell
                className="w-[24px] text-left"
                sortable={false}
              >
                #
              </StandardHeadCell>
              <StandardHeadCell
                className="w-[160px] text-left"
                sortable={false}
              >
                Driver
              </StandardHeadCell>
              <StandardHeadCell
                className="w-[112px] text-right"
                sortable={false}
              >
                Top %
              </StandardHeadCell>
            </tr>
          </StandardTableHead>
          <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
            {query.isLoading ? (
              <tr>
                <td
                  colSpan={3}
                  className="px-4 py-6 text-center text-xs text-muted-foreground"
                  role="status"
                >
                  Loading leaderboard…
                </td>
              </tr>
            ) : query.isError ? (
              <tr>
                <td
                  colSpan={3}
                  className="px-4 py-6 text-center"
                >
                  <p
                    className="text-xs text-red-600"
                    role="alert"
                  >
                    The leaderboard could not be loaded.
                  </p>
                  <button
                    type="button"
                    className="btn-secondary mt-2 text-xs"
                    onClick={() => void query.refetch()}
                  >
                    Try again
                  </button>
                </td>
              </tr>
            ) : entries.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  className="px-4 py-6 text-center text-xs text-muted-foreground"
                >
                  Rankings appear once drivers complete
                  enough trips {PERIOD_LABELS[period]}.
                </td>
              </tr>
            ) : (
              entries.map((entry) => (
                <tr
                  key={entry.driverId}
                  tabIndex={0}
                  onClick={() => openDriver(entry.driverId)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter')
                      openDriver(entry.driverId);
                  }}
                  className="cursor-pointer hover:bg-muted/40 focus:bg-muted/40 focus:outline-none"
                >
                  <td className="px-4 py-2 font-mono text-xs font-semibold text-foreground">
                    {entry.rank}
                  </td>
                  <td className="truncate px-4 py-2 text-xs font-medium text-foreground">
                    {entry.name}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {entry.overallPercentile == null ? (
                      <span className="text-xs text-muted-foreground">
                        —
                      </span>
                    ) : (
                      <span
                        className={`${statusPill(entry.overallPercentile)} whitespace-nowrap`}
                      >
                        {percentile({
                          percentile:
                            entry.overallPercentile,
                          cohortSize:
                            query.data?.cohortSize ?? 0,
                        })}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </StandardTable>
      </TableSurface>

      {query.data?.calculatedAt ? (
        <p className="text-xs text-muted-foreground">
          Updated {formatDate(query.data.calculatedAt)} ·{' '}
          {query.data.cohortSize} ranked drivers
        </p>
      ) : null}
    </section>
  );
}
