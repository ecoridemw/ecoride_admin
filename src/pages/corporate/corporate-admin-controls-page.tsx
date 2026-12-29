import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BorderedPageSection,
  CorporateHelpButton,
  CheckboxField,
  CorporatePeriodControls,
  CorporateHelpPortal,
  DataCard,
  DataState,
  DateInputField,
  DepartmentSelector,
  InlineNotice,
  NumberInputField,
  PageHeader,
  SelectorMenu,
  StatusPill,
  TextInputField,
  type CorporateHelpTopic,
  type SelectorMenuOption,
} from '../../components';
import {
  decideCorporateApproval,
  getCorporateAdminDepartmentSpending,
  getCorporateAdminEmployees,
  getCorporateApprovals,
  getCorporateBudgets,
  getCorporateCostCentres,
  getCorporatePolicy,
  saveCorporateBudget,
  saveCorporateCostCentre,
  saveCorporatePolicy,
  getUserFacingError,
} from '../../api';
import type { CorporatePolicy } from '../../types';
import { FORM_LABEL_CLASS } from '../../components/form-controls';
import { adminQueryKeys } from '../../utils/admin-query';
import { getActionError } from '../../utils/answer-limit';
import { formatDate, formatMoney } from '../../utils/formatters';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { useCorporateReportingPeriod } from '../../context/corporate-reporting-context';

const defaultPolicy: CorporatePolicy = {
  allowedRideTypes: ['ecoride_corporate'],
  pickupZones: [],
  destinationZones: [],
  allowedDays: [1, 2, 3, 4, 5],
  allowAirport: true,
  allowIntercity: false,
  allowAfterHours: false,
  allowWeekends: false,
  enablePerRideDetails: false,
  requireCostCentre: false,
  requireProjectCode: false,
  requireRidePurpose: false,
  vatRate: 0.175,
  isActive: true,
};

const scopeOptions: SelectorMenuOption[] = [
  {
    value: 'company',
    label: 'Company',
    description: 'Applies to entire company expenditure',
  },
  {
    value: 'department',
    label: 'Department',
    description: 'Applies to a specific department',
  },
  {
    value: 'employee',
    label: 'Employee',
    description: 'Applies to individual employee spending',
  },
  {
    value: 'project',
    label: 'Project',
    description: 'Applies to a project code or cost centre',
  },
];

const controlOptions: SelectorMenuOption[] = [
  {
    value: 'warn',
    label: 'Warn',
    description: 'Notifies admins & employee; permits ride',
  },
  {
    value: 'block',
    label: 'Hard stop',
    description: 'Blocks new corporate bookings at 100% limit',
  },
];

