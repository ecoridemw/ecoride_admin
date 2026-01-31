import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCorporateAdminRides, getCorporateAdminDashboard } from '../api';
import type { CorporateRideHistoryItem, CorporateRideHistoryQuery } from '../types';

/**
 * Format currency as MK with thousands separators
 */
function formatMK(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `MK ${value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

/**
 * Format date for display
 */
function formatDate(dateStr: string | undefined | null): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Format ride status for display
 */
function formatStatus(status: string): string {
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function CorporateAdminRidesPage() {
  const [query, setQuery] = useState<CorporateRideHistoryQuery>({
    page: 1,
    pageSize: 20,
    sortBy: 'requested_at',
    sortOrder: 'desc',
  });
  const [searchInput, setSearchInput] = useState('');

  // Get company info
  const { data: dashboard } = useQuery({
    queryKey: ['corporateAdminDashboard'],
    queryFn: getCorporateAdminDashboard,
  });

  // Fetch rides
  const { data: ridesData, isLoading, error } = useQuery({
    queryKey: ['corporateAdminRides', query],
    queryFn: () => getCorporateAdminRides(query),
    refetchInterval: 30000,
  });

  const handleSearch = () => {
    setQuery(q => ({ ...q, page: 1, search: searchInput || undefined }));
  };

  const handleStatusFilter = (status: string | null) => {
    setQuery(q => ({ ...q, page: 1, status: status || undefined }));
  };

  const handleDateFilter = (from: string | null, to: string | null) => {
    setQuery(q => ({ ...q, page: 1, from: from || undefined, to: to || undefined }));
  };

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 p-4">
        <p className="text-red-600">Failed to load ride history. Please check your access permissions.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Ride History</h1>
        <p className="text-gray-600">{dashboard?.companyName || 'Your company'}'s ride activity</p>
      </div>

      {/* Summary Stats */}
      {ridesData && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white border border-gray-200 p-4">
            <p className="text-2xl font-bold text-gray-900">{ridesData.completedRides}</p>
            <p className="text-sm text-gray-500">Completed Rides</p>
          </div>
          <div className="bg-white border border-gray-200 p-4">
            <p className="text-2xl font-bold text-gray-900">{formatMK(ridesData.totalSpend)}</p>
            <p className="text-sm text-gray-500">Total Spend</p>
          </div>
          <div className="bg-white border border-gray-200 p-4">
            <p className="text-2xl font-bold text-gray-900">{ridesData.totalDistanceKm.toFixed(1)} km</p>
            <p className="text-sm text-gray-500">Total Distance</p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-gray-200 p-4">
        <div className="flex flex-wrap gap-4">
          {/* Search */}
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Employee name or ID..."
                className="flex-1 px-3 py-2 border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
              <button
                onClick={handleSearch}
                className="px-4 py-2 bg-accent-600 text-white text-sm hover:bg-accent-700"
              >
                Search
              </button>
            </div>
          </div>

          {/* Status Filter */}
          <div className="w-40">
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select
              value={query.status || ''}
              onChange={(e) => handleStatusFilter(e.target.value || null)}
              className="w-full px-3 py-2 border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            >
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="in_progress">In Progress</option>
              <option value="requested">Requested</option>
            </select>
          </div>

          {/* Date Filter */}
          <div className="w-40">
            <label className="block text-sm font-medium text-gray-700 mb-1">From</label>
            <input
              type="date"
              value={query.from?.split('T')[0] || ''}
              onChange={(e) => handleDateFilter(e.target.value || null, query.to || null)}
              className="w-full px-3 py-2 border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
          </div>
          <div className="w-40">
            <label className="block text-sm font-medium text-gray-700 mb-1">To</label>
            <input
              type="date"
              value={query.to?.split('T')[0] || ''}
              onChange={(e) => handleDateFilter(query.from || null, e.target.value || null)}
              className="w-full px-3 py-2 border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
          </div>
        </div>
      </div>

      {/* Rides Table */}
      <div className="bg-white border border-gray-200">
        {isLoading ? (
          <div className="p-8 flex justify-center">
            <div className="animate-spin h-8 w-8 border-4 border-accent-600 border-t-transparent"></div>
          </div>
        ) : ridesData && ridesData.rides.length > 0 ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Requested</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Completed</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Pickup</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Dropoff</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Driver</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Vehicle</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Distance</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Fare</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {ridesData.rides.map((ride: CorporateRideHistoryItem) => (
                    <tr key={ride.rideId} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">
                        {formatDate(ride.requestedAt)}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
                        {formatDate(ride.completedAt)}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="font-medium text-gray-900">{ride.riderName}</div>
                        {ride.riderEmployeeId && (
                          <div className="text-xs text-gray-500">ID: {ride.riderEmployeeId}</div>
                        )}
                        {ride.riderDepartment && (
                          <div className="text-xs text-gray-500">{ride.riderDepartment}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="max-w-[150px] truncate text-gray-900" title={ride.pickupAddress}>
                          {ride.pickupAddress}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <div className="max-w-[150px] truncate text-gray-900" title={ride.dropoffAddress}>
                          {ride.dropoffAddress}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {ride.driverName || '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-500">
                        {ride.vehicleMake && ride.vehicleModel ? (
                          <>
                            {ride.vehicleMake} {ride.vehicleModel}
                            {ride.vehicleLicensePlate && (
                              <div className="text-xs">{ride.vehicleLicensePlate}</div>
                            )}
                          </>
                        ) : '—'}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <span className={`inline-flex px-2 py-1 text-xs font-medium ${
                          ride.status === 'completed' ? 'bg-green-100 text-green-800' :
                          ride.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                          ride.status === 'in_progress' ? 'bg-blue-100 text-blue-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {formatStatus(ride.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-right text-gray-900">
                        {ride.distanceKm ? `${ride.distanceKm.toFixed(1)} km` : '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-right font-medium text-gray-900">
                        {ride.fare ? formatMK(ride.fare) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
              <p className="text-sm text-gray-500">
                Showing {((query.page || 1) - 1) * (query.pageSize || 20) + 1} to{' '}
                {Math.min((query.page || 1) * (query.pageSize || 20), ridesData.total)} of {ridesData.total} rides
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setQuery(q => ({ ...q, page: Math.max(1, (q.page || 1) - 1) }))}
                  disabled={(query.page || 1) === 1}
                  className="px-3 py-1 text-sm border border-gray-300 disabled:opacity-50 hover:bg-gray-50"
                >
                  Previous
                </button>
                <button
                  onClick={() => setQuery(q => ({ ...q, page: Math.min(ridesData.totalPages, (q.page || 1) + 1) }))}
                  disabled={(query.page || 1) >= ridesData.totalPages}
                  className="px-3 py-1 text-sm border border-gray-300 disabled:opacity-50 hover:bg-gray-50"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="p-8 text-center text-gray-500">
            No rides found matching your filters
          </div>
        )}
      </div>
    </div>
  );
}
