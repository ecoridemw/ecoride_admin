import { getRideFare } from '../../utils/ride-fare';
import { RideReassignmentDialog, canReassignRide } from '../../components/ride-reassignment-dialog';
import type { AdminLiveRide } from '../../api';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  adminCancelRide,
  getCharts,
  getGrowthFinance,
  getLiveRides,
  getPulse,
  getPromoStats,
  getStats,
} from '../../api';
import type { DailyMetricPoint } from '../../types';
import HotspotHeatmap from '../../components/hotspot-heatmap';
import {
  MetricCard,
  MetricsGridFive,
  PageHeader,
  RowActionsMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { formatDate, formatMK, toChartNumber } from '../../utils/formatters';
import { EcorideArrowRightIcon } from '@/icons-barrel';

const dayOptions = [365, 180, 90, 30, 14, 7, 3] as const;
const DASHBOARD_LIVE_ACTIVITY_LIMIT = 20;
const TOP_STATS_CLASS = 'text-sm font-semibold text-foreground mb-1';

// Data interfaces
type DashboardDayOption = (typeof dayOptions)[number];
type DashboardChartMetric = 'earnings' | 'rides' | 'userSignups' | 'driverRegistrations' | 'driverApprovals';

// Fucntion to quickly switch between chart metrics with their labels and colors
const dashboardChartMetrics: Array<{ key: DashboardChartMetric; label: string; color: string }> = [
  { key: 'earnings', label: 'Earnings', color: 'var(--red-card-bg)' },
  { key: 'rides', label: 'Rides', color: 'var(--teal-card-bg)' },
  { key: 'userSignups', label: 'Daily User Signups', color: 'var(--blue-card-bg)' },
  { key: 'driverRegistrations', label: 'Driver Registrations', color: 'var(--yellow-card-bg)' },
  { key: 'driverApprovals', label: 'Driver Approvals', color: 'var(--green-card-bg)' },
];

// Helper functions for formatting chart labels, metric values, and colors
function formatDashboardChartDate(dateValue: string): string {
  return formatDate(dateValue, { emptyText: dateValue });
}

function formatDashboardPeriodLabel(days: number): string {
  if (days === 365) {
    return '1yr';
  }

  return `${days}d`;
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
    return mode === 'compact' ? `MWK ${formatCompactMetricValue(safeValue)}` : formatMK(safeValue);
  }

  if (mode === 'compact') {
    return formatCompactMetricValue(safeValue);
  }

  return safeValue.toLocaleString('en-US', {
    maximumFractionDigits: 0,
  });
}

