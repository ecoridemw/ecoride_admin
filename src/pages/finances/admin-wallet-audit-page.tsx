import { WalletAllocationPanel } from '../../components/wallet-allocation-panel';
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from '../../components/admin-period-selector';
import type { StandardTableSort } from '../../components/data-page-primitives';
import { InputControl } from '../../components/form-controls';
import {
  keepPreviousData,
  useQuery,
} from '@tanstack/react-query';
import { useDeferredValue, useMemo, useState } from 'react';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import ClearOutlinedIcon from '@mui/icons-material/ClearOutlined';
import CompareArrowsOutlinedIcon from '@mui/icons-material/CompareArrowsOutlined';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import PeopleOutlineOutlinedIcon from '@mui/icons-material/PeopleOutlineOutlined';
import { searchAdminWallets } from '../../api';
import {
  ContactCell,
  DataCard,
  DataCardHeader,
  DataPagination,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
  WalletAuditDrawer,
} from '../../components';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { useAuth } from '../../context/auth-context';
import type { AdminWalletSearchItem } from '../../types';
import { hasAnyAdminTier } from '../../utils/admin-access';
import { adminQueryKeys } from '../../utils/admin-query';
import {
  formatDate,
  formatMoney,
} from '../../utils/formatters';
import { EcorideSearchIcon } from '@/icons-barrel';

type SortOptionValue =
  | 'activity_desc'
  | 'activity_asc'
  | 'handle_asc'
  | 'handle_desc'
  | 'name_asc'
  | 'name_desc'
  | 'balance_desc'
  | 'balance_asc'
  | 'spendable_desc'
  | 'spendable_asc'
  | 'reserved_desc'
  | 'reserved_asc';

const walletSortOptions: Array<{
  value: SortOptionValue;
  label: string;
}> = [
  { value: 'activity_desc', label: 'Newest Activity' },
  { value: 'activity_asc', label: 'Oldest Activity' },
  { value: 'handle_asc', label: 'Wallet Handle (A-Z)' },
  { value: 'handle_desc', label: 'Wallet Handle (Z-A)' },
  { value: 'name_asc', label: 'User Name (A-Z)' },
  { value: 'name_desc', label: 'User Name (Z-A)' },
  { value: 'balance_desc', label: 'Highest Balance' },
  { value: 'balance_asc', label: 'Lowest Balance' },
  { value: 'spendable_desc', label: 'Highest Spendable' },
  { value: 'spendable_asc', label: 'Lowest Spendable' },
  { value: 'reserved_desc', label: 'Highest Reserved' },
  { value: 'reserved_asc', label: 'Lowest Reserved' },
];

