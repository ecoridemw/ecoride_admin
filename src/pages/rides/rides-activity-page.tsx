import { CoordinateLink } from '../../components/coordinate-link';
import {
  DetailSection,
  RideFareEvidence,
  getPaymentTypeLabel,
} from '../../components/ride-fare-evidence';
import { RideFunnelSection } from '../../components/ride-funnel-section';
import { ScrollableTabNav } from '../../components/scrollable-tab-nav';
import { getRideFare } from '../../utils/ride-fare';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
} from '../../components/shared-classes-2';
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from '../../components/admin-period-selector';
import { AdminUserDetailsDialog } from '../../components/admin-user-details-dialog';
import { RideAuditTimeline } from '../../components/ride-audit-timeline';
import {
  PaymentInvestigationPanel,
  type PaymentInvestigationSelection,
} from '../../components/payment-investigation-panel';
import {
  RideReassignmentDialog,
  canReassignRide,
} from '../../components/ride-reassignment-dialog';
import {
  TABLE_STYLE_ROW_ACTIONS,
  type RowActionItem,
} from '@/components/row-actions-menu';
import { ActualDropoffDetails } from '../../components/actual-dropoff-details';
import { DetailItem } from '../../components/detail-item';
import { RouteSnapshotImage } from '../../components/route-snapshot-image';
import { AdminRideBookingDialog } from '../../components/admin-ride-booking-dialog';
import { PendingRideBookingDialog } from '../../components/pending-ride-booking-dialog';
import { PendingRideBookingsSection } from '../../components/pending-ride-bookings-section';
import { getPendingBookings } from '../../admin-bookings-api';
import { InputControl } from '../../components/form-controls';
import {
  RIDE_LIVE_STATUSES,
  RideLiveDistanceDelta,
  RideLiveStatusCell,
} from '../../components/ride-live-status-cell';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { setSelectedRiderId } from '../../utils/common-functions';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined';
// import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import TimeToLeaveOutlinedIcon from '@mui/icons-material/TimeToLeaveOutlined';
import PercentOutlinedIcon from '@mui/icons-material/PercentOutlined';
import {
  CartesianGrid,
  Line,
  Legend,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  createAdminRideTrackingLink,
  getAdminRideLiveLocations,
  getAdminRideSpeedLog,
  getRideActivity,
  getRideFunnel,
  getRidePaymentStatus,
  type GetRideActivityQuery,
  type AdminEstimateActivity,
  type AdminLiveRide,
  type AdminRideSpeedLog,
  type AdminRideSpeedLogPoint,
} from '../../api';
import { openExternalTrackingLink } from '../../utils/external-tracking-link';
import {
  ClickableSelectorTab,
  DataCard,
  DataCardHeader,
  DataPagination,
  MetricCard,
  MetricsGrid,
  MetricsGridFive,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  RiderDetailsDialog,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import type { StandardTableSort } from '../../components/data-page-primitives';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import {
  formatDate,
  formatMK,
  formatMoney,
  formatRideType,
  formatDuration,
  formatDistance,
  formatYesNo,
  formatSpeed,
} from '../../utils/formatters';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../../utils/admin-query';
import { EcorideSearchIcon } from '@/icons-barrel';
import { useAuth } from '../../context/auth-context';
import { RideDeletionDialog } from '../../components/ride-deletion-dialog';
import { RideCompletionDialog } from '../../components/ride-completion-dialog';
import {
  RideCashCorrectionDialog,
  canCorrectCashOvercharge,
} from '../../components/ride-cash-correction-dialog';
import {
  RideCancellationDialog,
  canCancelRide,
} from '../../components/ride-cancellation-dialog';
import {
  RideCancellationRatingDialog,
  canChargeCancellationRating,
} from '../../components/ride-cancellation-rating-dialog';
import { hasAdminTier, hasAnyAdminTier } from '../../utils/admin-access';

type RideStatusFilter =
  | 'all'
  | 'estimated'
  | 'requested'
  | 'scheduled'
  | 'matching'
  | 'accepted'
  | 'driver_arriving'
  | 'driver_arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

type PaymentMethodFilter = NonNullable<GetRideActivityQuery['paymentMethod']>;
type CityAddressFilter = NonNullable<GetRideActivityQuery['cityAddress']>;

const paymentMethodOptions: Array<{
  value: PaymentMethodFilter;
  label: string;
}> = [
  { value: 'all', label: 'All payment methods' },
  { value: 'cash', label: 'Cash' },
  { value: 'cash_wallet', label: 'Cash + Wallet' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'mobile_money', label: 'Mobile Money' },
  { value: 'corporate', label: 'Corporate' },
];

const cityAddressOptions: Array<{
  value: CityAddressFilter;
  label: string;
}> = [
  { value: 'pickup', label: 'City in pickup' },
  {
    value: 'destination',
    label: 'City in destination / drop-off',
  },
  { value: 'either', label: 'City in either address' },
];

const cityOptions = [
  { value: '', label: 'All cities' },
  ...[
    {
      region: 'Northern Region',
      cities: [
        'Chitipa',
        'Chilumba',
        'Ekwendeni',
        'Karonga',
        'Likoma',
        'Livingstonia',
        'Mzimba',
        'Mzuzu',
        'Nkhata Bay',
        'Rumphi',
        'Chintheche',
        'Embangweni',
      ],
    },
    {
      region: 'Central Region',
      cities: [
        'Aaron',
        'Chipoka',
        'Dedza',
        'Dowa',
        'Kasungu',
        'Lilongwe',
        'Mchinji',
        'Mponela',
        'Mua',
        'Namitete',
        'Madisi',
        'Nkhotakota',
        'Nkhoma',
        'Ntcheu',
        'Ntchisi',
        'Salima',
      ],
    },
    {
      region: 'Southern Region',
      cities: [
        'Balaka',
        'Bangula',
        'Blantyre',
        'Chikwawa',
        'Chiradzulu',
        'Chiwembe',
        'Domasi',
        'Limbe',
        'Liwonde',
        'Luchenza',
        'Machinga',
        'Malosa',
        'Mangochi',
        'Marka',
        'Monkey Bay',
        'Mulanje',
        'Neno',
        'Ntaja',
        'Nkaya',
        'Nsanje',
        'Phalombe',
        'Thyolo',
        'Zalewa',
        'Zomba',
      ],
    },
  ].flatMap(({ region, cities }) =>
    cities.map((city) => ({
      value: city,
      label: city,
      description: region,
    })),
  ),
];

const statusOptions: Array<{
  value: RideStatusFilter;
  label: string;
}> = [
  { value: 'all', label: 'All statuses' },
  { value: 'estimated', label: 'Estimated' },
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
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getCompletionOutcome(ride: AdminLiveRide): string | null {
  const status = ride.status.toLowerCase();
  const outcome = ride.completionOutcome?.toLowerCase();
  if (status === 'completed') return outcome || 'completed';
  if (
    outcome === 'ended_early' &&
    ['awaiting_payment', 'awaiting_additional_payment'].includes(status)
  ) {
    return outcome;
  }
  return null;
}

function statusPill(status: string | null | undefined) {
  const value = (status ?? '').toLowerCase();
  if (value === 'completed') return 'badge badge-deep-green';
  if (value === 'scheduled') return 'badge badge-green';
  if (value === 'cancelled' || value === 'expired') return 'badge badge-red';
  if (value === 'estimated') return 'badge badge-blue';
  if (value === 'in_progress') return 'badge badge-deep-blue';
  if (value === 'driver_arriving' || value === 'driver_arrived')
    return 'badge badge-deep-blue';
  if (value === 'requested' || value === 'matching')
    return 'badge badge-yellow';
  if (value === 'accepted') return 'badge badge-deep-yellow';
  return 'badge badge-gray';
}

/** Live telemetry older than this is stale (7Nov26 live telemetry contract §1). */
const LIVE_TELEMETRY_STALE_MS = 120_000;

/** Time since pickup for an in-progress ride, refreshed every 30 seconds, with the live ETA when fresh. */
function LiveElapsedDuration({
  pickupTime,
  etaSeconds = null,
  etaUpdatedAt = null,
}: {
  pickupTime: string;
  etaSeconds?: number | null;
  etaUpdatedAt?: string | null;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const pickedUpAt = Date.parse(pickupTime);
  if (!Number.isFinite(pickedUpAt)) return <>—</>;
  const etaAt = etaUpdatedAt ? Date.parse(etaUpdatedAt) : NaN;
  const showEta =
    etaSeconds != null &&
    Number.isFinite(etaSeconds) &&
    Number.isFinite(etaAt) &&
    now - etaAt <= LIVE_TELEMETRY_STALE_MS;
  return (
    <span className="inline-flex items-center gap-2">
      {formatDuration(Math.max(0, (now - pickedUpAt) / 1000))}
      {showEta ? ` / ETA ${formatDuration(etaSeconds)}` : ''}
      {/* Same pill as the Accepted status: the theme's orange status tone. */}
      <span className={statusPill('accepted')}>Live</span>
    </span>
  );
}

/**
 * True when two consecutive speed-log points are a tracking gap. Small buckets (25 m minimum)
 * at speed and 1 Hz sampling legitimately skip single buckets (80 km/h ≈ 22 m/s), so only a step
 * wider than max(2 × bucketMeters, 300 m) counts as a gap.
 */
function isSpeedLogGap(
  previousMeters: number,
  nextMeters: number,
  bucketMeters: number,
): boolean {
  return nextMeters - previousMeters > Math.max(2 * bucketMeters, 300);
}

/** Ticks fixed every 0.25 km from 0 to the axis maximum, independent of `bucketMeters`. */
function speedLogTicks(axisMaxKm: number): number[] {
  const count = Math.max(1, Math.ceil(axisMaxKm / 0.25));
  return Array.from({ length: count + 1 }, (_, index) => index * 0.25);
}

/**
 * Visible width of the rides table's horizontal scroll surface (`TableSurface`),
 * so a chart inside an expanded row fits the viewport instead of the wider table.
 * Same ResizeObserver pattern as `driver-document-crop-dialog.tsx`.
 */
function useTableSurfaceWidth() {
  const [surface, setSurface] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  // Ignore the null call React makes when the ref callback changes between renders.
  const attach = (element: HTMLElement | null) => {
    if (!element) return;
    const next = element.closest<HTMLElement>('.admin-table-surface');
    if (next !== surface) setSurface(next);
  };
  useEffect(() => {
    if (!surface) return undefined;
    const update = () => setWidth(surface.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [surface]);
  return { attach, width: surface ? width : null };
}

/** Statuses whose speed log is still being recorded: acceptance → drop-off (contract §2.6). */
const SPEED_LOG_LIVE_STATUSES = new Set([
  'awaiting_rider_payment',
  'accepted',
  'driver_en_route',
  'driver_arriving',
  'driver_arrived',
  'in_progress',
]);

type SpeedLogView = 'trip' | 'assignment';

type SpeedLogDatum = {
  km: number;
  approachKmh?: number | null;
  tripKmh?: number | null;
};

/**
 * Plots one phase from `offsetMeters`, inserting a null at each tracking gap so the line
 * breaks there (connectNulls={false}) instead of bridging it.
 */
function speedLogSeries(
  points: AdminRideSpeedLogPoint[],
  bucketMeters: number,
  offsetMeters: number,
  key: 'approachKmh' | 'tripKmh',
): SpeedLogDatum[] {
  const data: SpeedLogDatum[] = [];
  points.forEach((point, index) => {
    const previous = points[index - 1];
    if (
      previous &&
      isSpeedLogGap(previous.distanceMeters, point.distanceMeters, bucketMeters)
    )
      data.push({
        km: (offsetMeters + previous.distanceMeters + bucketMeters / 2) / 1000,
        [key]: null,
      });
    data.push({
      km: (offsetMeters + point.distanceMeters) / 1000,
      [key]: point.avgSpeedKmh,
    });
  });
  return data;
}

/** Max, Min and sample-weighted Average over the visible phases. */
function combinedSpeedStats(
  phases: Array<AdminRideSpeedLog['stats'] | undefined>,
) {
  const present = phases.filter(
    (stats): stats is AdminRideSpeedLog['stats'] =>
      !!stats && stats.sampleCount > 0,
  );
  const max = present
    .map((stats) => stats.maxSpeedKmh)
    .filter((value): value is number => value != null);
  const min = present
    .map((stats) => stats.minSpeedKmh)
    .filter((value): value is number => value != null);
  const samples = present.reduce((sum, stats) => sum + stats.sampleCount, 0);
  const weighted = present.reduce(
    (sum, stats) => sum + (stats.averageSpeedKmh ?? 0) * stats.sampleCount,
    0,
  );
  return {
    maxSpeedKmh: max.length ? Math.max(...max) : null,
    minSpeedKmh: min.length ? Math.min(...min) : null,
    averageSpeedKmh: samples
      ? Math.round((weighted / samples) * 10) / 10
      : null,
  };
}

/**
 * Speed log (7Nov26 live telemetry contract §2.3, §2.6): `bucketMeters` bucket averages against
 * distance, acceptance → pickup in green and pickup → drop-off in red, with Max, Min and Average
 * speed for the visible phases. Polls with the live cadence from acceptance until the ride ends.
 * Outside the dedicated view it renders only for live rides or when the API returns points.
 */
export function RideSpeedLog({
  ride,
  alwaysShow = false,
}: {
  ride: AdminLiveRide;
  alwaysShow?: boolean;
}) {
  const isLiveTrip = SPEED_LOG_LIVE_STATUSES.has(ride.status.toLowerCase());
  const surface = useTableSurfaceWidth();
  const [view, setView] = useState<SpeedLogView>('assignment');
  const query = useQuery({
    queryKey: adminQueryKeys.rideActivity.speedLog(ride.id),
    queryFn: ({ signal }) => getAdminRideSpeedLog(ride.id, signal),
    refetchInterval: isLiveTrip ? adminPollingTiers.realtime : false,
    refetchIntervalInBackground: false,
    staleTime: adminPollingTiers.realtime,
    retry: shouldRetryAdminQuery,
    placeholderData: (previous) => previous,
  });
  const log = query.data?.rideId === ride.id ? query.data : undefined;
  const tripPoints = log?.points ?? [];
  const approach = log?.approach?.points.length ? log.approach : undefined;
  // Acceptance → drop-off needs an approach; otherwise only the trip exists.
  const activeView: SpeedLogView = approach ? view : 'trip';
  const showApproach = activeView === 'assignment' && !!approach;
  const approachOffset = showApproach ? approach.distanceMeters : 0;
  const hasPoints = tripPoints.length > 0 || showApproach;
  if (!alwaysShow && !isLiveTrip && !hasPoints && !approach) return null;

  const tripAxisMeters =
    tripPoints.length || !showApproach
      ? (log?.axisMaxMeters ?? ride.estimatedDistanceMeters ?? 0)
      : 0;
  const axisMaxKm = Math.max(0.25, (approachOffset + tripAxisMeters) / 1000);
  const bucketMeters = log?.bucketMeters ?? 100;
  const data: SpeedLogDatum[] = [
    ...(showApproach
      ? speedLogSeries(approach.points, approach.bucketMeters, 0, 'approachKmh')
      : []),
    ...speedLogSeries(tripPoints, bucketMeters, approachOffset, 'tripKmh'),
  ];
  const stats = showApproach
    ? combinedSpeedStats([approach.stats, log?.stats])
    : log?.stats;
  const isLive = log?.isLive ?? isLiveTrip;
  const pointCount =
    tripPoints.length + (showApproach ? approach.points.length : 0);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm max-sm:text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">
          Speed Log
          {isLive ? <span className={statusPill('accepted')}>Live</span> : null}
        </p>
        <ClickableSelectorTab
          ariaLabel="Speed log range"
          items={[
            {
              value: 'trip',
              label: 'Pickup → drop-off',
            },
            {
              value: 'assignment',
              label: 'Acceptance → drop-off',
              disabled: !approach,
            },
          ]}
          activeValue={activeView}
          onChange={setView}
        />
      </div>
      {query.isPending ? (
        <p
          role="status"
          className="text-xs text-muted-foreground"
        >
          Loading speed log…
        </p>
      ) : query.isError && !log ? (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          Could not load the speed log.{' '}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void query.refetch()}
          >
            Retry
          </button>
        </p>
      ) : !hasPoints ? (
        <p
          role="status"
          className="text-xs text-muted-foreground"
        >
          {isLive
            ? 'No speed samples yet'
            : 'No speed log is available for this ride.'}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <DetailItem
              label="Max Speed"
              value={formatSpeed(stats?.maxSpeedKmh)}
            />
            <DetailItem
              label="Min Speed"
              value={formatSpeed(stats?.minSpeedKmh)}
            />
            <DetailItem
              label="Average Speed"
              value={formatSpeed(stats?.averageSpeedKmh)}
            />
            {log?.coverageHealthy === false ? (
              <DetailItem
                label="Coverage"
                value="Partial tracking"
              />
            ) : null}
          </div>
          <div
            ref={surface.attach}
            className="sticky left-4 h-72 w-full rounded-md border border-border pt-5 pr-5 max-w-[1440px] max-sm:!rounded-none max-sm:border-0 max-sm:pr-0"
            style={
              surface.width
                ? {
                    width: Math.max(240, surface.width - 32),
                  }
                : undefined
            }
            role="img"
            aria-label={`Speed log: average speed in km/h for each ${bucketMeters} m, ${showApproach ? 'acceptance to pickup in green, then pickup to drop-off in red' : 'pickup to drop-off'}, ${pointCount} points, up to ${axisMaxKm.toFixed(1)} km.`}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <LineChart
                data={data}
                margin={{
                  top: 12,
                  right: 12,
                  bottom: 8,
                  left: 4,
                }}
                accessibilityLayer
              >
                <CartesianGrid
                  stroke="var(--admin-chart-grid)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="km"
                  type="number"
                  domain={[0, axisMaxKm]}
                  ticks={speedLogTicks(axisMaxKm)}
                  interval="preserveStartEnd"
                  minTickGap={16}
                  tickFormatter={(value: number) => value.toFixed(2)}
                  unit=" km"
                  tickLine={false}
                  axisLine={false}
                  tick={{
                    fill: 'hsl(var(--muted-foreground))',
                    fontSize: 11,
                  }}
                />
                <YAxis
                  unit=" km/h"
                  tickLine={false}
                  axisLine={false}
                  tick={{
                    fill: 'hsl(var(--muted-foreground))',
                    fontSize: 11,
                  }}
                  width={70}
                  domain={[0, 'auto']}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    const entry = payload?.[0]?.payload as
                      SpeedLogDatum | undefined;
                    const kmh = entry?.approachKmh ?? entry?.tripKmh;
                    if (!active || !entry || kmh == null) return null;
                    return (
                      <div className="rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground">
                        {`${entry.km.toFixed(1)} km · ${kmh.toFixed(1)} km/h`}
                      </div>
                    );
                  }}
                />
                {showApproach ? <Legend /> : null}
                {showApproach ? (
                  <Line
                    type="linear"
                    dataKey="approachKmh"
                    name="Acceptance → pickup"
                    stroke="var(--chart-primary)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                ) : null}
                <Line
                  type="linear"
                  dataKey="tripKmh"
                  name="Pickup → drop-off"
                  stroke="hsl(var(--destructive))"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  );
}

function estimateTimingLabel(isScheduled: boolean | null | undefined) {
  return isScheduled == null
    ? 'Not recorded'
    : isScheduled
      ? 'For Later'
      : 'For Now';
}

function EstimateStatusBadges({
  estimate,
}: {
  estimate: AdminEstimateActivity;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className={statusPill('estimated')}>Estimated</span>
      {estimate.fareAudit?.isScheduled === true && (
        <span className={statusPill('scheduled')}>Schedule</span>
      )}
    </div>
  );
}

function resolvedDriver(ride: AdminLiveRide) {
  return {
    id: ride.driverId ?? ride.lastAssignedDriverId,
    name: ride.driverName ?? ride.lastAssignedDriverName,
    isPrevious: !ride.driverId && Boolean(ride.lastAssignedDriverId),
  };
}

function DispatchQueue({ ride }: { ride: AdminLiveRide }) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm max-sm:text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">
          Dispatch Queue
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Drivers who received this ride request, in offer order.
        </p>
      </div>
      {ride.dispatchOffers?.length ? (
        <ResponsiveDataSurface
          mobile={ride.dispatchOffers.map((offer) => (
            <div
              key={offer.offerId}
              className="admin-mobile-data-card"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="admin-text-body font-medium">
                    {offer.driverId && offer.driverName ? (
                      <Link
                        to={`/drivers/${offer.driverId}`}
                        className="admin-touch-target inline-flex items-center text-blue-600 underline decoration-blue-400 underline-offset-2"
                      >
                        {offer.driverName}
                      </Link>
                    ) : (
                      offer.driverName || offer.driverUserId
                    )}
                  </p>
                  <p className="admin-text-caption">
                    Round {offer.dispatchRound ?? 1} ·{' '}
                    {offer.dispatchTier === 'secondary_offline'
                      ? 'Secondary'
                      : 'Primary'}
                  </p>
                </div>
                <span className={statusPill(offer.outcome)}>
                  {formatStatus(offer.outcome)}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-2">
                <div>
                  <p className="admin-mobile-stat-label">Offered</p>
                  <p className="admin-mobile-stat-value font-mono">
                    {formatDate(offer.offeredAt)}
                  </p>
                </div>
                <div>
                  <p className="admin-mobile-stat-label">Driver State</p>
                  <p className="admin-mobile-stat-value">
                    {formatStatus(offer.driverStatusAtOffer)}
                  </p>
                </div>
                <div>
                  <p className="admin-mobile-stat-label">Distance</p>
                  <p className="admin-mobile-stat-value">
                    {formatDistance(offer.pickupDistanceMeters)}
                  </p>
                </div>
                <div>
                  <p className="admin-mobile-stat-label">ETA</p>
                  <p className="admin-mobile-stat-value">
                    {formatDuration(offer.etaSeconds)}
                  </p>
                </div>
              </div>
            </div>
          ))}
          desktop={
            <TableSurface>
              <StandardTable className="w-full min-w-[720px] table-fixed text-xs">
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell className="w-[64px]">
                      Round
                    </StandardHeadCell>
                    <StandardHeadCell className="w-[120px]">
                      Driver
                    </StandardHeadCell>
                    <StandardHeadCell className="w-[84px]">
                      Tier
                    </StandardHeadCell>
                    <StandardHeadCell className="w-[132px]">
                      Offered
                    </StandardHeadCell>
                    <StandardHeadCell className="w-[72px]">
                      Outcome
                    </StandardHeadCell>
                    <StandardHeadCell className="w-[72px]">
                      Distance
                    </StandardHeadCell>
                    <StandardHeadCell className="w-[72px]">
                      ETA
                    </StandardHeadCell>
                    <StandardHeadCell className="w-[72px]">
                      Driver State
                    </StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {ride.dispatchOffers.map((offer) => (
                    <tr key={offer.offerId}>
                      <td className="px-4 py-2">{offer.dispatchRound ?? 1}</td>
                      <td className="px-4 py-2 text-foreground">
                        {offer.driverId && offer.driverName ? (
                          <Link
                            to={`/drivers/${offer.driverId}`}
                            className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                          >
                            {offer.driverName}
                          </Link>
                        ) : (
                          offer.driverName || offer.driverUserId
                        )}
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {offer.dispatchTier === 'secondary_offline'
                          ? 'Secondary'
                          : 'Primary'}
                      </td>
                      <td
                        data-sort-type="date"
                        data-sort-value={offer.offeredAt ?? ''}
                        className="px-4 py-2 font-mono text-muted-foreground"
                      >
                        {formatDate(offer.offeredAt)}
                      </td>
                      <td className="px-4 py-2">
                        <span className={statusPill(offer.outcome)}>
                          {formatStatus(offer.outcome)}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {formatDistance(offer.pickupDistanceMeters)}
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {formatDuration(offer.etaSeconds)}
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {formatStatus(offer.driverStatusAtOffer)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
      ) : (
        <div className="rounded-md border border-dashed border-border max-sm:!rounded-none max-sm:border-0 p-4 text-xs text-muted-foreground">
          No dispatch offers were recorded for this ride.
        </div>
      )}
    </div>
  );
}

function RideDetailsPanel({
  ride,
  logOnly = false,
  speedLogOnly = false,
}: {
  ride: AdminLiveRide;
  logOnly?: boolean;
  speedLogOnly?: boolean;
}) {
  const [adminId, setAdminId] = useState<string>();
  const isMobileMoney = ride.paymentType.toLowerCase() === 'mobile_money';
  const paymentQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.rideActivity.all,
      'payment',
      ride.id,
      ride.paymentId,
    ],
    queryFn: ({ signal }) => getRidePaymentStatus(ride.paymentId!, signal),
    enabled:
      !logOnly && !speedLogOnly && isMobileMoney && Boolean(ride.paymentId),
    staleTime: adminPollingTiers.realtime,
    refetchInterval: (query) =>
      query.state.data?.status.toLowerCase() === 'completed'
        ? false
        : adminPollingTiers.realtime,
  });
  const isLiveTrip = ride.status.toLowerCase() === 'in_progress';
  // Same endpoint and cadence as the table's live status poll (contract §1 fields).
  const liveQuery = useQuery({
    queryKey: adminQueryKeys.rideActivity.liveLocations([ride.id]),
    queryFn: ({ signal }) => getAdminRideLiveLocations([ride.id], signal),
    enabled: !logOnly && !speedLogOnly && isLiveTrip,
    refetchInterval: adminPollingTiers.realtime,
    refetchIntervalInBackground: false,
    staleTime: adminPollingTiers.realtime,
    retry: false,
    placeholderData: (previous) => previous,
  });
  const live = isLiveTrip
    ? liveQuery.data?.find((row) => row.rideId === ride.id)
    : undefined;
  const paidPayment =
    paymentQuery.data?.paymentId === ride.paymentId &&
    paymentQuery.data?.rideId === ride.id &&
    paymentQuery.data?.status.toLowerCase() === 'completed'
      ? paymentQuery.data
      : undefined;
  const modal = adminId && (
    <AdminUserDetailsDialog
      key={adminId}
      userId={adminId}
      onClose={() => setAdminId(undefined)}
    />
  );

  // Every hook stays above the view early returns: switching the same expanded row between
  // details, ride log and speed log must not change the hook order (React unmounts the page).
  const estimatedAverageSpeedKmh = useMemo(() => {
    const distanceKm = (ride.estimatedDistanceMeters ?? 0) / 1000;
    const durationHours = (ride.estimatedDurationSeconds ?? 0) / 3600;
    if (durationHours <= 0) return null;
    return distanceKm / durationHours;
  }, [ride.estimatedDistanceMeters, ride.estimatedDurationSeconds]);

  const rideAverageSpeedKmh = useMemo(() => {
    const distanceKm = (ride.actualDistanceMeters ?? 0) / 1000;
    const durationHours = (ride.actualDurationSeconds ?? 0) / 3600;
    if (durationHours <= 0) return null;
    return distanceKm / durationHours;
  }, [ride.actualDistanceMeters, ride.actualDurationSeconds]);

  if (speedLogOnly)
    return (
      <div className="space-y-5 bg-background/80 p-4 max-sm:px-0">
        <RideSpeedLog
          ride={ride}
          alwaysShow
        />
      </div>
    );
  if (logOnly)
    return (
      <div className="space-y-5 bg-background/80 p-4 max-sm:px-0">
        <DispatchQueue ride={ride} />
        <RideAuditTimeline
          rideId={ride.id}
          onAdminSelected={setAdminId}
        />
        {modal}
      </div>
    );
  const driver = resolvedDriver(ride);
  const completionOutcome = getCompletionOutcome(ride);

  return (
    <div className="space-y-4 bg-background/80 p-4 max-sm:px-0">
      <DetailSection title="Identity">
        <DetailItem
          label="Booking Timing"
          value={ride.scheduledAt ? 'For Later' : 'For Now'}
        />
        {ride.scheduledAt && (
          <DetailItem
            label="Timing Context"
            value={formatDate(ride.scheduledAt)}
          />
        )}
        <DetailItem
          label="Ride ID"
          value={ride.id}
          mono
        />
        <DetailItem
          label="Rider ID"
          value={ride.riderId}
          mono
        />
        <DetailItem
          label={driver.isPrevious ? 'Last Assigned Driver' : 'Driver Name'}
          value={
            driver.id && driver.name ? (
              <Link
                to={`/drivers/${driver.id}`}
                className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                {driver.name}
              </Link>
            ) : (
              '—'
            )
          }
        />
        <DetailItem
          label={driver.isPrevious ? 'Last Assigned Driver ID' : 'Driver ID'}
          value={driver.id ?? '—'}
          mono
        />
        <DetailItem
          label="Vehicle ID"
          value={ride.vehicleId ?? '—'}
          mono
        />
        <DetailItem
          label="Corporate User ID"
          value={ride.corporateUserId ?? '—'}
          mono
        />
        <DetailItem
          label="Selection Mode"
          value={formatRideType(ride.driverSelectionMode)}
        />
        <DetailItem
          label="Completion Outcome"
          value={formatStatus(completionOutcome)}
        />
      </DetailSection>

      <DispatchQueue ride={ride} />

      <div className="space-y-2">
        <p className="text-sm max-sm:text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">
          Route
        </p>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          {ride.routeSnapshotUrl ? (
            <div className="w-full sm:w-72 xl:w-96 shrink-0">
              <RouteSnapshotImage
                src={ride.routeSnapshotUrl}
                openOnClick
                className="aspect-square w-full object-cover"
              />
            </div>
          ) : ride.cancelledRouteSnapshotUrl ? (
            // Cancelled before pickup: S accepted, P pickup, X where it was cancelled.
            <div className="w-full sm:w-72 xl:w-96 shrink-0">
              <RouteSnapshotImage
                src={ride.cancelledRouteSnapshotUrl}
                openOnClick
                className="aspect-square w-full object-cover"
              />
              <p className="mt-2 text-xs text-muted-foreground">
                S accepted · P pickup · X cancelled
                {ride.hasApproachRoute ? '' : ' · no driven path was recorded'}
              </p>
            </div>
          ) : null}

          <div className="flex-1 min-w-0 space-y-2">
            {!ride.routeSnapshotUrl && !ride.cancelledRouteSnapshotUrl && (
              <p className="text-xs text-muted-foreground">
                No recorded route snapshot is available.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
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
                value={ride.destinationAddress || '—'}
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
                value={formatDistance(ride.estimatedDistanceMeters, 2)}
              />
              <DetailItem
                label="Actual Distance"
                value={
                  live?.travelledDistanceMeters != null ? (
                    <span className="inline-flex items-center gap-2">
                      {formatDistance(live.travelledDistanceMeters, 2)}
                      <span className={statusPill('accepted')}>Live</span>
                    </span>
                  ) : isLiveTrip ? (
                    // Never show the estimate as the live distance travelled.
                    '—'
                  ) : (
                    formatDistance(ride.actualDistanceMeters, 2)
                  )
                }
                noteValue={
                  live?.travelledDistanceMeters != null &&
                  live.travelledDistanceHealthy === false
                    ? 'Partial tracking'
                    : undefined
                }
              />
              <DetailItem
                label="Estimated Duration"
                value={formatDuration(ride.estimatedDurationSeconds)}
              />
              <DetailItem
                label="Actual Duration"
                value={
                  ride.status.toLowerCase() === 'in_progress' &&
                  ride.pickupTime ? (
                    <LiveElapsedDuration
                      pickupTime={ride.pickupTime}
                      etaSeconds={live?.etaSeconds}
                      etaUpdatedAt={live?.etaUpdatedAt}
                    />
                  ) : (
                    formatDuration(ride.actualDurationSeconds)
                  )
                }
              />
              <DetailItem
                label="Average Speed"
                value={formatSpeed(rideAverageSpeedKmh)}
                noteValue={
                  estimatedAverageSpeedKmh == null
                    ? undefined
                    : `Est. ${formatSpeed(estimatedAverageSpeedKmh)}`
                }
              />
            </div>
          </div>
        </div>
      </div>

      <RideSpeedLog ride={ride} />

      <RideFareEvidence
        ride={ride}
        paidPayment={paidPayment}
      />

      <DetailSection title="Adjustments And Exceptions">
        {(ride.adjustments ?? [])
          .filter(
            (entry, index, entries) =>
              entries.findIndex((other) => other.action === entry.action) ===
              index,
          )
          .map((entry) => (
            <Fragment key={entry.id}>
              <DetailItem
                label={
                  entry.action === 'admin_redispatch'
                    ? 'Re-Dispatched At'
                    : 'Re-Assigned At'
                }
                value={formatDate(entry.occurredAt)}
              />
              <DetailItem
                label={
                  entry.action === 'admin_redispatch'
                    ? 'Re-Dispatched By'
                    : 'Re-Assigned By'
                }
                value={
                  entry.adminId ? (
                    <button
                      type="button"
                      className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                      onClick={() => setAdminId(entry.adminId)}
                    >
                      {entry.adminName || 'Admin account'}
                    </button>
                  ) : (
                    entry.adminName || 'Unavailable admin'
                  )
                }
              />
              <DetailItem
                label="Dispatch Outcome"
                value={formatStatus(entry.outcome)}
              />
              <DetailItem
                label="Reason"
                value={entry.reason || '—'}
              />
              {entry.previousDriverId && (
                <DetailItem
                  label="Previous Driver"
                  value={
                    <Link
                      className="text-blue-600 underline dark:text-blue-400"
                      to={`/drivers/${entry.previousDriverId}`}
                    >
                      View previous driver
                    </Link>
                  }
                />
              )}
              {entry.driverId && (
                <DetailItem
                  label="Selected Replacement"
                  value={
                    <Link
                      className="text-blue-600 underline dark:text-blue-400"
                      to={`/drivers/${entry.driverId}`}
                    >
                      View selected driver
                    </Link>
                  }
                />
              )}
            </Fragment>
          ))}
        <DetailItem
          label="Promo Discount"
          value={formatMoney(ride.promoDiscount)}
        />
        <DetailItem
          label="Promotion ID"
          value={ride.appliedPromotionId ?? '—'}
          mono
        />
        <DetailItem
          label="Wallet Balance Used"
          value={formatMoney(ride.referralBalanceUsed)}
        />
        <DetailItem
          label="RideHub Balance Reserved"
          value={formatMoney(ride.rideHubBalanceReservedAmount)}
        />
        <DetailItem
          label="Wallet Reservation"
          value={formatStatus(ride.walletReservationStatus)}
        />
        <DetailItem
          label="Overdriven"
          value={formatYesNo(ride.isOverDriven)}
        />
        <DetailItem
          label="Overdrive Original Fare"
          value={formatMoney(ride.overdrivenOriginalFare)}
        />
        <DetailItem
          label="Overdrive Fare"
          value={formatMoney(ride.overdrivenFare)}
        />
        <DetailItem
          label="Overdrive Extra Distance"
          value={formatDistance(ride.overdrivenExtraDistanceMeters)}
        />
        <DetailItem
          label="Overdrive Detected"
          value={formatDate(ride.overdrivenDetectedAt)}
        />
        <DetailItem
          label="Pending Additional Fare"
          value={formatMoney(ride.pendingAdditionalFare)}
        />
        <DetailItem
          label="Cancelled By"
          value={formatRideType(ride.cancelledBy)}
        />
        <DetailItem
          label="Cancellation Code"
          value={formatRideType(ride.cancellationReasonCode)}
        />
        <DetailItem
          label="Cancellation Reason"
          value={ride.cancellationReason ?? '—'}
        />
        <DetailItem
          label="Waited at Pickup"
          value={formatDuration(ride.driverWaitSeconds ?? null)}
        />
        <DetailItem
          label="Cancelled At Coordinates"
          value={
            <CoordinateLink
              latitude={ride.cancelledLatitude ?? null}
              longitude={ride.cancelledLongitude ?? null}
            />
          }
          mono
        />
        {(ride.cancelledBy ?? '').toLowerCase() === 'driver' && (
          <DetailItem
            label="Cancellation Rating"
            value={
              ride.driverCancellationPenaltyApplied ? 'Charged' : 'Not charged'
            }
          />
        )}
        {ride.approachDistanceMeters != null && (
          <DetailItem
            label="Driven to Pickup"
            value={formatDistance(ride.approachDistanceMeters, 2)}
          />
        )}
        {ride.riderCancellationFee != null && (
          <DetailItem
            label="Rider Cancellation Fee"
            value={formatMoney(ride.riderCancellationFee)}
          />
        )}
      </DetailSection>

      {(ride.status === 'completed' || completionOutcome === 'ended_early') && (
        <RideAuditTimeline
          rideId={ride.id}
          onAdminSelected={setAdminId}
          showRatings
        />
      )}

      {/* <DetailSection title="Timeline">
        <DetailItem label="Requested" value={formatDate(ride.requestedAt)} />
        <DetailItem label="Scheduled" value={formatDate(ride.scheduledAt)} />
        <DetailItem label="Accepted" value={formatDate(ride.acceptedAt)} />
        <DetailItem
          label="Driver Arrived"
          value={formatDate(ride.driverArrivedAt)}
        />
        <DetailItem label="Pickup Time" value={formatDate(ride.pickupTime)} />
        <DetailItem label="Dropoff Time" value={formatDate(ride.dropoffTime)} />
        <DetailItem label="Cancelled At" value={formatDate(ride.cancelledAt)} />
        <DetailItem label="Created" value={formatDate(ride.createdAt)} />
        <DetailItem label="Updated" value={formatDate(ride.updatedAt)} />
      </DetailSection> */}
      {modal}
    </div>
  );
}

function EstimateDetailsPanel({
  estimate,
}: {
  estimate: AdminEstimateActivity;
}) {
  const nearbyDrivers = estimate.nearbyDrivers ?? [];
  const audit = estimate.fareAudit;
  const auditMoney = (value: number | null | undefined) =>
    value == null
      ? 'Not recorded'
      : new Intl.NumberFormat(undefined, {
          style: 'currency',
          currency: 'MWK',
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        }).format(value);
  return (
    <div className="space-y-4 bg-background/80 p-4 max-sm:px-0">
      <DetailSection title="Estimate Intent">
        <DetailItem
          label="Booking Timing"
          value={estimateTimingLabel(audit?.isScheduled)}
        />
        {audit?.scheduledAtUtc && (
          <DetailItem
            label="Scheduled Pickup"
            value={formatDate(audit.scheduledAtUtc)}
          />
        )}
        <DetailItem
          label="Estimate ID"
          value={estimate.id}
          mono
        />
        <DetailItem
          label="Rider ID"
          value={estimate.riderId ?? '—'}
          mono
        />
        <DetailItem
          label="Recorded At"
          value={formatDate(estimate.createdAt)}
        />
        <DetailItem
          label="Source"
          value={formatRideType(estimate.source || 'legacy')}
        />
      </DetailSection>

      <DetailSection title="Route">
        <DetailItem
          label="Pickup Label"
          value={estimate.pickupLabel || '—'}
        />
        <DetailItem
          label="Pickup Address"
          value={estimate.pickupAddress || '—'}
        />
        <DetailItem
          label="Pickup Coordinates"
          value={
            <CoordinateLink
              latitude={estimate.originLatitude}
              longitude={estimate.originLongitude}
            />
          }
          mono
        />
        <DetailItem
          label="Destination Label"
          value={estimate.destinationLabel || '—'}
        />
        <DetailItem
          label="Destination Address"
          value={estimate.destinationAddress || '—'}
        />
        <DetailItem
          label="Destination Coordinates"
          value={
            <CoordinateLink
              latitude={estimate.destinationLatitude}
              longitude={estimate.destinationLongitude}
            />
          }
          mono
        />
        <DetailItem
          label="Routed Estimated Distance"
          value={formatDistance(estimate.estimatedDistanceMeters, 2)}
        />
        <DetailItem
          label="Routed Distance (Meters)"
          value={estimate.estimatedDistanceMeters?.toLocaleString() ?? '—'}
        />
        <DetailItem
          label="Ecoride Fast Fare"
          value={formatMoney(estimate.ecorideFastFare)}
        />
      </DetailSection>

      <DetailSection title="Stops and Fare Breakdown">
        <DetailItem
          label="Stops"
          value={audit ? String(audit.stops.length) : 'Not recorded'}
        />
        <DetailItem
          label="Extra Charges (Stops)"
          value={auditMoney(audit?.extraChargesStops)}
        />
        <DetailItem
          label="Distance Used for Pricing"
          value={
            audit
              ? formatDistance(audit.pricingDistanceMeters, 2)
              : 'Not recorded'
          }
        />
        <DetailItem
          label="Estimated Duration"
          value={audit ? formatDuration(audit.durationSeconds) : 'Not recorded'}
        />
        <DetailItem
          label="Base Fare"
          value={auditMoney(audit?.baseFare)}
        />
        <DetailItem
          label="Per Km Rate"
          value={auditMoney(audit?.perKmRate)}
        />
        <DetailItem
          label="Distance Fare"
          value={auditMoney(audit?.distanceFare)}
        />
        <DetailItem
          label="Time Fare"
          value={auditMoney(audit?.timeFare)}
        />
        <DetailItem
          label="Base Surge Multiplier"
          value={
            audit?.baseSurgeMultiplier == null
              ? 'Not recorded'
              : `${audit.baseSurgeMultiplier.toFixed(2)}×`
          }
        />
        <DetailItem
          label="Surge Including Stops"
          value={
            audit ? `${audit.surgeMultiplier.toFixed(2)}×` : 'Not recorded'
          }
        />
        <DetailItem
          label="Minimum Fare Adjustment"
          value={auditMoney(audit?.minimumFareAdjustment)}
        />
        <DetailItem
          label="Reservation Fee"
          value={auditMoney(audit?.reservationFee)}
        />
        <DetailItem
          label="Payment Method at Quote"
          value={audit ? formatRideType(audit.paymentType) : 'Not recorded'}
        />
        <DetailItem
          label="Payment Channel Fee (Before Discount)"
          value={auditMoney(audit?.paymentChannelFee)}
        />
        <DetailItem
          label="Fare Rounding"
          value={auditMoney(audit?.roundingAdjustment)}
        />
        <DetailItem
          label="Fare Before Discount"
          value={auditMoney(audit?.quotedFareBeforeDiscount)}
        />
        <DetailItem
          label="Promotion Discount"
          value={auditMoney(audit?.promotionDiscount)}
        />
        <DetailItem
          label="Fare Before Wallet / Debt"
          value={auditMoney(audit?.quotedFareBeforeWalletAndDebt)}
        />
        <DetailItem
          label="Wallet Credit Applied"
          value={auditMoney(audit?.walletCreditApplied)}
        />
        <DetailItem
          label="Outstanding Balance Applied"
          value={auditMoney(audit?.outstandingBalanceApplied)}
        />
        <DetailItem
          label="Quoted Payable Fare"
          value={auditMoney(audit?.quotedPayableFare)}
        />
        <DetailItem
          label="Pricing Rule ID"
          value={audit?.pricingRuleId ?? 'Not recorded'}
          mono
        />
        <DetailItem
          label="Pricing Captured At"
          value={audit ? formatDate(audit.capturedAtUtc) : 'Not recorded'}
        />
      </DetailSection>
      {audit?.stops.map((stop, index) => (
        <DetailSection
          key={index}
          title={`Stop ${index + 1}`}
        >
          <DetailItem
            label="Label"
            value={stop.name || stop.poiNameCity || '—'}
          />
          <DetailItem
            label="Address"
            value={stop.address || '—'}
          />
          <DetailItem
            label="Coordinates"
            value={
              <CoordinateLink
                latitude={stop.latitude}
                longitude={stop.longitude}
              />
            }
            mono
          />
        </DetailSection>
      ))}
      <p className="text-xs text-muted-foreground">
        {audit
          ? 'Stop charges are the fare increase from the stop multiplier after the minimum-fare floor, before discounts and payment fees. The routed distance already includes the ordered stops.'
          : 'Stops and fare components were not recorded for this historical estimate. Missing information does not mean there were no stops or charges.'}
      </p>

      <div className="space-y-2">
        <div>
          <p className="text-xs font-medium text-foreground">
            Nearby Drivers At Estimate Time
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Online drivers within the 15 km estimate-audit radius, ordered by
            distance.
          </p>
        </div>
        {nearbyDrivers.length ? (
          <ResponsiveDataSurface
            mobile={nearbyDrivers.map((driver) => (
              <div
                key={`${driver.driverId ?? driver.driverName}:${driver.capturedAt}`}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="admin-text-body font-medium">
                    {driver.driverId ? (
                      <Link
                        to={`/drivers/${driver.driverId}`}
                        className="admin-touch-target inline-flex items-center text-blue-600 underline decoration-blue-400 underline-offset-2"
                      >
                        {driver.driverName}
                      </Link>
                    ) : (
                      driver.driverName || 'Unknown driver'
                    )}
                  </p>
                  <p className="admin-mobile-stat-value shrink-0">
                    {formatDistance(driver.distanceMeters)}
                  </p>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-2">
                  <div>
                    <p className="admin-mobile-stat-label">Driver State</p>
                    <p className="admin-mobile-stat-value">
                      {formatStatus(driver.driverStatusAtEstimate)}
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">Location Updated</p>
                    <p className="admin-mobile-stat-value font-mono">
                      {formatDate(driver.driverLocationUpdatedAt)}
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">State Captured</p>
                    <p className="admin-mobile-stat-value font-mono">
                      {formatDate(driver.capturedAt)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            desktop={
              <TableSurface>
                <StandardTable className="w-full min-w-[720px] table-fixed text-xs">
                  {/* <StandardTableHead>
                <tr>
                  <StandardHeadCell className="w-[120px]">Driver</StandardHeadCell>
                  <StandardHeadCell className="w-[84px]">Tier</StandardHeadCell>
                  <StandardHeadCell className="w-[132px]">Offered</StandardHeadCell>
                  <StandardHeadCell className="w-[72px]">Outcome</StandardHeadCell>
                  <StandardHeadCell className="w-[72px]">Distance</StandardHeadCell>
                  <StandardHeadCell className="w-[72px]">ETA</StandardHeadCell>
                  <StandardHeadCell className="w-[72px]">Driver State</StandardHeadCell>
                </tr>
              </StandardTableHead> */}
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[120px]">
                        Driver
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[104px]">
                        Distance
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[120px]">
                        Driver State
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[132px]">
                        Location Updated
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[132px]">
                        State Captured
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {nearbyDrivers.map((driver) => (
                      <tr
                        key={`${driver.driverId ?? driver.driverName}:${driver.capturedAt}`}
                      >
                        <td className="px-4 py-2 text-foreground">
                          {driver.driverId ? (
                            <Link
                              to={`/drivers/${driver.driverId}`}
                              className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                            >
                              {driver.driverName}
                            </Link>
                          ) : (
                            driver.driverName || 'Unknown driver'
                          )}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {formatDistance(driver.distanceMeters)}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {formatStatus(driver.driverStatusAtEstimate)}
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={driver.driverLocationUpdatedAt ?? ''}
                          className="px-4 py-2 font-mono text-muted-foreground"
                        >
                          {formatDate(driver.driverLocationUpdatedAt)}
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={driver.capturedAt ?? ''}
                          className="px-4 py-2 font-mono text-muted-foreground"
                        >
                          {formatDate(driver.capturedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        ) : (
          <div className="rounded-md border border-dashed border-border max-sm:!rounded-none max-sm:border-0 p-4 text-xs text-muted-foreground">
            No nearby online drivers were recorded for this estimate.
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Distance and Ecoride Fast fare come from the authoritative route
        estimate shown to the rider. A direct ride-request link is not available
        because released clients do not persist a shared conversion identifier.
      </p>
    </div>
  );
}

export default function RidesActivityPage() {
  const navigate = useNavigate();
  const [paymentInvestigation, setPaymentInvestigation] =
    useState<PaymentInvestigationSelection | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [dispatchMode, setDispatchMode] = useState<'reassign' | 'redispatch'>(
    'reassign',
  );
  const [logOnly, setLogOnly] = useState(false);
  const [speedLogOnly, setSpeedLogOnly] = useState(false);
  const [ridePendingReassignment, setRidePendingReassignment] =
    useState<AdminLiveRide | null>(null);
  const [viewBookingId, setViewBookingId] = useState<string>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canDeleteRides = hasAdminTier(user, 'super_admin');
  const canApproveBookings = hasAdminTier(user, 'super_admin');
  const canCompleteRides = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = searchParams.get('scope') || 'normal'; // normal or corporate
  const isCorporateScope = scope === 'corporate';
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [status, setStatus] = useState<RideStatusFilter>('all');
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodFilter>('all');
  const [city, setCity] = useState('');
  const [cityAddress, setCityAddress] = useState<CityAddressFilter>('pickup');
  const [sort, setSort] = useState<StandardTableSort>({
    key: 'activity',
    direction: 'descending',
  });
  const [searchTerm, setSearchTerm] = useState(
    () => searchParams.get('search') ?? '',
  );
  const { period, setPeriod, bounds } = useAdminPeriod({
    preset: searchParams.get('period') === 'all' ? 'all' : 'month',
    from: '',
    to: '',
  });
  const [activityView, setActivityView] = useState<
    'activity' | 'funnel' | 'pending-bookings'
  >(() =>
    searchParams.get('view') === 'pending-bookings'
      ? 'pending-bookings'
      : 'activity',
  );
  // An approval link opened on this page selects the Pending Ride Bookings tab.
  const urlView = searchParams.get('view');
  const [seenUrlView, setSeenUrlView] = useState(urlView);
  if (urlView !== seenUrlView) {
    setSeenUrlView(urlView);
    if (urlView === 'pending-bookings') setActivityView('pending-bookings');
  }
  const [funnelStage, setFunnelStage] = useState('all');
  const [scheduleFilter, setScheduleFilter] = useState<
    'all' | 'instant' | 'scheduled'
  >('all');
  const scheduleMenu = useDropdownMenu();
  const showFunnel = activityView === 'funnel' && canCompleteRides;
  const showPending = activityView === 'pending-bookings' && canApproveBookings;
  const pendingBookingId = showPending ? searchParams.get('bookingId') : null;
  const pendingBookings = useQuery({
    queryKey: ['adminPendingRideBookings'],
    queryFn: ({ signal }) => getPendingBookings(signal),
    enabled: canApproveBookings,
    refetchInterval: adminPollingTiers.frequent,
  });
  const openPendingBooking = (bookingId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('view', 'pending-bookings');
    next.set('bookingId', bookingId);
    setSearchParams(next);
  };
  const closePendingBooking = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('bookingId');
    setSearchParams(next, { replace: true });
  };
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>(
    null,
  );
  const selectedRiderId = searchParams.get('riderId');
  const [ridePendingDeletion, setRidePendingDeletion] =
    useState<AdminLiveRide | null>(null);
  const [ridePendingCompletion, setRidePendingCompletion] =
    useState<AdminLiveRide | null>(null);
  const [ridePendingCashCorrection, setRidePendingCashCorrection] =
    useState<AdminLiveRide | null>(null);
  const [ridePendingCancellation, setRidePendingCancellation] =
    useState<AdminLiveRide | null>(null);
  const [ridePendingRatingCharge, setRidePendingRatingCharge] =
    useState<AdminLiveRide | null>(null);
  const [deletionNotice, setDeletionNotice] = useState('');
  const [trackingError, setTrackingError] = useState('');
  const [openingTrackingId, setOpeningTrackingId] = useState<string | null>(
    null,
  );
  const [openingDriverTrackingId, setOpeningDriverTrackingId] = useState<
    string | null
  >(null);
  const trackingRequestPending = useRef(false);
  const openTracking = async (rideId: string) => {
    if (trackingRequestPending.current) return;
    trackingRequestPending.current = true;
    setOpeningTrackingId(rideId);
    setTrackingError('');
    try {
      await openExternalTrackingLink(() => createAdminRideTrackingLink(rideId));
    } catch (error) {
      setTrackingError(
        error instanceof Error
          ? error.message
          : 'Could not open live tracking. Please try again.',
      );
    } finally {
      trackingRequestPending.current = false;
      setOpeningTrackingId(null);
    }
  };
  const openDriverTracking = async (driverId: string) => {
    if (trackingRequestPending.current) return;
    trackingRequestPending.current = true;
    setOpeningDriverTrackingId(driverId);
    setTrackingError('');
    try {
      await navigate(`/drivers/${encodeURIComponent(driverId)}/live-tracking`);
    } catch (error) {
      setTrackingError(
        error instanceof Error
          ? error.message
          : 'Could not open driver tracking. Please try again.',
      );
    } finally {
      trackingRequestPending.current = false;
      setOpeningDriverTrackingId(null);
    }
  };
  const statusMenu = useDropdownMenu();
  const paymentMenu = useDropdownMenu();
  const cityMenu = useDropdownMenu();
  const cityAddressMenu = useDropdownMenu();

  const { fromUtc, toUtc } = bounds;
  const availableStatusOptions = useMemo(
    () =>
      isCorporateScope
        ? statusOptions.filter((option) => option.value !== 'estimated')
        : statusOptions,
    [isCorporateScope],
  );
  const effectiveStatus =
    showFunnel || (isCorporateScope && status === 'estimated') ? 'all' : status;

  const funnelFilter = {
    fromUtc,
    toUtc,
    toExclusive: true,
    scope: isCorporateScope ? ('corporate' as const) : ('normal' as const),
    paymentMethod,
    city: city || undefined,
    cityAddress,
    riderId: selectedRiderId || undefined,
    search: searchTerm.trim() || undefined,
    schedule: scheduleFilter,
  };
  const funnelQuery = useQuery({
    queryKey: [...adminQueryKeys.rideActivity.all, 'funnel', funnelFilter],
    queryFn: ({ signal }) => getRideFunnel(funnelFilter, signal),
    enabled: showFunnel && !bounds.error,
    refetchInterval: adminPollingTiers.realtime,
  });

  const query = useQuery({
    queryKey: adminQueryKeys.rideActivity.list({
      page,
      pageSize,
      status: effectiveStatus,
      paymentMethod,
      city,
      cityAddress,
      fromUtc,
      toUtc,
      scope,
      search: searchTerm,
      sort,
      riderId: selectedRiderId,
      funnelStage: showFunnel ? funnelStage : undefined,
      schedule: showFunnel ? scheduleFilter : undefined,
    }),
    queryFn: ({ signal }) =>
      getRideActivity(
        {
          page,
          pageSize,
          status: effectiveStatus,
          paymentMethod,
          city: city || undefined,
          cityAddress,
          riderId: selectedRiderId || undefined,
          funnelStage: showFunnel ? funnelStage : undefined,
          schedule: showFunnel ? scheduleFilter : undefined,
          fromUtc,
          toUtc,
          scope: isCorporateScope ? 'corporate' : 'normal',
          toExclusive: true,
          search: searchTerm.trim() || undefined,
          sortBy: sort.key,
          sortOrder: sort.direction === 'ascending' ? 'asc' : 'desc',
        },
        signal,
      ),
    enabled:
      !bounds.error && !showPending && (!showFunnel || funnelQuery.isSuccess),
    refetchInterval: adminPollingTiers.realtime,
  });

  const activityItems = query.data?.items ?? [];
  // Visible accepted/in-progress rides; sorted so the shared live poll key only changes when the set changes.
  const liveRideIdsKey = activityItems
    .flatMap((item) =>
      item.ride &&
      RIDE_LIVE_STATUSES.has((item.ride.status ?? '').toLowerCase())
        ? [item.ride.id]
        : [],
    )
    .sort()
    .slice(0, 100)
    .join(',');
  const liveRideIds = useMemo(
    () => (liveRideIdsKey ? liveRideIdsKey.split(',') : []),
    [liveRideIdsKey],
  );
  const metrics = query.data?.metrics;
  const totalCount = query.data?.totalCount ?? activityItems.length;
  const totalPages =
    query.data?.totalPages ?? (Math.ceil(totalCount / pageSize) || 1);
  const periodMetricsQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.rideActivity.all,
      'periodMetrics',
      { fromUtc, toUtc, scope },
    ],
    queryFn: async ({ signal }) => {
      let totalSpend = 0;
      let cancelledSpend = 0;
      let inProgressCount = 0;
      let completedCount = 0;
      let activityPage = 1;
      let activityTotalPages = 1;

      // Match Ride Requests: the whole period and scope, independent of table filters/pagination.
      do {
        const response = await getRideActivity(
          {
            page: activityPage,
            pageSize: 200,
            status: 'all',
            fromUtc,
            toUtc,
            scope: isCorporateScope ? 'corporate' : 'normal',
            toExclusive: true,
          },
          signal,
        );
        for (const item of response.items) {
          if (item.activityType === 'ride') {
            const rideStatus = item.ride.status?.toLowerCase();
            if (rideStatus === 'in_progress') inProgressCount += 1;
            if (rideStatus === 'completed') {
              completedCount += 1;
              totalSpend += getRideFare(item.ride) ?? 0;
            }
            if (rideStatus === 'cancelled') {
              cancelledSpend += getRideFare(item.ride) ?? 0;
            }
          }
        }
        activityTotalPages = response.totalPages;
        activityPage += 1;
      } while (activityPage <= activityTotalPages);

      return {
        totalSpend,
        cancelledSpend,
        inProgressCount,
        completedCount,
      };
    },
    enabled: !bounds.error && !showFunnel && !showPending,
    refetchInterval: adminPollingTiers.realtime,
  });
  const periodMetrics =
    bounds.error || periodMetricsQuery.isError
      ? undefined
      : periodMetricsQuery.data;
  const completionRatePercent =
    periodMetrics != null &&
    !query.isError &&
    metrics &&
    metrics.requestedRideCount > 0
      ? (periodMetrics.completedCount / metrics.requestedRideCount) * 100
      : null;
  const periodMetricsNotice = periodMetricsQuery.isError
    ? 'Failed to load period totals.'
    : periodMetricsQuery.isLoading
      ? 'Loading period totals...'
      : undefined;
  const displayedActivity = activityItems;

  const handleSelectRider = (id: string | null) => {
    setSelectedRiderId({
      searchParams,
      setSearchParams,
      riderId: id,
    });
  };

  const metricCards = (
    <>
      <MetricCard
        icon={<PaidOutlinedIcon sx={{ fontSize: 16 }} />}
        label="Total Spend"
        value={periodMetrics == null ? '—' : formatMK(periodMetrics.totalSpend)}
        note={
          periodMetricsNotice ??
          (periodMetrics == null
            ? 'Completed rides only in this window'
            : `Cancelled rides loss: ${formatMK(periodMetrics.cancelledSpend)}`)
        }
      />
      <MetricCard
        icon={<TimeToLeaveOutlinedIcon sx={{ fontSize: 16 }} />}
        label="In Progress"
        value={periodMetrics?.inProgressCount.toLocaleString() ?? '—'}
        note={
          periodMetricsNotice ??
          (effectiveStatus === 'in_progress' ? (
            <span className="block font-medium text-blue-600 dark:text-blue-400">
              Active filter (click to reset)
            </span>
          ) : (
            'ongoing rides in this window'
          ))
        }
        onClick={() => {
          setStatus((current) =>
            current === 'in_progress' ? 'all' : 'in_progress',
          );
          setPage(1);
          setExpandedActivityId(null);
        }}
      />
      <MetricCard
        icon={<RouteOutlinedIcon sx={{ fontSize: 16 }} />}
        label="Ride Requests"
        value={(metrics?.requestedRideCount ?? 0).toLocaleString()}
        note="all persisted ride requests in this window"
      />
      <MetricCard
        icon={<TaskAltOutlinedIcon sx={{ fontSize: 16 }} />}
        label="Completion Rate"
        value={
          completionRatePercent == null
            ? '—'
            : `${completionRatePercent.toFixed(1)}%`
        }
        note={
          periodMetricsNotice ??
          `${periodMetrics?.completedCount.toLocaleString() ?? '—'} completed / ${query.isError ? '—' : (metrics?.requestedRideCount.toLocaleString() ?? '—')} requested`
        }
        onClick={() => {
          setStatus((current) =>
            current === 'completed' ? 'all' : 'completed',
          );
          setPage(1);
          setExpandedActivityId(null);
        }}
      />
      {!isCorporateScope ? (
        <MetricCard
          icon={<PercentOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Requests / estimate observations"
          value={
            metrics?.conversionRatePercent == null
              ? '—'
              : `${metrics.conversionRatePercent.toFixed(1)}%`
          }
          note={`${metrics?.requestedRideCount ?? 0} requests / ${metrics?.estimatedIntentCount ?? 0} estimates`}
        />
      ) : null}
    </>
  );

  // Row values shared by the desktop table and the phone rows.
  const getRideRowState = (ride: AdminLiveRide) => {
    const driver = resolvedDriver(ride);
    const completionOutcome = getCompletionOutcome(ride);
    const canCompleteRide =
      canCompleteRides &&
      Boolean(ride.driverId) &&
      [
        'accepted',
        'driver_arriving',
        'driver_en_route',
        'in_progress',
        'awaiting_payment',
        'awaiting_additional_payment',
        'driver_arrived',
      ].includes(ride.status.toLowerCase());
    const displayedStatus =
      completionOutcome === 'ended_early'
        ? 'Ended Early'
        : formatStatus(ride.status);
    const rideTerminatedAt =
      ride.status == 'completed' || completionOutcome == 'ended_early'
        ? ride.dropoffTime
        : ride.cancelledAt;
    const ridePickupAt =
      [
        'in_progress',
        'awaiting_payment',
        'awaiting_additional_payment',
        'driver_arrived',
        'completed',
      ].includes(ride.status.toLowerCase()) ||
      completionOutcome == 'ended_early'
        ? ride.pickupTime
        : '-';
    const actualEtaMinutes =
      ride.status == 'completed' || completionOutcome == 'ended_early'
        ? formatDuration(ride.actualDurationSeconds)
        : formatDuration(ride.estimatedDurationSeconds);

    return {
      driver,
      completionOutcome,
      canCompleteRide,
      displayedStatus,
      rideTerminatedAt,
      ridePickupAt,
      actualEtaMinutes,
    };
  };

  const getRideActionItems = (
    ride: AdminLiveRide,
    activityId: string,
    isExpanded: boolean,
  ): RowActionItem[] => {
    const { canCompleteRide } = getRideRowState(ride);
    return [
      {
        label:
          isExpanded && !logOnly && !speedLogOnly
            ? 'Hide Details'
            : 'View Details',
        onSelect: () => {
          setLogOnly(false);
          setSpeedLogOnly(false);
          setExpandedActivityId((current) =>
            current === activityId && !logOnly && !speedLogOnly
              ? null
              : activityId,
          );
        },
      },
      {
        label: isExpanded && logOnly ? 'Hide Ride Log' : 'View Ride Log',
        onSelect: () => {
          setLogOnly(true);
          setSpeedLogOnly(false);
          setExpandedActivityId((current) =>
            current === activityId && logOnly ? null : activityId,
          );
        },
      },
      {
        label: isExpanded && speedLogOnly ? 'Hide Speed Log' : 'View Speed Log',
        onSelect: () => {
          setLogOnly(false);
          setSpeedLogOnly(true);
          setExpandedActivityId((current) =>
            current === activityId && speedLogOnly ? null : activityId,
          );
        },
      },
      ...(canCompleteRides &&
      ride.driverId &&
      ['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'].includes(
        ride.status.toLowerCase(),
      )
        ? [
            {
              label:
                openingDriverTrackingId === ride.id
                  ? 'Opening driver tracking…'
                  : 'Open driver tracking ↗',
              disabled: openingDriverTrackingId !== null,
              onSelect: () => {
                void openDriverTracking(ride.driverId?.toString() || '');
              },
            },
          ]
        : []),
      ...(canCompleteRides &&
      ride.driverId &&
      ['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'].includes(
        ride.status.toLowerCase(),
      )
        ? [
            {
              label:
                openingTrackingId === ride.id
                  ? 'Opening live ride tracking…'
                  : 'Open live ride tracking ↗',
              disabled: openingTrackingId !== null,
              onSelect: () => {
                void openTracking(ride.id);
              },
            },
          ]
        : []),
      ...(canCompleteRides
        ? [
            {
              label: 'Open fare dispute',
              onSelect: () =>
                navigate(
                  `/fare-disputes/new?rideId=${encodeURIComponent(ride.id)}`,
                ),
            },
          ]
        : []),
      ...(canCompleteRides && ride.paymentId
        ? [
            {
              label: 'Investigate payment',
              onSelect: () =>
                setPaymentInvestigation({
                  paymentId: ride.paymentId!,
                  rideId: ride.id,
                }),
            },
          ]
        : []),
      ...(ride.adminBookingId && canCompleteRides
        ? [
            {
              label: 'Booking and SMS links',
              onSelect: () => setViewBookingId(ride.adminBookingId!),
            },
          ]
        : []),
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
      ...(canCompleteRides && canCorrectCashOvercharge(ride)
        ? [
            {
              label: 'Correct cash overcharge',
              onSelect: () => {
                setDeletionNotice('');
                setRidePendingCashCorrection(ride);
              },
            },
          ]
        : []),
      ...(canCompleteRides
        ? [
            {
              label: 'Reassign ride',
              disabled: !canReassignRide(
                ride.status,
                ride.pickupTime,
                ride.dropoffTime,
              ),
              onSelect: () => {
                setDeletionNotice('');
                setDispatchMode('reassign');
                setRidePendingReassignment(ride);
              },
            },
            {
              label: 'Re-Dispatch Ride',
              disabled: !canReassignRide(
                ride.status,
                ride.pickupTime,
                ride.dropoffTime,
              ),
              onSelect: () => {
                setDeletionNotice('');
                setDispatchMode('redispatch');
                setRidePendingReassignment(ride);
              },
            },
          ]
        : []),
      ...(canCompleteRides
        ? [
            ...(canChargeCancellationRating(ride)
              ? [
                  {
                    label: 'Charge cancellation rating',
                    onSelect: () => {
                      setDeletionNotice('');
                      setRidePendingRatingCharge(ride);
                    },
                  },
                ]
              : []),
            {
              label: 'Cancel ride',
              tone: 'danger' as const,
              disabled: !canCancelRide(ride.status),
              onSelect: () => {
                setDeletionNotice('');
                setRidePendingCancellation(ride);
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
    ];
  };

  const getEstimateActionItems = (
    activityId: string,
    isExpanded: boolean,
  ): RowActionItem[] => [
    {
      label: isExpanded && !logOnly ? 'Hide Details' : 'View Details',
      onSelect: () =>
        setExpandedActivityId((current) =>
          current === activityId ? null : activityId,
        ),
    },
  ];

  return (
    <div className="space-y-4">
      {canCompleteRides && (
        <div className={PAGE_TAB_WRAPPER}>
          <ScrollableTabNav
            className={PAGE_TAB_NAV}
            ariaLabel="Ride reporting views"
            activeValue={
              activityView === 'pending-bookings' && !canApproveBookings
                ? 'activity'
                : activityView
            }
            items={[
              { value: 'activity', label: 'Activity' },
              { value: 'funnel', label: 'Request funnel' },
              ...(canApproveBookings
                ? [
                    {
                      value: 'pending-bookings' as const,
                      label: 'Pending Ride Bookings',
                      count: pendingBookings.data?.pendingCount,
                    },
                  ]
                : []),
            ]}
            onChange={(value) => {
              setActivityView(value);
              const next = new URLSearchParams(searchParams);
              next.delete('bookingId');
              if (value === 'pending-bookings') next.set('view', value);
              else next.delete('view');
              setSearchParams(next, { replace: true });
              setPage(1);
              setExpandedActivityId(null);
            }}
          />
        </div>
      )}

      {(bookingOpen || viewBookingId) && (
        <AdminRideBookingDialog
          bookingId={viewBookingId}
          onClose={() => {
            setBookingOpen(false);
            setViewBookingId(undefined);
          }}
        />
      )}
      {pendingBookingId && (
        <PendingRideBookingDialog
          key={pendingBookingId}
          bookingId={pendingBookingId}
          onClose={closePendingBooking}
        />
      )}
      {paymentInvestigation && (
        <PaymentInvestigationPanel
          key={paymentInvestigation.paymentId}
          {...paymentInvestigation}
          onClose={() => setPaymentInvestigation(null)}
        />
      )}
      <PageHeader
        right={
          canCompleteRides ? (
            <button
              type="button"
              className="btn-green"
              onClick={() => setBookingOpen(true)}
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                />
              </svg>
              Book a Ride for Any Rider
            </button>
          ) : undefined
        }
        title={
          scope === 'corporate' ? 'Corporate Rides' : 'Normal & Fast Rides'
        }
        subtitle={
          showPending
            ? 'Ride bookings with a special reward, waiting for a super administrator.'
            : showFunnel
              ? 'Distinct ride requests and their recorded service and payment outcomes.'
              : 'Ride requests and estimates in the selected Malawi business period.'
        }
      />

      {deletionNotice ? (
        <div
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:py-0"
          role="status"
        >
          {deletionNotice}
        </div>
      ) : null}

      {!showFunnel &&
        !showPending &&
        (isCorporateScope ? (
          <MetricsGrid>{metricCards}</MetricsGrid>
        ) : (
          <MetricsGridFive>{metricCards}</MetricsGridFive>
        ))}

      {trackingError && (
        <p
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 max-sm:!rounded-none max-sm:bg-transparent max-sm:px-0 max-sm:py-0 max-sm:text-xs"
          role="alert"
        >
          {trackingError}
        </p>
      )}

      {showPending ? (
        <PendingRideBookingsSection
          query={pendingBookings}
          onOpen={openPendingBooking}
        />
      ) : (
        <DataCard>
          <DataCardHeader>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[180px_180px_180px_180px_minmax(0,1fr)_auto] lg:items-end">
              <SelectorMenu
                menuRef={statusMenu.menuRef}
                disabled={showFunnel}
                isOpen={statusMenu.isOpen}
                selectedLabel={
                  availableStatusOptions.find(
                    (option) => option.value === effectiveStatus,
                  )?.label ?? 'All statuses'
                }
                options={availableStatusOptions}
                onToggle={statusMenu.toggleMenu}
                onSelect={(value) => {
                  setStatus(value as RideStatusFilter);
                  setPage(1);
                  setExpandedActivityId(null);
                  statusMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />

              <SelectorMenu
                menuRef={paymentMenu.menuRef}
                isOpen={paymentMenu.isOpen}
                ariaLabel="Filter by payment method"
                selectedValue={paymentMethod}
                selectedLabel={
                  paymentMethodOptions.find(
                    (option) => option.value === paymentMethod,
                  )?.label ?? 'All payment methods'
                }
                options={paymentMethodOptions}
                onToggle={paymentMenu.toggleMenu}
                onSelect={(value) => {
                  setPaymentMethod(value as PaymentMethodFilter);
                  setPage(1);
                  setExpandedActivityId(null);
                  paymentMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
              <SelectorMenu
                menuRef={cityMenu.menuRef}
                isOpen={cityMenu.isOpen}
                ariaLabel="Filter by city"
                selectedValue={city}
                selectedLabel={city || 'All cities'}
                options={cityOptions}
                menuClassName="max-h-72 overflow-y-auto"
                showDescriptions
                onToggle={cityMenu.toggleMenu}
                onSelect={(value) => {
                  setCity(value);
                  setPage(1);
                  setExpandedActivityId(null);
                  cityMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
              <SelectorMenu
                menuRef={cityAddressMenu.menuRef}
                isOpen={cityAddressMenu.isOpen}
                ariaLabel="City address to match"
                selectedValue={cityAddress}
                selectedLabel={
                  cityAddressOptions.find(
                    (option) => option.value === cityAddress,
                  )?.label ?? 'City in pickup'
                }
                options={cityAddressOptions}
                disabled={!city}
                onToggle={cityAddressMenu.toggleMenu}
                onSelect={(value) => {
                  setCityAddress(value as CityAddressFilter);
                  setPage(1);
                  setExpandedActivityId(null);
                  cityAddressMenu.closeMenu();
                }}
                wrapperClassName={`w-full ${city ? '' : 'max-sm:hidden'}`}
              />

              <div className="relative max-sm:order-first">
                {/* <SearchOutlinedIcon sx={{ fontSize: 16 }} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /> */}
                <InputControl
                  type="text"
                  value={searchTerm}
                  onChange={(event) => {
                    setSearchTerm(event.target.value);
                    setPage(1);
                    setExpandedActivityId(null);
                  }}
                  placeholder="Search rider, driver, destination, user ID, or driver ID"
                  className="input-corporate rounded-full"
                  style={{ paddingLeft: '2.6rem' }}
                />
                <EcorideSearchIcon
                  sx={{ fontSize: 16 }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setStatus('all');
                  setPaymentMethod('all');
                  setCity('');
                  setCityAddress('pickup');
                  setScheduleFilter('all');
                  setFunnelStage('all');
                  setSearchTerm('');
                  setPeriod({
                    preset: 'month',
                    from: '',
                    to: '',
                  });
                  setPage(1);
                  setExpandedActivityId(null);
                }}
                className="h-9 rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground hover:bg-muted max-sm:h-11"
              >
                Reset
              </button>
            </div>

            <AdminPeriodSelector
              label={showFunnel ? 'Ride requests' : 'Ride activity'}
              value={period}
              onChange={(next) => {
                setPeriod(next);
                setPage(1);
                setExpandedActivityId(null);
              }}
            />
            {showFunnel && (
              <SelectorMenu
                {...scheduleMenu}
                onToggle={scheduleMenu.toggleMenu}
                ariaLabel="Filter request scheduling"
                selectedLabel={
                  scheduleFilter === 'all'
                    ? 'Instant and scheduled requests'
                    : scheduleFilter === 'instant'
                      ? 'Instant requests'
                      : 'Scheduled requests'
                }
                options={[
                  {
                    value: 'all',
                    label: 'Instant and scheduled requests',
                  },
                  {
                    value: 'instant',
                    label: 'Instant requests',
                  },
                  {
                    value: 'scheduled',
                    label: 'Scheduled requests',
                  },
                ]}
                onSelect={(value) => {
                  setScheduleFilter(value as typeof scheduleFilter);
                  setPage(1);
                  setExpandedActivityId(null);
                  scheduleMenu.closeMenu();
                }}
              />
            )}
          </DataCardHeader>

          {showFunnel && (
            <RideFunnelSection
              query={funnelQuery}
              invalidPeriod={bounds.error}
              stage={funnelStage}
              onStageChange={(stage) => {
                setFunnelStage(stage);
                setPage(1);
                setExpandedActivityId(null);
              }}
            />
          )}

          {bounds.error ||
          (showFunnel && !funnelQuery.isSuccess) ? null : query.isLoading ? (
            <div className="p-6 text-xs text-muted-foreground max-sm:px-0">
              Loading rides activity...
            </div>
          ) : query.isError ? (
            <div
              className="p-6 text-xs text-red-600 max-sm:px-0"
              role="alert"
            >
              Failed to load rides activity.
            </div>
          ) : displayedActivity.length === 0 ? (
            <div className="rounded-md border border-dashed border-border max-sm:!rounded-none max-sm:border-0 p-10 text-center text-xs text-muted-foreground">
              No ride activity found for this filter set.
            </div>
          ) : (
            <ResponsiveDataSurface
              mobile={displayedActivity.map((item) => {
                const entityId =
                  item.activityType === 'ride'
                    ? item.ride.id
                    : item.estimate.id;
                const activityId = `${item.activityType}:${entityId}`;
                const isExpanded = expandedActivityId === activityId;
                const toggleRow = () =>
                  setExpandedActivityId((current) =>
                    current === activityId ? null : activityId,
                  );

                if (item.activityType === 'estimate') {
                  const estimate = item.estimate;
                  return (
                    <div
                      key={activityId}
                      className="admin-mobile-data-card cursor-pointer"
                      onClick={toggleRow}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {estimate.riderId ? (
                            <button
                              type="button"
                              className="admin-touch-target inline-flex items-center text-left text-xs font-medium text-blue-600 underline decoration-blue-400 underline-offset-2"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleSelectRider(estimate.riderId);
                              }}
                            >
                              {estimate.riderName || 'Unknown rider'}
                            </button>
                          ) : (
                            <p className="admin-text-body font-medium">
                              {estimate.riderName || 'Unknown rider'}
                            </p>
                          )}
                          <p className="admin-text-caption">
                            {estimate.nearbyDrivers?.length
                              ? `${estimate.nearbyDrivers.length} nearby drivers`
                              : 'No nearby drivers'}
                          </p>
                        </div>
                        <div
                          className="flex shrink-0 items-center gap-2"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <EstimateStatusBadges estimate={estimate} />
                          <RowActionsMenu
                            items={getEstimateActionItems(
                              activityId,
                              isExpanded,
                            )}
                          />
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2">
                        <div>
                          <p className="admin-mobile-stat-label">
                            Initiated At
                          </p>
                          <p className="admin-mobile-stat-value font-mono">
                            {formatDate(item.occurredAt)}
                          </p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Ride Type</p>
                          <p className="admin-mobile-stat-value">
                            Ecoride Fast
                          </p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Fare</p>
                          <p className="admin-mobile-stat-value font-medium">
                            {formatMoney(estimate.ecorideFastFare)}
                          </p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Distance</p>
                          <p className="admin-mobile-stat-value">
                            {formatDistance(
                              estimate.estimatedDistanceMeters,
                              2,
                            )}
                          </p>
                        </div>
                      </div>
                      {isExpanded ? (
                        <div
                          className="mt-3 border-t border-border"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <EstimateDetailsPanel estimate={estimate} />
                        </div>
                      ) : null}
                    </div>
                  );
                }

                const ride = item.ride;
                const {
                  driver,
                  displayedStatus,
                  rideTerminatedAt,
                  ridePickupAt,
                  actualEtaMinutes,
                } = getRideRowState(ride);
                return (
                  <div
                    key={activityId}
                    className="admin-mobile-data-card cursor-pointer"
                    onClick={toggleRow}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          className="admin-touch-target inline-flex items-center text-left text-xs font-medium text-blue-600 underline decoration-blue-400 underline-offset-2"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleSelectRider(ride.riderId);
                          }}
                        >
                          {ride.riderName || 'Unknown rider'}
                        </button>
                        <p className="admin-text-caption">
                          Driver:{' '}
                          {driver.id && driver.name ? (
                            <Link
                              to={`/drivers/${driver.id}`}
                              className="admin-touch-target inline-flex items-center font-medium text-blue-600 underline decoration-blue-400 underline-offset-2"
                              onClick={(event) => event.stopPropagation()}
                            >
                              {driver.name}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </p>
                        {driver.isPrevious ? (
                          <p className="admin-text-badge text-amber-700">
                            Previous assignment
                          </p>
                        ) : null}
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-2"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <RideLiveStatusCell
                          rideId={ride.id}
                          status={ride.status ?? ''}
                          label={displayedStatus}
                          pillClassName={statusPill(ride.status)}
                          liveRideIds={liveRideIds}
                          enabled={canCompleteRides}
                        />
                        <RowActionsMenu
                          items={getRideActionItems(
                            ride,
                            activityId,
                            isExpanded,
                          )}
                        />
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2">
                      <div>
                        <p className="admin-mobile-stat-label">Initiated At</p>
                        <p className="admin-mobile-stat-value font-mono">
                          {formatDate(item.occurredAt)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Accepted At</p>
                        <p className="admin-mobile-stat-value font-mono">
                          {formatDate(ride.acceptedAt)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Pickup At</p>
                        <p className="admin-mobile-stat-value font-mono">
                          {formatDate(ridePickupAt)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Finalised At</p>
                        <p className="admin-mobile-stat-value font-mono">
                          {formatDate(rideTerminatedAt)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Ride Type</p>
                        <p className="admin-mobile-stat-value">
                          {formatRideType(ride.rideType)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Fare / Payment Method
                        </p>
                        <p className="admin-mobile-stat-value font-medium">
                          {formatMK(getRideFare(ride))}
                        </p>
                        <p className={statusPill(ride.paymentStatus)}>
                          {getPaymentTypeLabel(ride)}
                        </p>
                      </div>
                      <div className="col-span-2">
                        <p className="admin-mobile-stat-label">
                          Distance / ETA
                        </p>
                        <p className="admin-mobile-stat-value">
                          <span className="font-medium">
                            {ride.actualDistanceMeters == null
                              ? formatDistance(ride.estimatedDistanceMeters, 2)
                              : formatDistance(ride.actualDistanceMeters, 2)}
                            <RideLiveDistanceDelta
                              rideId={ride.id}
                              status={ride.status ?? ''}
                              estimatedDistanceMeters={
                                ride.estimatedDistanceMeters
                              }
                              actualDistanceMeters={ride.actualDistanceMeters}
                              liveRideIds={liveRideIds}
                              enabled={canCompleteRides}
                            />
                          </span>
                          {' · '}
                          {ride.etaMinutes == null ? '—' : actualEtaMinutes}
                        </p>
                      </div>
                    </div>
                    {isExpanded ? (
                      <div
                        className="mt-3 border-t border-border"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <RideDetailsPanel
                          ride={ride}
                          logOnly={logOnly}
                          speedLogOnly={speedLogOnly}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
              desktop={
                <TableSurface id="table-rides-activity-log">
                  <StandardTable
                    sortMode="server"
                    sort={sort}
                    onSortChange={(next) => {
                      setSort(next);
                      setPage(1);
                      setExpandedActivityId(null);
                    }}
                  >
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell
                          sortKey="rider"
                          className="w-[136px]"
                        >
                          Rider Name
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="driver"
                          className="w-[136px]"
                        >
                          Driver Name
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="status"
                          className="w-[148px]"
                        >
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="activity"
                          className="w-[120px]"
                        >
                          Initiated At
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="accepted"
                          className="w-[120px]"
                        >
                          Accepted At
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="cancelled"
                          className="w-[120px]"
                        >
                          Pickup At
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="cancelled"
                          className="w-[120px]"
                        >
                          Finalised At
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="ride_type"
                          className="w-[102px]"
                        >
                          Ride Type
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="fare"
                          className="w-[136px]"
                        >
                          Fare / Payment Method
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="distance"
                          className="w-[102px]"
                        >
                          Distance / ETA
                        </StandardHeadCell>
                        {/* <StandardHeadCell sortKey="eta" className="w-[90px]">
                      ETA
                    </StandardHeadCell> */}
                        <StandardHeadCell
                          sortable={false}
                          className={TABLE_STYLE_ROW_ACTIONS}
                        >
                          Actions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {displayedActivity.map((item) => {
                        const entityId =
                          item.activityType === 'ride'
                            ? item.ride.id
                            : item.estimate.id;
                        const activityId = `${item.activityType}:${entityId}`;
                        const isExpanded = expandedActivityId === activityId;

                        if (item.activityType === 'estimate') {
                          const estimate = item.estimate;
                          return (
                            <Fragment key={activityId}>
                              <tr
                                className="cursor-pointer text-xs hover:bg-muted/40"
                                onClick={() =>
                                  setExpandedActivityId((current) =>
                                    current === activityId ? null : activityId,
                                  )
                                }
                              >
                                <td className="px-4 py-2 text-foreground">
                                  {estimate.riderId ? (
                                    <button
                                      type="button"
                                      className="text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        handleSelectRider(estimate.riderId);
                                      }}
                                    >
                                      {estimate.riderName || 'Unknown rider'}
                                    </button>
                                  ) : (
                                    estimate.riderName || 'Unknown rider'
                                  )}
                                </td>
                                <td className="px-4 py-2 text-muted-foreground">
                                  {estimate.nearbyDrivers?.length
                                    ? `${estimate.nearbyDrivers.length} nearby`
                                    : '—'}
                                </td>
                                <td className="px-4 py-2">
                                  <EstimateStatusBadges estimate={estimate} />
                                </td>
                                <td
                                  data-sort-type="date"
                                  data-sort-value={item.occurredAt ?? ''}
                                  className="px-4 py-2 font-mono text-xs text-muted-foreground"
                                >
                                  {formatDate(item.occurredAt)}
                                </td>
                                <td className="px-4 py-2 text-muted-foreground">
                                  —
                                </td>
                                <td className="px-4 py-2 text-muted-foreground">
                                  —
                                </td>
                                <td className="px-4 py-2 text-muted-foreground">
                                  —
                                </td>
                                <td className="px-4 py-2 text-muted-foreground">
                                  Ecoride Fast
                                </td>
                                <td className="px-4 py-2 font-medium text-foreground">
                                  {formatMoney(estimate.ecorideFastFare)}
                                </td>
                                <td className="px-4 py-2 text-foreground">
                                  {formatDistance(
                                    estimate.estimatedDistanceMeters,
                                    2,
                                  )}
                                </td>
                                {/* <td className="px-4 py-2 text-muted-foreground">—</td> */}
                                <td className="sticky-actions-cell px-4 py-2 text-right">
                                  <RowActionsMenu
                                    items={getEstimateActionItems(
                                      activityId,
                                      isExpanded,
                                    )}
                                  />
                                </td>
                              </tr>
                              {isExpanded ? (
                                <tr className="bg-muted/30">
                                  <td
                                    className="p-0 text-xs text-muted-foreground"
                                    colSpan={10}
                                  >
                                    <EstimateDetailsPanel estimate={estimate} />
                                  </td>
                                </tr>
                              ) : null}
                            </Fragment>
                          );
                        }

                        const ride = item.ride;
                        const {
                          driver,
                          displayedStatus,
                          rideTerminatedAt,
                          ridePickupAt,
                          actualEtaMinutes,
                        } = getRideRowState(ride);

                        return (
                          <Fragment key={activityId}>
                            <tr
                              className="cursor-pointer text-xs hover:bg-muted/40"
                              onClick={() =>
                                setExpandedActivityId((current) =>
                                  current === activityId ? null : activityId,
                                )
                              }
                            >
                              <td className="px-4 py-2 text-foreground">
                                <button
                                  type="button"
                                  className="text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    handleSelectRider(ride.riderId);
                                  }}
                                >
                                  {ride.riderName || 'Unknown rider'}
                                </button>
                              </td>
                              <td className="px-4 py-2 text-muted-foreground">
                                {driver.id && driver.name ? (
                                  <Link
                                    to={`/drivers/${driver.id}`}
                                    className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                                    onClick={(event) => event.stopPropagation()}
                                  >
                                    {driver.name}
                                  </Link>
                                ) : (
                                  '—'
                                )}
                                {driver.isPrevious ? (
                                  <span className="mt-0.5 block text-[10px] text-amber-700">
                                    Previous assignment
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-4 py-2">
                                <RideLiveStatusCell
                                  rideId={ride.id}
                                  status={ride.status ?? ''}
                                  label={displayedStatus}
                                  pillClassName={statusPill(ride.status)}
                                  liveRideIds={liveRideIds}
                                  enabled={canCompleteRides}
                                />
                              </td>
                              <td
                                data-sort-type="date"
                                data-sort-value={item.occurredAt ?? ''}
                                className="px-4 py-2 font-mono text-xs text-muted-foreground"
                              >
                                {formatDate(item.occurredAt)}
                              </td>
                              <td
                                data-sort-type="date"
                                data-sort-value={ride.acceptedAt ?? ''}
                                className="px-4 py-2 font-mono text-xs text-muted-foreground"
                              >
                                {formatDate(ride.acceptedAt)}
                              </td>
                              <td
                                data-sort-type="date"
                                data-sort-value={ridePickupAt ?? ''}
                                className="px-4 py-2 font-mono text-xs text-muted-foreground"
                              >
                                {formatDate(ridePickupAt)}
                              </td>
                              <td
                                data-sort-type="date"
                                data-sort-value={rideTerminatedAt ?? ''}
                                className="px-4 py-2 font-mono text-xs text-muted-foreground"
                              >
                                {formatDate(rideTerminatedAt)}
                              </td>
                              <td className="px-4 py-2 text-muted-foreground">
                                {formatRideType(ride.rideType)}
                              </td>
                              <td className="px-4 py-2 text-foreground">
                                <p className="text-xs mb-1 font-medium">
                                  {formatMK(getRideFare(ride))}
                                </p>
                                <p className={statusPill(ride.paymentStatus)}>
                                  {getPaymentTypeLabel(ride)}
                                </p>
                              </td>
                              <td className="px-4 py-2 text-foreground">
                                <p className="text-xs font-medium">
                                  {ride.actualDistanceMeters == null
                                    ? formatDistance(
                                        ride.estimatedDistanceMeters,
                                        2,
                                      )
                                    : formatDistance(
                                        ride.actualDistanceMeters,
                                        2,
                                      )}

                                  <RideLiveDistanceDelta
                                    rideId={ride.id}
                                    status={ride.status ?? ''}
                                    estimatedDistanceMeters={
                                      ride.estimatedDistanceMeters
                                    }
                                    actualDistanceMeters={
                                      ride.actualDistanceMeters
                                    }
                                    liveRideIds={liveRideIds}
                                    enabled={canCompleteRides}
                                  />
                                </p>
                                <p className="text-xs">
                                  {ride.etaMinutes == null
                                    ? '—'
                                    : actualEtaMinutes}
                                </p>
                              </td>
                              {/* <td className="px-4 py-2 text-muted-foreground">
                          </td> */}
                              <td className="sticky-actions-cell px-4 py-2 text-right">
                                <RowActionsMenu
                                  items={getRideActionItems(
                                    ride,
                                    activityId,
                                    isExpanded,
                                  )}
                                />
                              </td>
                            </tr>
                            {isExpanded ? (
                              <tr className="bg-muted/30">
                                <td
                                  className="p-0 text-xs text-muted-foreground"
                                  colSpan={10}
                                >
                                  <RideDetailsPanel
                                    ride={ride}
                                    logOnly={logOnly}
                                    speedLogOnly={speedLogOnly}
                                  />
                                </td>
                              </tr>
                            ) : null}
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
            page={page}
            totalPages={totalPages}
            canPrev={page > 1}
            canNext={page < totalPages}
            onPrev={() => {
              setPage((current) => Math.max(1, current - 1));
              setExpandedActivityId(null);
            }}
            onNext={() => {
              setPage((current) => Math.min(totalPages, current + 1));
              setExpandedActivityId(null);
            }}
            pageSize={pageSize}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
              setExpandedActivityId(null);
            }}
            pageSizeOptions={[10, 20, 50, 100]}
            totalCount={totalCount}
          />
        </DataCard>
      )}

      {ridePendingReassignment && (
        <RideReassignmentDialog
          mode={dispatchMode}
          ride={ridePendingReassignment}
          onClose={() => setRidePendingReassignment(null)}
          onReassigned={() => {
            setRidePendingReassignment(null);
            setExpandedActivityId(null);
            setDeletionNotice(
              dispatchMode === 'redispatch'
                ? 'Fresh dispatch started. Previous offers remain in the ride log.'
                : 'Replacement driver offer requested. Dispatch continues until a driver accepts.',
            );
            void queryClient.invalidateQueries();
          }}
        />
      )}
      {ridePendingRatingCharge && (
        <RideCancellationRatingDialog
          ride={ridePendingRatingCharge}
          onClose={() => setRidePendingRatingCharge(null)}
          onCharged={() => {
            setRidePendingRatingCharge(null);
            setDeletionNotice('Cancellation rating charged to the driver.');
            void queryClient.invalidateQueries();
          }}
        />
      )}
      {ridePendingCancellation && (
        <RideCancellationDialog
          ride={ridePendingCancellation}
          onClose={() => setRidePendingCancellation(null)}
          onCancelled={() => {
            setRidePendingCancellation(null);
            setExpandedActivityId(null);
            setDeletionNotice(
              'Ride cancelled. The ride record remains in history.',
            );
            void queryClient.invalidateQueries();
          }}
        />
      )}
      {ridePendingDeletion ? (
        <RideDeletionDialog
          ride={ridePendingDeletion}
          onClose={() => setRidePendingDeletion(null)}
          onDeleted={(driverReleased) => {
            setRidePendingDeletion(null);
            setExpandedActivityId(null);
            setDeletionNotice(
              driverReleased
                ? 'Ride deleted. The driver was also returned from On Trip to Online.'
                : 'Ride and all linked records were permanently deleted.',
            );
            void queryClient.invalidateQueries({
              queryKey: ['adminRidesActivity'],
            });
            void queryClient.invalidateQueries({
              queryKey: ['adminDashboard'],
            });
            void queryClient.invalidateQueries({
              queryKey: ['adminLiveRides'],
            });
          }}
        />
      ) : null}
      {ridePendingCompletion ? (
        <RideCompletionDialog
          ride={ridePendingCompletion}
          onClose={() => setRidePendingCompletion(null)}
          onCompleted={(response) => {
            setRidePendingCompletion(null);
            setExpandedActivityId(null);
            const debtNotice =
              response.resultingDebt > 0
                ? ` Rider RideHub debt is now ${formatMK(response.resultingDebt)}.`
                : '';
            setDeletionNotice(
              `Ride completed. Charged ${formatMK(response.chargedFare)} (booked ${formatMK(response.bookedFare)}).${debtNotice}`,
            );
            void queryClient.invalidateQueries({
              queryKey: ['adminRidesActivity'],
            });
          }}
        />
      ) : null}
      {ridePendingCashCorrection ? (
        <RideCashCorrectionDialog
          ride={ridePendingCashCorrection}
          onClose={() => setRidePendingCashCorrection(null)}
          onCorrected={(response) => {
            setRidePendingCashCorrection(null);
            setExpandedActivityId(null);
            const balanceNotice =
              response.riderDebtAdded > 0
                ? ` Rider RideHub debt added: ${formatMK(response.riderDebtAdded)}.`
                : response.riderCreditAdded > 0
                  ? ` Rider credited ${formatMK(response.riderCreditAdded)}.`
                  : '';
            setDeletionNotice(
              `Cash correction recorded. ${formatMK(response.walletRefunded)} refunded to the rider wallet; driver ledger adjusted by ${formatMK(response.driverLedgerAdjustment)}.${balanceNotice}`,
            );
            void queryClient.invalidateQueries({
              queryKey: ['adminRidesActivity'],
            });
          }}
        />
      ) : null}
      {selectedRiderId ? (
        <RiderDetailsDialog
          riderId={selectedRiderId}
          onClose={() => handleSelectRider(null)}
        />
      ) : null}
    </div>
  );
}
