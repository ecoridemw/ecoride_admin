import { filterCombinations, unionPage } from '../../utils/filter-union';
import { CoordinateLink } from '../../components/coordinate-link';
import { ActualDropoffDetails } from '../../components/actual-dropoff-details';
import { DetailItem } from '../../components/detail-item';
import RideRouteSnapshotMap from '../../components/maps/ride-route-snapshot-map';
import { AdminRideBookingDialog } from '../../components/admin-ride-booking-dialog';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import TimeToLeaveOutlinedIcon from '@mui/icons-material/TimeToLeaveOutlined';
import {
  downloadCorporateAdminRidesExport,
  getAdminRideRouteSnapshot,
  getCorporateAdminRides,
  getCorporateAdminDashboard,
  getCorporateAdminDepartmentSpending,
} from '../../api';
import {
  DataCard,
  DataCardHeader,
  DataSelector,
  DataPagination,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  PageHeader,
  RowActionsMenu,
  ResponsiveDataSurface,
  SearchInputControl,
  StatusPill,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  TableSurface,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
  CorporatePeriodControls,
  CorporateHelpButton,
  CorporateHelpPortal,
  type CorporateHelpTopic,
} from '../../components';
import type {
  CorporateRideHistoryItem,
  CorporateRideHistoryQuery,
} from '../../types';
import { formatDate, formatMK, formatStatus } from '../../utils/formatters';
import { useCorporateReportingPeriod } from '../../context/corporate-reporting-context';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../../utils/admin-query';
import { isCorporatePortal } from '../../config/portal-scope';
import { useAuth } from '../../context/auth-context';
import { hasAnyAdminTier } from '../../utils/admin-access';
import {
  buildFallbackRouteSnapshotFromCorporateRide,
  mergeRouteSnapshotWithFallback,
} from '../../utils/ride-route-snapshot';
import { Link, useSearchParams } from 'react-router-dom';

const rideStatusFilterOptions = [
  { value: 'all', label: 'All Statuses' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'requested', label: 'Requested' },
];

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

function formatYesNo(val?: boolean) {
  return val ? 'Yes' : 'No';
}

function DetailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">
        {title}
      </p>
      <div className="grid grid-cols-1 gap-2 max-sm:grid-cols-2 sm:grid-cols-2 xl:grid-cols-3">
        {children}
      </div>
    </div>
  );
}

