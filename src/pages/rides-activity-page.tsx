import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getLiveRides } from '../api';
import { formatMK } from '../utils/formatters';
import { adminPollingTiers } from '../utils/admin-query';

const PAGE_SIZE = 20;

type RideStatusFilter =
  | 'all'
  | 'requested'
  | 'scheduled'
  | 'matching'
  | 'accepted'
  | 'en_route'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

const statusOptions: Array<{ value: RideStatusFilter; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'matching', label: 'Matching' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'en_route', label: 'En Route' },
  { value: 'arrived', label: 'Arrived' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

function formatStatus(value: string | null | undefined): string {
  if (!value) {
    return '—';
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
  const [fromDateTime, setFromDateTime] = useState('');
  const [toDateTime, setToDateTime] = useState('');
  const [expandedRideId, setExpandedRideId] = useState<string | null>(null);

  const fromUtc = useMemo(() => toIsoFromDatetimeLocal(fromDateTime), [fromDateTime]);
  const toUtc = useMemo(() => toIsoFromDatetimeLocal(toDateTime), [toDateTime]);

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

  const canGoPrev = page > 1;
  const canGoNext = page < totalPages;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="ecoride-header">Rides Activity</h1>
        <p className="text-xs text-gray-600">Paginated ride activity with status and date-range filters.</p>
      </div>

      <section className="rounded-2xl bg-white/95 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="px-1 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500">Total Rides</p>
            <p className="mt-1 text-3xl font-semibold text-gray-900">{totalCount}</p>
          </div>
          <div className="px-1 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500">Page Spend</p>
            <p className="mt-1 text-3xl font-semibold text-gray-900">{formatMK(totalSpend)}</p>
          </div>
          <div className="px-1 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500">Current Page</p>
            <p className="mt-1 text-3xl font-semibold text-gray-900">{query.data?.page ?? page}</p>
          </div>
          <div className="px-1 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500">Total Pages</p>
            <p className="mt-1 text-3xl font-semibold text-gray-900">{totalPages}</p>
          </div>
        </div>
      </section>

      <section className="admin-table-shell p-4">
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          <label className="text-xs font-semibold text-gray-600">
            Status
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as RideStatusFilter);
                setPage(1);
              }}
              className="mt-1 w-full rounded-full border border-gray-300 px-3 py-2 text-xs text-gray-800"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-gray-600">
            From
            <input
              type="datetime-local"
              value={fromDateTime}
              onChange={(event) => {
                setFromDateTime(event.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-full border border-gray-300 px-3 py-2 text-xs text-gray-800"
            />
          </label>

          <label className="text-xs font-semibold text-gray-600">
            To
            <input
              type="datetime-local"
              value={toDateTime}
              onChange={(event) => {
                setToDateTime(event.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-full border border-gray-300 px-3 py-2 text-xs text-gray-800"
            />
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setStatus('all');
                setFromDateTime('');
                setToDateTime('');
                setPage(1);
              }}
              className="w-full rounded-full border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {query.isLoading ? (
          <p className="text-xs text-gray-500">Loading rides activity...</p>
        ) : query.isError ? (
          <p className="text-xs text-red-600">Failed to load rides activity.</p>
        ) : rides.length === 0 ? (
          <p className="text-xs text-gray-500">No ride activity found for this filter set.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs font-semibold text-gray-500">
                  <th className="py-2 pr-4">Rider</th>
                  <th className="py-2 pr-4">Driver</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Ordered At</th>
                  <th className="py-2 pr-4">Accepted At</th>
                  <th className="py-2 pr-4">Ride Type</th>
                  <th className="py-2 pr-4">Fare</th>
                  <th className="py-2 pr-4">ETA</th>
                </tr>
              </thead>
              <tbody>
                {rides.map((ride) => {
                  const isExpanded = expandedRideId === ride.id;

                  return (
                    <Fragment key={ride.id}>
                      <tr
                        className="cursor-pointer border-b border-gray-200 hover:bg-gray-50"
                        onClick={() => setExpandedRideId((current) => (current === ride.id ? null : ride.id))}
                      >
                        <td className="py-3 pr-4 text-gray-900">{ride.riderName}</td>
                        <td className="py-3 pr-4 text-gray-700">{ride.driverName ?? '—'}</td>
                        <td className="py-3 pr-4 text-gray-700">{formatStatus(ride.status)}</td>
                        <td className="py-3 pr-4 text-gray-700">{formatDateTime(ride.requestedAt)}</td>
                        <td className="py-3 pr-4 text-gray-700">{formatDateTime(ride.acceptedAt)}</td>
                        <td className="py-3 pr-4 text-gray-700">{formatRideType(ride.rideType)}</td>
                        <td className="py-3 pr-4 text-gray-700">{ride.fare == null ? '—' : formatMK(ride.fare)}</td>
                        <td className="py-3 pr-4 text-gray-700">{ride.etaMinutes == null ? '—' : `${ride.etaMinutes}m`}</td>
                      </tr>
                      {isExpanded ? (
                        <tr className="border-b border-gray-200 bg-gray-50">
                          <td className="px-3 py-3 text-xs text-gray-700" colSpan={8}>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Pickup</p>
                                <p className="mt-1 text-sm text-gray-900">{ride.pickupLabel || '—'}</p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Destination</p>
                                <p className="mt-1 text-sm text-gray-900">{ride.destinationLabel || '—'}</p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Distance</p>
                                <p className="mt-1 text-sm text-gray-900">{formatDistance(ride.distanceMeters)}</p>
                              </div>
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
        )}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={!canGoPrev}
            className="rounded-full border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-xs text-gray-600">Page {page} of {totalPages}</span>
          <button
            type="button"
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            disabled={!canGoNext}
            className="rounded-full border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </section>
    </div>
  );
}