export default function CorporateAdminControlsPage() {
  const queryClient = useQueryClient();
  const {
    preset,
    query: reportingPeriod,
    setPreset,
    setQuery: setReportingPeriod,
  } = useCorporateReportingPeriod();

  const policyQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.policy,
    queryFn: getCorporatePolicy,
  });
  const centresQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.costCentres,
    queryFn: getCorporateCostCentres,
  });
  const budgetsQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.budgets,
    queryFn: getCorporateBudgets,
  });
  const approvalsQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.approvals('pending'),
    queryFn: () => getCorporateApprovals('pending'),
  });
  const employeesQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.employees({
      page: 1,
      pageSize: 100,
    }),
    queryFn: () =>
      getCorporateAdminEmployees({
        page: 1,
        pageSize: 100,
      }),
  });
  const spendingQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.spending(reportingPeriod),
    queryFn: () => getCorporateAdminDepartmentSpending(reportingPeriod),
  });

  const [helpTopic, setHelpTopic] = useState<CorporateHelpTopic | null>(null);

  const [policy, setPolicy] = useState(defaultPolicy);
  const [centre, setCentre] = useState({
    code: '',
    name: '',
    department: '',
    projectCode: '',
    monthlyBudget: '',
  });

  const now = new Date();
  const [budget, setBudget] = useState({
    scopeType: 'company' as const,
    scopeReference: '',
    limitAmount: '',
    controlMode: 'warn' as const,
    periodStart: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`,
    periodEnd: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()).padStart(2, '0')}`,
  });

  const scopeDropdown = useDropdownMenu();
  const controlDropdown = useDropdownMenu();

  // Deduplicate and aggregate departments in scope
  const preloadedDepartments = useMemo(() => {
    const list: string[] = [];
    if (employeesQuery.data?.users) {
      employeesQuery.data.users.forEach((u) => {
        if (u.department) list.push(u.department);
      });
    }
    if (spendingQuery.data?.departments) {
      spendingQuery.data.departments.forEach((d) => {
        if (d.department) list.push(d.department);
      });
    }
    if (centresQuery.data) {
      centresQuery.data.forEach((c) => {
        if (c.department) list.push(c.department);
      });
    }
    return Array.from(new Set(list)).sort();
  }, [employeesQuery.data, spendingQuery.data, centresQuery.data]);

  useEffect(() => {
    if (policyQuery.data) {
      setPolicy({
        ...policyQuery.data,
        enablePerRideDetails: policyQuery.data.enablePerRideDetails ?? false,
      });
    }
  }, [policyQuery.data]);

  const policyMutation = useMutation({
    mutationFn: saveCorporatePolicy,
    onSuccess: (data) => {
      setPolicy({
        ...data,
        enablePerRideDetails: data.enablePerRideDetails ?? false,
      });
      queryClient.setQueryData(adminQueryKeys.corporateAdmin.policy, data);
    },
  });

  const centreMutation = useMutation({
    mutationFn: saveCorporateCostCentre,
    onSuccess: () => {
      setCentre({
        code: '',
        name: '',
        department: '',
        projectCode: '',
        monthlyBudget: '',
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.costCentres,
      });
    },
    onError: () =>
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.costCentres,
      }),
  });

  const budgetMutation = useMutation({
    mutationFn: saveCorporateBudget,
    onSettled: () =>
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.budgets,
      }),
  });

  const approvalMutation = useMutation({
    mutationFn: ({
      id,
      decision,
    }: {
      id: string;
      decision: 'approved' | 'rejected';
    }) => decideCorporateApproval(id, decision),
    onSettled: () =>
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.approvals('pending'),
      }),
  });

  const toggle = (key: keyof CorporatePolicy) =>
    setPolicy((current) => ({
      ...current,
      [key]: !current[key],
    }));

  return (
    <div className="space-y-4">
      <BorderedPageSection
        dividers="bottom"
        padding="none"
        className="pb-2"
      >
        <PageHeader
          title="Policies & Cost controls"
          subtitle="Set company travel rules, cost centre coding, budget limits, and approval decision rules."
          right={
            <div className="flex flex-wrap items-center gap-2">
              {/* <CorporateHelpButton onClick={() => setHelpTopic("budget_controls")} label="Department Help" /> */}
              <CorporatePeriodControls
                query={reportingPeriod}
                preset={preset}
                onPresetChange={setPreset}
                onQueryChange={setReportingPeriod}
              />
            </div>
          }
        />
      </BorderedPageSection>

      {/* Travel Policy Section */}
      <DataCard
        id="table-corporate-travel-policy"
        className="-mb-4"
      >
        {/* <div className="border border-border p-4 rounded-lg"> */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 max-sm:min-w-0 max-sm:flex-1">
            <div className="max-sm:min-w-0 max-sm:flex-1">
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                Travel policy
              </h2>
              <p className="mt-0 text-xs text-foreground">
                Rules enforced by the API during fare calculation and dispatch.
              </p>
            </div>
          </div>
          <StatusPill tone={policy.isActive ? 'success' : 'warning'}>
            {policy.isActive ? 'Active' : 'Paused'}
          </StatusPill>
        </div>

        <div className="mt-4 grid gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-3">
          <NumberInputField
            label="Maximum fare (MWK)"
            value={policy.maximumFare}
            onChange={(value) => setPolicy({ ...policy, maximumFare: value })}
          />
          <NumberInputField
            label="Maximum distance (km)"
            value={policy.maximumDistanceKm}
            onChange={(value) =>
              setPolicy({
                ...policy,
                maximumDistanceKm: value,
              })
            }
          />
          <NumberInputField
            label="Maximum surge multiplier"
            value={policy.maximumSurgeMultiplier}
            onChange={(value) =>
              setPolicy({
                ...policy,
                maximumSurgeMultiplier: value,
              })
            }
          />
          <NumberInputField
            label="Approval threshold (MWK)"
            value={policy.approvalFareThreshold}
            onChange={(value) =>
              setPolicy({
                ...policy,
                approvalFareThreshold: value,
              })
            }
          />
          <DateInputField
            label="Earliest pickup"
            type="time"
            value={policy.earliestPickupTime?.slice(0, 5) ?? ''}
            onChange={(value) =>
              setPolicy({
                ...policy,
                earliestPickupTime: value || undefined,
              })
            }
          />
          <DateInputField
            label="Latest pickup"
            type="time"
            value={policy.latestPickupTime?.slice(0, 5) ?? ''}
            onChange={(value) =>
              setPolicy({
                ...policy,
                latestPickupTime: value || undefined,
              })
            }
          />
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="flex flex-col">
            <TextInputField
              label="Allowed pickup zones (please use comma separated values)"
              value={policy.pickupZones.join(', ')}
              onChange={(value) =>
                setPolicy({
                  ...policy,
                  pickupZones: splitList(value),
                })
              }
            />
            <p className="mt-1 text-xs text-teal-600">
              *eg. Blantyre CBD, Ekhaya.
            </p>
          </div>
          <div className="flex flex-col">
            <TextInputField
              label="Allowed destination zones (please use comma separated values)"
              value={policy.destinationZones.join(', ')}
              onChange={(value) =>
                setPolicy({
                  ...policy,
                  destinationZones: splitList(value),
                })
              }
            />
            <p className="mt-1 text-xs text-teal-600">
              *eg. Blantyre CBD, Ekhaya.
            </p>
          </div>
        </div>

        <fieldset className="mt-4">
          <legend className={FORM_LABEL_CLASS}>Allowed pickup days</legend>
          <div className="mt-1 flex flex-wrap gap-2 sm:gap-4">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(
              (label, day) => (
                <CheckboxField
                  key={label}
                  label={label}
                  checked={policy.allowedDays.includes(day)}
                  onChange={() =>
                    setPolicy({
                      ...policy,
                      allowedDays: policy.allowedDays.includes(day)
                        ? policy.allowedDays.filter((item) => item !== day)
                        : [...policy.allowedDays, day].sort(),
                    })
                  }
                />
              ),
            )}
          </div>
        </fieldset>

        {/* <p className="mt-4 text-xs text-foreground">
          Ride type is fixed to <span className="font-medium">Ecoride Corporate</span>. Zone rules match
          locality labels supplied by the rider app.
        </p> */}

        <div className="mt-4">
          <CheckboxField
            label="Should riders have to enter ride descriptions for review?"
            checked={policy.enablePerRideDetails}
            onChange={(checked) =>
              setPolicy((current) => ({
                ...current,
                enablePerRideDetails: checked,
              }))
            }
          />
          <p className="mt-1 text-xs text-teal-600">
            *Shows the full ride-purpose and accounting form before every
            corporate booking. Leave this off to avoid extra booking steps
            unless a specific required field below is enabled.
          </p>
        </div>

        <fieldset className="mt-4">
          <legend className={FORM_LABEL_CLASS}>Other policy rules</legend>
          <div className="mt-1 grid gap-2 grid-cols-2 lg:grid-cols-8">
            {(
              [
                ['allowAirport', 'Airport rides'],
                ['allowIntercity', 'Intercity rides'],
                ['allowAfterHours', 'After-hours rides'],
                ['allowWeekends', 'Weekend rides'],
                ['requireCostCentre', 'Require cost centre'],
                ['requireProjectCode', 'Require project code'],
                ['requireRidePurpose', 'Require ride purpose'],
                ['isActive', 'Policy active'],
              ] as const
            ).map(([key, label]) => (
              <CheckboxField
                key={key}
                label={label}
                checked={Boolean(policy[key])}
                onChange={() => toggle(key)}
              />
            ))}
          </div>
        </fieldset>

        <button
          className="btn-primary mt-4"
          disabled={policyMutation.isPending}
          onClick={() => policyMutation.mutate(policy)}
        >
          {policyMutation.isPending ? 'Saving…' : 'Save travel policy'}
        </button>
        {policyMutation.isError ? (
          <InlineNotice
            tone="error"
            className="mt-2"
          >
            {getUserFacingError(
              policyMutation.error,
              'The policy could not be saved. Try again.',
            )}
          </InlineNotice>
        ) : null}
        {policyMutation.isSuccess ? (
          <InlineNotice
            tone="success"
            className="mt-2"
          >
            Travel policy saved.
          </InlineNotice>
        ) : null}
        {/* </div> */}
      </DataCard>

      {/* Cost Centres & Projects and Budget Controls Grid */}
      <BorderedPageSection
        dividers="both"
        className="grid lg:gap-10 lg:grid-cols-2"
      >
        {/* Cost Centres & Projects Card */}
        <DataCard id="table-corporate-cost-centres">
          <div>
            <div className="flex items-center justify-between gap-2 max-sm:[&>h2]:flex-1">
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                Cost centres &amp; projects
              </h2>
              {/* <CorporateHelpButton onClick={() => setHelpTopic("cost_centres")} /> */}
            </div>

            <div className="mt-2 grid gap-4 grid-cols-1 sm:grid-cols-2">
              <TextInputField
                label="Code"
                value={centre.code}
                onChange={(value) => setCentre({ ...centre, code: value })}
              />
              <TextInputField
                label="Name"
                value={centre.name}
                onChange={(value) => setCentre({ ...centre, name: value })}
              />

              {/* Upgraded Department Selector Primitive with Preloaded Scope */}
              <DepartmentSelector
                label="Department"
                value={centre.department}
                departments={preloadedDepartments}
                onChange={(val) => setCentre({ ...centre, department: val })}
              />

              <TextInputField
                label="Project code"
                value={centre.projectCode}
                onChange={(value) =>
                  setCentre({
                    ...centre,
                    projectCode: value,
                  })
                }
              />
              <TextInputField
                label="Monthly budget"
                type="number"
                value={centre.monthlyBudget}
                onChange={(value) =>
                  setCentre({
                    ...centre,
                    monthlyBudget: value,
                  })
                }
              />
            </div>

            <button
              className="btn-primary mt-4"
              disabled={
                !centre.code || !centre.name || centreMutation.isPending
              }
              onClick={() =>
                centreMutation.mutate({
                  code: centre.code,
                  name: centre.name,
                  department: centre.department || undefined,
                  projectCode: centre.projectCode || undefined,
                  monthlyBudget: centre.monthlyBudget
                    ? Number(centre.monthlyBudget)
                    : undefined,
                  isActive: true,
                })
              }
            >
              Add cost centre
            </button>
            {centreMutation.isError ? (
              <InlineNotice
                tone="error"
                className="mt-2"
              >
                {getActionError(
                  centreMutation.error,
                  'The cost centre could not be added. Try again.',
                )}
              </InlineNotice>
            ) : null}
          </div>

          <div className="mt-4 divide-y divide-border">
            {centresQuery.data?.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0 break-words">
                  <p className="text-xs font-medium">
                    {item.code} · {item.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.department || 'No department'}
                    {item.projectCode ? ` · ${item.projectCode}` : ''}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium">
                  {item.monthlyBudget
                    ? formatMoney(item.monthlyBudget, 'MWK')
                    : 'No cap'}
                </span>
              </div>
            ))}
          </div>
        </DataCard>

        {/* Budget Controls Card */}
        <DataCard
          id="table-corporate-budgets"
          className="-mt-8 lg:mt-0"
        >
          <div>
            <div className="flex items-center justify-between gap-4 max-sm:[&>h2]:flex-1">
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                Budget controls
              </h2>
              {/* <CorporateHelpButton onClick={() => setHelpTopic("budget_controls")} /> */}
            </div>

            <div className="mt-2 grid gap-4 grid-cols-1 sm:grid-cols-2">
              {/* Upgraded Scope SelectorMenu Primitive */}
              <div className="grid gap-1">
                <span className={FORM_LABEL_CLASS}>Scope</span>
                <SelectorMenu
                  menuRef={scopeDropdown.menuRef}
                  isOpen={scopeDropdown.isOpen}
                  selectedLabel={
                    scopeOptions.find((o) => o.value === budget.scopeType)
                      ?.label || 'Scope'
                  }
                  selectedValue={budget.scopeType}
                  options={scopeOptions}
                  onToggle={scopeDropdown.toggleMenu}
                  onSelect={(val) => {
                    setBudget({
                      ...budget,
                      scopeType: val as typeof budget.scopeType,
                    });
                    scopeDropdown.closeMenu();
                  }}
                  showDescriptions
                  wrapperClassName="w-full"
                />
              </div>

              <TextInputField
                label="Scope reference"
                value={budget.scopeReference}
                onChange={(value) =>
                  setBudget({
                    ...budget,
                    scopeReference: value,
                  })
                }
              />
              <TextInputField
                label="Limit (MWK)"
                type="number"
                value={budget.limitAmount}
                onChange={(value) =>
                  setBudget({
                    ...budget,
                    limitAmount: value,
                  })
                }
              />

              {/* Upgraded Control SelectorMenu Primitive */}
              <div className="grid gap-1">
                <span className={FORM_LABEL_CLASS}>Control</span>
                <SelectorMenu
                  menuRef={controlDropdown.menuRef}
                  isOpen={controlDropdown.isOpen}
                  selectedLabel={
                    controlOptions.find((o) => o.value === budget.controlMode)
                      ?.label || 'Control'
                  }
                  selectedValue={budget.controlMode}
                  options={controlOptions}
                  onToggle={controlDropdown.toggleMenu}
                  onSelect={(val) => {
                    setBudget({
                      ...budget,
                      controlMode: val as typeof budget.controlMode,
                    });
                    controlDropdown.closeMenu();
                  }}
                  showDescriptions
                  wrapperClassName="w-full"
                />
              </div>

              <DateInputField
                label="Period start"
                type="date"
                value={budget.periodStart}
                onChange={(value) =>
                  setBudget({
                    ...budget,
                    periodStart: value,
                  })
                }
              />
              <DateInputField
                label="Period end"
                type="date"
                value={budget.periodEnd}
                onChange={(value) => setBudget({ ...budget, periodEnd: value })}
              />
            </div>

            <button
              className="btn-primary mt-4"
              disabled={!budget.limitAmount || budgetMutation.isPending}
              onClick={() =>
                budgetMutation.mutate({
                  ...budget,
                  limitAmount: Number(budget.limitAmount),
                  scopeReference: budget.scopeReference || undefined,
                  thresholds: [50, 75, 90, 100],
                  isActive: true,
                })
              }
            >
              Add budget
            </button>
            {budgetMutation.isError ? (
              <InlineNotice
                tone="error"
                className="mt-2"
              >
                {getActionError(
                  budgetMutation.error,
                  'The budget could not be added. Try again.',
                )}
              </InlineNotice>
            ) : null}
          </div>

          <div className="mt-4 divide-y divide-border">
            {budgetsQuery.data?.map((item) => (
              <div
                key={item.id}
                className="py-3"
              >
                <div className="flex justify-between gap-2">
                  <p className="min-w-0 break-words text-xs font-medium capitalize">
                    {item.scopeType}
                    {item.scopeReference ? ` · ${item.scopeReference}` : ''}
                  </p>
                  <StatusPill
                    tone={item.controlMode === 'block' ? 'danger' : 'warning'}
                  >
                    {item.controlMode === 'block' ? 'Hard stop' : 'Warning'}
                  </StatusPill>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded bg-muted">
                  <div
                    className="h-full bg-primary"
                    style={{
                      width: `${Math.min(100, item.usagePercent)}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatMoney(item.spentAmount, 'MWK')} spent ·{' '}
                  {formatMoney(item.remainingAmount, 'MWK')} remaining ·
                  forecast {formatMoney(item.forecastAmount, 'MWK')}
                </p>
              </div>
            ))}
          </div>
        </DataCard>
      </BorderedPageSection>

      {/* Pending Approvals Section */}
      <DataCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 max-sm:flex-wrap">
            <div className="min-w-0 max-sm:w-full">
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                Pending approvals
              </h2>
              <p className="text-xs text-muted-foreground">
                Human decisions for fare thresholds and travel policy
                exceptions.
              </p>
            </div>
            <CorporateHelpButton onClick={() => setHelpTopic('approvals')} />
          </div>
          <StatusPill tone="neutral">
            {approvalsQuery.data?.length ?? 0}
          </StatusPill>
        </div>

        {approvalMutation.isError ? (
          <InlineNotice
            tone="error"
            className="mt-2"
          >
            {getActionError(
              approvalMutation.error,
              'Your decision could not be saved. Try again.',
            )}
          </InlineNotice>
        ) : null}
        <div className="mt-4 divide-y divide-border">
          {approvalsQuery.data?.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-2 py-4 md:flex-row md:items-center"
            >
              <div>
                <p className="break-words text-xs font-medium">{item.reason}</p>
                <p className="text-xs text-muted-foreground">
                  {item.triggerType.replace(/_/g, ' ')} ·{' '}
                  {item.estimatedFare
                    ? formatMoney(item.estimatedFare, 'MWK')
                    : 'Fare unavailable'}{' '}
                  · expires{' '}
                  <span className="font-mono">
                    {formatDate(item.expiresAt)}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  className="btn-secondary"
                  disabled={approvalMutation.isPending}
                  onClick={() =>
                    approvalMutation.mutate({
                      id: item.id,
                      decision: 'rejected',
                    })
                  }
                >
                  Reject
                </button>
                <button
                  className="btn-primary"
                  disabled={approvalMutation.isPending}
                  onClick={() =>
                    approvalMutation.mutate({
                      id: item.id,
                      decision: 'approved',
                    })
                  }
                >
                  Approve
                </button>
              </div>
            </div>
          ))}
        </div>

        {!approvalsQuery.isLoading && approvalsQuery.data?.length === 0 && (
          <DataState
            kind="empty"
            title="No pending approval requests."
          />
        )}
      </DataCard>

      {/* Help Modal Portal */}
      <CorporateHelpPortal
        topic={helpTopic}
        isOpen={Boolean(helpTopic)}
        onClose={() => setHelpTopic(null)}
      />
    </div>
  );
}

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}
