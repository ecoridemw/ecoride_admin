import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  getAdminCompanyHealth,
  getAdminCompanyOverview,
  getCompanyCalendarTasks,
} from '../api';
import type {
  CorporateBillingSummary,
  CorporateReportingQuery,
} from '../types';
import { useAuth } from '../context/auth-context';
import { adminQueryKeys } from '../utils/admin-query';
import { formatDate, formatMK, formatStatus } from '../utils/formatters';
import {
  formatCorporatePeriod,
  getCorporatePeriodQuery,
  type CorporatePeriodPreset,
} from '../utils/corporate-reporting';
import { CorporatePeriodControls } from './corporate-period-controls';
import {
  DataCard,
  MetricCard,
  MetricsGrid,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from './data-page-primitives';
import { DataState } from './data-state';
import { InlineNotice } from './inline-notice';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { StatusPill } from './status-pill';
import { CalendarTaskDrawer } from './calendar-task-drawer';

const usageLabels: Record<string, string> = {
  previously_used_no_recent_ride: 'Previously used · no completion in 30 days',
  no_recorded_completed_company_ride: 'No recorded completed company ride',
  unknown_history: 'History unavailable or incomplete',
};

export function CorporateAccountHealthSection({
  companyId,
  companyName,
  billing,
  billingUnavailable,
}: {
  companyId: string;
  companyName: string;
  billing?: CorporateBillingSummary;
  billingUnavailable: boolean;
}) {
  const { user } = useAuth();
  const [preset, setPreset] = useState<CorporatePeriodPreset>('this_month');
  const [period, setPeriod] = useState<CorporateReportingQuery>(() =>
    getCorporatePeriodQuery('this_month'),
  );
  const [drawer, setDrawer] = useState<{
    mode: 'create' | 'edit';
    taskId?: string;
  } | null>(null);
  const validPeriod = Boolean(
    period.from && period.to && period.from <= period.to,
  );
  const healthQuery = useQuery({
    queryKey: adminQueryKeys.corporate.health(
      user?.id ?? '',
      companyId,
      period,
    ),
    queryFn: ({ signal }) => getAdminCompanyHealth(companyId, period, signal),
    enabled: validPeriod,
  });
  const overviewQuery = useQuery({
    queryKey: adminQueryKeys.corporate.overview(
      user?.id ?? '',
      companyId,
      period,
    ),
    queryFn: ({ signal }) => getAdminCompanyOverview(companyId, period, signal),
    enabled: validPeriod,
  });
  const tasksQuery = useQuery({
    queryKey: adminQueryKeys.calendar.companyTasks(user?.id ?? '', companyId),
    queryFn: ({ signal }) => getCompanyCalendarTasks(companyId, signal),
  });
  // Never render a response from another company, even during navigation/refetch.
  const health =
    validPeriod && healthQuery.data?.companyId === companyId
      ? healthQuery.data
      : undefined;
  const overview =
    validPeriod && overviewQuery.data?.companyId === companyId
      ? overviewQuery.data
      : undefined;
  const tasks =
    tasksQuery.data?.companyId === companyId
      ? tasksQuery.data.items.filter((task) => task.companyId === companyId)
      : undefined;
  const next = tasks?.[0];

  return (
    <DataCard
      id="corporate-account-health"
      className="border-t border-border pt-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 max-sm:w-full">
          <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
            Account health
          </h2>
          <p className="text-xs text-muted-foreground">
            Usage, payment attention and visible follow-ups for {companyName}.
          </p>
        </div>
        <CorporatePeriodControls
          query={period}
          preset={preset}
          onPresetChange={setPreset}
          onQueryChange={setPeriod}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {formatCorporatePeriod(period)} · Malawi time · Ride creation date.
        Usage counts require recorded company evidence.
      </p>
      {!validPeriod ? (
        <InlineNotice tone="error">
          Choose both dates in chronological order.
        </InlineNotice>
      ) : healthQuery.isError || (healthQuery.isSuccess && !health) ? (
        <InlineNotice
          tone="error"
          action={{
            label: 'Retry account usage',
            onClick: () => void healthQuery.refetch(),
          }}
        >
          Account usage could not be loaded. Your access or the company may have
          changed.
        </InlineNotice>
      ) : !health ? (
        <DataState
          kind="loading"
          label="Loading account usage…"
        />
      ) : (
        <>
          <MetricsGrid>
            <MetricCard
              label="Completed company rides"
              value={health.completedRides.toLocaleString()}
              note={
                <span className="max-sm:hidden">{`${health.previousCompletedRides.toLocaleString()} in the equal-duration preceding period${health.previousCompletedRides === 0 ? ' · No prior comparison baseline' : ''}`}</span>
              }
            />
            <MetricCard
              label="Company requests"
              value={health.requestedRides.toLocaleString()}
              note={
                <span className="max-sm:hidden">{`${health.openRides.toLocaleString()} currently open in this cohort`}</span>
              }
            />
            <MetricCard
              label="Enabled employee records"
              value={health.enabledEmployees.toLocaleString()}
              note={
                <span className="max-sm:hidden">{`${health.linkedEnabledEmployees.toLocaleString()} linked · ${health.unlinkedEnabledEmployees.toLocaleString()} unlinked`}</span>
              }
            />
            <MetricCard
              label="Employees with completed rides"
              value={health.employeesWithCompletedRides.toLocaleString()}
              note={
                <span className="max-sm:hidden">
                  Distinct recorded employees in this cohort; may include former
                  or disabled employees
                </span>
              }
            />
          </MetricsGrid>
          <div className="space-y-2 text-xs text-muted-foreground">
            <p>
              {health.noRecentCompletedRideEmployees} enabled, linked employees
              have no recorded company completion in the trailing 30 days:{' '}
              {health.previouslyUsedNoRecentRideEmployees} previously used;{' '}
              {health.neverRecordedCompletedRideEmployees} have no recorded
              completed company ride. This does not establish that an employee
              has never used Ecoride.
            </p>
            <p>
              {health.unknownUsageHistoryEmployees} have incomplete usage
              history; {health.disabledLinkedAccounts} linked consumer accounts
              are disabled. Unknown history is excluded from the no-recent-use
              count.
            </p>
            <p>
              Attribution coverage: {health.unattributedRidesInPeriod} candidate
              rides unknown, including{' '}
              {health.conflictingAffiliationRidesInPeriod} with conflicting
              company evidence; {health.differentRecordedCompanyRidesInPeriod}{' '}
              belong to another recorded company. Current employee membership
              alone is not historical evidence.
            </p>
          </div>
          <details>
            <summary className="cursor-pointer text-xs font-medium text-foreground">
              Employee usage details · up to 20 records
            </summary>
            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobile={
                health.employeeUsage.length ? (
                  health.employeeUsage.map((employee) => (
                    <div
                      key={employee.corporateUserId}
                      className="admin-mobile-data-card"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-xs font-medium text-foreground">
                            {employee.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {employee.department || '—'}
                          </p>
                        </div>
                        <StatusPill
                          status={
                            employee.linkedAccountDisabled
                              ? 'disabled'
                              : 'linked'
                          }
                        />
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="min-w-0">
                          <p className="admin-mobile-stat-label">
                            Recorded usage
                          </p>
                          <p className="admin-mobile-stat-value break-words">
                            {usageLabels[employee.state] ?? 'Usage unavailable'}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="admin-mobile-stat-label">
                            Last recorded completion
                          </p>
                          <p className="admin-mobile-stat-value font-mono">
                            {employee.lastRecordedCompletionAt
                              ? formatDate(employee.lastRecordedCompletionAt, {
                                  mode: 'dateTime',
                                })
                              : 'Unavailable'}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <DataState
                    kind="empty"
                    title="No employee usage attention records."
                  />
                )
              }
              desktop={
                <TableSurface>
                  <StandardTable
                    id="company-health-employees"
                    className="min-w-[680px] text-xs"
                  >
                    <StandardTableHead>
                      <tr>
                        {[
                          'Employee',
                          'Department',
                          'Recorded usage',
                          'Last recorded completion',
                          'Linked account',
                        ].map((label) => (
                          <StandardHeadCell key={label}>
                            {label}
                          </StandardHeadCell>
                        ))}
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {health.employeeUsage.map((employee) => (
                        <tr key={employee.corporateUserId}>
                          <td className="px-4 py-2 break-words">
                            {employee.name}
                          </td>
                          <td className="px-4 py-2 break-words">
                            {employee.department || '—'}
                          </td>
                          <td className="px-4 py-2">
                            {usageLabels[employee.state] ?? 'Usage unavailable'}
                          </td>
                          <td className="px-4 py-2">
                            {employee.lastRecordedCompletionAt
                              ? formatDate(employee.lastRecordedCompletionAt, {
                                  mode: 'dateTime',
                                })
                              : 'Unavailable'}
                          </td>
                          <td className="px-4 py-2">
                            <StatusPill
                              status={
                                employee.linkedAccountDisabled
                                  ? 'disabled'
                                  : 'linked'
                              }
                            />
                          </td>
                        </tr>
                      ))}
                      {!health.employeeUsage.length ? (
                        <tr>
                          <td colSpan={5}>
                            <DataState
                              kind="empty"
                              title="No employee usage attention records."
                            />
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          </details>
          <div className="border-t border-border pt-4">
            <h3 className="admin-text-section mb-3 max-sm:border-b max-sm:border-border max-sm:pb-2">
              Payment attention · current balances
            </h3>
            <MetricsGrid extraClass="">
              <MetricCard
                label="Overdue invoice balance"
                value={formatMK(health.overdueInvoiceBalanceMwk)}
                note={
                  <span className="max-sm:hidden">{`${health.overdueInvoiceCount} non-void invoices with an unpaid balance and past due date`}</span>
                }
              />
              <MetricCard
                label="Pending company transfers"
                value={formatMK(health.pendingTransferAmountMwk)}
                note={
                  <span className="max-sm:hidden">{`${health.pendingTransferCount} pending · not cleared or available credit`}</span>
                }
              />
              <MetricCard
                label="Current account balance"
                value={
                  billing ? formatMK(billing.currentBalance) : 'Unavailable'
                }
                note={
                  <span className="max-sm:hidden">
                    Existing billing balance, independent of ride period
                  </span>
                }
              />
              <MetricCard
                label="Unapplied cleared credit"
                value={
                  billing ? formatMK(billing.unappliedCredit) : 'Unavailable'
                }
                note={
                  <span className="max-sm:hidden">
                    Cleared payment credit awaiting allocation
                  </span>
                }
              />
            </MetricsGrid>
            <p className="mt-3 text-xs text-muted-foreground">
              {health.outstandingInvoicesWithoutDueDate} outstanding invoices
              have no due date. Invoice attention is current as of{' '}
              {formatDate(health.generatedAt, {
                mode: 'dateTime',
              })}
              , independently of the selected ride period.
              {billingUnavailable
                ? ' Billing balances could not be loaded.'
                : ''}
            </p>
          </div>
          <div className="space-y-3 border-t border-border pt-4">
            <h3 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Tracked open cases · {health.trackedOpenCaseCount}
            </h3>
            <p className="text-xs text-muted-foreground">
              Explicit ride/company evidence only. This is not a count of all
              complaints; up to 10 earliest open cases are shown.
            </p>
            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobile={
                health.trackedCases.length ? (
                  health.trackedCases
                    .filter((item) => item.companyId === companyId)
                    .map((item) => (
                      <div
                        key={item.id}
                        className="admin-mobile-data-card"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              className="admin-touch-target inline-flex items-center text-xs text-primary hover:underline"
                              to={`/criticality?case=${encodeURIComponent(item.id)}`}
                            >
                              Case #{item.caseNumber}
                            </Link>
                            <p className="text-xs text-muted-foreground">
                              {formatDate(item.createdAt)}
                            </p>
                          </div>
                          <StatusPill status={item.status}>
                            {formatStatus(item.status)}
                          </StatusPill>
                        </div>
                        <p className="mt-1 break-words text-xs text-foreground">
                          {item.summary}
                        </p>
                        <p className="break-words text-xs text-muted-foreground">
                          {formatStatus(item.evidenceSource)}
                        </p>
                      </div>
                    ))
                ) : (
                  <DataState
                    kind="empty"
                    title="No explicitly linked open cases."
                  />
                )
              }
              desktop={
                <TableSurface>
                  <StandardTable
                    id="company-health-cases"
                    className="min-w-[660px] text-xs"
                  >
                    <StandardTableHead>
                      <tr>
                        {['Case', 'Summary', 'Status', 'Company evidence'].map(
                          (label) => (
                            <StandardHeadCell key={label}>
                              {label}
                            </StandardHeadCell>
                          ),
                        )}
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {health.trackedCases
                        .filter((item) => item.companyId === companyId)
                        .map((item) => (
                          <tr key={item.id}>
                            <td className="px-4 py-2">
                              <Link
                                className="text-primary hover:underline"
                                to={`/criticality?case=${encodeURIComponent(item.id)}`}
                              >
                                Case #{item.caseNumber}
                              </Link>
                              <p className="text-muted-foreground">
                                {formatDate(item.createdAt)}
                              </p>
                            </td>
                            <td className="px-4 py-2 break-words">
                              {item.summary}
                            </td>
                            <td className="px-4 py-2">
                              <StatusPill status={item.status}>
                                {formatStatus(item.status)}
                              </StatusPill>
                            </td>
                            <td className="px-4 py-2 break-words">
                              {formatStatus(item.evidenceSource)}
                            </td>
                          </tr>
                        ))}
                      {!health.trackedCases.length ? (
                        <tr>
                          <td colSpan={4}>
                            <DataState
                              kind="empty"
                              title="No explicitly linked open cases."
                            />
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          </div>
          <details className="border-t border-border pt-3">
            <summary className="cursor-pointer text-xs font-medium">
              Existing employee-linked report and evidence notes
            </summary>
            <div className="mt-3 space-y-2 text-xs text-muted-foreground">
              <p>
                The existing corporate report follows employees currently linked
                to this company. Its figures can differ from historical company
                evidence above. Both use ride creation dates.
              </p>
              {overview ? (
                <>
                  <p>
                    Employee-linked report: {overview.completedRides.value}{' '}
                    completed rides, {formatMK(overview.totalSpend.value)}{' '}
                    recorded ride spend. Recorded ride spend is not cleared
                    payment or invoice settlement.
                  </p>
                  <ResponsiveDataSurface
                    className="border-0 bg-transparent shadow-none"
                    mobile={overview.trend.map((day) => (
                      <div
                        key={day.date}
                        className="admin-mobile-data-card"
                      >
                        <p className="text-xs font-medium text-foreground">
                          {formatDate(day.date)}
                        </p>
                        <div className="mt-2 grid grid-cols-3 gap-2">
                          <div className="min-w-0">
                            <p className="admin-mobile-stat-label">Requests</p>
                            <p className="admin-mobile-stat-value">
                              {day.rides}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="admin-mobile-stat-label">Completed</p>
                            <p className="admin-mobile-stat-value">
                              {day.completedRides}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="admin-mobile-stat-label">Spend</p>
                            <p className="admin-mobile-stat-value">
                              {formatMK(day.spend)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                    desktop={
                      <TableSurface>
                        <StandardTable
                          id="company-employee-linked-trend"
                          className="min-w-[460px] text-xs"
                        >
                          <StandardTableHead>
                            <tr>
                              <StandardHeadCell>
                                Day · Malawi time
                              </StandardHeadCell>
                              <StandardHeadCell numeric>
                                Requests
                              </StandardHeadCell>
                              <StandardHeadCell numeric>
                                Completed
                              </StandardHeadCell>
                              <StandardHeadCell numeric>
                                Recorded spend
                              </StandardHeadCell>
                            </tr>
                          </StandardTableHead>
                          <tbody className="divide-y divide-border">
                            {overview.trend.map((day) => (
                              <tr key={day.date}>
                                <td className="px-4 py-2">
                                  {formatDate(day.date)}
                                </td>
                                <td
                                  className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}
                                >
                                  {day.rides}
                                </td>
                                <td
                                  className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}
                                >
                                  {day.completedRides}
                                </td>
                                <td
                                  className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}
                                >
                                  {formatMK(day.spend)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </StandardTable>
                      </TableSurface>
                    }
                  />
                </>
              ) : overviewQuery.isError ? (
                <p>
                  Existing employee-linked report unavailable.{' '}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void overviewQuery.refetch()}
                  >
                    Retry report
                  </button>
                </p>
              ) : (
                <p>Loading existing employee-linked report…</p>
              )}
              {health.evidenceNotes.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </div>
          </details>
        </>
      )}
      <div className="space-y-3 border-t border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2 max-sm:w-full">
            Company follow-ups visible to you
          </h3>
          <button
            type="button"
            className="btn-green"
            disabled={!tasksQuery.isSuccess || !tasks}
            onClick={() => setDrawer({ mode: 'create' })}
          >
            Add company follow-up
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Scheduled and in-progress tasks, earliest first, including overdue
          tasks. Your calendar permissions apply; other private tasks are
          excluded.
        </p>
        {tasksQuery.isError || (tasksQuery.isSuccess && !tasks) ? (
          <InlineNotice
            tone="error"
            action={{
              label: 'Retry follow-ups',
              onClick: () => void tasksQuery.refetch(),
            }}
          >
            Visible company follow-ups could not be loaded.
          </InlineNotice>
        ) : !tasks ? (
          <DataState
            kind="loading"
            label="Loading visible follow-ups…"
          />
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              {tasksQuery.data?.totalVisible} visible active tasks · showing up
              to 20.
              {next
                ? ` Next visible follow-up: ${next.title}, ${formatDate(next.startAt, { mode: 'dateTime' })}, owner ${next.ownerAdminName}.`
                : ' No visible active company follow-up.'}
            </p>
            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobile={
                tasks.length ? (
                  tasks.map((task) => (
                    <div
                      key={task.id}
                      className="admin-mobile-data-card"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-xs font-medium text-foreground">
                            {task.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {task.ownerAdminName}
                          </p>
                        </div>
                        <StatusPill status={task.status} />
                      </div>
                      <p className="mt-1 text-xs font-mono text-muted-foreground">
                        {formatDate(task.startAt, {
                          mode: 'dateTime',
                        })}
                        {dayjs(task.startAt).isBefore(dayjs())
                          ? ' · Past start date'
                          : ''}
                      </p>
                      <button
                        type="button"
                        className="btn-secondary mt-2"
                        onClick={() =>
                          setDrawer({
                            mode: 'edit',
                            taskId: task.id,
                          })
                        }
                      >
                        {task.canEdit ? 'Edit task' : 'View task'}
                      </button>
                    </div>
                  ))
                ) : (
                  <DataState
                    kind="empty"
                    title="No visible active company tasks."
                  />
                )
              }
              desktop={
                <TableSurface>
                  <StandardTable
                    id="company-follow-ups"
                    className="min-w-[620px] text-xs"
                  >
                    <StandardTableHead>
                      <tr>
                        {['Task', 'Start', 'Owner', 'Status'].map((label) => (
                          <StandardHeadCell key={label}>
                            {label}
                          </StandardHeadCell>
                        ))}
                        <StandardActionsHead className="!w-[120px]">
                          Action
                        </StandardActionsHead>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {tasks.map((task) => (
                        <tr key={task.id}>
                          <td className="px-4 py-2 break-words">
                            {task.title}
                          </td>
                          <td className="px-4 py-2">
                            {formatDate(task.startAt, {
                              mode: 'dateTime',
                            })}
                            {dayjs(task.startAt).isBefore(dayjs()) ? (
                              <p className="text-muted-foreground">
                                Past start date
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-2 break-words">
                            {task.ownerAdminName}
                          </td>
                          <td className="px-4 py-2">
                            <StatusPill status={task.status} />
                          </td>
                          <StandardActionsCell>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() =>
                                setDrawer({
                                  mode: 'edit',
                                  taskId: task.id,
                                })
                              }
                            >
                              {task.canEdit ? 'Edit task' : 'View task'}
                            </button>
                          </StandardActionsCell>
                        </tr>
                      ))}
                      {!tasks.length ? (
                        <tr>
                          <td colSpan={5}>
                            <DataState
                              kind="empty"
                              title="No visible active company tasks."
                            />
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          </>
        )}
      </div>
      {drawer ? (
        <CalendarTaskDrawer
          {...drawer}
          initialCompanyId={companyId}
          initialCompanyName={companyName}
          onClose={() => setDrawer(null)}
          onSaved={() => setDrawer(null)}
        />
      ) : null}
    </DataCard>
  );
}
