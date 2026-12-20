import {
  compareFilterValues,
  filterCombinations,
  unionPage,
} from '../../utils/filter-union';
import { CoordinateLink } from '../../components/coordinate-link';
import {
  DetailSection,
  RideFareEvidence,
  getPaymentTypeLabel,
} from '../../components/ride-fare-evidence';
import { RideFunnelSection } from '../../components/ride-funnel-section';
import { ScrollableTabNav } from '../../components/scrollable-tab-nav';
import { useRidePeriodMetrics } from '../../hooks/use-ride-period-metrics';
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
import { type RowActionItem } from '@/components/row-actions-menu';
import { ActualDropoffDetails } from '../../components/actual-dropoff-details';
import { DetailItem } from '../../components/detail-item';
import RideRouteSnapshotMap from '../../components/maps/ride-route-snapshot-map';
import {
  PHASE_ROUTE_COLORS,
  buildFallbackRouteSnapshotFromLiveRide,
  cancelledBeforePickup,
  mergeRouteSnapshotWithFallback,
  selectWithdrawalSegment,
  withSolePreviousDriverAcceptanceLeg,
} from '../../utils/ride-route-snapshot';
import {
  countCompletedRideStops,
  formatRideStopLabel,
  formatRideStopStatus,
  orderRideStops,
} from '../../utils/ride-stops';
import { AdminRideBookingDialog } from '../../components/admin-ride-booking-dialog';
import { PendingRideBookingDialog } from '../../components/pending-ride-booking-dialog';
import { PendingRideBookingsSection } from '../../components/pending-ride-bookings-section';
import { getPendingBookings } from '../../admin-bookings-api';
import {
  RIDE_LIVE_STATUSES,
  LIVE_TELEMETRY_STALE_MS,
  RideDistanceCell,
  useRideLiveTelemetry,
  RideLiveStatusCell,
} from '../../components/ride-live-status-cell';
import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { isCorporatePortal } from '../../config/portal-scope';
import { LiveRides } from './live-rides';
import { Dispatching, useDispatchBadge, useLiveDispatches } from './live-dispatches';
import { reportingParams, reportingView } from './live-dispatch-query';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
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
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  createAdminRideTrackingLink,
  getAdminRideRouteSnapshot,
  getAdminRideSpeedLog,
  getRideActivity,
  getRideFunnel,
  getRidePaymentStatus,
  type GetRideActivityQuery,
  type AdminEstimateActivity,
  type AdminRideActivityItem,
  type AdminLiveRide,
  type AdminAutomaticTripDetectionStep,
  type AdminRideDriverAssignment,
  type AdminRideDispatchOffer,
  type AdminRideSpeedLog,
  type AdminRideSpeedLogMarker,
  type AdminRideSpeedLogPoint,
  type AdminRideSpeedLogTimeSeries,
  getUserFacingError,
} from '../../api';
import {
  cancellationActor,
  deduplicateRideAdjustments,
  formatDriverCancellationCode,
  formatDriverCancellationRating,
  formatDriverCancellationReason,
  formatDriverColumnHeader,
  formatDriverDrivenToPickup,
  formatDriverWaitAtPickup,
  formatPreviousAssignmentEndNoun,
  formatRideCancellationPenalty,
  formatRiderCancellationPenalty,
  normalizeDriverAssignments,
  rideCancellationReason,
  selectPreviousDriverAssignment,
  shouldShowMultiDriverCancellationRating,
  shouldShowMultiDriverDrivenToPickup,
  shouldShowMultiDriverRiderPenalty,
} from '../../utils/multi-driver-ride-details';
import {
  buildDispatchOfferLifecycle,
  formatDispatchLifecycleEventTime,
  matchDispatchOfferAssignments,
  observedWaitSeconds,
  type DispatchLifecycleEvent,
  type DispatchOfferLifecycle,
} from '../../utils/dispatch-queue-lifecycle';
import {
  getRideStatusPresentation,
  rideStatusFilterOptions,
  type RideStatusFilter,
} from '../../utils/ride-status';
import { openExternalTrackingLink } from '../../utils/external-tracking-link';
import {
  ClickableSelectorTab,
  DataCard,
  DataCardHeader,
  DataPagination,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  RiderDetailsDialog,
  SearchInputControl,
  SelectorMenu,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TABLE_NUMERIC_CELL,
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
import { EcorideAddIcon } from '@/icons-barrel';
import { useAuth } from '../../context/auth-context';
import { RideDeletionDialog } from '../../components/ride-deletion-dialog';
import { RideCompletionDialog } from '../../components/ride-completion-dialog';
import { RidePassengersPanel } from '../../components/ride-passengers-panel';
import { getRidePassengerDisplay } from '../../utils/ride-passenger-display';
import {
  RideCashCorrectionDialog,
  canCorrectCashOvercharge,
} from '../../components/ride-cash-correction-dialog';
import {
  RideCancellationDialog,
  canCancelRide,
} from '../../components/ride-cancellation-dialog';
import {
  RideStartDialog,
  canAdminStartRide,
} from '../../components/ride-start-dialog';
import { RideStopRecordDialog } from '../../components/ride-stop-record-dialog';
import {
  getNextRecordableRideStop,
  type NextRecordableRideStop,
} from '../../utils/ride-stop-record';
import {
  RideRestoreDialog,
  canRestoreCancelledRide,
} from '../../components/ride-restore-dialog';
import {
  RideCancellationRatingDialog,
  canChargeCancellationRating,
} from '../../components/ride-cancellation-rating-dialog';
import { hasAdminTier, hasAnyAdminTier } from '../../utils/admin-access';
import { describeRideRestore } from '../../utils/ride-restore';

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
      {/* Same pill as the Accepted status. */}
      <StatusPill status="accepted">Live</StatusPill>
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
type SpeedLogMetric = 'time' | 'distance';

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

type SpeedLogTimeDatum = {
  seconds: number;
  approachKmh?: number | null;
  tripKmh?: number | null;
  /** Clock time of the bucket's last sample. */
  at?: string;
};

/**
 * True when two consecutive time buckets are a tracking gap: a step wider than
 * max(2 × bucketSeconds, 30 s). A derived series (bucketSeconds 0) has no bucket size and a
 * stopped vehicle adds no distance points, so it never breaks.
 */
function isSpeedLogTimeGap(
  previousSeconds: number,
  nextSeconds: number,
  bucketSeconds: number,
): boolean {
  return (
    bucketSeconds > 0 &&
    nextSeconds - previousSeconds > Math.max(2 * bucketSeconds, 30)
  );
}

/**
 * Plots one phase of the time view from `offsetSeconds`, inserting a null at each tracking
 * gap so the line breaks there (connectNulls={false}) instead of bridging it.
 */
function speedLogTimeSeries(
  series: AdminRideSpeedLogTimeSeries,
  offsetSeconds: number,
  key: 'approachKmh' | 'tripKmh',
): SpeedLogTimeDatum[] {
  const data: SpeedLogTimeDatum[] = [];
  series.points.forEach((point, index) => {
    const previous = series.points[index - 1];
    if (
      previous &&
      isSpeedLogTimeGap(
        previous.elapsedSeconds,
        point.elapsedSeconds,
        series.bucketSeconds,
      )
    )
      data.push({
        seconds:
          offsetSeconds + previous.elapsedSeconds + series.bucketSeconds / 2,
        [key]: null,
      });
    data.push({
      seconds: offsetSeconds + point.elapsedSeconds,
      [key]: point.avgSpeedKmh,
      at: point.lastSampleAt,
    });
  });
  return data;
}

/** Elapsed time as m:ss, or h:mm:ss from one hour. */
function formatSpeedLogElapsed(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
    : `${minutes}:${rest}`;
}

const SPEED_LOG_TIME_TICK_STEPS = [60, 120, 300, 600, 900, 1800, 3600, 7200];

/** The whole-minute tick step that keeps the axis to about eight labels. */
function speedLogTimeStep(axisMaxSeconds: number): number {
  return (
    SPEED_LOG_TIME_TICK_STEPS.find(
      (candidate) => axisMaxSeconds / candidate <= 8,
    ) ?? SPEED_LOG_TIME_TICK_STEPS[SPEED_LOG_TIME_TICK_STEPS.length - 1]
  );
}

/** Ticks from 0 to the axis end; the axis end is a multiple of the step. */
function speedLogTimeTicks(axisMaxSeconds: number): number[] {
  const step = speedLogTimeStep(axisMaxSeconds);
  return Array.from(
    { length: Math.floor(axisMaxSeconds / step) + 1 },
    (_, index) => index * step,
  );
}

const SPEED_LOG_MARKER_LABELS: Record<AdminRideSpeedLogMarker['type'], string> =
  {
    pickup: 'Pickup',
    auto_pickup: 'Auto-pickup',
    dropoff: 'Drop-off',
    auto_dropoff: 'Auto-drop-off',
  };

function isPickupMarker(marker: AdminRideSpeedLogMarker): boolean {
  return marker.type === 'pickup' || marker.type === 'auto_pickup';
}

/**
 * Pickup or drop-off detection for the ride panel: Automatic or Manual, the automatic
 * boundary time, attempts with the broken ones, and the last cancel reason.
 */
function automaticTripStepLabel(
  step: AdminAutomaticTripDetectionStep,
  happened: boolean,
): string {
  const parts: string[] = [];
  if (step.automatic) parts.push('Automatic');
  else if (happened) parts.push('Manual');
  if (step.automatic && step.boundaryUtc)
    parts.push(formatDate(step.boundaryUtc));
  if (step.attempts != null)
    parts.push(
      `${step.attempts} ${step.attempts === 1 ? 'attempt' : 'attempts'}, ${step.brokenAttempts ?? 0} broken`,
    );
  if (step.lastCancelReason)
    parts.push(`Last cancel: ${step.lastCancelReason}`);
  return parts.join(' · ') || '—';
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
  const [metric, setMetric] = useState<SpeedLogMetric>('time');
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

  // An API without the `time` field (older build) opens the distance view and disables
  // "Time-based". A null `time` is the current API with no samples yet.
  const tripTime = log?.time ?? undefined;
  const approachTime = showApproach ? (approach.time ?? undefined) : undefined;
  const timeUnavailable =
    !!log && log.time === undefined && !log.approach?.time;
  const isTime = metric === 'time' && !timeUnavailable;
  const hasTimePoints =
    !!tripTime?.points.length || !!approachTime?.points.length;
  const isApproximate = !!tripTime?.isDerived || !!approachTime?.isDerived;
  const viewItems: RowActionItem[] = [
    {
      label: isTime ? '✓ Time-based' : 'Time-based',
      disabled: timeUnavailable,
      onSelect: () => setMetric('time'),
    },
    {
      label: isTime ? 'Distance-based' : '✓ Distance-based',
      onSelect: () => setMetric('distance'),
    },
  ];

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

  // The trip sits at its real start after acceptance, so a wait at pickup shows as a gap.
  // Without two usable origins it follows the approach directly.
  const originGapSeconds =
    approachTime && tripTime
      ? (Date.parse(tripTime.startedAt) - Date.parse(approachTime.startedAt)) /
        1000
      : Number.NaN;
  const timeOffset = approachTime
    ? Math.max(
        approachTime.durationSeconds,
        Number.isFinite(originGapSeconds) ? originGapSeconds : 0,
      )
    : 0;
  const tripTimeAxis =
    tripTime?.points.length || !approachTime
      ? (tripTime?.axisMaxSeconds ?? 0)
      : 0;
  const rawAxisSeconds = Math.max(
    60,
    Math.ceil((timeOffset + tripTimeAxis) / 60) * 60,
  );
  // The axis ends on a tick.
  const timeStep = speedLogTimeStep(rawAxisSeconds);
  const axisMaxSeconds = Math.ceil(rawAxisSeconds / timeStep) * timeStep;
  const timeData: SpeedLogTimeDatum[] = [
    ...(approachTime ? speedLogTimeSeries(approachTime, 0, 'approachKmh') : []),
    ...(tripTime ? speedLogTimeSeries(tripTime, timeOffset, 'tripKmh') : []),
  ];
  const timeStats = approachTime
    ? combinedSpeedStats([approachTime.stats, tripTime?.stats])
    : tripTime?.stats;
  const timePointCount =
    (tripTime?.points.length ?? 0) + (approachTime?.points.length ?? 0);
  const timeBucketSeconds =
    tripTime?.bucketSeconds ?? approachTime?.bucketSeconds ?? 0;
  const chartData: Array<SpeedLogDatum | SpeedLogTimeDatum> = isTime
    ? timeData
    : data;
  const visibleStats = isTime ? timeStats : stats;
  const visibleHasPoints = isTime ? hasTimePoints : hasPoints;
  const visibleShowApproach = isTime ? !!approachTime : showApproach;

  // Pickup and drop-off lines. A marker that cannot be placed on the visible axis is omitted.
  const markerLines = (log?.markers ?? []).flatMap((marker) => {
    let x: number | null = null;
    if (isTime) {
      const at = Date.parse(marker.occurredAtUtc);
      const tripStart = tripTime ? Date.parse(tripTime.startedAt) : Number.NaN;
      const approachStart = approachTime
        ? Date.parse(approachTime.startedAt)
        : Number.NaN;
      if (approachTime && !(at >= tripStart)) x = (at - approachStart) / 1000;
      else if (tripTime) x = timeOffset + (at - tripStart) / 1000;
    } else {
      const meters = showApproach
        ? marker.assignmentDistanceMeters
        : marker.tripDistanceMeters;
      if (meters != null) x = meters / 1000;
    }
    if (x == null || !Number.isFinite(x)) return [];
    return [
      {
        marker,
        label: SPEED_LOG_MARKER_LABELS[marker.type] ?? marker.type,
        x: Math.min(Math.max(x, 0), isTime ? axisMaxSeconds : axisMaxKm),
      },
    ];
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm max-sm:text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">
          Speed Log
          <RowActionsMenu
            triggerLabel={isTime ? 'Time-based' : 'Distance-based'}
            ariaLabel={`Speed log view: ${isTime ? 'Time-based' : 'Distance-based'}`}
            triggerClassName="btn-secondary inline-flex items-center gap-2"
            items={viewItems}
          />
          {isLive ? <StatusPill status="accepted">Live</StatusPill> : null}
          {isTime && isApproximate ? (
            <span className="text-xs font-normal text-muted-foreground">
              Approximate
            </span>
          ) : null}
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
        <DataState
          kind="loading"
          label="Loading speed log"
        />
      ) : query.isError && !log ? (
        <DataState
          kind="error"
          message="Could not load the speed log."
          onRetry={() => void query.refetch()}
        />
      ) : !visibleHasPoints ? (
        <DataState
          kind="empty"
          title={
            isLive
              ? 'No speed samples yet'
              : 'No speed log is available for this ride.'
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <DetailItem
              label="Max Speed"
              value={formatSpeed(visibleStats?.maxSpeedKmh)}
            />
            <DetailItem
              label="Min Speed"
              value={formatSpeed(visibleStats?.minSpeedKmh)}
            />
            <DetailItem
              label="Average Speed"
              value={formatSpeed(visibleStats?.averageSpeedKmh)}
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
            aria-label={
              isTime
                ? `Speed log over time: average speed in km/h ${isApproximate ? 'at the time of each distance point, approximate' : `for each ${timeBucketSeconds} s`}, ${approachTime ? 'acceptance to pickup in green, then pickup to drop-off in red' : 'pickup to drop-off'}, ${timePointCount} points, up to ${formatSpeedLogElapsed(axisMaxSeconds)}.`
                : `Speed log: average speed in km/h for each ${bucketMeters} m, ${showApproach ? 'acceptance to pickup in green, then pickup to drop-off in red' : 'pickup to drop-off'}, ${pointCount} points, up to ${axisMaxKm.toFixed(1)} km.`
            }
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <LineChart
                data={chartData}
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
                  dataKey={isTime ? 'seconds' : 'km'}
                  type="number"
                  domain={[0, isTime ? axisMaxSeconds : axisMaxKm]}
                  ticks={
                    isTime
                      ? speedLogTimeTicks(axisMaxSeconds)
                      : speedLogTicks(axisMaxKm)
                  }
                  interval="preserveStartEnd"
                  minTickGap={16}
                  tickFormatter={(value: number) =>
                    isTime ? formatSpeedLogElapsed(value) : value.toFixed(2)
                  }
                  unit={isTime ? undefined : ' km'}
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
                      | (Partial<SpeedLogDatum> & Partial<SpeedLogTimeDatum>)
                      | undefined;
                    const kmh = entry?.approachKmh ?? entry?.tripKmh;
                    if (!active || !entry || kmh == null) return null;
                    return (
                      <div className="rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground">
                        {isTime
                          ? `${formatSpeedLogElapsed(entry.seconds ?? 0)} · ${kmh.toFixed(1)} km/h · ${formatDate(entry.at)}`
                          : `${(entry.km ?? 0).toFixed(1)} km · ${kmh.toFixed(1)} km/h`}
                      </div>
                    );
                  }}
                />
                {visibleShowApproach ? <Legend /> : null}
                {markerLines.map(({ marker, label, x }) => (
                  <ReferenceLine
                    key={marker.type}
                    x={x}
                    stroke="hsl(var(--muted-foreground))"
                    strokeDasharray="3 3"
                    label={{
                      value: label,
                      // Pickup reads to the right of its line and drop-off to the left, so neither is cut at the chart edge.
                      position: isPickupMarker(marker)
                        ? 'insideTopLeft'
                        : 'insideTopRight',
                      fill: 'hsl(var(--muted-foreground))',
                      fontSize: 11,
                    }}
                  />
                ))}
                {visibleShowApproach ? (
                  <Line
                    type="linear"
                    dataKey="approachKmh"
                    name="Acceptance → pickup"
                    stroke={PHASE_ROUTE_COLORS.approach}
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
                  stroke={PHASE_ROUTE_COLORS.inProgress}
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
      <StatusPill status="estimated">Estimated</StatusPill>
      {estimate.fareAudit?.isScheduled === true && (
        <StatusPill status="scheduled">Schedule</StatusPill>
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

function DispatchOfferOutcomePills({
  offer,
  lifecycle,
}: {
  offer: AdminRideDispatchOffer;
  lifecycle: DispatchOfferLifecycle | undefined;
}) {
  if (!lifecycle) {
    return (
      <StatusPill status={offer.outcome}>
        {formatStatus(offer.outcome)}
      </StatusPill>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {lifecycle.pills.map((pill) => (
        <StatusPill
          key={pill.key}
          tone={pill.tone}
        >
          {pill.label}
        </StatusPill>
      ))}
    </span>
  );
}

function DispatchLifecycleEvents({
  events,
}: {
  events: readonly DispatchLifecycleEvent[];
}) {
  return (
    <ul className="min-w-0 space-y-0.5">
      {events.map((event) => (
        <li key={event.key} className="text-[11px] text-muted-foreground">
          <span className="mr-1 font-medium text-foreground">
            {event.label}
            {event.automatic ? ' (automatic)' : ''}
          </span>{' '}
          <span className="mr-1 font-mono">
            {formatDispatchLifecycleEventTime(event.at)}
          </span>{' '}
          {event.key !== 'arrived' && event.key !== 'admin-start' && (
            <span className="font-mono">
              <CoordinateLink
                latitude={event.latitude}
                longitude={event.longitude}
              />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Outcome pills stacked above the lifecycle event lines. */
function DispatchOfferOutcome({
  offer,
  lifecycle,
}: {
  offer: AdminRideDispatchOffer;
  lifecycle: DispatchOfferLifecycle | undefined;
}) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <DispatchOfferOutcomePills
        offer={offer}
        lifecycle={lifecycle}
      />
      {lifecycle ? <DispatchLifecycleEvents events={lifecycle.events} /> : null}
    </div>
  );
}

function DispatchQueue({ ride }: { ride: AdminLiveRide }) {
  const currentStatus = getRideStatusPresentation(ride.status);
  const offerAssignments = matchDispatchOfferAssignments(ride);
  const lifecycles = new Map<string, DispatchOfferLifecycle>();
  for (const [offerId, assignment] of offerAssignments) {
    lifecycles.set(offerId, buildDispatchOfferLifecycle(assignment));
  }
  const hasLifecycle = lifecycles.size > 0;
  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm max-sm:text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">
          Dispatch Queue
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Drivers who received this ride request, in offer order.
        </p>
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          Current ride status
          <StatusPill tone={currentStatus.tone}>{currentStatus.label}</StatusPill>
        </div>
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
                {lifecycles.has(offer.offerId) ? null : (
                  <DispatchOfferOutcomePills
                    offer={offer}
                    lifecycle={undefined}
                  />
                )}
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
                {lifecycles.has(offer.offerId) && (
                  <div className="col-span-2">
                    <p className="admin-mobile-stat-label">Outcome</p>
                    <DispatchOfferOutcome
                      offer={offer}
                      lifecycle={lifecycles.get(offer.offerId)}
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
          desktop={
            <TableSurface>
              <StandardTable
                className={`w-full ${hasLifecycle ? 'min-w-[960px]' : 'min-w-[720px]'} table-fixed text-xs`}
              >
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell
                      numeric
                      className="w-[64px]"
                    >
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
                    <StandardHeadCell
                      className={hasLifecycle ? 'w-[264px]' : 'w-[72px]'}
                    >
                      Outcome
                    </StandardHeadCell>
                    <StandardHeadCell
                      numeric
                      className="w-[72px]"
                    >
                      Distance
                    </StandardHeadCell>
                    <StandardHeadCell
                      numeric
                      className="w-[72px]"
                    >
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
                      <td className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}>
                        {offer.dispatchRound ?? 1}
                      </td>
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
                        <DispatchOfferOutcome
                          offer={offer}
                          lifecycle={lifecycles.get(offer.offerId)}
                        />
                      </td>
                      <td
                        className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-muted-foreground`}
                      >
                        {formatDistance(offer.pickupDistanceMeters)}
                      </td>
                      <td
                        className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-muted-foreground`}
                      >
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
        <DataState
          kind="empty"
          title="No dispatch offers were recorded for this ride."
        />
      )}
    </div>
  );
}

function MultiDriverDetailItem({
  label,
  assignments,
  renderValue,
  mono = false,
}: {
  label: string;
  assignments: readonly AdminRideDriverAssignment[];
  renderValue: (assignment: AdminRideDriverAssignment, index: number) => ReactNode;
  mono?: boolean;
}) {
  const gridClass =
    assignments.length >= 3
      ? 'grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x lg:grid-cols-3 lg:divide-y-0'
      : 'grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0';
  const cellPadClass =
    assignments.length >= 3
      ? 'min-w-0 py-2 first:pt-0 last:pb-0 sm:px-3 sm:first:pl-0 sm:last:pr-0 lg:py-0'
      : 'min-w-0 py-2 first:pt-0 last:pb-0 sm:py-0 sm:px-3 sm:first:pl-0 sm:last:pr-0';

  return (
    <div className="col-span-full">
      <DetailItem
        label={label}
        mono={mono}
        value={
          <div className={gridClass}>
            {assignments.map((assignment, index) => (
              <div
                key={`${assignment.driverId}-${assignment.sequence}-${index}`}
                className={cellPadClass}
              >
                <p className="mb-0.5 font-sans text-[11px] font-medium text-muted-foreground">
                  {formatDriverColumnHeader(assignment, index)}
                </p>
                <div className="min-w-0 break-words">
                  {renderValue(assignment, index)}
                </div>
              </div>
            ))}
          </div>
        }
      />
    </div>
  );
}

function CancellationActor({
  ride,
  assignment,
}: {
  ride: AdminLiveRide;
  assignment?: AdminRideDriverAssignment;
}) {
  const { role, id, name } = cancellationActor(ride, assignment);
  if (!name) return role;
  if (!id) return `${role} · ${name}`;
  return (
    <>
      {role} ·{' '}
      <Link
        to={
          role === 'Rider'
            ? `/riders?riderId=${encodeURIComponent(id)}`
            : `/drivers/${encodeURIComponent(id)}`
        }
        className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
      >
        {name}
      </Link>
    </>
  );
}

function RideDetailsPanel({
  ride,
  liveRideIds,
  logOnly = false,
  speedLogOnly = false,
}: {
  ride: AdminLiveRide;
  liveRideIds: readonly string[];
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
  const { location: live, distance } = useRideLiveTelemetry(
    ride,
    liveRideIds,
    !logOnly && !speedLogOnly && isLiveTrip,
  );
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

  const beforePickup = cancelledBeforePickup(ride);
  const rideAverageSpeedKmh = useMemo(() => {
    if (beforePickup || ride.actualDistanceMeters == null) return null;
    const distanceKm = ride.actualDistanceMeters / 1000;
    const durationHours = (ride.actualDurationSeconds ?? 0) / 3600;
    if (durationHours <= 0) return null;
    return distanceKm / durationHours;
  }, [beforePickup, ride.actualDistanceMeters, ride.actualDurationSeconds]);

  const routeSnapshotQuery = useQuery({
    queryKey: [...adminQueryKeys.rideActivity.all, 'routeSnapshot', ride.id],
    queryFn: ({ signal }) => getAdminRideRouteSnapshot(ride.id, signal),
    enabled: !logOnly && !speedLogOnly,
    refetchInterval: isLiveTrip ? adminPollingTiers.realtime : false,
    refetchIntervalInBackground: false,
    staleTime: isLiveTrip
      ? adminPollingTiers.realtime
      : adminPollingTiers.standard,
    retry: shouldRetryAdminQuery,
    placeholderData: (previous) => previous,
  });

  const fallbackRouteSnapshot = useMemo(
    () => buildFallbackRouteSnapshotFromLiveRide(ride),
    [ride],
  );
  const resolvedRouteSnapshot = useMemo(
    () =>
      withSolePreviousDriverAcceptanceLeg(
        mergeRouteSnapshotWithFallback(
          routeSnapshotQuery.data?.rideId === ride.id
            ? routeSnapshotQuery.data
            : undefined,
          fallbackRouteSnapshot,
        ),
        ride.driverId,
      ),
    [fallbackRouteSnapshot, ride.driverId, ride.id, routeSnapshotQuery.data],
  );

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
  const driverAssignments = normalizeDriverAssignments(ride);
  const isMultiDriver = driverAssignments.length > 1;
  const waitSeconds = observedWaitSeconds(
    isMultiDriver ? undefined : driverAssignments[0],
    ride.driverWaitSeconds ?? null,
  );
  const previousAssignment = selectPreviousDriverAssignment(ride);
  const withdrawal = selectWithdrawalSegment(
    resolvedRouteSnapshot,
    previousAssignment,
  );
  const isCancelled = ride.status.toLowerCase() === 'cancelled';
  const riderPenalty = isCancelled ? formatRideCancellationPenalty(ride) : null;
  const previousAssignmentEnd = previousAssignment
    ? formatPreviousAssignmentEndNoun(previousAssignment.status)
    : null;
  // The ride's last-assigned name is used only when it is the same driver.
  const previousAssignmentName = previousAssignment
    ? previousAssignment.driverName?.trim() ||
      (ride.lastAssignedDriverId === previousAssignment.driverId
        ? ride.lastAssignedDriverName?.trim()
        : null) ||
      null
    : null;
  const completionOutcome = getCompletionOutcome(ride);
  const showRatings = ride.status === 'completed' || completionOutcome === 'ended_early';
  const orderedStops = orderRideStops(ride.stops);
  const completedStopCount = countCompletedRideStops(ride, orderedStops);

  return (
    <div className="space-y-4 bg-background/80 p-4 max-sm:px-0">
      <DispatchQueue ride={ride} />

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
        {isMultiDriver ? (
          <>
            <MultiDriverDetailItem
              label="Driver Name"
              assignments={driverAssignments}
              renderValue={(assignment) => (
                <div className="space-y-0.5">
                  <div>
                    {assignment.driverId && assignment.driverName ? (
                      <Link
                        to={`/drivers/${assignment.driverId}`}
                        className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                      >
                        {assignment.driverName}
                      </Link>
                    ) : (
                      assignment.driverName || '—'
                    )}
                  </div>
                  {assignment.acceptedAt && (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Accepted {formatDate(assignment.acceptedAt)}
                    </p>
                  )}
                </div>
              )}
            />
            <MultiDriverDetailItem
              label="Driver ID"
              assignments={driverAssignments}
              mono
              renderValue={(assignment) => assignment.driverId || '—'}
            />
            <MultiDriverDetailItem
              label="Vehicle ID"
              assignments={driverAssignments}
              mono
              renderValue={(assignment) => assignment.vehicleId ?? '—'}
            />
            {!ride.driverId && (
              <>
                <MultiDriverDetailItem
                  label="Acceptance Coordinates"
                  assignments={driverAssignments}
                  mono
                  renderValue={(assignment) => (
                    <CoordinateLink
                      latitude={assignment.acceptedLatitude ?? null}
                      longitude={assignment.acceptedLongitude ?? null}
                    />
                  )}
                />
                <MultiDriverDetailItem
                  label="Assignment Ended At"
                  assignments={driverAssignments}
                  renderValue={(assignment) => formatDate(assignment.endedAt)}
                />
              </>
            )}
          </>
        ) : (
          <>
            <DetailItem
              label={
                driver.isPrevious || previousAssignment
                  ? 'Last Assigned Driver'
                  : 'Driver Name'
              }
              value={
                previousAssignment ? (
                  <div className="space-y-0.5">
                    <div>
                      {previousAssignment.driverId && previousAssignmentName ? (
                        <Link
                          to={`/drivers/${previousAssignment.driverId}`}
                          className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                        >
                          {previousAssignmentName}
                        </Link>
                      ) : (
                        previousAssignmentName || '—'
                      )}
                    </div>
                    {previousAssignment.acceptedAt && (
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Accepted {formatDate(previousAssignment.acceptedAt)}
                      </p>
                    )}
                  </div>
                ) : driver.id && driver.name ? (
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
              label={
                driver.isPrevious || previousAssignment
                  ? 'Last Assigned Driver ID'
                  : 'Driver ID'
              }
              value={previousAssignment?.driverId || driver.id || '—'}
              mono
            />
            <DetailItem
              label="Vehicle ID"
              value={previousAssignment?.vehicleId ?? ride.vehicleId ?? '—'}
              mono
            />
            {previousAssignment && (
              <DetailItem
                label="Acceptance Coordinates"
                value={
                  <CoordinateLink
                    latitude={previousAssignment.acceptedLatitude ?? null}
                    longitude={previousAssignment.acceptedLongitude ?? null}
                  />
                }
                mono
              />
            )}
          </>
        )}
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

      <div className="space-y-2">
        <p className="text-sm max-sm:text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">
          Route
        </p>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <RideRouteSnapshotMap
            snapshot={resolvedRouteSnapshot}
            withdrawal={withdrawal}
            isLoading={routeSnapshotQuery.isPending}
            className="w-full lg:w-[26rem] xl:w-[30rem] shrink-0"
          />

          <div className="flex-1 min-w-0 space-y-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
              {orderedStops.length > 0 && (
                <>
                  <DetailItem
                    label="Stops"
                    value={`${orderedStops.length} ${orderedStops.length === 1 ? 'stop' : 'stops'} (${completedStopCount} completed)`}
                  />
                  {ride.stopProgressUpdatedAt && (
                    <DetailItem
                      label="Stop Progress Updated"
                      value={formatDate(ride.stopProgressUpdatedAt)}
                    />
                  )}
                  {orderedStops.map(({ stop, order, index }) => {
                    const stopStatus = formatRideStopStatus(stop, ride.status);
                    return (
                      <Fragment key={`${order}-${index}`}>
                        <DetailItem
                          label={`Stop ${order} Label`}
                          value={formatRideStopLabel(stop)}
                        />
                        <DetailItem
                          label={`Stop ${order} Address`}
                          value={stop.address?.trim() || '—'}
                        />
                        <DetailItem
                          label={`Stop ${order} Coordinates`}
                          value={
                            <CoordinateLink
                              latitude={stop.latitude}
                              longitude={stop.longitude}
                            />
                          }
                          mono
                        />
                        <DetailItem
                          label={`Stop ${order} Status`}
                          value={
                            <StatusPill tone={stopStatus.tone}>
                              {stopStatus.label}
                            </StatusPill>
                          }
                        />
                        <DetailItem
                          label={`Stop ${order} Completed At`}
                          value={formatDate(stop.completedAt)}
                        />
                        <DetailItem
                          label={`Stop ${order} Completed At Coordinates`}
                          value={
                            <CoordinateLink
                              latitude={stop.completedLatitude ?? null}
                              longitude={stop.completedLongitude ?? null}
                            />
                          }
                          mono
                        />
                      </Fragment>
                    );
                  })}
                </>
              )}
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
                  distance ? (
                    <span className="inline-flex items-center gap-2">
                      {formatDistance(distance.meters, 2)}
                      {distance.lastRecorded ? (
                        <span className="text-xs text-muted-foreground">Last recorded</span>
                      ) : (
                        <StatusPill status="accepted">Live</StatusPill>
                      )}
                    </span>
                  ) : beforePickup ? (
                    'No pickup recorded'
                  ) : isLiveTrip ? (
                    '—'
                  ) : (
                    formatDistance(ride.actualDistanceMeters, 2)
                  )
                }
                noteValue={distance?.partial ? 'Partial tracking' : undefined}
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

      {ride.automaticTripDetection ? (
        <DetailSection title="Automatic Trip Detection">
          <DetailItem
            label="Pickup Detection"
            value={automaticTripStepLabel(
              ride.automaticTripDetection.pickup,
              Boolean(ride.pickupTime),
            )}
          />
          <DetailItem
            label="Drop-off Detection"
            value={automaticTripStepLabel(
              ride.automaticTripDetection.dropoff,
              Boolean(ride.dropoffTime) ||
                [
                  'awaiting_payment',
                  'awaiting_additional_payment',
                  'completed',
                ].includes(ride.status.toLowerCase()),
            )}
          />
        </DetailSection>
      ) : null}

      <RideSpeedLog ride={ride} />

      <RideFareEvidence
        ride={ride}
        paidPayment={paidPayment}
      />

      <DetailSection title="Adjustments And Exceptions">
        {deduplicateRideAdjustments(ride.adjustments).map((entry) => (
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
        {!isMultiDriver && !isCancelled && (
          <>
            <DetailItem
              label="Waited at Pickup"
              value={formatDuration(waitSeconds)}
            />
            {ride.approachDistanceMeters != null && (
              <DetailItem
                label="Approach Distance"
                value={formatDistance(ride.approachDistanceMeters, 2)}
              />
            )}
          </>
        )}
      </DetailSection>

      {isMultiDriver && (
        <DetailSection title="Driver Assignments">
          <MultiDriverDetailItem
            label="Assignment Ended By"
            assignments={driverAssignments}
            renderValue={(assignment) => (
              <CancellationActor
                ride={ride}
                assignment={assignment}
              />
            )}
          />
          <MultiDriverDetailItem
            label="Assignment End Code"
            assignments={driverAssignments}
            renderValue={(assignment) =>
              formatDriverCancellationCode(assignment)
            }
          />
          <MultiDriverDetailItem
            label="Assignment End Reason"
            assignments={driverAssignments}
            renderValue={(assignment) =>
              formatDriverCancellationReason(assignment)
            }
          />
          <MultiDriverDetailItem
            label="Waited at Pickup"
            assignments={driverAssignments}
            renderValue={(assignment) =>
              formatDriverWaitAtPickup({
                driverWaitSeconds: observedWaitSeconds(assignment),
              })
            }
          />
          <MultiDriverDetailItem
            label="Assignment End Coordinates"
            assignments={driverAssignments}
            mono
            renderValue={(assignment) => (
              <CoordinateLink
                latitude={assignment.cancelledLatitude ?? null}
                longitude={assignment.cancelledLongitude ?? null}
              />
            )}
          />
          {shouldShowMultiDriverCancellationRating(driverAssignments) && (
            <MultiDriverDetailItem
              label="Cancellation Rating"
              assignments={driverAssignments}
              renderValue={(assignment) =>
                formatDriverCancellationRating(assignment)
              }
            />
          )}
          {shouldShowMultiDriverDrivenToPickup(driverAssignments) && (
            <MultiDriverDetailItem
              label="Approach Distance"
              assignments={driverAssignments}
              renderValue={(assignment) =>
                formatDriverDrivenToPickup(assignment)
              }
            />
          )}
          {!riderPenalty &&
            shouldShowMultiDriverRiderPenalty(driverAssignments) && (
              <MultiDriverDetailItem
                label="Rider Cancellation Penalty"
                assignments={driverAssignments}
                renderValue={(assignment) =>
                  formatRiderCancellationPenalty(assignment)
                }
              />
            )}
        </DetailSection>
      )}
      {previousAssignment && previousAssignmentEnd && (
        <DetailSection title="Previous Driver Assignment">
          <DetailItem
            label={`${previousAssignmentEnd} At`}
            value={formatDate(previousAssignment.endedAt)}
          />
          <DetailItem
            label={`${previousAssignmentEnd} By`}
            value={
              <CancellationActor
                ride={ride}
                assignment={previousAssignment}
              />
            }
          />
          <DetailItem
            label={`${previousAssignmentEnd} Code`}
            value={formatDriverCancellationCode(previousAssignment)}
          />
          <DetailItem
            label={`${previousAssignmentEnd} Reason`}
            value={formatDriverCancellationReason(previousAssignment)}
          />
          <DetailItem
            label={`${previousAssignmentEnd} Coordinates`}
            value={
              <CoordinateLink
                latitude={previousAssignment.cancelledLatitude ?? null}
                longitude={previousAssignment.cancelledLongitude ?? null}
              />
            }
            mono
          />
          <DetailItem
            label="Approach Distance"
            value={formatDistance(
              withdrawal?.approachDistanceMeters ??
                previousAssignment.approachDistanceMeters,
              2,
            )}
          />
          {previousAssignment.driverArrivedAt && (
            <DetailItem
              label="Arrived at Pickup"
              value={formatDate(previousAssignment.driverArrivedAt)}
            />
          )}
          {observedWaitSeconds(previousAssignment) != null && (
            <DetailItem
              label="Waited at Pickup"
              value={formatDriverWaitAtPickup(previousAssignment)}
            />
          )}
        </DetailSection>
      )}
      {isCancelled && (
        <DetailSection title="Ride Cancellation">
          {ride.cancelledAt && (
            <DetailItem
              label="Ride Cancelled At"
              value={formatDate(ride.cancelledAt)}
            />
          )}
          <DetailItem
            label="Cancelled By"
            value={<CancellationActor ride={ride} />}
          />
          <DetailItem
            label="Cancellation Code"
            value={ride.cancellationReasonCode ?? '—'}
            mono
          />
          <DetailItem
            label="Cancellation Reason"
            value={rideCancellationReason(ride)}
          />
          {!isMultiDriver && waitSeconds != null && (
            <DetailItem
              label="Waited at Pickup"
              value={formatDuration(waitSeconds)}
            />
          )}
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
          {!isMultiDriver &&
            (ride.cancelledBy ?? '').toLowerCase() === 'driver' && (
              <DetailItem
                label="Cancellation Rating"
                value={
                  ride.driverCancellationPenaltyApplied
                    ? 'Charged'
                    : 'Not charged'
                }
              />
            )}
          {!isMultiDriver && ride.approachDistanceMeters != null && (
            <DetailItem
              label="Approach Distance"
              value={formatDistance(ride.approachDistanceMeters, 2)}
            />
          )}
          {riderPenalty && (
            <DetailItem
              label="Rider Cancellation Penalty"
              value={riderPenalty}
            />
          )}
        </DetailSection>
      )}

      {(isLiveTrip || showRatings) && (
        <RideAuditTimeline
          rideId={ride.id}
          onAdminSelected={setAdminId}
          showRatings={showRatings}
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
                      <StandardHeadCell
                        numeric
                        className="w-[104px]"
                      >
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
                        <td
                          className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-muted-foreground`}
                        >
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
          <DataState
            kind="empty"
            title="No nearby online drivers were recorded for this estimate."
          />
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

function RideActivityRider({
  ride,
  display,
  mobile = false,
  onSelectRider,
  onShowPassengers,
}: {
  ride: AdminLiveRide;
  display: ReturnType<typeof getRidePassengerDisplay>;
  mobile?: boolean;
  onSelectRider: () => void;
  onShowPassengers: () => void;
}) {
  const linkClass = `inline-block text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300${mobile ? ' admin-touch-target' : ''}`;

  return (
    <div className="min-w-0 text-xs">
      <button
        type="button"
        className={linkClass}
        onClick={(event) => {
          event.stopPropagation();
          onSelectRider();
        }}
      >
        {ride.riderName || 'Unknown rider'}
      </button>
      {display.rosterLabel && (
        <span className={display.bookedForOthers ? 'text-muted-foreground' : 'block'}>
          {display.bookedForOthers && ', '}
          <button
            type="button"
            aria-haspopup="dialog"
            className={linkClass}
            onClick={(event) => {
              event.stopPropagation();
              onShowPassengers();
            }}
          >
            {display.rosterLabel}
          </button>
        </span>
      )}
    </div>
  );
}

function RideActivityType({ rideType, isGroup }: { rideType: string; isGroup: boolean }) {
  const label = formatRideType(rideType);
  return isGroup ? (
    <span className="flex flex-wrap items-center gap-1">
      {label}
      <StatusPill tone="success">Group</StatusPill>
    </span>
  ) : label;
}

export default function RidesActivityPage() {
  const navigate = useNavigate();
  const [paymentInvestigation, setPaymentInvestigation] =
    useState<PaymentInvestigationSelection | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [passengerRide, setPassengerRide] = useState<{
    rideId: string;
    bookingRiderName?: string;
  } | null>(null);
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
  const [status, setStatus] = useState<RideStatusFilter[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodFilter[]>([]);
  const [city, setCity] = useState<string[]>([]);
  const [addresses, setCityAddress] = useState<CityAddressFilter[]>(['pickup']);
  const cityAddress = addresses.length === 1 ? addresses[0] : 'either';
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
  const activityView = reportingView(
    searchParams.get('view'),
    scope === 'normal',
    canCompleteRides,
    canApproveBookings,
  );
  const showLive = activityView === 'live-dispatches';
  const canTrack = showLive && canCompleteRides && !isCorporatePortal;
  const showLiveRides = canTrack && searchParams.get('liveMode') === 'rides';
  const showDispatches = showLive && !showLiveRides;
  const dispatches = useLiveDispatches(showDispatches);
  const dispatchCount = useDispatchBadge(
    canCompleteRides && scope === 'normal',
    showDispatches ? dispatches.query : undefined,
  );
  const [liveRideCount, setLiveRideCount] = useState<number>();
  const [funnelStage, setFunnelStage] = useState('all');
  const [schedules, setScheduleFilter] = useState<string[]>([]);
  const scheduleFilter =
    schedules.length === 1 && schedules[0] === 'instant'
      ? ('instant' as const)
      : schedules.length === 1
        ? ('scheduled' as const)
        : ('all' as const);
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
  // A profile above the roster must keep its ride row mounted for focus restoration.
  const activityRiderId = passengerRide ? null : selectedRiderId;
  const [ridePendingDeletion, setRidePendingDeletion] =
    useState<AdminLiveRide | null>(null);
  const [ridePendingCompletion, setRidePendingCompletion] =
    useState<AdminLiveRide | null>(null);
  const [ridePendingCashCorrection, setRidePendingCashCorrection] =
    useState<AdminLiveRide | null>(null);
  const [ridePendingCancellation, setRidePendingCancellation] =
    useState<AdminLiveRide | null>(null);
  const [ridePendingStart, setRidePendingStart] =
    useState<AdminLiveRide | null>(null);
  const [stopPendingRecord, setStopPendingRecord] = useState<{
    ride: AdminLiveRide;
    stop: NextRecordableRideStop;
  } | null>(null);
  const [ridePendingRestore, setRidePendingRestore] =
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
        getUserFacingError(
          error,
          'Could not open live tracking. Please try again.',
        ),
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
        getUserFacingError(
          error,
          'Could not open driver tracking. Please try again.',
        ),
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
        ? rideStatusFilterOptions.filter((option) => option.value !== 'estimated')
        : rideStatusFilterOptions,
    [isCorporateScope],
  );
  const effectiveStatus = showFunnel
    ? []
    : status.filter((value) => !isCorporateScope || value !== 'estimated');
  const filters = filterCombinations({ city, paymentMethod });
  // Each cohort has its own percentiles and distinct quote counts. Combining
  // these summaries would double-count quotes and misstate durations.
  const funnelQueries = useQueries({
    queries: showFunnel
      ? filters.map((filter) => {
          const params = {
            ...filter,
            fromUtc,
            toUtc,
            toExclusive: true,
            scope: isCorporateScope
              ? ('corporate' as const)
              : ('normal' as const),
            cityAddress,
            riderId: activityRiderId || undefined,
            search: searchTerm.trim() || undefined,
            schedule: scheduleFilter,
          };
          return {
            queryKey: [...adminQueryKeys.rideActivity.all, 'funnel', params],
            queryFn: ({ signal }: { signal: AbortSignal }) =>
              getRideFunnel(params, signal),
            enabled: !bounds.error,
            refetchInterval: adminPollingTiers.realtime,
          };
        })
      : [],
  });
  const funnelReady = funnelQueries.every((query) => query.isSuccess);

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
      riderId: activityRiderId,
      funnelStage: showFunnel ? funnelStage : undefined,
      schedule: showFunnel ? scheduleFilter : undefined,
    }),
    queryFn: ({ signal }) =>
      unionPage({
        filters,
        page,
        pageSize,
        signal,
        overlapping: city.length > 1,
        fetchPage: (filter, page) =>
          getRideActivity(
            {
              ...filter,
              page,
              pageSize,
              status: effectiveStatus.join(',') || 'all',
              cityAddress,
              riderId: activityRiderId || undefined,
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
        items: (response) => response.items,
        total: (response) => response.totalCount,
        id: (item) => item.activityType + ':' + (item.ride ?? item.estimate).id,
        compare: (a, b) => {
          const value = ({
            ride,
            estimate,
            occurredAt,
          }: AdminRideActivityItem) => {
            switch (sort.key) {
              case 'rider':
                return (ride ?? estimate).riderName;
              case 'driver':
                return ride?.driverName;
              case 'status':
                return ride?.status ?? 'estimated';
              case 'accepted':
                return ride?.acceptedAt;
              case 'cancelled':
                return ride?.cancelledAt;
              case 'ride_type':
                return ride?.rideType ?? 'ecoride_fast';
              case 'fare':
                return (
                  ride?.serviceFare ??
                  ride?.originalFare ??
                  ride?.fare ??
                  estimate?.ecorideFastFare
                );
              case 'distance':
                return (
                  ride?.actualDistanceMeters ||
                  (ride ?? estimate).estimatedDistanceMeters
                );
              default:
                return Date.parse(occurredAt);
            }
          };
          return (
            compareFilterValues(value(a), value(b), sort.direction) ||
            (a.ride ?? a.estimate).id.localeCompare((b.ride ?? b.estimate).id)
          );
        },
        merge: (first, items, totalCount) => ({
          ...first,
          items,
          totalCount,
          page,
          totalPages: Math.ceil(totalCount / pageSize),
        }),
      }),
    enabled:
      !bounds.error &&
      !showLive &&
      !showPending &&
      (!showFunnel || funnelReady),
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
  const periodMetricsQuery = useRidePeriodMetrics(
    bounds,
    isCorporateScope ? 'corporate' : 'normal',
    !showLive && !showFunnel && !showPending,
    adminPollingTiers.realtime,
  );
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

  const handleShowPassengers = (item: Extract<AdminRideActivityItem, { activityType: 'ride' }>) => {
    setPassengerRide({
      rideId: item.ride.id,
      bookingRiderName: item.passengerSummary?.bookingRiderTravels === false
        ? item.ride.riderName
        : undefined,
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
          (effectiveStatus.length === 1 &&
          effectiveStatus[0] === 'in_progress' ? (
            <span className="block font-medium text-blue-600 dark:text-blue-400">
              Active filter (click to reset)
            </span>
          ) : (
            'ongoing rides in this window'
          ))
        }
        onClick={() => {
          setStatus((current) =>
            current.length === 1 && current[0] === 'in_progress'
              ? []
              : ['in_progress'],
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
            current.length === 1 && current[0] === 'completed'
              ? []
              : ['completed'],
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
    const statusLabelOverride =
      completionOutcome === 'ended_early' ? 'Ended Early' : undefined;
    const rideTerminatedAt =
      ride.status == 'completed' || completionOutcome == 'ended_early'
        ? ride.dropoffTime
        : ride.cancelledAt;
    const rideAcceptedAt =
      ride.acceptedAt ?? selectPreviousDriverAssignment(ride)?.acceptedAt;
    const ridePickupAt = ride.pickupTime;
    const actualEtaMinutes =
      ride.status == 'completed' || completionOutcome == 'ended_early'
        ? formatDuration(ride.actualDurationSeconds)
        : formatDuration(ride.estimatedDurationSeconds);

    return {
      driver,
      completionOutcome,
      canCompleteRide,
      statusLabelOverride,
      rideTerminatedAt,
      rideAcceptedAt,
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
    const nextRecordableStop = getNextRecordableRideStop(ride);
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
      ...(canCompleteRides && canAdminStartRide(ride)
        ? [
            {
              label: 'Start ride',
              onSelect: () => {
                setDeletionNotice('');
                setRidePendingStart(ride);
              },
            },
          ]
        : []),
      ...(canCompleteRides && nextRecordableStop
        ? [
            {
              label: `Record stop ${nextRecordableStop.order}`,
              onSelect: () => {
                setDeletionNotice('');
                setStopPendingRecord({ ride, stop: nextRecordableStop });
              },
            },
          ]
        : []),
      ...(canDeleteRides && canRestoreCancelledRide(ride)
        ? [
            {
              label: 'Restore as completed',
              onSelect: () => {
                setDeletionNotice('');
                setRidePendingRestore(ride);
              },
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
            activeValue={activityView}
            items={[
              { value: 'activity', label: 'Activity' },
              ...(scope === 'normal'
                ? [{
                    value: 'live-dispatches' as const,
                    label: 'Live dispatches',
                    count: dispatchCount,
                  }]
                : []),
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
              const changesLiveView = showLive || value === 'live-dispatches';
              setSearchParams(reportingParams(searchParams, value), {
                replace: !changesLiveView,
              });
              if (!changesLiveView) setPage(1);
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
              <EcorideAddIcon
                aria-hidden="true"
                sx={{ fontSize: 16 }}
              />
              Book a Ride for Any Rider
            </button>
          ) : undefined
        }
        title={
          scope === 'corporate' ? 'Corporate Rides' : 'Normal & Fast Rides'
        }
        subtitle={
          showLive
            ? canTrack
              ? 'Rides currently being dispatched or tracked'
              : 'Rides being currently dispatched'
            : showPending
            ? 'Ride bookings with a special reward, waiting for a super administrator.'
            : showFunnel
              ? 'Distinct ride requests and their recorded service and payment outcomes.'
              : 'Ride requests and estimates in the selected Malawi business period.'
        }
      />

      {canTrack && (
        <ClickableSelectorTab
          ariaLabel="Live dispatch views"
          activeValue={showLiveRides ? 'rides' : 'dispatch'}
          items={[
            {
              value: 'dispatch',
              label: dispatchCount == null ? 'Dispatching' : `Dispatching (${dispatchCount})`,
            },
            {
              value: 'rides',
              label: liveRideCount == null ? 'Live rides' : `Live rides (${liveRideCount})`,
            },
          ]}
          onChange={(mode) => {
            if ((mode === 'rides') === showLiveRides) return;
            const next = reportingParams(searchParams, 'live-dispatches');
            if (mode === 'rides') next.set('liveMode', mode);
            else next.delete('liveMode');
            setSearchParams(next);
            setExpandedActivityId(null);
          }}
        />
      )}

      {deletionNotice ? (
        <InlineNotice tone="success">{deletionNotice}</InlineNotice>
      ) : null}

      {!showLive &&
        !showFunnel &&
        !showPending &&
        (isCorporateScope ? (
          <MetricsGrid>{metricCards}</MetricsGrid>
        ) : (
          <MetricsGrid gridSize={5}>{metricCards}</MetricsGrid>
        ))}

      {trackingError && (
        <InlineNotice tone="error">{trackingError}</InlineNotice>
      )}

      {showLiveRides ? (
        <LiveRides cityOptions={cityOptions} onCount={setLiveRideCount} />
      ) : showLive ? (
        <Dispatching
          state={dispatches}
          cityOptions={cityOptions}
          actions={getRideActionItems}
          expandedId={expandedActivityId}
          toggleDetails={(id) => {
            setLogOnly(false);
            setSpeedLogOnly(false);
            setExpandedActivityId((current) =>
              current === id && !logOnly && !speedLogOnly ? null : id,
            );
          }}
          renderDetails={(ride) => (
            <RideDetailsPanel
              ride={ride}
              liveRideIds={liveRideIds}
              logOnly={logOnly}
              speedLogOnly={speedLogOnly}
            />
          )}
          renderRider={(item, mobile) => (
            <RideActivityRider
              mobile={mobile}
              ride={item.ride}
              display={getRidePassengerDisplay(item.passengerSummary)}
              onSelectRider={() => handleSelectRider(item.ride.riderId)}
              onShowPassengers={() => handleShowPassengers(item)}
            />
          )}
        />
      ) : showPending ? (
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
                multiple
                selectedValue={effectiveStatus}
                options={availableStatusOptions}
                onToggle={statusMenu.toggleMenu}
                onSelect={(value) => {
                  setStatus(value as RideStatusFilter[]);
                  setPage(1);
                  setExpandedActivityId(null);
                }}
                wrapperClassName="w-full"
              />

              <SelectorMenu
                menuRef={paymentMenu.menuRef}
                isOpen={paymentMenu.isOpen}
                ariaLabel="Filter by payment method"
                multiple
                selectedValue={paymentMethod}
                options={paymentMethodOptions}
                onToggle={paymentMenu.toggleMenu}
                onSelect={(value) => {
                  setPaymentMethod(value as PaymentMethodFilter[]);
                  setPage(1);
                  setExpandedActivityId(null);
                }}
                wrapperClassName="w-full"
              />
              <SelectorMenu
                menuRef={cityMenu.menuRef}
                isOpen={cityMenu.isOpen}
                ariaLabel="Filter by city"
                multiple
                allValue=""
                selectedValue={city}
                options={cityOptions}
                menuClassName="max-h-72 overflow-y-auto"
                showDescriptions
                onToggle={cityMenu.toggleMenu}
                onSelect={(value) => {
                  setCity(value);
                  setPage(1);
                  setExpandedActivityId(null);
                }}
                wrapperClassName="w-full"
              />
              <SelectorMenu
                menuRef={cityAddressMenu.menuRef}
                isOpen={cityAddressMenu.isOpen}
                ariaLabel="City address to match"
                multiple
                allValue="either"
                selectedValue={addresses}
                options={cityAddressOptions}
                disabled={!city.length}
                onToggle={cityAddressMenu.toggleMenu}
                onSelect={(value) => {
                  setCityAddress(value as CityAddressFilter[]);
                  setPage(1);
                  setExpandedActivityId(null);
                }}
                wrapperClassName={`w-full ${city.length ? '' : 'max-sm:hidden'}`}
              />

              <SearchInputControl
                wrapperClassName="max-sm:order-first"
                value={searchTerm}
                onValueChange={(value) => {
                  setSearchTerm(value);
                  setPage(1);
                  setExpandedActivityId(null);
                }}
                placeholder="Search rider, driver, destination, user ID, or driver ID"
              />

              <button
                type="button"
                onClick={() => {
                  setStatus([]);
                  setPaymentMethod([]);
                  setCity([]);
                  setCityAddress(['pickup']);
                  setScheduleFilter([]);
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
                multiple
                selectedValue={schedules}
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
                  setScheduleFilter(value);
                  setPage(1);
                  setExpandedActivityId(null);
                }}
              />
            )}
          </DataCardHeader>

          {funnelQueries.map((funnelQuery, index) => {
            const filter = filters[index];
            const label = [
              filter.city,
              paymentMethodOptions.find(
                (option) => option.value === filter.paymentMethod,
              )?.label,
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <div key={label}>
                {filters.length > 1 && (
                  <h3 className="px-4 py-2 text-sm font-semibold">{label}</h3>
                )}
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
              </div>
            );
          })}

          {bounds.error ||
          (showFunnel && !funnelReady) ? null : query.isLoading ? (
            <DataState
              kind="loading"
              label="Loading rides activity"
            />
          ) : query.isError ? (
            <DataState
              kind="error"
              message="Failed to load rides activity."
            />
          ) : displayedActivity.length === 0 ? (
            <DataState
              kind="empty"
              title="No ride activity found for this filter set."
            />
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
                const passengerDisplay = getRidePassengerDisplay(item.passengerSummary);
                const {
                  driver,
                  statusLabelOverride,
                  rideTerminatedAt,
                  rideAcceptedAt,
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
                        <RideActivityRider
                          mobile
                          ride={ride}
                          display={passengerDisplay}
                          onSelectRider={() => handleSelectRider(ride.riderId)}
                          onShowPassengers={() => handleShowPassengers(item)}
                        />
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
                          <p className="admin-text-badge text-[color:var(--status-warning-fg)]">
                            Previous assignment
                          </p>
                        ) : null}
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-2"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <RideLiveStatusCell
                          ride={ride}
                          label={statusLabelOverride}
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
                          {formatDate(rideAcceptedAt)}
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
                          <RideActivityType rideType={ride.rideType} isGroup={passengerDisplay.isGroup} />
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Fare / Payment Method
                        </p>
                        <p className="admin-mobile-stat-value font-medium">
                          {formatMK(getRideFare(ride))}
                        </p>
                        <StatusPill status={ride.paymentStatus}>
                          {getPaymentTypeLabel(ride)}
                        </StatusPill>
                      </div>
                      <div className="col-span-2">
                        <p className="admin-mobile-stat-label">
                          Distance / ETA
                        </p>
                        <p className="admin-mobile-stat-value">
                          <span className="font-medium">
                            <RideDistanceCell
                              ride={ride}
                              estimateOnly={cancelledBeforePickup(ride)}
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
                          liveRideIds={liveRideIds}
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
                          className="w-[160px]"
                        >
                          Rider Name
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="driver"
                          className="w-[104px]"
                        >
                          Driver Name
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="status"
                          className="w-[190px]"
                        >
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="activity"
                          className="w-[104px]"
                        >
                          Initiated At
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="accepted"
                          className="w-[104px]"
                        >
                          Accepted At
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="cancelled"
                          className="w-[104px]"
                        >
                          Pickup At
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="cancelled"
                          className="w-[104px]"
                        >
                          Finalised At
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="ride_type"
                          className="w-[88px]"
                        >
                          Ride Type
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="fare"
                          numeric
                          className="w-[172px]"
                        >
                          Fare / Payment Method
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="distance"
                          className="w-[80px]"
                        >
                          Distance / ETA
                        </StandardHeadCell>
                        {/* <StandardHeadCell sortKey="eta" className="w-[90px]">
                      ETA
                    </StandardHeadCell> */}
                        <StandardActionsHead />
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
                                <td
                                  className={`px-4 py-2 ${TABLE_NUMERIC_CELL} font-medium text-foreground`}
                                >
                                  {formatMoney(estimate.ecorideFastFare)}
                                </td>
                                <td className="px-4 py-2 text-foreground">
                                  {formatDistance(
                                    estimate.estimatedDistanceMeters,
                                    2,
                                  )}
                                </td>
                                {/* <td className="px-4 py-2 text-muted-foreground">—</td> */}
                                <StandardActionsCell>
                                  <RowActionsMenu
                                    items={getEstimateActionItems(
                                      activityId,
                                      isExpanded,
                                    )}
                                  />
                                </StandardActionsCell>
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
                        const passengerDisplay = getRidePassengerDisplay(item.passengerSummary);
                        const {
                          driver,
                          statusLabelOverride,
                          rideTerminatedAt,
                          rideAcceptedAt,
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
                                <RideActivityRider
                                  ride={ride}
                                  display={passengerDisplay}
                                  onSelectRider={() => handleSelectRider(ride.riderId)}
                                  onShowPassengers={() => handleShowPassengers(item)}
                                />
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
                                  <span className="admin-text-badge mt-0.5 block text-[color:var(--status-warning-fg)]">
                                    Previous assignment
                                  </span>
                                ) : null}
                              </td>
                              <td className="px-4 py-2">
                                <RideLiveStatusCell
                                  ride={ride}
                                  label={statusLabelOverride}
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
                                data-sort-value={rideAcceptedAt ?? ''}
                                className="px-4 py-2 font-mono text-xs text-muted-foreground"
                              >
                                {formatDate(rideAcceptedAt)}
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
                                <RideActivityType rideType={ride.rideType} isGroup={passengerDisplay.isGroup} />
                              </td>
                              <td
                                className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-foreground`}
                              >
                                <p className="text-xs mb-1 font-medium">
                                  {formatMK(getRideFare(ride))}
                                </p>
                                <div className="flex flex-row gap-1 items-center justify-end">
                                  <StatusPill status={ride.paymentStatus}>
                                    {getPaymentTypeLabel(ride)}
                                  </StatusPill>
                                  {ride.promoDiscount ? (
                                    <StatusPill status={ride.paymentStatus}>
                                      Promo
                                    </StatusPill>
                                  ) : null}
                                </div>
                              </td>
                              <td className="px-4 py-2 text-foreground">
                                <p className="text-xs font-medium">
                                  <RideDistanceCell
                                    ride={ride}
                                    estimateOnly={cancelledBeforePickup(ride)}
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
                              <StandardActionsCell>
                                <RowActionsMenu
                                  items={getRideActionItems(
                                    ride,
                                    activityId,
                                    isExpanded,
                                  )}
                                />
                              </StandardActionsCell>
                            </tr>
                            {isExpanded ? (
                              <tr className="bg-muted/30">
                                <td
                                  className="p-0 text-xs text-muted-foreground"
                                  colSpan={10}
                                >
                                  <RideDetailsPanel
                                    liveRideIds={liveRideIds}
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
      {ridePendingStart && (
        <RideStartDialog
          ride={ridePendingStart}
          onClose={() => setRidePendingStart(null)}
          onStarted={() => {
            setRidePendingStart(null);
            setDeletionNotice(
              'Ride started. The pickup was recorded at the booked pickup location.',
            );
            void queryClient.invalidateQueries();
          }}
        />
      )}
      {stopPendingRecord && (
        <RideStopRecordDialog
          ride={stopPendingRecord.ride}
          stop={stopPendingRecord.stop}
          onClose={() => setStopPendingRecord(null)}
          onRecorded={() => {
            const { order } = stopPendingRecord.stop;
            setStopPendingRecord(null);
            // A 200 can also be an idempotent repeat after the driver recorded it.
            setDeletionNotice(`Stop ${order} is marked complete.`);
            void queryClient.invalidateQueries();
          }}
        />
      )}
      {ridePendingRestore && (
        <RideRestoreDialog
          ride={ridePendingRestore}
          onClose={() => setRidePendingRestore(null)}
          onRestored={(response, creditedDriverName) => {
            setRidePendingRestore(null);
            setExpandedActivityId(null);
            setDeletionNotice(
              describeRideRestore(
                ridePendingRestore,
                response,
                creditedDriverName,
              ),
            );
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
      {passengerRide && (
        <RidePassengersPanel
          key={passengerRide.rideId}
          rideId={passengerRide.rideId}
          bookingRiderName={passengerRide.bookingRiderName}
          riderDetailsOpen={Boolean(selectedRiderId)}
          onSelectRider={handleSelectRider}
          onClose={() => setPassengerRide(null)}
        />
      )}
      {selectedRiderId ? (
        <RiderDetailsDialog
          riderId={selectedRiderId}
          onClose={() => handleSelectRider(null)}
        />
      ) : null}
    </div>
  );
}
