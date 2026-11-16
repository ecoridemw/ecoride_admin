import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link, useNavigate } from 'react-router-dom';
import { getCorporateAdminOverview } from '../../api';
import {
  CorporateHelpButton,
  CorporateHelpPortal,
  CorporatePeriodControls,
  DataCard,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  type CorporateHelpTopic,
} from '../../components';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import { formatMK, toChartNumber } from '../../utils/formatters';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { useCorporateReportingPeriod } from '../../context/corporate-reporting-context';

export default function CorporateAdminDepartmentSpendingPage() {
  const navigate = useNavigate();
  const {
    preset,
    query: period,
    setPreset,
    setQuery: setPeriod,
  } = useCorporateReportingPeriod();
  const [helpTopic, setHelpTopic] = useState<CorporateHelpTopic | null>(null);

  const overviewQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.overview(period),
    queryFn: () => getCorporateAdminOverview(period),
    staleTime: adminPollingTiers.standard,
  });

  const overview = overviewQuery.data;
  if (overviewQuery.isLoading)
    return (
      <div
        className="p-8 text-xs text-muted-foreground max-sm:px-0"
        role="status"
      >
        Loading department analysis...
      </div>
    );
  if (overviewQuery.error || !overview)
    return (
      <div
        className="rounded-md border border-red-200 bg-red-50 p-4 text-xs text-red-700 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-0 max-sm:bg-transparent max-sm:px-0"
        role="alert"
      >
        Unable to load departmental spending.
      </div>
    );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Department Spending"
        subtitle="Compare cost, utilisation, and period-over-period spending by department."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <CorporateHelpButton
              onClick={() => setHelpTopic('cost_centres')}
              label="Department Help"
            />
            <CorporatePeriodControls
              query={period}
              preset={preset}
              onPresetChange={setPreset}
              onQueryChange={setPeriod}
            />
          </div>
        }
      />
      <MetricsGrid>
        <MetricCard
          label="Company spend"
          value={formatMK(overview.totalSpend.value)}
          note={
            <span className="max-sm:hidden">
              {overview.totalRides.value.toLocaleString()} requested rides
            </span>
          }
        />
        <MetricCard
          label="Average fare"
          value={formatMK(overview.averageFare)}
          note={<span className="max-sm:hidden">completed rides only</span>}
        />
        <MetricCard
          label="Completed distance"
          value={`${overview.totalDistanceKm.toFixed(1)} km`}
          note={<span className="max-sm:hidden">selected period</span>}
        />
        <MetricCard
          label="Departments"
          value={overview.departments.length.toLocaleString()}
          note={
            <span className="max-sm:hidden">active employee departments</span>
          }
        />
      </MetricsGrid>

      <DataCard>
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 max-sm:w-full">
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Spending comparison
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Top departments by completed-ride spend.
            </p>
          </div>
          <Link
            to="/company-employees"
            className="btn-primary"
          >
            Manage employees
          </Link>
        </div>
        <div className="mt-3 h-[320px] max-sm:h-[220px]">
          <ResponsiveContainer
            width="100%"
            height="100%"
          >
            <BarChart
              data={overview.departments}
              margin={{
                top: 10,
                right: 10,
                left: 0,
                bottom: 0,
              }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--admin-chart-grid)"
                vertical={false}
              />
              <XAxis
                dataKey="department"
                tick={{ fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                interval={0}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip formatter={(value) => formatMK(toChartNumber(value))} />
              <Bar
                dataKey="totalSpend"
                name="Spend"
                fill="#2c9c8e"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </DataCard>

      <DataCard>
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 max-sm:w-full">
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Department detail
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Select a department to inspect its people or rides.
            </p>
          </div>
        </div>
        {overview.departments.length === 0 ? (
          <p className="mt-3 rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground max-sm:!rounded-none max-sm:border-0 max-sm:px-0">
            No department activity in this period.
          </p>
        ) : (
          <ResponsiveDataSurface
            className="mt-3 border-0 bg-transparent shadow-none"
            mobile={overview.departments.map((department) => (
              <div
                key={department.department}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-xs font-medium text-foreground">
                      {department.department}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {department.employeeCount.toLocaleString()} employees ·{' '}
                      {department.rideCount.toLocaleString()} rides
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary shrink-0 py-1 px-2.5 text-xs"
                    onClick={() =>
                      navigate(
                        `/company-rides?department=${encodeURIComponent(department.department)}`,
                      )
                    }
                  >
                    View rides
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Spend</p>
                    <p className="admin-mobile-stat-value font-medium">
                      {formatMK(department.totalSpend)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Avg fare</p>
                    <p className="admin-mobile-stat-value">
                      {formatMK(department.averageFare)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Share</p>
                    <p className="admin-mobile-stat-value">
                      {department.spendSharePercent.toFixed(1)}%
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Prior period</p>
                    <p
                      className={`admin-mobile-stat-value ${
                        department.spendChangePercent > 0
                          ? 'text-emerald-700 font-medium'
                          : department.spendChangePercent < 0
                            ? 'text-red-700 font-medium'
                            : ''
                      }`}
                    >
                      {department.spendChangePercent > 0 ? '+' : ''}
                      {department.spendChangePercent.toFixed(1)}%
                    </p>
                  </div>
                </div>
              </div>
            ))}
            desktop={
              <TableSurface id="table-corporate-department-spending">
                <StandardTable className="w-full min-w-[900px] text-xs">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell>Department</StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Employees
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Rides
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Avg fare
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Spend
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Share
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Prior period
                      </StandardHeadCell>
                      <StandardHeadCell className={TABLE_STYLE_ROW_ACTIONS}>
                        Actions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {overview.departments.map((department) => (
                      <tr
                        key={department.department}
                        className="hover:bg-muted/40 transition-colors"
                      >
                        <td className="px-4 py-2.5 font-medium">
                          {department.department}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">
                          {department.employeeCount.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs">
                          {department.rideCount.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {formatMK(department.averageFare)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-medium">
                          {formatMK(department.totalSpend)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {department.spendSharePercent.toFixed(1)}%
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right ${
                            department.spendChangePercent > 0
                              ? 'text-emerald-700 font-medium'
                              : department.spendChangePercent < 0
                                ? 'text-red-700 font-medium'
                                : ''
                          }`}
                        >
                          {department.spendChangePercent > 0 ? '+' : ''}
                          {department.spendChangePercent.toFixed(1)}%
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            className="btn-secondary py-1 px-2.5 text-xs"
                            onClick={() =>
                              navigate(
                                `/company-rides?department=${encodeURIComponent(department.department)}`,
                              )
                            }
                          >
                            View rides
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
      </DataCard>

      <CorporateHelpPortal
        topic={helpTopic}
        isOpen={Boolean(helpTopic)}
        onClose={() => setHelpTopic(null)}
      />
    </div>
  );
}
