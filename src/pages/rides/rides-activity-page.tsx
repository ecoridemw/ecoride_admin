import { InputControl } from '../../components/form-controls';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined';
// import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import TimeToLeaveOutlinedIcon from '@mui/icons-material/TimeToLeaveOutlined';
import { getLiveRides, type AdminLiveRide } from '../../api';
import {
  DataCard,
  DataCardHeader,
  DataPagination,
  DateInputField,
  MetricCard,
  MetricsGrid,
  PageHeader,
  RowActionsMenu,
  RiderDetailsDialog,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { formatDate, formatMK } from '../../utils/formatters';
import { adminPollingTiers } from '../../utils/admin-query';
import { EcorideSearchIcon } from '@/icons-barrel';
import { useAuth } from '../../context/auth-context';
import { RideDeletionDialog } from '../../components/ride-deletion-dialog';
import { RideCompletionDialog } from '../../components/ride-completion-dialog';
import { hasAdminTier, hasAnyAdminTier } from '../../utils/admin-access';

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

function toIsoFromDatetimeLocal(value: string): string | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

function getInitialDateRange() {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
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

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—';
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} hr` : `${hours} hr ${remainder} min`;
}

function formatMoney(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : formatMK(value);
}

function formatCoordinates(latitude: number | null | undefined, longitude: number | null | undefined): string {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return '—';
  }
  return `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
}

function formatYesNo(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return value ? 'Yes' : 'No';
}

