import { Fragment, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import MoreVertOutlinedIcon from '@mui/icons-material/MoreVertOutlined';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined';
// import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import TimeToLeaveOutlinedIcon from '@mui/icons-material/TimeToLeaveOutlined';
import { getLiveRides } from '../api';
import {
  DataCard,
  DataCardHeader,
  DataPagination,
  MetricCard,
  MetricsGrid,
  PageHeader,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../components';
import { formatMK } from '../utils/formatters';
import { adminPollingTiers } from '../utils/admin-query';
import { EcorideSearchIcon } from '@/icons-barrel';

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

function formatStatus(value: string | null | undefined): string {
  if (!value) return '—';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function statusPill(status: string | null | undefined) {
  const value = (status ?? '').toLowerCase();
  if (value === 'completed') return 'badge badge-green';
  if (value === 'cancelled') return 'badge badge-red';
  if (value === 'in_progress') return 'badge badge-blue';
  if (value === 'requested' || value === 'matching' || value === 'accepted') return 'badge badge-yellow';
  return 'badge badge-gray';
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString();
}

function toIsoFromDatetimeLocal(value: string): string | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

function getInitialDateRange() {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const end = new Date();
  const start = new Date(end);
  start.setMonth(start.getMonth() - 1);
  return { start: fmt(start), end: fmt(end) };
}

function formatRideType(value: string | null | undefined): string {
  if (!value) return '—';
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDistance(distanceMeters: number | null | undefined): string {
  if (distanceMeters === null || distanceMeters === undefined || !Number.isFinite(distanceMeters)) return '—';
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export default function RidesActivityPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<RideStatusFilter>('completed');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState(getInitialDateRange);
  const [expandedRideId, setExpandedRideId] = useState<string | null>(null);

  const fromUtc = useMemo(() => toIsoFromDatetimeLocal(dateRange.start), [dateRange.start]);
  const toUtc = useMemo(() => toIsoFromDatetimeLocal(dateRange.end), [dateRange.end]);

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
    if (!normalizedSearchTerm) return rides;
    return rides.filter((ride) => {
      const riderName = (ride.riderName ?? '').toLowerCase();
      const driverName = (ride.driverName ?? '').toLowerCase();
      return riderName.includes(normalizedSearchTerm) || driverName.includes(normalizedSearchTerm);
    });
  }, [normalizedSearchTerm, rides]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Rides Activity"
        subtitle={`Monitoring window: ${new Date(dateRange.start).toLocaleDateString()} - ${new Date(dateRange.end).toLocaleDateString()}`}
      />

      <MetricsGrid>
        <MetricCard icon={<RouteOutlinedIcon sx={{ fontSize: 16 }} />} label="Total Rides" value={totalCount.toLocaleString()} note="matching active filters" />
        <MetricCard icon={<PaidOutlinedIcon sx={{ fontSize: 16 }} />} label="Page Spend" value={formatMK(totalSpend)} note="fare total for visible rows" />
        <MetricCard icon={<TimeToLeaveOutlinedIcon sx={{ fontSize: 16 }} />} label="In Progress" value={inProgressCount.toLocaleString()} note="currently ongoing rides" />
        <MetricCard icon={<TaskAltOutlinedIcon sx={{ fontSize: 16 }} />} label="Completed" value={completedCount.toLocaleString()} note="finished rides in page" />
      </MetricsGrid>

      <DataCard>
        <DataCardHeader>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[180px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as RideStatusFilter);
                setPage(1);
              }}
              className="input-corporate h-9 px-3"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <div className="relative">
              {/* <SearchOutlinedIcon sx={{ fontSize: 16 }} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /> */}
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setPage(1);
                }}
                placeholder="Search rider or driver"
                className="input-corporate rounded-full"
                style={{ paddingLeft: '2.6rem' }}
            />
            <EcorideSearchIcon sx={{ fontSize: 16 }} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            </div>

            <input
              type="datetime-local"
              value={dateRange.start}
              onChange={(event) => {
                setDateRange((current) => ({ ...current, start: event.target.value }));
                setPage(1);
              }}
              max={dateRange.end || undefined}
              className="input-corporate h-9 px-3"
            />

            <input
              type="datetime-local"
              value={dateRange.end}
              onChange={(event) => {
                setDateRange((current) => ({ ...current, end: event.target.value }));
                setPage(1);
              }}
              min={dateRange.start || undefined}
              className="input-corporate h-9 px-3"
            />

            <button
              type="button"
              onClick={() => {
                setStatus('completed');
                setSearchTerm('');
                setDateRange(getInitialDateRange());
                setPage(1);
              }}
              className="h-9 rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground hover:bg-muted"
            >
              Reset
            </button>
          </div>
        </DataCardHeader>

        {query.isLoading ? (
          <div className="p-6 text-sm text-muted-foreground">Loading rides activity...</div>
        ) : query.isError ? (
          <div className="p-6 text-sm text-red-600">Failed to load rides activity.</div>
        ) : displayedRides.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center text-sm text-muted-foreground">No ride activity found for this filter set.</div>
        ) : (
          <TableSurface>
            <StandardTable>
              <StandardTableHead>
                <tr className="border-b border-border">
                  <StandardHeadCell className="w-[170px]">Rider</StandardHeadCell>
                  <StandardHeadCell className="w-[170px]">Driver</StandardHeadCell>
                  <StandardHeadCell className="w-[120px]">Status</StandardHeadCell>
                  <StandardHeadCell className="w-[160px]">Ordered At</StandardHeadCell>
                  <StandardHeadCell className="w-[160px]">Accepted At</StandardHeadCell>
                  <StandardHeadCell className="w-[130px]">Ride Type</StandardHeadCell>
                  <StandardHeadCell className="w-[120px] text-right">Fare</StandardHeadCell>
                  <StandardHeadCell className="w-[90px] text-right">ETA</StandardHeadCell>
                  <StandardHeadCell className="w-[80px] text-right">Actions</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                {displayedRides.map((ride) => {
                  const isExpanded = expandedRideId === ride.id;

                  return (
                    <Fragment key={ride.id}>
                      <tr className="hover:bg-muted/40">
                        <td className="px-4 py-3 text-foreground">
                          <Link
                            to={`/riders?riderId=${encodeURIComponent(ride.riderId)}`}
                            className="font-medium text-foreground transition-colors hover:text-primary"
                          >
                            {ride.riderName}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {ride.driverId && ride.driverName ? (
                            <Link
                              to={`/drivers/${ride.driverId}`}
                              className="font-medium text-foreground transition-colors hover:text-primary"
                            >
                              {ride.driverName}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3"><span className={statusPill(ride.status)}>{formatStatus(ride.status)}</span></td>
                        <td className="px-4 py-3 text-muted-foreground">{formatDateTime(ride.requestedAt)}</td>
                        <td className="px-4 py-3 text-muted-foreground">{formatDateTime(ride.acceptedAt)}</td>
                        <td className="px-4 py-3 text-muted-foreground">{formatRideType(ride.rideType)}</td>
                        <td className="px-4 py-3 text-right font-semibold text-foreground">{ride.fare == null ? '—' : formatMK(ride.fare)}</td>
                        <td className="px-4 py-3 text-right text-muted-foreground">{ride.etaMinutes == null ? '—' : `${ride.etaMinutes}m`}</td>
                        <td className="px-4 py-3 text-right">
                          <details className="relative inline-block text-left">
                            <summary className="admin-icon-button cursor-pointer list-none text-muted-foreground hover:text-foreground">
                              <MoreVertOutlinedIcon sx={{ fontSize: 16 }} />
                            </summary>
                            <div className="absolute right-0 z-20 mt-2 w-36 rounded-md border border-border bg-white dark:bg-slate-950 p-1 shadow-sm">
                              <button
                                type="button"
                                onClick={() => setExpandedRideId((current) => (current === ride.id ? null : ride.id))}
                                className="block w-full rounded-sm px-3 py-2 text-left text-xs text-foreground hover:bg-muted"
                              >
                                {isExpanded ? 'Hide Details' : 'View Details'}
                              </button>
                            </div>
                          </details>
                        </td>
                      </tr>
                      {isExpanded ? (
                        <tr key={`${ride.id}-detail`} className="bg-muted/30">
                          <td className="px-4 py-3 text-xs text-muted-foreground" colSpan={9}>
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-4">
                              <div>
                                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Ride Status</p>
                                <p className="mt-1 text-sm text-foreground">{formatStatus(ride.status)}</p>
                              </div>
                              <div>
                                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Pickup</p>
                                <p className="mt-1 text-sm text-foreground">{ride.pickupLabel || '—'}</p>
                              </div>
                              <div>
                                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Destination</p>
                                <p className="mt-1 text-sm text-foreground">{ride.destinationLabel || '—'}</p>
                              </div>
                              <div>
                                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Distance</p>
                                <p className="mt-1 text-sm text-foreground">{formatDistance(ride.distanceMeters)}</p>
                              </div>
                              <div>
                                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Actual Fare</p>
                                <p className="mt-1 text-sm text-foreground">{ride.actualFare == null ? '—' : formatMK(ride.actualFare)}</p>
                              </div>
                              <div>
                                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Fare Collected</p>
                                <p className="mt-1 text-sm text-foreground">{ride.fareCollected == null ? '—' : formatMK(ride.fareCollected)}</p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </StandardTable>
          </TableSurface>
        )}

        <DataPagination
          page={page}
          totalPages={totalPages}
          canPrev={page > 1}
          canNext={page < totalPages}
          onPrev={() => setPage((current) => Math.max(1, current - 1))}
          onNext={() => setPage((current) => Math.min(totalPages, current + 1))}
        />
      </DataCard>
    </div>
  );
}
