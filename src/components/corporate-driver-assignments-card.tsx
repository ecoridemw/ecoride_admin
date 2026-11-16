import { AdminSidePanel } from './admin-side-panel';
import { Link } from 'react-router-dom';
import { useId } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getAdminCorporateDriverAssignments,
  getAdminCorporateDriverCandidates,
  replaceAdminCorporateAllocatedDrivers,
  updateAdminCorporateDriverAccess,
  updateAdminCorporateDriverAssignment,
} from '../api';
import type {
  CorporatePreferredDriver,
  UpdateCorporateDriverAccessInput,
  UpdateCorporateDriverAssignmentInput,
} from '../types';
import { formatDate } from '../utils/formatters';
import { CheckboxField, TextAreaField, TextInputField } from './form-controls';
import { DataSelector } from './data-selector';
import {
  DataCard,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { StatusPill } from './status-pill';

const assignmentStatusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'pending', label: 'Pending' },
  { value: 'paused', label: 'Paused' },
  { value: 'ended', label: 'Ended' },
];

const priorityStatusOptions = [
  { value: 'priority', label: 'Priority' },
  { value: 'preferred', label: 'Preferred' },
  { value: 'standard', label: 'Standard' },
  { value: 'none', label: 'None' },
];

const accessStatusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'restricted', label: 'Restricted' },
  { value: 'disabled', label: 'Disabled' },
];

type AssignmentDraft = UpdateCorporateDriverAssignmentInput & {
  driver: CorporatePreferredDriver;
};
type AccessDraft = UpdateCorporateDriverAccessInput & {
  driver: CorporatePreferredDriver;
};

