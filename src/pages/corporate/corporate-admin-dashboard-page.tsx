import {
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import LocalTaxiOutlinedIcon from '@mui/icons-material/LocalTaxiOutlined';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { Link, useNavigate } from 'react-router-dom';
import {
  downloadCorporateAdminOverviewExport,
  getCorporateAdminOverview,
  getCorporateAdminRides,
} from '../../api';
import {
  CorporatePeriodControls,
  DataCard,
  MetricCard,
  MetricsGrid,
  PageHeader,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import {
  formatDate,
  formatMK,
  formatStatus,
  toChartNumber,
} from '../../utils/formatters';
import {
  adminPollingTiers,
  adminQueryKeys,
} from '../../utils/admin-query';
import { formatCorporatePeriod } from '../../utils/corporate-reporting';
import { useCorporateReportingPeriod } from '../../context/corporate-reporting-context';

function ChangeNote({ change }: { change: number }) {
  if (change === 0)
    return (
      <span className="text-muted-foreground">
        No change vs prior period
      </span>
    );
  return (
    <span
      className={
        change > 0
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400'
      }
    >
      {change > 0 ? '+' : ''}
      {change.toFixed(1)}% vs prior period
    </span>
  );
}

export default function CorporateAdminDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    preset,
    query: period,
    setPreset,
    setQuery: setPeriod,
  } = useCorporateReportingPeriod();
  const overviewQuery = useQuery({
    queryKey:
      adminQueryKeys.corporateAdmin.overview(period),
    queryFn: () => getCorporateAdminOverview(period),
    staleTime: adminPollingTiers.standard,
    refetchInterval: adminPollingTiers.standard,
  });
  const recentRidesQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.rides({
      ...period,
      dashboard: true,
    }),
    queryFn: () =>
      getCorporateAdminRides({
        ...period,
        page: 1,
        pageSize: 6,
        sortBy: 'requested_at',
        sortOrder: 'desc',
      }),
    staleTime: adminPollingTiers.standard,
  });

  const overview = overviewQuery.data;
  if (overviewQuery.isLoading)
    return (
      <div className="p-8 text-sm text-muted-foreground">
        Loading company operations...
      </div>
    );
  if (overviewQuery.error || !overview)
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load company operations. Refresh the page
        or check access permissions.
      </div>
    );

  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: ['corporateAdmin'],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={overview.companyName}
        subtitle={`${formatCorporatePeriod(period)} · Updated ${formatDate(overview.generatedAt, { mode: 'dateTime', locale: 'en-US' })}`}
        right={
          <div className="flex flex-wrap items-end gap-2">
            <CorporatePeriodControls
              query={period}
              preset={preset}
              onPresetChange={setPreset}
              onQueryChange={setPeriod}
            />
            <button
              type="button"
              className="admin-icon-button"
              title="Refresh reporting data"
              aria-label="Refresh reporting data"
              onClick={refresh}
            >
              <RefreshOutlinedIcon sx={{ fontSize: 18 }} />
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                void downloadCorporateAdminOverviewExport(
                  period,
                )
              }
            >
              Export report
            </button>
          </div>
        }
      />

      <MetricsGrid>
        <MetricCard
          icon={<PaidOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Spend"
          value={formatMK(overview.totalSpend.value)}
          note={
            <ChangeNote
              change={overview.totalSpend.changePercent}
            />
          }
        />
        <MetricCard
          icon={
            <LocalTaxiOutlinedIcon sx={{ fontSize: 16 }} />
          }
          label="Completed rides"
          value={overview.completedRides.value.toLocaleString()}
          note={
            <ChangeNote
              change={overview.completedRides.changePercent}
            />
          }
        />
        <MetricCard
          icon={<RouteOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Completed distance"
          value={`${overview.totalDistanceKm.toLocaleString(undefined, { maximumFractionDigits: 1 })} km`}
          note="actual distance after pickup"
        />
        <MetricCard
          icon={<GroupOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Active employees"
          value={overview.activeEmployees.toLocaleString()}
          note={`${overview.linkedAccountRate.toFixed(1)}% account linked`}
        />
      </MetricsGrid>

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.85fr)] border-y border-border -mx-5 px-5 pt-4">
        <DataCard className="">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Spend and ride activity
              </h2>
              <p className="mt-0 text-xs text-foreground">
                Daily corporate activity for the selected
                period.
              </p>
            </div>
            <div className="text-right text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">
                {overview.totalDistanceKm.toFixed(1)} km
              </p>
              <p>Total completed distance</p>
            </div>
          </div>
          <div className="mt-3 h-[280px]">
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <AreaChart
                data={overview.trend}
                margin={{
                  top: 10,
                  right: 8,
                  left: 0,
                  bottom: 0,
                }}
              >
                <defs>
                  <linearGradient
                    id="corporateSpendFill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="5%"
                      stopColor="var(--chart-primary)"
                      stopOpacity={0.28}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--chart-primary)"
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--admin-chart-grid)"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value) => value.slice(5)}
                  tick={{ fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  formatter={(value, name) => {
                    const numericValue =
                      toChartNumber(value);
                    return name === 'Spend'
                      ? formatMK(numericValue)
                      : numericValue;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="spend"
                  name="Spend"
                  stroke="var(--chart-primary)"
                  strokeWidth={2.5}
                  fill="url(#corporateSpendFill)"
                />
                <Area
                  type="monotone"
                  dataKey="rides"
                  name="Rides"
                  stroke="var(--chart-secondary)"
                  strokeWidth={2}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </DataCard>

        <DataCard>
          <h2 className="text-sm font-semibold text-foreground">
            Credit control
          </h2>
          <dl className="mt-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">
                Billing cycle
              </dt>
              <dd className="font-medium capitalize">
                {overview.billingCycle}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">
                Outstanding balance
              </dt>
              <dd className="font-semibold">
                {formatMK(overview.currentBalance)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">
                Credit limit
              </dt>
              <dd className="font-medium">
                {overview.creditLimit == null
                  ? 'Unlimited'
                  : formatMK(overview.creditLimit)}
              </dd>
            </div>
            {overview.creditLimit != null && (
              <>
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">
                    Available credit
                  </dt>
                  <dd className="font-semibold">
                    {formatMK(
                      overview.remainingCredit ?? 0,
                    )}
                  </dd>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <span>Credit utilised</span>
                    <span>
                      {overview.creditUtilisationPercent?.toFixed(
                        1,
                      )}
                      %
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded bg-muted">
                    <div
                      className="h-full bg-primary"
                      style={{
                        width: `${overview.creditUtilisationPercent ?? 0}%`,
                      }}
                    />
                  </div>
                </div>
              </>
            )}
          </dl>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Link
              to="/company-employees"
              className="btn-secondary flex items-center justify-center"
            >
              Manage employees
            </Link>
            <Link
              to="/company-rides"
              className="btn-secondary flex items-center justify-center"
            >
              Ride history
            </Link>
          </div>
        </DataCard>
      </div>

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.85fr)] border-b border-border -mx-5 px-5 pb-2">
        <DataCard>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Department spend
              </h2>
              <p className="mt-0 text-xs text-foreground">
                Completed rides in the selected period.
              </p>
            </div>
            <Link
              to="/company-spending"
              className="btn-primary"
            >
              View detailed analysis
            </Link>
          </div>
          <div className="mt-3 h-[200px]">
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <BarChart
                data={overview.departments.slice(0, 6)}
                layout="vertical"
                margin={{
                  top: 6,
                  right: 8,
                  left: 8,
                  bottom: 0,
                }}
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
                  dataKey="department"
                  type="category"
                  width={100}
                  tick={{ fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) =>
                    formatMK(toChartNumber(value))
                  }
                />
                <Bar
                  dataKey="totalSpend"
                  name="Spend"
                  fill="var(--chart-primary)"
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </DataCard>
        <DataCard>
          <div className="flex items-center gap-2">
            <WarningAmberOutlinedIcon
              sx={{ fontSize: 17 }}
              className="text-amber-600"
            />
            <h2 className="text-sm font-semibold text-foreground">
              Attention needed
            </h2>
          </div>
          <div className="mt-3 space-y-3">
            {overview.attentionItems.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                No exceptions need attention for this
                period.
              </p>
            ) : (
              overview.attentionItems.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => navigate(item.route)}
                  className="w-full rounded-md border border-border p-3 text-left hover:bg-muted"
                >
                  <p className="text-xs font-semibold text-foreground">
                    {item.title}
                  </p>
                  <p className="mt-0 text-xs text-foreground">
                    {item.detail}
                  </p>
                </button>
              ))
            )}
          </div>
        </DataCard>
      </div>

      <DataCard>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Recent activity
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Latest requested corporate rides in the
              selected period.
            </p>
          </div>
          <Link
            to="/company-rides"
            className="btn-primary"
          >
            View all rides
          </Link>
        </div>
        {recentRidesQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Loading recent activity...
          </p>
        ) : (recentRidesQuery.data?.rides.length ?? 0) ===
          0 ? (
          <p className="mt-3 rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            No rides in the selected period.
          </p>
        ) : (
          <TableSurface id="table-corporate-recent-rides">
            <StandardTable className="w-full min-w-[760px] text-sm">
              <StandardTableHead>
                <tr>
                  <StandardHeadCell>
                    Requested
                  </StandardHeadCell>
                  <StandardHeadCell>
                    Employee
                  </StandardHeadCell>
                  <StandardHeadCell>Route</StandardHeadCell>
                  <StandardHeadCell>
                    Driver
                  </StandardHeadCell>
                  <StandardHeadCell>
                    Status
                  </StandardHeadCell>
                  <StandardHeadCell className="text-right">
                    Fare
                  </StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {recentRidesQuery.data?.rides.map(
                  (ride) => (
                    <tr
                      key={ride.rideId}
                      className="hover:bg-muted/40"
                    >
                      <td
                        data-sort-type="date"
                        data-sort-value={
                          ride.requestedAt ?? ''
                        }
                        className="px-4 py-2 text-xs font-mono"
                      >
                        {formatDate(ride.requestedAt)}
                      </td>
                      <td className="px-4 py-2">
                        {ride.riderId ? (
                          <Link
                            className="text-sm font-medium text-blue-600 underline dark:text-blue-400"
                            to={`/company-employees?userId=${encodeURIComponent(ride.riderId)}`}
                          >
                            {ride.riderName}
                          </Link>
                        ) : (
                          <p className="text-sm font-medium">
                            {ride.riderName}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {ride.riderDepartment ??
                            'Unassigned'}
                        </p>
                      </td>
                      <td className="max-w-[220px] px-4 py-2 text-xs">
                        <p className="truncate">
                          {ride.pickupAddress}
                        </p>
                        <p className="truncate text-muted-foreground">
                          to {ride.dropoffAddress}
                        </p>
                      </td>
                      <td className="px-4 py-2 text-xs">
                        {ride.driverId &&
                        ride.driverName ? (
                          <Link
                            className="text-blue-600 underline dark:text-blue-400"
                            to={`/company-drivers?driverId=${encodeURIComponent(ride.driverId)}`}
                          >
                            {ride.driverName}
                          </Link>
                        ) : (
                          (ride.driverName ?? 'Unassigned')
                        )}
                      </td>
                      <td className="px-4 py-2">
                        <StatusPill status={ride.status}>
                          {formatStatus(ride.status)}
                        </StatusPill>
                      </td>
                      <td className="px-4 py-2 text-right text-sm font-medium">
                        {ride.fare == null
                          ? '—'
                          : formatMK(ride.fare)}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </StandardTable>
          </TableSurface>
        )}
      </DataCard>
    </div>
  );
}
