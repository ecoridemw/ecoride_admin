// import { getRideFare } from '../../utils/ride-fare'; // dashboard sections
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from '../../components/admin-period-selector';
// import { // dashboard sections
// RideReassignmentDialog,
// canReassignRide,
// } from '../../components/ride-reassignment-dialog';
// import type { AdminLiveRide } from '../../api'; // dashboard sections
import {
  // Fragment, // dashboard sections
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useLocation } from 'react-router-dom'; // useNavigate: dashboard sections
import {
  // useMutation, // dashboard sections
  useQuery,
  // useQueryClient, // dashboard sections
} from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  // adminCancelRide, // dashboard sections
  getCharts,
  getGrowthFinance,
  // getLiveRides, // dashboard sections
  getPulse,
  // getPromoStats, // dashboard sections
  getStats,
} from '../../api';
import { useRidePeriodMetrics } from '../../hooks/use-ride-period-metrics';
import {
  type RidePeriodMetrics,
  ridePeriodLabels,
  ridePeriodSeries,
} from '../../utils/ride-period-metrics';
import type { DailyMetricPoint } from '../../types';
import { EcorideExpandMoreIcon } from '@/icons-barrel';
import HotspotHeatmap from '../../components/hotspot-heatmap';
import { MalawiClock } from '../../components/malawi-clock';
import {
  BorderedPageSection,
  BorderedPageSectionHeader,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGridFive,
  PageHeader,
  // RowActionsMenu, // dashboard sections
  // StandardHeadCell,
  // StandardTable,
  // StandardTableHead,
  StatusPill,
  // TableSurface, // dashboard sections
} from '../../components';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { formatDate, formatMK, toChartNumber } from '../../utils/formatters';
// import { EcorideArrowRightIcon } from '@/icons-barrel'; // dashboard sections

// const DASHBOARD_LIVE_ACTIVITY_LIMIT = 20; // dashboard sections
const COMPLETED_COLOR = 'var(--green-card-bg)';
const REQUESTED_COLOR = 'hsl(var(--muted-foreground))';
const TOP_KPI_CLASS_EXTRA = 'flex flex-col justify-between bg-card gap-4 py-4';
const TOP_PIE_CLASS =
  'flex-row space-y-2 items-center justify-between bg-card py-4 md:pl-5 max-sm:flex max-sm:space-y-0';

// Data interfaces
type DashboardChartMetric =
  | 'earnings'
  | 'rides'
  | 'userSignups'
  | 'driverRegistrations'
  | 'driverApprovals';

// Fucntion to quickly switch between chart metrics with their labels and colors
const dashboardChartMetrics: Array<{
  key: DashboardChartMetric;
  label: string;
  color: string;
}> = [
  {
    key: 'earnings',
    label: 'Earnings',
    color: 'var(--red-card-bg)',
  },
  {
    key: 'rides',
    label: 'Rides',
    color: 'var(--teal-card-bg)',
  },
  {
    key: 'userSignups',
    label: 'Daily User Signups',
    color: 'var(--blue-card-bg)',
  },
  {
    key: 'driverRegistrations',
    label: 'Driver Registrations',
    color: 'var(--yellow-card-bg)',
  },
  {
    key: 'driverApprovals',
    label: 'Driver Approvals',
    color: 'var(--green-card-bg)',
  },
];

// Helper functions for formatting chart labels, metric values, and colors
function formatDashboardChartDate(dateValue: string): string {
  if (dateValue.endsWith('+02:00')) {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Blantyre',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(dateValue));
  }
  // API buckets are Malawi calendar dates, not UTC instants to shift into the browser timezone.
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    return formatDate(`${dateValue}T00:00:00`, {
      emptyText: dateValue,
    }).split(',')[0];
  }
  return formatDate(dateValue, { emptyText: dateValue });
}

function formatCompactMetricValue(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }

  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: value >= 100 ? 0 : 1,
  }).format(value);
}

function formatDashboardMetricValue(
  metric: DashboardChartMetric,
  value: number,
  mode: 'full' | 'compact' = 'full',
): string {
  const safeValue = Number.isFinite(value) ? value : 0;

  if (metric === 'earnings') {
    return mode === 'compact'
      ? `MWK\u00a0${formatCompactMetricValue(safeValue)}`
      : formatMK(safeValue);
  }

  if (mode === 'compact') {
    return formatCompactMetricValue(safeValue);
  }

  return safeValue.toLocaleString('en-US', {
    maximumFractionDigits: 0,
  });
}

function getDashboardPercentColor(value: number): string {
  const clampedValue = Math.max(
    0,
    Math.min(100, Number.isFinite(value) ? value : 0),
  );
  const hue = (clampedValue / 100) * 120;

  return `hsl(${hue} 72% 42%)`;
}

function getDashboardAxisLambda(maxValue: number): number {
  let lambda = 0.5;
  let threshold = 10;

  while (maxValue > threshold) {
    lambda *= 10;
    threshold *= 10;
  }

  return lambda;
}

function getDashboardChartAxis(
  series: (DailyMetricPoint & { requested?: number })[],
) {
  const maxValue = series.reduce(
    (max, point) =>
      Math.max(
        max,
        point.requested ?? 0,
        Number.isFinite(point.value) ? point.value : 0,
      ),
    0,
  );
  const lambda = getDashboardAxisLambda(maxValue);
  const paddedMax = maxValue > 0 ? maxValue * 1.05 : lambda;
  const domainMax = Math.max(lambda, Math.ceil(paddedMax / lambda) * lambda);
  const roundedDomainMax = Number(domainMax.toFixed(2));
  const midTick = Number((roundedDomainMax / 2).toFixed(2));

  return {
    domainMax: roundedDomainMax,
    ticks: [0, midTick, roundedDomainMax],
  };
}

// const formatDateTime = formatDate; // dashboard sections

// // Reusable function to format ride types // dashboard sections
// function formatRideType(
// value: string | null | undefined,
// ): string {
// if (!value) {
// return '—';
// }
// // dashboard sections
// return value
// .replace(/_/g, ' ')
// .trim()
// .replace(/\b\w/g, (char) => char.toUpperCase());
// }

// function formatDistance( // dashboard sections
// distanceMeters: number | null | undefined,
// ): string {
// if (
// distanceMeters === null ||
// distanceMeters === undefined ||
// !Number.isFinite(distanceMeters)
// ) {
// return '—';
// }
// // dashboard sections
// return `${(distanceMeters / 1000).toFixed(1)} km`;
// }

function EarningsBreakdown({ metrics }: { metrics?: RidePeriodMetrics }) {
  return (
    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
      <span>
        Unresolved{' '}
        <span className="whitespace-nowrap">
          {formatMK(metrics?.unresolvedSpend)}
        </span>
      </span>
      <span>
        Cancelled rides loss{' '}
        <span className="whitespace-nowrap">
          {formatMK(metrics?.cancelledSpend)}
        </span>
      </span>
    </div>
  );
}

