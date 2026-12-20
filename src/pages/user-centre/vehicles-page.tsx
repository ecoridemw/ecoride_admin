import { useCallback, useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getVehicleRegister, type VehicleRegisterQuery } from '../../api';
import type { VehicleRegisterItem as Vehicle } from '../../types';
import { adminQueryKeys, shouldRetryAdminQuery } from '../../utils/admin-query';
import {
  ActionSnackbar,
  type ActionSnackbarMessage,
} from '../../components/action-snackbar';
import {
  reconcileVehicleRegister,
  registerDate,
  registerUpdateNotice,
} from '../../utils/admin-vehicle';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import {
  DataCard,
  DataCardHeader,
  DataState,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SearchInputControl,
  SelectorMenu,
  StatusPill,
} from '../../components';
import { DataPagination } from '../../components/data-page-primitives';
import {
  StandardColumnTable,
  type StandardColumn,
} from '../../components/standard-column-table';
import { LicensePlateDisplay } from '../../components/license-plate-display';
import { VehicleDriversPanel } from '../../components/vehicle-drivers-panel';
import {
  VehicleDetailDialog,
  type VehicleDialogView,
} from '../../components/vehicle-detail-dialog';

const defaults: VehicleRegisterQuery = {
  page: 1,
  pageSize: 10,
  search: '',
  sharing: 'all',
  status: 'all',
  sortBy: 'createdAt',
  sortDirection: 'desc',
};
const link =
  'inline-block text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300';

function Filter<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const menu = useDropdownMenu();
  return (
    <SelectorMenu
      menuRef={menu.menuRef}
      isOpen={menu.isOpen}
      ariaLabel={label}
      selectedLabel={
        options.find((item) => item.value === value)?.label ?? label
      }
      options={options}
      onToggle={menu.toggleMenu}
      onSelect={(next) => {
        const selected = options.find((item) => item.value === next);
        if (selected) onChange(selected.value);
        menu.closeMenu();
      }}
      wrapperClassName="w-full sm:w-[190px]"
    />
  );
}

type View = VehicleDialogView | 'drivers';
function registerColumns(
  open: (vehicle: Vehicle, view: View) => void,
): StandardColumn<Vehicle>[] {
  const cells: StandardColumn<Vehicle>[] = [
    {
      key: 'licensePlate',
      label: 'Plate',
      sortable: true,
      render: (r) => (
        <LicensePlateDisplay
          compact
          licensePlate={r.licensePlate}
          licensePlateColor={r.licensePlateColor}
        />
      ),
    },
    {
      key: 'vehicle',
      label: 'Vehicle',
      render: (r) => (
        <>
          <div className="font-medium">
            {r.year} {r.make} {r.model}
          </div>
          <p className="text-muted-foreground mt-1">
            {r.color} · {r.capacity} passengers
          </p>
          <StatusPill tone={r.isActive ? 'success' : 'neutral'}>
            {r.isActive ? 'Active' : 'Inactive'}
          </StatusPill>
        </>
      ),
    },
    {
      key: 'drivers',
      label: 'Drivers',
      render: (r) => (
        <div className="max-w-[235px] space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            {r.isShared && <StatusPill tone="info">Shared vehicle</StatusPill>}
            {r.drivers.length} driver{r.drivers.length === 1 ? '' : 's'}
          </div>
          {r.drivers.length > 0 && (
            <button
              type="button"
              className={link}
              onClick={() => open(r, 'drivers')}
            >
              {r.drivers.map((driver) => driver.name).join(', ')}
            </button>
          )}
        </div>
      ),
    },
    {
      key: 'createdAt',
      label: 'Added',
      sortable: true,
      render: (r) => registerDate(r.createdAt),
    },
    {
      key: 'updatedAt',
      label: 'Last updated',
      sortable: true,
      render: (r) => registerDate(r.updatedAt),
    },
    {
      key: 'updates',
      label: 'Updates',
      render: (r) => (
        <button
          type="button"
          className={link}
          aria-label={`${r.updateCount} updates for ${r.licensePlate}`}
          onClick={() => open(r, 'audit')}
        >
          {r.updateCount}
        </button>
      ),
    },
    {
      key: 'rides',
      label: 'Rides',
      render: (r) => (
        <button
          type="button"
          className={link}
          aria-label={`${r.rideCount} rides for ${r.licensePlate}`}
          onClick={() => open(r, 'rides')}
        >
          {r.rideCount}
        </button>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <RowActionsMenu
          items={[
            { label: 'View vehicle', onSelect: () => open(r, 'overview') },
            { label: 'View drivers', onSelect: () => open(r, 'drivers') },
            { label: 'Update log', onSelect: () => open(r, 'audit') },
            { label: 'Ride history', onSelect: () => open(r, 'rides') },
          ]}
        />
      ),
    },
  ];
  const widths = [
    '!w-[10%]',
    '!w-[16%]',
    '!w-[23%]',
    '!w-[11%]',
    '!w-[14%]',
    '!w-[9%]',
    '!w-[8%]',
    '!w-[9%]',
  ];
  return cells.map((cell, index) => ({
    ...cell,
    sortable: cell.sortable === true,
    headerClassName: widths[index],
    cellClassName:
      '!text-xs ' +
      (cell.key === 'drivers' || cell.key === 'vehicle'
        ? '[overflow-wrap:anywhere]'
        : 'whitespace-nowrap'),
  }));
}

