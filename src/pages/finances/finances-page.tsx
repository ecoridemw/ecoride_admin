import {
  AdminPeriodSelector,
  useAdminPeriod,
} from '../../components/admin-period-selector';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useId } from 'react';
import { RouteSnapshotImage } from '../../components/route-snapshot-image';
import { InputControl } from '../../components/form-controls';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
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
  getAdminFinanceLedger,
  getDriverLedgerDetail,
  getFinanceOverview,
} from '../../api';
import {
  DataCard,
  DataCardHeader,
  FinanceHeadlineCard,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  toTitleCase,
} from '../../components';
import { useAuth } from '../../context/auth-context';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { hasAnyAdminTier } from '../../utils/admin-access';
import type {
  AdminFinanceLedgerItem,
  AdminFinanceLedgerResponse,
  DriverLedgerDetailResponse,
  FinanceBreakdownSlice,
  FinanceOverviewMetric,
  FinanceOverviewResponse,
} from '../../types';
import { formatDate, formatMoney } from '../../utils/formatters';
import { adminQueryKeys } from '../../utils/admin-query';
import { EcorideCloseIcon, EcorideSearchIcon } from '@/icons-barrel';
import { Link } from 'react-router-dom';

type FinanceChartMode =
  'driverEarnings' | 'revenueTypes' | 'discountsBreakdown';
type FinanceRevenueView = 'all' | 'fast' | 'luxury' | 'corporate';
type FinanceDiscountView = 'amount' | 'count';
type FinanceLedgerCategory = 'rides' | 'riders' | 'drivers';

const chartModeOptions: Array<{
  value: FinanceChartMode;
  label: string;
  description: string;
}> = [
  {
    value: 'driverEarnings',
    label: 'Driver Earnings',
    description: 'Fleet, corporate, and solo earnings splits',
  },
  {
    value: 'revenueTypes',
    label: 'Revenue Types',
    description: 'Fast, luxury, and corporate fare mix',
  },
  {
    value: 'discountsBreakdown',
    label: 'Discounts Breakdown',
    description: 'Discounted vs full-fare rides',
  },
];

// For the revenue types view, we allow drilling down into specific fare types to see their contribution to total rides and revenue. This array defines the available options for that drill-down.
const revenueViewOptions: Array<{
  value: FinanceRevenueView;
  label: string;
  description: string;
}> = [
  {
    value: 'all',
    label: 'All ride fares',
    description: 'Fast, luxury, and corporate fare totals together',
  },
  {
    value: 'fast',
    label: 'Fast fares',
    description: 'Standard ecoride_fast ride revenue only',
  },
  {
    value: 'luxury',
    label: 'Luxury fares',
    description: 'Premium ecoride_luxury ride revenue only',
  },
  {
    value: 'corporate',
    label: 'Corporate fares',
    description: 'Corporate account ride revenue only',
  },
];

const ledgerCategoryOptions: Array<{
  value: FinanceLedgerCategory;
  label: string;
  description: string;
}> = [
  {
    value: 'rides',
    label: 'Ride Activity',
    description: 'Ride fares across fast, luxury, and corporate trips',
  },
  {
    value: 'riders',
    label: 'Ecoride Wallet Activity',
    description: 'Wallet deposits, refunds, referrals, and ride spend',
  },
  {
    value: 'drivers',
    label: 'Overall Driver Finances',
    description: 'Driver due, owing, and disbursement transactions',
  },
];

// The ledger filters depend on the selected category, so we define them in a separate constant. When the user switches categories, we'll check if the current filter is valid for the new category and reset it to 'all' if not.
const ledgerFilters: Record<
  FinanceLedgerCategory,
  Array<{ value: string; label: string }>
> = {
  rides: [
    { value: 'all', label: 'All ride fares' },
    { value: 'fast', label: 'Fast fares' },
    { value: 'luxury', label: 'Luxury fares' },
    { value: 'corporate', label: 'Corporate fares' },
  ],
  riders: [
    { value: 'all', label: 'All rider activity' },
    { value: 'wallet_deposit', label: 'Wallet deposits' },
    { value: 'refunds', label: 'Refunds & reversals' },
    { value: 'referral_credit', label: 'Referral credits' },
    { value: 'admin_credit', label: 'Admin credits' },
    {
      value: 'admin_credit_deallocation',
      label: 'Ride credit deallocations',
    },
    { value: 'ride_spend', label: 'Ride spend' },
  ],
  drivers: [
    {
      value: 'due_owing',
      label: 'Due/Owing disbursements',
    },
    { value: 'all', label: 'All disbursements' },
    { value: 'mobile_money', label: 'Mobile money' },
    { value: 'bank', label: 'Bank' },
  ],
};

const pieColors: Record<string, string> = {
  fleet: '#2563eb',
  corporate: '#f59e0b',
  solo: '#14b8a6',
  fast: '#10b981',
  luxury: '#8b5cf6',
  discounted: '#ef4444',
  full_fare: '#22c55e',
};

const fallbackPieColors = [
  '#2563eb',
  '#8b5cf6',
  '#14b8a6',
  '#f59e0b',
  '#ef4444',
  '#06b6d4',
];

function getPieSliceColor(slice: FinanceBreakdownSlice, index: number) {
  return (
    pieColors[slice.key] ?? fallbackPieColors[index % fallbackPieColors.length]
  );
}

function formatCompactMoney(amount: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: amount >= 100 ? 0 : 1,
  }).format(amount);
}

function formatSlicePercentage(value: number, total: number) {
  if (total <= 0) {
    return '0%';
  }

  const percentage = (value / total) * 100;
  return `${percentage >= 10 ? percentage.toFixed(0) : percentage.toFixed(1)}%`;
}

function formatDayLabel(dayUtc: string) {
  return formatDate(dayUtc);
}

function formatFullDayLabel(dayUtc: string) {
  return formatDate(dayUtc);
}

