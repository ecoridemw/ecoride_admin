import { InputControl } from '../../components/form-controls';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getAdminTransactions } from '../../api';
import {
  DataCard,
  PageHeader,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  toTitleCase,
} from '../../components';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { formatDate, formatMoney } from '../../utils/formatters';
import { EcorideSearchIcon } from '@/icons-barrel';

const intentOptions = [
  { value: 'all', label: 'All Intents' },
  { value: 'ride_fare', label: 'Ride Fare' },
  { value: 'wallet_topup', label: 'Wallet Topup' },
  { value: 'wallet_refund', label: 'Wallet Refund' },
  { value: 'ride_refund', label: 'Ride Refund' },
  { value: 'wallet_withdrawal', label: 'Wallet Withdrawal' },
  { value: 'driver_settlement', label: 'Driver Settlement' },
  { value: 'driver_registration_fee', label: 'Driver Registration Fee' },
];

const statusOptions = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'completed', label: 'Completed' },
  { value: 'succeeded', label: 'Succeeded' },
  { value: 'failed', label: 'Failed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'unknown', label: 'Unknown' },
];

const transactionSortOptions = [
  { value: 'newest', label: 'Newest (Time)' },
  { value: 'oldest', label: 'Oldest (Time)' },
  { value: 'amount_desc', label: 'Highest Amount' },
  { value: 'amount_asc', label: 'Lowest Amount' },
];

function getTransactionStatusBadge(status: string) {
  const norm = status.toLowerCase();
  if (norm === 'completed' || norm === 'succeeded') return 'badge badge-green';
  if (norm === 'failed' || norm === 'cancelled') return 'badge badge-red';
  if (norm === 'pending' || norm === 'processing') return 'badge badge-yellow';
  return 'badge badge-gray';
}

