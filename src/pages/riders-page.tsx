import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AndroidIcon from '@mui/icons-material/Android';
import AppleIcon from '@mui/icons-material/Apple';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
// import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import { getRider, getRiders } from '../api';
import {
  ContactCell,
  DataCard,
  DataCardHeader,
  DataPagination,
  LongPressTableRow,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ProfilePicturePortal,
  RowActionsMenu,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  formatContactValue,
} from '../components';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { ListRidersQuery, RiderDetails, RidersListResponse } from '../types';
import { adminQueryKeys } from '../utils/admin-query';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';
import { EcorideSearchIcon } from '@/icons-barrel';

const riderStatusOptions = [
  { value: 'all', label: 'All riders' },
  { value: 'active', label: 'Active riders' },
  { value: 'inactive', label: 'Inactive riders' },
];

const riderSortOptions = [
  { value: 'created_at', label: 'Newest first' },
  { value: 'name', label: 'Name' },
  { value: 'rides', label: 'Most rides' },
  { value: 'spent', label: 'Highest spend' },
];

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function formatDistance(meters?: number) {
  if (!meters || meters <= 0) return '—';
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatDuration(seconds?: number) {
  if (!seconds || seconds <= 0) return '—';
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

function getRiderStatusBadge(isActive: boolean) {
  return isActive ? 'badge badge-green' : 'badge badge-red';
}

function PlatformValue({ platform, appVersion }: { platform?: string; appVersion?: string }) {
  const normalizedPlatform = platform?.toLowerCase();
  const Icon = normalizedPlatform === 'android' ? AndroidIcon : normalizedPlatform === 'ios' ? AppleIcon : AndroidIcon;

  if (!Icon) return <span className="text-sm text-muted-foreground">—</span>;

  return (
    <div className="inline-flex items-center gap-1.5 text-sm text-foreground" title={`${normalizedPlatform}${appVersion ? ` ${appVersion}` : ''}`}>
      {appVersion ? <span className="font-medium">v{appVersion.replace(/^v/i, '')}</span> : null}
      <Icon sx={{ fontSize: 16 }} className="text-muted-foreground" aria-label={normalizedPlatform} />
    </div>
  );
}

function getRideStatusBadge(status: string) {
  const normalized = status.toLowerCase();
  if (normalized === 'completed') return 'badge badge-green';
  if (normalized === 'cancelled') return 'badge badge-red';
  if (normalized === 'scheduled') return 'badge badge-blue';
  if (normalized.includes('payment')) return 'badge badge-yellow';
  return 'badge badge-gray';
}

export default function RidersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState<ListRidersQuery>({
    page: 1,
    pageSize: 12,
    sortBy: 'created_at',
    sortOrder: 'desc',
  });
  const [searchInput, setSearchInput] = useState('');
  const statusMenu = useDropdownMenu();
  const sortMenu = useDropdownMenu();
  const [profilePicture, setProfilePicture] = useState<{ url: string; name: string } | null>(null);
  const [openActionsRiderId, setOpenActionsRiderId] = useState<string | null>(null);
  const selectedRiderId = searchParams.get('riderId');

  const setSelectedRiderId = (riderId: string | null) => {
    const nextParams = new URLSearchParams(searchParams);
    if (riderId) {
      nextParams.set('riderId', riderId);
    } else {
      nextParams.delete('riderId');
    }

    setSearchParams(nextParams, { replace: true });
  };

  const ridersQuery = useQuery<RidersListResponse>({
    queryKey: adminQueryKeys.riders.list(query),
    queryFn: () => getRiders(query),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const riderDetailQuery = useQuery<RiderDetails>({
    queryKey: adminQueryKeys.riders.byId(selectedRiderId),
    queryFn: () => getRider(selectedRiderId!),
    enabled: Boolean(selectedRiderId),
    staleTime: 30_000,
  });

  const riders = ridersQuery.data?.riders ?? [];
  const totalPages = ridersQuery.data?.totalPages ?? 1;

  const pageTotals = useMemo(() => {
    return riders.reduce(
      (acc, rider) => {
        acc.totalRides += rider.totalRides;
        acc.totalSpent += rider.totalAmountSpent;
        return acc;
      },
      { totalRides: 0, totalSpent: 0 },
    );
  }, [riders]);

  if (ridersQuery.isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-600">Failed to load riders.</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <PageHeader
          title="Riders"
          subtitle="Consumer account operations with ride frequency, spend, and lifecycle context."
        />

        <MetricsGrid>
          <MetricCard
            icon={<PersonOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Total Riders"
            value={ridersQuery.data?.totalCount?.toLocaleString() ?? '—'}
            note="all accounts in current filter scope"
          />
          <MetricCard
            icon={<ReceiptLongOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Rides On Page"
            value={pageTotals.totalRides.toLocaleString()}
            note="sum of visible riders"
          />
          <MetricCard
            icon={<PaidOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Spend On Page"
            value={formatMoney(pageTotals.totalSpent)}
            note="total rider spend in view"
          />
          <MetricCard
            icon={<PersonOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Active Riders"
            value={riders.filter((rider) => rider.isActive).length.toLocaleString()}
            note="status marked active"
          />
        </MetricsGrid>

        <DataCard>
          <DataCardHeader>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_180px_180px]">
              <div className="relative">
                <input
                  type="text"
                  value={searchInput}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setSearchInput(nextValue);
                    setQuery((current) => ({
                      ...current,
                      search: nextValue.trim() || undefined,
                      page: 1,
                    }));
                  }}
                  placeholder="Search riders by name, email, or phone"
                className="input-corporate rounded-full"
                style={{ paddingLeft: '2.6rem' }}
            />
            <EcorideSearchIcon sx={{ fontSize: 16 }} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              </div>

              <SelectorMenu
                menuRef={statusMenu.menuRef}
                isOpen={statusMenu.isOpen}
                selectedLabel={riderStatusOptions.find((option) => option.value === (query.isActive === undefined ? 'all' : query.isActive ? 'active' : 'inactive'))?.label ?? 'All riders'}
                options={riderStatusOptions}
                onToggle={statusMenu.toggleMenu}
                onSelect={(value) => {
                  setQuery((current) => ({
                    ...current,
                    isActive: value === 'all' ? undefined : value === 'active',
                    page: 1,
                  }));
                  statusMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />

              <SelectorMenu
                menuRef={sortMenu.menuRef}
                isOpen={sortMenu.isOpen}
                selectedLabel={riderSortOptions.find((option) => option.value === (query.sortBy ?? 'created_at'))?.label ?? 'Newest first'}
                options={riderSortOptions}
                onToggle={sortMenu.toggleMenu}
                onSelect={(selectedValue) => {
                  const value = (selectedValue || 'created_at') as Exclude<ListRidersQuery['sortBy'], undefined>;
                  const nextSortOrder: Record<string, 'asc' | 'desc'> = {
                    created_at: 'desc',
                    name: 'asc',
                    rides: 'desc',
                    spent: 'desc',
                  };
                  setQuery((current) => ({
                    ...current,
                    sortBy: value,
                    sortOrder: nextSortOrder[value] ?? 'desc',
                    page: 1,
                  }));
                  sortMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
            </div>
          </DataCardHeader>

          {ridersQuery.isLoading ? (
            <div className="flex h-48 items-center justify-center rounded-md border border-border bg-background">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
            </div>
          ) : riders.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
              No riders found for this filter.
            </div>
          ) : (
            <TableSurface>
              <StandardTable>
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell className="w-[224px]">Rider</StandardHeadCell>
                    <StandardHeadCell className="w-[100px] text-left">Status</StandardHeadCell>
                    <StandardHeadCell className="w-[100px]">Platform</StandardHeadCell>
                    <StandardHeadCell className="w-[100px] text-right">Total Rides</StandardHeadCell>
                    <StandardHeadCell className="w-[120px] text-right">Total Spent</StandardHeadCell>
                    <StandardHeadCell className="w-[140px]">Joined</StandardHeadCell>
                    <StandardHeadCell className="w-[160px]">Last Ride</StandardHeadCell>
                    <StandardHeadCell className="sticky-actions-head w-[80px] text-right">Actions</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                  {riders.map((rider) => (
                    <LongPressTableRow
                      key={rider.id}
                      className="hover:bg-muted/40"
                      onLongPress={() => setOpenActionsRiderId(rider.id)}
                    >
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-3">
                          {rider.profilePictureUrl ? (
                            <button
                              type="button"
                              className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted"
                              onClick={() => setProfilePicture({ url: rider.profilePictureUrl!, name: rider.fullName })}
                              aria-label={`View ${rider.fullName}'s profile picture`}
                            >
                              <img src={rider.profilePictureUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
                              onClick={() => setSelectedRiderId(rider.id)}
                              aria-label={`View ${rider.fullName}`}
                            >
                              {getInitials(rider.fullName)}
                            </button>
                          )}
                          <div className="min-w-0">
                            <button
                              type="button"
                              className="block max-w-full truncate text-left text-sm font-medium text-foreground hover:text-primary"
                              onClick={() => setSelectedRiderId(rider.id)}
                            >
                              {rider.fullName}
                            </button>
                            <ContactCell
                              email={rider.email}
                              phone={rider.phone}
                              primaryClassName="truncate text-xs text-muted-foreground"
                              secondaryClassName="truncate text-xs text-muted-foreground"
                              fallbackText="-"
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <span className={getRiderStatusBadge(rider.isActive)}>{rider.isActive ? 'Active' : 'Inactive'}</span>
                      </td>
                      <td className="px-4 py-2">
                        <PlatformValue platform={rider.platform} appVersion={rider.appVersion} />
                      </td>
                      <td className="px-4 py-2 text-right text-xs text-foreground">{rider.totalRides.toLocaleString()}</td>
                      <td className="px-4 py-2 text-right text-xs font-semibold text-foreground">{formatMoney(rider.totalAmountSpent)}</td>
                      <td className="px-4 py-2 text-xs text-muted-foreground">{formatDate(rider.createdAt, { mode: 'dateTimeWithYear' })}</td>
                      <td className="px-4 py-2 text-xs text-muted-foreground">{formatDate(rider.lastRideAt, { mode: 'dateTimeWithYear' })}</td>
                      <td className="sticky-actions-cell px-4 py-2 text-right">
                        <RowActionsMenu
                          open={openActionsRiderId === rider.id}
                          onOpenChange={(open) => setOpenActionsRiderId((current) => (open ? rider.id : current === rider.id ? null : current))}
                          items={[{ label: 'View Details', onSelect: () => setSelectedRiderId(rider.id) }]}
                        />
                      </td>
                    </LongPressTableRow>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          )}

          <DataPagination
            page={query.page ?? 1}
            totalPages={Math.max(totalPages, 1)}
            canPrev={(query.page ?? 1) > 1}
            canNext={(query.page ?? 1) < totalPages}
            onPrev={() => setQuery((current) => ({ ...current, page: Math.max((current.page ?? 1) - 1, 1) }))}
            onNext={() => setQuery((current) => ({ ...current, page: (current.page ?? 1) + 1 }))}
            pageSize={query.pageSize ?? 12}
            onPageSizeChange={(size) => setQuery((current) => ({ ...current, pageSize: size, page: 1 }))}
            pageSizeOptions={[12, 24, 48, 96]}
            totalCount={ridersQuery.data?.totalCount}
          />
        </DataCard>
      </div>

      {selectedRiderId ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6">
          <button type="button" className="absolute inset-0" aria-label="Close rider detail" onClick={() => setSelectedRiderId(null)} />

          <div className="relative z-10 flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-xl bg-white dark:bg-slate-950 shadow-2xl sm:rounded-xl">
            <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
              <div>
                <h2 className="text-lg font-semibold text-foreground">{riderDetailQuery.data?.fullName ?? 'Loading rider...'}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{formatContactValue(riderDetailQuery.data?.email, '-')}</span>
                  <span>{formatContactValue(riderDetailQuery.data?.phone, '-')}</span>
                  {riderDetailQuery.data ? (
                    <span className={getRiderStatusBadge(riderDetailQuery.data.isActive)}>{riderDetailQuery.data.isActive ? 'Active' : 'Inactive'}</span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                onClick={() => setSelectedRiderId(null)}
                aria-label="Close rider detail"
              >
                <CloseOutlinedIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {riderDetailQuery.isLoading ? (
                <div className="p-6 text-sm text-muted-foreground">Loading rider detail...</div>
              ) : riderDetailQuery.isError ? (
                <div className="p-6 text-sm text-red-600">Failed to load rider detail.</div>
              ) : riderDetailQuery.data ? (
                <>
                  <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
                    <div className="rounded-lg border border-border bg-muted/40 p-4">
                      <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total Rides</div>
                      <div className="mt-2 text-xl font-semibold text-foreground">{riderDetailQuery.data.totalRides.toLocaleString()}</div>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/40 p-4">
                      <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total Spent</div>
                      <div className="mt-2 text-xl font-semibold text-foreground">{formatMoney(riderDetailQuery.data.totalAmountSpent)}</div>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/40 p-4">
                      <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Joined</div>
                      <div className="mt-2 text-sm font-medium text-foreground">{formatDate(riderDetailQuery.data.createdAt, { mode: 'dateTimeWithYear' })}</div>
                    </div>
                    <div className="rounded-lg border border-border bg-muted/40 p-4">
                      <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Last Ride</div>
                      <div className="mt-2 text-sm font-medium text-foreground">{formatDate(riderDetailQuery.data.lastRideAt, { mode: 'dateTimeWithYear' })}</div>
                    </div>
                  </div>

                  <div className="px-5 pb-6">
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ride History</h3>
                    {riderDetailQuery.data.rides.length === 0 ? (
                      <div className="rounded-md border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">No rides found for this rider.</div>
                    ) : (
                      <div className="admin-table-surface overflow-x-auto rounded-md border border-border">
                        <table className="standard-data-table min-w-full table-fixed text-sm">
                          <thead className="table-head-standard">
                            <tr>
                              <th>Ride</th>
                              <th>Timeline</th>
                              <th>Route</th>
                              <th className="text-right">Fare</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {riderDetailQuery.data.rides.map((ride) => (
                              <tr key={ride.rideId} className="align-top">
                                <td className="px-4 py-4">
                                  <div className="flex items-start gap-3">
                                    {ride.routeSnapshotUrl ? (
                                      <img src={ride.routeSnapshotUrl} alt="Ride route snapshot" className="h-16 w-16 rounded-md border border-border object-cover" loading="lazy" />
                                    ) : (
                                      <div className="flex h-16 w-16 items-center justify-center rounded-md border border-dashed border-border bg-muted text-[11px] text-muted-foreground">
                                        No map
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-semibold text-foreground">{formatStatus(ride.rideType)}</span>
                                        <span className={getRideStatusBadge(ride.status)}>{formatStatus(ride.status)}</span>
                                      </div>
                                      <div className="mt-1 text-xs text-muted-foreground">
                                        {formatStatus(ride.paymentType)}{ride.isCorporateRide ? ' • Corporate' : ''}
                                      </div>
                                      <div className="mt-2 text-xs text-muted-foreground">Driver: {ride.driverName ?? 'Unassigned'}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-4 text-xs text-muted-foreground">
                                  <div>Requested: {formatDate(ride.requestTime, { mode: 'dateTimeWithYear' })}</div>
                                  <div className="mt-1">Started: {formatDate(ride.startedAt, { mode: 'dateTimeWithYear' })}</div>
                                  <div className="mt-1">Ended: {formatDate(ride.completedAt, { mode: 'dateTimeWithYear' })}</div>
                                  <div className="mt-2 font-medium text-foreground">{formatDuration(ride.durationSeconds)} • {formatDistance(ride.distanceMeters)}</div>
                                </td>
                                <td className="px-4 py-4 text-xs text-muted-foreground">
                                  <div className="max-w-[280px] truncate font-medium text-foreground">{ride.pickupLabel}</div>
                                  <div className="mt-1 max-w-[280px] truncate">to {ride.dropoffLabel}</div>
                                </td>
                                <td className="px-4 py-4 text-right text-xs">
                                  <div className="font-semibold text-foreground">{formatMoney(ride.actualFare)}</div>
                                  <div className="mt-1 text-muted-foreground">Gross {formatMoney(ride.grossFare)}</div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      <ProfilePicturePortal
        imageUrl={profilePicture?.url ?? null}
        alt={profilePicture?.name ?? 'Rider'}
        onClose={() => setProfilePicture(null)}
      />
    </>
  );
}
