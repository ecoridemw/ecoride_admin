import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getLiveRides } from '../api';
import { DateInputField, ResponsiveDataSurface, SelectorMenu } from '../components';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { formatMK } from '../utils/formatters';
import { adminPollingTiers } from '../utils/admin-query';

const PAGE_SIZE = 20;

type RideStatusFilter =
  | 'all'
  | 'requested'
  | 'scheduled'
  | 'matching'
  | 'accepted'
  | 'driver_arriving'
  | 'driver_arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

const statusOptions: Array<{ value: RideStatusFilter; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'matching', label: 'Matching' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'driver_arriving', label: 'Driver En Route' },
  { value: 'driver_arrived', label: 'Driver Arrived' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

type ActivityMetricView = 'all' | 'in_progress' | 'completed' | 'fare_collected' | 'actual_fare';

function formatStatus(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }

  const normalized = value.trim().toLowerCase();
  const labelMap: Record<string, string> = {
    requested: 'Requested',
    scheduled: 'Scheduled',
    matching: 'Matching',
    accepted: 'Accepted',
    driver_arriving: 'Driver En Route',
    en_route: 'Driver En Route',
    driver_arrived: 'Driver Arrived',
    arrived: 'Driver Arrived',
    in_progress: 'In Progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };

  const mapped = labelMap[normalized];
  if (mapped) {
    return mapped;
  }

  return value
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }

  return parsed.toLocaleString();
}

function toIsoFromDatetimeLocal(value: string): string | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }

  return parsed.toISOString();
}

