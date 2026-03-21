import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  getAdminBankDisbursementBreakdown,
  getAdminDisbursements,
  getMalawiBanks,
} from '../api';
import type {
  AdminBankDisbursementBreakdownResponse,
  AdminDisbursementsListResponse,
  BankDto,
} from '../types';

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

export default function DisbursementsPage() {
  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);
  const [status, setStatus] = useState<'all' | 'successful' | 'failed' | 'in_progress'>('all');
  const [methodType, setMethodType] = useState<'all' | 'bank' | 'mobile_money'>('all');
  const [providerCode, setProviderCode] = useState<string>('all');

  const [page, setPage] = useState(1);
  const pageSize = 50;

  const fromUtc = useMemo(() => dateStrToUtcIsoStart(fromDate), [fromDate]);
  const toUtc = useMemo(() => dateStrToUtcIsoNextDay(toDate), [toDate]);

  const banksQuery = useQuery<BankDto[]>({
    queryKey: ['malawiBanks'],
    queryFn: () => getMalawiBanks(),
    staleTime: 60 * 60 * 1000,
  });

  const disbursementsQuery = useQuery<AdminDisbursementsListResponse>({
    queryKey: ['adminDisbursements', { fromUtc, toUtc, status, methodType, providerCode, page }],
    queryFn: () =>
      getAdminDisbursements({
        fromUtc,
        toUtc,
        status,
        methodType: methodType === 'all' ? undefined : methodType,
        providerCode: providerCode === 'all' ? undefined : providerCode,
        page,
        pageSize,
      }),
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });

  const bankBreakdownQuery = useQuery<AdminBankDisbursementBreakdownResponse>({
    queryKey: ['adminBankBreakdown', { fromUtc, toUtc, status }],
    queryFn: () => getAdminBankDisbursementBreakdown({ fromUtc, toUtc, status }),
    staleTime: 30_000,
  });

  const items = disbursementsQuery.data?.items ?? [];
  const totalCount = disbursementsQuery.data?.totalCount ?? 0;
  const maxPage = Math.max(1, Math.ceil(totalCount / pageSize));

  const banks = banksQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Disbursements</h1>
        <div className="text-sm text-gray-600 mt-1">Payouts and ride refunds with date/status filtering.</div>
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

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <div className="text-xs text-gray-500 uppercase tracking-wide">Method</div>
            <div className="mt-1 flex flex-wrap gap-2">
              {(['all', 'bank', 'mobile_money'] as const).map((m) => (
                <button
                  key={m}
                  className={`px-3 py-2 border ${methodType === m ? 'bg-black text-white border-black' : 'bg-white border-gray-300'}`}
                  onClick={() => {
                    setPage(1);
                    setMethodType(m);
                    setProviderCode('all');
                  }}
                >
                  {m === 'all' ? 'All' : m === 'mobile_money' ? 'Mobile money' : 'Bank'}
                </button>
              ))}
            </div>
          </div>
          <div className="md:col-span-2">
            <div className="text-xs text-gray-500 uppercase tracking-wide">Bank (optional)</div>
            <select
              className="mt-1 w-full border border-gray-300 px-3 py-2"
              value={providerCode}
              onChange={(e) => {
                setPage(1);
                setProviderCode(e.target.value);
              }}
              disabled={methodType !== 'bank'}
            >
              <option value="all">All banks</option>
              {banks.map((b) => (
                <option key={b.uuid} value={b.uuid}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white border border-gray-200">
        <div className="p-4 border-b border-gray-200">
          <div className="font-semibold">Bank breakdown</div>
          <div className="text-sm text-gray-600 mt-1">Successful bank payouts grouped by bank.</div>
        </div>
        {bankBreakdownQuery.isLoading ? (
          <div className="p-4 text-gray-600">Loading breakdown…</div>
        ) : bankBreakdownQuery.isError ? (
          <div className="p-4 text-red-600">Failed to load breakdown.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-gray-700">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Bank</th>
                  <th className="text-left font-medium px-4 py-3">Count</th>
                  <th className="text-left font-medium px-4 py-3">Total</th>
                </tr>
              </thead>
              <tbody>
                {(bankBreakdownQuery.data?.items ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-gray-600">
                      No bank payouts found for this window.
                    </td>
                  </tr>
                ) : (
                  bankBreakdownQuery.data!.items.map((row) => (
                    <tr key={row.bankUuid} className="border-t border-gray-100">
                      <td className="px-4 py-3">{row.bankName ?? row.bankUuid}</td>
                      <td className="px-4 py-3">{row.count}</td>
                      <td className="px-4 py-3 font-semibold">{formatMoney(row.totalAmount, 'MWK')}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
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

        {disbursementsQuery.isLoading ? (
          <div className="p-4 text-gray-600">Loading disbursements…</div>
        ) : disbursementsQuery.isError ? (
          <div className="p-4">
            <div className="text-red-600">Failed to load disbursements.</div>
            <div className="mt-2 text-sm text-gray-600">{String((disbursementsQuery.error as Error)?.message ?? '')}</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-gray-700">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Created</th>
                  <th className="text-left font-medium px-4 py-3">Kind</th>
                  <th className="text-left font-medium px-4 py-3">User</th>
                  <th className="text-left font-medium px-4 py-3">Method</th>
                  <th className="text-left font-medium px-4 py-3">Provider</th>
                  <th className="text-left font-medium px-4 py-3">Amount</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-left font-medium px-4 py-3">Ref</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-gray-600">
                      No disbursements found for these filters.
                    </td>
                  </tr>
                ) : (
                  items.map((d) => (
                    <tr key={d.id} className="border-t border-gray-100">
                      <td className="px-4 py-3 whitespace-nowrap">{new Date(d.createdAt).toLocaleString()}</td>
                      <td className="px-4 py-3">{d.kind}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900">{d.userName || d.userEmail || d.userPhone || '-'}</div>
                        <div className="text-xs text-gray-500">{d.userEmail || d.userPhone || ''}</div>
                      </td>
                      <td className="px-4 py-3">{d.methodType}</td>
                      <td className="px-4 py-3">{d.providerName || d.providerCode || '-'}</td>
                      <td className="px-4 py-3 font-semibold">{formatMoney(d.amount, d.currency)}</td>
                      <td className="px-4 py-3">{d.status}</td>
                      <td className="px-4 py-3">{d.reference || '-'}</td>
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