function DetailItem({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className={`mt-1 break-words text-xs text-foreground ${mono ? 'font-mono text-[12px]' : ''}`}>
        {value || '—'}
      </div>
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

function RideDetailsPanel({ ride }: { ride: AdminLiveRide }) {
  return (
    <div className="space-y-5 bg-background/80 p-4">
      <DetailSection title="Identity">
        <DetailItem label="Ride ID" value={ride.id} mono />
        <DetailItem label="Rider ID" value={ride.riderId} mono />
        <DetailItem label="Driver ID" value={ride.driverId ?? '—'} mono />
        <DetailItem label="Vehicle ID" value={ride.vehicleId ?? '—'} mono />
        <DetailItem label="Corporate User ID" value={ride.corporateUserId ?? '—'} mono />
        <DetailItem label="Selection Mode" value={formatRideType(ride.driverSelectionMode)} />
        <DetailItem label="Completion Outcome" value={formatStatus(ride.completionOutcome)} />
      </DetailSection>

      <DetailSection title="Timeline">
        <DetailItem label="Requested" value={formatDate(ride.requestedAt)} />
        <DetailItem label="Scheduled" value={formatDate(ride.scheduledAt)} />
        <DetailItem label="Accepted" value={formatDate(ride.acceptedAt)} />
        <DetailItem label="Driver Arrived" value={formatDate(ride.driverArrivedAt)} />
        <DetailItem label="Pickup Time" value={formatDate(ride.pickupTime)} />
        <DetailItem label="Dropoff Time" value={formatDate(ride.dropoffTime)} />
        <DetailItem label="Created" value={formatDate(ride.createdAt)} />
        <DetailItem label="Updated" value={formatDate(ride.updatedAt)} />
      </DetailSection>

      <DetailSection title="Route">
        {ride.routeSnapshotUrl ? (
          <div className="sm:col-span-2 xl:col-span-3">
            <a
              href={ride.routeSnapshotUrl}
              target="_blank"
              rel="noreferrer"
              referrerPolicy="no-referrer"
              className="block max-w-sm overflow-hidden rounded-md border border-border bg-muted"
              aria-label="Open route snapshot"
            >
              <img
                src={ride.routeSnapshotUrl}
                alt="Ride route snapshot"
                referrerPolicy="no-referrer"
                className="aspect-square w-full object-cover"
                loading="lazy"
              />
            </a>
          </div>
        ) : null}
        <DetailItem label="Pickup Label" value={ride.pickupLabel || '—'} />
        <DetailItem label="Pickup Address" value={ride.pickupAddress || '—'} />
        <DetailItem
          label="Pickup Coordinates"
          value={formatCoordinates(ride.originLatitude, ride.originLongitude)}
          mono
        />
        <DetailItem label="Destination Label" value={ride.destinationLabel || '—'} />
        <DetailItem label="Destination Address" value={ride.destinationAddress || '—'} />
        <DetailItem
          label="Destination Coordinates"
          value={formatCoordinates(ride.destinationLatitude, ride.destinationLongitude)}
          mono
        />
        <DetailItem label="Estimated Distance" value={formatDistance(ride.estimatedDistanceMeters)} />
        <DetailItem label="Actual Distance" value={formatDistance(ride.actualDistanceMeters)} />
        <DetailItem label="Estimated Duration" value={formatDuration(ride.estimatedDurationSeconds)} />
        <DetailItem label="Actual Duration" value={formatDuration(ride.actualDurationSeconds)} />
      </DetailSection>

      <DetailSection title="Payment And Fare">
        <DetailItem label="Payment Type" value={formatRideType(ride.paymentType)} />
        <DetailItem label="Payment Status" value={formatStatus(ride.paymentStatus)} />
        <DetailItem label="Payment ID" value={ride.paymentId ?? '—'} mono />
        <DetailItem label="Payment Method ID" value={ride.paymentMethodId ?? '—'} mono />
        <DetailItem label="Base Fare" value={formatMoney(ride.baseFare)} />
        <DetailItem label="Distance Fare" value={formatMoney(ride.distanceFare)} />
        <DetailItem label="Time Fare" value={formatMoney(ride.timeFare)} />
        <DetailItem label="Original Fare" value={formatMoney(ride.originalFare)} />
        <DetailItem label="Service Fare" value={formatMoney(ride.serviceFare)} />
        <DetailItem label="Actual Fare" value={formatMoney(ride.actualFare)} />
        <DetailItem label="Fare Collected" value={formatMoney(ride.fareCollected)} />
        <DetailItem label="Driver Earnings" value={formatMoney(ride.driverEarnings)} />
        <DetailItem label="Cash Collected" value={formatMoney(ride.actualCashCollected)} />
        <DetailItem label="Change Given" value={formatMoney(ride.changeGiven)} />
        <DetailItem label="Credited To Rider" value={formatMoney(ride.creditedToRider)} />
      </DetailSection>

      <DetailSection title="Adjustments And Exceptions">
        <DetailItem label="Promo Discount" value={formatMoney(ride.promoDiscount)} />
        <DetailItem label="Promotion ID" value={ride.appliedPromotionId ?? '—'} mono />
        <DetailItem label="Referral Balance Used" value={formatMoney(ride.referralBalanceUsed)} />
        <DetailItem label="RideHub Balance Reserved" value={formatMoney(ride.rideHubBalanceReservedAmount)} />
        <DetailItem label="Wallet Reservation" value={formatStatus(ride.walletReservationStatus)} />
        <DetailItem label="Overdriven" value={formatYesNo(ride.isOverDriven)} />
        <DetailItem label="Overdrive Original Fare" value={formatMoney(ride.overdrivenOriginalFare)} />
        <DetailItem label="Overdrive Fare" value={formatMoney(ride.overdrivenFare)} />
        <DetailItem label="Overdrive Extra Distance" value={formatDistance(ride.overdrivenExtraDistanceMeters)} />
        <DetailItem label="Overdrive Detected" value={formatDate(ride.overdrivenDetectedAt)} />
        <DetailItem label="Pending Additional Fare" value={formatMoney(ride.pendingAdditionalFare)} />
        <DetailItem label="Cancelled By" value={formatRideType(ride.cancelledBy)} />
        <DetailItem label="Cancellation Code" value={formatRideType(ride.cancellationReasonCode)} />
        <DetailItem label="Cancellation Reason" value={ride.cancellationReason ?? '—'} />
      </DetailSection>
    </div>
  );
}

export default function RidesActivityPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canDeleteRides = hasAdminTier(user, 'super_admin');
  const canCompleteRides = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const [searchParams] = useSearchParams();
  const scope = searchParams.get('scope') || 'normal'; // normal or corporate
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [status, setStatus] = useState<RideStatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('search') ?? '');
  const [dateRange, setDateRange] = useState(getInitialDateRange);
  const [expandedRideId, setExpandedRideId] = useState<string | null>(null);
  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const [ridePendingDeletion, setRidePendingDeletion] = useState<AdminLiveRide | null>(null);
  const [ridePendingCompletion, setRidePendingCompletion] = useState<AdminLiveRide | null>(null);
  const [deletionNotice, setDeletionNotice] = useState('');
  const statusMenu = useDropdownMenu();

  const fromUtc = useMemo(() => toIsoFromDatetimeLocal(dateRange.start), [dateRange.start]);
  const toUtc = useMemo(() => toIsoFromDatetimeLocal(dateRange.end), [dateRange.end]);

  const query = useQuery({
    queryKey: ['adminRidesActivity', page, pageSize, status, fromUtc, toUtc, scope],
    queryFn: () =>
      getLiveRides({
        page,
        pageSize,
        status: status === 'all' ? undefined : status,
        fromUtc,
        toUtc,
        liveOnly: false,
        scope: scope === 'corporate' ? 'corporate' : 'normal',
      }),
    refetchInterval: adminPollingTiers.standard,
  });

  const allFetchedRides = query.data?.rides ?? [];
  const rides = allFetchedRides;

  const totalCount = query.data?.totalCount ?? rides.length;
  const totalPages = query.data?.totalPages ?? (Math.ceil(totalCount / pageSize) || 1);
  const totalSpend = useMemo(() => rides.reduce((sum, ride) => sum + (ride.fare ?? 0), 0), [rides]);
  const inProgressCount = useMemo(
    () => rides.filter((ride) => ride.status?.toLowerCase() === 'in_progress').length,
    [rides],
  );
  const completedCount = useMemo(
    () => rides.filter((ride) => ride.status?.toLowerCase() === 'completed').length,
    [rides],
  );
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();

  const displayedRides = useMemo(() => {
    if (!normalizedSearchTerm) return rides;
    return rides.filter((ride) => {
      const riderName = (ride.riderName ?? '').toLowerCase();
      const driverName = (ride.driverName ?? '').toLowerCase();
      const rideId = (ride.id ?? '').toLowerCase();
      const paymentId = (ride.paymentId ?? '').toLowerCase();
      const pickup = (ride.pickupLabel ?? '').toLowerCase();
      const destination = (ride.destinationLabel ?? '').toLowerCase();
      return (
        riderName.includes(normalizedSearchTerm) ||
        driverName.includes(normalizedSearchTerm) ||
        rideId.includes(normalizedSearchTerm) ||
        paymentId.includes(normalizedSearchTerm) ||
        pickup.includes(normalizedSearchTerm) ||
        destination.includes(normalizedSearchTerm)
      );
    });
  }, [normalizedSearchTerm, rides]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={scope === 'corporate' ? 'Corporate Rides' : 'Normal & Fast Rides'}
        subtitle={`Monitoring window: ${formatDate(dateRange.start)} - ${formatDate(dateRange.end)}`}
      />

      {deletionNotice ? (
        <div
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800"
          role="status"
        >
          {deletionNotice}
        </div>
      ) : null}

      <MetricsGrid>
        <MetricCard
          icon={<RouteOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Total Rides"
          value={totalCount.toLocaleString()}
          note="across all pages matching filters"
        />
        <MetricCard
          icon={<PaidOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Total Spend"
          value={formatMK(totalSpend)}
          note="fare total for loaded rides"
        />
        <MetricCard
          icon={<TimeToLeaveOutlinedIcon sx={{ fontSize: 16 }} />}
          label="In Progress"
          value={inProgressCount.toLocaleString()}
          note="ongoing rides in current batch"
        />
        <MetricCard
          icon={<TaskAltOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Completed"
          value={completedCount.toLocaleString()}
          note="completed rides in current batch"
        />
      </MetricsGrid>

      <DataCard>
        <DataCardHeader>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[180px_minmax(0,2fr)_minmax(0,0.5fr)_minmax(0,0.5fr)_auto] lg:items-end">
            <SelectorMenu
              menuRef={statusMenu.menuRef}
              isOpen={statusMenu.isOpen}
              selectedLabel={statusOptions.find((option) => option.value === status)?.label ?? 'All statuses'}
              options={statusOptions}
              onToggle={statusMenu.toggleMenu}
              onSelect={(value) => {
                setStatus(value as RideStatusFilter);
                setPage(1);
                setExpandedRideId(null);
                statusMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />

            <div className="relative">
              {/* <SearchOutlinedIcon sx={{ fontSize: 16 }} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /> */}
              <InputControl
                type="text"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setPage(1);
                  setExpandedRideId(null);
                }}
                placeholder="Search rider or driver"
                className="input-corporate rounded-full"
                style={{ paddingLeft: '2.6rem' }}
              />
              <EcorideSearchIcon
                sx={{ fontSize: 16 }}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
            </div>

            <DateInputField
              label="From date and time"
              type="datetime-local"
              value={dateRange.start}
              onChange={(value) => {
                setDateRange((current) => ({ ...current, start: value }));
                setPage(1);
                setExpandedRideId(null);
              }}
              max={dateRange.end || undefined}
              labelClassName="sr-only"
              inputClassName="h-9 px-3"
            />

            <DateInputField
              label="To date and time"
              type="datetime-local"
              value={dateRange.end}
              onChange={(value) => {
                setDateRange((current) => ({ ...current, end: value }));
                setPage(1);
                setExpandedRideId(null);
              }}
              min={dateRange.start || undefined}
              labelClassName="sr-only"
              inputClassName="h-9 px-3"
            />

            <button
              type="button"
              onClick={() => {
                setStatus('completed');
                setSearchTerm('');
                setDateRange(getInitialDateRange());
                setPage(1);
                setExpandedRideId(null);
              }}
              className="h-9 rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground hover:bg-muted"
            >
              Reset
            </button>
          </div>
        </DataCardHeader>

        {query.isLoading ? (
          <div className="p-6 text-xs text-muted-foreground">Loading rides activity...</div>
        ) : query.isError ? (
          <div className="p-6 text-xs text-red-600">Failed to load rides activity.</div>
        ) : displayedRides.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
            No ride activity found for this filter set.
          </div>
        ) : (
          <TableSurface id="table-rides-activity-log">
            <StandardTable>
              <StandardTableHead>
                <tr>
                  <StandardHeadCell className="w-[150px]">Rider</StandardHeadCell>
                  <StandardHeadCell className="w-[150px]">Driver</StandardHeadCell>
                  <StandardHeadCell className="w-[160px]">Status</StandardHeadCell>
                  <StandardHeadCell className="w-[160px]">Ordered At</StandardHeadCell>
                  <StandardHeadCell className="w-[160px]">Accepted At</StandardHeadCell>
                  <StandardHeadCell className="w-[120px]">Ride Type</StandardHeadCell>
                  <StandardHeadCell className="w-[120px]">Fare</StandardHeadCell>
                  <StandardHeadCell className="w-[100px]">Distance</StandardHeadCell>
                  <StandardHeadCell className="w-[90px]">ETA</StandardHeadCell>
                  <StandardHeadCell className="sticky-actions-head w-[90px] text-right">Actions</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {displayedRides.map((ride) => {
                  const isExpanded = expandedRideId === ride.id;
                  const canCompleteRide =
                    canCompleteRides &&
                    Boolean(ride.driverId) &&
                    ['in_progress', 'awaiting_payment', 'awaiting_additional_payment'].includes(
                      ride.status.toLowerCase(),
                    );
                  const displayedStatus =
                    ride.completionOutcome === 'ended_early' ? 'Ended Early' : formatStatus(ride.status);

                  return (
                    <Fragment key={ride.id}>
                      <tr
                        className="cursor-pointer hover:bg-muted/40 text-xs"
                        onClick={() => setExpandedRideId((current) => (current === ride.id ? null : ride.id))}
                      >
                        <td className="px-4 py-2 text-foreground">
                          <button
                            type="button"
                            className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedRiderId(ride.riderId);
                            }}
                          >
                            {ride.riderName || 'Unknown rider'}
                          </button>
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {ride.driverId && ride.driverName ? (
                            <Link
                              to={`/drivers/${ride.driverId}`}
                              className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                              onClick={(event) => event.stopPropagation()}
                            >
                              {ride.driverName}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <span className={statusPill(ride.status)}>{displayedStatus}</span>
                        </td>
                        <td className="px-4 py-2 text-xs font-mono text-muted-foreground">
                          {formatDate(ride.requestedAt)}
                        </td>
                        <td className="px-4 py-2 text-xs font-mono text-muted-foreground">
                          {formatDate(ride.acceptedAt)}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">{formatRideType(ride.rideType)}</td>
                        <td className="px-4 py-2 font-semibold text-foreground">
                          {ride.fare == null ? '—' : formatMK(ride.fare)}
                        </td>
                        <td className="px-4 py-2 text-foreground">
                          {ride.actualDistanceMeters == null
                            ? formatDistance(ride.estimatedDistanceMeters)
                            : formatDistance(ride.actualDistanceMeters)}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {ride.etaMinutes == null ? '—' : `${ride.etaMinutes}m`}
                        </td>
                        <td className="sticky-actions-cell px-4 py-2 text-right">
                          <RowActionsMenu
                            items={[
                              {
                                label: isExpanded ? 'Hide Details' : 'View Details',
                                onSelect: () => setExpandedRideId((current) => (current === ride.id ? null : ride.id)),
                              },
                              ...(canCompleteRide
                                ? [
                                    {
                                      label: 'Complete ride',
                                      onSelect: () => {
                                        setDeletionNotice('');
                                        setRidePendingCompletion(ride);
                                      },
                                    },
                                  ]
                                : []),
                              ...(canDeleteRides
                                ? [
                                    {
                                      label: 'Delete ride',
                                      tone: 'danger' as const,
                                      onSelect: () => {
                                        setDeletionNotice('');
                                        setRidePendingDeletion(ride);
                                      },
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        </td>
                      </tr>
                      {isExpanded ? (
                        <tr key={`${ride.id}-detail`} className="bg-muted/30">
                          <td className="p-0 text-xs text-muted-foreground" colSpan={10}>
                            <RideDetailsPanel ride={ride} />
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
          onPrev={() => {
            setPage((current) => Math.max(1, current - 1));
            setExpandedRideId(null);
          }}
          onNext={() => {
            setPage((current) => Math.min(totalPages, current + 1));
            setExpandedRideId(null);
          }}
          pageSize={pageSize}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
            setExpandedRideId(null);
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          totalCount={totalCount}
        />
      </DataCard>

      {ridePendingDeletion ? (
        <RideDeletionDialog
          ride={ridePendingDeletion}
          onClose={() => setRidePendingDeletion(null)}
          onDeleted={(driverReleased) => {
            setRidePendingDeletion(null);
            setExpandedRideId(null);
            setDeletionNotice(
              driverReleased
                ? 'Ride deleted. The driver was also returned from On Trip to Online.'
                : 'Ride and all linked records were permanently deleted.',
            );
            void queryClient.invalidateQueries({ queryKey: ['adminRidesActivity'] });
            void queryClient.invalidateQueries({ queryKey: ['adminDashboard'] });
            void queryClient.invalidateQueries({ queryKey: ['adminLiveRides'] });
          }}
        />
      ) : null}
      {ridePendingCompletion ? (
        <RideCompletionDialog
          ride={ridePendingCompletion}
          onClose={() => setRidePendingCompletion(null)}
          onCompleted={(response) => {
            setRidePendingCompletion(null);
            setExpandedRideId(null);
            const debtNotice =
              response.resultingDebt > 0 ? ` Rider RideHub debt is now ${formatMK(response.resultingDebt)}.` : '';
            setDeletionNotice(`Ride completed successfully.${debtNotice}`);
            void queryClient.invalidateQueries({ queryKey: ['adminRidesActivity'] });
          }}
        />
      ) : null}
      {selectedRiderId ? (
        <RiderDetailsDialog riderId={selectedRiderId} onClose={() => setSelectedRiderId(null)} />
      ) : null}
    </div>
  );
}
