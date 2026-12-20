import {
  compareFilterValues,
  filterCombinations,
  unionPage,
} from '../../utils/filter-union';
import { useQuery } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { hasAnyAdminTier } from '../../utils/admin-access';
import {
  PaymentInvestigationPanel,
  type PaymentInvestigationSelection,
} from '../../components/payment-investigation-panel';
import { getAdminTransactions, getAdminPayoutGroup } from '../../api';
import type { AdminTransaction, AdminWalletSearchItem } from '../../types';
import {
  AdminPeriodSelector,
  useAdminPeriod,
  DataCard,
  DataCardHeader,
  DataPagination,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  ResponsiveDataSurface,
  RowActionsMenu,
  PageHeader,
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
  WalletAuditDrawer,
  toTitleCase,
} from '../../components';
import { LINK_STYLE_1 } from '../../components/shared-classes-2';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { formatDate, formatMoney } from '../../utils/formatters';

const intentOptions = [
  { value: 'all', label: 'All Intents' },
  { value: 'ride_fare', label: 'Ride Fare' },
  {
    value: 'wallet_activity',
    label: 'All Wallet Transactions',
  },
  {
    value: 'wallet_ride_payment',
    label: 'Wallet Ride Payment',
  },
  {
    value: 'wallet_p2p_transfer',
    label: 'Wallet P2P Transfer',
  },
  {
    value: 'driver_payout',
    label: 'Driver Payout Batches',
  },
  { value: 'platform_funding', label: 'Platform Funding' },
  {
    value: 'driver_registration_refund',
    label: 'Registration Refund',
  },
  {
    value: 'admin_allocation_credit',
    label: 'Admin Wallet Credit',
  },
  {
    value: 'special_reward_credit',
    label: 'Special Reward Credit',
  },
  {
    value: 'admin_credit_deallocation',
    label: 'Credit Deallocation',
  },
  { value: 'referral_credit', label: 'Referral Credit' },
  { value: 'wallet_topup', label: 'Wallet Topup' },
  { value: 'wallet_refund', label: 'Wallet Refund' },
  { value: 'ride_refund', label: 'Ride Refund' },
  {
    value: 'wallet_withdrawal',
    label: 'Wallet Withdrawal',
  },
  {
    value: 'driver_settlement',
    label: 'Driver Settlement',
  },
  {
    value: 'driver_registration_fee',
    label: 'Driver Registration Fee',
  },
];

const inherentValueOptions = [
  { value: 'non_zero', label: 'Non Zero' },
  { value: 'all', label: 'All Value' },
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
  { value: 'reserved', label: 'Reserved' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'requested', label: 'Requested' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'reversed', label: 'Reversed' },
  { value: 'requires_review', label: 'Requires Review' },
  {
    value: 'partially_completed',
    label: 'Partially Completed',
  },
  {
    value: 'verification_timeout',
    label: 'Verification Timeout',
  },
  { value: 'created', label: 'Created' },
];

const transactionSortOptions = [
  { value: 'newest', label: 'Newest (Time)' },
  { value: 'oldest', label: 'Oldest (Time)' },
  { value: 'amount_desc', label: 'Highest Amount' },
  { value: 'amount_asc', label: 'Lowest Amount' },
];