function formatDurationSeconds(seconds?: number) {
  if (!seconds || seconds <= 0) {
    return '—';
  }

  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

function formatDistanceMeters(meters?: number) {
  if (!meters || meters <= 0) {
    return '—';
  }

  if (meters < 1000) {
    return `${meters} m`;
  }

  return `${(meters / 1000).toFixed(1)} km`;
}

function getMetric(metrics: FinanceOverviewMetric[], key: string) {
  return metrics.find((metric) => metric.key === key) ?? null;
}

// A function to determine the appropriate background and text color classes for a given finance item status.
function getStatusClasses(status: string) {
  const normalized = status.toLowerCase();

  if (normalized === 'due') {
    // return 'bg-orange-50 text-orange-700 border border-orange-200';
    return 'bg-orange-100 text-orange-700';
  }

  if (normalized === 'owing') {
    // return 'bg-red-50 text-red-700 border border-red-200';
    return 'bg-red-100 text-red-700';
  }

  if (
    normalized.includes('success') ||
    normalized.includes('succeed') ||
    normalized.includes('complete') ||
    normalized === 'posted'
  ) {
    // return 'bg-green-100 text-green-700 border border-green-200';
    return 'bg-green-100 text-green-700';
  }

  if (normalized.includes('fail')) {
    // return 'bg-red-100 text-red-700 border border-red-200';
    return 'bg-red-100 text-red-700';
  }

  if (
    normalized.includes('pending') ||
    normalized.includes('processing') ||
    normalized.includes('progress')
  ) {
    // return 'bg-yellow-50 text-yellow-700 border border-yellow-200';
    return 'bg-yellow-100 text-yellow-700';
  }

  // return 'bg-gray-50 text-muted-foreground border border-border';
  return 'bg-gray-100 text-muted-foreground';
}

// Format ledger ammounts
function formatLedgerAmount(item: AdminFinanceLedgerItem) {
  const absolute = formatMoney(Math.abs(item.amount), item.currency);

  if (item.category === 'drivers') {
    const normalizedStatus = item.status.toLowerCase();
    if (normalizedStatus === 'due') {
      return `+${absolute}`;
    }

    if (normalizedStatus === 'owing') {
      return `-${absolute}`;
    }
  }

  if (item.category === 'riders') {
    if (item.amount < 0) return `-${absolute}`;
    return `+${absolute}`;
  }

  return absolute;
}

// For rider-related ledger items, we want to show positive amounts
// in green and negative amounts in red. For other categories, we'll use a neutral color.
function getLedgerAmountClasses(item: AdminFinanceLedgerItem) {
  if (item.category === 'drivers') {
    const normalizedStatus = item.status.toLowerCase();
    if (normalizedStatus === 'due') {
      return 'text-orange-700';
    }

    if (normalizedStatus === 'owing') {
      return 'text-red-600';
    }
  }

  if (item.category === 'riders') {
    return item.amount < 0 ? 'text-red-600' : 'text-green-700';
  }

  return 'text-foreground';
}

// Determine the appropriate label to display for a given ledger item based on its category, payment type, and provider code.
function getPaymentMethodLabel(item: AdminFinanceLedgerItem) {
  if (!item.paymentType) {
    return '—';
  }

  const normalizedType = item.paymentType.toLowerCase();
  const normalizedProvider = item.providerCode?.toLowerCase();
  const isUuidProvider = Boolean(
    normalizedProvider &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      normalizedProvider,
    ),
  );

  if (
    normalizedType === 'bank' ||
    normalizedType === 'bank_transfer' ||
    normalizedType === 'mobile_bank_transfer' ||
    normalizedType === 'bank_deposit'
  ) {
    if (normalizedProvider) {
      return `Bank deposit (${normalizedProvider.toUpperCase()})`;
    }
    return 'Bank deposit';
  }

  if (normalizedType === 'mobile_money') {
    if (isUuidProvider) {
      return 'Bank deposit';
    }
    if (normalizedProvider) {
      return `Mobile money (${normalizedProvider.toUpperCase()})`;
    }
    return 'Mobile money';
  }

  if (normalizedType === 'corporate') {
    return 'Corporate';
  }

  if (normalizedType === 'cash') {
    return 'Cash';
  }

  return normalizedType.replace(/_/g, ' ');
}