export default function DashboardPage() {
  // const queryClient = useQueryClient(); // dashboard sections
  const { hash } = useLocation();
  const chartMetricMenuRef = useRef<HTMLDivElement | null>(null);

  const mapCenters = {
    blantyre: [-15.7861, 35.0058] as [number, number],
    lilongwe: [-13.9833, 33.7833] as [number, number],
  } as const;

  const [mapCity] = useState<keyof typeof mapCenters>('blantyre');

  const [chartMetric, setChartMetric] = useState<DashboardChartMetric>('rides');
  const [isChartMetricMenuOpen, setIsChartMetricMenuOpen] = useState(false);
  const {
    period: chartPeriod,
    setPeriod: setChartPeriod,
    bounds: chartBounds,
  } = useAdminPeriod({ preset: 'month', from: '', to: '' });
  const {
    period: ridesPeriod,
    setPeriod: setRidesPeriod,
    bounds: ridesBounds,
  } = useAdminPeriod({
    preset: 'today',
    from: '',
    to: '',
  });
  const {
    period: earningsPeriod,
    setPeriod: setEarningsPeriod,
    bounds: earningsBounds,
  } = useAdminPeriod({ preset: 'today', from: '', to: '' });
  // const [expandedLiveRideId, setExpandedLiveRideId] = // dashboard sections
  // useState<string | null>(null);

  useEffect(() => {
    if (!isChartMetricMenuOpen) {
      return undefined;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (chartMetricMenuRef.current?.contains(event.target as Node)) {
        return;
      }

      setIsChartMetricMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsChartMetricMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isChartMetricMenuOpen]);

  useEffect(() => {
    if (hash !== '#live-driver-map') return;

    const frame = window.requestAnimationFrame(() => {
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      document.getElementById('live-driver-map')?.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [hash]);

  const {
    data: stats,
    isLoading,
    error,
  } = useQuery({
    queryKey: adminQueryKeys.stats.all,
    queryFn: getStats,
    refetchInterval: adminPollingTiers.frequent,
  });

  // const { data: liveRides } = useQuery({ // dashboard sections
  // queryKey: adminQueryKeys.dashboard.liveRides,
  // queryFn: () =>
  // getLiveRides({
  // limit: DASHBOARD_LIVE_ACTIVITY_LIMIT,
  // pageSize: DASHBOARD_LIVE_ACTIVITY_LIMIT,
  // liveOnly: true,
  // }),
  // refetchInterval: adminPollingTiers.realtime,
  // });

  const ridesPeriodQuery = useRidePeriodMetrics(
    ridesBounds,
    'normal',
    true,
    adminPollingTiers.realtime,
  );
  const earningsPeriodQuery = useRidePeriodMetrics(earningsBounds, 'normal');
  const rideChartQuery = useRidePeriodMetrics(
    chartBounds,
    'normal',
    chartMetric === 'rides' || chartMetric === 'earnings',
  );

  // const formatLiveRideStatus = ( // dashboard sections
  // status: string | null | undefined,
  // ) => {
  // if (!status) return '—';
  // return status
  // .toString()
  // .replace(/_/g, ' ')
  // .trim()
  // .replace(
  // /\b\w/g,
  // (c: string) =>
  // c.charAt(0).toUpperCase() + c.slice(1),
  // );
  // };

  // const cancelRideMutation = useMutation({ // dashboard sections
  // mutationFn: ({
  // rideId,
  // reason,
  // }: {
  // rideId: string;
  // reason?: string;
  // }) => adminCancelRide(rideId, { reason }),
  // onSuccess: async () => {
  // await Promise.all([
  // queryClient.invalidateQueries({
  // queryKey: adminQueryKeys.dashboard.liveRides,
  // }),
  // queryClient.invalidateQueries({
  // queryKey: adminQueryKeys.stats.all,
  // }),
  // ]);
  // },
  // });

  // const [ // dashboard sections
  // ridePendingReassignment,
  // setRidePendingReassignment,
  // ] = useState<AdminLiveRide | null>(null);

  const { data: pulse } = useQuery({
    queryKey: adminQueryKeys.dashboard.pulse,
    queryFn: getPulse,
    refetchInterval: adminPollingTiers.frequent,
  });

  const growthDays = 30;
  // Growth data fetched for potential use in future analytics
  useQuery({
    queryKey: adminQueryKeys.dashboard.growthFinance(growthDays),
    queryFn: () => getGrowthFinance(growthDays),
    refetchInterval: adminPollingTiers.slow,
  });

  // // Promo stats // dashboard sections
  // const promoStatsDays = 30;
  // const { data: promoStats } = useQuery({
  // queryKey:
  // adminQueryKeys.dashboard.promoStats(promoStatsDays),
  // queryFn: () => getPromoStats(promoStatsDays),
  // refetchInterval: adminPollingTiers.slow,
  // });

  const chartQueryParams = {
    fromUtc: chartBounds.fromUtc,
    toUtc: chartBounds.toUtc,
    unboundedFrom: !chartBounds.fromUtc,
    scope: 'normal' as const,
    includeHourly: chartPeriod.preset === 'today',
  };
  const chartQuery = useQuery({
    queryKey: ['adminCharts', chartQueryParams],
    queryFn: ({ signal }) => getCharts(chartQueryParams, signal),
    enabled: !chartBounds.error && chartMetric !== 'rides',
    refetchInterval: adminPollingTiers.standard,
  });
  const earningsQueryParams = {
    fromUtc: earningsBounds.fromUtc,
    toUtc: earningsBounds.toUtc,
    unboundedFrom: !earningsBounds.fromUtc,
    scope: 'normal' as const,
    includeHourly: earningsPeriod.preset === 'today',
  };
  const earningsQuery = useQuery({
    queryKey: ['adminCharts', earningsQueryParams],
    queryFn: ({ signal }) => getCharts(earningsQueryParams, signal),
    enabled: !earningsBounds.error,
    refetchInterval: adminPollingTiers.standard,
  });
  const chartData =
    chartBounds.error || chartQuery.isError ? undefined : chartQuery.data;
  const activeChartQuery =
    chartMetric === 'rides' ? rideChartQuery : chartQuery;
  const chartReady = !chartBounds.error && activeChartQuery.isSuccess;
  const chartRides =
    chartMetric === 'rides' && chartReady ? rideChartQuery.data : undefined;

  // These driver breakdowns are lifetime snapshots, independent of the chart's selected period.
  const { data: charts } = useQuery({
    queryKey: adminQueryKeys.dashboard.charts(1),
    queryFn: ({ signal }) => getCharts(1, signal),
    refetchInterval: adminPollingTiers.standard,
  });

  // const navigate = useNavigate(); // dashboard sections
  // const handleClick = (internalRoute: string) => {
  // navigate(internalRoute);
  // };

  // const liveActivityRows = useMemo(() => { // dashboard sections
  // return [...(liveRides?.rides ?? [])].sort(
  // (left, right) =>
  // new Date(right.requestedAt).getTime() -
  // new Date(left.requestedAt).getTime(),
  // );
  // }, [liveRides?.rides]);
  // const topTwentyRows = liveActivityRows.slice(
  // 0,
  // DASHBOARD_LIVE_ACTIVITY_LIMIT,
  // );

  const chartMetricConfig = useMemo(() => {
    const buildConfig = (
      label: string,
      color: string,
      tooltipLabel: string,
      description: string,
      series: DailyMetricPoint[],
    ) => ({
      label,
      color,
      tooltipLabel,
      description,
      series,
      total: series.reduce(
        (sum, point) => sum + (Number.isFinite(point.value) ? point.value : 0),
        0,
      ),
    });

    switch (chartMetric) {
      case 'earnings':
        return buildConfig(
          'Earnings',
          'var(--red-card-bg)',
          'Earnings',
          'Normal-ride earnings in the selected Malawi business period',
          (chartPeriod.preset === 'today'
            ? chartData?.earningsPerHour
            : chartData?.earningsPerDay) ?? [],
        );
      case 'userSignups':
        return buildConfig(
          'Daily User Signups',
          'var(--blue-card-bg)',
          'User Signups',
          'New user accounts in the selected Malawi business period',
          (chartPeriod.preset === 'today'
            ? chartData?.userSignupsPerHour
            : chartData?.userSignupsPerDay) ?? [],
        );
      case 'driverRegistrations':
        return buildConfig(
          'Driver Registrations',
          'var(--yellow-card-bg)',
          'Driver Registrations',
          'Driver registrations in the selected Malawi business period',
          (chartPeriod.preset === 'today'
            ? chartData?.driverRegistrationsPerHour
            : chartData?.driverRegistrationsPerDay) ?? [],
        );
      case 'driverApprovals':
        return buildConfig(
          'Driver Approvals',
          'var(--green-card-bg)',
          'Driver Approvals',
          'Driver approvals in the selected Malawi business period',
          (chartPeriod.preset === 'today'
            ? chartData?.driverApprovalsPerHour
            : chartData?.driverApprovalsPerDay) ?? [],
        );
      case 'rides':
      default:
        return buildConfig(
          'Rides',
          COMPLETED_COLOR,
          'Completed',
          'Normal rides · Malawi business period',
          chartRides
            ? ridePeriodSeries(
                chartRides,
                chartBounds,
                chartPeriod.preset === 'today',
                rideChartQuery.dataUpdatedAt,
              )
            : [],
        );
    }
  }, [
    chartData,
    chartMetric,
    chartPeriod.preset,
    chartRides,
    rideChartQuery.dataUpdatedAt,
    chartBounds.fromUtc,
    chartBounds.toUtc,
  ]);

  const chartAxis = useMemo(
    () => getDashboardChartAxis(chartMetricConfig.series),
    [chartMetricConfig.series],
  );
  const chartTotalLabel = chartReady
    ? formatDashboardMetricValue(
        chartMetric,
        chartRides?.completedCount ?? chartMetricConfig.total,
      )
    : '—';
  const activeChartMetric =
    dashboardChartMetrics.find(
      (metricOption) => metricOption.key === chartMetric,
    ) ?? dashboardChartMetrics[0];

  const ridesInPeriod =
    ridesBounds.error || ridesPeriodQuery.isError
      ? undefined
      : ridesPeriodQuery.data;
  const earningsMetrics =
    earningsBounds.error || earningsPeriodQuery.isError
      ? undefined
      : earningsPeriodQuery.data;

  const earningsSummarySeries =
    earningsBounds.error || earningsQuery.isError
      ? undefined
      : earningsQuery.data?.earningsPerDay;
  const earningsInPeriod = earningsSummarySeries?.reduce(
    (sum, point) => sum + point.value,
    0,
  );
  const earningsTrendSeries =
    earningsBounds.error || earningsQuery.isError
      ? undefined
      : earningsPeriod.preset === 'today'
        ? earningsQuery.data?.earningsPerHour
        : earningsSummarySeries;
  const ridesTrendSeries = useMemo(
    () =>
      ridesInPeriod
        ? ridePeriodSeries(
            ridesInPeriod,
            ridesBounds,
            ridesPeriod.preset === 'today',
            ridesPeriodQuery.dataUpdatedAt,
          )
        : [],
    [
      ridesInPeriod,
      ridesPeriodQuery.dataUpdatedAt,
      ridesBounds.fromUtc,
      ridesBounds.toUtc,
      ridesPeriod.preset,
    ],
  );

  const approvalBreakdown = charts?.driversByApprovalStatus ?? [];
  const approvalTotal = approvalBreakdown.reduce(
    (sum, p) => sum + (p.value ?? 0),
    0,
  );
  const approvedCount =
    approvalBreakdown.find((p) =>
      String(p.category).toLowerCase().includes('approved'),
    )?.value ?? 0;
  const approvedPct: number =
    approvalTotal > 0
      ? parseFloat(((approvedCount / approvalTotal) * 100).toFixed(1))
      : 0;

  const feeBreakdown = charts?.driversByRegistrationFeeStatus ?? [];
  const feeTotal = feeBreakdown.reduce((sum, p) => sum + (p.value ?? 0), 0);
  const totalDrivers = stats?.totalDrivers ?? 0;
  const paidCountNumber: number = Math.trunc(
    ((feeBreakdown.find((p) =>
      String(p.category).toLowerCase().includes('paid'),
    )?.value ?? 0) *
      totalDrivers) /
      100,
  );
  const paidCount: number =
    feeBreakdown.find((p) => String(p.category).toLowerCase().includes('paid'))
      ?.value ?? 0;
  const paidPct: number =
    feeTotal > 0 ? parseFloat(((paidCount / feeTotal) * 100).toFixed(1)) : 0;

  if (isLoading) {
    return (
      <DataState
        kind="loading"
        label="Loading dashboard"
      />
    );
  }

  if (error) {
    return (
      <DataState
        kind="error"
        message="Failed to load dashboard stats"
      />
    );
  }

  return (
    <div className="space-y-0">
      {
        // {ridePendingReassignment && (
        //   <RideReassignmentDialog
        //     ride={ridePendingReassignment}
        //     onClose={() => setRidePendingReassignment(null)}
        //     onReassigned={() => {
        //       setRidePendingReassignment(null);
        //       void queryClient.invalidateQueries();
        //     }}
        //   />
        // )}
      }
      <div className="mb-4">
        <PageHeader
          title="Dashboard"
          subtitle="Visualise and monitor driver activity and performance. Today's operations · All ride scopes · Malawi time"
          right={<MalawiClock />}
        />
      </div>

      {/* Today's operations: each card opens Rides Activity */}
      <MetricsGridFive extraClass="border-t border-border pb-4">
        <MetricCard
          link="/rides-activity"
          label="Rider : Driver Ratio"
          value={
            pulse?.riderToDriverRatio === null ||
            pulse?.riderToDriverRatio === undefined
              ? '—'
              : `${pulse.riderToDriverRatio.toFixed(2)}x`
          }
          note={
            pulse
              ? `${pulse.activeRidersToday} riders / ${pulse.onlineDrivers} online drivers`
              : '—'
          }
        />

        <MetricCard
          link="/rides-activity"
          label="Fulfillment Rate Today"
          value={
            pulse ? `${pulse.fulfillmentRateTodayPercent.toFixed(1)}%` : '—'
          }
          note={
            pulse
              ? `${pulse.totalRidesCompletedToday} completed / ${pulse.totalRidesRequestedToday} requested`
              : '—'
          }
        />

        <MetricCard
          link="/rides-activity"
          label="Average Ride Waiting Time (Today)"
          value={
            pulse?.averageWaitTimeMinutesToday === null ||
            pulse?.averageWaitTimeMinutesToday === undefined
              ? '—'
              : `${pulse.averageWaitTimeMinutesToday.toFixed(2)} mins`
          }
          note={
            pulse?.averageWaitTimeMinutesAllTime == null
              ? '—'
              : `All time average: ${pulse.averageWaitTimeMinutesAllTime.toFixed(2)} mins`
          }
        />

        <MetricCard
          link="/rides-activity"
          label="Total KM Driven"
          value={
            pulse ? `${pulse.totalKilometresDrivenToday.toFixed(2)} km` : '—'
          }
          note={
            pulse
              ? `All-time: ${pulse.totalKilometresDrivenAllTime.toFixed(1)} km`
              : '—'
          }
        />

        <MetricCard
          link="/rides-activity"
          label="Total Hours Logged (Today)"
          value={pulse ? `${pulse.onTripHoursToday.toFixed(2)} hrs` : '—'}
          note={`Online: ${pulse?.onlineHoursToday === null || pulse?.onlineHoursToday === undefined ? '—' : `${pulse.onlineHoursToday.toFixed(2)}h`} · On Trip: ${pulse ? `${pulse.onTripHoursToday.toFixed(2)}h` : '—'}`}
        />
      </MetricsGridFive>

      {/* Operational Health */}
      {/* <div className="mb-4">
        <h2 className="text-xs font-medium text-foreground tracking-wide mb-2">Operational Health</h2>
      </div> */}

      {/* Overview KPIs */}
      <BorderedPageSection
        padding="none"
        divideCells
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,0.7fr)_minmax(0,0.7fr)] gap-0 md:gap-4"
      >
        {/* Rides Today */}
        <div className={TOP_KPI_CLASS_EXTRA}>
          <div>
            <BorderedPageSectionHeader
              title={`Rides Completed ${ridePeriodLabels[ridesPeriod.preset]}`}
              right={
                <DashboardViewLink to="/rides-activity">
                  View Rides
                </DashboardViewLink>
              }
            />
            <AdminPeriodSelector
              label="Dashboard rides"
              value={ridesPeriod}
              onChange={setRidesPeriod}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Normal rides · Malawi business period
            </p>
          </div>

          <div className="mt-2 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-col gap-1">
                <p className="admin-text-metric">
                  {ridesInPeriod?.completedCount.toLocaleString() ?? '—'}
                </p>
                <span className="text-xs text-muted-foreground">
                  {ridesInPeriod?.requestedCount.toLocaleString() ?? '—'}{' '}
                  {ridesInPeriod?.requestedCount === 1 ? 'ride' : 'rides'} requested
                </span>
                <span className="text-xs text-muted-foreground">
                  {ridesInPeriod?.unresolvedCount.toLocaleString() ?? '—'} In Progress
                </span>
              </div>
              {!ridesBounds.error && ridesPeriodQuery.isLoading ? (
                <p
                  role="status"
                  className="mt-1 text-xs text-muted-foreground"
                >
                  Loading ride totals...
                </p>
              ) : null}
              {!ridesBounds.error && ridesPeriodQuery.isError ? (
                <InlineNotice
                  tone="error"
                  className="mt-1"
                >
                  Failed to load ride totals.
                </InlineNotice>
              ) : null}
            </div>
            {ridesTrendSeries.length > 0 ? (
              <div
                className="w-24 h-10 flex-shrink-0"
                style={{ color: COMPLETED_COLOR }}
              >
                <Sparkline
                  values={ridesTrendSeries.map((point) => point.value)}
                />
              </div>
            ) : null}
          </div>
        </div>

        {/* Earnings Today */}
        <div className={`${TOP_KPI_CLASS_EXTRA} md:pl-5`}>
          <div>
            <BorderedPageSectionHeader
              title={
                earningsPeriod.preset === 'today'
                  ? 'Earnings Today'
                  : 'Earnings'
              }
              right={
                <DashboardViewLink to="/finances">
                  View Finances
                </DashboardViewLink>
              }
            />
            <AdminPeriodSelector
              label="Dashboard earnings"
              value={earningsPeriod}
              onChange={setEarningsPeriod}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Completed normal rides · Malawi business period
            </p>
          </div>

          <div className="mt-2 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-col gap-1">
                <p className="admin-text-metric">
                  {formatMK(earningsInPeriod)}
                </p>
                <EarningsBreakdown metrics={earningsMetrics} />
              </div>
              {!earningsBounds.error && earningsPeriodQuery.isError ? (
                <InlineNotice
                  tone="error"
                  className="mt-1"
                >
                  Failed to load unresolved and cancelled fares.
                </InlineNotice>
              ) : null}
              {!earningsBounds.error && earningsQuery.isLoading ? (
                <p
                  role="status"
                  className="mt-1 text-xs text-muted-foreground"
                >
                  Loading earnings...
                </p>
              ) : null}
              {!earningsBounds.error && earningsQuery.isError ? (
                <InlineNotice
                  tone="error"
                  className="mt-1"
                >
                  Failed to load earnings.
                </InlineNotice>
              ) : null}
            </div>
            {earningsTrendSeries && earningsTrendSeries.length > 0 ? (
              <div className="w-24 h-10 text-[#FF0000] flex-shrink-0">
                <Sparkline
                  values={earningsTrendSeries.map((point) => point.value)}
                />
              </div>
            ) : null}
          </div>
        </div>

        {/* Driver Approvals Pie Chart */}
        <div className={TOP_PIE_CLASS}>
          <div className="flex flex-col justify-center">
            <BorderedPageSectionHeader title="Drivers Approved" />
            {/* <div className="text-[11px] text-muted-foreground mb-2">Approval rate breakdown</div> */}

            <div className="mt-0 space-y-1">
              <div className="text-xs font-medium text-muted-foreground">
                Total:{' '}
                <span className="font-medium text-foreground">
                  {stats?.totalDrivers ?? 0}
                </span>
              </div>
              <div className="text-xs font-medium text-muted-foreground">
                Pending:{' '}
                <span className="font-medium text-foreground">
                  {stats?.pendingApprovalCount ?? 0}
                </span>
              </div>
            </div>
            <div className="mt-2">
              <DashboardViewLink to="/drivers">View Drivers</DashboardViewLink>
            </div>
          </div>

          <div className="relative h-[80px] w-[80px] shrink-0">
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <PieChart>
                <Pie
                  data={[{ value: 1 }]}
                  dataKey="value"
                  cx="50%"
                  cy="50%"
                  innerRadius={28}
                  outerRadius={38}
                  stroke="none"
                  isAnimationActive={false}
                >
                  <Cell fill="#eef2f7" />
                </Pie>
                <Pie
                  data={[
                    {
                      name: 'Approved',
                      value: approvedPct,
                    },
                    {
                      name: 'Pending',
                      value: Math.max(0, 100 - approvedPct),
                    },
                  ]}
                  dataKey="value"
                  cx="50%"
                  cy="50%"
                  innerRadius={28}
                  outerRadius={38}
                  stroke="none"
                  paddingAngle={0}
                >
                  <Cell fill={getDashboardPercentColor(approvedPct)} />
                  <Cell fill="transparent" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="text-xs font-medium text-foreground">
                {approvedPct}%
              </div>
            </div>
          </div>
        </div>

        {/* Registration Fees Pie Chart */}
        <div className={TOP_PIE_CLASS}>
          <div className="flex flex-col justify-center">
            <BorderedPageSectionHeader title="Registrations Paid" />
            {/* <div className="text-[11px] text-muted-foreground mb-2">Fee payment rate</div> */}

            <div className="mt-0 space-y-1">
              <div className="text-xs font-medium text-muted-foreground">
                Total:{' '}
                <span className="font-medium text-foreground">
                  {stats?.totalDrivers ?? 0}
                </span>
              </div>
              <div className="text-xs font-medium text-muted-foreground">
                Paid:{' '}
                <span className="font-medium text-foreground">
                  {paidCountNumber}
                </span>
              </div>
            </div>
            <div className="mt-2">
              <DashboardViewLink to="/drivers">View Drivers</DashboardViewLink>
            </div>
          </div>

          <div className="relative h-[80px] w-[80px] shrink-0">
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <PieChart>
                <Pie
                  data={[{ value: 1 }]}
                  dataKey="value"
                  cx="50%"
                  cy="50%"
                  innerRadius={28}
                  outerRadius={38}
                  stroke="none"
                  isAnimationActive={false}
                >
                  <Cell fill="#eef2f7" />
                </Pie>
                <Pie
                  data={[
                    { name: 'Paid', value: paidPct },
                    {
                      name: 'Unpaid',
                      value: Math.max(0, 100 - paidPct),
                    },
                  ]}
                  dataKey="value"
                  cx="50%"
                  cy="50%"
                  innerRadius={28}
                  outerRadius={38}
                  stroke="none"
                  paddingAngle={0}
                >
                  <Cell fill={getDashboardPercentColor(paidPct)} />
                  <Cell fill="transparent" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="text-xs font-medium text-foreground">
                {paidPct}%
              </div>
            </div>
          </div>
        </div>
      </BorderedPageSection>

      {/* Rides Charts */}
      <BorderedPageSection className="grid grid-cols-1 lg:grid-cols-12 gap-2">
        {!chartBounds.error && (
          <div className="lg:col-span-12 overflow-hidden bg-card">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div
                  ref={chartMetricMenuRef}
                  className="relative inline-flex max-w-full flex-col"
                >
                  <button
                    type="button"
                    aria-expanded={isChartMetricMenuOpen}
                    aria-haspopup="menu"
                    onClick={() =>
                      setIsChartMetricMenuOpen((isOpen) => !isOpen)
                    }
                    className="inline-flex min-w-[240px] max-w-full items-center justify-between gap-2 rounded-full border border-border bg-[var(--metric-bg)] px-4 py-1.5 max-sm:min-h-11 text-xs font-medium text-white shadow-sm transition-colors hover:bg-[var(--metric-bg-hover)]"
                    style={
                      {
                        '--metric-bg': activeChartMetric.color,
                        '--metric-bg-hover': `color-mix(in srgb, ${activeChartMetric.color} 88%, black)`,
                      } as React.CSSProperties
                    }
                  >
                    <span className="min-w-0 truncate">
                      {activeChartMetric.label}
                    </span>
                    <EcorideExpandMoreIcon
                      aria-hidden="true"
                      className={`flex-shrink-0 transition-transform ${isChartMetricMenuOpen ? 'rotate-180' : ''}`}
                      sx={{ fontSize: 16 }}
                    />
                  </button>

                  {isChartMetricMenuOpen && (
                    <div className="absolute left-0 top-[calc(100%+0.75rem)] z-10 min-w-[240px] overflow-hidden rounded-[20px] border border-border bg-card shadow-[0_24px_60px_-40px_rgba(15,23,42,0.45)]">
                      <div className="p-3">
                        {dashboardChartMetrics.map((metricOption) => {
                          const isActive = metricOption.key === chartMetric;

                          return (
                            <button
                              key={metricOption.key}
                              type="button"
                              role="menuitemradio"
                              aria-checked={isActive}
                              onClick={() => {
                                setChartMetric(metricOption.key);
                                setIsChartMetricMenuOpen(false);
                              }}
                              className="flex w-full items-center justify-between gap-2 rounded-[16px] px-4 py-1.5 max-sm:min-h-11 text-left text-xs font-medium text-foreground hover:bg-muted"
                              style={
                                isActive
                                  ? {
                                      backgroundColor: `color-mix(in srgb, ${metricOption.color} 12%, white)`,
                                      color: metricOption.color,
                                    }
                                  : undefined
                              }
                            >
                              <span>{metricOption.label}</span>
                              <span
                                className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
                                style={{
                                  backgroundColor: metricOption.color,
                                }}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                <div className="mt-2 flex flex-col items-start gap-1">
                  <div className="flex items-baseline gap-3">
                    <p className="admin-text-metric tracking-tight">
                      {chartTotalLabel}
                    </p>
                    {chartMetric === 'rides' && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <span
                          aria-hidden="true"
                          className="w-4 border-t-2"
                          style={{ borderColor: COMPLETED_COLOR }}
                        />
                        Completed
                      </span>
                    )}
                  </div>
                  {chartMetric === 'rides' && (
                    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <span
                          aria-hidden="true"
                          className="w-4 border-t-2 border-dashed opacity-60"
                          style={{ borderColor: REQUESTED_COLOR }}
                        />
                        {chartRides?.requestedCount.toLocaleString() ?? '—'}{' '}
                        requested
                      </span>
                      <span>
                        {chartRides?.unresolvedCount.toLocaleString() ?? '—'} In Progress
                      </span>
                    </div>
                  )}
                  {chartMetric === 'earnings' && (
                    <>
                      <EarningsBreakdown
                        metrics={rideChartQuery.isError ? undefined : rideChartQuery.data}
                      />
                      {rideChartQuery.isError && (
                        <InlineNotice tone="error">
                          Failed to load unresolved and cancelled fares.
                        </InlineNotice>
                      )}
                    </>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {chartMetricConfig.description}
                </p>
              </div>

              <AdminPeriodSelector
                label="Dashboard chart"
                value={chartPeriod}
                onChange={setChartPeriod}
              />
            </div>

            {activeChartQuery.isLoading ? (
              <p
                role="status"
                className="text-xs text-muted-foreground"
              >
                Loading chart...
              </p>
            ) : null}
            {activeChartQuery.isError ? (
              <InlineNotice tone="error">Failed to load chart.</InlineNotice>
            ) : null}
            <div className="w-full h-[440px] max-sm:h-[300px] bg-card pt-2">
              <ResponsiveContainer>
                <AreaChart
                  data={chartMetricConfig.series}
                  margin={{
                    top: 16,
                    right: 12,
                    left: 0,
                    bottom: 0,
                  }}
                >
                  <defs>
                    <linearGradient
                      id="dashboardAreaFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor={chartMetricConfig.color}
                        stopOpacity={0.18}
                      />
                      <stop
                        offset="100%"
                        stopColor={chartMetricConfig.color}
                        stopOpacity={0.04}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="var(--admin-chart-grid)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatDashboardChartDate}
                    tickLine={false}
                    axisLine={false}
                    height={52}
                    tickMargin={12}
                    minTickGap={28}
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                  />
                  <YAxis
                    domain={[0, chartAxis.domainMax]}
                    ticks={chartAxis.ticks}
                    axisLine={false}
                    tickLine={false}
                    tickMargin={8}
                    width={58}
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                    tickFormatter={(value: number) =>
                      formatDashboardMetricValue(
                        chartMetric,
                        Number(value),
                        'compact',
                      )
                    }
                  />
                  <Tooltip
                    labelFormatter={(label) =>
                      formatDashboardChartDate(String(label))
                    }
                    formatter={(value) =>
                      formatDashboardMetricValue(
                        chartMetric,
                        toChartNumber(value),
                      )
                    }
                    contentStyle={{
                      borderRadius: 20,
                      border: '1px solid #e5e7eb',
                      boxShadow: '0 24px 60px -40px rgba(15,23,42,0.45)',
                    }}
                  />
                  {chartMetric === 'rides' && (
                    <Area
                      type="monotone"
                      dataKey="requested"
                      name="Requested"
                      stroke={REQUESTED_COLOR}
                      strokeOpacity={0.6}
                      strokeWidth={3}
                      strokeDasharray="6 4"
                      fill="none"
                      dot={
                        chartMetricConfig.series.length === 1 ? { r: 3 } : false
                      }
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="value"
                    name={chartMetricConfig.tooltipLabel}
                    stroke={chartMetricConfig.color}
                    strokeWidth={3}
                    fill="url(#dashboardAreaFill)"
                    dot={
                      chartMetricConfig.series.length === 1 ? { r: 3 } : false
                    }
                    activeDot={{
                      r: 5,
                      strokeWidth: 0,
                      fill: chartMetricConfig.color,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* <div className="bg-white border border-border p-4 lg:col-span-8">
          <div className="flex items-start justify-between gap-2 mb-4">
            <h2 className="text-xs font-medium text-muted-foreground ">Live Map</h2>
            <div className="text-xs text-muted-foreground">Drivers & surge visualization</div>
          </div>
          <div className="mb-4 flex items-center gap-2">
            <div className="inline-flex items-center border border-border bg-white p-1">
              <button
                type="button"
                onClick={() => setMapCity('blantyre')}
                className={`px-2 py-0.5 text-xs font-medium transition-colors ${
                  mapCity === 'blantyre'
                    ? 'bg-[#FF0000] text-white'
                    : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                Blantyre
              </button>
              <button
                type="button"
                onClick={() => setMapCity('lilongwe')}
                className={`px-2 py-0.5 text-xs font-medium transition-colors ${
                  mapCity === 'lilongwe'
                    ? 'bg-[#FF0000] text-white'
                    : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                Lilongwe
              </button>
            </div>
          </div>
          <AdminLiveMap center={mapCenters[mapCity]} zoom={12} />
        </div> */}
      </BorderedPageSection>

      {/* Hotspot Heatmap */}
      <div
        id="live-driver-map"
        className="scroll-mt-4"
      >
        {/* Hotspot Heatmap */}
        <HotspotHeatmap
          defaultCenter={mapCenters[mapCity]}
          defaultZoom={12}
        />
      </div>

      {/* Growth & Finance */}
      {/* <div className="mb-4">
        <div className="flex items-start justify-between gap-2 mb-4">
          <div>
            <h2 className="text-xs font-medium text-foreground tracking-wide">Growth Metrics</h2>
            <p className="text-xs text-muted-foreground">
              Visualize growth metrucs
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={isExportingGrowth}
              onClick={async () => {
                try {
                  setIsExportingGrowth(true);
                  await downloadGrowthFinancePdf(growthDays);
                } finally {
                  setIsExportingGrowth(false);
                }
              }}
            >
              {isExportingGrowth ? 'Downloading…' : 'Download PDF'}
            </button>
            <button
              type="button"
              className="btn-outline"
              disabled={isExportingGrowth}
              onClick={async () => {
                try {
                  setIsExportingGrowth(true);
                  await downloadGrowthFinanceXlsx(growthDays);
                } finally {
                  setIsExportingGrowth(false);
                }
              }}
            >
              {isExportingGrowth ? 'Downloading…' : 'Download XLSX'}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="admin-panel p-4">
            <div className="text-xs font-medium text-muted-foreground ">Acquisition Funnel ({growthDays}d)</div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">New Riders</span>
                <span className="font-medium text-foreground">{growth?.newRiders ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Requested Ride</span>
                <span className="font-medium text-foreground">{growth?.ridersRequestedRide ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Completed Ride</span>
                <span className="font-medium text-foreground">{growth?.ridersCompletedRide ?? '—'}</span>
              </div>
            </div>
          </div>

          <div className="admin-panel p-4">
            <div className="text-xs font-medium text-muted-foreground ">ARPU ({growthDays}d)</div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Rider</span>
                <span className="font-medium text-foreground">
                  {formatMKDecimal(growth?.arpuRiderMwk)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Driver</span>
                <span className="font-medium text-foreground">
                  {formatMKDecimal(growth?.arpuDriverMwk)}
                </span>
              </div>
            </div>
          </div>

          <div className="admin-panel p-4">
            <div className="text-xs font-medium text-muted-foreground ">Churn Rate ({growthDays}d)</div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Rider</span>
                <span className="font-medium text-foreground">
                  {growth?.riderChurnRatePercent === null || growth?.riderChurnRatePercent === undefined ? '—' : `${growth.riderChurnRatePercent.toFixed(0)}%`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Driver</span>
                <span className="font-medium text-foreground">
                  {growth?.driverChurnRatePercent === null || growth?.driverChurnRatePercent === undefined ? '—' : `${growth.driverChurnRatePercent.toFixed(0)}%`}
                </span>
              </div>
            </div>
          </div>

          <div className="admin-panel p-4">
            <div className="text-xs font-medium text-muted-foreground ">CAC ({growthDays}d)</div>
            <div className="mt-1 text-xl font-medium text-foreground">
              {formatMKDecimal(growth?.cacMwk)}
            </div>
          </div>
        </div>
      </div> */}

      {
        // Promotional Usage and Rides Activity are hidden from the dashboard.
        // Uncomment this block (and the declarations marked "dashboard sections")
        // to restore them.
        // {/* Promotional Impact */}
        // <div className="mb-4">
        //   {/* <div className="flex items-start justify-between gap-2 mb-4">
        //     <div>
        //       <h2 className="text-xs font-medium text-foreground tracking-wide">Promotional Impact ({promoStatsDays}d)</h2>
        //       <p className="text-xs text-muted-foreground">
        //         Monitor the impact of promotions on earnings and ride volume
        //       </p>
        //     </div>
        //     <div className="flex items-center gap-2">
        //       <button
        //         type="button"
        //         className="btn-secondary"
        //         onClick={async () => {
        //           handleClick("/promotions")
        //         }}
        //       >
        //         Manage Promotions →
        //       </button>
        //     </div>
        //   </div> */}
        //   {/* <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
        //     <div className="admin-panel p-4">
        //       <div className="text-xs font-medium text-muted-foreground ">Total Redemptions</div>
        //       <div className="mt-1 text-xl font-medium text-foreground">
        //         {promoStats?.totalRedemptions ?? 0}
        //       </div>
        //       <div className="mt-1 text-xs text-muted-foreground">Rides with promo applied</div>
        //     </div>
        //
        //     <div className="admin-panel p-4">
        //       <div className="text-xs font-medium text-muted-foreground ">Total Discounts Given</div>
        //       <div className="mt-1 text-xl font-medium text-[#FF0000]">
        //         -{formatMK(promoStats?.totalDiscountMwk ?? 0)}
        //       </div>
        //       <div className="mt-1 text-xs text-muted-foreground">Revenue impact from promos</div>
        //     </div>
        //
        //     <div className="admin-panel p-4">
        //       <div className="text-xs font-medium text-muted-foreground ">Original Fares</div>
        //       <div className="mt-1 text-xl font-medium text-foreground">
        //         {formatMK(promoStats?.totalOriginalFareMwk ?? 0)}
        //       </div>
        //       <div className="mt-1 text-xs text-muted-foreground">Before promo discounts</div>
        //     </div>
        //
        //     <div className="admin-panel p-4">
        //       <div className="text-xs font-medium text-muted-foreground ">Actual Earnings</div>
        //       <div className="mt-1 text-xl font-medium text-green-600">
        //         {formatMK(promoStats?.totalActualFareMwk ?? 0)}
        //       </div>
        //       <div className="mt-1 text-xs text-muted-foreground">After promo discounts</div>
        //     </div>
        //   </div> */}
        //
        //   {/* Top Promos Table */}
        //   {promoStats?.topPromos &&
        //     promoStats.topPromos.length > 0 && (
        //       <div className="py-1">
        //         <div className="flex items-start justify-between gap-2 mb-4">
        //           <div>
        //             <h2 className="text-sm font-medium text-foreground">
        //               Promotional Usage
        //             </h2>
        //             <p className="text-xs text-muted-foreground">
        //               Top promos over the last{' '}
        //               {promoStatsDays} Malawi business days
        //             </p>
        //           </div>
        //           <button
        //             type="button"
        //             className="btn-secondary"
        //             onClick={async () => {
        //               handleClick('/promotions');
        //             }}
        //           >
        //             Manage Promotions
        //             <EcorideArrowRightIcon
        //               sx={{ ml: 1, fontSize: 16 }}
        //             />
        //           </button>
        //         </div>
        //         <TableSurface>
        //           <StandardTable>
        //             <StandardTableHead>
        //               <tr>
        //                 <StandardHeadCell className="w-[250px]">
        //                   Code
        //                 </StandardHeadCell>
        //                 <StandardHeadCell className="w-[170px]">
        //                   Title
        //                 </StandardHeadCell>
        //                 <StandardHeadCell className="w-[170px] text-right">
        //                   Redemptions
        //                 </StandardHeadCell>
        //                 <StandardHeadCell className="w-[170px] text-right">
        //                   Total Discount
        //                 </StandardHeadCell>
        //               </tr>
        //             </StandardTableHead>
        //             <tbody>
        //               {promoStats.topPromos
        //                 .slice(0, 5)
        //                 .map((promo) => (
        //                   <tr
        //                     key={promo.promotionId}
        //                     className="border-b border-gray-100 hover:bg-gray-50"
        //                   >
        //                     <td className="py-2 px-4 font-mono text-[#FF0000]">
        //                       {promo.code}
        //                     </td>
        //                     <td className="py-2 px-4 text-foreground">
        //                       {promo.title}
        //                     </td>
        //                     <td className="py-2 px-4 text-right font-medium">
        //                       {promo.usageCount}
        //                     </td>
        //                     <td className="py-2 px-4 text-right text-[#FF0000]">
        //                       -
        //                       {formatMK(
        //                         promo.totalDiscountMwk,
        //                       )}
        //                     </td>
        //                   </tr>
        //                 ))}
        //             </tbody>
        //           </StandardTable>
        //         </TableSurface>
        //       </div>
        //     )}
        // </div>
        //
        // {/* Live Activity */}
        // <div className="pb-4">
        //   <div className="flex flex-wrap items-start justify-between gap-2">
        //     <div>
        //       <h2 className="text-sm font-medium text-foreground">
        //         Rides Activity
        //       </h2>
        //       <p className="text-xs text-muted-foreground">
        //         Monitor the latest rides activity
        //       </p>
        //     </div>
        //     <div className="flex items-center gap-2">
        //       <button
        //         type="button"
        //         className="btn-secondary"
        //         onClick={() => navigate('/rides-activity')}
        //         // className="px-2 py-0.5 text-xs font-medium border border-gray-300 text-gray-700 hover:bg-gray-100"
        //       >
        //         View all rides activity
        //         <EcorideArrowRightIcon
        //           sx={{ ml: 1, fontSize: 16 }}
        //         />
        //       </button>
        //     </div>
        //   </div>
        //
        //   {liveActivityRows.length > 0 ? (
        //     <>
        //       {/* <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        //         <div className="rounded-lg border border-border bg-white dark:bg-slate-950 px-3 py-2">
        //           <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Total Rides</p>
        //           <p className="mt-1 text-xs font-medium text-foreground">{liveRides?.totalCount ?? liveActivityRows.length}</p>
        //         </div>
        //         <div className="rounded-lg border border-border bg-white px-3 py-2">
        //           <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Total Spend</p>
        //           <p className="mt-1 text-xs font-medium text-foreground">{formatMK(liveActivityTotalFare)}</p>
        //         </div>
        //         <div className="rounded-lg border border-border bg-white px-3 py-2">
        //           <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Showing</p>
        //           <p className="mt-1 text-xs font-medium text-foreground">{topTwentyRows.length} rides</p>
        //         </div>
        //         <div className="rounded-lg border border-border bg-white px-3 py-2">
        //           <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Page</p>
        //           <p className="mt-1 text-xs font-medium text-foreground">
        //             {`1 / ${Math.max(1, Math.ceil((liveRides?.totalCount ?? topTwentyRows.length) / DASHBOARD_LIVE_ACTIVITY_LIMIT))}`}
        //           </p>
        //         </div>
        //       </div> */}
        //
        //       <div className="admin-table-surface overflow-x-auto">
        //         <StandardTable className="standard-data-table min-w-full table-fixed text-xs">
        //           <thead>
        //             <tr className="text-left text-xs font-medium text-muted-foreground border-b border-border">
        //               <th className="py-2 pr-4">Rider</th>
        //               <th className="py-2 pr-4">Driver</th>
        //               <th className="py-2 pr-4">Status</th>
        //               <StandardHeadCell className="py-2 pr-4">
        //                 Ordered At
        //               </StandardHeadCell>
        //               <StandardHeadCell className="py-2 pr-4">
        //                 Accepted At
        //               </StandardHeadCell>
        //               <th className="py-2 pr-4">Ride Type</th>
        //               <th className="py-2 pr-4">Fare</th>
        //               <th className="py-2 pr-4">ETA</th>
        //               <th className="sticky-actions-head py-2 pr-4">
        //                 Actions
        //               </th>
        //             </tr>
        //           </thead>
        //           <tbody>
        //             {topTwentyRows.map((r) => {
        //               const isExpanded =
        //                 expandedLiveRideId === r.id;
        //
        //               return (
        //                 <Fragment key={r.id}>
        //                   <tr
        //                     className="border-b border-border hover:bg-gray-50"
        //                     onClick={() =>
        //                       setExpandedLiveRideId(
        //                         (current) =>
        //                           current === r.id
        //                             ? null
        //                             : r.id,
        //                       )
        //                     }
        //                   >
        //                     <td className="py-3 pr-4 text-foreground font-medium whitespace-nowrap">
        //                       <Link to={`/riders?riderId=${encodeURIComponent(r.riderId)}`}
        //                         className="text-blue-600 underline dark:text-blue-400" onClick={(event) => event.stopPropagation()}>{r.riderName}</Link>
        //                     </td>
        //                     <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">
        //                       {r.driverId && r.driverName ? <Link to={`/drivers/${encodeURIComponent(r.driverId)}`}
        //                         className="text-blue-600 underline dark:text-blue-400" onClick={(event) => event.stopPropagation()}>{r.driverName}</Link>
        //                         : r.driverName ?? '—'}
        //                     </td>
        //                     <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">
        //                       {formatLiveRideStatus(r.status)}
        //                     </td>
        //                     <td
        //                       data-sort-type="date"
        //                       data-sort-value={
        //                         r.requestedAt ?? ''
        //                       }
        //                       className="py-3 pr-4 text-gray-700 whitespace-nowrap"
        //                     >
        //                       {formatDateTime(r.requestedAt)}
        //                     </td>
        //                     <td
        //                       data-sort-type="date"
        //                       data-sort-value={
        //                         r.acceptedAt ?? ''
        //                       }
        //                       className="py-3 pr-4 text-gray-700 whitespace-nowrap"
        //                     >
        //                       {formatDateTime(r.acceptedAt)}
        //                     </td>
        //                     <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">
        //                       {formatRideType(r.rideType)}
        //                     </td>
        //                     <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">
        //                       {formatMK(getRideFare(r))}
        //                     </td>
        //                     <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">
        //                       {r.etaMinutes == null
        //                         ? '—'
        //                         : `${r.etaMinutes}m`}
        //                     </td>
        //                     <td
        //                       className="sticky-actions-cell py-3 pr-4 whitespace-nowrap"
        //                       onClick={(event) =>
        //                         event.stopPropagation()
        //                       }
        //                     >
        //                       <RowActionsMenu
        //                         items={[
        //                           {
        //                             label: 'Cancel',
        //                             tone: 'danger',
        //                             disabled:
        //                               cancelRideMutation.isPending,
        //                             onSelect: () =>
        //                               cancelRideMutation.mutate(
        //                                 { rideId: r.id },
        //                               ),
        //                           },
        //                           {
        //                             label: 'Re-assign',
        //                             disabled:
        //                               !canReassignRide(
        //                                 r.status,
        //                                 r.pickupTime,
        //                                 r.dropoffTime,
        //                               ),
        //                             onSelect: () =>
        //                               setRidePendingReassignment(
        //                                 r,
        //                               ),
        //                           },
        //                         ]}
        //                       />
        //                     </td>
        //                   </tr>
        //                   {isExpanded ? (
        //                     <tr className="border-b border-border bg-gray-50">
        //                       <td
        //                         className="px-3 py-3 text-xs text-gray-700"
        //                         colSpan={9}
        //                       >
        //                         <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        //                           <div>
        //                             <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        //                               Pickup
        //                             </p>
        //                             <p className="mt-1 text-xs text-foreground">
        //                               {r.pickupLabel || '—'}
        //                             </p>
        //                           </div>
        //                           <div>
        //                             <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        //                               Destination
        //                             </p>
        //                             <p className="mt-1 text-xs text-foreground">
        //                               {r.destinationLabel ||
        //                                 '—'}
        //                             </p>
        //                           </div>
        //                           <div>
        //                             <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        //                               Distance
        //                             </p>
        //                             <p className="mt-1 text-xs text-foreground">
        //                               {formatDistance(
        //                                 r.distanceMeters,
        //                               )}
        //                             </p>
        //                           </div>
        //                           <div>
        //                             <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        //                               Fare
        //                             </p>
        //                             <p className="mt-1 text-xs text-foreground">
        //                               {formatMK(
        //                                 getRideFare(r),
        //                               )}
        //                             </p>
        //                           </div>
        //                           <div>
        //                             <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        //                               ETA
        //                             </p>
        //                             <p className="mt-1 text-xs text-foreground">
        //                               {r.etaMinutes == null
        //                                 ? '—'
        //                                 : `${r.etaMinutes} min`}
        //                             </p>
        //                           </div>
        //                           <div>
        //                             <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        //                               Driver
        //                             </p>
        //                             <p className="mt-1 text-xs text-foreground">
        //                               {r.driverId && r.driverName ? <Link to={`/drivers/${encodeURIComponent(r.driverId)}`}
        //                                 className="text-blue-600 underline dark:text-blue-400" onClick={(event) => event.stopPropagation()}>{r.driverName}</Link>
        //                                 : r.driverName || 'Unassigned'}
        //                             </p>
        //                           </div>
        //                         </div>
        //                       </td>
        //                     </tr>
        //                   ) : null}
        //                 </Fragment>
        //               );
        //             })}
        //           </tbody>
        //         </StandardTable>
        //       </div>
        //     </>
        //   ) : (
        //     <p className="text-muted-foreground text-xs">
        //       No live rides
        //     </p>
        //   )}
        // </div>
      }
    </div>
  );
}

/** Status-pill styled link from a top KPI to the page that explains it. */
function DashboardViewLink({
  to,
  children,
}: {
  to: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="inline-flex shrink-0 items-center rounded-full max-sm:min-h-11 transition-opacity hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
    >
      <StatusPill tone="info">{children}</StatusPill>
    </Link>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const data = useMemo(
    () =>
      values.filter((v) => Number.isFinite(v)).map((value) => ({ value })),
    [values],
  );

  if (data.length === 0) return null;

  return (
    <div
      className="h-full w-full"
      aria-hidden="true"
    >
      <ResponsiveContainer
        width="100%"
        height="100%"
      >
        <LineChart
          data={data}
          margin={{ top: 2, right: 2, bottom: 2, left: 2 }}
        >
          <YAxis
            hide
            domain={['dataMin', 'dataMax']}
          />
          <Line
            type="linear"
            dataKey="value"
            stroke="currentColor"
            strokeWidth={2}
            dot={
              data.length === 1
                ? { r: 2, fill: 'currentColor', strokeWidth: 0 }
                : false
            }
            activeDot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
