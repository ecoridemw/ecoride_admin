import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import { getAdminFinanceLedger, getFinanceOverview } from '../api';
import { useAuth } from '../context/auth-context';
import type {
  AdminFinanceLedgerItem,
  AdminFinanceLedgerResponse,
  FinanceBreakdownSlice,
  FinanceOverviewMetric,
  FinanceOverviewResponse,
} from '../types';
import { dateStrToUtcIsoNextDay, dateStrToUtcIsoStart, formatMoney } from '../utils/formatters';

type FinanceChartMode = 'driverEarnings' | 'revenueTypes' | 'discountsBreakdown';
type FinanceRevenueView = 'all' | 'fast' | 'luxury' | 'corporate';
type FinanceDiscountView = 'amount' | 'count';
type FinanceLedgerCategory = 'rides' | 'riders' | 'drivers';

const chartModeOptions: Array<{ value: FinanceChartMode; label: string; description: string }> = [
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

const ledgerCategoryOptions: Array<{ value: FinanceLedgerCategory; label: string; description: string }> = [
  {
    value: 'rides',
    label: 'Rides',
    description: 'Ride fares across fast, luxury, and corporate trips',
  },
  {
    value: 'riders',
    label: 'Riders',
    description: 'Wallet deposits, refunds, referrals, and ride spend',
  },
  {
    value: 'drivers',
    label: 'Drivers',
    description: 'Driver disbursement transactions',
  },
];

const ledgerFilters: Record<FinanceLedgerCategory, Array<{ value: string; label: string }>> = {
  rides: [
    { value: 'all', label: 'All ride fares' },
    { value: 'fast', label: 'Normal fares' },
    { value: 'luxury', label: 'Luxury fares' },
    { value: 'corporate', label: 'Corporate fares' },
  ],
  riders: [
    { value: 'all', label: 'All rider activity' },
    { value: 'wallet_deposit', label: 'Wallet deposits' },
    { value: 'refunds', label: 'Refunds & reversals' },
    { value: 'referral_credit', label: 'Referral credits' },
    { value: 'admin_credit', label: 'Admin credits' },
    { value: 'ride_spend', label: 'Ride spend' },
  ],
  drivers: [
    { value: 'all', label: 'All disbursements' },
    { value: 'mobile_money', label: 'Mobile money' },
    { value: 'bank', label: 'Bank' },
  ],
};

const pieColors: Record<string, string> = {
  fleet: '#2563eb',
  corporate: '#ef4444',
  solo: '#2c9c8e',
  fast: '#16a34a',
  luxury: '#f59e0b',
  discounted: '#ef4444',
  full_fare: '#2c9c8e',
};

function getInitialDateRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 30);

  return {
    start: start.toISOString().split('T')[0],
    end: end.toISOString().split('T')[0],
  };
}

function formatCompactMoney(amount: number) {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: amount >= 100 ? 0 : 1,
  }).format(amount);
}

function formatDayLabel(dayUtc: string) {
  const day = new Date(dayUtc);
  return new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
  }).format(day);
}

function formatFullDayLabel(dayUtc: string) {
  const day = new Date(dayUtc);
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
  }).format(day);
}

function formatSelectedDateLabel(day: string) {
  const normalized = dateStrToUtcIsoStart(day);
  return normalized ? formatFullDayLabel(normalized) : day;
}

function getMetric(metrics: FinanceOverviewMetric[], key: string) {
  return metrics.find((metric) => metric.key === key) ?? null;
}

function getDeltaClasses(deltaPercent: number) {
  if (deltaPercent > 0) {
    return 'bg-green-50 text-green-700 border border-green-200';
  }

  if (deltaPercent < 0) {
    return 'bg-red-50 text-red-700 border border-red-200';
  }

  return 'bg-gray-50 text-gray-700 border border-gray-200';
}