export default function AllTransactionsPage() {
  const [contextParams] = useSearchParams();
  const contextRideId = contextParams.get('rideId') || undefined;
  const contextPaymentId = contextParams.get('paymentId') || undefined;
  const { user } = useAuth();
  const hasPlatformAdminAccess = hasAnyAdminTier(user, [
    'admin',
    'super_admin',
  ]);
  const [paymentInvestigation, setPaymentInvestigation] =
    useState<PaymentInvestigationSelection | null>(null);
  const [selectedWallet, setSelectedWallet] = useState<
    Pick<AdminWalletSearchItem, 'userId' | 'name' | 'email' | 'phone'> | null
  >(null);
  const [inherentValue, setInherentValue] = useState(['non_zero']);
  const [intent, setIntent] = useState<string[]>([]);
  const [status, setStatus] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sort, setSort] = useState({
    key: 'occurred_at',
    direction: 'descending' as 'ascending' | 'descending',
  });
  const sortBy =
    sort.key === 'amount'
      ? sort.direction === 'ascending'
        ? 'amount_asc'
        : 'amount_desc'
      : sort.direction === 'ascending'
        ? 'oldest'
        : 'newest';
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { period, setPeriod, bounds } = useAdminPeriod({
    preset: contextRideId || contextPaymentId ? 'all' : 'month',
    from: '',
    to: '',
  });
  const { fromUtc, toUtc } = bounds;

  const inherentValueMenu = useDropdownMenu();
  const intentMenu = useDropdownMenu();
  const statusMenu = useDropdownMenu();
  const sortMenu = useDropdownMenu();

  const query = useQuery({
    queryKey: [
      'admin',
      'finances',
      'all-transactions',
      contextRideId,
      contextPaymentId,
      inherentValue,
      intent,
      status,
      page,
      searchQuery,
      sort,
      fromUtc,
      toUtc,
    ],
    queryFn: ({ signal }) =>
      unionPage({
        filters: filterCombinations({ inherentValue, intent, status }),
        page,
        pageSize: 50,
        signal,
        overlapping: intent.length > 1 && intent.includes('wallet_activity'),
        fetchPage: (filter, page, pageSize) =>
          getAdminTransactions(
            {
              rideId: contextRideId,
              paymentId: contextPaymentId,
              fromUtc,
              toUtc,
              inherentValue: filter.inherentValue ?? 'all',
              intent: filter.intent ?? 'all',
              status: filter.status ?? 'all',
              page,
              pageSize,
              search: searchQuery,
              sortBy: sort.key,
              sortOrder: sort.direction === 'ascending' ? 'asc' : 'desc',
            },
            signal,
          ),
        items: (response) => response.items,
        total: (response) => response.totalCount,
        id: (row) => row.sourceType + ':' + row.id,
        compare: (a, b) => {
          const value = (row: typeof a) => {
            switch (sort.key) {
              case 'amount':
                return row.amount;
              case 'intent':
                return row.intent;
              case 'status':
                return row.status;
              case 'customer':
                return row.userName;
              case 'fulfilment':
                return row.fulfilmentStatus;
              case 'provider':
                return row.providerCode;
              case 'case':
                return row.criticalityCaseId;
              default:
                return Date.parse(row.occurredAt);
            }
          };
          return (
            compareFilterValues(value(a), value(b), sort.direction) ||
            a.sourceType.localeCompare(b.sourceType) ||
            a.id.localeCompare(b.id)
          );
        },
        // The API returns period totals before applying intent and status.
        merge: (first, items, totalCount) => ({
          ...first,
          page,
          items,
          totalCount,
        }),
      }),
    enabled: !bounds.error,
    refetchInterval: 30000,
  });

  const displayedItems = bounds.error ? [] : (query.data?.items ?? []);
  const summary =
    !bounds.error && !query.isError ? query.data?.summary : undefined;
  const totalCount = query.data?.totalCount ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / 50));
  const metric = (value: number | undefined) =>
    value == null ? '—' : value.toLocaleString();
  const togglePayout = (id: string) =>
    setExpandedId((current) => (current === id ? null : id));
  const customerName = ({
    userId,
    userName,
    userEmail,
    maskedPhone,
  }: AdminTransaction) => {
    const name = userName || userEmail || 'Unknown';
    if (!hasPlatformAdminAccess || !userId) return name;
    return (
      <button
        type="button"
        className={`admin-touch-target max-sm:block max-sm:max-w-full text-left ${LINK_STYLE_1}`}
        onClick={(event) => {
          event.stopPropagation();
          setSelectedWallet({
            userId,
            name,
            email: userEmail,
            phone: maskedPhone,
          });
        }}
      >
        {name}
      </button>
    );
  };
  const transactionActionItems = (item: AdminTransaction) => [
    ...(item.payoutGroupId && item.payoutGroupKind
      ? [
          {
            label:
              expandedId === item.id
                ? 'Hide Driver Payouts'
                : 'View Driver Payouts',
            onSelect: () => togglePayout(item.id),
          },
        ]
      : []),
    ...(hasPlatformAdminAccess && item.paymentId
      ? [
          {
            label: 'Investigate payment',
            onSelect: () =>
              setPaymentInvestigation({
                paymentId: item.paymentId!,
                rideId: item.rideId,
                criticalityCaseId: item.criticalityCaseId,
              }),
          },
        ]
      : []),
  ];
  const rowActions = (item: AdminTransaction) =>
    (item.payoutGroupId && item.payoutGroupKind) ||
    (hasPlatformAdminAccess && item.paymentId) ? (
      <RowActionsMenu items={transactionActionItems(item)} />
    ) : null;

  return (
    <div className="space-y-4">
      {paymentInvestigation && (
        <PaymentInvestigationPanel
          key={paymentInvestigation.paymentId}
          {...paymentInvestigation}
          onClose={() => setPaymentInvestigation(null)}
        />
      )}
      {hasPlatformAdminAccess && selectedWallet && (
        <WalletAuditDrawer
          wallet={selectedWallet}
          onClose={() => setSelectedWallet(null)}
        />
      )}
      <PageHeader
        title="All Transactions"
        subtitle="Every financial intent and money movement, whether or not a ride was completed."
        right={
          <Link
            className="btn-secondary"
            to="/finances"
          >
            Finance overview
          </Link>
        }
      />

      {(contextRideId || contextPaymentId) && (
        <p className="break-all text-xs text-muted-foreground">
          Exact context:{' '}
          {contextPaymentId
            ? `payment ${contextPaymentId}`
            : `ride ${contextRideId}`}
          .{' '}
          <Link
            className="text-primary underline"
            to="/finances/transactions"
          >
            Show all transactions
          </Link>
        </p>
      )}
      <MetricsGrid>
        <MetricCard
          label="Wallet Transactions"
          value={metric(summary?.walletTransactions)}
          note={
            <span className="max-sm:hidden">
              Wallet-related intents and movements
            </span>
          }
        />
        <MetricCard
          label="Inward Transactions"
          value={metric(summary?.inwardTransactions)}
          note={
            <span className="max-sm:hidden">
              External payments into Ecoride
            </span>
          }
        />
        <MetricCard
          label="Outward Transactions"
          value={metric(summary?.outwardTransactions)}
          note={
            <span className="max-sm:hidden">
              Payout batches, withdrawals and external refunds
            </span>
          }
        />
        <MetricCard
          label="Other Transactions"
          value={metric(summary?.otherTransactions)}
          note={
            <span className="max-sm:hidden">
              Internal ride payments, transfers and adjustments
            </span>
          }
        />
      </MetricsGrid>

      <p className="text-xs text-muted-foreground">
        Counts cover the selected period and include all statuses. Wallet
        activity overlaps the movement counts; each payout batch counts once.
      </p>

      <DataCard id="transactions-workspace">
        <DataCardHeader>
          {/* Search, Filter, and Sort Controls */}
          <div className="mb-4 flex flex-col gap-2 max-sm:mb-0 lg:flex-row lg:items-center lg:justify-between">
            <SearchInputControl
              aria-label="Search transactions"
              placeholder="Search by customer, intent, phone, provider, reference..."
              value={searchQuery}
              onValueChange={(value) => {
                setSearchQuery(value);
                setPage(1);
                setExpandedId(null);
              }}
              wrapperClassName="flex-1"
            />

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-row sm:items-center">
              <SelectorMenu
                menuRef={inherentValueMenu.menuRef}
                isOpen={inherentValueMenu.isOpen}
                multiple
                selectedValue={inherentValue}
                options={inherentValueOptions}
                onToggle={inherentValueMenu.toggleMenu}
                onSelect={(val) => {
                  setInherentValue(val);
                  setPage(1);
                  setExpandedId(null);
                }}
                wrapperClassName="w-full sm:w-40"
              />

              <SelectorMenu
                menuRef={intentMenu.menuRef}
                isOpen={intentMenu.isOpen}
                multiple
                selectedValue={intent}
                options={intentOptions}
                onToggle={intentMenu.toggleMenu}
                onSelect={(val) => {
                  setIntent(val);
                  setPage(1);
                  setExpandedId(null);
                }}
                wrapperClassName="w-full sm:w-44"
              />

              <SelectorMenu
                menuRef={statusMenu.menuRef}
                isOpen={statusMenu.isOpen}
                multiple
                selectedValue={status}
                options={statusOptions}
                onToggle={statusMenu.toggleMenu}
                onSelect={(val) => {
                  setStatus(val);
                  setPage(1);
                  setExpandedId(null);
                }}
                wrapperClassName="w-full sm:w-40"
              />

              <SelectorMenu
                menuRef={sortMenu.menuRef}
                isOpen={sortMenu.isOpen}
                selectedLabel={
                  transactionSortOptions.find((o) => o.value === sortBy)
                    ?.label ?? 'Newest (Time)'
                }
                options={transactionSortOptions}
                onToggle={sortMenu.toggleMenu}
                onSelect={(val) => {
                  setSort({
                    key: val.startsWith('amount') ? 'amount' : 'occurred_at',
                    direction:
                      val === 'oldest' || val === 'amount_asc'
                        ? 'ascending'
                        : 'descending',
                  });
                  setPage(1);
                  setExpandedId(null);
                  sortMenu.closeMenu();
                }}
                wrapperClassName="w-full sm:w-44"
              />
            </div>
          </div>

          <AdminPeriodSelector
            label="Transactions"
            value={period}
            onChange={(next) => {
              setPeriod(next);
              setPage(1);
              setExpandedId(null);
            }}
          />
        </DataCardHeader>

        {bounds.error ? null : query.isLoading ? (
          <DataState
            kind="loading"
            label="Loading transactions…"
          />
        ) : query.error ? (
          <DataState
            kind="error"
            message="Transactions could not be loaded."
            onRetry={() => void query.refetch()}
          />
        ) : displayedItems.length === 0 ? (
          <DataState
            kind="empty"
            title="No transactions found matching filters."
          />
        ) : (
          <ResponsiveDataSurface
            className="border-0 bg-transparent shadow-none"
            mobile={displayedItems.map((item) => (
              <Fragment key={item.id}>
                <div
                  className={`admin-mobile-data-card ${item.payoutGroupId ? 'cursor-pointer' : ''}`}
                  aria-expanded={
                    item.payoutGroupId ? expandedId === item.id : undefined
                  }
                  onClick={(event) => {
                    if (
                      item.payoutGroupId &&
                      !(event.target as HTMLElement).closest(
                        'a, button, [role="menu"]',
                      )
                    )
                      togglePayout(item.id);
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground [overflow-wrap:anywhere]">
                        {customerName(item)}
                      </p>
                      <p className="text-xs font-mono text-muted-foreground">
                        {formatDate(item.occurredAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusPill status={item.status}>
                        {toTitleCase(item.status.split('_').join(' '))}
                      </StatusPill>
                      {rowActions(item)}
                    </div>
                  </div>
                  <p className="mt-1 break-words text-xs text-muted-foreground">
                    {item.maskedPhone}
                    {item.counterpartyName
                      ? ` · To ${item.counterpartyName} · ${item.counterpartyMaskedPhone}`
                      : ''}
                    {item.payoutGroupId
                      ? ` · ${item.driverPayoutCount} driver payouts`
                      : ''}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Intent</p>
                      <p className="admin-mobile-stat-value break-words capitalize">
                        {item.intent.split('_').join(' ')}
                      </p>
                      <p className="admin-mobile-stat-label">
                        {item.direction === 'in'
                          ? 'Inward'
                          : item.direction === 'out'
                            ? 'Outward'
                            : 'Internal'}{' '}
                        · {toTitleCase(item.sourceType.split('_').join(' '))}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Amount</p>
                      <p className="admin-mobile-stat-value font-medium">
                        {formatMoney(item.amount, item.currency)}
                      </p>
                      {item.feeAmount != null ? (
                        <p className="admin-mobile-stat-label">
                          Fee {formatMoney(item.feeAmount, item.currency)}
                          {item.netAmount != null
                            ? ` · Net ${formatMoney(item.netAmount, item.currency)}`
                            : ''}
                        </p>
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Fulfilment</p>
                      <p className="admin-mobile-stat-value capitalize">
                        {item.fulfilmentStatus.split('_').join(' ')}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Case</p>
                      <p className="admin-mobile-stat-value">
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
                      </p>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <p className="admin-mobile-stat-label">
                        Provider & Reference
                      </p>
                      <p className="admin-mobile-stat-value">
                        {toTitleCase(
                          item.providerCode || item.paymentMethod || '—',
                        )}
                      </p>
                      <p className="admin-mobile-stat-label break-all">
                        {item.reference || '—'}
                      </p>
                    </div>
                  </div>
                </div>
                {expandedId === item.id &&
                  item.payoutGroupId &&
                  item.payoutGroupKind && (
                    <PayoutBatchDetails
                      key={item.id}
                      id={item.payoutGroupId}
                      kind={item.payoutGroupKind}
                    />
                  )}
              </Fragment>
            ))}
            desktop={
              <TableSurface id="table-all-transactions">
                <StandardTable
                  sortMode="server"
                  sort={sort}
                  onSortChange={(next) => {
                    setSort(next);
                    setPage(1);
                    setExpandedId(null);
                  }}
                  className="w-full min-w-[1100px] text-xs"
                >
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell
                        sortKey="occurred_at"
                        className="w-[150px]"
                      >
                        Time
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="intent"
                        className="min-w-[120px]"
                      >
                        Intent
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="customer"
                        className="min-w-[140px]"
                      >
                        Customer
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="amount"
                        numeric
                        className="w-[130px]"
                      >
                        Amount
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="status"
                        className="w-[120px]"
                      >
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="fulfilment"
                        className="w-[110px]"
                      >
                        Fulfilment
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="provider"
                        className="w-[200px]"
                      >
                        Provider & Reference
                      </StandardHeadCell>
                      <StandardHeadCell
                        sortKey="case"
                        className="w-[90px]"
                      >
                        Case
                      </StandardHeadCell>
                      <StandardActionsHead>Actions</StandardActionsHead>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {displayedItems.map((item) => (
                      <Fragment key={item.id}>
                        <tr
                          className={`${item.payoutGroupId ? 'cursor-pointer ' : ''}hover:bg-muted/40 align-top`}
                          aria-expanded={
                            item.payoutGroupId
                              ? expandedId === item.id
                              : undefined
                          }
                          onClick={(event) => {
                            if (
                              item.payoutGroupId &&
                              !(event.target as HTMLElement).closest(
                                'a, button, [role="menu"]',
                              )
                            )
                              togglePayout(item.id);
                          }}
                        >
                          <td
                            data-sort-type="date"
                            data-sort-value={item.occurredAt ?? ''}
                            className="px-4 py-2 text-xs font-mono"
                          >
                            {formatDate(item.occurredAt)}
                          </td>
                          <td className="px-4 py-2">
                            <div className="capitalize text-foreground">
                              {item.intent.split('_').join(' ')}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {item.direction === 'in'
                                ? 'Inward'
                                : item.direction === 'out'
                                  ? 'Outward'
                                  : 'Internal'}{' '}
                              ·{' '}
                              {toTitleCase(
                                item.sourceType.split('_').join(' '),
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-2">
                            <div className="font-medium text-foreground">
                              {customerName(item)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {item.maskedPhone}
                            </div>
                            {item.counterpartyName && (
                              <div className="mt-1 text-xs text-muted-foreground">
                                To {item.counterpartyName} ·{' '}
                                {item.counterpartyMaskedPhone}
                              </div>
                            )}
                            {item.payoutGroupId && (
                              <div className="text-xs text-muted-foreground">
                                {item.driverPayoutCount} driver payouts
                              </div>
                            )}
                          </td>
                          <td
                            className={`px-4 py-2 font-medium text-foreground ${TABLE_NUMERIC_CELL}`}
                          >
                            {formatMoney(item.amount, item.currency)}
                            {item.feeAmount != null ? (
                              <div className="text-xs font-normal text-muted-foreground">
                                Fee {formatMoney(item.feeAmount, item.currency)}
                                {item.netAmount != null && (
                                  <>
                                    {' '}
                                    · Net{' '}
                                    {formatMoney(item.netAmount, item.currency)}
                                  </>
                                )}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-2">
                            <StatusPill status={item.status}>
                              {toTitleCase(item.status.split('_').join(' '))}
                            </StatusPill>
                          </td>
                          <td className="px-4 py-2 capitalize text-muted-foreground">
                            {item.fulfilmentStatus.split('_').join(' ')}
                          </td>
                          <td className="px-4 py-2 text-xs">
                            <div className="font-medium text-foreground">
                              {toTitleCase(
                                item.providerCode || item.paymentMethod || '—',
                              )}
                            </div>
                            <div
                              className="max-w-[200px] truncate text-muted-foreground"
                              title={item.reference ?? undefined}
                            >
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
                          <StandardActionsCell>
                            {rowActions(item) ?? '—'}
                          </StandardActionsCell>
                        </tr>
                        {expandedId === item.id &&
                          item.payoutGroupId &&
                          item.payoutGroupKind && (
                            <tr className="bg-muted/30">
                              <td
                                className="p-0 text-xs text-muted-foreground"
                                colSpan={9}
                              >
                                <PayoutBatchDetails
                                  key={item.id}
                                  id={item.payoutGroupId}
                                  kind={item.payoutGroupKind}
                                />
                              </td>
                            </tr>
                          )}
                      </Fragment>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}

        {!bounds.error && (
          <div id="transactions-pagination">
            <DataPagination
              page={page}
              pageSize={50}
              totalCount={totalCount}
              totalPages={totalPages}
              summary={totalCount === 0 ? 'No transactions' : undefined}
              canPrev={page > 1 && !query.isFetching}
              canNext={page < totalPages && !query.isFetching}
              onPrev={() => {
                setPage((value) => value - 1);
                setExpandedId(null);
              }}
              onNext={() => {
                setPage((value) => value + 1);
                setExpandedId(null);
              }}
            />
          </div>
        )}
      </DataCard>
    </div>
  );
}

function PayoutBatchDetails({ id, kind }: { id: string; kind: string }) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ['admin', 'finances', 'payout-group', kind, id, page],
    queryFn: ({ signal }) => getAdminPayoutGroup(kind, id, page, signal),
    refetchInterval: 30000,
  });
  const totalPages = Math.max(1, Math.ceil((query.data?.totalCount ?? 0) / 50));
  return (
    <div className="space-y-5 bg-background/80 p-4 max-sm:px-0">
      <div className="space-y-3">
        <p className="text-xs font-medium text-foreground">Driver Payouts</p>
        {query.isLoading && (
          <DataState
            kind="loading"
            label="Loading driver payouts…"
          />
        )}
        {query.isError && (
          <InlineNotice
            tone="error"
            action={{ label: 'Retry', onClick: () => void query.refetch() }}
          >
            Driver payouts are unavailable.
          </InlineNotice>
        )}
        {query.data &&
          (query.data.items.length === 0 ? (
            <DataState
              kind="empty"
              title="No driver payouts in this batch."
            />
          ) : (
            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobile={query.data.items.map((item) => (
                <div
                  key={item.id}
                  className="admin-mobile-data-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/drivers/${item.driverId}`}
                        className="admin-touch-target inline-flex items-center break-words text-xs font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                      >
                        {item.driverName || 'Driver'}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {item.maskedPhone}
                      </p>
                    </div>
                    <StatusPill status={item.status}>
                      {toTitleCase(item.status.replace(/_/g, ' '))}
                    </StatusPill>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Amount</p>
                      <p className="admin-mobile-stat-value font-medium">
                        {formatMoney(item.amount, item.currency)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Date / Time</p>
                      <p className="admin-mobile-stat-value font-mono">
                        {formatDate(item.createdAt)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">
                        Method & Destination
                      </p>
                      <p className="admin-mobile-stat-value">
                        {toTitleCase(item.methodType.replace(/_/g, ' '))}
                      </p>
                      <p className="admin-mobile-stat-label break-all">
                        {item.maskedDestination}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Finalised At</p>
                      <p className="admin-mobile-stat-value font-mono">
                        {formatDate(item.completedAt)}
                      </p>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <p className="admin-mobile-stat-label">
                        Provider & Reference
                      </p>
                      <p className="admin-mobile-stat-value">
                        {item.providerCode || '—'}
                      </p>
                      <p className="admin-mobile-stat-label break-all">
                        {item.reference || '—'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
              desktop={
                <TableSurface id={`table-${id}-payouts`}>
                  <StandardTable
                    sortMode="none"
                    className="w-full min-w-[720px] text-xs"
                  >
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell className="w-[180px] text-left">
                          Date / Time
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[192px] text-left">
                          Driver
                        </StandardHeadCell>
                        <StandardHeadCell
                          numeric
                          className="w-[132px]"
                        >
                          Amount
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[132px] text-left">
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[204px] text-left">
                          Method & Destination
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[332px] text-left">
                          Provider & Reference
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[180px] text-left">
                          Finalised At
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {query.data.items.map((item) => (
                        <tr key={item.id}>
                          {/* Date & Time */}
                          <td
                            className="px-4 py-2 font-mono"
                            data-sort-type="date"
                            data-sort-value={item.createdAt}
                          >
                            {formatDate(item.createdAt)}
                          </td>
                          {/* Driver */}
                          <td className="px-4 py-2">
                            <Link
                              to={`/drivers/${item.driverId}`}
                              className="font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                            >
                              {item.driverName || 'Driver'}
                            </Link>
                            <div className="text-muted-foreground">
                              {item.maskedPhone}
                            </div>
                          </td>
                          {/* Amount */}
                          <td
                            className={`px-4 py-2 font-medium text-foreground ${TABLE_NUMERIC_CELL}`}
                          >
                            {formatMoney(item.amount, item.currency)}
                          </td>
                          {/* Status */}
                          <td className="px-4 py-2">
                            <StatusPill status={item.status}>
                              {toTitleCase(item.status.replace(/_/g, ' '))}
                            </StatusPill>
                          </td>
                          {/* Method & Destination */}
                          <td className="px-4 py-2">
                            {toTitleCase(item.methodType.replace(/_/g, ' '))}
                            <div className="text-muted-foreground">
                              {item.maskedDestination}
                            </div>
                          </td>
                          {/* Date & Time */}
                          <td className="px-4 py-2">
                            {item.providerCode || '—'}
                            <div className="text-muted-foreground">
                              {item.reference || '—'}
                            </div>
                          </td>
                          {/* Date & Time */}
                          <td
                            className="px-4 py-2 font-mono"
                            data-sort-type="date"
                            data-sort-value={item.completedAt || ''}
                          >
                            {formatDate(item.completedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          ))}
        {query.data && (
          <DataPagination
            page={page}
            pageSize={50}
            totalCount={query.data.totalCount}
            totalPages={totalPages}
            summary={
              query.data.totalCount === 0 ? 'No driver payouts' : undefined
            }
            canPrev={page > 1 && !query.isFetching}
            canNext={page < totalPages && !query.isFetching}
            onPrev={() => setPage((value) => value - 1)}
            onNext={() => setPage((value) => value + 1)}
          />
        )}
      </div>
    </div>
  );
}
