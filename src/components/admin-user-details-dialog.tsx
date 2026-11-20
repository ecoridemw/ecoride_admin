import { AdminSidePanel } from './admin-side-panel';
import { useRef, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { getAdminUserActivity } from '../api';
import type { AdminUserSummary } from '../types';
import {
  getAdminRoleLabel,
  getScopeLabel,
  getApprovalPrivilegeLabels,
} from '../utils/admin-user-display';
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
import { SUBTITLE_STYLE_3, TITLE_STYLE_1 } from './shared-classes-2';
import { ProfilePicturePortal } from './profile-picture-portal';
import { ResponsiveDataSurface } from './responsive-data-surface';

function getInitials(name: string | undefined) {
  if (!name) return '';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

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
  const [searchParams, setSearchParams] = useSearchParams();
  const [profilePicture, setProfilePicture] = useState<{
    url: string | undefined;
    name: string | undefined;
  } | null>(null);

  const setSelectedAdminId = (nextAdminId: string | undefined) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextAdminId) {
      nextParams.set('adminId', nextAdminId);
    } else {
      nextParams.delete('adminId');
    }
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <AdminSidePanel
      labelledBy="admin-details-title"
      onClose={onClose}
      size="xl"
    >
      <div
        ref={panel}
        tabIndex={-1}
        className="w-full overflow-y-auto bg-white p-5 min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4 max-sm:gap-2">
          <div className="flex min-w-0 flex-row items-start gap-1">
            {/* <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Admin Details
            </p> */}
            {user?.profilePictureUrl ? (
              <button
                type="button"
                className="flex h-24 w-24 max-sm:h-16 max-sm:w-16 shrink-0 items-center justify-center overflow-hidden rounded-full"
                onClick={() =>
                  setProfilePicture({
                    url: user?.profilePictureUrl,
                    name: user?.fullName,
                  })
                }
                aria-label={`View ${user?.fullName}'s profile picture`}
              >
                <img
                  src={user?.profilePictureUrl}
                  alt=""
                  className="h-24 w-24 max-sm:h-16 max-sm:w-16 rounded-full object-cover"
                />
              </button>
            ) : (
              <button
                type="button"
                className="flex h-24 w-24 max-sm:h-16 max-sm:w-16 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
                onClick={() => setSelectedAdminId(user?.id)}
                aria-label={`View ${user?.fullName}`}
              >
                {getInitials(user?.fullName)}
              </button>
            )}
            <div className="ml-3 flex min-w-0 flex-col items-start gap-1 max-sm:ml-2 [&_p]:break-all">
              <h2
                id="admin-details-title"
                className={TITLE_STYLE_1}
              >
                {user?.fullName || user?.email || 'Admin account'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {user?.email}
                {user?.phone ? ` - ${user.phone}` : ''}
              </p>
              <div className="flex flex-row items-center gap-1.5">
                {user && (
                  <span className={'badge badge-green'}>
                    {getScopeLabel(user)}
                  </span>
                )}
              </div>
              {user && query.data && (
                <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    Joined:{' '}
                    <span className="font-mono text-foreground">
                      {formatDate(user.createdAt)}
                    </span>
                  </span>
                  <span>
                    Last action:{' '}
                    <span className="font-mono text-foreground">
                      {formatDate(query.data.lastActionAt)}
                    </span>
                  </span>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary shrink-0 text-xs"
          >
            Close
          </button>
        </div>
        {user && (
          <div className="mt-4 mb-5">
            <p className={SUBTITLE_STYLE_3}>Approval Privileges</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {getApprovalPrivilegeLabels(user).map((label) => (
                <span
                  key={label}
                  className="badge badge-blue"
                >
                  {label}
                </span>
              ))}
            </div>
          </div>
        )}

        {query.isLoading && (
          <p className="text-xs text-muted-foreground">
            Loading admin activity…
          </p>
        )}
        {query.isError && (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 max-sm:rounded-none max-sm:bg-transparent max-sm:p-0 max-sm:text-xs"
          >
            Admin activity is unavailable.{' '}
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={() => void query.refetch()}
            >
              Retry
            </button>
          </p>
        )}
        {user && query.data && (
          <>
            <MetricsGrid>
              <MetricCard
                label="Tier"
                value={getAdminRoleLabel(user.adminRole)}
              />
              <MetricCard
                label="Status"
                value={user.isActive ? 'Active' : 'Inactive'}
              />
              <MetricCard
                label="Recorded actions"
                value={query.data.totalActions}
              />
              <MetricCard
                label="Actions in 30 days"
                value={query.data.recentActions}
              />
              {/* <MetricCard label="Scope" value={getScopeLabel(user)} /> */}
              {/* <MetricCard label="Created" value={formatDate(user.createdAt)} /> */}
            </MetricsGrid>
          </>
        )}
        {query.data && (
          <div className="mt-4 space-y-4">
            {/* <MetricsGrid>

              <MetricCard
                label="Last action"
                value={formatDate(query.data.lastActionAt)}
              />
            </MetricsGrid> */}
            <div className="">
              <p className={SUBTITLE_STYLE_3}>Admin Actions</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {query.data.canViewAllActions
                  ? 'Existing audit records and admin-authored ride events.'
                  : 'Ride actions visible to your admin role. Broader account history is restricted.'}
              </p>
            </div>
            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobile={query.data.actions.map((action) => (
                <div
                  key={action.id}
                  className="admin-mobile-data-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 break-words text-xs font-medium text-foreground">
                      {toTitleCase(action.action.replace(/_/g, ' '))}
                    </p>
                    <p className="shrink-0 font-mono text-xs text-muted-foreground">
                      {formatDate(action.occurredAt)}
                    </p>
                  </div>
                  <p className="admin-mobile-stat-value">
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
                  </p>
                  <p className="admin-mobile-stat-label break-words">
                    {action.description}
                  </p>
                </div>
              ))}
              desktop={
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
                          <td
                            className="px-4 py-2"
                            data-sort-type="date"
                            data-sort-value={action.occurredAt}
                          >
                            {formatDate(action.occurredAt)}
                          </td>
                          <td className="px-4 py-2">
                            {toTitleCase(action.action.replace(/_/g, ' '))}
                          </td>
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
                          <td className="px-4 py-2 text-muted-foreground">
                            {action.description}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
            {!query.data.actions.length && (
              <p className="text-xs text-muted-foreground">
                No recorded actions are available.
              </p>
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
      <ProfilePicturePortal
        imageUrl={profilePicture?.url ?? null}
        alt={profilePicture?.name ?? 'Rider'}
        onClose={() => setProfilePicture(null)}
      />
    </AdminSidePanel>
  );
}