export function CorporateDriverAssignmentsCard({
  companyId,
}: {
  companyId: string;
}) {
  const panelTitleId = useId();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedDriverIds, setSelectedDriverIds] = useState<string[]>([]);
  const [assignmentDraft, setAssignmentDraft] =
    useState<AssignmentDraft | null>(null);
  const [accessDraft, setAccessDraft] = useState<AccessDraft | null>(null);

  const assignments = useQuery({
    queryKey: ['adminCorporateDriverAssignments', companyId],
    queryFn: () => getAdminCorporateDriverAssignments(companyId),
    enabled: Boolean(companyId),
  });
  const candidates = useQuery({
    queryKey: ['adminCorporateDriverCandidates', companyId, search],
    queryFn: () =>
      getAdminCorporateDriverCandidates(companyId, search || undefined),
    enabled: Boolean(companyId),
  });

  useEffect(() => {
    if (!assignments.data) return;
    setSelectedDriverIds(
      assignments.data
        .filter((driver) => driver.assignmentStatus === 'active')
        .map((driver) => driver.driverId),
    );
  }, [assignments.data]);

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: ['adminCorporateDriverAssignments', companyId],
    });
    void queryClient.invalidateQueries({
      queryKey: ['adminCorporateDriverCandidates', companyId],
    });
    void queryClient.invalidateQueries({
      queryKey: ['corporateAllocatedDrivers'],
    });
  };

  const allocationMutation = useMutation({
    mutationFn: () =>
      replaceAdminCorporateAllocatedDrivers(companyId, selectedDriverIds),
    onSuccess: invalidate,
  });
  const assignmentMutation = useMutation({
    mutationFn: (draft: AssignmentDraft) =>
      updateAdminCorporateDriverAssignment(companyId, draft.driver.driverId, {
        assignmentStatus: draft.assignmentStatus,
        priorityStatus: draft.priorityStatus,
        statusReason: draft.statusReason || undefined,
        nextAction: draft.nextAction || undefined,
        complianceExpiresAt: draft.complianceExpiresAt || undefined,
      }),
    onSuccess: () => {
      setAssignmentDraft(null);
      invalidate();
    },
  });
  const accessMutation = useMutation({
    mutationFn: (draft: AccessDraft) =>
      updateAdminCorporateDriverAccess(draft.driver.driverId, {
        status: draft.status,
        restrictionCode: draft.restrictionCode || undefined,
        restrictionMessage: draft.restrictionMessage || undefined,
        nextAction: draft.nextAction || undefined,
      }),
    onSuccess: () => {
      setAccessDraft(null);
      invalidate();
    },
  });

  const visibleCandidates = useMemo(
    () => candidates.data ?? [],
    [candidates.data],
  );
  const error =
    assignments.error ??
    candidates.error ??
    allocationMutation.error ??
    assignmentMutation.error ??
    accessMutation.error;

  return (
    <DataCard>
      <div>
        <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
          Corporate driver assignments
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Active company drivers receive eligible company requests first. If
          none are available, dispatch can use another enrolled corporate
          driver; completing that trip adds a standard assignment here.
        </p>
      </div>

      {error ? (
        <p
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:text-xs"
          role="alert"
        >
          {error.message ||
            'The corporate driver operation could not be completed.'}
        </p>
      ) : null}

      {assignments.isLoading ? (
        <p
          className="py-8 text-center text-sm text-muted-foreground max-sm:text-xs"
          role="status"
        >
          Loading driver assignments...
        </p>
      ) : (assignments.data?.length ?? 0) === 0 ? (
        <p className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground max-sm:!rounded-none max-sm:border-0 max-sm:px-0">
          No drivers have served or been assigned to this company yet.
        </p>
      ) : (
        <ResponsiveDataSurface
          className="border-0 bg-transparent shadow-none"
          mobile={(assignments.data ?? []).map((driver) => (
            <div
              key={driver.driverId}
              className="admin-mobile-data-card"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    to={`/drivers/${encodeURIComponent(driver.driverId)}`}
                    className="admin-touch-target inline-flex items-center break-words text-xs font-medium text-blue-600 underline dark:text-blue-400"
                  >
                    {driver.fullName}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {driver.rating.toFixed(1)} rating ·{' '}
                    {driver.complianceStatus}
                  </p>
                </div>
                <StatusPill status={driver.assignmentStatus} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <p className="admin-mobile-stat-label">Partner priority</p>
                  <StatusPill status={driver.priorityStatus} />
                </div>
                <div className="min-w-0">
                  <p className="admin-mobile-stat-label">Corporate access</p>
                  <StatusPill status={driver.corporateAccessStatus} />
                </div>
                <div className="min-w-0">
                  <p className="admin-mobile-stat-label">Started</p>
                  <p className="admin-mobile-stat-value font-mono">
                    {driver.assignmentStartedAt
                      ? formatDate(driver.assignmentStartedAt)
                      : '—'}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="admin-mobile-stat-label">
                    Reason / next action
                  </p>
                  <p className="admin-mobile-stat-value break-words">
                    {driver.statusReason || '—'}
                  </p>
                  {driver.nextAction ? (
                    <p className="admin-mobile-stat-label break-words">
                      Next: {driver.nextAction}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() =>
                    setAssignmentDraft({
                      driver,
                      assignmentStatus: driver.assignmentStatus,
                      priorityStatus: driver.priorityStatus,
                      statusReason: driver.statusReason ?? '',
                      nextAction: driver.nextAction ?? '',
                      complianceExpiresAt: driver.complianceExpiresAt,
                    })
                  }
                >
                  Assignment
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() =>
                    setAccessDraft({
                      driver,
                      status: driver.corporateAccessStatus,
                      restrictionCode:
                        driver.corporateAccessRestrictionCode ?? '',
                      restrictionMessage:
                        driver.corporateAccessRestrictionMessage ?? '',
                      nextAction: driver.corporateAccessNextAction ?? '',
                    })
                  }
                >
                  Access
                </button>
              </div>
            </div>
          ))}
          desktop={
            <TableSurface id="table-corporate-driver-assignments">
              <StandardTable className="w-full min-w-[980px] text-sm">
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell>Driver</StandardHeadCell>
                    <StandardHeadCell>Assignment</StandardHeadCell>
                    <StandardHeadCell>Partner priority</StandardHeadCell>
                    <StandardHeadCell>Corporate access</StandardHeadCell>
                    <StandardHeadCell>Started</StandardHeadCell>
                    <StandardHeadCell>Reason / next action</StandardHeadCell>
                    <StandardHeadCell>Actions</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {assignments.data?.map((driver) => (
                    <tr
                      key={driver.driverId}
                      className="hover:bg-muted/40"
                    >
                      <td className="px-4 py-2">
                        <Link
                          to={`/drivers/${encodeURIComponent(driver.driverId)}`}
                          className="font-medium text-blue-600 underline dark:text-blue-400"
                        >
                          {driver.fullName}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {driver.rating.toFixed(1)} rating ·{' '}
                          {driver.complianceStatus}
                        </p>
                      </td>
                      <td className="px-4 py-2">
                        <StatusPill status={driver.assignmentStatus} />
                      </td>
                      <td className="px-4 py-2">
                        <StatusPill status={driver.priorityStatus} />
                      </td>
                      <td className="px-4 py-2">
                        <StatusPill status={driver.corporateAccessStatus} />
                      </td>
                      <td
                        data-sort-type="date"
                        data-sort-value={driver.assignmentStartedAt ?? ''}
                        className="px-4 py-2 text-xs font-mono"
                      >
                        {driver.assignmentStartedAt
                          ? formatDate(driver.assignmentStartedAt)
                          : '—'}
                      </td>
                      <td className="max-w-[260px] px-4 py-2 text-xs">
                        <p>{driver.statusReason || '—'}</p>
                        {driver.nextAction ? (
                          <p className="mt-1 text-muted-foreground">
                            Next: {driver.nextAction}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() =>
                              setAssignmentDraft({
                                driver,
                                assignmentStatus: driver.assignmentStatus,
                                priorityStatus: driver.priorityStatus,
                                statusReason: driver.statusReason ?? '',
                                nextAction: driver.nextAction ?? '',
                                complianceExpiresAt: driver.complianceExpiresAt,
                              })
                            }
                          >
                            Assignment
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() =>
                              setAccessDraft({
                                driver,
                                status: driver.corporateAccessStatus,
                                restrictionCode:
                                  driver.corporateAccessRestrictionCode ?? '',
                                restrictionMessage:
                                  driver.corporateAccessRestrictionMessage ??
                                  '',
                                nextAction:
                                  driver.corporateAccessNextAction ?? '',
                              })
                            }
                          >
                            Access
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
      )}

      <div className="space-y-3 rounded-lg border border-border p-4 max-sm:!rounded-none max-sm:border-0 max-sm:border-t max-sm:px-0">
        <div>
          <h3 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
            Set the active company-first pool
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Removing a selected driver ends that partner assignment. The
            ordinary ride account remains unchanged.
          </p>
        </div>
        <TextInputField
          label="Search eligible corporate drivers"
          value={search}
          onChange={setSearch}
          placeholder="Driver name or phone"
        />
        <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border border-border p-2 max-sm:!rounded-none max-sm:border-x-0 max-sm:px-0">
          {candidates.isLoading ? (
            <p className="p-4 text-center text-xs text-muted-foreground">
              Loading eligible drivers...
            </p>
          ) : null}
          {visibleCandidates.map((driver) => (
            <CheckboxField
              key={driver.driverId}
              className="justify-between rounded p-2 hover:bg-muted"
              label={
                <span>
                  <span className="font-medium">{driver.fullName}</span>
                  <span className="ml-2 text-muted-foreground">
                    {driver.rating.toFixed(1)} · {driver.complianceStatus}
                  </span>
                </span>
              }
              checked={selectedDriverIds.includes(driver.driverId)}
              onChange={(checked) =>
                setSelectedDriverIds((current) =>
                  checked
                    ? [...new Set([...current, driver.driverId])]
                    : current.filter((id) => id !== driver.driverId),
                )
              }
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {selectedDriverIds.length} active company drivers
          </p>
          <button
            type="button"
            className="btn-primary"
            disabled={allocationMutation.isPending}
            onClick={() => allocationMutation.mutate()}
          >
            {allocationMutation.isPending
              ? 'Saving...'
              : 'Save company-first pool'}
          </button>
        </div>
      </div>

      {assignmentDraft ? (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={() => setAssignmentDraft(null)}
          size="md"
        >
          <div className="w-full space-y-4 overflow-y-auto border border-border bg-card p-6 text-card-foreground min-h-full max-sm:overflow-visible max-sm:border-0">
            <div>
              <h3
                id={panelTitleId + '-1'}
                className="text-lg font-medium max-sm:text-base"
              >
                {assignmentDraft.driver.fullName}
              </h3>
              <p className="text-sm text-muted-foreground max-sm:text-xs">
                Update only the selected company assignment and priority.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <DataSelector
                label="Assignment status"
                value={assignmentDraft.assignmentStatus}
                options={assignmentStatusOptions}
                onChange={(value) =>
                  setAssignmentDraft((current) =>
                    current
                      ? {
                          ...current,
                          assignmentStatus:
                            value as AssignmentDraft['assignmentStatus'],
                        }
                      : current,
                  )
                }
              />
              <DataSelector
                label="Partner priority"
                value={assignmentDraft.priorityStatus}
                options={priorityStatusOptions}
                onChange={(value) =>
                  setAssignmentDraft((current) =>
                    current
                      ? {
                          ...current,
                          priorityStatus:
                            value as AssignmentDraft['priorityStatus'],
                        }
                      : current,
                  )
                }
              />
              <TextAreaField
                label="Status reason"
                value={assignmentDraft.statusReason ?? ''}
                onChange={(value) =>
                  setAssignmentDraft((current) =>
                    current ? { ...current, statusReason: value } : current,
                  )
                }
                rows={3}
              />
              <TextAreaField
                label="Driver next action"
                value={assignmentDraft.nextAction ?? ''}
                onChange={(value) =>
                  setAssignmentDraft((current) =>
                    current ? { ...current, nextAction: value } : current,
                  )
                }
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2 max-sm:sticky max-sm:bottom-0 max-sm:border-t max-sm:border-border max-sm:bg-card max-sm:pb-4 max-sm:pt-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setAssignmentDraft(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={assignmentMutation.isPending}
                onClick={() => assignmentMutation.mutate(assignmentDraft)}
              >
                {assignmentMutation.isPending ? 'Saving...' : 'Save assignment'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      ) : null}

      {accessDraft ? (
        <AdminSidePanel
          labelledBy={panelTitleId + '-2'}
          onClose={() => setAccessDraft(null)}
          size="md"
        >
          <div className="w-full space-y-4 overflow-y-auto border border-border bg-card p-6 text-card-foreground min-h-full max-sm:overflow-visible max-sm:border-0">
            <div>
              <h3
                id={panelTitleId + '-2'}
                className="text-lg font-medium max-sm:text-base"
              >
                Corporate access · {accessDraft.driver.fullName}
              </h3>
              <p className="text-sm text-muted-foreground max-sm:text-xs">
                This applies across corporate partners only. Ordinary ride
                eligibility is unchanged.
              </p>
            </div>
            <DataSelector
              label="Corporate access"
              value={accessDraft.status}
              options={accessStatusOptions}
              onChange={(value) =>
                setAccessDraft((current) =>
                  current
                    ? {
                        ...current,
                        status: value as AccessDraft['status'],
                      }
                    : current,
                )
              }
            />
            {accessDraft.status === 'restricted' ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <TextInputField
                  label="Restriction code"
                  value={accessDraft.restrictionCode ?? ''}
                  onChange={(value) =>
                    setAccessDraft((current) =>
                      current
                        ? {
                            ...current,
                            restrictionCode: value,
                          }
                        : current,
                    )
                  }
                />
                <TextAreaField
                  label="Driver-facing message"
                  value={accessDraft.restrictionMessage ?? ''}
                  onChange={(value) =>
                    setAccessDraft((current) =>
                      current
                        ? {
                            ...current,
                            restrictionMessage: value,
                          }
                        : current,
                    )
                  }
                  rows={3}
                />
                <TextAreaField
                  label="Driver next action"
                  value={accessDraft.nextAction ?? ''}
                  onChange={(value) =>
                    setAccessDraft((current) =>
                      current ? { ...current, nextAction: value } : current,
                    )
                  }
                  rows={3}
                  containerClassName="sm:col-span-2"
                />
              </div>
            ) : null}
            <div className="flex justify-end gap-2 max-sm:sticky max-sm:bottom-0 max-sm:border-t max-sm:border-border max-sm:bg-card max-sm:pb-4 max-sm:pt-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setAccessDraft(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={accessMutation.isPending}
                onClick={() => accessMutation.mutate(accessDraft)}
              >
                {accessMutation.isPending ? 'Saving...' : 'Save access'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      ) : null}
    </DataCard>
  );
}