export default function AllTransactionsPage() {
  const [intent, setIntent] = useState('all');
  const [status, setStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sort, setSort] = useState({ key: 'occurred_at', direction: 'descending' as 'ascending' | 'descending' });
  const sortBy =
    sort.key === 'amount'
      ? sort.direction === 'ascending'
        ? 'amount_asc'
        : 'amount_desc'
      : sort.direction === 'ascending'
        ? 'oldest'
        : 'newest';
  const [page, setPage] = useState(1);

  const intentMenu = useDropdownMenu();
  const statusMenu = useDropdownMenu();
  const sortMenu = useDropdownMenu();

  const query = useQuery({
    queryKey: ['admin', 'finances', 'all-transactions', intent, status, page, searchQuery, sort],
    queryFn: () =>
      getAdminTransactions({
        intent,
        status,
        page,
        pageSize: 50,
        search: searchQuery,
        sortBy: sort.key,
        sortOrder: sort.direction === 'ascending' ? 'asc' : 'desc',
      }),
  });

  const displayedItems = query.data?.items ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="All Transactions"
        subtitle="Every financial intent and money movement, whether or not a ride was completed."
        right={
          <Link className="btn btn-secondary text-xs" to="/finances">
            Finance overview
          </Link>
        }
      />

      <DataCard>
        {/* Search, Filter, and Sort Controls */}
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={(e) => e.preventDefault()} className="relative flex-1">
            <InputControl
              type="text"
              placeholder="Search by customer, intent, phone, provider, reference..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="input w-full text-xs"
              style={{ paddingLeft: '2.6rem' }}
            />
            <EcorideSearchIcon
              sx={{ fontSize: 16 }}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            />
          </form>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SelectorMenu
              menuRef={intentMenu.menuRef}
              isOpen={intentMenu.isOpen}
              selectedLabel={intentOptions.find((o) => o.value === intent)?.label ?? 'All Intents'}
              options={intentOptions}
              onToggle={intentMenu.toggleMenu}
              onSelect={(val) => {
                setIntent(val);
                setPage(1);
                intentMenu.closeMenu();
              }}
              wrapperClassName="w-full sm:w-44"
            />

            <SelectorMenu
              menuRef={statusMenu.menuRef}
              isOpen={statusMenu.isOpen}
              selectedLabel={statusOptions.find((o) => o.value === status)?.label ?? 'All Statuses'}
              options={statusOptions}
              onToggle={statusMenu.toggleMenu}
              onSelect={(val) => {
                setStatus(val);
                setPage(1);
                statusMenu.closeMenu();
              }}
              wrapperClassName="w-full sm:w-40"
            />

            <SelectorMenu
              menuRef={sortMenu.menuRef}
              isOpen={sortMenu.isOpen}
              selectedLabel={transactionSortOptions.find((o) => o.value === sortBy)?.label ?? 'Newest (Time)'}
              options={transactionSortOptions}
              onToggle={sortMenu.toggleMenu}
              onSelect={(val) => {
                setSort({
                  key: val.startsWith('amount') ? 'amount' : 'occurred_at',
                  direction: val === 'oldest' || val === 'amount_asc' ? 'ascending' : 'descending',
                });
                setPage(1);
                sortMenu.closeMenu();
              }}
              wrapperClassName="w-full sm:w-44"
            />
          </div>
        </div>

        {query.isLoading ? (
          <p className="p-8 text-center text-xs text-muted-foreground">Loading transactions…</p>
        ) : query.error ? (
          <p className="p-6 text-xs text-red-600">{(query.error as Error).message}</p>
        ) : displayedItems.length === 0 ? (
          <p className="p-8 text-center text-xs text-muted-foreground">No transactions found matching filters.</p>
        ) : (
          <TableSurface id="table-all-transactions">
            <StandardTable
              sortMode="server"
              sort={sort}
              onSortChange={(next) => {
                setSort(next);
                setPage(1);
              }}
              className="w-full min-w-[1180px] text-xs"
            >
              <StandardTableHead>
                <tr>
                  <StandardHeadCell sortKey="occurred_at">Time</StandardHeadCell>
                  <StandardHeadCell sortKey="intent">Intent</StandardHeadCell>
                  <StandardHeadCell sortKey="customer">Customer</StandardHeadCell>
                  <StandardHeadCell sortKey="amount" className="w-[144px]">
                    Amount
                  </StandardHeadCell>
                  <StandardHeadCell sortKey="status" className="w-[132px]">
                    Status
                  </StandardHeadCell>
                  <StandardHeadCell sortKey="fulfilment" className="w-[144px]">
                    Fulfilment
                  </StandardHeadCell>
                  <StandardHeadCell sortKey="provider" className="w-[332px]">
                    Provider & Reference
                  </StandardHeadCell>
                  <StandardHeadCell sortKey="case" className="w-[112px]">
                    Case
                  </StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {displayedItems.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/40 align-top">
                    <td
                      data-sort-type="date"
                      data-sort-value={item.occurredAt ?? ''}
                      className="px-4 py-2 text-xs font-mono"
                    >
                      {formatDate(item.occurredAt)}
                    </td>
                    <td className="px-4 py-2">
                      <div className="capitalize text-foreground">{item.intent.split('_').join(' ')}</div>
                      <div className="text-xs text-muted-foreground">
                        {toTitleCase(item.direction)} · {toTitleCase(item.sourceType.split('_').join(' '))}
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <div className="font-semibold text-foreground">
                        {item.userName || item.userEmail || 'Unknown'}
                      </div>
                      <div className="text-xs text-muted-foreground">{item.maskedPhone}</div>
                    </td>
                    <td className="px-4 py-2 font-semibold text-foreground">
                      {formatMoney(item.amount, item.currency)}
                      {item.feeAmount != null ? (
                        <div className="text-xs font-normal text-muted-foreground">
                          Fee {formatMoney(item.feeAmount, item.currency)}
                          {/* · net {formatMoney(item.netAmount ?? 0, item.currency)} */}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-2">
                      <span className={getTransactionStatusBadge(item.status)}>
                        {toTitleCase(item.status.split('_').join(' '))}
                      </span>
                    </td>
                    <td className="px-4 py-2 capitalize text-muted-foreground">
                      {item.fulfilmentStatus.split('_').join(' ')}
                    </td>
                    <td className="px-4 py-2 text-xs">
                      <div className="font-semibold text-foreground">{item.providerCode || '—'}</div>
                      <div className="max-w-[332px] truncate text-muted-foreground" title={item.reference ?? undefined}>
                        {item.reference || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {item.criticalityCaseId ? (
                        <Link
                          className="text-primary underline hover:text-primary-700"
                          to={`/criticality?case=${item.criticalityCaseId}`}
                        >
                          Open case
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </StandardTable>
          </TableSurface>
        )}

        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground border-t border-border pt-3">
          <span>
            Showing {displayedItems.length} of {query.data?.totalCount ?? 0} records
          </span>
          <div className="flex gap-2">
            <button className="btn btn-secondary text-xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <button
              className="btn btn-secondary text-xs"
              disabled={(query.data?.items.length ?? 0) < 50}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </DataCard>
    </div>
  );
}