function formatRideType(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }

  return value
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDistance(distanceMeters: number | null | undefined): string {
  if (distanceMeters === null || distanceMeters === undefined || !Number.isFinite(distanceMeters)) {
    return '—';
  }

  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export default function RidesActivityPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<RideStatusFilter>('all');
  const [activityView, setActivityView] = useState<ActivityMetricView>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [expandedRideId, setExpandedRideId] = useState<string | null>(null);
  const statusMenu = useDropdownMenu();
  const activityMenu = useDropdownMenu();

  const fromUtc = useMemo(() => toIsoFromDatetimeLocal(dateRange.start), [dateRange.start]);
  const toUtc = useMemo(() => toIsoFromDatetimeLocal(dateRange.end), [dateRange.end]);
  const selectedStatusLabel = statusOptions.find((option) => option.value == status)?.label ?? 'All statuses';

  const query = useQuery({
    queryKey: ['adminRidesActivity', page, status, fromUtc, toUtc],
    queryFn: () =>
      getLiveRides({
        page,
        pageSize: PAGE_SIZE,
        status: status === 'all' ? undefined : status,
        fromUtc,
        toUtc,
        liveOnly: false,
      }),
    refetchInterval: adminPollingTiers.standard,
  });

  const rides = query.data?.rides ?? [];
  const totalCount = query.data?.totalCount ?? 0;
  const totalPages = query.data?.totalPages ?? 1;
  const totalSpend = useMemo(() => rides.reduce((sum, ride) => sum + (ride.fare ?? 0), 0), [rides]);
  const inProgressCount = useMemo(() => rides.filter((ride) => ride.status?.toLowerCase() === 'in_progress').length, [rides]);
  const completedCount = useMemo(() => rides.filter((ride) => ride.status?.toLowerCase() === 'completed').length, [rides]);
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();

  const displayedRides = useMemo(() => {
    let filtered = rides;

    if (activityView === 'in_progress' || activityView === 'completed') {
      filtered = filtered.filter((ride) => ride.status?.toLowerCase() === activityView);
    }

    if (normalizedSearchTerm) {
      filtered = filtered.filter((ride) => {
        const riderName = (ride.riderName ?? '').toLowerCase();
        const driverName = (ride.driverName ?? '').toLowerCase();
        return riderName.includes(normalizedSearchTerm) || driverName.includes(normalizedSearchTerm);
      });
    }

    return filtered;
  }, [activityView, normalizedSearchTerm, rides]);

  const showDetailMetric = (metric: Exclude<ActivityMetricView, 'all'>) =>
    activityView === 'all' || activityView === metric;

  const canGoPrev = page > 1;
  const canGoNext = page < totalPages;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="ecoride-header">Rides Activity</h1>
        <p className="text-xs text-gray-600">Monitor historical and live ride operations with timeline and route context.</p>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <div className="flex min-h-[100px] flex-col justify-center py-2 pr-6">
          <div className="text-xs text-gray-700">Total Rides</div>
          <div className="text-xl font-bold text-gray-900">{totalCount.toLocaleString()}</div>
        </div>
        <div className="flex min-h-[100px] flex-col justify-center py-2 pr-6">
          <div className="text-xs text-gray-700">Page Spend</div>
          <div className="text-xl font-bold text-gray-900">{formatMK(totalSpend)}</div>
        </div>
        <div className="flex min-h-[100px] flex-col justify-center py-2 pr-6">
          <div className="text-xs text-gray-700">In Progress</div>
          <div className="text-xl font-bold text-gray-900">{inProgressCount.toLocaleString()}</div>
        </div>
        <div className="flex min-h-[100px] flex-col justify-center py-2 pr-6">
          <div className="text-xs text-gray-700">Completed</div>
          <div className="text-xl font-bold text-gray-900">{completedCount.toLocaleString()}</div>
        </div>
        <div className="flex min-h-[100px] flex-col justify-center py-2 pr-6">
          <div className="text-xs text-gray-700">Current Page</div>
          <div className="text-xl font-bold text-gray-900">{query.data?.page ?? page}</div>
        </div>
        <div className="flex min-h-[100px] flex-col justify-center py-2 pr-6">
          <div className="text-xs text-gray-700">Total Pages</div>
          <div className="text-xl font-bold text-gray-900">{totalPages}</div>
        </div>
      </section>

      <section className="p-0">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Ride Status</label>
            <SelectorMenu
              menuRef={statusMenu.menuRef}
              isOpen={statusMenu.isOpen}
              selectedLabel={selectedStatusLabel}
              options={statusOptions}
              onToggle={statusMenu.toggleMenu}
              onSelect={(value) => {
                setStatus(value as RideStatusFilter);
                setPage(1);
                statusMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Search Rider or Driver</label>
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => {
                setSearchTerm(event.target.value);
                setPage(1);
              }}
              placeholder="Type a rider or driver name"
              className="h-9 w-full rounded-full border border-gray-300 px-4 text-xs text-gray-700 outline-none focus:border-teal-500"
            />
          </div>

          <DateInputField
            label="From"
            type="datetime-local"
            value={dateRange.start}
            onChange={(value) => {
              setDateRange((current) => ({ ...current, start: value }));
              setPage(1);
            }}
            max={dateRange.end || undefined}
          />

          <DateInputField
            label="To"
            type="datetime-local"
            value={dateRange.end}
            onChange={(value) => {
              setDateRange((current) => ({ ...current, end: value }));
              setPage(1);
            }}
            min={dateRange.start || undefined}
          />

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setStatus('all');
                setActivityView('all');
                setSearchTerm('');
                setDateRange({ start: '', end: '' });
                setPage(1);
                statusMenu.closeMenu();
                activityMenu.closeMenu();
              }}
              className="h-9 w-full rounded-full border border-gray-300 px-4 text-xs font-semibold text-gray-700 hover:bg-gray-100 lg:w-auto"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </section>

      <section className="p-0">
        {query.isLoading ? (
          <div className="p-6 text-xs text-gray-500">Loading rides activity...</div>
        ) : query.isError ? (
          <div className="p-6 text-xs text-red-600">Failed to load rides activity.</div>
        ) : displayedRides.length === 0 ? (
          <div className="p-6 text-xs text-gray-500">No ride activity found for this filter set.</div>
        ) : (
          <ResponsiveDataSurface
            className="rounded-none border-0 shadow-none"
            mobile={displayedRides.map((ride) => (
              <button
                key={ride.id}
                type="button"
                className="admin-mobile-data-card w-full border-b border-gray-100 text-left transition-colors hover:bg-gray-50"
                onClick={() => setExpandedRideId((current) => (current === ride.id ? null : ride.id))}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{ride.riderName}</p>
                    <p className="truncate text-xs text-gray-500">Driver: {ride.driverName ?? 'Unassigned'}</p>
                  </div>
                  <span className="badge badge-blue whitespace-nowrap">{formatStatus(ride.status)}</span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-600">
                  <div>
                    <p className="admin-mobile-stat-label">Ordered</p>
                    <p className="admin-mobile-stat-value">{formatDateTime(ride.requestedAt)}</p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">Fare</p>
                    <p className="admin-mobile-stat-value">{ride.fare == null ? '—' : formatMK(ride.fare)}</p>
                  </div>
                </div>

                {expandedRideId === ride.id ? (
                  <div className="mt-3 rounded-2xl bg-gray-50 p-3 text-xs text-gray-700">
                    <div><span className="font-semibold">Ride Status:</span> {formatStatus(ride.status)}</div>
                    <div><span className="font-semibold">Pickup:</span> {ride.pickupLabel || '—'}</div>
                    <div className="mt-1"><span className="font-semibold">Destination:</span> {ride.destinationLabel || '—'}</div>
                    <div className="mt-1"><span className="font-semibold">Distance:</span> {formatDistance(ride.distanceMeters)}</div>
                    <div className="mt-1"><span className="font-semibold">ETA:</span> {ride.etaMinutes == null ? '—' : `${ride.etaMinutes}m`}</div>
                    {showDetailMetric('actual_fare') ? (
                      <div className="mt-1"><span className="font-semibold">Actual Fare:</span> {ride.actualFare == null ? '—' : formatMK(ride.actualFare)}</div>
                    ) : null}
                    {showDetailMetric('fare_collected') ? (
                      <div className="mt-1"><span className="font-semibold">Fare Collected:</span> {ride.fareCollected == null ? '—' : formatMK(ride.fareCollected)}</div>
                    ) : null}
                  </div>
                ) : null}
              </button>
            ))}
            desktop={
              <div className="overflow-x-auto">
                <table className="min-w-full table-fixed text-xs">
                  <thead className="bg-teal-600/85 text-white">
                    <tr>
                      <th className="w-[180px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Rider</th>
                      <th className="w-[180px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Driver</th>
                      <th className="w-[120px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Status</th>
                      <th className="w-[165px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Ordered At</th>
                      <th className="w-[165px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Accepted At</th>
                      <th className="w-[130px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Ride Type</th>
                      <th className="w-[120px] px-4 py-2 text-right text-xs font-semibold uppercase tracking-[0.16em]">Fare</th>
                      <th className="w-[90px] px-4 py-2 text-right text-xs font-semibold uppercase tracking-[0.16em]">ETA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {displayedRides.map((ride) => {
                      const isExpanded = expandedRideId === ride.id;

                      return (
                        <Fragment key={ride.id}>
                          <tr
                            className="cursor-pointer transition-colors hover:bg-gray-50"
                            onClick={() => setExpandedRideId((current) => (current === ride.id ? null : ride.id))}
                          >
                            <td className="px-4 py-3 text-gray-900">{ride.riderName}</td>
                            <td className="px-4 py-3 text-gray-700">{ride.driverName ?? '—'}</td>
                            <td className="px-4 py-3 text-gray-700">{formatStatus(ride.status)}</td>
                            <td className="px-4 py-3 text-gray-700">{formatDateTime(ride.requestedAt)}</td>
                            <td className="px-4 py-3 text-gray-700">{formatDateTime(ride.acceptedAt)}</td>
                            <td className="px-4 py-3 text-gray-700">{formatRideType(ride.rideType)}</td>
                            <td className="px-4 py-3 text-right font-semibold text-gray-900">{ride.fare == null ? '—' : formatMK(ride.fare)}</td>
                            <td className="px-4 py-3 text-right text-gray-700">{ride.etaMinutes == null ? '—' : `${ride.etaMinutes}m`}</td>
                          </tr>
                          {isExpanded ? (
                            <tr className="bg-gray-50">
                              <td className="px-4 py-3 text-xs text-gray-700" colSpan={8}>
                                <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-4">
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">Ride Status</p>
                                    <p className="mt-1 text-sm text-gray-900">{formatStatus(ride.status)}</p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">Pickup</p>
                                    <p className="mt-1 text-sm text-gray-900">{ride.pickupLabel || '—'}</p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">Destination</p>
                                    <p className="mt-1 text-sm text-gray-900">{ride.destinationLabel || '—'}</p>
                                  </div>
                                  <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">Distance</p>
                                    <p className="mt-1 text-sm text-gray-900">{formatDistance(ride.distanceMeters)}</p>
                                  </div>
                                  {showDetailMetric('actual_fare') ? (
                                    <div>
                                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">Actual Fare</p>
                                      <p className="mt-1 text-sm text-gray-900">{ride.actualFare == null ? '—' : formatMK(ride.actualFare)}</p>
                                    </div>
                                  ) : null}
                                  {showDetailMetric('fare_collected') ? (
                                    <div>
                                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">Fare Collected</p>
                                      <p className="mt-1 text-sm text-gray-900">{ride.fareCollected == null ? '—' : formatMK(ride.fareCollected)}</p>
                                    </div>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            }
          />
        )}

        <div className="flex items-center justify-between px-4 py-3 text-xs text-gray-600">
          <span>Page {page} of {totalPages}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={!canGoPrev}
              className="rounded-full border border-gray-300 px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={!canGoNext}
              className="rounded-full border border-gray-300 px-3 py-1.5 font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
