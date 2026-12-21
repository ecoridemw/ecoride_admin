import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DataPagination, PageHeader } from '../../components';
import {
  ActionSnackbar,
  type ActionSnackbarMessage,
} from '../../components/action-snackbar';
import { DataState } from '../../components/data-state';
import { SearchInputControl } from '../../components/form-controls';
import { InlineNotice } from '../../components/inline-notice';
import { LicensePlateDisplay } from '../../components/license-plate-display';
import { StatusPill } from '../../components/status-pill';
import { VehicleDriverRow } from '../../components/vehicle-drivers-panel';
import { useAdminDialog } from '../../context/admin-dialog-context';
import type { User } from '../../types';
import { hasAdminTier } from '../../utils/admin-access';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../../utils/admin-query';
import { formatDate } from '../../utils/formatters';
import {
  decideVehicleShare,
  getShareReviews,
  type VehicleShareReview,
} from '../../vehicle-share-reviews-api';

export function canReviewVehicleShares(user: User | null | undefined) {
  return (
    hasAdminTier(user, 'super_admin') ||
    (hasAdminTier(user, 'admin') &&
      user?.approvalPrivileges?.canApproveVehicleRequests === true)
  );
}

export function usePendingShareCount(
  actorId: string | undefined,
  enabled: boolean,
) {
  const params = {
    status: 'pending',
    page: 1,
    pageSize: 1,
    countOnly: true,
  } as const;
  return useQuery({
    queryKey: adminQueryKeys.vehicleShares.list(actorId, params),
    queryFn: ({ signal }) => getShareReviews(params, signal),
    select: (data) => data.pendingCount,
    enabled: enabled && Boolean(actorId),
    retry: shouldRetryAdminQuery,
    refetchInterval: adminPollingTiers.standard,
  }).data;
}