function getStatusClasses(status: string) {
  const normalized = status.toLowerCase();

  if (normalized.includes('success') || normalized.includes('complete') || normalized === 'posted') {
    return 'bg-green-50 text-green-700 border border-green-200';
  }

  if (normalized.includes('fail')) {
    return 'bg-red-50 text-red-700 border border-red-200';
  }

  if (normalized.includes('pending') || normalized.includes('processing') || normalized.includes('progress')) {
    return 'bg-yellow-50 text-yellow-700 border border-yellow-200';
  }

  return 'bg-gray-50 text-gray-700 border border-gray-200';
}

function formatLedgerAmount(item: AdminFinanceLedgerItem) {
  const absolute = formatMoney(Math.abs(item.amount), item.currency);
  if (item.category === 'riders') {
    if (item.amount < 0) return `-${absolute}`;
    return `+${absolute}`;
  }

  return absolute;
}

function getLedgerAmountClasses(item: AdminFinanceLedgerItem) {
  if (item.category === 'riders') {
    return item.amount < 0 ? 'text-red-600' : 'text-green-700';
  }

  return 'text-gray-900';
}

function SelectorMenu({
  menuRef,
  isOpen,
  selectedLabel,
  options,
  onToggle,
  onSelect,
}: {
  menuRef: React.RefObject<HTMLDivElement>;
  isOpen: boolean;
  selectedLabel: string;
  options: Array<{ value: string; label: string; description?: string }>;
  onToggle: () => void;
  onSelect: (value: string) => void;
}) {
  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        className="inline-flex items-center gap-2 border border-gray-200 bg-white px-4 py-3 text-xs font-medium text-gray-700 shadow-sm hover:border-gray-300 hover:text-gray-900"
      >
        <span>{selectedLabel}</span>
        <svg className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isOpen ? (
        <div className="absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)]">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onSelect(option.value)}
              className="flex w-full flex-col items-start gap-1 border-b border-gray-100 px-4 py-3 text-left last:border-b-0 hover:bg-gray-50"
            >
              <span className="text-xs font-semibold text-gray-900">{option.label}</span>
              {option.description ? <span className="text-xs text-gray-500">{option.description}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function FinanceHeadlineCard({ metric }: { metric: FinanceOverviewMetric }) {
  const deltaLabel = `${metric.deltaPercent >= 0 ? '+' : ''}${metric.deltaPercent.toFixed(1)}%`;

  return (
    <div className="admin-panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.24em] text-gray-500">{metric.label}</div>
          <div className="mt-3 text-2xl font-bold text-gray-900">{formatMoney(metric.currentValue, metric.currency)}</div>
        </div>
        <span className={`inline-flex items-center px-2.5 py-1 text-[11px] font-semibold ${getDeltaClasses(metric.deltaPercent)}`}>
          {deltaLabel}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-4 text-xs text-gray-500">
        <span>{metric.count.toLocaleString()} tracked records</span>
        <span>Prev {formatMoney(metric.previousValue, metric.currency)}</span>
      </div>
      {metric.note ? <div className="mt-3 text-xs text-gray-500">{metric.note}</div> : null}
    </div>
  );
}

export default function FinancesPage() {
  const { user } = useAuth();

  const isAdminTier = user?.role === 'admin' && (user?.adminRole === 'admin' || user?.adminRole === 'super_admin');

  const [dateRange, setDateRange] = useState(getInitialDateRange);
  const [chartMode, setChartMode] = useState<FinanceChartMode>('driverEarnings');
  const [revenueView, setRevenueView] = useState<FinanceRevenueView>('all');
  const [discountView, setDiscountView] = useState<FinanceDiscountView>('amount');
  const [ledgerCategory, setLedgerCategory] = useState<FinanceLedgerCategory>('rides');
  const [ledgerFilter, setLedgerFilter] = useState('all');
  const [ledgerPage, setLedgerPage] = useState(1);
  const [isChartModeMenuOpen, setIsChartModeMenuOpen] = useState(false);
  const [isLedgerCategoryMenuOpen, setIsLedgerCategoryMenuOpen] = useState(false);

  const chartModeMenuRef = useRef<HTMLDivElement>(null);
  const ledgerCategoryMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;

      if (!chartModeMenuRef.current?.contains(target)) {
        setIsChartModeMenuOpen(false);
      }

      if (!ledgerCategoryMenuRef.current?.contains(target)) {
        setIsLedgerCategoryMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsChartModeMenuOpen(false);
        setIsLedgerCategoryMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const availableLedgerFilters = ledgerFilters[ledgerCategory];

  useEffect(() => {
    if (!availableLedgerFilters.some((option) => option.value === ledgerFilter)) {
      setLedgerFilter(availableLedgerFilters[0]?.value ?? 'all');
    }
  }, [availableLedgerFilters, ledgerFilter]);

  const fromUtc = useMemo(() => dateStrToUtcIsoStart(dateRange.start), [dateRange.start]);
  const toUtc = useMemo(() => dateStrToUtcIsoNextDay(dateRange.end), [dateRange.end]);

  const overviewQuery = useQuery<FinanceOverviewResponse>({
    queryKey: ['financeOverview', fromUtc, toUtc],
    queryFn: () => getFinanceOverview({ fromUtc, toUtc }),
    enabled: isAdminTier,
    staleTime: 30_000,
  });

  const ledgerQuery = useQuery<AdminFinanceLedgerResponse>({
    queryKey: ['adminFinanceLedger', ledgerCategory, ledgerFilter, fromUtc, toUtc, ledgerPage],
    queryFn: () =>
      getAdminFinanceLedger({
        category: ledgerCategory,
        filter: ledgerFilter,
        fromUtc,
        toUtc,
        page: ledgerPage,
        pageSize: 12,
      }),
    enabled: isAdminTier,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
  });

  if (!isAdminTier) {
    return (
      <div className="admin-panel p-6">
        <h1 className="text-2xl font-bold">Finances</h1>
        <p className="mt-2 text-gray-600">Access denied. This page is only available to admin and super_admin.</p>
      </div>
    );
  }

  if (overviewQuery.isLoading) {
    return (
      <div className="admin-panel p-6">
        <h1 className="text-2xl font-bold">Finances</h1>
        <div className="mt-4 text-gray-600">Loading finance overview…</div>
      </div>
    );
  }

  if (overviewQuery.isError) {
    return (
      <div className="admin-panel p-6">
        <h1 className="text-2xl font-bold">Finances</h1>
        <div className="mt-4 text-red-600">Failed to load finance data.</div>
        <div className="mt-2 text-xs text-gray-600">{String((overviewQuery.error as Error)?.message ?? '')}</div>
      </div>
    );
  }

  const overview = overviewQuery.data!;
  const revenueMetric = getMetric(overview.headlineMetrics, 'total_revenue');
  const disbursementMetric = getMetric(overview.headlineMetrics, 'driver_disbursements');

  const chartModeLabel = chartModeOptions.find((option) => option.value === chartMode)?.label ?? 'Driver Earnings';
  const ledgerCategoryLabel = ledgerCategoryOptions.find((option) => option.value === ledgerCategory)?.label ?? 'Rides';
  const totalLedgerPages = Math.max(1, Math.ceil((ledgerQuery.data?.totalCount ?? 0) / 12));

  const trendSeries = overview.revenueVsDisbursements.map((point) => ({
    ...point,
    dayLabel: formatDayLabel(point.dayUtc),
    fullDayLabel: formatFullDayLabel(point.dayUtc),
  }));

  const pieState = useMemo(() => {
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
      const focusSlice = revenueView === 'all'
        ? null
        : overview.revenueTypes.slices.find((slice) => slice.key === revenueView) ?? null;

      return {
        title: revenueView === 'all' ? 'All ride fares' : `${focusSlice?.label ?? 'Revenue'} fares`,
        subtitle: revenueView === 'all'
          ? 'Fast, luxury, and corporate contributions in the selected window.'
          : `${focusSlice?.count ?? 0} rides in focus across the selected revenue slice.`,
        totalLabel: formatMoney(revenueView === 'all' ? overview.revenueTypes.totalRideFares : focusSlice?.value ?? 0),
        data: overview.revenueTypes.slices,
        activeKey: revenueView === 'all' ? null : revenueView,
        clickable: false,
      };
    }

    const discountSlices: FinanceBreakdownSlice[] = discountView === 'amount'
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
      title: discountView === 'amount' ? 'Discounted vs full-fare revenue' : 'Discounted vs full-fare ride count',
      subtitle: `Total discount value ${formatMoney(overview.discountsBreakdown.totalDiscountValue)}. Click the chart to switch views.`,
      totalLabel: discountView === 'amount' ? formatMoney(total) : `${total.toLocaleString()} rides`,
      data: discountSlices,
      activeKey: null as string | null,
      clickable: true,
    };
  }, [chartMode, discountView, overview, revenueView]);

  return (
    <div className="space-y-6">
      <div className="admin-panel p-5">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <h1 className="text-2xl sm:text-lg md:text-xl font-bold text-gray-900">Financial Oversight</h1>
            <p className="mt-1 text-xs text-gray-600">
              Unified revenue, disbursement, rider wallet, and driver payout visibility for the selected window.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:min-w-[420px]">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.22em] text-gray-500">Start Date</span>
              <input
                type="date"
                className="input"
                value={dateRange.start}
                onChange={(event) => {
                  setLedgerPage(1);
                  setDateRange((current) => ({ ...current, start: event.target.value }));
                }}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.22em] text-gray-500">End Date</span>
              <input
                type="date"
                className="input"
                value={dateRange.end}
                onChange={(event) => {
                  setLedgerPage(1);
                  setDateRange((current) => ({ ...current, end: event.target.value }));
                }}
              />
            </label>
            <div className="sm:col-span-2 text-xs text-gray-500">
              Window: {formatSelectedDateLabel(dateRange.start)} to {formatSelectedDateLabel(dateRange.end)}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {overview.headlineMetrics.map((metric) => (
          <FinanceHeadlineCard key={metric.key} metric={metric} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,0.95fr)]">
        <div className="admin-panel p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Revenue vs. Disbursements</h2>
              <p className="mt-1 text-xs text-gray-500">
                Compare completed ride revenue against posted driver disbursements and successful refunds.
              </p>
            </div>
            <div className="rounded-2xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
              Revenue {revenueMetric ? formatCompactMoney(revenueMetric.currentValue) : '0'} • Disbursed {disbursementMetric ? formatCompactMoney(disbursementMetric.currentValue) : '0'}
            </div>
          </div>

          <div className="mt-6 h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendSeries} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="financeRevenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2c9c8e" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#2c9c8e" stopOpacity={0.03} />
                  </linearGradient>
                  <linearGradient id="financeDisbursementFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ef4444" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#ef4444" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e5e7eb" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="dayLabel" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#6b7280' }} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: '#6b7280' }}
                  tickFormatter={(value: number) => `MK ${formatCompactMoney(value)}`}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) {
                      return null;
                    }

                    const revenueValue = Number(payload.find((entry) => entry.dataKey === 'revenue')?.value ?? 0);
                    const disbursementValue = Number(payload.find((entry) => entry.dataKey === 'disbursements')?.value ?? 0);

                    return (
                      <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.45)]">
                        <div className="text-xs font-semibold text-gray-900">{label}</div>
                        <div className="mt-2 space-y-1 text-xs text-gray-600">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#2c9c8e]">Revenue</span>
                            <span className="font-semibold text-gray-900">{formatMoney(revenueValue)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-[#ef4444]">Disbursements</span>
                            <span className="font-semibold text-gray-900">{formatMoney(disbursementValue)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#2c9c8e" strokeWidth={2.5} fill="url(#financeRevenueFill)" />
                <Area type="monotone" dataKey="disbursements" stroke="#ef4444" strokeWidth={2.5} fill="url(#financeDisbursementFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="admin-panel p-5">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Earnings Composition</h2>
                <p className="mt-1 text-xs text-gray-500">Toggle between driver earnings, tracked fare types, and discounts composition.</p>
              </div>
              <SelectorMenu
                menuRef={chartModeMenuRef}
                isOpen={isChartModeMenuOpen}
                selectedLabel={chartModeLabel}
                options={chartModeOptions}
                onToggle={() => setIsChartModeMenuOpen((current) => !current)}
                onSelect={(value) => {
                  setChartMode(value as FinanceChartMode);
                  setIsChartModeMenuOpen(false);
                }}
              />
            </div>

            {chartMode === 'revenueTypes' ? (
              <label className="block max-w-[220px]">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.22em] text-gray-500">Revenue View</span>
                <select
                  className="input"
                  value={revenueView}
                  onChange={(event) => setRevenueView(event.target.value as FinanceRevenueView)}
                >
                  <option value="all">All ride fares</option>
                  <option value="fast">Normal fares</option>
                  <option value="luxury">Luxury fares</option>
                  <option value="corporate">Corporate fares</option>
                </select>
              </label>
            ) : null}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-center">
            <div
              className={`relative h-[280px] ${pieState.clickable ? 'cursor-pointer' : ''}`}
              onClick={() => {
                if (chartMode === 'discountsBreakdown') {
                  setDiscountView((current) => (current === 'amount' ? 'count' : 'amount'));
                }
              }}
              role={pieState.clickable ? 'button' : undefined}
              tabIndex={pieState.clickable ? 0 : undefined}
              onKeyDown={(event) => {
                if (pieState.clickable && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault();
                  setDiscountView((current) => (current === 'amount' ? 'count' : 'amount'));
                }
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) {
                        return null;
                      }

                      const entry = payload[0]?.payload as FinanceBreakdownSlice | undefined;
                      if (!entry) {
                        return null;
                      }

                      return (
                        <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.45)]">
                          <div className="text-xs font-semibold text-gray-900">{entry.label}</div>
                          <div className="mt-2 text-xs text-gray-600">
                            <div className="flex items-center justify-between gap-4">
                              <span>Value</span>
                              <span className="font-semibold text-gray-900">
                                {chartMode === 'discountsBreakdown' && discountView === 'count'
                                  ? `${entry.value.toLocaleString()} rides`
                                  : formatMoney(entry.value)}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-4">
                              <span>Count</span>
                              <span className="font-semibold text-gray-900">{entry.count.toLocaleString()}</span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Pie
                    data={pieState.data}
                    dataKey="value"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={72}
                    outerRadius={108}
                    paddingAngle={4}
                    stroke="none"
                  >
                    {pieState.data.map((slice) => (
                      <Cell
                        key={slice.key}
                        fill={pieColors[slice.key] ?? '#94a3b8'}
                        fillOpacity={pieState.activeKey && pieState.activeKey !== slice.key ? 0.3 : 1}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <div className="text-[11px] uppercase tracking-[0.22em] text-gray-400">{chartModeLabel}</div>
                <div className="mt-2 max-w-[160px] text-lg font-semibold leading-tight text-gray-900">{pieState.title}</div>
                <div className="mt-3 text-sm font-semibold text-gray-700">{pieState.totalLabel}</div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">{pieState.title}</h3>
                <p className="mt-1 text-xs text-gray-500">{pieState.subtitle}</p>
              </div>
              <div className="space-y-3">
                {pieState.data.map((slice) => (
                  <div key={slice.key} className="flex items-start justify-between gap-3 rounded-2xl border border-gray-100 bg-gray-50 px-3 py-3">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 h-3.5 w-3.5 rounded-full" style={{ backgroundColor: pieColors[slice.key] ?? '#94a3b8' }} />
                      <div>
                        <div className="text-xs font-semibold text-gray-900">{slice.label}</div>
                        <div className="text-xs text-gray-500">{slice.count.toLocaleString()} records</div>
                      </div>
                    </div>
                    <div className="text-right text-xs font-semibold text-gray-900">
                      {chartMode === 'discountsBreakdown' && discountView === 'count'
                        ? `${slice.value.toLocaleString()} rides`
                        : formatMoney(slice.value)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="admin-table-shell">
        <div className="flex flex-col gap-4 border-b border-gray-200 p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Recent Financial Transactions</h2>
              <p className="mt-1 text-xs text-gray-500">
                Segment activity by rides, riders, or drivers, then filter within each stream.
              </p>
            </div>
            <SelectorMenu
              menuRef={ledgerCategoryMenuRef}
              isOpen={isLedgerCategoryMenuOpen}
              selectedLabel={ledgerCategoryLabel}
              options={ledgerCategoryOptions}
              onToggle={() => setIsLedgerCategoryMenuOpen((current) => !current)}
              onSelect={(value) => {
                setLedgerCategory(value as FinanceLedgerCategory);
                setLedgerFilter(ledgerFilters[value as FinanceLedgerCategory][0]?.value ?? 'all');
                setLedgerPage(1);
                setIsLedgerCategoryMenuOpen(false);
              }}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {availableLedgerFilters.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setLedgerFilter(option.value);
                  setLedgerPage(1);
                }}
                className={`px-3 py-2 text-xs font-medium ${ledgerFilter === option.value ? 'bg-gray-900 text-white' : 'border border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-900'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {ledgerQuery.isLoading ? (
          <div className="p-5 text-sm text-gray-600">Loading ledger entries…</div>
        ) : ledgerQuery.isError ? (
          <div className="p-5">
            <div className="text-sm text-red-600">Failed to load finance ledger.</div>
            <div className="mt-2 text-xs text-gray-600">{String((ledgerQuery.error as Error)?.message ?? '')}</div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-gray-700">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Date</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Subject</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Type</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Amount</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-[0.16em]">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(ledgerQuery.data?.items ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-12 text-center text-sm text-gray-500">
                        No financial activity found for this selection.
                      </td>
                    </tr>
                  ) : (
                    ledgerQuery.data?.items.map((item) => (
                      <tr key={item.id} className="border-t border-gray-100">
                        <td className="px-5 py-4 align-top text-xs text-gray-500">
                          <div>{new Date(item.createdAt).toLocaleDateString()}</div>
                          <div className="mt-1 text-[11px] text-gray-400">{new Date(item.createdAt).toLocaleTimeString()}</div>
                        </td>
                        <td className="px-5 py-4 align-top">
                          <div className="text-sm font-semibold text-gray-900">{item.subject}</div>
                          {item.detail ? <div className="mt-1 max-w-[340px] text-xs text-gray-500">{item.detail}</div> : null}
                          {item.reference ? <div className="mt-1 text-[11px] text-gray-400">Ref: {item.reference}</div> : null}
                        </td>
                        <td className="px-5 py-4 align-top">
                          <div className="text-sm font-medium text-gray-900">{item.type}</div>
                        </td>
                        <td className={`px-5 py-4 align-top text-sm font-semibold ${getLedgerAmountClasses(item)}`}>
                          {formatLedgerAmount(item)}
                        </td>
                        <td className="px-5 py-4 align-top">
                          <span className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold ${getStatusClasses(item.status)}`}>
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-gray-500">
                Showing {ledgerQuery.data?.items.length ? ((ledgerPage - 1) * 12) + 1 : 0}–{Math.min(ledgerPage * 12, ledgerQuery.data?.totalCount ?? 0)} of {ledgerQuery.data?.totalCount ?? 0}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={ledgerPage <= 1}
                  onClick={() => setLedgerPage((current) => Math.max(1, current - 1))}
                >
                  Prev
                </button>
                <span className="text-xs text-gray-500">Page {ledgerPage} of {totalLedgerPages}</span>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={ledgerPage >= totalLedgerPages}
                  onClick={() => setLedgerPage((current) => Math.min(totalLedgerPages, current + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}