function CorporateRideDetailsPanel({
  ride,
}: {
  ride: CorporateRideHistoryItem;
}) {
  const [bookingOpen, setBookingOpen] = useState(false);
  const { user } = useAuth();
  const canFetchAdminRoute =
    !isCorporatePortal && hasAnyAdminTier(user, ['admin', 'super_admin']);
  const routeSnapshotQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.rideActivity.all,
      'routeSnapshot',
      ride.rideId,
    ],
    queryFn: ({ signal }) => getAdminRideRouteSnapshot(ride.rideId, signal),
    enabled: canFetchAdminRoute,
    staleTime: adminPollingTiers.standard,
    retry: shouldRetryAdminQuery,
    placeholderData: (previous) => previous,
  });
  const fallbackRouteSnapshot = useMemo(
    () => buildFallbackRouteSnapshotFromCorporateRide(ride),
    [ride],
  );
  const resolvedRouteSnapshot = useMemo(
    () =>
      mergeRouteSnapshotWithFallback(
        routeSnapshotQuery.data?.rideId === ride.rideId
          ? routeSnapshotQuery.data
          : undefined,
        fallbackRouteSnapshot,
      ),
    [fallbackRouteSnapshot, ride.rideId, routeSnapshotQuery.data],
  );
  return (
    <div className="space-y-4 py-4 sm:px-4">
      {bookingOpen && ride.adminBookingId && (
        <AdminRideBookingDialog
          corporateOnly
          bookingId={ride.adminBookingId}
          onClose={() => setBookingOpen(false)}
        />
      )}
      {ride.adminBookingId && (
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setBookingOpen(true)}
        >
          Booking and SMS links
        </button>
      )}
      <DetailSection title="Identity">
        <DetailItem
          label="Ride ID"
          value={ride.rideId}
          mono
        />
        <DetailItem
          label="Rider Name"
          value={ride.riderName}
        />
        {ride.riderEmployeeId && (
          <DetailItem
            label="Rider Employee ID"
            value={ride.riderEmployeeId}
            mono
          />
        )}
        {ride.riderDepartment && (
          <DetailItem
            label="Rider Department"
            value={ride.riderDepartment}
          />
        )}
      </DetailSection>

      <DetailSection title="Timeline & Status">
        <DetailItem
          label="Status"
          value={formatStatus(ride.status)}
        />
        <DetailItem
          label="Requested At"
          value={formatDate(ride.requestedAt)}
        />
        <DetailItem
          label="Completed At"
          value={formatDate(ride.completedAt)}
        />
      </DetailSection>

      <DetailSection title="Route">
        <div className="sm:col-span-2 xl:col-span-3">
          <RideRouteSnapshotMap
            snapshot={resolvedRouteSnapshot}
            isLoading={canFetchAdminRoute && routeSnapshotQuery.isPending}
          />
        </div>
        <DetailItem
          label="Pickup Label"
          value={ride.pickupLabel || '—'}
        />
        <DetailItem
          label="Pickup Address"
          value={ride.pickupAddress || '—'}
        />
        <DetailItem
          label="Pickup Coordinates"
          value={
            <CoordinateLink
              latitude={ride.originLatitude}
              longitude={ride.originLongitude}
            />
          }
          mono
        />
        <DetailItem
          label="Destination Label"
          value={ride.destinationLabel || '—'}
        />
        <DetailItem
          label="Destination Address"
          value={ride.dropoffAddress || '—'}
        />
        <DetailItem
          label="Destination Coordinates"
          value={
            <CoordinateLink
              latitude={ride.destinationLatitude}
              longitude={ride.destinationLongitude}
            />
          }
          mono
        />
        <ActualDropoffDetails
          latitude={ride.actualDropoffLatitude}
          longitude={ride.actualDropoffLongitude}
        />
        <DetailItem
          label="Estimated Distance"
          value={formatDistance(ride.estimatedDistanceMeters)}
        />
        <DetailItem
          label="Actual Distance"
          value={formatDistance(ride.actualDistanceMeters)}
        />
        <DetailItem
          label="Estimated Duration"
          value={formatDuration(ride.estimatedDurationSeconds)}
        />
        <DetailItem
          label="Actual Duration"
          value={formatDuration(ride.actualDurationSeconds)}
        />
      </DetailSection>

      <DetailSection title="Driver & Vehicle">
        <DetailItem
          label="Driver Name"
          value={ride.driverName || '—'}
        />
        <DetailItem
          label="Vehicle"
          value={
            ride.vehicleMake && ride.vehicleModel
              ? `${ride.vehicleMake} ${ride.vehicleModel}`
              : '—'
          }
        />
        <DetailItem
          label="License Plate"
          value={ride.vehicleLicensePlate || '—'}
          mono
        />
      </DetailSection>

      <DetailSection title="Payment and Fare">
        <DetailItem
          label="Payment Type"
          value={ride.paymentType || '—'}
        />
        <DetailItem
          label="Payment Status"
          value={ride.paymentStatus || '—'}
        />
        <DetailItem
          label="Base Fare"
          value={ride.baseFare ? formatMK(ride.baseFare) : '—'}
        />
        <DetailItem
          label="Distance Fare"
          value={ride.distanceFare ? formatMK(ride.distanceFare) : '—'}
        />
        <DetailItem
          label="Time Fare"
          value={ride.timeFare ? formatMK(ride.timeFare) : '—'}
        />
        <DetailItem
          label="Service Fare"
          value={ride.serviceFare ? formatMK(ride.serviceFare) : '—'}
        />
        <DetailItem
          label="Actual Fare"
          value={ride.fare ? formatMK(ride.fare) : '—'}
        />
        <DetailItem
          label="Driver Earnings"
          value={ride.driverEarnings ? formatMK(ride.driverEarnings) : '—'}
        />
      </DetailSection>

      <DetailSection title="Adjustments And Exceptions">
        <DetailItem
          label="Promo Discount"
          value={ride.promoDiscount ? formatMK(ride.promoDiscount) : '—'}
        />
        <DetailItem
          label="Overdriven"
          value={formatYesNo(ride.isOverDriven)}
        />
        <DetailItem
          label="Overdrive Fare"
          value={ride.overdrivenFare ? formatMK(ride.overdrivenFare) : '—'}
        />
        <DetailItem
          label="Overdrive Extra Distance"
          value={formatDistance(ride.overdrivenExtraDistanceMeters)}
        />
        <DetailItem
          label="Cancelled By"
          value={ride.cancelledBy || '—'}
        />
        <DetailItem
          label="Cancellation Reason"
          value={ride.cancellationReason || '—'}
        />
      </DetailSection>
    </div>
  );
}