function getDashboardPercentColor(value: number): string {
  const clampedValue = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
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

function getDashboardChartAxis(series: DailyMetricPoint[]) {
  const maxValue = series.reduce((max, point) => Math.max(max, Number.isFinite(point.value) ? point.value : 0), 0);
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

const formatDateTime = formatDate;

// Reusable function to format ride types
function formatRideType(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }

  return value
    .replace(/_/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatDistance(distanceMeters: number | null | undefined): string {
  if (distanceMeters === null || distanceMeters === undefined || !Number.isFinite(distanceMeters)) {
    return '—';
  }

  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const { hash } = useLocation();
  const chartMetricMenuRef = useRef<HTMLDivElement | null>(null);

  const mapCenters = {
    blantyre: [-15.7861, 35.0058] as [number, number],
    lilongwe: [-13.9833, 33.7833] as [number, number],
  } as const;

  const [mapCity] = useState<keyof typeof mapCenters>('blantyre');

  const [chartMetric, setChartMetric] = useState<DashboardChartMetric>('rides');
  const [isChartMetricMenuOpen, setIsChartMetricMenuOpen] = useState(false);
  const [chartDays, setChartDays] = useState<DashboardDayOption>(30);
  const [ridesSummaryDays, setRidesSummaryDays] = useState<DashboardDayOption>(14);
  const [earningsSummaryDays, setEarningsSummaryDays] = useState<DashboardDayOption>(14);
  const [expandedLiveRideId, setExpandedLiveRideId] = useState<string | null>(null);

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
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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

  const { data: liveRides } = useQuery({
    queryKey: adminQueryKeys.dashboard.liveRides,
    queryFn: () =>
      getLiveRides({ limit: DASHBOARD_LIVE_ACTIVITY_LIMIT, pageSize: DASHBOARD_LIVE_ACTIVITY_LIMIT, liveOnly: true }),
    refetchInterval: adminPollingTiers.realtime,
  });

  const formatLiveRideStatus = (status: string | null | undefined) => {
    if (!status) return '—';
    return status
      .toString()
      .replace(/_/g, ' ')
      .trim()
      .replace(/\b\w/g, (c: string) => c.charAt(0).toUpperCase() + c.slice(1));
  };

  const cancelRideMutation = useMutation({
    mutationFn: ({ rideId, reason }: { rideId: string; reason?: string }) => adminCancelRide(rideId, { reason }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.dashboard.liveRides }),
        queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all }),
      ]);
    },
  });

  const [ridePendingReassignment, setRidePendingReassignment] = useState<AdminLiveRide | null>(null);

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

  // Promo stats
  const promoStatsDays = 30;
  const { data: promoStats } = useQuery({
    queryKey: adminQueryKeys.dashboard.promoStats(promoStatsDays),
    queryFn: () => getPromoStats(promoStatsDays),
    refetchInterval: adminPollingTiers.slow,
  });

  const chartDayWindows = useMemo(
    () => Array.from(new Set([14, chartDays, ridesSummaryDays, earningsSummaryDays])),
    [chartDays, ridesSummaryDays, earningsSummaryDays],
  );

  const chartQueries = useQueries({
    queries: chartDayWindows.map((days) => ({
      queryKey: adminQueryKeys.dashboard.charts(days),
      queryFn: () => getCharts(days),
      refetchInterval: adminPollingTiers.standard,
    })),
  });

  const chartsByDays = useMemo(() => {
    const mapped = new Map<number, ReturnType<typeof getCharts> extends Promise<infer T> ? T : never>();
    chartDayWindows.forEach((days, index) => {
      const data = chartQueries[index]?.data;
      if (data) {
        mapped.set(days, data);
      }
    });
    return mapped;
  }, [chartDayWindows, chartQueries]);

  const charts = chartsByDays.get(14);
  const chartData = chartsByDays.get(chartDays);
  const ridesSummaryCharts = chartsByDays.get(ridesSummaryDays);
  const earningsSummaryCharts = chartsByDays.get(earningsSummaryDays);

  const chartDaysLabel = chartData?.days ?? chartDays;

  const navigate = useNavigate();
  const handleClick = (internalRoute: string) => {
    navigate(internalRoute);
  };

  const liveActivityRows = useMemo(() => {
    return [...(liveRides?.rides ?? [])].sort(
      (left, right) => new Date(right.requestedAt).getTime() - new Date(left.requestedAt).getTime(),
    );
  }, [liveRides?.rides]);
  const topTwentyRows = liveActivityRows.slice(0, DASHBOARD_LIVE_ACTIVITY_LIMIT);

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
      total: series.reduce((sum, point) => sum + (Number.isFinite(point.value) ? point.value : 0), 0),
    });

    switch (chartMetric) {
      case 'earnings':
        return buildConfig(
          'Earnings',
          'var(--red-card-bg)',
          'Earnings',
          `Total earnings over the last ${chartDaysLabel} days`,
          chartData?.earningsPerDay ?? [],
        );
      case 'userSignups':
        return buildConfig(
          'Daily User Signups',
          'var(--blue-card-bg)',
          'User Signups',
          `New user accounts over the last ${chartDaysLabel} days`,
          chartData?.userSignupsPerDay ?? [],
        );
      case 'driverRegistrations':
        return buildConfig(
          'Driver Registrations',
          'var(--yellow-card-bg)',
          'Driver Registrations',
          `Driver registrations over the last ${chartDaysLabel} days`,
          chartData?.driverRegistrationsPerDay ?? [],
        );
      case 'driverApprovals':
        return buildConfig(
          'Driver Approvals',
          'var(--green-card-bg)',
          'Driver Approvals',
          `Driver approvals over the last ${chartDaysLabel} days`,
          chartData?.driverApprovalsPerDay ?? [],
        );
      case 'rides':
      default:
        return buildConfig(
          'Rides',
          'var(--teal-card-bg)',
          'Rides',
          `Total rides over the last ${chartDaysLabel} days`,
          chartData?.ridesPerDay ?? [],
        );
    }
  }, [chartData, chartDaysLabel, chartMetric]);

  const chartAxis = useMemo(() => getDashboardChartAxis(chartMetricConfig.series), [chartMetricConfig.series]);
  const chartTotalLabel = formatDashboardMetricValue(chartMetric, chartMetricConfig.total);
  const activeChartMetric =
    dashboardChartMetrics.find((metricOption) => metricOption.key === chartMetric) ?? dashboardChartMetrics[0];

  const ridesSummarySeries = ridesSummaryCharts?.ridesPerDay ?? [];
  const ridesToday = stats?.totalRidesToday ?? 0;
  const ridesYesterday =
    ridesSummarySeries.length >= 2 ? ridesSummarySeries[ridesSummarySeries.length - 2].value : null;
  const ridesTodayValue =
    ridesSummarySeries.length >= 1 ? ridesSummarySeries[ridesSummarySeries.length - 1].value : null;
  const ridesTrendPct =
    ridesYesterday !== null && ridesYesterday > 0 && ridesTodayValue !== null
      ? ((ridesTodayValue - ridesYesterday) / ridesYesterday) * 100
      : null;
  const ridesTrendIsUp = ridesTrendPct !== null ? ridesTrendPct >= 0 : true;

  const earningsSummarySeries = earningsSummaryCharts?.earningsPerDay ?? [];
  const earningsToday = stats?.totalEarningsToday ?? 0;
  const earningsYesterday =
    earningsSummarySeries.length >= 2 ? earningsSummarySeries[earningsSummarySeries.length - 2].value : null;
  const earningsTodayValue =
    earningsSummarySeries.length >= 1 ? earningsSummarySeries[earningsSummarySeries.length - 1].value : null;
  const earningsTrendPct =
    earningsYesterday !== null && earningsYesterday > 0 && earningsTodayValue !== null
      ? ((earningsTodayValue - earningsYesterday) / earningsYesterday) * 100
      : null;
  const earningsTrendIsUp = earningsTrendPct !== null ? earningsTrendPct >= 0 : true;
  // const completionRate =
  //   (stats?.totalDrivers ?? 0) > 0
  //     ? Math.round(((stats?.activeDrivers ?? 0) / (stats?.totalDrivers ?? 1)) * 100)
  //     : 0;

  const approvalBreakdown = charts?.driversByApprovalStatus ?? [];
  const approvalTotal = approvalBreakdown.reduce((sum, p) => sum + (p.value ?? 0), 0);
  const approvedCount =
    approvalBreakdown.find((p) => String(p.category).toLowerCase().includes('approved'))?.value ?? 0;
  const approvedPct: number = approvalTotal > 0 ? parseFloat(((approvedCount / approvalTotal) * 100).toFixed(1)) : 0;

  const feeBreakdown = charts?.driversByRegistrationFeeStatus ?? [];
  const feeTotal = feeBreakdown.reduce((sum, p) => sum + (p.value ?? 0), 0);
  const totalDrivers = stats?.totalDrivers ?? 0;
  const paidCountNumber: number = Math.trunc(
    ((feeBreakdown.find((p) => String(p.category).toLowerCase().includes('paid'))?.value ?? 0) * totalDrivers) / 100,
  );
  const paidCount: number = feeBreakdown.find((p) => String(p.category).toLowerCase().includes('paid'))?.value ?? 0;
  const paidPct: number = feeTotal > 0 ? parseFloat(((paidCount / feeTotal) * 100).toFixed(1)) : 0;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="spinner w-12 h-12 border-4"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 p-4">
        <p className="text-red-600">Failed to load dashboard stats</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {ridePendingReassignment && (
        <RideReassignmentDialog
          ride={ridePendingReassignment}
          onClose={() => setRidePendingReassignment(null)}
          onReassigned={() => {
            setRidePendingReassignment(null);
            void queryClient.invalidateQueries();
          }}
        />
      )}
      <PageHeader title="Dashboard" subtitle="Visualise and monitor driver activity and performance." />

      {/* Operational Health */}
      {/* <div className="mb-4">
        <h2 className="text-xs font-semibold text-foreground tracking-wide mb-2">Operational Health</h2>
      </div> */}

      {/* Overview KPIs */}
      <div className="grid grid-cols-1 border-t border-border -mx-5 px-5 md:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,0.7fr)_minmax(0,0.7fr)] gap-8">
        {/* Rides Today */}
        <div className="flex flex-col justify-between bg-white py-4 gap-4">
          <div>
            <h3 className={TOP_STATS_CLASS}>Rides Today</h3>
            <div className="inline-flex items-center border border-border bg-gray-50 rounded-[16px] p-1 mb-1">
              {dayOptions.map((d) => (
                <button
                  key={`rides_${d}`}
                  type="button"
                  onClick={() => setRidesSummaryDays(d)}
                  className={
                    ridesSummaryDays === d
                      ? 'justify-between gap-2 rounded-[14px] px-2 py-0.5 text-left text-xs font-medium bg-[#FF0000] text-white'
                      : 'justify-between gap-2 rounded-[14px] px-2 py-0.5 text-left text-xs font-medium text-gray-700 hover:bg-gray-200 transition-colors'
                  }
                >
                  {formatDashboardPeriodLabel(d)}
                </button>
              ))}
            </div>
            <div className="text-xs text-muted-foreground">Trend window: last {ridesSummaryDays} days</div>
          </div>

          <div className="mt-2 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="text-2xl font-semibold text-foreground leading-tight">{ridesToday}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                <small className={`text-xs font-medium ${ridesTrendIsUp ? 'text-green-600' : 'text-[#FF0000]'}`}>
                  {ridesTrendPct === null
                    ? '— vs yesterday'
                    : `${ridesTrendIsUp ? '↑' : '↓'} ${Math.abs(ridesTrendPct).toFixed(0)}% vs yesterday`}
                </small>
              </div>
            </div>
            <div className="w-24 h-10 text-[#FF0000] flex-shrink-0">
              <Sparkline values={ridesSummarySeries.map((p) => p.value)} />
            </div>
          </div>
        </div>

        {/* Earnings Today */}
        <div className="flex flex-col justify-between bg-white py-4">
          <div>
            <h3 className={TOP_STATS_CLASS}>Earnings Today</h3>
            <div className="inline-flex items-center border border-border bg-gray-50 rounded-[16px] p-1 mb-1">
              {dayOptions.map((d) => (
                <button
                  key={`earnings_${d}`}
                  type="button"
                  onClick={() => setEarningsSummaryDays(d)}
                  className={
                    earningsSummaryDays === d
                      ? 'justify-between gap-2 rounded-[14px] px-2 py-0.5 text-left text-xs font-medium bg-[#FF0000] text-white'
                      : 'justify-between gap-2 rounded-[14px] px-2 py-0.5 text-left text-xs font-medium text-gray-700 hover:bg-gray-200 transition-colors'
                  }
                >
                  {formatDashboardPeriodLabel(d)}
                </button>
              ))}
            </div>
            <div className="text-xs text-muted-foreground">Trend window: last {earningsSummaryDays} days</div>
          </div>

          <div className="mt-2 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <p className="text-2xl font-semibold text-foreground leading-tight">{formatMK(earningsToday)}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                <small className={`text-xs font-medium ${earningsTrendIsUp ? 'text-green-600' : 'text-[#FF0000]'}`}>
                  {earningsTrendPct === null
                    ? '— vs yesterday'
                    : `${earningsTrendIsUp ? '↑' : '↓'} ${Math.abs(earningsTrendPct).toFixed(0)}% vs yesterday`}
                </small>
              </div>
            </div>
            <div className="w-24 h-10 text-[#FF0000] flex-shrink-0">
              <Sparkline values={earningsSummarySeries.map((p) => p.value)} />
            </div>
          </div>
        </div>

        {/* Driver Approvals Pie Chart */}
        <div className="flex-row space-y-2 items-center justify-between bg-white py-4">
          <div className="flex flex-col justify-center">
            <h3 className={TOP_STATS_CLASS}>Drivers Approved</h3>
            {/* <div className="text-[11px] text-muted-foreground mb-2">Approval rate breakdown</div> */}

            <div className="mt-0 space-y-1">
              <div className="text-xs font-medium text-gray-700">
                Total: <span className="font-semibold text-foreground">{stats?.totalDrivers ?? 0}</span>
              </div>
              <div className="text-xs font-medium text-gray-700">
                Pending: <span className="font-semibold text-foreground">{stats?.pendingApprovalCount ?? 0}</span>
              </div>
            </div>
          </div>

          <div className="relative h-[80px] w-[80px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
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
                    { name: 'Approved', value: approvedPct },
                    { name: 'Pending', value: Math.max(0, 100 - approvedPct) },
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
              <div className="text-xs font-semibold text-foreground">{approvedPct}%</div>
            </div>
          </div>
        </div>

        {/* Registration Fees Pie Chart */}
        <div className="flex-row space-y-2 items-center justify-between bg-white py-4">
          <div className="flex flex-col justify-center">
            <h3 className={TOP_STATS_CLASS}>Registrations Paid</h3>
            {/* <div className="text-[11px] text-muted-foreground mb-2">Fee payment rate</div> */}

            <div className="mt-0 space-y-1">
              <div className="text-xs font-medium text-gray-700">
                Total: <span className="font-semibold text-foreground">{stats?.totalDrivers ?? 0}</span>
              </div>
              <div className="text-xs font-medium text-gray-700">
                Paid: <span className="font-semibold text-foreground">{paidCountNumber}</span>
              </div>
            </div>
          </div>

          <div className="relative h-[80px] w-[80px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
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
                    { name: 'Unpaid', value: Math.max(0, 100 - paidPct) },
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
              <div className="text-xs font-semibold text-foreground">{paidPct}%</div>
            </div>
          </div>
        </div>
      </div>

      {/* Rides Charts */}
      <div className="grid grid-cols-1 border-t border-border lg:grid-cols-12 gap-2 -mx-5 px-5 pt-5">
        {chartData && (
          <div className="lg:col-span-12 overflow-hidden bg-white">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div ref={chartMetricMenuRef} className="relative inline-flex max-w-full flex-col">
                  <button
                    type="button"
                    aria-expanded={isChartMetricMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setIsChartMetricMenuOpen((isOpen) => !isOpen)}
                    className="inline-flex min-w-[240px] max-w-full items-center justify-between gap-3 rounded-full border border-border bg-[var(--metric-bg)] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[var(--metric-bg-hover)]"
                    style={
                      {
                        '--metric-bg': activeChartMetric.color,
                        '--metric-bg-hover': `color-mix(in srgb, ${activeChartMetric.color} 88%, black)`,
                      } as React.CSSProperties
                    }
                  >
                    <span className="min-w-0 truncate">{activeChartMetric.label}</span>
                    <svg
                      className={`h-5 w-5 flex-shrink-0 text-white transition-transform ${isChartMetricMenuOpen ? 'rotate-180' : ''}`}
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 011.08 1.04l-4.25 4.51a.75.75 0 01-1.08 0l-4.25-4.51a.75.75 0 01.02-1.06z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </button>

                  {isChartMetricMenuOpen && (
                    <div className="absolute left-0 top-[calc(100%+0.75rem)] z-10 min-w-[240px] overflow-hidden rounded-[20px] border border-border bg-white shadow-[0_24px_60px_-40px_rgba(15,23,42,0.45)]">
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
                              className="flex w-full items-center justify-between gap-2 rounded-[16px] px-4 py-1.5 text-left text-xs font-medium text-gray-700 hover:bg-gray-50"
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
                                style={{ backgroundColor: metricOption.color }}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                  {chartTotalLabel}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">{chartMetricConfig.description}</p>
              </div>

              {/* Days */}
              <div className="flex flex-wrap items-center  border border-border bg-gray-50 rounded-[16px] p-1">
                {dayOptions.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setChartDays(d)}
                    className={
                      d === chartDays
                        ? 'justify-between gap-2 rounded-[14px] px-2 py-0.5 text-left text-xs font-medium bg-[#FF0000] text-white'
                        : 'justify-between gap-2 rounded-[14px] px-2 py-0.5 text-left text-xs font-medium text-gray-700 hover:bg-gray-100'
                    }
                  >
                    {formatDashboardPeriodLabel(d)}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full h-[440px] bg-white pt-2">
              <ResponsiveContainer>
                <AreaChart data={chartMetricConfig.series} margin={{ top: 16, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashboardAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartMetricConfig.color} stopOpacity={0.18} />
                      <stop offset="100%" stopColor={chartMetricConfig.color} stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--admin-chart-grid)" strokeDasharray="3 3" vertical={false} />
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
                    tickFormatter={(value: number) => formatDashboardMetricValue(chartMetric, Number(value), 'compact')}
                  />
                  <Tooltip
                    labelFormatter={(label) => formatDashboardChartDate(String(label))}
                    formatter={(value) => [
                      formatDashboardMetricValue(chartMetric, toChartNumber(value)),
                      chartMetricConfig.tooltipLabel,
                    ]}
                    contentStyle={{
                      borderRadius: 20,
                      border: '1px solid #e5e7eb',
                      boxShadow: '0 24px 60px -40px rgba(15,23,42,0.45)',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={chartMetricConfig.color}
                    strokeWidth={3}
                    fill="url(#dashboardAreaFill)"
                    dot={false}
                    activeDot={{ r: 5, strokeWidth: 0, fill: chartMetricConfig.color }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* <div className="bg-white border border-border p-4 lg:col-span-8">
          <div className="flex items-start justify-between gap-3 mb-4">
            <h2 className="text-xs font-semibold text-muted-foreground ">Live Map</h2>
            <div className="text-xs text-muted-foreground">Drivers & surge visualization</div>
          </div>
          <div className="mb-4 flex items-center gap-2">
            <div className="inline-flex items-center border border-border bg-white p-1">
              <button
                type="button"
                onClick={() => setMapCity('blantyre')}
                className={`px-2 py-0.5.5 text-xs font-medium transition-colors ${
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
                className={`px-2 py-0.5.5 text-xs font-medium transition-colors ${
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
      </div>

      {/* Hotspot Heatmap */}
      <div id="live-driver-map" className="scroll-mt-4">
        {/* Hotspot Heatmap */}
        <HotspotHeatmap defaultCenter={mapCenters[mapCity]} defaultZoom={12} />

        {/* Other KPIs */}
        <MetricsGridFive>
          <MetricCard
            label="Rider : Driver Ratio"
            value={
              pulse?.riderToDriverRatio === null || pulse?.riderToDriverRatio === undefined
                ? '—'
                : `${pulse.riderToDriverRatio.toFixed(2)}x`
            }
            note={pulse ? `${pulse.activeRidersToday} riders / ${pulse.onlineDrivers} online drivers` : '—'}
          />

          <MetricCard
            label="Fulfillment Rate Today"
            value={pulse ? `${pulse.fulfillmentRateTodayPercent.toFixed(0)}%` : '—'}
            note={
              pulse ? `${pulse.totalRidesCompletedToday} completed / ${pulse.totalRidesRequestedToday} requested` : '—'
            }
          />

          <MetricCard
            label="Average Wait Time (ETA)"
            value={
              pulse?.averageWaitTimeMinutesToday === null || pulse?.averageWaitTimeMinutesToday === undefined
                ? '—'
                : `${pulse.averageWaitTimeMinutesToday.toFixed(0)} mins`
            }
            note={pulse ? `Online drivers: ${pulse.onlineDrivers}` : '—'}
          />

          <MetricCard
            label="Total KM Driven"
            value={pulse ? `${pulse.totalKilometresDrivenToday.toFixed(1)} km` : '—'}
            note={pulse ? `All-time: ${pulse.totalKilometresDrivenAllTime.toFixed(0)} km` : '—'}
          />

          <MetricCard
            label="Total Hours Logged (Today)"
            value={pulse ? `${pulse.onTripHoursToday.toFixed(1)} hrs` : '—'}
            note={`Online: ${pulse?.onlineHoursToday === null || pulse?.onlineHoursToday === undefined ? '—' : `${pulse.onlineHoursToday.toFixed(1)}h`} · On Trip: ${pulse ? `${pulse.onTripHoursToday.toFixed(1)}h` : '—'}`}
          />
        </MetricsGridFive>
      </div>

      {/* Growth & Finance */}
      {/* <div className="mb-4">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xs font-semibold text-foreground tracking-wide">Growth Metrics</h2>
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
            <div className="text-xs font-semibold text-muted-foreground ">Acquisition Funnel ({growthDays}d)</div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">New Riders</span>
                <span className="font-semibold text-foreground">{growth?.newRiders ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Requested Ride</span>
                <span className="font-semibold text-foreground">{growth?.ridersRequestedRide ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Completed Ride</span>
                <span className="font-semibold text-foreground">{growth?.ridersCompletedRide ?? '—'}</span>
              </div>
            </div>
          </div>

          <div className="admin-panel p-4">
            <div className="text-xs font-semibold text-muted-foreground ">ARPU ({growthDays}d)</div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Rider</span>
                <span className="font-semibold text-foreground">
                  {formatMKDecimal(growth?.arpuRiderMwk)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Driver</span>
                <span className="font-semibold text-foreground">
                  {formatMKDecimal(growth?.arpuDriverMwk)}
                </span>
              </div>
            </div>
          </div>

          <div className="admin-panel p-4">
            <div className="text-xs font-semibold text-muted-foreground ">Churn Rate ({growthDays}d)</div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Rider</span>
                <span className="font-semibold text-foreground">
                  {growth?.riderChurnRatePercent === null || growth?.riderChurnRatePercent === undefined ? '—' : `${growth.riderChurnRatePercent.toFixed(0)}%`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Driver</span>
                <span className="font-semibold text-foreground">
                  {growth?.driverChurnRatePercent === null || growth?.driverChurnRatePercent === undefined ? '—' : `${growth.driverChurnRatePercent.toFixed(0)}%`}
                </span>
              </div>
            </div>
          </div>

          <div className="admin-panel p-4">
            <div className="text-xs font-semibold text-muted-foreground ">CAC ({growthDays}d)</div>
            <div className="mt-1 text-xl font-semibold text-foreground">
              {formatMKDecimal(growth?.cacMwk)}
            </div>
          </div>
        </div>
      </div> */}

      {/* Promotional Impact */}
      <div className="mb-4">
        {/* <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-xs font-semibold text-foreground tracking-wide">Promotional Impact ({promoStatsDays}d)</h2>
            <p className="text-xs text-muted-foreground">
              Monitor the impact of promotions on earnings and ride volume
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={async () => {
                handleClick("/promotions")
              }}
            >
              Manage Promotions →
            </button>
          </div>
        </div> */}
        {/* <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="admin-panel p-4">
            <div className="text-xs font-semibold text-muted-foreground ">Total Redemptions</div>
            <div className="mt-1 text-xl font-semibold text-foreground">
              {promoStats?.totalRedemptions ?? 0}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Rides with promo applied</div>
          </div>

          <div className="admin-panel p-4">
            <div className="text-xs font-semibold text-muted-foreground ">Total Discounts Given</div>
            <div className="mt-1 text-xl font-semibold text-[#FF0000]">
              -{formatMK(promoStats?.totalDiscountMwk ?? 0)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Revenue impact from promos</div>
          </div>

          <div className="admin-panel p-4">
            <div className="text-xs font-semibold text-muted-foreground ">Original Fares</div>
            <div className="mt-1 text-xl font-semibold text-foreground">
              {formatMK(promoStats?.totalOriginalFareMwk ?? 0)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">Before promo discounts</div>
          </div>

          <div className="admin-panel p-4">
            <div className="text-xs font-semibold text-muted-foreground ">Actual Earnings</div>
            <div className="mt-1 text-xl font-semibold text-green-600">
              {formatMK(promoStats?.totalActualFareMwk ?? 0)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">After promo discounts</div>
          </div>
        </div> */}

        {/* Top Promos Table */}
        {promoStats?.topPromos && promoStats.topPromos.length > 0 && (
          <div className="py-1">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Promotional Usage</h2>
                <p className="text-xs text-muted-foreground">Monitor top promos</p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={async () => {
                  handleClick('/promotions');
                }}
              >
                Manage Promotions
                <EcorideArrowRightIcon sx={{ ml: 1, fontSize: 16 }} />
              </button>
            </div>
            <TableSurface>
              <StandardTable>
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell className="w-[250px]">Code</StandardHeadCell>
                    <StandardHeadCell className="w-[170px]">Title</StandardHeadCell>
                    <StandardHeadCell className="w-[170px] text-right">Redemptions</StandardHeadCell>
                    <StandardHeadCell className="w-[170px] text-right">Total Discount</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody>
                  {promoStats.topPromos.slice(0, 5).map((promo) => (
                    <tr key={promo.promotionId} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-2 px-4 font-mono text-[#FF0000]">{promo.code}</td>
                      <td className="py-2 px-4 text-foreground">{promo.title}</td>
                      <td className="py-2 px-4 text-right font-semibold">{promo.usageCount}</td>
                      <td className="py-2 px-4 text-right text-[#FF0000]">-{formatMK(promo.totalDiscountMwk)}</td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          </div>
        )}
      </div>

      {/* Live Activity */}
      <div className="pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Rides Activity</h2>
            <p className="text-xs text-muted-foreground">Monitor the latest rides activity</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => navigate('/rides-activity')}
              // className="px-2 py-0.5.5 text-xs font-semibold border border-gray-300 text-gray-700 hover:bg-gray-100"
            >
              View all rides activity
              <EcorideArrowRightIcon sx={{ ml: 1, fontSize: 16 }} />
            </button>
          </div>
        </div>

        {liveActivityRows.length > 0 ? (
          <>
            {/* <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-border bg-white dark:bg-slate-950 px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Total Rides</p>
                <p className="mt-1 text-xs font-semibold text-foreground">{liveRides?.totalCount ?? liveActivityRows.length}</p>
              </div>
              <div className="rounded-lg border border-border bg-white px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Total Spend</p>
                <p className="mt-1 text-xs font-semibold text-foreground">{formatMK(liveActivityTotalFare)}</p>
              </div>
              <div className="rounded-lg border border-border bg-white px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Showing</p>
                <p className="mt-1 text-xs font-semibold text-foreground">{topTwentyRows.length} rides</p>
              </div>
              <div className="rounded-lg border border-border bg-white px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Page</p>
                <p className="mt-1 text-xs font-semibold text-foreground">
                  {`1 / ${Math.max(1, Math.ceil((liveRides?.totalCount ?? topTwentyRows.length) / DASHBOARD_LIVE_ACTIVITY_LIMIT))}`}
                </p>
              </div>
            </div> */}

            <div className="admin-table-surface overflow-x-auto">
              <StandardTable className="standard-data-table min-w-full table-fixed text-xs">
                <thead>
                  <tr className="text-left text-xs font-semibold text-muted-foreground border-b border-border">
                    <th className="py-2 pr-4">Rider</th>
                    <th className="py-2 pr-4">Driver</th>
                    <th className="py-2 pr-4">Status</th>
                    <StandardHeadCell className="py-2 pr-4">Ordered At</StandardHeadCell>
                    <StandardHeadCell className="py-2 pr-4">Accepted At</StandardHeadCell>
                    <th className="py-2 pr-4">Ride Type</th>
                    <th className="py-2 pr-4">Fare</th>
                    <th className="py-2 pr-4">ETA</th>
                    <th className="sticky-actions-head py-2 pr-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {topTwentyRows.map((r) => {
                    const isExpanded = expandedLiveRideId === r.id;

                    return (
                      <Fragment key={r.id}>
                        <tr
                          className="border-b border-border hover:bg-gray-50"
                          onClick={() => setExpandedLiveRideId((current) => (current === r.id ? null : r.id))}
                        >
                          <td className="py-3 pr-4 text-foreground font-medium whitespace-nowrap">{r.riderName}</td>
                          <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">{r.driverName ?? '—'}</td>
                          <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">
                            {formatLiveRideStatus(r.status)}
                          </td>
                          <td
                            data-sort-type="date"
                            data-sort-value={r.requestedAt ?? ''}
                            className="py-3 pr-4 text-gray-700 whitespace-nowrap"
                          >
                            {formatDateTime(r.requestedAt)}
                          </td>
                          <td
                            data-sort-type="date"
                            data-sort-value={r.acceptedAt ?? ''}
                            className="py-3 pr-4 text-gray-700 whitespace-nowrap"
                          >
                            {formatDateTime(r.acceptedAt)}
                          </td>
                          <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">{formatRideType(r.rideType)}</td>
                          <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">
                            {formatMK(getRideFare(r))}
                          </td>
                          <td className="py-3 pr-4 text-gray-700 whitespace-nowrap">
                            {r.etaMinutes == null ? '—' : `${r.etaMinutes}m`}
                          </td>
                          <td
                            className="sticky-actions-cell py-3 pr-4 whitespace-nowrap"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <RowActionsMenu
                              items={[
                                {
                                  label: 'Cancel',
                                  tone: 'danger',
                                  disabled: cancelRideMutation.isPending,
                                  onSelect: () => cancelRideMutation.mutate({ rideId: r.id }),
                                },
                                {
                                  label: 'Re-assign',
                                  disabled: !canReassignRide(r.status, r.pickupTime, r.dropoffTime),
                                  onSelect: () => setRidePendingReassignment(r),
                                },
                              ]}
                            />
                          </td>
                        </tr>
                        {isExpanded ? (
                          <tr className="border-b border-border bg-gray-50">
                            <td className="px-3 py-3 text-xs text-gray-700" colSpan={9}>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    Pickup
                                  </p>
                                  <p className="mt-1 text-xs text-foreground">{r.pickupLabel || '—'}</p>
                                </div>
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    Destination
                                  </p>
                                  <p className="mt-1 text-xs text-foreground">{r.destinationLabel || '—'}</p>
                                </div>
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    Distance
                                  </p>
                                  <p className="mt-1 text-xs text-foreground">{formatDistance(r.distanceMeters)}</p>
                                </div>
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    Fare
                                  </p>
                                  <p className="mt-1 text-xs text-foreground">
                                    {formatMK(getRideFare(r))}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    ETA
                                  </p>
                                  <p className="mt-1 text-xs text-foreground">
                                    {r.etaMinutes == null ? '—' : `${r.etaMinutes} min`}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    Driver
                                  </p>
                                  <p className="mt-1 text-xs text-foreground">{r.driverName || 'Unassigned'}</p>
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
            </div>
          </>
        ) : (
          <p className="text-muted-foreground text-xs">No live rides</p>
        )}
      </div>
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const points = useMemo(() => {
    const clean = values.filter((v) => Number.isFinite(v));
    if (clean.length === 0) return '';

    const width = 112;
    const height = 40;
    const padding = 2;
    const min = Math.min(...clean);
    const max = Math.max(...clean);
    const span = Math.max(1e-6, max - min);

    return clean
      .map((v, i) => {
        const x = padding + (i * (width - padding * 2)) / Math.max(1, clean.length - 1);
        const y = height - padding - ((v - min) * (height - padding * 2)) / span;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(' ');
  }, [values]);

  return (
    <svg viewBox="0 0 112 40" className="w-full h-full" aria-hidden="true">
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
      />
    </svg>
  );
}
