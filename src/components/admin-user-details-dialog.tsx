import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getAdminUserActivity } from '../api';
import type { AdminUserSummary } from '../types';
import { getAdminRoleLabel, getScopeLabel, getApprovalPrivilegeLabels } from '../utils/admin-user-display';
import { formatDate } from '../utils/formatters';
import {
  DataPagination,
  MetricCard,
  MetricsGrid,
  StandardTable,
  StandardTableHead,
  StandardHeadCell,
  TableSurface,
  toTitleCase,
} from './data-page-primitives';

export function AdminUserDetailsDialog({
  userId,
  initialUser,
  onClose,
  actions,
}: {
  userId: string;
  initialUser?: AdminUserSummary;
  onClose: () => void;
  actions?: ReactNode;
}) {
  const [page, setPage] = useState(1);
  const panel = useRef<HTMLDivElement>(null);
  const query = useQuery({
    queryKey: ['adminUserActivity', userId, page],
    queryFn: () => getAdminUserActivity(userId, page),
    placeholderData: keepPreviousData,
  });
  const user = query.data?.user ?? initialUser;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => previous?.focus();
  }, []);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [onClose]);
  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-details-title"
      onClick={onClose}
    >
      <div
        ref={panel}
        tabIndex={-1}
        className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose();
          }
          if (event.key === 'Tab') {
            const controls = [
              ...(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]') ?? []),
            ];
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Admin Details</p>
            <h3 id="admin-details-title" className="text-xl font-semibold text-foreground">
              {user?.fullName || user?.email || 'Admin account'}
            </h3>
            <p className="text-xs text-muted-foreground">
              {user?.email}
              {user?.phone ? ` - ${user.phone}` : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn-secondary text-xs">
            Close
          </button>
        </div>
        {query.isLoading && <p className="text-xs text-muted-foreground">Loading admin activity…</p>}
        {query.isError && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            Admin activity is unavailable.{' '}
            <button type="button" className="btn-secondary text-xs" onClick={() => void query.refetch()}>
              Retry
            </button>
          </p>
        )}
        {user && (
          <>
            <MetricsGrid>
              <MetricCard label="Tier" value={getAdminRoleLabel(user.adminRole)} />
              <MetricCard label="Status" value={user.isActive ? 'Active' : 'Inactive'} />
              <MetricCard label="Scope" value={getScopeLabel(user)} />
              <MetricCard label="Created" value={formatDate(user.createdAt)} />
            </MetricsGrid>
            <div className="mt-4 rounded-lg border border-border bg-gray-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Approval Privileges</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {getApprovalPrivilegeLabels(user).map((label) => (
                  <span key={label} className="badge badge-blue">
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </>
        )}
        {query.data && (
          <div className="mt-4 space-y-3">
            <MetricsGrid>
              <MetricCard label="Recorded actions" value={query.data.totalActions} />
              <MetricCard label="Actions in 30 days" value={query.data.recentActions} />
              <MetricCard label="Last action" value={formatDate(query.data.lastActionAt)} />
            </MetricsGrid>
            <p className="text-xs font-semibold text-foreground">Admin Actions</p>
            <p className="text-xs text-muted-foreground">
              {query.data.canViewAllActions
                ? 'Existing audit records and admin-authored ride events.'
                : 'Ride actions visible to your admin role. Broader account history is restricted.'}
            </p>
            <TableSurface>
              <StandardTable className="w-full min-w-[560px] text-xs">
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell>Date / Time</StandardHeadCell>
                    <StandardHeadCell>Action</StandardHeadCell>
                    <StandardHeadCell>Record</StandardHeadCell>
                    <StandardHeadCell>Description</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {query.data.actions.map((action) => (
                    <tr key={action.id}>
                      <td className="px-4 py-2" data-sort-type="date" data-sort-value={action.occurredAt}>
                        {formatDate(action.occurredAt)}
                      </td>
                      <td className="px-4 py-2">{toTitleCase(action.action.replace(/_/g, ' '))}</td>
                      <td className="px-4 py-2">
                        {action.entityType.toLowerCase() === 'ride' ? (
                          <Link
                            className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                            to={`/rides-activity?search=${action.entityId}`}
                            onClick={onClose}
                          >
                            Ride {action.entityId.slice(0, 8)}
                          </Link>
                        ) : (
                          action.entityType
                        )}
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">{action.description}</td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
            {!query.data.actions.length && (
              <p className="text-xs text-muted-foreground">No recorded actions are available.</p>
            )}
            <DataPagination
              page={page}
              totalPages={Math.max(1, Math.ceil(query.data.totalCount / 10))}
              canPrev={!query.isFetching && page > 1}
              canNext={!query.isFetching && page * 10 < query.data.totalCount}
              onPrev={() => setPage(page - 1)}
              onNext={() => setPage(page + 1)}
            />
          </div>
        )}
        {actions}
      </div>
    </div>,
    document.body,
  );
}
