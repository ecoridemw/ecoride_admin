import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { getRider, getRiders } from '../api';
import { ContactCell, ResponsiveDataSurface, SelectorMenu, formatContactValue } from '../components';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { ListRidersQuery, RiderDetails, RidersListResponse } from '../types';
import { adminQueryKeys } from '../utils/admin-query';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';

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

function getRideStatusBadge(status: string) {
  const normalized = status.toLowerCase();
  if (normalized === 'completed') return 'badge badge-green';
  if (normalized === 'cancelled') return 'badge badge-red';
  if (normalized === 'scheduled') return 'badge badge-blue';
  if (normalized.includes('payment')) return 'badge badge-yellow';
  return 'badge badge-gray';
}

export default function RidersPage() {
  const [query, setQuery] = useState<ListRidersQuery>({
    page: 1,
    pageSize: 12,
    sortBy: 'created_at',
    sortOrder: 'desc',
  });
  const [searchInput, setSearchInput] = useState('');
  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const statusMenu = useDropdownMenu();
  const sortMenu = useDropdownMenu();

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
  const statusFilterValue = query.isActive === undefined ? 'all' : query.isActive ? 'active' : 'inactive';
  const statusFilterLabel = riderStatusOptions.find((option) => option.value === statusFilterValue)?.label ?? 'All riders';
  const sortLabel = riderSortOptions.find((option) => option.value === query.sortBy)?.label ?? 'Newest first';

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
      <div className="border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-600">Failed to load riders.</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <div>
          <h1 className="ecoride-header">Riders</h1>
          <p className="text-xs text-gray-600">Consumer accounts with ride counts, spend totals, and enriched ride history.</p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:max-w-4xl">
          <div className="rounded-2xl border border-gray-200 bg-white px-4 py-4">
            <div className="text-[11px] uppercase tracking-[0.18em] text-gray-400">Total Riders</div>
            <div className="mt-2 text-2xl font-bold text-gray-900">{ridersQuery.data?.totalCount?.toLocaleString() ?? '—'}</div>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white px-4 py-4">
            <div className="text-[11px] uppercase tracking-[0.18em] text-gray-400">Rides On Page</div>
            <div className="mt-2 text-2xl font-bold text-gray-900">{pageTotals.totalRides.toLocaleString()}</div>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white px-4 py-4">
            <div className="text-[11px] uppercase tracking-[0.18em] text-gray-400">Spend On Page</div>
            <div className="mt-2 text-2xl font-bold text-gray-900">{formatMoney(pageTotals.totalSpent)}</div>
          </div>
        </div>

        <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
          <div className="relative flex-1">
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
              placeholder="Search riders by name, email, or phone..."
              className="input rounded-full"
              style={{ paddingLeft: '2.6rem' }}
            />
            <svg className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>

          <div className="w-full xl:w-56">
            <label className="mb-1 block text-xs font-medium text-gray-600">Account Status</label>
            <SelectorMenu
              menuRef={statusMenu.menuRef}
              isOpen={statusMenu.isOpen}
              selectedLabel={statusFilterLabel}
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
          </div>

          <div className="w-full xl:w-56">
            <label className="mb-1 block text-xs font-medium text-gray-600">Sort By</label>
            <SelectorMenu
              menuRef={sortMenu.menuRef}
              isOpen={sortMenu.isOpen}
              selectedLabel={sortLabel}
              options={riderSortOptions}
              onToggle={sortMenu.toggleMenu}
              onSelect={(value) => {
                const nextSortOrder: Record<string, 'asc' | 'desc'> = {
                  created_at: 'desc',
                  name: 'asc',
                  rides: 'desc',
                  spent: 'desc',
                };
                setQuery((current) => ({
                  ...current,
                  sortBy: value as ListRidersQuery['sortBy'],
                  sortOrder: nextSortOrder[value] ?? 'desc',
                  page: 1,
                }));
                sortMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />
          </div>
        </div>

        {ridersQuery.isLoading ? (
          <div className="flex h-56 items-center justify-center rounded-2xl border border-gray-200 bg-white">
            <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-primary-600"></div>
          </div>
        ) : riders.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center text-sm text-gray-500">
            No riders found for this filter.
          </div>
        ) : (
          <ResponsiveDataSurface
            className="rounded-2xl border border-gray-200 bg-white"
            mobile={riders.map((rider) => (
              <button
                key={rider.id}
                type="button"
                className="admin-mobile-data-card w-full text-left transition-colors hover:bg-gray-50"
                onClick={() => setSelectedRiderId(rider.id)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700">
                      {rider.profilePictureUrl ? (
                        <img src={rider.profilePictureUrl} alt="" className="h-11 w-11 rounded-full object-cover" />
                      ) : (
                        getInitials(rider.fullName)
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">{rider.fullName}</p>
                      <ContactCell
                        email={rider.email}
                        phone={rider.phone}
                        primaryClassName="truncate text-xs text-gray-500"
                        secondaryClassName="truncate text-xs text-gray-500"
                        fallbackText="-"
                      />
                    </div>
                  </div>
                  <span className={getRiderStatusBadge(rider.isActive)}>{rider.isActive ? 'Active' : 'Inactive'}</span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="admin-mobile-stat-label">Total rides</p>
                    <p className="admin-mobile-stat-value">{rider.totalRides.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">Total spent</p>
                    <p className="admin-mobile-stat-value">{formatMoney(rider.totalAmountSpent)}</p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">Joined</p>
                    <p className="admin-mobile-stat-value">{formatDate(rider.createdAt)}</p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">Last ride</p>
                    <p className="admin-mobile-stat-value">{formatDate(rider.lastRideAt, { mode: 'dateTime' })}</p>
                  </div>
                </div>
              </button>
            ))}
            desktop={
              <div className="overflow-x-auto">
                <table className="min-w-full table-fixed">
                  <thead className="bg-teal-600/85 text-white">
                    <tr>
                      <th className="w-[260px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Rider</th>
                      <th className="w-[220px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Contact</th>
                      <th className="w-[100px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Status</th>
                      <th className="w-[120px] px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.16em]">Total Rides</th>
                      <th className="w-[140px] px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.16em]">Total Spent</th>
                      <th className="w-[160px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Joined</th>
                      <th className="w-[160px] px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Last Ride</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {riders.map((rider) => (
                      <tr
                        key={rider.id}
                        className="cursor-pointer transition-colors hover:bg-gray-50"
                        onClick={() => setSelectedRiderId(rider.id)}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700">
                              {rider.profilePictureUrl ? (
                                <img src={rider.profilePictureUrl} alt="" className="h-11 w-11 rounded-full object-cover" />
                              ) : (
                                getInitials(rider.fullName)
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-gray-900">{rider.fullName}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <ContactCell email={rider.email} phone={rider.phone} fallbackText="-" />
                        </td>
                        <td className="px-4 py-3 text-xs"><span className={getRiderStatusBadge(rider.isActive)}>{rider.isActive ? 'Active' : 'Inactive'}</span></td>
                        <td className="px-4 py-3 text-right text-sm text-gray-700">{rider.totalRides.toLocaleString()}</td>
                        <td className="px-4 py-3 text-right text-sm font-semibold text-gray-900">{formatMoney(rider.totalAmountSpent)}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{formatDate(rider.createdAt, { mode: 'dateTimeWithYear' })}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{formatDate(rider.lastRideAt, { mode: 'dateTimeWithYear' })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          />
        )}

        <div className="flex items-center justify-between gap-3 text-sm text-gray-600">
          <div>
            Page {query.page ?? 1} of {Math.max(totalPages, 1)}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-full border border-gray-200 px-4 py-2 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={(query.page ?? 1) <= 1}
              onClick={() => setQuery((current) => ({ ...current, page: Math.max((current.page ?? 1) - 1, 1) }))}
            >
              Previous
            </button>
            <button
              type="button"
              className="rounded-full border border-gray-200 px-4 py-2 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={(query.page ?? 1) >= totalPages}
              onClick={() => setQuery((current) => ({ ...current, page: (current.page ?? 1) + 1 }))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {selectedRiderId ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-gray-900/30 p-0 sm:items-center sm:p-6">
          <button type="button" className="absolute inset-0" aria-label="Close rider detail" onClick={() => setSelectedRiderId(null)} />

          <div className="relative z-10 flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-5">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">{riderDetailQuery.data?.fullName ?? 'Loading rider...'}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <span>{formatContactValue(riderDetailQuery.data?.email, '-')}</span>
                  <span>{formatContactValue(riderDetailQuery.data?.phone, '-')}</span>
                  {riderDetailQuery.data ? (
                    <span className={getRiderStatusBadge(riderDetailQuery.data.isActive)}>{riderDetailQuery.data.isActive ? 'Active' : 'Inactive'}</span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                className="rounded-full p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                onClick={() => setSelectedRiderId(null)}
                aria-label="Close rider detail"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {riderDetailQuery.isLoading ? (
                <div className="p-6 text-sm text-gray-500">Loading rider detail…</div>
              ) : riderDetailQuery.isError ? (
                <div className="p-6 text-sm text-red-600">Failed to load rider detail.</div>
              ) : riderDetailQuery.data ? (
                <>
                  <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
                    <div className="rounded-2xl bg-gray-50 p-4">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-gray-400">Total Rides</div>
                      <div className="mt-2 text-xl font-bold text-gray-900">{riderDetailQuery.data.totalRides.toLocaleString()}</div>
                    </div>
                    <div className="rounded-2xl bg-gray-50 p-4">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-gray-400">Total Spent</div>
                      <div className="mt-2 text-xl font-bold text-gray-900">{formatMoney(riderDetailQuery.data.totalAmountSpent)}</div>
                    </div>
                    <div className="rounded-2xl bg-gray-50 p-4">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-gray-400">Joined</div>
                      <div className="mt-2 text-sm font-semibold text-gray-900">{formatDate(riderDetailQuery.data.createdAt, { mode: 'dateTimeWithYear' })}</div>
                    </div>
                    <div className="rounded-2xl bg-gray-50 p-4">
                      <div className="text-[11px] uppercase tracking-[0.18em] text-gray-400">Last Ride</div>
                      <div className="mt-2 text-sm font-semibold text-gray-900">{formatDate(riderDetailQuery.data.lastRideAt, { mode: 'dateTimeWithYear' })}</div>
                    </div>
                  </div>

                  <div className="px-5 pb-6">
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Ride History</h3>
                    {riderDetailQuery.data.rides.length === 0 ? (
                      <div className="rounded-2xl border border-gray-100 px-6 py-12 text-center text-sm text-gray-400">No rides found for this rider.</div>
                    ) : (
                      <div className="overflow-x-auto rounded-2xl border border-gray-100">
                        <table className="min-w-full text-sm">
                          <thead className="bg-gray-50 text-gray-600">
                            <tr>
                              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em]">Ride</th>
                              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em]">Timeline</th>
                              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.14em]">Route</th>
                              <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.14em]">Fare</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {riderDetailQuery.data.rides.map((ride) => (
                              <tr key={ride.rideId} className="align-top">
                                <td className="px-4 py-4">
                                  <div className="flex items-start gap-3">
                                    {ride.routeSnapshotUrl ? (
                                      <img src={ride.routeSnapshotUrl} alt="Ride route snapshot" className="h-16 w-16 rounded-2xl border border-gray-200 object-cover" loading="lazy" />
                                    ) : (
                                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-gray-50 text-[11px] text-gray-400">
                                        No map
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-semibold text-gray-900">{formatStatus(ride.rideType)}</span>
                                        <span className={getRideStatusBadge(ride.status)}>{formatStatus(ride.status)}</span>
                                      </div>
                                      <div className="mt-1 text-xs text-gray-500">{formatStatus(ride.paymentType)}{ride.isCorporateRide ? ' • Corporate' : ''}</div>
                                      <div className="mt-2 text-xs text-gray-600">Driver: {ride.driverName ?? 'Unassigned'}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-4 text-xs text-gray-600">
                                  <div>Requested: {formatDate(ride.requestTime, { mode: 'dateTimeWithYear' })}</div>
                                  <div className="mt-1">Started: {formatDate(ride.startedAt, { mode: 'dateTimeWithYear' })}</div>
                                  <div className="mt-1">Ended: {formatDate(ride.completedAt, { mode: 'dateTimeWithYear' })}</div>
                                  <div className="mt-2 font-medium text-gray-900">{formatDuration(ride.durationSeconds)} • {formatDistance(ride.distanceMeters)}</div>
                                </td>
                                <td className="px-4 py-4 text-xs text-gray-600">
                                  <div className="max-w-[280px] truncate font-medium text-gray-900">{ride.pickupLabel}</div>
                                  <div className="mt-1 max-w-[280px] truncate text-gray-500">to {ride.dropoffLabel}</div>
                                </td>
                                <td className="px-4 py-4 text-right text-xs">
                                  <div className="font-semibold text-gray-900">{formatMoney(ride.actualFare)}</div>
                                  <div className="mt-1 text-gray-500">Gross {formatMoney(ride.grossFare)}</div>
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
    </>
  );
}