export function VehicleSharingQueue({
  actorId,
  status,
}: {
  actorId: string;
  status: 'pending' | 'reviewed';
}) {
  const dialog = useAdminDialog();
  const cache = useQueryClient();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ page: 1, search: '' });
  const [notice, setNotice] = useState<ActionSnackbarMessage | null>(null);
  const dismiss = useCallback(() => setNotice(null), []);
  useEffect(() => {
    if (search.trim() === filters.search) return;
    const id = window.setTimeout(
      () => setFilters({ page: 1, search: search.trim() }),
      300,
    );
    return () => window.clearTimeout(id);
  }, [search, filters.search]);
  const params = { ...filters, status, pageSize: 20 };
  const query = useQuery({
    queryKey: adminQueryKeys.vehicleShares.list(actorId, params),
    queryFn: ({ signal }) => getShareReviews(params, signal),
    retry: shouldRetryAdminQuery,
    refetchInterval: status === 'pending' ? adminPollingTiers.queue : false,
  });
  const data = query.data;
  useEffect(() => {
    if (data && filters.page > Math.max(1, data.totalPages)) {
      setFilters((current) => ({
        ...current,
        page: Math.max(1, data.totalPages),
      }));
    }
  }, [data, filters.page]);

  const decision = useMutation({
    mutationFn: decideVehicleShare,
    retry: false,
    onSuccess: (_, { request, approved }) => {
      setNotice({
        tone: 'success',
        title: approved ? 'Sharing approved' : 'Sharing declined',
        description: request.licensePlate,
      });
    },
    onError: () =>
      setNotice({
        tone: 'error',
        title: 'We could not confirm this decision',
        description:
          'Check the request and try again. The guest must be offline for approval.',
      }),
    onSettled: async (_, __, { request }) => {
      await Promise.all(
        [
          adminQueryKeys.vehicleShares.all,
          adminQueryKeys.vehicles.register,
          adminQueryKeys.vehicles.activity(request.vehicleId),
          adminQueryKeys.drivers.byId(request.guest.driverId),
          adminQueryKeys.drivers.byId(request.owner.driverId),
        ].map((queryKey) => cache.invalidateQueries({ queryKey })),
      );
    },
  });
  const decide = async (request: VehicleShareReview, approved: boolean) => {
    if (decision.isPending) return;
    const message = approved
      ? `Have we verified permission for ${request.guest.name} to use ${request.licensePlate} with ${request.owner.name}? Approve vehicle sharing?`
      : `Decline ${request.guest.name}’s request to use ${request.licensePlate}?`;
    if (await dialog.confirm(message)) decision.mutate({ request, approved });
  };

  return (
    <>
      <PageHeader
        title="Vehicle Sharing"
        subtitle="Verify the guest driver’s request with the primary driver before approval."
      />
      <div className="flex gap-2">
        <SearchInputControl
          wrapperClassName="flex-1"
          aria-label="Search vehicle sharing"
          placeholder="Search by plate, guest or primary driver"
          value={search}
          onValueChange={setSearch}
        />
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            setSearch('');
            setFilters({ page: 1, search: '' });
          }}
        >
          Reset
        </button>
      </div>
      {notice && (
        <ActionSnackbar
          {...notice}
          onDismiss={dismiss}
        />
      )}
      {query.isError ? (
        <DataState
          kind="error"
          message="We could not load vehicle sharing requests."
          onRetry={() => void query.refetch()}
        />
      ) : !data ? (
        <DataState kind="loading" />
      ) : !data.items.length ? (
        <DataState
          kind="empty"
          title="No matching sharing requests"
        />
      ) : (
        <>
          <div className="grid grid-cols-2 max-sm:grid-cols-1 -mx-gutter mt-2 border-t border-border">
            {data.items.map((request) => {
              const pending =
                status === 'pending' &&
                request.status === 'pending' &&
                !!request.acceptedAt;
              return (
                <div
                  key={request.id}
                  className="bg-card border-r border-b p-5 max-sm:border-r-0 max-sm:p-4 border-border hover:bg-muted/40 transition-all"
                >
                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone="info">Vehicle Sharing</StatusPill>
                      <StatusPill status={request.status} />
                      <span className="text-xs text-muted-foreground">
                        Submitted {formatDate(request.createdAt)}
                      </span>
                      {request.reviewedAt && (
                        <span className="text-xs text-muted-foreground">
                          Reviewed {formatDate(request.reviewedAt)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <LicensePlateDisplay
                        compact
                        licensePlate={request.licensePlate}
                        licensePlateColor={request.licensePlateColor}
                      />
                      <div>
                        <div className="font-medium">
                          {[request.year, request.make, request.model]
                            .filter(Boolean)
                            .join(' ')}
                        </div>
                        <div className="text-muted-foreground">
                          {[
                            request.color,
                            request.capacity &&
                              `${request.capacity} passengers`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>
                    <ul className="divide-y divide-border">
                      <VehicleDriverRow driver={request.guest} />
                      <VehicleDriverRow driver={request.owner} />
                    </ul>
                    {pending && (
                      <>
                        {!request.canReview && (
                          <InlineNotice tone="info">
                            {request.canReject
                              ? 'Approval is unavailable. Check that sharing is enabled and the guest is offline.'
                              : 'This request needs an independent, authorised reviewer.'}
                          </InlineNotice>
                        )}
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            className="btn-green text-xs"
                            disabled={!request.canReview || decision.isPending}
                            onClick={() => void decide(request, true)}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn-danger text-xs"
                            disabled={!request.canReject || decision.isPending}
                            onClick={() => void decide(request, false)}
                          >
                            Decline
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {data.totalPages > 1 && (
            <DataPagination
              page={filters.page}
              totalPages={data.totalPages}
              totalCount={data.totalCount}
              canPrev={filters.page > 1}
              canNext={filters.page < data.totalPages}
              onPrev={() =>
                setFilters((previous) => ({
                  ...previous,
                  page: previous.page - 1,
                }))
              }
              onNext={() =>
                setFilters((previous) => ({
                  ...previous,
                  page: previous.page + 1,
                }))
              }
            />
          )}
        </>
      )}
    </>
  );
}
