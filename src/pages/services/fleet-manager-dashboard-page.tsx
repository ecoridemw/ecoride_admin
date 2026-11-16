import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getFleetManagerDashboard } from '../../api';
import {
  BorderedPageSection,
  BorderedPageSectionHeader,
  DataState,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from '../../components';
import { LINK_STYLE_1 } from '../../components/shared-classes-2';
import type { FleetManagerDashboardStats } from '../../types';
import { formatDate, formatMK } from '../../utils/formatters';

// One label and value line of a summary block.
function SummaryRow({
  label,
  value,
  valueClassName = 'text-foreground',
}: {
  label: string;
  value: React.ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="admin-text-caption">{label}</span>
      <span className={`text-xs font-medium ${valueClassName}`}>{value}</span>
    </div>
  );
}

export default function FleetManagerDashboardPage() {
  const {
    data: stats,
    isLoading,
    isError,
  } = useQuery<FleetManagerDashboardStats>({
    queryKey: ['fleet-manager-dashboard'],
    queryFn: getFleetManagerDashboard,
    refetchInterval: 60000, // Refresh every minute
  });

  if (isLoading) {
    return (
      <DataState
        kind="loading"
        label="Loading dashboard"
      />
    );
  }

  if (isError) {
    return (
      <DataState
        kind="error"
        message="Failed to load the dashboard."
      />
    );
  }

  if (!stats) {
    return null;
  }

  const summaryCellClass = 'py-4 md:px-5 md:first:pl-0 md:last:pr-0';

  return (
    <div className="space-y-4">
      <PageHeader
        title="Fleet Dashboard"
        subtitle={`${stats.fleetName} (${stats.fleetCode})`}
      />

      {/* Stats Overview */}
      <MetricsGrid gridSize={4}>
        <MetricCard
          label="Drivers"
          value={stats.totalDrivers}
          note={
            <>
              <span className="text-green-600">
                {stats.onlineDrivers} online
              </span>
              {' · '}
              {stats.offlineDrivers} offline
            </>
          }
        />
        <MetricCard
          label="Vehicles"
          value={stats.totalVehicles}
          note={`${stats.activeVehicles} active`}
        />
        <MetricCard
          label="Trips Today"
          value={stats.totalTripsToday}
          note={`${stats.totalTripsThisMonth} this month`}
        />
        <MetricCard
          label="Earnings Today"
          value={formatMK(stats.totalEarningsToday)}
          note={`${formatMK(stats.totalEarningsThisMonth)} this month`}
        />
      </MetricsGrid>

      {/* Secondary Stats */}
      <BorderedPageSection
        padding="none"
        divideCells
        className="grid grid-cols-1 md:grid-cols-3"
      >
        {/* Weekly Stats */}
        <div className={summaryCellClass}>
          <BorderedPageSectionHeader title="This Week" />
          <div className="mt-2 space-y-3">
            <SummaryRow
              label="Total Trips"
              value={stats.totalTripsThisWeek}
            />
            <SummaryRow
              label="Total Earnings"
              value={formatMK(stats.totalEarningsThisWeek)}
            />
          </div>
        </div>

        {/* Monthly Stats */}
        <div className={summaryCellClass}>
          <BorderedPageSectionHeader title="This Month" />
          <div className="mt-2 space-y-3">
            <SummaryRow
              label="Total Trips"
              value={stats.totalTripsThisMonth}
            />
            <SummaryRow
              label="Total Earnings"
              value={formatMK(stats.totalEarningsThisMonth)}
            />
            <SummaryRow
              label="Commission (20%)"
              value={formatMK(stats.totalCommissionThisMonth)}
              valueClassName="text-green-600"
            />
          </div>
        </div>

        {/* Pending Items */}
        <div className={summaryCellClass}>
          <BorderedPageSectionHeader title="Pending Items" />
          <div className="mt-2 space-y-3">
            <SummaryRow
              label="Pending Drivers"
              value={stats.pendingDrivers}
              valueClassName={
                stats.pendingDrivers > 0 ? 'text-orange-600' : undefined
              }
            />
            <SummaryRow
              label="Vehicle Requests"
              value={stats.pendingVehicleRequests}
              valueClassName={
                stats.pendingVehicleRequests > 0 ? 'text-orange-600' : undefined
              }
            />
            <SummaryRow
              label="Deactivated Drivers"
              value={stats.deactivatedDrivers}
              valueClassName={
                stats.deactivatedDrivers > 0 ? 'text-red-600' : undefined
              }
            />
          </div>
        </div>
      </BorderedPageSection>

      {/* Recent Rides */}
      <BorderedPageSection
        title="Recent Rides"
        padding="y"
      >
        {stats.recentRides.length === 0 ? (
          <DataState
            kind="empty"
            title="No recent rides"
          />
        ) : (
          <ResponsiveDataSurface
            className="mt-2"
            mobile={stats.recentRides.map((ride) => (
              <div
                key={ride.rideId}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="admin-text-body font-medium">
                      {ride.driverId ? (
                        <Link
                          className={LINK_STYLE_1}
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
                  <p className="admin-text-body font-medium">
                    {formatMK(ride.fare)}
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
              <TableSurface>
                <StandardTable>
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[200px]">
                        Driver
                      </StandardHeadCell>
                      <StandardHeadCell>Pickup</StandardHeadCell>
                      <StandardHeadCell>Dropoff</StandardHeadCell>
                      <StandardHeadCell
                        className="w-[140px]"
                        numeric
                      >
                        Fare
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[180px]">
                        Completed
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {stats.recentRides.map((ride) => (
                      <tr
                        key={ride.rideId}
                        className="text-xs hover:bg-muted/40"
                      >
                        <td className="whitespace-nowrap px-4 py-2 font-medium text-foreground">
                          {ride.driverId ? (
                            <Link
                              className={LINK_STYLE_1}
                              to={`/drivers/${encodeURIComponent(ride.driverId)}`}
                            >
                              {ride.driverName}
                            </Link>
                          ) : (
                            ride.driverName
                          )}
                        </td>
                        <td className="truncate px-4 py-2 text-muted-foreground">
                          {ride.pickupAddress}
                        </td>
                        <td className="truncate px-4 py-2 text-muted-foreground">
                          {ride.dropoffAddress}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-2 text-foreground ${TABLE_NUMERIC_CELL}`}
                        >
                          {formatMK(ride.fare)}
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={ride.completedAt ?? ''}
                          className="whitespace-nowrap px-4 py-2 font-mono text-muted-foreground"
                        >
                          {formatDate(ride.completedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
      </BorderedPageSection>
    </div>
  );
}