export default function VehiclesPage() {
  const client = useQueryClient();
  const [query, setQuery] = useState(defaults);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<ActionSnackbarMessage | null>(null);
  const dismiss = useCallback(() => setNotice(null), []);
  const [panel, setPanel] = useState<{ id: string; view: View } | null>(null);
  useEffect(() => {
    if (search.trim() === query.search) return;
    const timer = setTimeout(
      () => setQuery((prev) => ({ ...prev, page: 1, search: search.trim() })),
      300,
    );
    return () => clearTimeout(timer);
  }, [search, query.search]);
  const result = useQuery({
    queryKey: adminQueryKeys.vehicles.registerPage(query),
    queryFn: () => getVehicleRegister(query),
    retry: shouldRetryAdminQuery,
  });
  const { data } = result;
  const rows = data?.items ?? [];
  const { query: validQuery, selected } = reconcileVehicleRegister(
    query,
    result.isSuccess ? data : undefined,
    panel?.id,
  );
  if (panel && !selected) setPanel(null);
  if (validQuery !== query) setQuery(validQuery);
  const close = () => setPanel(null);
  const columns = registerColumns((vehicle, view) =>
    setPanel({ id: vehicle.id, view }),
  );
  const filter = (patch: Partial<VehicleRegisterQuery>) =>
    setQuery((prev) => ({ ...prev, ...patch, page: 1 }));
  const pageTo = (page: number) => setQuery((prev) => ({ ...prev, page }));
  const reset = () => {
    setSearch('');
    setQuery(defaults);
  };
  async function refresh(vehicle: Vehicle, message: string) {
    const ids = new Set([
      vehicle.driverId,
      ...vehicle.drivers.map((driver) => driver.driverId),
    ]);
    const keys = [
      adminQueryKeys.vehicles.register,
      adminQueryKeys.vehicles.activity(vehicle.id),
      adminQueryKeys.drivers.all,
      ...Array.from(ids, (id) => adminQueryKeys.drivers.byId(id)),
      adminQueryKeys.compliance.pendingDocuments,
      adminQueryKeys.stats.all,
      adminQueryKeys.shell.all,
    ];
    await Promise.all(
      keys.map((queryKey) => client.invalidateQueries({ queryKey })),
    );
    const state = client.getQueryState<
      Awaited<ReturnType<typeof getVehicleRegister>>
    >(adminQueryKeys.vehicles.registerPage(query));
    setNotice(
      registerUpdateNotice(
        message,
        state?.status === 'success',
        Boolean(
          reconcileVehicleRegister(query, state?.data, vehicle.id).selected,
        ),
      ),
    );
  }
  return (
    <div className="space-y-4">
      {notice && (
        <ActionSnackbar
          {...notice}
          onDismiss={dismiss}
        />
      )}
      <PageHeader
        title="Vehicle register"
        subtitle={
          data
            ? `${data.totalCount} vehicle${data.totalCount === 1 ? '' : 's'} · ${data.sharedCount} shared vehicle${data.sharedCount === 1 ? '' : 's'}`
            : undefined
        }
      />
      <DataCard>
        <DataCardHeader>
          <div className="flex gap-2 max-sm:flex-col">
            <SearchInputControl
              aria-label="Search by plate, vehicle or driver"
              wrapperClassName="flex-1"
              placeholder="Search by plate, vehicle or driver"
              value={search}
              onValueChange={setSearch}
            />
            <Filter<VehicleRegisterQuery['sharing']>
              label="Vehicle sharing"
              value={query.sharing}
              options={[
                { value: 'all', label: 'All vehicles' },
                { value: 'shared', label: 'Shared vehicles' },
                { value: 'private', label: 'Private vehicles' },
                { value: 'fleet', label: 'Fleet vehicles' },
              ]}
              onChange={(sharing) => filter({ sharing })}
            />
            <Filter<VehicleRegisterQuery['status']>
              label="Vehicle status"
              value={query.status}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
              onChange={(status) => filter({ status })}
            />
            <button
              type="button"
              className="btn-secondary"
              onClick={reset}
            >
              Reset
            </button>
          </div>
        </DataCardHeader>
        {result.isPending ? (
          <DataState
            kind="loading"
            label="Loading vehicles"
          />
        ) : result.isError ? (
          <DataState
            kind="error"
            message="Vehicles could not be loaded."
            onRetry={() => void result.refetch()}
          />
        ) : !rows.length ? (
          <DataState
            kind="empty"
            title="No vehicles found"
            action={
              <button
                type="button"
                className="btn-secondary"
                onClick={reset}
              >
                Reset filters
              </button>
            }
          />
        ) : (
          <>
            <ResponsiveDataSurface
              mobile={rows.map((r) => (
                <div
                  key={r.id}
                  className="admin-mobile-data-card space-y-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    {columns[0].render(r)}
                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      {columns[1].render(r)}
                    </div>
                    {columns[7].render(r)}
                  </div>
                  {columns[2].render(r)}
                  <div className="grid grid-cols-2 gap-2">
                    {columns.slice(3, 7).map((c) => (
                      <div key={c.key}>
                        <div className="text-muted-foreground">{c.label}</div>
                        {c.render(r)}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              desktop={
                <StandardColumnTable
                  columns={columns}
                  rows={rows}
                  visibleKeys={columns.map((c) => c.key)}
                  rowKey={(r) => r.id}
                  sort={{
                    key: query.sortBy,
                    direction:
                      query.sortDirection === 'asc'
                        ? 'ascending'
                        : 'descending',
                  }}
                  onSortChange={({ key, direction }) => {
                    if (
                      key === 'licensePlate' ||
                      key === 'createdAt' ||
                      key === 'updatedAt'
                    )
                      filter({
                        sortBy: key,
                        sortDirection:
                          direction === 'ascending' ? 'asc' : 'desc',
                      });
                  }}
                />
              }
            />
            <DataPagination
              page={result.data.page}
              pageSize={result.data.pageSize}
              totalCount={result.data.totalCount}
              totalPages={result.data.totalPages}
              onPageSizeChange={(pageSize) => filter({ pageSize })}
              canPrev={query.page > 1 && !result.isFetching}
              canNext={
                query.page < result.data.totalPages && !result.isFetching
              }
              onPrev={() => pageTo(query.page - 1)}
              onNext={() => pageTo(query.page + 1)}
            />
          </>
        )}
      </DataCard>
      {selected &&
        panel &&
        (panel.view === 'drivers' ? (
          <VehicleDriversPanel
            vehicle={selected}
            onClose={close}
          />
        ) : (
          <VehicleDetailDialog
            vehicle={selected}
            driverId={selected.driverId}
            initialView={panel.view}
            onClose={close}
            onUpdated={(message) => refresh(selected, message)}
          />
        ))}
    </div>
  );
}
