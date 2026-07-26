import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CorporateHelpButton,
  CorporateHelpPortal,
  DepartmentSelector,
  PageHeader,
  SelectorMenu,
  StatusPill,
  type CorporateHelpTopic,
  type SelectorMenuOption,
} from "../components";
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
} from "../api";
import type { CorporatePolicy } from "../types";
import { adminQueryKeys } from "../utils/admin-query";
import { formatDate } from "../utils/formatters";
import { useDropdownMenu } from "../hooks/use-dropdown-menu";

const money = new Intl.NumberFormat("en-MW", {
  style: "currency",
  currency: "MWK",
  maximumFractionDigits: 0,
});

const defaultPolicy: CorporatePolicy = {
  allowedRideTypes: ["ecoride_corporate"],
  pickupZones: [],
  destinationZones: [],
  allowedDays: [1, 2, 3, 4, 5],
  allowAirport: true,
  allowIntercity: false,
  allowAfterHours: false,
  allowWeekends: false,
  requireCostCentre: false,
  requireProjectCode: false,
  requireRidePurpose: true,
  isActive: true,
};

const scopeOptions: SelectorMenuOption[] = [
  { value: "company", label: "Company", description: "Applies to entire company expenditure" },
  { value: "department", label: "Department", description: "Applies to a specific department" },
  { value: "employee", label: "Employee", description: "Applies to individual employee spending" },
  { value: "project", label: "Project", description: "Applies to a project code or cost centre" },
];

const controlOptions: SelectorMenuOption[] = [
  { value: "warn", label: "Warn", description: "Notifies admins & employee; permits ride" },
  { value: "block", label: "Hard stop", description: "Blocks new corporate bookings at 100% limit" },
];

