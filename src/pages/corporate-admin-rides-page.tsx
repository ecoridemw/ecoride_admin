import { Fragment, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import TimeToLeaveOutlinedIcon from '@mui/icons-material/TimeToLeaveOutlined';
import { downloadCorporateAdminRidesExport, getCorporateAdminRides, getCorporateAdminDashboard, getCorporateAdminDepartmentSpending } from '../api';
import {
  DataCard,
  DataCardHeader,
  DataSelector,
  DataPagination,
  MetricCard,
  MetricsGrid,
  PageHeader,
  RowActionsMenu,
  ResponsiveDataSurface,
  StatusPill,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  CorporatePeriodControls,
  CorporateHelpButton,
  CorporateHelpPortal,
  type CorporateHelpTopic,
} from '../components';
import type { CorporateRideHistoryItem, CorporateRideHistoryQuery } from '../types';
import { formatDate, formatMK, formatStatus } from '../utils/formatters';
import { EcorideSearchIcon } from '@/icons-barrel';
import { getCorporatePeriodQuery, type CorporatePeriodPreset } from '../utils/corporate-reporting';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';
import { useSearchParams } from 'react-router-dom';

const formatRideDate = (dateStr: string | undefined | null) =>
  formatDate(dateStr, { mode: 'dateTimeWithYear', locale: 'en-US' });

const rideStatusFilterOptions = [
  { value: 'all', label: 'All Statuses' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'requested', label: 'Requested' },
];

function formatCoordinates(lat?: number, lng?: number) {
  if (lat == null || lng == null) return '—';
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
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

function formatYesNo(val?: boolean) {
  return val ? 'Yes' : 'No';
}

function DetailItem({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className={`mt-1 break-words text-sm text-foreground ${mono ? 'font-mono text-[12px]' : ''}`}>{value || '—'}</div>
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-foreground">{title}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
    </div>
  );
}

function CorporateRideDetailsPanel({ ride }: { ride: CorporateRideHistoryItem }) {
  return (
    <div className="space-y-5 rounded-md border border-border bg-background/80 p-4">
      <DetailSection title="Identity">
        <DetailItem label="Ride ID" value={ride.rideId} mono />
        <DetailItem label="Rider Name" value={ride.riderName} />
        {ride.riderEmployeeId && <DetailItem label="Rider Employee ID" value={ride.riderEmployeeId} mono />}
        {ride.riderDepartment && <DetailItem label="Rider Department" value={ride.riderDepartment} />}
      </DetailSection>

      <DetailSection title="Timeline & Status">
        <DetailItem label="Status" value={formatStatus(ride.status)} />
        <DetailItem label="Requested At" value={formatRideDate(ride.requestedAt)} />
        <DetailItem label="Completed At" value={formatRideDate(ride.completedAt)} />
      </DetailSection>

      <DetailSection title="Route">
        {ride.routeSnapshotUrl ? (
          <div className="sm:col-span-2 xl:col-span-3">
            <a
              href={ride.routeSnapshotUrl}
              target="_blank"
              rel="noreferrer"
              className="block max-w-sm overflow-hidden rounded-md border border-border bg-muted"
              aria-label="Open route snapshot"
            >
              <img
                src={ride.routeSnapshotUrl}
                alt="Ride route snapshot"
                className="aspect-square w-full object-cover"
                loading="lazy"
              />
            </a>
          </div>
        ) : null}
        <DetailItem label="Pickup Label" value={ride.pickupLabel || '—'} />
        <DetailItem label="Pickup Address" value={ride.pickupAddress || '—'} />
        <DetailItem label="Pickup Coordinates" value={formatCoordinates(ride.originLatitude, ride.originLongitude)} mono />
        <DetailItem label="Destination Label" value={ride.destinationLabel || '—'} />
        <DetailItem label="Destination Address" value={ride.dropoffAddress || '—'} />
        <DetailItem label="Destination Coordinates" value={formatCoordinates(ride.destinationLatitude, ride.destinationLongitude)} mono />
        <DetailItem label="Estimated Distance" value={formatDistance(ride.estimatedDistanceMeters)} />
        <DetailItem label="Actual Distance" value={formatDistance(ride.actualDistanceMeters)} />
        <DetailItem label="Estimated Duration" value={formatDuration(ride.estimatedDurationSeconds)} />
        <DetailItem label="Actual Duration" value={formatDuration(ride.actualDurationSeconds)} />
      </DetailSection>

      <DetailSection title="Driver & Vehicle">
        <DetailItem label="Driver Name" value={ride.driverName || '—'} />
        <DetailItem label="Vehicle" value={ride.vehicleMake && ride.vehicleModel ? `${ride.vehicleMake} ${ride.vehicleModel}` : '—'} />
        <DetailItem label="License Plate" value={ride.vehicleLicensePlate || '—'} mono />
      </DetailSection>

      <DetailSection title="Payment And Fare">
        <DetailItem label="Payment Type" value={ride.paymentType || '—'} />
        <DetailItem label="Payment Status" value={ride.paymentStatus || '—'} />
        <DetailItem label="Base Fare" value={ride.baseFare ? formatMK(ride.baseFare) : '—'} />
        <DetailItem label="Distance Fare" value={ride.distanceFare ? formatMK(ride.distanceFare) : '—'} />
        <DetailItem label="Time Fare" value={ride.timeFare ? formatMK(ride.timeFare) : '—'} />
        <DetailItem label="Service Fare" value={ride.serviceFare ? formatMK(ride.serviceFare) : '—'} />
        <DetailItem label="Actual Fare" value={ride.fare ? formatMK(ride.fare) : '—'} />
        <DetailItem label="Driver Earnings" value={ride.driverEarnings ? formatMK(ride.driverEarnings) : '—'} />
      </DetailSection>

      <DetailSection title="Adjustments And Exceptions">
        <DetailItem label="Promo Discount" value={ride.promoDiscount ? formatMK(ride.promoDiscount) : '—'} />
        <DetailItem label="Overdriven" value={formatYesNo(ride.isOverDriven)} />
        <DetailItem label="Overdrive Fare" value={ride.overdrivenFare ? formatMK(ride.overdrivenFare) : '—'} />
        <DetailItem label="Overdrive Extra Distance" value={formatDistance(ride.overdrivenExtraDistanceMeters)} />
        <DetailItem label="Cancelled By" value={ride.cancelledBy || '—'} />
        <DetailItem label="Cancellation Reason" value={ride.cancellationReason || '—'} />
      </DetailSection>
    </div>
  );
}

export default function CorporateAdminRidesPage() {
  const [searchParams] = useSearchParams();
  const [periodPreset, setPeriodPreset] = useState<CorporatePeriodPreset>('this_month');
  const [query, setQuery] = useState<CorporateRideHistoryQuery>({
    ...getCorporatePeriodQuery('this_month'),
    page: 1,
    pageSize: 20,
    sortBy: 'requested_at',
    sortOrder: 'desc',
    department: searchParams.get('department') || undefined,
    status: searchParams.get('status') || undefined,
  });
  const [searchInput, setSearchInput] = useState('');
  const [expandedRideId, setExpandedRideId] = useState<string | null>(null);
  const [helpTopic, setHelpTopic] = useState<CorporateHelpTopic | null>(null);

  // Get company info
  const { data: dashboard } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.profile,
    queryFn: getCorporateAdminDashboard,
    staleTime: adminPollingTiers.slow,
  });

  // Fetch rides
  const { data: ridesData, isLoading, error } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.rides(query),
    queryFn: () => getCorporateAdminRides(query),
    staleTime: adminPollingTiers.standard,
  });
  const { data: departmentData } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.spending({ from: query.from, to: query.to }),
    queryFn: () => getCorporateAdminDepartmentSpending({ from: query.from, to: query.to }),
    staleTime: adminPollingTiers.slow,
  });

  const handleStatusFilter = (status: string | null) => {
    setQuery(q => ({ ...q, page: 1, status: (status === 'all' || !status) ? undefined : status }));
    setExpandedRideId(null);
  };

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 p-4">
        <p className="text-red-600">Failed to load ride history. Please check your access permissions.</p>
      </div>
    );
  }

  const rides = ridesData?.rides ?? [];
  const totalCount = ridesData?.total ?? 0;
  const totalPages = ridesData?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <PageHeader
          title="Ride History"
          subtitle={`${dashboard?.companyName || 'Your company'}'s ride activity`}
          right={
            <div className="flex items-center gap-2">
              <CorporateHelpButton onClick={() => setHelpTopic('travel_policy')} label="Policy Guidance" />
              <button type="button" className="btn-secondary" onClick={() => void downloadCorporateAdminRidesExport(query)}>Export CSV</button>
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
          <CorporatePeriodControls
            query={query}
            preset={periodPreset}
            onPresetChange={setPeriodPreset}
            onQueryChange={(period) => { setQuery((current) => ({ ...current, ...period, page: 1 })); setExpandedRideId(null); }}
          />
          <div className="grid w-full min-w-0 grid-cols-1 gap-2 lg:grid-cols-[180px_180px_minmax(0,1fr)] lg:items-end">
            <DataSelector label="Status" value={query.status || 'all'} options={rideStatusFilterOptions} onChange={(value) => handleStatusFilter(value || null)} />

            <DataSelector label="Department" value={query.department || ''} placeholder="All departments" options={[{ value: '', label: 'All departments' }, ...(departmentData?.departments ?? []).map((department) => ({ value: department.department, label: department.department }))]} onChange={(department) => { setQuery((current) => ({ ...current, department: department || undefined, page: 1 })); setExpandedRideId(null); }} />

            <div className="relative w-full">
              <label className="block text-xs font-medium text-gray-700 mb-1">Search</label>
              <div className="relative">
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchInput(val);
                    setQuery((q) => ({ ...q, page: 1, search: val.trim() || undefined }));
                    setExpandedRideId(null);
                  }}
                  placeholder="Search employee..."
                  className="input-corporate w-full h-9"
                  style={{ paddingLeft: '2.6rem' }}
                />
                <EcorideSearchIcon sx={{ fontSize: 16 }} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              </div>
            </div>

          </div>
        </DataCardHeader>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading ride history...</div>
        ) : rides.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            No ride history found matching your filters.
          </div>
        ) : (
          <ResponsiveDataSurface
            className="mt-3"
            mobile={rides.map((ride) => {
              const isExpanded = expandedRideId === ride.rideId;
              return (
                <div key={ride.rideId} className="p-4">
                  <button type="button" className="w-full text-left" onClick={() => setExpandedRideId(isExpanded ? null : ride.rideId)} aria-expanded={isExpanded}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><p className="font-medium text-foreground">{ride.riderName}</p><p className="mt-1 text-xs text-muted-foreground">{ride.riderDepartment ?? 'Unassigned'} · {formatRideDate(ride.requestedAt)}</p></div>
                      <StatusPill status={ride.status}>{formatStatus(ride.status)}</StatusPill>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs"><div><p className="admin-mobile-stat-label">Driver</p><p className="admin-mobile-stat-value">{ride.driverName || 'Unassigned'}</p></div><div className="text-right"><p className="admin-mobile-stat-label">Fare</p><p className="admin-mobile-stat-value font-medium">{ride.fare == null ? '—' : formatMK(ride.fare)}</p></div></div>
                    <div className="mt-3"><p className="admin-mobile-stat-label">Route</p><p className="admin-mobile-stat-value truncate">{ride.pickupAddress || '—'}</p><p className="mt-1 truncate text-xs text-muted-foreground">to {ride.dropoffAddress || '—'}</p></div>
                  </button>
                  {isExpanded ? <div className="mt-4 border-t border-border pt-4"><CorporateRideDetailsPanel ride={ride} /></div> : null}
                </div>
              );
            })}
            desktop={<div className="overflow-x-auto"><StandardTable>
              <StandardTableHead>
                <tr className="border-b border-border">
                  <StandardHeadCell>Requested</StandardHeadCell>
                  <StandardHeadCell>Completed</StandardHeadCell>
                  <StandardHeadCell>Employee</StandardHeadCell>
                  {/* <StandardHeadCell>Pickup</StandardHeadCell>
                  <StandardHeadCell>Dropoff</StandardHeadCell> */}
                  <StandardHeadCell>Driver</StandardHeadCell>
                  <StandardHeadCell>Vehicle</StandardHeadCell>
                  <StandardHeadCell>Status</StandardHeadCell>
                  <StandardHeadCell className="text-right">Distance</StandardHeadCell>
                  <StandardHeadCell className="text-right">Fare</StandardHeadCell>
                  <StandardHeadCell className="sticky-actions-head w-[80px] text-right">Actions</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                {rides.map((ride) => {
                  const isExpanded = expandedRideId === ride.rideId;

                  return (
                    <Fragment key={ride.rideId}>
                      <tr
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => setExpandedRideId(isExpanded ? null : ride.rideId)}
                      >
                        <td className="px-4 py-2 text-sm text-gray-900 whitespace-nowrap">
                          {formatRideDate(ride.requestedAt)}
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-500 whitespace-nowrap">
                          {formatRideDate(ride.completedAt)}
                        </td>
                        <td className="px-4 py-2 text-sm">
                          <div className="font-medium text-gray-900">{ride.riderName}</div>
                          {ride.riderEmployeeId && <div className="text-xs text-gray-500">ID: {ride.riderEmployeeId}</div>}
                          {ride.riderDepartment && <div className="text-xs text-gray-500">{ride.riderDepartment}</div>}
                        </td>
                        {/* <td className="px-4 py-2 text-sm">
                          <div className="max-w-[150px] truncate text-gray-900" title={ride.pickupAddress}>
                            {ride.pickupAddress}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-sm">
                          <div className="max-w-[150px] truncate text-gray-900" title={ride.dropoffAddress}>
                            {ride.dropoffAddress}
                          </div>
                        </td> */}
                        <td className="px-4 py-2 text-sm text-gray-900">
                          {ride.driverName || '—'}
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-500">
                          {ride.vehicleMake && ride.vehicleModel ? (
                            <>
                              {ride.vehicleMake} {ride.vehicleModel}
                              {ride.vehicleLicensePlate && <div className="text-xs">{ride.vehicleLicensePlate}</div>}
                            </>
                          ) : '—'}
                        </td>
                        <td className="px-4 py-2 text-sm">
                          <StatusPill status={ride.status}>{formatStatus(ride.status)}</StatusPill>
                        </td>
                        <td className="px-4 py-2 text-sm text-right text-gray-900">
                          {ride.distanceKm ? `${ride.distanceKm.toFixed(1)} km` : '—'}
                        </td>
                        <td className="px-4 py-2 text-sm text-right font-medium text-gray-900">
                          {ride.fare ? formatMK(ride.fare) : '—'}
                        </td>
                        <td className="sticky-actions-cell px-4 py-2 text-right">
                          <RowActionsMenu
                            items={[{
                              label: isExpanded ? 'Hide Details' : 'View Details',
                              onSelect: () => setExpandedRideId(isExpanded ? null : ride.rideId),
                            }]}
                          />
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-muted/30">
                          <td className="px-4 py-2 text-xs text-muted-foreground" colSpan={9}>
                            <CorporateRideDetailsPanel ride={ride} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </StandardTable></div>}
          />
        )}

        <DataPagination
          page={query.page || 1}
          totalPages={totalPages}
          canPrev={(query.page || 1) > 1}
          canNext={(query.page || 1) < totalPages}
          onPrev={() => {
            setQuery((current) => ({ ...current, page: Math.max(1, (current.page || 1) - 1) }));
            setExpandedRideId(null);
          }}
          onNext={() => {
            setQuery((current) => ({ ...current, page: Math.min(totalPages, (current.page || 1) + 1) }));
            setExpandedRideId(null);
          }}
          pageSize={query.pageSize || 20}
          onPageSizeChange={(size) => {
            setQuery((current) => ({ ...current, pageSize: size, page: 1 }));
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
