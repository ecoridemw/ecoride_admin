import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCorporateAdminDashboard, getCorporateAdminRides, getCorporateAdminDepartmentSpending } from '../api';
import { ResponsiveDataSurface } from '../components';
import type { CorporateRideHistoryItem, DepartmentSpendingItem } from '../types';
import { formatDate, formatMK, formatStatus } from '../utils/formatters';

const formatRideDate = (dateStr: string | undefined | null) =>
  formatDate(dateStr, { mode: 'dateTime', locale: 'en-US' });

export default function CorporateAdminDashboardPage() {
  const [ridesPage, setRidesPage] = useState(1);

  // Fetch dashboard stats
  const { data: dashboard, isLoading: isLoadingDashboard, error: dashboardError } = useQuery({
    queryKey: ['corporateAdminDashboard'],
    queryFn: getCorporateAdminDashboard,
    refetchInterval: 30000,
  });

  // Fetch recent rides
  const { data: ridesData, isLoading: isLoadingRides } = useQuery({
    queryKey: ['corporateAdminRides', ridesPage],
    queryFn: () => getCorporateAdminRides({ page: ridesPage, pageSize: 10, sortBy: 'requested_at', sortOrder: 'desc' }),
    refetchInterval: 30000,
  });

  // Fetch department spending breakdown
  const { data: deptSpending } = useQuery({
    queryKey: ['corporateAdminDeptSpending'],
    queryFn: getCorporateAdminDepartmentSpending,
    refetchInterval: 60000,
  });

  if (isLoadingDashboard) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin h-12 w-12 border-4 border-accent-600 border-t-transparent"></div>
      </div>
    );
  }

  if (dashboardError || !dashboard) {
    return (
      <div className="bg-red-50 border border-red-200 p-4">
        <p className="text-red-600">Failed to load dashboard. Please check your access permissions.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="ecoride-header">{dashboard.companyName}</h1>
        <p className="text-sm text-gray-600">Corporate Dashboard • Code: {dashboard.companyCode}</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-gray-200 p-4">
          <p className="text-3xl font-bold text-accent-600">{dashboard.totalEmployees}</p>
          <p className="text-sm text-gray-500">Total Employees</p>
        </div>
        <div className="bg-white border border-gray-200 p-4">
          <p className="text-3xl font-bold text-green-600">{dashboard.linkedAccounts}</p>
          <p className="text-sm text-gray-500">Linked Accounts</p>
        </div>
        <div className="bg-white border border-gray-200 p-4">
          <p className="text-3xl font-bold text-blue-600">{dashboard.totalRides}</p>
          <p className="text-sm text-gray-500">Total Rides</p>
        </div>
        <div className="bg-white border border-gray-200 p-4">
          <p className="text-3xl font-bold text-gray-900">{formatMK(dashboard.totalSpend)}</p>
          <p className="text-sm text-gray-500">Total Spend</p>
        </div>
      </div>

      {/* Time-based Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-gray-900">{dashboard.ridesToday}</p>
              <p className="text-sm text-gray-500">Rides Today</p>
            </div>
            <div className="w-12 h-12 bg-blue-100 flex items-center justify-center">
              <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>
        <div className="bg-white border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-gray-900">{dashboard.ridesThisWeek}</p>
              <p className="text-sm text-gray-500">Rides This Week</p>
            </div>
            <div className="w-12 h-12 bg-green-100 flex items-center justify-center">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
          </div>
        </div>
        <div className="bg-white border border-gray-200 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-gray-900">{formatMK(dashboard.spendThisMonth)}</p>
              <p className="text-sm text-gray-500">Spend This Month</p>
            </div>
            <div className="w-12 h-12 bg-purple-100 flex items-center justify-center">
              <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Billing Info */}
      <div className="admin-panel p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Billing Information</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <p className="text-sm text-gray-500">Billing Cycle</p>
            <p className="font-medium capitalize">{dashboard.billingCycle}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Credit Limit</p>
            <p className="font-medium">{dashboard.creditLimit ? formatMK(dashboard.creditLimit) : 'Unlimited'}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Current Balance</p>
            <p className={`font-medium ${dashboard.currentBalance > 0 ? 'text-red-600' : 'text-green-600'}`}>
              {formatMK(dashboard.currentBalance)}
            </p>
          </div>
        </div>
      </div>

      {/* Spending by Department */}
      {deptSpending && deptSpending.departments.length > 0 && (
        <div className="admin-panel p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Spending by Department</h2>
            <div className="text-sm text-gray-500">
              {deptSpending.departments.length} department{deptSpending.departments.length !== 1 ? 's' : ''}
            </div>
          </div>

          <div className="space-y-3">
            {deptSpending.departments.map((dept: DepartmentSpendingItem) => {
              const pct = deptSpending.grandTotalSpend > 0
                ? (dept.totalSpend / deptSpending.grandTotalSpend) * 100
                : 0;
              return (
                <div key={dept.department} className="border border-gray-100 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="font-medium text-gray-900">{dept.department}</p>
                      <p className="text-xs text-gray-500">
                        {dept.employeeCount} employee{dept.employeeCount !== 1 ? 's' : ''} · {dept.rideCount} ride{dept.rideCount !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900">{formatMK(dept.totalSpend)}</p>
                      <p className="text-xs text-gray-500">{pct.toFixed(1)}%</p>
                    </div>
                  </div>
                  {/* Progress bar */}
                  <div className="w-full bg-gray-100 h-2">
                    <div
                      className="bg-accent-600 h-2 transition-all duration-300"
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Grand total footer */}
          <div className="mt-4 pt-4 border-t border-gray-200 flex items-center justify-between">
            <p className="text-sm font-medium text-gray-500">Grand Total</p>
            <div className="text-right">
              <p className="text-lg font-bold text-gray-900">{formatMK(deptSpending.grandTotalSpend)}</p>
              <p className="text-xs text-gray-500">{deptSpending.grandTotalRides} ride{deptSpending.grandTotalRides !== 1 ? 's' : ''}</p>
            </div>
          </div>
        </div>
      )}

      {/* Recent Rides */}
      <div className="admin-table-shell">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Recent Rides</h2>
        </div>
        
        {isLoadingRides ? (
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
                      {ride.riderDepartment ? <p className="mt-1 text-xs text-gray-500">{ride.riderDepartment}</p> : null}
                      <p className="mt-1 text-xs text-gray-500">{formatRideDate(ride.requestedAt)}</p>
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
                      <p className="admin-mobile-stat-label">Route</p>
                      <p className="admin-mobile-stat-value">{ride.pickupAddress}</p>
                      <p className="mt-1 text-xs text-gray-500">to {ride.dropoffAddress}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="admin-mobile-stat-label">Driver</p>
                        <p className="admin-mobile-stat-value">{ride.driverName || '—'}</p>
                        {ride.vehicleLicensePlate ? <p className="text-xs text-gray-500">{ride.vehicleLicensePlate}</p> : null}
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
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Route</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Driver</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Fare</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {ridesData.rides.map((ride: CorporateRideHistoryItem) => (
                        <tr key={ride.rideId} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">{formatRideDate(ride.requestedAt)}</td>
                          <td className="px-4 py-3 text-sm">
                            <div className="font-medium text-gray-900">{ride.riderName}</div>
                            {ride.riderDepartment && <div className="text-xs text-gray-500">{ride.riderDepartment}</div>}
                          </td>
                          <td className="px-4 py-3 text-sm">
                            <div className="max-w-xs truncate text-gray-900" title={ride.pickupAddress}>{ride.pickupAddress}</div>
                            <div className="max-w-xs truncate text-xs text-gray-500" title={ride.dropoffAddress}>→ {ride.dropoffAddress}</div>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-900">
                            {ride.driverName || '—'}
                            {ride.vehicleLicensePlate && <div className="text-xs text-gray-500">{ride.vehicleLicensePlate}</div>}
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
                          <td className="px-4 py-3 text-sm text-right font-medium text-gray-900">{ride.fare ? formatMK(ride.fare) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              }
            />

            {/* Pagination */}
            {ridesData.totalPages > 1 && (
              <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
                <p className="text-sm text-gray-500">
                  Page {ridesData.page} of {ridesData.totalPages}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setRidesPage(p => Math.max(1, p - 1))}
                    disabled={ridesPage === 1}
                    className="px-3 py-1 text-sm border border-gray-300 disabled:opacity-50 hover:bg-gray-50"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => setRidesPage(p => Math.min(ridesData.totalPages, p + 1))}
                    disabled={ridesPage >= ridesData.totalPages}
                    className="px-3 py-1 text-sm border border-gray-300 disabled:opacity-50 hover:bg-gray-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="p-8 text-center text-gray-500">
            No rides found for your company
          </div>
        )}
      </div>
    </div>
  );
}