export default function AdminWalletAuditPage() {
  const { user } = useAuth();
  const canAuditWallets = hasAnyAdminTier(user, [
    'admin',
    'super_admin',
  ]);
  const [allocationOpen, setAllocationOpen] =
    useState(false);
  const [allocationWallet, setAllocationWallet] =
    useState<AdminWalletSearchItem | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const deferredSearch = useDeferredValue(searchInput);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] =
    useState<SortOptionValue>('activity_desc');
  const [openActionsWalletId, setOpenActionsWalletId] =
    useState<string | null>(null);
  const [selectedWallet, setSelectedWallet] =
    useState<AdminWalletSearchItem | null>(null);

  const sortMenu = useDropdownMenu();
  const { period, setPeriod, bounds } = useAdminPeriod();
  const sort: StandardTableSort = {
    key: sortBy.split('_')[0],
    direction: sortBy.endsWith('_asc')
      ? 'ascending'
      : 'descending',
  };

  const searchParams = useMemo(
    () => ({
      query: deferredSearch.trim() || undefined,
      page,
      pageSize,
      sortBy,
      fromUtc: bounds.fromUtc,
      toUtc: bounds.toUtc,
    }),
    [
      deferredSearch,
      page,
      pageSize,
      sortBy,
      bounds.fromUtc,
      bounds.toUtc,
    ],
  );

  const walletsQuery = useQuery({
    queryKey: adminQueryKeys.wallets.search(searchParams),
    queryFn: ({ signal }) =>
      searchAdminWallets(searchParams, signal),
    placeholderData: keepPreviousData,
    enabled: canAuditWallets && !bounds.error,
  });

  const data = walletsQuery.data;
  const metrics = data?.metrics;

  const wallets = data?.wallets ?? [];
  const handleSortChange = (next: StandardTableSort) => {
    const value = `${next.key}_${next.direction === 'ascending' ? 'asc' : 'desc'}`;
    const option = walletSortOptions.find(
      (candidate) => candidate.value === value,
    );
    if (option) {
      setSortBy(option.value);
      setPage(1);
    }
  };

  if (!canAuditWallets) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Wallet Audit"
          subtitle="This workspace is available to finance administrators."
        />
        <div className="admin-panel p-8 text-center text-xs text-muted-foreground">
          You do not have permission to inspect user
          wallets.
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <PageHeader
          title="Wallet Audit"
          subtitle="Search wallet handles, inspect total balances and reservations, and reconcile the complete user ledger."
          right={
            <button
              type="button"
              className="btn-green"
              onClick={() => {
                setAllocationWallet(null);
                setAllocationOpen(true);
              }}
            >
              Allocate User Wallet Funds
            </button>
          }
        />

        <MetricsGrid>
          <MetricCard
            icon={
              <PeopleOutlineOutlinedIcon
                sx={{ fontSize: 16 }}
              />
            }
            label="Total User Wallets"
            value={
              metrics?.totalUserWallets.toLocaleString() ??
              '—'
            }
            note="wallet handles allocated"
          />
          <MetricCard
            icon={
              <AccountBalanceWalletOutlinedIcon
                sx={{ fontSize: 16 }}
              />
            }
            label="Gross Circulating Wallet Balance"
            value={
              metrics
                ? formatMoney(
                    metrics.grossCirculatingWalletBalance,
                    metrics.currency,
                  )
                : '—'
            }
            note="positive RideHub balances"
          />
          <MetricCard
            icon={
              <CompareArrowsOutlinedIcon
                sx={{ fontSize: 16 }}
              />
            }
            label="Active P2P Transfers"
            value={
              metrics?.activeP2pTransfers.toLocaleString() ??
              '—'
            }
            note="completed in the last 24 hours"
          />
          <MetricCard
            icon={
              <PaidOutlinedIcon sx={{ fontSize: 16 }} />
            }
            label="Total P2P Volume"
            value={
              metrics
                ? formatMoney(
                    metrics.totalP2pVolume,
                    metrics.currency,
                  )
                : '—'
            }
            note="completed zero-fee transfers"
          />
        </MetricsGrid>

        <DataCard>
          <DataCardHeader>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_220px]">
              <div className="relative">
                <label
                  htmlFor="wallet-audit-search"
                  className="sr-only"
                >
                  Search wallets
                </label>
                <InputControl
                  id="wallet-audit-search"
                  type="text"
                  value={searchInput}
                  onChange={(event) => {
                    setSearchInput(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search wallet handle, user name, phone, or email"
                  className="input-corporate rounded-full pr-8"
                  style={{ paddingLeft: '2.6rem' }}
                />
                <EcorideSearchIcon
                  sx={{ fontSize: 16 }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
                {searchInput ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setPage(1);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    title="Clear search"
                  >
                    <ClearOutlinedIcon
                      sx={{ fontSize: 16 }}
                    />
                  </button>
                ) : null}
              </div>

              <SelectorMenu
                menuRef={sortMenu.menuRef}
                isOpen={sortMenu.isOpen}
                selectedLabel={
                  walletSortOptions.find(
                    (o) => o.value === sortBy,
                  )?.label ?? 'Sort wallets'
                }
                options={walletSortOptions}
                onToggle={sortMenu.toggleMenu}
                onSelect={(val) => {
                  setSortBy(val as SortOptionValue);
                  setPage(1);
                  sortMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
            </div>
            <AdminPeriodSelector
              label="Last transaction"
              value={period}
              onChange={(next) => {
                setPeriod(next);
                setPage(1);
              }}
            />
          </DataCardHeader>

          {bounds.error ? null : walletsQuery.isLoading &&
            !data ? (
            <div
              className="rounded-md border border-border p-8 text-center text-xs text-muted-foreground"
              role="status"
            >
              Loading wallets…
            </div>
          ) : walletsQuery.isError ? (
            <div
              className="rounded-md border border-red-200 bg-red-50 p-4 text-xs text-red-700"
              role="alert"
            >
              Wallet search is currently unavailable.
            </div>
          ) : wallets.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              No wallets match this search.
            </div>
          ) : (
            <ResponsiveDataSurface
              mobile={wallets.map((wallet) => (
                <div
                  key={wallet.userId}
                  className="block w-full border-b border-border p-4 text-left hover:bg-muted/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedWallet(wallet)
                        }
                        className="font-mono text-xs font-semibold text-primary hover:underline text-left block"
                      >
                        {wallet.walletHandle}
                      </button>
                      <p className="truncate text-xs font-medium text-foreground">
                        {wallet.name}
                      </p>
                      <ContactCell
                        email={wallet.email}
                        phone={wallet.phone}
                        primaryClassName="truncate text-xs text-muted-foreground"
                        secondaryClassName="truncate text-xs text-muted-foreground"
                      />
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <StatusPill
                        status={
                          wallet.isActive
                            ? 'active'
                            : 'inactive'
                        }
                      >
                        {wallet.isActive
                          ? 'Active'
                          : 'Inactive'}
                      </StatusPill>
                      <RowActionsMenu
                        open={
                          openActionsWalletId ===
                          wallet.userId
                        }
                        onOpenChange={(open) =>
                          setOpenActionsWalletId((curr) =>
                            open
                              ? wallet.userId
                              : curr === wallet.userId
                                ? null
                                : curr,
                          )
                        }
                        items={[
                          {
                            label: 'View Wallet',
                            onSelect: () =>
                              setSelectedWallet(wallet),
                          },
                          {
                            label:
                              'Allocate User Wallet Funds',
                            onSelect: () => {
                              setAllocationWallet(wallet);
                              setAllocationOpen(true);
                            },
                          },
                        ]}
                      />
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-4 gap-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">
                        Total
                      </dt>
                      <dd className="font-medium text-foreground">
                        {wallet.totalDisplayedBalance ===
                        undefined
                          ? '—'
                          : formatMoney(
                              wallet.totalDisplayedBalance,
                            )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        Reserved
                      </dt>
                      <dd className="font-medium text-amber-700 dark:text-amber-400">
                        {formatMoney(
                          wallet.reservedBalance,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        Spendable
                      </dt>
                      <dd className="font-medium text-foreground">
                        {formatMoney(
                          wallet.availableBalance,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        Last Activity
                      </dt>
                      <dd className="text-xs font-mono text-muted-foreground">
                        {formatDate(
                          wallet.lastTransactionAt,
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>
              ))}
              desktop={
                <TableSurface id="table-wallet-search-results">
                  <StandardTable
                    id="wallet-audit"
                    sortMode="server"
                    sort={sort}
                    onSortChange={handleSortChange}
                    className="w-full min-w-[960px] text-xs"
                  >
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell
                          className="cursor-pointer select-none py-2 w-[120px]"
                          sortKey="handle"
                        >
                          Wallet handle
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none py-2 min-w-[160px]"
                          sortKey="name"
                        >
                          User
                        </StandardHeadCell>
                        <StandardHeadCell className="py-2 text-left w-[184px]">
                          Contact
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none py-2 w-[124px]"
                          sortKey="activity"
                        >
                          Last activity
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none text-right py-2"
                          sortKey="balance"
                        >
                          Total
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none text-right py-2"
                          sortKey="reserved"
                        >
                          Reserved
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none text-right py-2"
                          sortKey="spendable"
                        >
                          Spendable
                        </StandardHeadCell>
                        <StandardHeadCell className="text-left py-2">
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell
                          className={
                            TABLE_STYLE_ROW_ACTIONS
                          }
                        >
                          Actions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {wallets.map((wallet) => (
                        <tr
                          key={wallet.userId}
                          className="cursor-pointer hover:bg-muted/40"
                          onClick={() =>
                            setSelectedWallet(wallet)
                          }
                          onKeyDown={(event) => {
                            if (
                              event.key === 'Enter' ||
                              event.key === ' '
                            ) {
                              event.preventDefault();
                              setSelectedWallet(wallet);
                            }
                          }}
                          tabIndex={0}
                          aria-label={`Audit wallet ${wallet.walletHandle}`}
                        >
                          <td className="px-4 py-2 font-mono text-xs font-semibold text-primary whitespace-nowrap">
                            {wallet.walletHandle}
                          </td>
                          <td className="px-4 py-2 text-xs font-medium text-foreground max-w-[160px] truncate">
                            {wallet.name}
                          </td>
                          <td className="px-4 py-2 text-xs text-muted-foreground">
                            <ContactCell
                              email={wallet.email}
                              phone={wallet.phone}
                              primaryClassName="truncate text-xs text-muted-foreground max-w-[180px]"
                              secondaryClassName="truncate text-xs text-muted-foreground max-w-[180px]"
                            />
                          </td>
                          <td
                            data-sort-type="date"
                            data-sort-value={
                              wallet.lastTransactionAt ?? ''
                            }
                            className="px-4 py-2 text-xs font-mono text-muted-foreground whitespace-nowrap"
                          >
                            {formatDate(
                              wallet.lastTransactionAt,
                            )}
                          </td>
                          <td className="px-4 py-2 text-right text-xs font-medium text-foreground whitespace-nowrap">
                            {wallet.totalDisplayedBalance ===
                            undefined
                              ? '—'
                              : formatMoney(
                                  wallet.totalDisplayedBalance,
                                )}
                          </td>
                          <td className="px-4 py-2 text-right text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                            {formatMoney(
                              wallet.reservedBalance,
                            )}
                          </td>
                          <td className="px-4 py-2 text-right text-xs font-semibold text-foreground whitespace-nowrap">
                            {formatMoney(
                              wallet.availableBalance,
                            )}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <StatusPill
                              status={
                                wallet.isActive
                                  ? 'active'
                                  : 'inactive'
                              }
                            >
                              {wallet.isActive
                                ? 'Active'
                                : 'Inactive'}
                            </StatusPill>
                          </td>
                          <td
                            className="sticky-actions-cell px-4 py-2 text-right whitespace-nowrap"
                            onClick={(e) =>
                              e.stopPropagation()
                            }
                            onKeyDown={(e) =>
                              e.stopPropagation()
                            }
                          >
                            <RowActionsMenu
                              open={
                                openActionsWalletId ===
                                wallet.userId
                              }
                              onOpenChange={(open) =>
                                setOpenActionsWalletId(
                                  (curr) =>
                                    open
                                      ? wallet.userId
                                      : curr ===
                                          wallet.userId
                                        ? null
                                        : curr,
                                )
                              }
                              items={[
                                {
                                  label: 'View Wallet',
                                  onSelect: () =>
                                    setSelectedWallet(
                                      wallet,
                                    ),
                                },
                                {
                                  label:
                                    'Allocate User Wallet Funds',
                                  onSelect: () => {
                                    setAllocationWallet(
                                      wallet,
                                    );
                                    setAllocationOpen(true);
                                  },
                                },
                              ]}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )}

          {data && !bounds.error ? (
            <DataPagination
              page={data.page}
              totalPages={data.totalPages}
              totalCount={data.totalCount}
              pageSize={pageSize}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setPage(1);
              }}
              pageSizeOptions={[10, 20, 50, 100]}
              canPrev={data.page > 1}
              canNext={data.page < data.totalPages}
              onPrev={() =>
                setPage((current) =>
                  Math.max(1, current - 1),
                )
              }
              onNext={() =>
                setPage((current) =>
                  Math.min(data.totalPages, current + 1),
                )
              }
            />
          ) : null}
        </DataCard>
      </div>

      {selectedWallet ? (
        <WalletAuditDrawer
          wallet={selectedWallet}
          onClose={() => setSelectedWallet(null)}
        />
      ) : null}
      {allocationOpen && (
        <WalletAllocationPanel
          key={allocationWallet?.userId ?? 'new-allocation'}
          initialRecipient={allocationWallet ?? undefined}
          onClose={() => {
            setAllocationOpen(false);
            setAllocationWallet(null);
          }}
        />
      )}
    </>
  );
}
