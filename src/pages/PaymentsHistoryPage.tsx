import { useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { accreditAdminPayment, getAdminPayments, verifyAdminPayments } from '../api';
import type { AdminPaymentListItem, AdminPaymentsListResponse } from '../types';

function formatMoney(amount: number, currency = 'MWK') {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(0)}`;
  }
}

function dateStrToUtcIsoStart(dateStr: string | null): string | undefined {
  if (!dateStr) return undefined;
  const [y, m, d] = dateStr.split('-').map((p) => Number(p));
  if (!y || !m || !d) return undefined;
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0)).toISOString();
}

function dateStrToUtcIsoNextDay(dateStr: string | null): string | undefined {
  if (!dateStr) return undefined;
  const [y, m, d] = dateStr.split('-').map((p) => Number(p));
  if (!y || !m || !d) return undefined;
  return new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0)).toISOString();
}

function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const cls =
    normalized === 'completed' || normalized === 'successful' || normalized === 'success'
      ? 'bg-green-50 text-green-700 border-green-200'
      : normalized === 'failed'
        ? 'bg-red-50 text-red-700 border-red-200'
        : normalized === 'processing' || normalized === 'pending' || normalized === 'in_progress'
          ? 'bg-yellow-50 text-yellow-700 border-yellow-200'
          : 'bg-gray-50 text-gray-700 border-gray-200';

  return <span className={`inline-flex items-center px-2 py-0.5 border text-xs ${cls}`}>{status}</span>;
}

export default function PaymentsHistoryPage() {
  const queryClient = useQueryClient();

  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);
  const [status, setStatus] = useState<'all' | 'successful' | 'failed' | 'in_progress'>('all');
  const [intent, setIntent] = useState<'all' | 'topup' | 'ride_payment' | 'other'>('all');

  const [page, setPage] = useState(1);
  const pageSize = 50;

  const fromUtc = useMemo(() => dateStrToUtcIsoStart(fromDate), [fromDate]);
  const toUtc = useMemo(() => dateStrToUtcIsoNextDay(toDate), [toDate]);

  const paymentsQuery = useQuery<AdminPaymentsListResponse>({
    queryKey: ['adminPayments', { fromUtc, toUtc, status, intent, page }],
    queryFn: () =>
      getAdminPayments({
        fromUtc,
        toUtc,
        status,
        intent,
        page,
        pageSize,
      }),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const verifyMutation = useMutation({
    mutationFn: (paymentIds: string[]) => verifyAdminPayments({ paymentIds }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminPayments'] });
    },
  });

  const accreditMutation = useMutation({
    mutationFn: (paymentId: string) => accreditAdminPayment(paymentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminPayments'] });
    },
  });

  const items: AdminPaymentListItem[] = paymentsQuery.data?.items ?? [];
  const totalCount = paymentsQuery.data?.totalCount ?? 0;
  const maxPage = Math.max(1, Math.ceil(totalCount / pageSize));

  const allOnPageSelected = items.length > 0 && items.every((p) => selectedIds.has(p.paymentId));

  function toggleSelectAllOnPage() {
    const next = new Set(selectedIds);
    if (allOnPageSelected) {
      items.forEach((p) => next.delete(p.paymentId));
    } else {
      items.forEach((p) => next.add(p.paymentId));
    }
    setSelectedIds(next);
  }

  function toggleSelectOne(id: string) {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  }

  async function verifySelected() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    await verifyMutation.mutateAsync(ids);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Payments History</h1>
          <div className="text-sm text-gray-600 mt-1">Verify mismatched payments and accredit verified top-ups.</div>
        </div>

        <div className="flex gap-2">
          <button
            className="px-3 py-2 border bg-white border-gray-300 disabled:opacity-50"
            onClick={verifySelected}
            disabled={verifyMutation.isPending || selectedIds.size === 0}
          >
            {verifyMutation.isPending ? 'Verifying…' : `Verify selected (${selectedIds.size})`}
          </button>
        </div>
      </div>

      <div className="bg-white border border-gray-200 p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wide">From</div>
            <input
              type="date"
              className="mt-1 w-full border border-gray-300 px-3 py-2"
              value={fromDate ?? ''}
              onChange={(e) => {
                setPage(1);
                setFromDate(e.target.value || null);
              }}
            />
          </div>
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wide">To</div>
            <input
              type="date"
              className="mt-1 w-full border border-gray-300 px-3 py-2"
              value={toDate ?? ''}
              onChange={(e) => {
                setPage(1);
                setToDate(e.target.value || null);
              }}
            />
          </div>
          <div className="md:col-span-2">
            <div className="text-xs text-gray-500 uppercase tracking-wide">Status</div>
            <div className="mt-1 flex flex-wrap gap-2">
              {(['all', 'successful', 'failed', 'in_progress'] as const).map((s) => (
                <button
                  key={s}
                  className={`px-3 py-2 border ${status === s ? 'bg-black text-white border-black' : 'bg-white border-gray-300'}`}
                  onClick={() => {
                    setPage(1);
                    setStatus(s);
                  }}
                >
                  {s === 'all' ? 'All' : s === 'in_progress' ? 'In progress' : s.charAt(0).toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="text-xs text-gray-500 uppercase tracking-wide">Intent</div>
          <div className="mt-1 flex flex-wrap gap-2">
            {(['all', 'topup', 'ride_payment', 'other'] as const).map((i) => (
              <button
                key={i}
                className={`px-3 py-2 border ${intent === i ? 'bg-black text-white border-black' : 'bg-white border-gray-300'}`}
                onClick={() => {
                  setPage(1);
                  setIntent(i);
                }}
              >
                {i === 'all' ? 'All' : i === 'ride_payment' ? 'Ride payment' : i.charAt(0).toUpperCase() + i.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-gray-200">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between gap-4 flex-wrap">
          <div className="text-sm text-gray-700">
            Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, totalCount)} of {totalCount}
          </div>
          <div className="flex items-center gap-2">
            <button
              className="px-3 py-2 border bg-white border-gray-300 disabled:opacity-50"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </button>
            <div className="text-sm text-gray-700">Page {page} / {maxPage}</div>
            <button
              className="px-3 py-2 border bg-white border-gray-300 disabled:opacity-50"
              disabled={page >= maxPage}
              onClick={() => setPage((p) => Math.min(maxPage, p + 1))}
            >
              Next
            </button>
          </div>
        </div>

        {paymentsQuery.isLoading ? (
          <div className="p-4 text-gray-600">Loading payments…</div>
        ) : paymentsQuery.isError ? (
          <div className="p-4">
            <div className="text-red-600">Failed to load payments.</div>
            <div className="mt-2 text-sm text-gray-600">{String((paymentsQuery.error as Error)?.message ?? '')}</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-gray-700">
                <tr>
                  <th className="text-left font-medium px-4 py-3 w-10">
                    <input type="checkbox" checked={allOnPageSelected} onChange={toggleSelectAllOnPage} />
                  </th>
                  <th className="text-left font-medium px-4 py-3">Created</th>
                  <th className="text-left font-medium px-4 py-3">User</th>
                  <th className="text-left font-medium px-4 py-3">Intent</th>
                  <th className="text-left font-medium px-4 py-3">Provider</th>
                  <th className="text-left font-medium px-4 py-3">Amount</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-left font-medium px-4 py-3">Accredited</th>
                  <th className="text-left font-medium px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-6 text-gray-600">
                      No payments found for these filters.
                    </td>
                  </tr>
                ) : (
                  items.map((p) => (
                    <tr key={p.paymentId} className="border-t border-gray-100">
                      <td className="px-4 py-3">
                        <input type="checkbox" checked={selectedIds.has(p.paymentId)} onChange={() => toggleSelectOne(p.paymentId)} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{new Date(p.createdAt).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900">{p.userName || p.userEmail || p.userPhone}</div>
                        <div className="text-xs text-gray-500">{p.userEmail || p.userPhone}</div>
                      </td>
                      <td className="px-4 py-3">{p.intent}</td>
                      <td className="px-4 py-3">{p.providerCode ?? '-'}</td>
                      <td className="px-4 py-3 font-semibold">{formatMoney(p.amount, p.currency)}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <StatusPill status={p.status} />
                          {p.statusMessage ? <div className="text-xs text-gray-500 max-w-[340px] truncate" title={p.statusMessage}>{p.statusMessage}</div> : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">{p.isWalletAccredited ? 'Yes' : 'No'}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            className="px-3 py-2 border bg-white border-gray-300 disabled:opacity-50"
                            disabled={!p.canVerify || verifyMutation.isPending}
                            onClick={() => verifyMutation.mutate([p.paymentId])}
                            title={p.canVerify ? 'Verify with provider' : 'Verification not available'}
                          >
                            Verify
                          </button>
                          <button
                            className="px-3 py-2 border bg-black text-white border-black disabled:opacity-50"
                            disabled={!p.canAccredit || accreditMutation.isPending}
                            onClick={() => accreditMutation.mutate(p.paymentId)}
                            title={p.canAccredit ? 'Accredit top-up to wallet' : 'Not eligible for accreditation'}
                          >
                            Accredit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