export default function CorporateAdminRidesPage() {
  const [bookingOpen, setBookingOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const {
    preset: periodPreset,
    query: reportingPeriod,
    setPreset: setPeriodPreset,
    setQuery: setReportingPeriod,
  } = useCorporateReportingPeriod();
  const [query, setQuery] = useState<CorporateRideHistoryQuery>({
    ...reportingPeriod,
    page: 1,
    pageSize: 20,
    sortBy: 'requested_at',
    sortOrder: 'desc',
  });
  const [departments, setDepartments] = useState(() =>
    searchParams.getAll('department').filter(Boolean),
  );
  const [statuses, setStatuses] = useState(() =>
    searchParams.getAll('status').filter((value) => value && value !== 'all'),
  );
  const rideFilters = filterCombinations({
    status: statuses,
    department: departments,
  });
  const { page = 1, pageSize = 20 } = query;
  const [searchInput, setSearchInput] = useState('');
  const [expandedRideId, setExpandedRideId] = useState<string | null>(null);
  const [helpTopic, setHelpTopic] = useState<CorporateHelpTopic | null>(null);

  useEffect(() => {
    setQuery((current) => ({
      ...current,
      ...reportingPeriod,
      page: 1,
    }));
  }, [reportingPeriod]);

  // Get company info
  const { data: dashboard } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.profile,
    queryFn: getCorporateAdminDashboard,
    staleTime: adminPollingTiers.slow,
  });

  // Fetch rides
  const {
    data: ridesData,
    isLoading,
    error,
  } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.rides({
      ...query,
      statuses,
      departments,
    }),
    queryFn: ({ signal }) =>
      unionPage({
        filters: rideFilters,
        page,
        pageSize,
        signal,
        fetchPage: (filter, page, pageSize) =>
          getCorporateAdminRides({ ...query, ...filter, page, pageSize }),
        items: (response) => response.rides,
        total: (response) => response.total,
        id: (ride) => ride.rideId,
        compare: (a, b) => {
          const direction = query.sortOrder === 'asc' ? 1 : -1;
          switch (query.sortBy) {
            case 'completed_at':
              return (
                direction *
                (Number(!a.completedAt) - Number(!b.completedAt) ||
                  (a.completedAt ?? '').localeCompare(b.completedAt ?? ''))
              );
            case 'employee':
              return direction * a.riderName.localeCompare(b.riderName);
            case 'driver':
              return (
                direction *
                (a.driverName ?? '').localeCompare(b.driverName ?? '')
              );
            case 'vehicle':
              return (
                direction *
                (Number(!a.vehicleLicensePlate) -
                  Number(!b.vehicleLicensePlate) ||
                  (a.vehicleLicensePlate ?? '').localeCompare(
                    b.vehicleLicensePlate ?? '',
                  ))
              );
            case 'status':
              return direction * a.status.localeCompare(b.status);
            case 'distance':
              return direction * ((a.distanceKm ?? 0) - (b.distanceKm ?? 0));
            case 'fare':
              return direction * ((a.fare ?? 0) - (b.fare ?? 0));
            default:
              return direction * a.requestedAt.localeCompare(b.requestedAt);
          }
        },
        merge: (first, rides, total, responses) => ({
          ...first,
          rides,
          total,
          page,
          totalPages: Math.ceil(total / pageSize),
          completedRides: responses.reduce(
            (sum, result) => sum + result.completedRides,
            0,
          ),
          totalSpend: responses.reduce(
            (sum, result) => sum + result.totalSpend,
            0,
          ),
          totalDistanceKm: responses.reduce(
            (sum, result) => sum + result.totalDistanceKm,
            0,
          ),
        }),
      }),
    staleTime: adminPollingTiers.standard,
  });
  const { data: departmentData } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.spending({
      from: query.from,
      to: query.to,
    }),
    queryFn: () =>
      getCorporateAdminDepartmentSpending({
        from: query.from,
        to: query.to,
      }),
    staleTime: adminPollingTiers.slow,
  });

  const resetPage = () => {
    setQuery((current) => ({ ...current, page: 1 }));
    setExpandedRideId(null);
  };

  if (error) {
    return (
      <InlineNotice tone="error">
        Failed to load ride history. Please check your access permissions.
      </InlineNotice>
    );
  }

  const rides = ridesData?.rides ?? [];
  const totalCount = ridesData?.total ?? 0;
  const totalPages = ridesData?.totalPages ?? 1;

  return (
    <div className="space-y-4">
      {bookingOpen && (
        <AdminRideBookingDialog
          corporateOnly
          onClose={() => setBookingOpen(false)}
        />
      )}
      {/* Header */}
      <div>
        <PageHeader
          title="Ride History"
          subtitle={`${dashboard?.companyName || 'Your company'}'s ride activity`}
          right={
            <div className="flex items-center gap-2">
              <CorporatePeriodControls
                query={query}
                preset={periodPreset}
                onPresetChange={setPeriodPreset}
                onQueryChange={(period) => {
                  setReportingPeriod(period);
                  setExpandedRideId(null);
                }}
              />
              <button
                type="button"
                className="btn-primary"
                onClick={() => setBookingOpen(true)}
              >
                Book a ride
              </button>
              <CorporateHelpButton
                onClick={() => setHelpTopic('travel_policy')}
                label="Policy Guidance"
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void downloadCorporateAdminRidesExport(rideFilters.map((filter) => ({ ...query, ...filter })))}
              >
                Export CSV
              </button>
            </div>
          }
        />
      </div>

      {/* Summary Stats */}
      {ridesData && (
        <MetricsGrid>
          <MetricCard
            icon={<RouteOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Total Rides Requested"
            value={totalCount.toLocaleString()}
            note="rides matching current filters"
          />
          <MetricCard
            icon={<PaidOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Total Spent on Rides"
            value={formatMK(ridesData.totalSpend)}
            note="grand total company spend"
          />
          <MetricCard
            icon={<TaskAltOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Completed Rides"
            value={ridesData.completedRides.toLocaleString()}
            note="successful trips"
          />
          <MetricCard
            icon={<TimeToLeaveOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Total Distance"
            value={`${ridesData.totalDistanceKm.toFixed(1)} km`}
            note="cumulative kilometers driven"
          />
        </MetricsGrid>
      )}

      {/* Filters & Table */}
      <DataCard>
        <DataCardHeader>
          <div className="grid w-full min-w-0 grid-cols-1 gap-2 lg:grid-cols-[180px_180px_minmax(0,1fr)] lg:items-end">
            <DataSelector
              label="Status"
              multiple
              value={statuses}
              options={rideStatusFilterOptions}
              onChange={(values) => {
                setStatuses(values);
                resetPage();
              }}
            />

            <DataSelector
              label="Department"
              multiple
              allValue=""
              value={departments}
              placeholder="All departments"
              options={[
                { value: '', label: 'All departments' },
                ...(departmentData?.departments ?? []).map((department) => ({
                  value: department.department,
                  label: department.department,
                })),
              ]}
              onChange={(values) => {
                setDepartments(values);
                resetPage();
              }}
            />

            <SearchInputControl
              aria-label="Search employee"
              value={searchInput}
              onValueChange={(value) => {
                setSearchInput(value);
                setQuery((current) => ({
                  ...current,
                  page: 1,
                  search: value.trim() || undefined,
                }));
                setExpandedRideId(null);
              }}
              placeholder="Search employee"
            />
          </div>
        </DataCardHeader>

        {isLoading ? (
          <DataState
            kind="loading"
            label="Loading ride history..."
          />
        ) : rides.length === 0 ? (
          <DataState
            kind="empty"
            title="No ride history found matching your filters."
          />
        ) : (
          <ResponsiveDataSurface
            className="mt-3"
            mobile={rides.map((ride) => {
              const isExpanded = expandedRideId === ride.rideId;
              return (
                <div
                  key={ride.rideId}
                  className="admin-mobile-data-card"
                >
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() =>
                      setExpandedRideId(isExpanded ? null : ride.rideId)
                    }
                    aria-expanded={isExpanded}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="admin-text-body font-medium">
                          {ride.riderName}
                        </p>
                        <p className="admin-text-caption">
                          {ride.riderDepartment ?? 'Unassigned'} ·{' '}
                          {formatDate(ride.requestedAt)}
                        </p>
                      </div>
                      <StatusPill status={ride.status}>
                        {formatStatus(ride.status)}
                      </StatusPill>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2 text-xs">
                      <div>
                        <p className="admin-mobile-stat-label">Driver</p>
                        <p className="admin-mobile-stat-value">
                          {ride.driverName || 'Unassigned'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="admin-mobile-stat-label">Fare</p>
                        <p className="admin-mobile-stat-value font-medium">
                          {ride.fare == null ? '—' : formatMK(ride.fare)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3">
                      <p className="admin-mobile-stat-label">Route</p>
                      <p className="admin-mobile-stat-value [overflow-wrap:anywhere]">
                        {ride.pickupAddress || '—'}
                      </p>
                      <p className="admin-text-caption [overflow-wrap:anywhere]">
                        to {ride.dropoffAddress || '—'}
                      </p>
                    </div>
                  </button>
                  {isExpanded ? (
                    <div className="mt-4 border-t border-border pt-5">
                      <CorporateRideDetailsPanel ride={ride} />
                    </div>
                  ) : null}
                </div>
              );
            })}
            desktop={
              <TableSurface id="table-rides-activity-log">
                <StandardTable
                  sortMode="server"
                  sort={{
                    key: query.sortBy ?? 'requested_at',
                    direction:
                      query.sortOrder === 'asc' ? 'ascending' : 'descending',
                  }}
                  onSortChange={(next) =>
                    setQuery((current) => ({
                      ...current,
                      sortBy: next.key,
                      sortOrder:
                        next.direction === 'ascending' ? 'asc' : 'desc',
                      page: 1,
                    }))
                  }
                >
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell sortKey="requested_at">
                        Requested
                      </StandardHeadCell>
                      <StandardHeadCell sortKey="completed_at">
                        Completed
                      </StandardHeadCell>
                      <StandardHeadCell sortKey="employee">
                        Employee
                      </StandardHeadCell>
                      {/* <StandardHeadCell>Pickup</StandardHeadCell>
                  <StandardHeadCell>Dropoff</StandardHeadCell> */}
                      <StandardHeadCell sortKey="driver">
                        Driver
                      </StandardHeadCell>
                      <StandardHeadCell sortKey="vehicle">
                        Vehicle
                      </StandardHeadCell>
                      <StandardHeadCell sortKey="status">
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="distance"
                        numeric
                      >
                        Distance
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="fare"
                        numeric
                      >
                        Fare
                      </StandardHeadCell>
                      <StandardActionsHead />
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {rides.map((ride) => {
                      const isExpanded = expandedRideId === ride.rideId;

                      return (
                        <Fragment key={ride.rideId}>
                          <tr
                            className="cursor-pointer hover:bg-muted/40"
                            onClick={() =>
                              setExpandedRideId(isExpanded ? null : ride.rideId)
                            }
                          >
                            <td
                              data-sort-type="date"
                              data-sort-value={ride.requestedAt ?? ''}
                              className="px-4 py-2 text-xs font-mono text-foreground whitespace-nowrap"
                            >
                              {formatDate(ride.requestedAt)}
                            </td>
                            <td
                              data-sort-type="date"
                              data-sort-value={ride.completedAt ?? ''}
                              className="px-4 py-2 text-xs font-mono text-muted-foreground whitespace-nowrap"
                            >
                              {formatDate(ride.completedAt)}
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {ride.riderId ? (
                                <Link
                                  className="font-medium text-blue-600 underline dark:text-blue-400"
                                  to={`/company-employees?userId=${encodeURIComponent(ride.riderId)}`}
                                  onClick={(event) => event.stopPropagation()}
                                >
                                  {ride.riderName}
                                </Link>
                              ) : (
                                <div className="font-medium text-foreground">
                                  {ride.riderName}
                                </div>
                              )}
                              {ride.riderEmployeeId && (
                                <div className="text-xs text-muted-foreground">
                                  ID: {ride.riderEmployeeId}
                                </div>
                              )}
                              {ride.riderDepartment && (
                                <div className="text-xs text-muted-foreground">
                                  {ride.riderDepartment}
                                </div>
                              )}
                            </td>
                            {/* <td className="px-4 py-2 text-xs">
                          <div className="max-w-[150px] truncate text-foreground" title={ride.pickupAddress}>
                            {ride.pickupAddress}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-xs">
                          <div className="max-w-[150px] truncate text-foreground" title={ride.dropoffAddress}>
                            {ride.dropoffAddress}
                          </div>
                        </td> */}
                            <td className="px-4 py-2 text-xs text-foreground">
                              {ride.driverId && ride.driverName ? (
                                <Link
                                  className="text-blue-600 underline dark:text-blue-400"
                                  to={`/company-drivers?driverId=${encodeURIComponent(ride.driverId)}`}
                                  onClick={(event) => event.stopPropagation()}
                                >
                                  {ride.driverName}
                                </Link>
                              ) : (
                                ride.driverName || '—'
                              )}
                            </td>
                            <td className="px-4 py-2 text-xs text-muted-foreground">
                              {ride.vehicleMake && ride.vehicleModel ? (
                                <>
                                  {ride.vehicleMake} {ride.vehicleModel}
                                  {ride.vehicleLicensePlate && (
                                    <div className="text-xs">
                                      {ride.vehicleLicensePlate}
                                    </div>
                                  )}
                                </>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-4 py-2 text-xs">
                              <StatusPill status={ride.status}>
                                {formatStatus(ride.status)}
                              </StatusPill>
                            </td>
                            <td
                              className={`px-4 py-2 text-xs ${TABLE_NUMERIC_CELL} text-foreground`}
                            >
                              {ride.distanceKm
                                ? `${ride.distanceKm.toFixed(1)} km`
                                : '—'}
                            </td>
                            <td
                              className={`px-4 py-2 text-xs ${TABLE_NUMERIC_CELL} font-medium text-foreground`}
                            >
                              {ride.fare ? formatMK(ride.fare) : '—'}
                            </td>
                            <StandardActionsCell>
                              <RowActionsMenu
                                items={[
                                  {
                                    label: isExpanded
                                      ? 'Hide Details'
                                      : 'View Details',
                                    onSelect: () =>
                                      setExpandedRideId(
                                        isExpanded ? null : ride.rideId,
                                      ),
                                  },
                                ]}
                              />
                            </StandardActionsCell>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-muted/30">
                              <td
                                className="px-4 py-2 text-xs text-muted-foreground"
                                colSpan={9}
                              >
                                <CorporateRideDetailsPanel ride={ride} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}

        <DataPagination
          page={query.page || 1}
          totalPages={totalPages}
          canPrev={(query.page || 1) > 1}
          canNext={(query.page || 1) < totalPages}
          onPrev={() => {
            setQuery((current) => ({
              ...current,
              page: Math.max(1, (current.page || 1) - 1),
            }));
            setExpandedRideId(null);
          }}
          onNext={() => {
            setQuery((current) => ({
              ...current,
              page: Math.min(totalPages, (current.page || 1) + 1),
            }));
            setExpandedRideId(null);
          }}
          pageSize={query.pageSize || 20}
          onPageSizeChange={(size) => {
            setQuery((current) => ({
              ...current,
              pageSize: size,
              page: 1,
            }));
            setExpandedRideId(null);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          totalCount={totalCount}
        />
      </DataCard>

      <CorporateHelpPortal
        topic={helpTopic}
        isOpen={Boolean(helpTopic)}
        onClose={() => setHelpTopic(null)}
      />
    </div>
  );
}
