import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  AdminSidePanel,
  ContactCell,
  DataCard,
  DataCardHeader,
  DataPagination,
  InputControl,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import { ActionSnackbar } from '../../components/action-snackbar';
import { PANEL_BOTTOM_STYLE } from '../../components/shared-classes-2';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import {
  getFavoriteRelations,
  removeFavoriteRelation,
  type FavoriteRelation,
  type FavoriteRelationsQuery,
} from '../../favorite-drivers-api';
import { formatDate } from '../../utils/formatters';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';

const statusOptions = [
  { value: 'all', label: 'All relations' },
  { value: 'active', label: 'Active favorites' },
  { value: 'pending', label: 'Pending requests' },
];

export default function RelationsPage() {
  const [params, setParams] = useSearchParams();
  const statusParam = params.get('status');
  const status: FavoriteRelationsQuery['status'] =
    statusParam === 'active' || statusParam === 'pending' ? statusParam : 'all';
  const parsedPage = Number(params.get('page'));
  const page =
    Number.isSafeInteger(parsedPage) &&
    parsedPage > 0 &&
    parsedPage <= 2147483647
      ? parsedPage
      : 1;
  const pageSize = 20;
  const search = params.get('search') ?? '';
  const menu = useDropdownMenu();
  const client = useQueryClient();
  const [selected, setSelected] = useState<FavoriteRelation | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }
  const query = useQuery({
    queryKey: ['favoriteRelations', { search, status, page, pageSize }],
    queryFn: ({ signal }) =>
      getFavoriteRelations({ search, status, page, pageSize }, signal),
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  useEffect(() => {
    if (
      data &&
      !query.isPlaceholderData &&
      page > Math.max(1, data.totalPages)
    ) {
      const next = new URLSearchParams(params);
      next.set('page', String(Math.max(1, data.totalPages)));
      setParams(next, { replace: true });
    }
  }, [data, page, params, query.isPlaceholderData, setParams]);

  const mutation = useMutation({
    mutationFn: removeFavoriteRelation,
    onSuccess: async (_, relation) => {
      setSelected(null);
      setNotice(
        relation.status === 'active'
          ? 'Favorite relationship unlinked'
          : 'Favorite request cancelled',
      );
      await Promise.all([
        client.invalidateQueries({
          queryKey: ['favoriteRelations'],
        }),
        client.invalidateQueries({
          queryKey: ['riderFavoriteDrivers', relation.riderId],
        }),
      ]);
    },
  });
  const actionLabel = (relation: FavoriteRelation) =>
    relation.status === 'active' ? 'Unlink' : 'Cancel request';
  const actions = (relation: FavoriteRelation) => (
    <RowActionsMenu
      ariaLabel={`Actions for ${relation.riderName} and ${relation.driverName}`}
      items={[
        {
          label: actionLabel(relation),
          tone: 'danger',
          disabled: mutation.isPending || query.isPlaceholderData,
          onSelect: () => {
            mutation.reset();
            setSelected(relation);
          },
        },
      ]}
    />
  );
  const identity = (
    name: string,
    phone: string | null,
    email: string | null,
    id: string,
    kind: 'rider' | 'driver',
  ) => (
    <div className="min-w-0">
      <Link
        className="truncate font-medium text-blue-600 underline underline-offset-2 dark:text-blue-400 max-sm:inline-flex max-sm:min-h-11 max-sm:items-center max-sm:whitespace-normal max-sm:text-xs max-sm:[overflow-wrap:anywhere]"
        to={
          kind === 'rider'
            ? `/riders?riderId=${encodeURIComponent(id)}`
            : `/drivers/${encodeURIComponent(id)}`
        }
      >
        {name}
      </Link>
      <ContactCell
        phone={phone}
        email={email}
        primaryClassName="truncate text-xs text-muted-foreground max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere]"
        secondaryClassName="mt-1 truncate text-xs text-muted-foreground max-sm:mt-0 max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere]"
      />
    </div>
  );
  const unavailable = query.isPending || query.isError || !data?.items.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Relations"
        subtitle="Favorite rider–driver relationships"
      />
      <MetricsGrid gridSize={3}>
        <MetricCard
          label="Total relations"
          value={data ? data.activeCount + data.pendingCount : '—'}
        />
        <MetricCard
          label="Active favorites"
          value={data?.activeCount ?? '—'}
        />
        <MetricCard
          label="Pending requests"
          value={data?.pendingCount ?? '—'}
        />
      </MetricsGrid>
      <DataCard>
        <DataCardHeader>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_180px]">
            <InputControl
              aria-label="Search relations"
              placeholder="Search riders or drivers by name, phone or email"
              value={search}
              maxLength={200}
              onChange={(event) =>
                update({
                  search: event.target.value,
                  page: '1',
                })
              }
              onClear={() => update({ search: '', page: '1' })}
            />
            <SelectorMenu
              menuRef={menu.menuRef}
              isOpen={menu.isOpen}
              onToggle={() => menu.setIsOpen(!menu.isOpen)}
              selectedLabel={
                statusOptions.find((option) => option.value === status)
                  ?.label ?? 'All relations'
              }
              selectedValue={status}
              options={statusOptions}
              wrapperClassName="w-full"
              ariaLabel="Relation status"
              onSelect={(value) => {
                update({ status: value, page: '1' });
                menu.setIsOpen(false);
              }}
            />
          </div>
        </DataCardHeader>
        {unavailable ? (
          <div
            className="py-8 text-center text-sm max-sm:text-xs text-muted-foreground"
            role={query.isError ? 'alert' : 'status'}
          >
            {query.isPending ? (
              'Loading relations…'
            ) : query.isError ? (
              <>
                <p>Could not load relationships.</p>
                <button
                  className="btn-secondary mt-2"
                  onClick={() => void query.refetch()}
                >
                  Retry
                </button>
              </>
            ) : (
              'No relationships match this search.'
            )}
          </div>
        ) : (
          <ResponsiveDataSurface
            mobile={data.items.map((relation) => (
              <div
                key={`${relation.status}-${relation.id}`}
                className="admin-mobile-data-card text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                    <StatusPill status={relation.status} />
                    <p className="admin-mobile-stat-label">
                      {formatDate(relation.createdAt)}
                    </p>
                  </div>
                  {actions(relation)}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Rider</p>
                    {identity(
                      relation.riderName,
                      relation.riderPhone,
                      relation.riderEmail,
                      relation.riderId,
                      'rider',
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Driver</p>
                    {identity(
                      relation.driverName,
                      relation.driverPhone,
                      relation.driverEmail,
                      relation.driverId,
                      'driver',
                    )}
                  </div>
                </div>
              </div>
            ))}
            desktop={
              <TableSurface>
                <StandardTable
                  id="favorite-relations"
                  sortMode="server"
                >
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="text-left">
                        Rider
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        Driver
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        Added / requested
                      </StandardHeadCell>
                      <StandardHeadCell className={TABLE_STYLE_ROW_ACTIONS}>
                        Actions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody>
                    {data.items.map((relation) => (
                      <tr
                        key={`${relation.status}-${relation.id}`}
                        className="border-t border-border text-xs"
                      >
                        <td className="px-4 py-2">
                          {identity(
                            relation.riderName,
                            relation.riderPhone,
                            relation.riderEmail,
                            relation.riderId,
                            'rider',
                          )}
                        </td>
                        <td className="px-4 py-2">
                          {identity(
                            relation.driverName,
                            relation.driverPhone,
                            relation.driverEmail,
                            relation.driverId,
                            'driver',
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill status={relation.status} />
                        </td>
                        <td className="px-4 py-2">
                          {formatDate(relation.createdAt)}
                        </td>
                        <td className="px-4 py-2 text-right">
                          {actions(relation)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
        <DataPagination
          page={page}
          totalPages={data?.totalPages ?? 0}
          canPrev={page > 1 && !query.isFetching}
          canNext={page < (data?.totalPages ?? 0) && !query.isFetching}
          onPrev={() => update({ page: String(page - 1) })}
          onNext={() => update({ page: String(page + 1) })}
          summary={`${data?.totalCount ?? '—'} relations`}
        />
      </DataCard>
      {selected && (
        <AdminSidePanel
          labelledBy="relation-confirm-title"
          size="sm"
          closeDisabled={mutation.isPending}
          onClose={() => {
            if (!mutation.isPending) setSelected(null);
          }}
        >
          <div className="space-y-4 p-4">
            <h2
              id="relation-confirm-title"
              className="text-base font-medium text-foreground"
            >
              {actionLabel(selected)}?
            </h2>
            <p className="text-sm max-sm:text-xs text-muted-foreground">
              {selected.riderName} · {selected.driverName}
            </p>
            <p className="text-sm max-sm:text-xs text-muted-foreground">
              {selected.status === 'active'
                ? 'Remove this favorite relationship?'
                : 'Cancel this pending favorite request?'}{' '}
              A new request can be sent later.
            </p>
            {mutation.isError && (
              <div className="space-y-2">
                <p
                  role="alert"
                  className="text-sm max-sm:text-xs text-destructive"
                >
                  The relationship could not be updated. Refresh Relations and
                  try again.
                </p>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    setSelected(null);
                    mutation.reset();
                    void query.refetch();
                  }}
                >
                  Refresh relations
                </button>
              </div>
            )}
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                className="btn-secondary"
                disabled={mutation.isPending}
                onClick={() => setSelected(null)}
              >
                Keep
              </button>
              <button
                className="btn-danger"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate(selected)}
              >
                {mutation.isPending ? 'Updating…' : actionLabel(selected)}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}
      {notice && (
        <ActionSnackbar
          tone="info"
          title={notice}
          description="The relationship list has been updated."
          onDismiss={() => setNotice(null)}
        />
      )}
    </div>
  );
}
