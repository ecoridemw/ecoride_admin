import { useMemo, useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { getFinanceSummary, setPaymentProviderActive } from '../api';
import { useAuth } from '../context/AuthContext';
import type { FinanceSummaryResponse, PaymentMethodBreakdown, PaymentProviderAdmin } from '../types';
import { useNavigate } from 'react-router-dom';

function formatMoney(amount: number, currency = 'MWK') {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(0)}`;
  }
}

function formatMethod(row: PaymentMethodBreakdown) {
  if (row.method === 'mobile_money') return row.providerCode ? `Mobile Money (${row.providerCode})` : 'Mobile Money';
  if (row.method === 'cash') return 'Cash';
  if (row.method === 'corporate') return 'Corporate';
  return row.providerCode ? `${row.method} (${row.providerCode})` : row.method;
}

function KpiCard({ title, subtitle, value, hint }: { title: string; subtitle?: string; value: string; hint?: string }) {
  return (
    <div className="bg-white border border-gray-200 p-4">
      <div className="text-xs text-gray-500 uppercase tracking-wide">{title}</div>
      {subtitle ? <div className="text-xs text-gray-400 mt-1">{subtitle}</div> : null}
      <div className="text-2xl font-bold text-gray-900 mt-2">{value}</div>
      {hint ? <div className="text-xs text-gray-500 mt-1">{hint}</div> : null}
    </div>
  );
}

export default function FinancesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const isAdminTier = user?.role === 'admin' && (user?.adminRole === 'admin' || user?.adminRole === 'super_admin');

  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);

  const { fromUtc, toUtc } = useMemo(() => {
    const to = new Date();
    const from = new Date(to.getTime() - rangeDays * 24 * 60 * 60 * 1000);
    return {
      fromUtc: from.toISOString(),
      toUtc: to.toISOString(),
    };
  }, [rangeDays]);

  const queryClient = useQueryClient();

  const summaryQuery = useQuery<FinanceSummaryResponse>({
    queryKey: ['financeSummary', rangeDays],
    queryFn: () => getFinanceSummary({ fromUtc, toUtc }),
    enabled: isAdminTier,
    staleTime: 30_000,
  });

  const toggleProviderMutation = useMutation({
    mutationFn: ({ code, isActive }: { code: string; isActive: boolean }) => setPaymentProviderActive(code, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['financeSummary'] });
    },
  });

  if (!isAdminTier) {
    return (
      <div className="bg-white border border-gray-200 p-6">
        <h1 className="text-2xl font-bold">Finances</h1>
        <p className="mt-2 text-gray-600">Access denied. This page is only available to admin and super_admin.</p>
      </div>
    );
  }

  if (summaryQuery.isLoading) {
    return (
      <div className="bg-white border border-gray-200 p-6">
        <h1 className="text-2xl font-bold">Finances</h1>
        <div className="mt-4 text-gray-600">Loading finance summary…</div>
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <div className="bg-white border border-gray-200 p-6">
        <h1 className="text-2xl font-bold">Finances</h1>
        <div className="mt-4 text-red-600">Failed to load finance data.</div>
        <div className="mt-2 text-sm text-gray-600">{String((summaryQuery.error as Error)?.message ?? '')}</div>
      </div>
    );
  }

  const data = summaryQuery.data!;

  const cashRow = data.paymentsByMethod.find((p) => p.method === 'cash');
  const mobileTotal = data.paymentsByMethod
    .filter((p) => p.method === 'mobile_money')
    .reduce((sum, p) => sum + (p.amount || 0), 0);
  const corporateRow = data.paymentsByMethod.find((p) => p.method === 'corporate');

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Finances</h1>
          <div className="text-sm text-gray-600 mt-1">
            Window: {new Date(data.fromUtc).toLocaleString()} → {new Date(data.toUtc).toLocaleString()}
          </div>
        </div>

        <div className="flex gap-2">
          <button className="px-3 py-2 border bg-white border-gray-300" onClick={() => navigate('/finances/payments')}>
            Payments history
          </button>
          <button className="px-3 py-2 border bg-white border-gray-300" onClick={() => navigate('/finances/disbursements')}>
            Disbursements
          </button>
          <button
            className={`px-3 py-2 border ${rangeDays === 7 ? 'bg-black text-white border-black' : 'bg-white border-gray-300'}`}
            onClick={() => setRangeDays(7)}
          >
            Last 7d
          </button>
          <button
            className={`px-3 py-2 border ${rangeDays === 30 ? 'bg-black text-white border-black' : 'bg-white border-gray-300'}`}
            onClick={() => setRangeDays(30)}
          >
            Last 30d
          </button>
          <button
            className={`px-3 py-2 border ${rangeDays === 90 ? 'bg-black text-white border-black' : 'bg-white border-gray-300'}`}
            onClick={() => setRangeDays(90)}
          >
            Last 90d
          </button>
        </div>
      </div>

      {/* High-level receipts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <KpiCard
          title="Cash Received"
          subtitle="Completed cash rides"
          value={formatMoney(cashRow?.amount ?? 0, cashRow?.currency ?? 'MWK')}
          hint={`${cashRow?.count ?? 0} rides`}
        />
        <KpiCard
          title="Mobile Money Received"
          subtitle="Completed PayChangu payments"
          value={formatMoney(mobileTotal, 'MWK')}
          hint={`${data.paymentsByMethod.filter((p) => p.method === 'mobile_money').reduce((c, p) => c + p.count, 0)} payments`}
        />
        <KpiCard
          title="Corporate Spending"
          subtitle="Completed corporate rides"
          value={formatMoney(corporateRow?.amount ?? 0, corporateRow?.currency ?? 'MWK')}
          hint={`${corporateRow?.count ?? 0} rides`}
        />
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 p-4">
          <div className="text-sm font-semibold">Fleet earnings</div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <KpiCard title="Total Fare" value={formatMoney(data.fleetEarnings.totalFare)} hint={`${data.fleetEarnings.rideCount} rides`} />
            <KpiCard title="Driver Earnings" value={formatMoney(data.fleetEarnings.driverEarnings)} hint="Net for drivers (stored)" />
            <KpiCard title="Promo Discounts" value={formatMoney(data.fleetEarnings.promoDiscounts)} />
            <KpiCard title="Referral Used" value={formatMoney(data.fleetEarnings.referralBalanceUsed)} />
          </div>
        </div>

        <div className="bg-white border border-gray-200 p-4">
          <div className="text-sm font-semibold">Pure driver earnings (no fleet)</div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <KpiCard title="Total Fare" value={formatMoney(data.pureDriverEarnings.totalFare)} hint={`${data.pureDriverEarnings.rideCount} rides`} />
            <KpiCard title="Driver Earnings" value={formatMoney(data.pureDriverEarnings.driverEarnings)} hint="Net for drivers (stored)" />
            <KpiCard title="Promo Discounts" value={formatMoney(data.pureDriverEarnings.promoDiscounts)} />
            <KpiCard title="Referral Used" value={formatMoney(data.pureDriverEarnings.referralBalanceUsed)} />
          </div>
        </div>

        <div className="bg-white border border-gray-200 p-4">
          <div className="text-sm font-semibold">Corporate spending</div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <KpiCard title="Total Fare" value={formatMoney(data.corporateSpending.totalFare)} hint={`${data.corporateSpending.rideCount} rides`} />
            <KpiCard title="Driver Earnings" value={formatMoney(data.corporateSpending.driverEarnings)} hint="Paid later / settlement" />
            <KpiCard title="Promo Discounts" value={formatMoney(data.corporateSpending.promoDiscounts)} />
            <KpiCard title="Referral Used" value={formatMoney(data.corporateSpending.referralBalanceUsed)} />
          </div>
        </div>

        <div className="bg-white border border-gray-200 p-4">
          <div className="text-sm font-semibold">Promos, discounts & referrals</div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <KpiCard title="Promo Discounts" value={formatMoney(data.promosDiscountsReferrals.promoDiscounts)} hint={`${data.promosDiscountsReferrals.ridesWithPromo} rides`} />
            <KpiCard title="Referral Balance Used" value={formatMoney(data.promosDiscountsReferrals.referralBalanceUsed)} hint={`${data.promosDiscountsReferrals.ridesWithReferralBalance} rides`} />
            <KpiCard title="Other Discounts" value={formatMoney(data.promosDiscountsReferrals.otherDiscounts)} hint="Ride.Discounts" />
            <KpiCard title="Referral Rewards" value={formatMoney(data.promosDiscountsReferrals.referralRewardsTotal)} hint={`${data.promosDiscountsReferrals.referralEventsCompleted} completed`} />
          </div>
        </div>
      </div>

      {/* Payments table */}
      <div className="bg-white border border-gray-200">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <div className="font-semibold">Payments received by method</div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-gray-700">
              <tr>
                <th className="text-left font-medium px-4 py-3">Method</th>
                <th className="text-left font-medium px-4 py-3">Count</th>
                <th className="text-left font-medium px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody>
              {data.paymentsByMethod.map((row) => (
                <tr key={`${row.method}-${row.providerCode ?? 'none'}`} className="border-t border-gray-100">
                  <td className="px-4 py-3">{formatMethod(row)}</td>
                  <td className="px-4 py-3">{row.count}</td>
                  <td className="px-4 py-3 font-semibold">{formatMoney(row.amount, row.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Provider toggles */}
      <div className="bg-white border border-gray-200">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <div className="font-semibold">Mobile money providers</div>
          {toggleProviderMutation.isPending ? <div className="text-xs text-gray-500">Updating…</div> : null}
        </div>
        <div className="divide-y divide-gray-100">
          {data.mobileMoneyProviders.map((provider: PaymentProviderAdmin) => (
            <div key={provider.code} className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="font-medium text-gray-900 truncate">{provider.name}</div>
                <div className="text-xs text-gray-500">code: {provider.code} • prefix: {provider.phonePrefix}</div>
              </div>
              <label className="flex items-center gap-2">
                <span className={`text-xs ${provider.isActive ? 'text-green-700' : 'text-gray-500'}`}>{provider.isActive ? 'Active' : 'Inactive'}</span>
                <input
                  type="checkbox"
                  checked={provider.isActive}
                  onChange={(e) => toggleProviderMutation.mutate({ code: provider.code, isActive: e.target.checked })}
                  aria-label={`Toggle ${provider.name} active`}
                />
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
