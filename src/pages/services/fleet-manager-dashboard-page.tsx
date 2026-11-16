import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getFleetManagerDashboard } from '../../api';
import {
  PageHeader,
  ResponsiveDataSurface,
  StandardTable,
} from '../../components';
import type { FleetManagerDashboardStats } from '../../types';
import { formatDate } from '../../utils/formatters';

export default function FleetManagerDashboardPage() {
  const {
    data: stats,
    isLoading,
    error,
  } = useQuery<FleetManagerDashboardStats>({
    queryKey: ['fleet-manager-dashboard'],
    queryFn: getFleetManagerDashboard,
    refetchInterval: 60000, // Refresh every minute
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0">
        <p className="text-red-600 max-sm:text-xs">
          Failed to load dashboard: {(error as Error).message}
        </p>
      </div>
    );
  }

  if (!stats) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <PageHeader
            title="Fleet Dashboard"
            subtitle={`${stats.fleetName} (${stats.fleetCode})`}
          />
        </div>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 max-sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-4 max-sm:gap-x-4 max-sm:gap-y-0">
        {/* Drivers Card */}
        <div className="bg-white rounded-lg shadow p-6 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-t max-sm:border-border max-sm:px-0 max-sm:py-4">
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-blue-100 rounded-lg p-3 max-sm:hidden">
              <svg
                className="w-6 h-6 text-blue-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
            </div>
            <div className="ml-4 max-sm:ml-0">
              <p className="text-sm max-sm:text-xs font-medium text-muted-foreground">
                Drivers
              </p>
              <p className="text-2xl max-sm:text-base max-sm:leading-6 font-medium text-foreground">
                {stats.totalDrivers}
              </p>
              <div className="flex items-center mt-1 space-x-2 text-xs">
                <span className="text-green-600">
                  {stats.onlineDrivers} online
                </span>
                <span className="text-muted-foreground">•</span>
                <span className="text-muted-foreground">
                  {stats.offlineDrivers} offline
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Vehicles Card */}
        <div className="bg-white rounded-lg shadow p-6 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-t max-sm:border-border max-sm:px-0 max-sm:py-4">
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-green-100 rounded-lg p-3 max-sm:hidden">
              <svg
                className="w-6 h-6 text-green-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0"
                />
              </svg>
            </div>
            <div className="ml-4 max-sm:ml-0">
              <p className="text-sm max-sm:text-xs font-medium text-muted-foreground">
                Vehicles
              </p>
              <p className="text-2xl max-sm:text-base max-sm:leading-6 font-medium text-foreground">
                {stats.totalVehicles}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.activeVehicles} active
              </p>
            </div>
          </div>
        </div>

        {/* Trips Card */}
        <div className="bg-white rounded-lg shadow p-6 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-t max-sm:border-border max-sm:px-0 max-sm:py-4">
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-purple-100 rounded-lg p-3 max-sm:hidden">
              <svg
                className="w-6 h-6 text-purple-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"
                />
              </svg>
            </div>
            <div className="ml-4 max-sm:ml-0">
              <p className="text-sm max-sm:text-xs font-medium text-muted-foreground">
                Trips Today
              </p>
              <p className="text-2xl max-sm:text-base max-sm:leading-6 font-medium text-foreground">
                {stats.totalTripsToday}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.totalTripsThisMonth} this month
              </p>
            </div>
          </div>
        </div>

        {/* Earnings Card */}
        <div className="bg-white rounded-lg shadow p-6 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-t max-sm:border-border max-sm:px-0 max-sm:py-4">
          <div className="flex items-center">
            <div className="flex-shrink-0 bg-yellow-100 rounded-lg p-3 max-sm:hidden">
              <svg
                className="w-6 h-6 text-yellow-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
            <div className="ml-4 max-sm:ml-0">
              <p className="text-sm max-sm:text-xs font-medium text-muted-foreground">
                Earnings Today
              </p>
              <p className="text-2xl max-sm:text-base max-sm:leading-6 font-medium text-foreground">
                MWK {stats.totalEarningsToday.toLocaleString()}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                MWK {stats.totalEarningsThisMonth.toLocaleString()} this month
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 max-sm:gap-0">
        {/* Weekly Stats */}
        <div className="bg-white rounded-lg shadow p-6 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-t max-sm:border-border max-sm:px-0 max-sm:py-4">
          <h3 className="text-lg max-sm:text-xs font-medium text-foreground mb-4">
            This Week
          </h3>
          <div className="space-y-4 max-sm:text-xs">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Total Trips</span>
              <span className="font-medium">{stats.totalTripsThisWeek}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Total Earnings</span>
              <span className="font-medium">
                MWK {stats.totalEarningsThisWeek.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Monthly Stats */}
        <div className="bg-white rounded-lg shadow p-6 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-t max-sm:border-border max-sm:px-0 max-sm:py-4">
          <h3 className="text-lg max-sm:text-xs font-medium text-foreground mb-4">
            This Month
          </h3>
          <div className="space-y-4 max-sm:text-xs">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Total Trips</span>
              <span className="font-medium">{stats.totalTripsThisMonth}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Total Earnings</span>
              <span className="font-medium">
                MWK {stats.totalEarningsThisMonth.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Commission (20%)</span>
              <span className="font-medium text-green-600">
                MWK {stats.totalCommissionThisMonth.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* Pending Items */}
        <div className="bg-white rounded-lg shadow p-6 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-t max-sm:border-border max-sm:px-0 max-sm:py-4">
          <h3 className="text-lg max-sm:text-xs font-medium text-foreground mb-4">
            Pending Items
          </h3>
          <div className="space-y-4 max-sm:text-xs">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Pending Drivers</span>
              <span
                className={`font-medium ${stats.pendingDrivers > 0 ? 'text-orange-600' : ''}`}
              >
                {stats.pendingDrivers}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Vehicle Requests</span>
              <span
                className={`font-medium ${stats.pendingVehicleRequests > 0 ? 'text-orange-600' : ''}`}
              >
                {stats.pendingVehicleRequests}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Deactivated Drivers</span>
              <span
                className={`font-medium ${stats.deactivatedDrivers > 0 ? 'text-red-600' : ''}`}
              >
                {stats.deactivatedDrivers}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Rides */}
      <div className="bg-white rounded-lg shadow max-sm:!rounded-none max-sm:!shadow-none max-sm:border-t max-sm:border-border">
        <div className="px-6 py-4 border-b border-border max-sm:px-0">
          <h3 className="text-lg max-sm:text-xs font-medium text-foreground">
            Recent Rides
          </h3>
        </div>
        {stats.recentRides.length === 0 ? (
          <div className="px-6 py-4 text-center text-xs text-muted-foreground max-sm:px-0">
            No recent rides
          </div>
        ) : (
          <ResponsiveDataSurface
            className="border-0 bg-transparent shadow-none"
            mobile={stats.recentRides.map((ride) => (
              <div
                key={ride.rideId}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm max-sm:text-xs font-medium text-foreground">
                      {ride.driverId ? (
                        <Link
                          className="text-blue-600 underline dark:text-blue-400"
                          to={`/drivers/${encodeURIComponent(ride.driverId)}`}
                        >
                          {ride.driverName}
                        </Link>
                      ) : (
                        ride.driverName
                      )}
                    </p>
                    <p className="mt-1 text-xs font-mono text-muted-foreground">
                      {formatDate(ride.completedAt)}
                    </p>
                  </div>
                  <p className="text-sm max-sm:text-xs font-medium text-foreground">
                    MWK {ride.fare.toLocaleString()}
                  </p>
                </div>
                <div className="mt-3 grid gap-2">
                  <div>
                    <p className="admin-mobile-stat-label">Pickup</p>
                    <p className="admin-mobile-stat-value">
                      {ride.pickupAddress}
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">Dropoff</p>
                    <p className="admin-mobile-stat-value">
                      {ride.dropoffAddress}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            desktop={
              <div className="admin-table-surface overflow-x-auto">
                <StandardTable className="standard-data-table min-w-full table-fixed divide-y divide-gray-200">
                  <thead className="bg-teal-600/80 text-white">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium uppercase tracking-[0.16em]">
                        Driver
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium uppercase tracking-[0.16em]">
                        Pickup
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium uppercase tracking-[0.16em]">
                        Dropoff
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium uppercase tracking-[0.16em]">
                        Fare
                      </th>
                      <th className="px-4 py-2 text-left text-xs font-medium uppercase tracking-[0.16em]">
                        Completed
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {stats.recentRides.map((ride) => (
                      <tr
                        key={ride.rideId}
                        className="hover:bg-gray-50"
                      >
                        <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-foreground">
                          {ride.driverId ? (
                            <Link
                              className="text-blue-600 underline dark:text-blue-400"
                              to={`/drivers/${encodeURIComponent(ride.driverId)}`}
                            >
                              {ride.driverName}
                            </Link>
                          ) : (
                            ride.driverName
                          )}
                        </td>
                        <td className="px-4 py-4 text-sm text-muted-foreground max-w-xs truncate">
                          {ride.pickupAddress}
                        </td>
                        <td className="px-4 py-4 text-sm text-muted-foreground max-w-xs truncate">
                          {ride.dropoffAddress}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-sm text-foreground">
                          MWK {ride.fare.toLocaleString()}
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={ride.completedAt ?? ''}
                          className="px-4 py-4 whitespace-nowrap text-xs font-mono text-muted-foreground"
                        >
                          {formatDate(ride.completedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </div>
            }
          />
        )}
      </div>
    </div>
  );
}