// The main finances page component
export default function FinancesPage() {
  const panelTitleId = useId();
  const { user } = useAuth();

  const isAdminTier = hasAnyAdminTier(user, ['admin', 'super_admin']);

  const { period, setPeriod, bounds } = useAdminPeriod({
    preset: 'month',
    from: '',
    to: '',
  });
  const [chartMode, setChartMode] =
    useState<FinanceChartMode>('driverEarnings');
  const [revenueView, setRevenueView] = useState<FinanceRevenueView>('all');
  const [discountView, setDiscountView] =
    useState<FinanceDiscountView>('amount');
  const [ledgerCategory, setLedgerCategory] =
    useState<FinanceLedgerCategory>('rides');
  const [ledgerFilter, setLedgerFilter] = useState('all');
  const [ledgerSearchTerm, setLedgerSearchTerm] = useState('');
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerSort, setLedgerSort] = useState({
    key: 'created_at',
    direction: 'descending' as 'ascending' | 'descending',
  });
  const [driverLedgerTarget, setDriverLedgerTarget] =
    useState<AdminFinanceLedgerItem | null>(null);
  const chartModeMenu = useDropdownMenu();
  const revenueViewMenu = useDropdownMenu();
  const ledgerCategoryMenu = useDropdownMenu();
  const ledgerFilterMenu = useDropdownMenu();

  const availableLedgerFilters = ledgerFilters[ledgerCategory];
  const ledgerFilterLabel =
    availableLedgerFilters.find((option) => option.value === ledgerFilter)
      ?.label ?? 'All';

  // Reset ledger filter to 'all' if the current filter is not valid for the newly selected category
  useEffect(() => {
    if (
      !availableLedgerFilters.some((option) => option.value === ledgerFilter)
    ) {
      setLedgerFilter(availableLedgerFilters[0]?.value ?? 'all');
    }
  }, [availableLedgerFilters, ledgerFilter]);

  const { fromUtc, toUtc } = bounds;
  const unboundedFrom = !fromUtc;

  // Fetch the finance overview data, which includes headline metrics and data for the charts
  // This is the main query that drives the content of the page. The ledger query is separate since it has its own pagination and filtering state.
  const overviewQuery = useQuery<FinanceOverviewResponse>({
    queryKey: [
      ...adminQueryKeys.finances.overview(fromUtc, toUtc),
      unboundedFrom,
    ],
    queryFn: () => getFinanceOverview({ fromUtc, toUtc, unboundedFrom }),
    enabled: isAdminTier && !bounds.error,
    staleTime: 30_000,
  });

  // Fetch the ledger data based on the selected category, filter, and date range
  // This query is paginated and can be kept in the background while the user interacts with the overview data.
  const ledgerQuery = useQuery<AdminFinanceLedgerResponse>({
    queryKey: [
      ...adminQueryKeys.finances.ledger(
        ledgerCategory,
        ledgerFilter,
        fromUtc,
        toUtc,
        ledgerPage,
      ),
      unboundedFrom,
      ledgerSearchTerm,
      ledgerSort,
    ],
    queryFn: () =>
      getAdminFinanceLedger({
        category: ledgerCategory,
        filter: ledgerFilter,
        fromUtc,
        toUtc,
        unboundedFrom,
        page: ledgerPage,
        search: ledgerSearchTerm,
        sortBy: ledgerSort.key,
        sortOrder: ledgerSort.direction === 'ascending' ? 'asc' : 'desc',
        pageSize: 12,
      }),
    enabled: isAdminTier && !bounds.error,
    staleTime: 15_000,
  });

  const driverDetailQuery = useQuery<DriverLedgerDetailResponse>({
    queryKey: [
      ...adminQueryKeys.finances.driverDetail(
        driverLedgerTarget?.reference,
        fromUtc,
        toUtc,
      ),
      unboundedFrom,
    ],
    queryFn: () =>
      getDriverLedgerDetail({
        driverId: driverLedgerTarget!.reference!,
        fromUtc,
        toUtc,
        unboundedFrom,
      }),
    enabled:
      isAdminTier && !bounds.error && Boolean(driverLedgerTarget?.reference),
    staleTime: 30_000,
  });

  // Derive commonly used values from the overview query for easier access
  const overview = overviewQuery.data;
  const revenueMetric = overview
    ? getMetric(overview.headlineMetrics, 'total_revenue')
    : null;
  const disbursementMetric = overview
    ? getMetric(overview.headlineMetrics, 'driver_disbursements')
    : null;

  // Derive labels for the currently selected options
  const chartModeLabel =
    chartModeOptions.find((option) => option.value === chartMode)?.label ??
    'Driver Earnings';
  const revenueViewLabel =
    revenueViewOptions.find((option) => option.value === revenueView)?.label ??
    'All ride fares';
  const ledgerCategoryLabel =
    ledgerCategoryOptions.find((option) => option.value === ledgerCategory)
      ?.label ?? 'Rides';
  const totalLedgerPages = Math.max(
    1,
    Math.ceil((ledgerQuery.data?.totalCount ?? 0) / 12),
  );
  const filteredLedgerItems = ledgerQuery.data?.items ?? [];

  // Transform the revenue vs disbursements data into a format suitable for the area chart,
  // including formatted labels for the x-axis and tooltips
  const trendSeries = overview
    ? overview.revenueVsDisbursements.map((point) => ({
        ...point,
        dayLabel: formatDayLabel(point.dayUtc),
        fullDayLabel: formatFullDayLabel(point.dayUtc),
      }))
    : [];

  const pieState = useMemo(() => {
    if (!overview) {
      return {
        title: 'Driver earnings mix',
        subtitle: 'Loading finance breakdown…',
        totalLabel: formatMoney(0),
        data: [] as FinanceBreakdownSlice[],
        activeKey: null as string | null,
        clickable: false,
      };
    }

    if (chartMode === 'driverEarnings') {
      return {
        title: 'Driver earnings mix',
        subtitle: 'Fleet, corporate, and solo earnings across completed rides.',
        totalLabel: formatMoney(overview.driverEarnings.total),
        data: overview.driverEarnings.slices,
        activeKey: null as string | null,
        clickable: false,
      };
    }

    if (chartMode === 'revenueTypes') {
      const focusSlice =
        revenueView === 'all'
          ? null
          : (overview.revenueTypes.slices.find(
              (slice) => slice.key === revenueView,
            ) ?? null);

      return {
        title:
          revenueView === 'all'
            ? 'All ride fares'
            : `${focusSlice?.label ?? 'Revenue'} fares`,
        subtitle:
          revenueView === 'all'
            ? 'Fast, luxury, and corporate contributions in the selected window.'
            : `${focusSlice?.count ?? 0} rides in focus across the selected revenue slice.`,
        totalLabel: formatMoney(
          revenueView === 'all'
            ? overview.revenueTypes.totalRideFares
            : (focusSlice?.value ?? 0),
        ),
        data: overview.revenueTypes.slices,
        activeKey: revenueView === 'all' ? null : revenueView,
        clickable: false,
      };
    }

    const discountSlices: FinanceBreakdownSlice[] =
      discountView === 'amount'
        ? [
            {
              key: 'discounted',
              label: 'Discounted rides',
              value: overview.discountsBreakdown.discountedRideRevenue,
              count: overview.discountsBreakdown.discountedRideCount,
            },
            {
              key: 'full_fare',
              label: 'Full-fare rides',
              value: overview.discountsBreakdown.fullFareRideRevenue,
              count: overview.discountsBreakdown.fullFareRideCount,
            },
          ]
        : [
            {
              key: 'discounted',
              label: 'Discounted rides',
              value: overview.discountsBreakdown.discountedRideCount,
              count: overview.discountsBreakdown.discountedRideCount,
            },
            {
              key: 'full_fare',
              label: 'Full-fare rides',
              value: overview.discountsBreakdown.fullFareRideCount,
              count: overview.discountsBreakdown.fullFareRideCount,
            },
          ];

    const total = discountSlices.reduce((sum, slice) => sum + slice.value, 0);

    return {
      title:
        discountView === 'amount'
          ? 'Discounted vs full-fare revenue'
          : 'Discounted vs full-fare ride count',
      subtitle: `Total discount value ${formatMoney(overview.discountsBreakdown.totalDiscountValue)}. Click the chart to switch views.`,
      totalLabel:
        discountView === 'amount'
          ? formatMoney(total)
          : `${total.toLocaleString()} rides`,
      data: discountSlices,
      activeKey: null as string | null,
      clickable: true,
    };
  }, [chartMode, discountView, overview, revenueView]);

  const hasPieValues = pieState.data.some((slice) => slice.value > 0);
  const pieCenterLabel =
    chartMode === 'discountsBreakdown' && discountView === 'count'
      ? 'Rides'
      : 'Earnings';
  const pieTotalValue = pieState.data.reduce(
    (sum, slice) => sum + slice.value,
    0,
  );
  const pieCenterValue =
    chartMode === 'discountsBreakdown' && discountView === 'count'
      ? pieTotalValue.toLocaleString()
      : formatCompactMoney(pieTotalValue);

  if (!isAdminTier) {
    return (
      <div className="admin-panel p-6">
        <PageHeader
          title="Finances"
          subtitle="Financial reporting and payout oversight."
        />
        <p className="mt-2 text-muted-foreground">
          Access denied. This page is only available to admin and super_admin.
        </p>
      </div>
    );
  }

  const periodHeader = (
    <div
      id="finance-period"
      className="flex flex-col gap-4 border-b border-border -mx-gutter pb-5 px-gutter"
    >
      <PageHeader
        title="Financial Oversight"
        subtitle="Track finance health, payouts, and ledger movement across selected windows."
      />
      <AdminPeriodSelector
        label="Finances"
        value={period}
        onChange={(next) => {
          setPeriod(next);
          setLedgerPage(1);
          setDriverLedgerTarget(null);
        }}
      />
    </div>
  );

  if (
    bounds.error ||
    overviewQuery.isLoading ||
    overviewQuery.isError ||
    !overview
  ) {
    return (
      <div className="space-y-4">
        {periodHeader}
        {bounds.error ? null : overviewQuery.isError ? (
          <div className="text-xs text-red-600">
            Failed to load finance data.
          </div>
        ) : (
          <div className="text-xs text-muted-foreground">
            {overviewQuery.isLoading
              ? 'Loading finance overview…'
              : 'Finance data is unavailable.'}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        {periodHeader}

        <div className="flex flex-col items-start justify-between gap-4 2xl:flex-row 2xl:items-end 2xl:gap-4">
          {/* Headline Metrics */}
          <div
            data-tour="page-metrics"
            className="grid w-full grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6"
          >
            {overview.headlineMetrics.map((metric) => (
              <FinanceHeadlineCard
                key={metric.key}
                label={metric.label}
                value={formatMoney(metric.currentValue, metric.currency)}
                deltaPercent={metric.deltaPercent}
                previousValue={formatMoney(
                  metric.previousValue,
                  metric.currency,
                )}
                count={metric.count}
              />
            ))}
          </div>
        </div>

        {/* <div className="border border-border">
      </div> */}

        {/* Left side */}
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2.2fr)_minmax(300px,0.9fr)] pt-5 -mx-gutter px-gutter border-t border-border">
          <DataCard
            id="finance-overview-chart"
            className="border-r border-border -mt-5 pt-5 pr-5 -mb-4 max-sm:mt-0 max-sm:border-r-0 max-sm:pr-0 max-sm:mb-0 max-sm:pt-0"
          >
            <div className="flex flex-col gap-2">
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                Revenue vs. Disbursements · selected period
              </h2>
              <div className="rounded-2xl bg-muted-fg-bg-color py-2 text-xs text-foreground max-sm:bg-transparent max-sm:py-0">
                <span className="mx-2 max-sm:mx-0">
                  Revenue{' '}
                  {revenueMetric
                    ? formatCompactMoney(revenueMetric.currentValue)
                    : '0'}{' '}
                  • Disbursed{' '}
                  {disbursementMetric
                    ? formatCompactMoney(disbursementMetric.currentValue)
                    : '0'}
                </span>
              </div>
            </div>

            {/* Chart */}
            <div className="mt-4 h-[240px] w-full sm:h-[360px]">
              <ResponsiveContainer
                width="100%"
                height="100%"
              >
                <AreaChart
                  data={trendSeries}
                  margin={{
                    top: 10,
                    right: 10,
                    left: 0,
                    bottom: 0,
                  }}
                >
                  <defs>
                    <linearGradient
                      id="financeRevenueFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#2c9c8e"
                        stopOpacity={0.22}
                      />
                      <stop
                        offset="100%"
                        stopColor="#2c9c8e"
                        stopOpacity={0.03}
                      />
                    </linearGradient>
                    <linearGradient
                      id="financeDisbursementFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#ef4444"
                        stopOpacity={0.18}
                      />
                      <stop
                        offset="100%"
                        stopColor="#ef4444"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="var(--admin-chart-grid)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="dayLabel"
                    tickLine={false}
                    axisLine={false}
                    height={52}
                    tickMargin={12}
                    minTickGap={28}
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickMargin={8}
                    width={58}
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                    tickFormatter={(value: number) =>
                      formatCompactMoney(Number(value))
                    }
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) {
                        return null;
                      }

                      const revenueValue = Number(
                        payload.find((entry) => entry.dataKey === 'revenue')
                          ?.value ?? 0,
                      );
                      const disbursementValue = Number(
                        payload.find(
                          (entry) => entry.dataKey === 'disbursements',
                        )?.value ?? 0,
                      );

                      return (
                        <div className="rounded-2xl border border-border bg-white px-4 py-2 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.45)]">
                          <div className="text-xs font-medium text-foreground">
                            {label}
                          </div>
                          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[#2c9c8e]">Revenue</span>
                              <span className="font-medium text-foreground">
                                {formatMoney(revenueValue)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-[#ef4444]">
                                Disbursements
                              </span>
                              <span className="font-medium text-foreground">
                                {formatMoney(disbursementValue)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#2c9c8e"
                    strokeWidth={2.5}
                    fill="url(#financeRevenueFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="disbursements"
                    stroke="#ef4444"
                    strokeWidth={2.5}
                    fill="url(#financeDisbursementFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </DataCard>

          {/* Pie */}
          <DataCard className="max-sm:mt-4 max-sm:border-t max-sm:border-border max-sm:pt-4">
            <div className="flex flex-col gap-2 pl-5 max-sm:pl-0 max-sm:pt-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <h2 className="admin-text-section max-sm:w-full max-sm:border-b max-sm:border-border max-sm:pb-2">
                  Earnings Composition
                </h2>
              </div>

              <div className="flex flex-col sm:min-w-[300px] gap-2 sm:flex-row sm:items-start sm:justify-between">
                <SelectorMenu
                  menuRef={chartModeMenu.menuRef}
                  isOpen={chartModeMenu.isOpen}
                  selectedLabel={chartModeLabel}
                  options={chartModeOptions}
                  onToggle={chartModeMenu.toggleMenu}
                  onSelect={(value) => {
                    setChartMode(value as FinanceChartMode);
                    chartModeMenu.closeMenu();
                  }}
                  variant="form"
                  showDescriptions
                />

                {chartMode === 'revenueTypes' ? (
                  <div className="max-w-[280px]">
                    {/* <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.22em] text-muted-foreground">Revenue View</span> */}
                    <SelectorMenu
                      menuRef={revenueViewMenu.menuRef}
                      isOpen={revenueViewMenu.isOpen}
                      selectedLabel={revenueViewLabel}
                      options={revenueViewOptions}
                      onToggle={revenueViewMenu.toggleMenu}
                      onSelect={(value) => {
                        setRevenueView(value as FinanceRevenueView);
                        revenueViewMenu.closeMenu();
                      }}
                      variant="compact"
                      showDescriptions
                    />
                  </div>
                ) : null}
              </div>
            </div>

            {/* Pie Chart Section */}
            <div className="mt-2 flex min-w-0 flex-col items-center gap-4 2xl:min-h-[320px] 2xl:grid 2xl:grid-cols-[minmax(0,200px)_minmax(0,1fr)] 2xl:gap-2">
              <div
                className={`relative mx-auto h-[220px] w-full max-w-[220px] min-w-0 flex-none 2xl:h-[200px] 2xl:max-w-[200px] ${pieState.clickable ? 'cursor-pointer' : ''}`}
                onClick={() => {
                  if (chartMode === 'discountsBreakdown') {
                    setDiscountView((current) =>
                      current === 'amount' ? 'count' : 'amount',
                    );
                  }
                }}
                role={pieState.clickable ? 'button' : undefined}
                tabIndex={pieState.clickable ? 0 : undefined}
                onKeyDown={(event) => {
                  if (
                    pieState.clickable &&
                    (event.key === 'Enter' || event.key === ' ')
                  ) {
                    event.preventDefault();
                    setDiscountView((current) =>
                      current === 'amount' ? 'count' : 'amount',
                    );
                  }
                }}
              >
                {/* Center Label and Pie Chart */}
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                >
                  <PieChart>
                    <Pie
                      data={[{ key: 'track', value: 1 }]}
                      dataKey="value"
                      cx="50%"
                      cy="50%"
                      innerRadius="58%"
                      outerRadius="86%"
                      stroke="none"
                      isAnimationActive={false}
                    >
                      <Cell fill="#eef2f7" />
                    </Pie>
                    <Tooltip
                      wrapperStyle={{
                        zIndex: 3000,
                        pointerEvents: 'none',
                      }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) {
                          return null;
                        }

                        const entry = payload[0]?.payload as
                          FinanceBreakdownSlice | undefined;
                        if (!entry || typeof entry.label !== 'string') {
                          return null;
                        }

                        // For the discounts breakdown in count view, we want to show ride counts instead of revenue values in the tooltip
                        return (
                          <div className="z-[2000] rounded-2xl border border-border bg-white px-4 py-2 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.45)]">
                            <div className="text-xs font-medium text-foreground">
                              {entry.label}
                            </div>
                            <div className="mt-2 text-xs text-muted-foreground">
                              <div className="flex items-center justify-between gap-4">
                                <span>
                                  {chartMode === 'discountsBreakdown' &&
                                  discountView === 'count'
                                    ? 'Rides'
                                    : 'Value'}
                                </span>
                                <span className="font-medium text-foreground">
                                  {chartMode === 'discountsBreakdown' &&
                                  discountView === 'count'
                                    ? `${entry.value.toLocaleString()} rides`
                                    : formatMoney(entry.value)}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-4">
                                <span>Share</span>
                                <span className="font-medium text-foreground">
                                  {formatSlicePercentage(
                                    entry.value,
                                    pieTotalValue,
                                  )}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      }}
                    />

                    {/* Pie Chart */}
                    {hasPieValues ? (
                      <Pie
                        data={pieState.data}
                        dataKey="value"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius="58%"
                        outerRadius="86%"
                        paddingAngle={4}
                        stroke="none"
                      >
                        {pieState.data.map((slice, index) => (
                          <Cell
                            key={slice.key}
                            fill={getPieSliceColor(slice, index)}
                            fillOpacity={
                              pieState.activeKey &&
                              pieState.activeKey !== slice.key
                                ? 0.3
                                : 1
                            }
                          />
                        ))}
                      </Pie>
                    ) : null}
                  </PieChart>
                </ResponsiveContainer>

                {/* Center Label */}
                <div className="z-[1] pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <div className="text-xs text-muted-foreground">
                    {pieCenterLabel}
                  </div>
                  <div className="mt-0 text-base font-medium text-foreground sm:text-2xl">
                    {pieCenterValue}
                  </div>
                </div>
              </div>

              {/* Legend */}
              <div className="z-[2] grid w-full min-w-0 grid-cols-1 gap-1 self-center">
                {pieState.data.map((slice, index) => (
                  <div
                    key={slice.key}
                    className="flex items-start gap-2 py-2 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <span
                        className="mt-0.5 h-10 w-1 flex-none rounded-0"
                        style={{
                          backgroundColor: getPieSliceColor(slice, index),
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs text-muted-foreground">
                          {slice.label}
                        </div>
                        <div className="admin-text-metric">
                          {formatSlicePercentage(slice.value, pieTotalValue)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </DataCard>
        </div>

        {/* <div className="border border-border">
      </div>   */}

        {/* Ledger Table */}
        <DataCard
          id="finance-ledger"
          className="flex flex-col gap-4 pt-5 -mx-gutter px-gutter border-t border-border"
        >
          <DataCardHeader>
            <div>
              <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                    Recent Financial Transactions
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    A ledger of recent financial activity across the platform,
                    including ride payments, driver payouts, and adjustments.
                  </p>
                  <Link
                    to="/finances/transactions"
                    className="admin-touch-target -mt-1 inline-flex items-center text-xs font-medium text-primary underline"
                  >
                    View All Transactions, including unhonoured rides
                  </Link>
                </div>
                <div
                  id="finance-ledger-category"
                  className="w-full pt-2 sm:w-[335px]"
                >
                  <SelectorMenu
                    menuRef={ledgerCategoryMenu.menuRef}
                    isOpen={ledgerCategoryMenu.isOpen}
                    selectedLabel={ledgerCategoryLabel}
                    options={ledgerCategoryOptions}
                    onToggle={ledgerCategoryMenu.toggleMenu}
                    onSelect={(value) => {
                      setLedgerCategory(value as FinanceLedgerCategory);
                      setLedgerFilter(
                        ledgerFilters[value as FinanceLedgerCategory][0]
                          ?.value ?? 'all',
                      );
                      setLedgerPage(1);
                      ledgerCategoryMenu.closeMenu();
                    }}
                    wrapperClassName="w-full"
                    showDescriptions
                  />
                </div>
              </div>

              <div
                id="finance-ledger-filters"
                className="flex flex-col gap-4 md:flex-row md:items-end pt-2"
              >
                <div className="relative w-full md:flex-1">
                  <InputControl
                    type="text"
                    placeholder="Search recent transactions..."
                    value={ledgerSearchTerm}
                    onChange={(event) => {
                      setLedgerSearchTerm(event.target.value);
                      setLedgerPage(1);
                    }}
                    className="input rounded-full"
                    style={{ paddingLeft: '2.6rem' }}
                  />
                  <EcorideSearchIcon
                    sx={{ fontSize: 16 }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                </div>

                <div className="w-full md:w-72">
                  <label className="mb-1 block text-xs text-foreground">
                    Filter by
                  </label>
                  <SelectorMenu
                    menuRef={ledgerFilterMenu.menuRef}
                    isOpen={ledgerFilterMenu.isOpen}
                    selectedLabel={ledgerFilterLabel}
                    options={availableLedgerFilters}
                    onToggle={ledgerFilterMenu.toggleMenu}
                    onSelect={(value) => {
                      setLedgerFilter(value);
                      setLedgerPage(1);
                      ledgerFilterMenu.closeMenu();
                    }}
                    wrapperClassName="w-full"
                  />
                </div>
              </div>
            </div>
          </DataCardHeader>

          {ledgerQuery.isLoading ? (
            <div className="p-4 text-xs text-muted-foreground">
              Loading ledger entries…
            </div>
          ) : ledgerQuery.isError ? (
            <div className="p-4">
              <div className="text-xs text-red-600">
                Failed to load finance ledger.
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                {String((ledgerQuery.error as Error)?.message ?? '')}
              </div>
            </div>
          ) : (
            <>
              {filteredLedgerItems.length === 0 ? (
                <div className="px-gutter py-12 text-center text-xs text-muted-foreground">
                  No financial activity found for this selection.
                </div>
              ) : (
                <ResponsiveDataSurface
                  className="border-0 bg-transparent shadow-none"
                  mobile={filteredLedgerItems.map((item) => (
                    <div
                      key={item.id}
                      className={`admin-mobile-data-card ${ledgerCategory === 'drivers' && ledgerFilter === 'due_owing' ? 'cursor-pointer hover:bg-gray-50 transition-colors' : ''}`}
                      onClick={() => {
                        if (
                          ledgerCategory === 'drivers' &&
                          ledgerFilter === 'due_owing'
                        ) {
                          setDriverLedgerTarget(item);
                        }
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground">
                            {item.subject}
                          </p>
                          <p className="mt-1 text-xs font-mono text-muted-foreground">
                            {formatDate(item.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusClasses(item.status)}`}
                        >
                          {item.status}
                        </span>
                      </div>

                      {item.detail ? (
                        <p className="mt-3 text-xs text-muted-foreground">
                          {item.detail}
                        </p>
                      ) : null}

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div>
                          <p className="admin-mobile-stat-label">Type</p>
                          <p className="admin-mobile-stat-value">{item.type}</p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Amount</p>
                          <p
                            className={`admin-mobile-stat-value font-medium ${getLedgerAmountClasses(item)}`}
                          >
                            {formatLedgerAmount(item)}
                          </p>
                        </div>
                        {ledgerCategory === 'rides' ? (
                          <div className="col-span-2">
                            <p className="admin-mobile-stat-label">
                              Payment Method
                            </p>
                            <p className="admin-mobile-stat-value">
                              {getPaymentMethodLabel(item)}
                            </p>
                          </div>
                        ) : null}
                        {item.reference ? (
                          <div className="col-span-2">
                            <p className="admin-mobile-stat-label">Reference</p>
                            <p className="admin-mobile-stat-value">
                              {item.reference}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))}
                  desktop={
                    <TableSurface id="table-finance-overview">
                      <StandardTable
                        sortMode="server"
                        sort={ledgerSort}
                        onSortChange={(next) => {
                          setLedgerSort(next);
                          setLedgerPage(1);
                        }}
                      >
                        <StandardTableHead>
                          <tr>
                            <StandardHeadCell
                              sortKey="created_at"
                              className="w-[110px]"
                            >
                              Date
                            </StandardHeadCell>
                            <StandardHeadCell
                              sortKey="subject"
                              className="w-[390px]"
                            >
                              Subject
                            </StandardHeadCell>
                            <StandardHeadCell
                              sortKey="type"
                              className="w-[90px]"
                            >
                              Type
                            </StandardHeadCell>
                            <StandardHeadCell
                              sortKey="amount"
                              className="w-[120px]"
                            >
                              Amount
                            </StandardHeadCell>
                            <StandardHeadCell
                              sortKey="status"
                              className="w-[90px]"
                            >
                              Status
                            </StandardHeadCell>
                            {ledgerCategory === 'rides' ? (
                              <StandardHeadCell
                                sortKey="payment_type"
                                className="w-[180px]"
                              >
                                Payment Method
                              </StandardHeadCell>
                            ) : null}
                          </tr>
                        </StandardTableHead>
                        <tbody className="divide-y divide-border">
                          {filteredLedgerItems.map((item) => (
                            <tr
                              key={item.id}
                              className={`${ledgerCategory === 'drivers' && ledgerFilter === 'due_owing' ? 'cursor-pointer transition-colors hover:bg-muted/40' : 'hover:bg-muted/40'}`}
                              onClick={() => {
                                if (
                                  ledgerCategory === 'drivers' &&
                                  ledgerFilter === 'due_owing'
                                ) {
                                  setDriverLedgerTarget(item);
                                }
                              }}
                            >
                              <td
                                data-sort-type="date"
                                data-sort-value={item.createdAt ?? ''}
                                className="px-4 py-4 align-top text-xs font-mono text-muted-foreground"
                              >
                                <div>{formatDate(item.createdAt)}</div>
                              </td>
                              <td className="px-4 py-2 align-top">
                                <div className="text-xs font-medium text-foreground">
                                  {item.subject}
                                </div>
                                {item.detail ? (
                                  <div className="mt-0 max-w-[540px] text-xs text-muted-foreground">
                                    {item.detail}
                                  </div>
                                ) : null}
                                {item.reference ? (
                                  <div className="mt-0 text-xs text-muted-foreground">
                                    Ref: {item.reference}
                                  </div>
                                ) : null}
                              </td>
                              <td className="px-4 py-2 align-top">
                                <div className="text-xs text-foreground">
                                  {item.type}
                                </div>
                              </td>
                              <td
                                className={`px-4 py-2 align-top text-xs font-medium ${getLedgerAmountClasses(item)}`}
                              >
                                {formatLedgerAmount(item)}
                              </td>
                              {/* Status pill */}
                              <td className="px-4 py-2 align-top">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getStatusClasses(item.status)}`}
                                >
                                  {item.status}
                                </span>
                              </td>
                              {ledgerCategory === 'rides' ? (
                                <td className="px-4 py-2 align-top text-xs text-foreground">
                                  {getPaymentMethodLabel(item)}
                                </td>
                              ) : null}
                            </tr>
                          ))}
                        </tbody>
                      </StandardTable>
                    </TableSurface>
                  }
                />
              )}

              {/* Pagination */}
              <div
                id="finance-ledger-pagination"
                className="flex flex-col gap-2 px-4 py-2 max-sm:px-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-xs text-muted-foreground">
                  Showing{' '}
                  {ledgerQuery.data?.items.length
                    ? (ledgerPage - 1) * 12 + 1
                    : 0}
                  –
                  {Math.min(ledgerPage * 12, ledgerQuery.data?.totalCount ?? 0)}{' '}
                  of {ledgerQuery.data?.totalCount ?? 0}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={ledgerPage <= 1}
                    onClick={() =>
                      setLedgerPage((current) => Math.max(1, current - 1))
                    }
                  >
                    Prev
                  </button>
                  <span className="text-xs text-muted-foreground">
                    Page {ledgerPage} of {totalLedgerPages}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={ledgerPage >= totalLedgerPages}
                    onClick={() =>
                      setLedgerPage((current) =>
                        Math.min(totalLedgerPages, current + 1),
                      )
                    }
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </DataCard>
      </div>

      {/* Driver Ledger Detail Overlay */}
      {driverLedgerTarget !== null ? (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={() => setDriverLedgerTarget(null)}
          size="xl"
        >
          {/* Backdrop */}

          {/* Sheet */}
          <div className="relative z-10 w-full flex flex-col border border-border bg-card p-6 text-card-foreground space-y-4 overflow-hidden min-h-full">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4">
              <div className="min-w-0">
                <h2
                  id={panelTitleId + '-1'}
                  className="text-base font-medium text-foreground"
                >
                  {toTitleCase(driverLedgerTarget.subject)}
                </h2>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full ${getStatusClasses(driverLedgerTarget.status)}`}
                  >
                    {driverLedgerTarget.status}
                  </span>
                  <span
                    className={`text-xs font-medium ${getLedgerAmountClasses(driverLedgerTarget)}`}
                  >
                    {formatLedgerAmount(driverLedgerTarget)}{' '}
                    {driverLedgerTarget.currency}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="admin-touch-target rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-gray-100 hover:text-muted-foreground max-sm:inline-flex max-sm:w-11 max-sm:items-center max-sm:justify-center"
                onClick={() => setDriverLedgerTarget(null)}
                aria-label="Close"
              >
                <EcorideCloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              {driverDetailQuery.isLoading ? (
                <div className="p-6 text-xs text-muted-foreground">
                  Loading ledger detail…
                </div>
              ) : driverDetailQuery.isError ? (
                <div className="p-6 text-xs text-red-600">
                  Failed to load ledger detail.
                </div>
              ) : driverDetailQuery.data ? (
                <>
                  {/* Summary Cards */}
                  <MetricsGrid>
                    <MetricCard
                      label="Total Rides"
                      value={driverDetailQuery.data.totalRides.toLocaleString()}
                    />
                    <MetricCard
                      label="Gross Fare"
                      value={formatMoney(
                        driverDetailQuery.data.grossFareTotal,
                        driverDetailQuery.data.currency,
                      )}
                    />
                    <MetricCard
                      label="Actual Fare"
                      value={formatMoney(
                        driverDetailQuery.data.actualFareTotal,
                        driverDetailQuery.data.currency,
                      )}
                    />
                    <MetricCard
                      label="Net Entitled"
                      value={formatMoney(
                        driverDetailQuery.data.netEntitledTotal,
                        driverDetailQuery.data.currency,
                      )}
                    />
                    <MetricCard
                      label="Mature Available"
                      value={formatMoney(
                        driverDetailQuery.data.matureAvailableBalance,
                        driverDetailQuery.data.currency,
                      )}
                    />
                    <MetricCard
                      label="Payout Reserved"
                      value={formatMoney(
                        driverDetailQuery.data.pendingReservedAmount,
                        driverDetailQuery.data.currency,
                      )}
                    />
                    <MetricCard
                      label="Lifetime Disbursed"
                      value={formatMoney(
                        driverDetailQuery.data.lifetimeDisbursedAmount,
                        driverDetailQuery.data.currency,
                      )}
                    />
                  </MetricsGrid>

                  <div className="pt-0">
                    <h3 className="admin-text-section mb-2 max-sm:border-b max-sm:border-border max-sm:pb-2">
                      Payout History
                    </h3>
                    <div className="space-y-2 max-sm:space-y-0 max-sm:divide-y max-sm:divide-border">
                      {driverDetailQuery.data.disbursements.length === 0 ? (
                        <p className="py-3 text-xs text-muted-foreground">
                          No payouts in this period.
                        </p>
                      ) : (
                        driverDetailQuery.data.disbursements.map((payout) => (
                          <div
                            key={payout.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-gray-100 p-3 max-sm:border-0 max-sm:px-0"
                          >
                            <div className="min-w-0 break-words">
                              <div className="text-xs font-medium capitalize">
                                {payout.source.replace(/_/g, ' ')} ·{' '}
                                {payout.methodType.replace(/_/g, ' ')}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {payout.maskedAccountNumber} ·{' '}
                                {payout.reference ??
                                  formatDate(payout.createdAtUtc)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-xs font-medium">
                                {formatMoney(payout.amountMwk, payout.currency)}
                              </div>
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${getStatusClasses(payout.status)}`}
                              >
                                {payout.status}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Ride Transactions Table */}
                  <div className="pt-0">
                    <h3 className="admin-text-section mb-2 max-sm:border-b max-sm:border-border max-sm:pb-2">
                      Ride Transactions
                    </h3>
                    {driverDetailQuery.data.rides.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No rides in this period.
                      </p>
                    ) : (
                      <ResponsiveDataSurface
                        className="border-0 bg-transparent shadow-none"
                        mobile={[
                          ...driverDetailQuery.data.rides.map((ride) => {
                            const rideBalance =
                              ride.netEntitled - ride.cashCollected;
                            const isCorporateRide = ride.isCorporateRide;
                            const labelClassName = isCorporateRide
                              ? 'text-xs text-white/80'
                              : 'admin-mobile-stat-label';
                            const valueClassName = isCorporateRide
                              ? 'text-xs text-white'
                              : 'admin-mobile-stat-value';
                            return (
                              <div
                                key={ride.rideId}
                                className={`admin-mobile-data-card ${isCorporateRide ? '-mx-gutter bg-[#2196F3] px-gutter text-white' : ''}`}
                              >
                                <div className="flex items-start gap-2">
                                  {ride.routeSnapshotUrl ? (
                                    <RouteSnapshotImage
                                      src={ride.routeSnapshotUrl}
                                      className="h-14 w-14 shrink-0 rounded-2xl border border-border object-cover"
                                    />
                                  ) : (
                                    <div
                                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-dashed text-xs ${isCorporateRide ? 'border-white/40 bg-white/10 text-white/70' : 'border-gray-200 bg-gray-50 text-muted-foreground'}`}
                                    >
                                      Map
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <p
                                        className={`text-xs font-medium capitalize ${isCorporateRide ? 'text-white' : 'text-foreground'}`}
                                      >
                                        {ride.rideType.replace(/_/g, ' ')}
                                      </p>
                                      <span
                                        className={`admin-text-badge inline-flex shrink-0 rounded-full px-2 py-0.5 ${isCorporateRide ? 'bg-white/15 text-white' : 'bg-gray-100 text-muted-foreground'}`}
                                      >
                                        {isCorporateRide
                                          ? 'Corporate ride'
                                          : 'Standard ride'}
                                      </span>
                                    </div>
                                    <p className={labelClassName}>
                                      {ride.riderName ?? 'Rider unavailable'}
                                    </p>
                                    <p
                                      className={`break-words text-xs ${isCorporateRide ? 'text-white/90' : 'text-muted-foreground'}`}
                                    >
                                      {ride.pickupLabel ?? 'Pickup'} to{' '}
                                      {ride.dropoffLabel ?? 'Dropoff'}
                                    </p>
                                  </div>
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-2">
                                  <div className="col-span-2 min-w-0">
                                    <p className={labelClassName}>Timeline</p>
                                    <p
                                      className={`${valueClassName} font-mono`}
                                    >
                                      Started {formatDate(ride.startedAt)}
                                    </p>
                                    <p
                                      className={`${labelClassName} font-mono`}
                                    >
                                      Ended {formatDate(ride.completedAt)} ·{' '}
                                      {formatDurationSeconds(
                                        ride.durationSeconds,
                                      )}{' '}
                                      •{' '}
                                      {formatDistanceMeters(
                                        ride.distanceMeters,
                                      )}
                                    </p>
                                  </div>
                                  <div className="min-w-0">
                                    <p className={labelClassName}>Gross Fare</p>
                                    <p className={valueClassName}>
                                      {formatMoney(ride.grossFare)}
                                    </p>
                                  </div>
                                  <div className="min-w-0">
                                    <p className={labelClassName}>
                                      Actual Fare
                                    </p>
                                    <p className={valueClassName}>
                                      {formatMoney(ride.actualFare)}
                                    </p>
                                  </div>
                                  <div className="min-w-0">
                                    <p className={labelClassName}>
                                      Net Entitled
                                    </p>
                                    <p className={valueClassName}>
                                      {formatMoney(ride.netEntitled)}
                                    </p>
                                  </div>
                                  <div className="min-w-0">
                                    <p className={labelClassName}>
                                      Est Corporate Earnings
                                    </p>
                                    <p className={valueClassName}>
                                      {formatMoney(ride.estCorporateEarnings)}
                                    </p>
                                  </div>
                                  <div className="min-w-0">
                                    <p className={labelClassName}>
                                      Cash Collected
                                    </p>
                                    <p className={valueClassName}>
                                      {formatMoney(ride.cashCollected)}
                                    </p>
                                  </div>
                                  <div className="min-w-0">
                                    <p className={labelClassName}>Balance</p>
                                    <p
                                      className={`text-xs font-medium ${
                                        isCorporateRide
                                          ? 'text-white'
                                          : rideBalance > 0
                                            ? 'text-orange-600'
                                            : rideBalance < 0
                                              ? 'text-red-600'
                                              : 'text-muted-foreground'
                                      }`}
                                    >
                                      {rideBalance > 0 ? '+' : ''}
                                      {formatMoney(rideBalance)}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            );
                          }),
                          <div
                            key="ride-transactions-total"
                            className="admin-mobile-data-card"
                          >
                            <p className="text-xs font-medium text-muted-foreground">
                              Total
                            </p>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">
                                  Gross Fare
                                </p>
                                <p className="admin-mobile-stat-value font-medium">
                                  {formatMoney(
                                    driverDetailQuery.data.grossFareTotal,
                                  )}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">
                                  Actual Fare
                                </p>
                                <p className="admin-mobile-stat-value font-medium">
                                  {formatMoney(
                                    driverDetailQuery.data.actualFareTotal,
                                  )}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">
                                  Net Entitled
                                </p>
                                <p className="admin-mobile-stat-value font-medium">
                                  {formatMoney(
                                    driverDetailQuery.data.netEntitledTotal,
                                  )}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">
                                  Est Corporate Earnings
                                </p>
                                <p className="text-xs font-medium text-blue-600">
                                  {formatMoney(
                                    driverDetailQuery.data
                                      .estCorporateEarningsTotal,
                                  )}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">
                                  Cash Collected
                                </p>
                                <p className="admin-mobile-stat-value font-medium">
                                  {formatMoney(
                                    driverDetailQuery.data.cashCollectedTotal,
                                  )}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <p className="admin-mobile-stat-label">
                                  Balance
                                </p>
                                <p
                                  className={`text-xs font-medium ${driverDetailQuery.data.netBalance > 0 ? 'text-orange-600' : 'text-red-600'}`}
                                >
                                  {driverDetailQuery.data.netBalance > 0
                                    ? '+'
                                    : ''}
                                  {formatMoney(
                                    driverDetailQuery.data.netBalance,
                                  )}
                                </p>
                              </div>
                            </div>
                          </div>,
                        ]}
                        desktop={
                          <div className="admin-table-surface overflow-x-auto rounded-xl border border-gray-100">
                            <StandardTable className="standard-data-table min-w-full text-xs">
                              <StandardTableHead>
                                <tr>
                                  <StandardHeadCell className="w-[200px] text-left">
                                    Ride
                                  </StandardHeadCell>
                                  <StandardHeadCell className="w-[180px] text-left">
                                    Timeline
                                  </StandardHeadCell>
                                  <StandardHeadCell className="w-[200px] text-left">
                                    Route
                                  </StandardHeadCell>
                                  <StandardHeadCell className="w-[110px] text-right">
                                    Gross Fare
                                  </StandardHeadCell>
                                  <StandardHeadCell className="w-[110px] text-right">
                                    Actual Fare
                                  </StandardHeadCell>
                                  <StandardHeadCell className="w-[110px] text-right">
                                    Net Entitled
                                  </StandardHeadCell>
                                  <StandardHeadCell className="w-[130px] text-right">
                                    Est Corporate Earnings
                                  </StandardHeadCell>
                                  <StandardHeadCell className="w-[110px] text-right">
                                    Cash Collected
                                  </StandardHeadCell>
                                  <StandardHeadCell className="w-[110px] text-right">
                                    Balance
                                  </StandardHeadCell>
                                </tr>
                              </StandardTableHead>
                              <tbody>
                                {driverDetailQuery.data.rides.map((ride) => {
                                  const rideBalance =
                                    ride.netEntitled - ride.cashCollected;
                                  const isCorporateRide = ride.isCorporateRide;
                                  const rowClassName = isCorporateRide
                                    ? 'border-t border-[#2196F3] bg-[#2196F3]'
                                    : 'border-t border-gray-100';
                                  const textClassName = isCorporateRide
                                    ? 'text-white'
                                    : 'text-muted-foreground';
                                  const subTextClassName = isCorporateRide
                                    ? 'text-white/90'
                                    : 'text-muted-foreground';
                                  const mutedTextClassName = isCorporateRide
                                    ? 'text-white/80'
                                    : 'text-muted-foreground';
                                  const balanceClassName =
                                    rideBalance > 0
                                      ? isCorporateRide
                                        ? 'text-white'
                                        : 'text-orange-600'
                                      : rideBalance < 0
                                        ? isCorporateRide
                                          ? 'text-white'
                                          : 'text-red-600'
                                        : isCorporateRide
                                          ? 'text-white/90'
                                          : 'text-muted-foreground';
                                  return (
                                    <tr
                                      key={ride.rideId}
                                      className={rowClassName}
                                    >
                                      <td
                                        className={`px-4 py-2 text-xs ${subTextClassName}`}
                                      >
                                        <div className="flex items-start gap-2">
                                          {ride.routeSnapshotUrl ? (
                                            <RouteSnapshotImage
                                              src={ride.routeSnapshotUrl}
                                              className="h-14 w-14 rounded-2xl border border-border object-cover"
                                            />
                                          ) : (
                                            <div
                                              className={`flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed ${isCorporateRide ? 'border-white/40 bg-white/10 text-white/70' : 'border-gray-200 bg-gray-50 text-muted-foreground'}`}
                                            >
                                              Map
                                            </div>
                                          )}
                                          <div>
                                            <div
                                              className={`text-xs font-medium capitalize ${textClassName}`}
                                            >
                                              {ride.rideType.replace(/_/g, ' ')}
                                            </div>
                                            <div
                                              className={`mt-1 text-[11px] ${subTextClassName}`}
                                            >
                                              {ride.riderName ??
                                                'Rider unavailable'}
                                            </div>
                                            <div
                                              className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium ${isCorporateRide ? 'bg-white/15 text-white' : 'bg-gray-100 text-muted-foreground'}`}
                                            >
                                              {isCorporateRide
                                                ? 'Corporate ride'
                                                : 'Standard ride'}
                                            </div>
                                          </div>
                                        </div>
                                      </td>
                                      <td
                                        data-sort-type="date"
                                        data-sort-value={ride.startedAt ?? ''}
                                        className={`px-4 py-2 text-xs font-mono ${subTextClassName}`}
                                      >
                                        <div>
                                          Started {formatDate(ride.startedAt)}
                                        </div>
                                        <div
                                          className={`mt-1 text-[11px] ${mutedTextClassName}`}
                                        >
                                          Ended {formatDate(ride.completedAt)}
                                        </div>
                                        <div
                                          className={`mt-2 text-[11px] font-medium ${textClassName}`}
                                        >
                                          {formatDurationSeconds(
                                            ride.durationSeconds,
                                          )}{' '}
                                          •{' '}
                                          {formatDistanceMeters(
                                            ride.distanceMeters,
                                          )}
                                        </div>
                                      </td>
                                      <td
                                        className={`px-4 py-2 text-xs ${subTextClassName}`}
                                      >
                                        <div className="max-w-[220px] truncate">
                                          {ride.pickupLabel ?? 'Pickup'}
                                        </div>
                                        <div
                                          className={`mt-1 max-w-[220px] truncate text-[11px] ${mutedTextClassName}`}
                                        >
                                          to {ride.dropoffLabel ?? 'Dropoff'}
                                        </div>
                                      </td>
                                      <td
                                        className={`px-4 py-2 text-right text-xs ${textClassName}`}
                                      >
                                        {formatMoney(ride.grossFare)}
                                      </td>
                                      <td
                                        className={`px-4 py-2 text-right text-xs ${textClassName}`}
                                      >
                                        {formatMoney(ride.actualFare)}
                                      </td>
                                      <td
                                        className={`px-4 py-2 text-right text-xs ${textClassName}`}
                                      >
                                        {formatMoney(ride.netEntitled)}
                                      </td>
                                      <td
                                        className={`px-4 py-2 text-right text-xs ${textClassName}`}
                                      >
                                        {formatMoney(ride.estCorporateEarnings)}
                                      </td>
                                      <td
                                        className={`px-4 py-2 text-right text-xs ${textClassName}`}
                                      >
                                        {formatMoney(ride.cashCollected)}
                                      </td>
                                      <td
                                        className={`px-4 py-2 text-right text-xs font-medium ${balanceClassName}`}
                                      >
                                        {rideBalance > 0 ? '+' : ''}
                                        {formatMoney(rideBalance)}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                              <tfoot className="border-t border-border bg-gray-50">
                                <tr>
                                  <td
                                    colSpan={3}
                                    className="px-4 py-2 text-xs font-medium text-muted-foreground"
                                  >
                                    Total
                                  </td>
                                  <td className="px-4 py-2 text-right text-xs font-medium text-foreground">
                                    {formatMoney(
                                      driverDetailQuery.data.grossFareTotal,
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-right text-xs font-medium text-foreground">
                                    {formatMoney(
                                      driverDetailQuery.data.actualFareTotal,
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-right text-xs font-medium text-foreground">
                                    {formatMoney(
                                      driverDetailQuery.data.netEntitledTotal,
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-right text-xs font-medium text-blue-600">
                                    {formatMoney(
                                      driverDetailQuery.data
                                        .estCorporateEarningsTotal,
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-right text-xs font-medium text-foreground">
                                    {formatMoney(
                                      driverDetailQuery.data.cashCollectedTotal,
                                    )}
                                  </td>
                                  <td
                                    className={`px-4 py-2 text-right text-xs font-medium ${driverDetailQuery.data.netBalance > 0 ? 'text-orange-600' : 'text-red-600'}`}
                                  >
                                    {driverDetailQuery.data.netBalance > 0
                                      ? '+'
                                      : ''}
                                    {formatMoney(
                                      driverDetailQuery.data.netBalance,
                                    )}
                                  </td>
                                </tr>
                              </tfoot>
                            </StandardTable>
                          </div>
                        }
                      />
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </AdminSidePanel>
      ) : null}
    </>
  );
}
