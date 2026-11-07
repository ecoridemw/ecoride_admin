import { useId, useMemo, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { AdminSidePanel } from './admin-side-panel';
import { DataSelector } from './data-selector';
import {
  assignPendingApprovals,
  getApprovalAssignmentActors,
  type ApprovalAssignmentKind,
  type AssignPendingApprovalsResult,
  type PendingApprovalAssignment,
} from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import { createRequestId } from '../utils/request-id';

const KIND_NOUNS: Record<
  ApprovalAssignmentKind,
  [singular: string, plural: string]
> = {
  driver_registration: [
    'driver registration',
    'driver registrations',
  ],
  compliance_document: [
    'compliance document',
    'compliance documents',
  ],
  corporate_enrolment: [
    'corporate enrolment',
    'corporate enrolments',
  ],
  vehicle_request: ['vehicle request', 'vehicle requests'],
};

export function approvalKindNoun(
  kind: ApprovalAssignmentKind,
  count: number,
): string {
  return KIND_NOUNS[kind][count === 1 ? 0 : 1];
}

/**
 * Side panel that assigns one or more pending approval items to an admin or
 * super admin. The assignee is emailed the list; anyone can still approve.
 */
export function AssignActorPanel({
  kind,
  itemIds,
  assignments,
  onClose,
  onAssigned,
}: {
  kind: ApprovalAssignmentKind;
  itemIds: string[];
  assignments: ReadonlyMap<
    string,
    PendingApprovalAssignment
  >;
  onClose: () => void;
  onAssigned: (
    result: AssignPendingApprovalsResult,
    assigneeName: string,
  ) => void;
}) {
  const titleId = useId();
  const queryClient = useQueryClient();
  const [assigneeId, setAssigneeId] = useState('');
  const [error, setError] = useState('');
  // One ID per open panel, so a retried submit cannot assign or email twice.
  const [requestId] = useState(() => createRequestId());

  const actorsQuery = useQuery({
    queryKey:
      adminQueryKeys.approvalAssignments.actors(kind),
    queryFn: () => getApprovalAssignmentActors(kind),
  });
  const actors = useMemo(
    () => actorsQuery.data ?? [],
    [actorsQuery.data],
  );
  const options = useMemo(
    () =>
      actors.map((actor) => ({
        value: actor.id,
        label:
          actor.adminRole === 'super_admin'
            ? `${actor.fullName} (Super admin)`
            : actor.fullName,
      })),
    [actors],
  );

  const reassignCount = itemIds.filter((id) => {
    const current = assignments.get(id);
    return current && current.assigneeUserId !== assigneeId;
  }).length;
  const noun = approvalKindNoun(kind, itemIds.length);

  const mutation = useMutation({
    mutationFn: () =>
      assignPendingApprovals({
        kind,
        itemIds,
        assigneeUserId: assigneeId,
        requestId,
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        queryKey:
          adminQueryKeys.approvalAssignments.list(kind),
      });
      const name =
        actors.find((actor) => actor.id === assigneeId)
          ?.fullName ?? 'the selected actor';
      onAssigned(result, name);
    },
    onError: (mutationError: Error) => {
      setError(mutationError.message);
    },
  });

  const close = () => {
    if (!mutation.isPending) onClose();
  };

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={close}
      closeDisabled={mutation.isPending}
      size="md"
    >
      <div className="w-full space-y-4 overflow-y-auto border border-border bg-card p-6 text-card-foreground min-h-full">
        <h3
          id={titleId}
          className="mb-2 text-base font-semibold text-foreground"
        >
          Assign actor
        </h3>
        <p className="text-xs text-muted-foreground">
          {itemIds.length} {noun} selected. The actor you
          choose is emailed the list and becomes the
          follow-up contact. Any admin can still approve or
          reject these items.
        </p>

        <div>
          <label className="block text-xs font-semibold text-foreground mb-1">
            Actor
          </label>
          <DataSelector
            ariaLabel="Actor to assign"
            className="w-full"
            value={assigneeId}
            placeholder={
              actorsQuery.isLoading
                ? 'Loading admins…'
                : 'Choose an admin or super admin'
            }
            disabled={
              actorsQuery.isLoading || mutation.isPending
            }
            options={options}
            onChange={(value) => {
              setAssigneeId(value);
              setError('');
            }}
          />
          {actorsQuery.isError ? (
            <p
              className="mt-1 text-xs text-red-600"
              role="alert"
            >
              Could not load admins. Close the panel and try
              again.
            </p>
          ) : !actorsQuery.isLoading &&
            actors.length === 0 ? (
            <p
              className="mt-1 text-xs text-muted-foreground"
              role="status"
            >
              No active admin can approve{' '}
              {approvalKindNoun(kind, 2)}.
            </p>
          ) : null}
          {error ? (
            <p
              className="mt-1 text-xs text-red-600"
              role="alert"
            >
              {error}
            </p>
          ) : null}
        </div>

        {assigneeId && reassignCount > 0 ? (
          <p
            className="text-xs text-amber-700 dark:text-amber-400"
            role="status"
          >
            {reassignCount === itemIds.length
              ? reassignCount === 1
                ? 'This item already has an actor. Assigning replaces them.'
                : 'These items already have actors. Assigning replaces them.'
              : `${reassignCount} of these items already have an actor. Assigning replaces them.`}
          </p>
        ) : null}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={close}
            disabled={mutation.isPending}
            className="btn-secondary flex-1 text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!assigneeId) {
                setError('Choose an actor.');
                return;
              }
              mutation.mutate();
            }}
            disabled={mutation.isPending || !assigneeId}
            className="btn-primary flex-1 text-xs"
          >
            {mutation.isPending ? 'Assigning…' : 'Assign'}
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}