export default function CorporateAdminControlsPage() {
  const queryClient = useQueryClient();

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
    queryKey: adminQueryKeys.corporateAdmin.approvals("pending"),
    queryFn: () => getCorporateApprovals("pending"),
  });
  const employeesQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.employees({ page: 1, pageSize: 250 }),
    queryFn: () => getCorporateAdminEmployees({ page: 1, pageSize: 250 }),
  });
  const spendingQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.spending({}),
    queryFn: () => getCorporateAdminDepartmentSpending({}),
  });

  const [helpTopic, setHelpTopic] = useState<CorporateHelpTopic | null>(null);

  const [policy, setPolicy] = useState(defaultPolicy);
  const [centre, setCentre] = useState({
    code: "",
    name: "",
    department: "",
    projectCode: "",
    monthlyBudget: "",
  });

  const now = new Date();
  const [budget, setBudget] = useState({
    scopeType: "company" as const,
    scopeReference: "",
    limitAmount: "",
    controlMode: "warn" as const,
    periodStart: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`,
    periodEnd: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()).padStart(2, "0")}`,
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
    if (policyQuery.data) setPolicy(policyQuery.data);
  }, [policyQuery.data]);

  const policyMutation = useMutation({
    mutationFn: saveCorporatePolicy,
    onSuccess: (data) => {
      setPolicy(data);
      queryClient.setQueryData(adminQueryKeys.corporateAdmin.policy, data);
    },
  });

  const centreMutation = useMutation({
    mutationFn: saveCorporateCostCentre,
    onSuccess: () => {
      setCentre({
        code: "",
        name: "",
        department: "",
        projectCode: "",
        monthlyBudget: "",
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.costCentres,
      });
    },
  });

  const budgetMutation = useMutation({
    mutationFn: saveCorporateBudget,
    onSuccess: () =>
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
      decision: "approved" | "rejected";
    }) => decideCorporateApproval(id, decision),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.approvals("pending"),
      }),
  });

  const toggle = (key: keyof CorporatePolicy) =>
    setPolicy((current) => ({ ...current, [key]: !current[key] }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Policies & cost controls"
        subtitle="Set company travel rules, cost centre coding, budget limits, and approval decision rules."
      />

      {/* Travel Policy Section */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="font-semibold">Travel policy</h2>
              <p className="text-sm text-muted-foreground">
                Rules enforced by the API during fare calculation and dispatch.
              </p>
            </div>
            <CorporateHelpButton onClick={() => setHelpTopic("travel_policy")} />
          </div>
          <StatusPill tone={policy.isActive ? "success" : "warning"}>
            {policy.isActive ? "Active" : "Paused"}
          </StatusPill>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <NumberField
            label="Maximum fare (MWK)"
            value={policy.maximumFare}
            onChange={(value) => setPolicy({ ...policy, maximumFare: value })}
          />
          <NumberField
            label="Maximum distance (km)"
            value={policy.maximumDistanceKm}
            onChange={(value) =>
              setPolicy({ ...policy, maximumDistanceKm: value })
            }
          />
          <NumberField
            label="Maximum surge multiplier"
            value={policy.maximumSurgeMultiplier}
            onChange={(value) =>
              setPolicy({ ...policy, maximumSurgeMultiplier: value })
            }
          />
          <NumberField
            label="Approval threshold (MWK)"
            value={policy.approvalFareThreshold}
            onChange={(value) =>
              setPolicy({ ...policy, approvalFareThreshold: value })
            }
          />
          <TextField
            label="Earliest pickup"
            type="time"
            value={policy.earliestPickupTime?.slice(0, 5) ?? ""}
            onChange={(value) =>
              setPolicy({ ...policy, earliestPickupTime: value || undefined })
            }
          />
          <TextField
            label="Latest pickup"
            type="time"
            value={policy.latestPickupTime?.slice(0, 5) ?? ""}
            onChange={(value) =>
              setPolicy({ ...policy, latestPickupTime: value || undefined })
            }
          />
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <TextField
            label="Allowed pickup zones (comma separated)"
            value={policy.pickupZones.join(", ")}
            onChange={(value) =>
              setPolicy({ ...policy, pickupZones: splitList(value) })
            }
          />
          <TextField
            label="Allowed destination zones (comma separated)"
            value={policy.destinationZones.join(", ")}
            onChange={(value) =>
              setPolicy({ ...policy, destinationZones: splitList(value) })
            }
          />
        </div>

        <fieldset className="mt-4">
          <legend className="text-sm font-medium">Allowed pickup days</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
              (label, day) => (
                <label
                  key={label}
                  className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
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
                  {label}
                </label>
              ),
            )}
          </div>
        </fieldset>

        <p className="mt-3 text-xs text-muted-foreground">
          Ride type is fixed to <code>ecoride_corporate</code>. Zone rules match
          locality labels supplied by the rider app.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["allowAirport", "Airport rides"],
              ["allowIntercity", "Intercity rides"],
              ["allowAfterHours", "After-hours rides"],
              ["allowWeekends", "Weekend rides"],
              ["requireCostCentre", "Require cost centre"],
              ["requireProjectCode", "Require project code"],
              ["requireRidePurpose", "Require ride purpose"],
              ["isActive", "Policy active"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm cursor-pointer hover:bg-muted/40 transition-colors"
            >
              <input
                type="checkbox"
                checked={Boolean(policy[key])}
                onChange={() => toggle(key)}
              />
              {label}
            </label>
          ))}
        </div>

        <button
          className="btn-primary mt-5"
          disabled={policyMutation.isPending}
          onClick={() => policyMutation.mutate(policy)}
        >
          {policyMutation.isPending ? "Saving…" : "Save travel policy"}
        </button>
      </section>

      {/* Cost Centres & Projects and Budget Controls Grid */}
      <section className="grid gap-6 xl:grid-cols-2">
        {/* Cost Centres & Projects Card */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Cost centres &amp; projects</h2>
              <CorporateHelpButton onClick={() => setHelpTopic("cost_centres")} />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <TextField
                label="Code"
                value={centre.code}
                onChange={(value) => setCentre({ ...centre, code: value })}
              />
              <TextField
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

              <TextField
                label="Project code"
                value={centre.projectCode}
                onChange={(value) => setCentre({ ...centre, projectCode: value })}
              />
              <TextField
                label="Monthly budget"
                type="number"
                value={centre.monthlyBudget}
                onChange={(value) =>
                  setCentre({ ...centre, monthlyBudget: value })
                }
              />
            </div>

            <button
              className="btn-primary mt-4"
              disabled={!centre.code || !centre.name || centreMutation.isPending}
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
          </div>

          <div className="mt-5 divide-y divide-border">
            {centresQuery.data?.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="font-medium">
                    {item.code} · {item.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.department || "No department"}
                    {item.projectCode ? ` · ${item.projectCode}` : ""}
                  </p>
                </div>
                <span className="text-sm font-medium">
                  {item.monthlyBudget
                    ? money.format(item.monthlyBudget)
                    : "No cap"}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Budget Controls Card */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Budget controls</h2>
              <CorporateHelpButton onClick={() => setHelpTopic("budget_controls")} />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {/* Upgraded Scope SelectorMenu Primitive */}
              <div className="grid gap-1">
                <span className="text-xs font-medium text-muted-foreground">Scope</span>
                <SelectorMenu
                  menuRef={scopeDropdown.menuRef}
                  isOpen={scopeDropdown.isOpen}
                  selectedLabel={
                    scopeOptions.find((o) => o.value === budget.scopeType)?.label || "Scope"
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

              <TextField
                label="Scope reference"
                value={budget.scopeReference}
                onChange={(value) =>
                  setBudget({ ...budget, scopeReference: value })
                }
              />
              <TextField
                label="Limit (MWK)"
                type="number"
                value={budget.limitAmount}
                onChange={(value) => setBudget({ ...budget, limitAmount: value })}
              />

              {/* Upgraded Control SelectorMenu Primitive */}
              <div className="grid gap-1">
                <span className="text-xs font-medium text-muted-foreground">Control</span>
                <SelectorMenu
                  menuRef={controlDropdown.menuRef}
                  isOpen={controlDropdown.isOpen}
                  selectedLabel={
                    controlOptions.find((o) => o.value === budget.controlMode)?.label || "Control"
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

              <TextField
                label="Period start"
                type="date"
                value={budget.periodStart}
                onChange={(value) => setBudget({ ...budget, periodStart: value })}
              />
              <TextField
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
          </div>

          <div className="mt-5 space-y-3">
            {budgetsQuery.data?.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border p-3"
              >
                <div className="flex justify-between gap-3">
                  <p className="font-medium capitalize">
                    {item.scopeType}
                    {item.scopeReference ? ` · ${item.scopeReference}` : ""}
                  </p>
                  <StatusPill
                    tone={item.controlMode === "block" ? "danger" : "warning"}
                  >
                    {item.controlMode === "block" ? "Hard stop" : "Warning"}
                  </StatusPill>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded bg-muted">
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${Math.min(100, item.usagePercent)}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {money.format(item.spentAmount)} spent ·{" "}
                  {money.format(item.remainingAmount)} remaining · forecast{" "}
                  {money.format(item.forecastAmount)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pending Approvals Section */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="font-semibold">Pending approvals</h2>
              <p className="text-sm text-muted-foreground">
                Human decisions for fare thresholds and travel policy exceptions.
              </p>
            </div>
            <CorporateHelpButton onClick={() => setHelpTopic("approvals")} />
          </div>
          <span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold">
            {approvalsQuery.data?.length ?? 0}
          </span>
        </div>

        <div className="mt-4 divide-y divide-border">
          {approvalsQuery.data?.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-3 py-4 md:flex-row md:items-center"
            >
              <div>
                <p className="font-medium">{item.reason}</p>
                <p className="text-xs text-muted-foreground">
                  {item.triggerType.replace(/_/g, " ")} ·{" "}
                  {item.estimatedFare
                    ? money.format(item.estimatedFare)
                    : "Fare unavailable"}{" "}
                  · expires <span className="font-mono">{formatDate(item.expiresAt)}</span>
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  className="btn-secondary"
                  onClick={() =>
                    approvalMutation.mutate({
                      id: item.id,
                      decision: "rejected",
                    })
                  }
                >
                  Reject
                </button>
                <button
                  className="btn-primary"
                  onClick={() =>
                    approvalMutation.mutate({
                      id: item.id,
                      decision: "approved",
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
          <p className="mt-4 text-sm text-muted-foreground">
            No pending approval requests.
          </p>
        )}
      </section>

      {/* Help Modal Portal */}
      <CorporateHelpPortal
        topic={helpTopic}
        isOpen={Boolean(helpTopic)}
        onClose={() => setHelpTopic(null)}
      />
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="text-sm font-medium text-foreground block">
      <span className="text-xs font-medium text-muted-foreground block mb-1">{label}</span>
      <input
        className="input-corporate w-full"
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: number;
  onChange: (value?: number) => void;
}) {
  return (
    <label className="text-sm font-medium text-foreground block">
      <span className="text-xs font-medium text-muted-foreground block mb-1">{label}</span>
      <input
        className="input-corporate w-full"
        type="number"
        min="0"
        value={value ?? ""}
        onChange={(e) =>
          onChange(e.target.value ? Number(e.target.value) : undefined)
        }
      />
    </label>
  );
}

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
