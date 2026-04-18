import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCorporateAdminRides, getCorporateAdminDashboard } from '../api';
import { DateInputField, ResponsiveDataSurface, SelectorMenu } from '../components';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { CorporateRideHistoryItem, CorporateRideHistoryQuery } from '../types';
import { formatDate, formatMK, formatStatus } from '../utils/formatters';

const formatRideDate = (dateStr: string | undefined | null) =>
  formatDate(dateStr, { mode: 'dateTimeWithYear', locale: 'en-US' });

const rideStatusFilterOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'requested', label: 'Requested' },
];

export default function CorporateAdminRidesPage() {
  const [query, setQuery] = useState<CorporateRideHistoryQuery>({
    page: 1,
    pageSize: 20,
    sortBy: 'requested_at',
    sortOrder: 'desc',
  });
  const [searchInput, setSearchInput] = useState('');
  const statusFilterMenu = useDropdownMenu();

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

  const statusFilterLabel = rideStatusFilterOptions.find((option) => option.value === (query.status || ''))?.label ?? 'All Statuses';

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
        <h1 className="ecoride-header">Ride History</h1>
        <p className="text-sm text-gray-600">{dashboard?.companyName || 'Your company'}'s ride activity</p>
      </div>

      {/* Summary Stats */}
      {ridesData && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
      <div className="admin-panel p-4">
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
            <SelectorMenu
              menuRef={statusFilterMenu.menuRef}
              isOpen={statusFilterMenu.isOpen}
              selectedLabel={statusFilterLabel}
              options={rideStatusFilterOptions}
              onToggle={statusFilterMenu.toggleMenu}
              onSelect={(value) => {
                handleStatusFilter(value || null);
                statusFilterMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />
          </div>

          {/* Date Filter */}
          <div className="w-40">
            <DateInputField
              label="From"
              value={query.from?.split('T')[0] || ''}
              onChange={(value) => handleDateFilter(value || null, query.to || null)}
            />
          </div>
          <div className="w-40">
            <DateInputField
              label="To"
              value={query.to?.split('T')[0] || ''}
              onChange={(value) => handleDateFilter(query.from || null, value || null)}
            />
          </div>
        </div>
      </div>

      {/* Rides Table */}
      <div className="admin-table-shell">
        {isLoading ? (
          <div className="p-8 flex justify-center">
            <div className="animate-spin h-8 w-8 border-4 border-accent-600 border-t-transparent"></div>
          </div>
        ) : ridesData && ridesData.rides.length > 0 ? (
          <>
            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobile={ridesData.rides.map((ride: CorporateRideHistoryItem) => (
                <div key={ride.rideId} className="admin-mobile-data-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{ride.riderName}</p>
                      {ride.riderEmployeeId ? <p className="mt-1 text-xs text-gray-500">ID: {ride.riderEmployeeId}</p> : null}
                      {ride.riderDepartment ? <p className="text-xs text-gray-500">{ride.riderDepartment}</p> : null}
                    </div>
                    <span className={`inline-flex px-2 py-1 text-xs font-medium ${
                      ride.status === 'completed' ? 'bg-green-100 text-green-800' :
                      ride.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                      ride.status === 'in_progress' ? 'bg-blue-100 text-blue-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {formatStatus(ride.status)}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-3">
                    <div>
                      <p className="admin-mobile-stat-label">Requested</p>
                      <p className="admin-mobile-stat-value">{formatRideDate(ride.requestedAt)}</p>
                      <p className="mt-1 text-xs text-gray-500">Completed {formatRideDate(ride.completedAt)}</p>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">Route</p>
                      <p className="admin-mobile-stat-value">{ride.pickupAddress}</p>
                      <p className="mt-1 text-xs text-gray-500">to {ride.dropoffAddress}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="admin-mobile-stat-label">Driver</p>
                        <p className="admin-mobile-stat-value">{ride.driverName || '—'}</p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Vehicle</p>
                        <p className="admin-mobile-stat-value">{ride.vehicleMake && ride.vehicleModel ? `${ride.vehicleMake} ${ride.vehicleModel}` : '—'}</p>
                        {ride.vehicleLicensePlate ? <p className="text-xs text-gray-500">{ride.vehicleLicensePlate}</p> : null}
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Distance</p>
                        <p className="admin-mobile-stat-value">{ride.distanceKm ? `${ride.distanceKm.toFixed(1)} km` : '—'}</p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Fare</p>
                        <p className="admin-mobile-stat-value font-semibold">{ride.fare ? formatMK(ride.fare) : '—'}</p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              desktop={
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-100 dark:bg-gray-900 dark:text-white/60">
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
                          <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">{formatRideDate(ride.requestedAt)}</td>
                          <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{formatRideDate(ride.completedAt)}</td>
                          <td className="px-4 py-3 text-sm">
                            <div className="font-medium text-gray-900">{ride.riderName}</div>
                            {ride.riderEmployeeId && <div className="text-xs text-gray-500">ID: {ride.riderEmployeeId}</div>}
                            {ride.riderDepartment && <div className="text-xs text-gray-500">{ride.riderDepartment}</div>}
                          </td>
                          <td className="px-4 py-3 text-sm"><div className="max-w-[150px] truncate text-gray-900" title={ride.pickupAddress}>{ride.pickupAddress}</div></td>
                          <td className="px-4 py-3 text-sm"><div className="max-w-[150px] truncate text-gray-900" title={ride.dropoffAddress}>{ride.dropoffAddress}</div></td>
                          <td className="px-4 py-3 text-sm text-gray-900">{ride.driverName || '—'}</td>
                          <td className="px-4 py-3 text-sm text-gray-500">
                            {ride.vehicleMake && ride.vehicleModel ? (
                              <>
                                {ride.vehicleMake} {ride.vehicleModel}
                                {ride.vehicleLicensePlate && <div className="text-xs">{ride.vehicleLicensePlate}</div>}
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
                          <td className="px-4 py-3 text-sm text-right text-gray-900">{ride.distanceKm ? `${ride.distanceKm.toFixed(1)} km` : '—'}</td>
                          <td className="px-4 py-3 text-sm text-right font-medium text-gray-900">{ride.fare ? formatMK(ride.fare) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              }
            />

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
