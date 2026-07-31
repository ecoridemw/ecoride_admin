import { InputControl } from '../../components/form-controls';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useMemo, useState } from 'react';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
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
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { useAuth } from '../../context/auth-context';
import type { AdminWalletSearchItem } from '../../types';
import { hasAnyAdminTier } from '../../utils/admin-access';
import { adminQueryKeys } from '../../utils/admin-query';
import { formatDate, formatMoney } from '../../utils/formatters';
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

const walletSortOptions: Array<{ value: SortOptionValue; label: string }> = [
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
  const canAuditWallets = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const [searchInput, setSearchInput] = useState('');
  const deferredSearch = useDeferredValue(searchInput);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState<SortOptionValue>('activity_desc');
  const [openActionsWalletId, setOpenActionsWalletId] = useState<string | null>(null);
  const [selectedWallet, setSelectedWallet] =
    useState<AdminWalletSearchItem | null>(null);

  const sortMenu = useDropdownMenu();

  const searchParams = useMemo(
    () => ({
      query: deferredSearch.trim() || undefined,
      page,
      pageSize,
    }),
    [deferredSearch, page, pageSize],
  );

  const walletsQuery = useQuery({
    queryKey: adminQueryKeys.wallets.search(searchParams),
    queryFn: () => searchAdminWallets(searchParams),
    placeholderData: keepPreviousData,
    enabled: canAuditWallets,
  });

  const data = walletsQuery.data;
  const metrics = data?.metrics;

  const cleanQuery = useMemo(
    () => deferredSearch.replace(/^@/, '').toLowerCase().trim(),
    [deferredSearch],
  );

  const filteredAndSortedWallets = useMemo(() => {
    let list = data?.wallets ?? [];

    if (cleanQuery) {
      const terms = cleanQuery.split(/\s+/).filter(Boolean);
      list = list.filter((wallet) => {
        const handle = wallet.walletHandle.toLowerCase();
        const name = wallet.name.toLowerCase();
        const email = (wallet.email ?? '').toLowerCase();
        const phone = (wallet.phone ?? '').replace(/\s+/g, '').toLowerCase();
        const userId = wallet.userId.toLowerCase();

        return terms.every(
          (term) =>
            handle.includes(term) ||
            name.includes(term) ||
            email.includes(term) ||
            phone.includes(term) ||
            userId.includes(term),
        );
      });
    }

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'handle_asc':
          return a.walletHandle.localeCompare(b.walletHandle);
        case 'handle_desc':
          return b.walletHandle.localeCompare(a.walletHandle);
        case 'name_asc':
          return a.name.localeCompare(b.name);
        case 'name_desc':
          return b.name.localeCompare(a.name);
        case 'activity_asc':
          return (
            new Date(a.lastTransactionAt ?? 0).getTime() -
            new Date(b.lastTransactionAt ?? 0).getTime()
          );
        case 'activity_desc':
          return (
            new Date(b.lastTransactionAt ?? 0).getTime() -
            new Date(a.lastTransactionAt ?? 0).getTime()
          );
        case 'balance_asc':
          return a.rideHubBalance - b.rideHubBalance;
        case 'balance_desc':
          return b.rideHubBalance - a.rideHubBalance;
        case 'spendable_asc':
          return a.availableBalance - b.availableBalance;
        case 'spendable_desc':
          return b.availableBalance - a.availableBalance;
        case 'reserved_asc':
          return a.reservedBalance - b.reservedBalance;
        case 'reserved_desc':
          return b.reservedBalance - a.reservedBalance;
        default:
          return 0;
      }
    });
  }, [data?.wallets, cleanQuery, sortBy]);

  const handleHeaderSortToggle = (
    ascOption: SortOptionValue,
    descOption: SortOptionValue,
  ) => {
    if (sortBy === descOption) {
      setSortBy(ascOption);
    } else {
      setSortBy(descOption);
    }
  };

  const renderSortIndicator = (
    ascOption: SortOptionValue,
    descOption: SortOptionValue,
  ) => {
    if (sortBy === ascOption) {
      return <ArrowUpwardIcon sx={{ fontSize: 13 }} className="inline ml-1 text-primary" />;
    }
    if (sortBy === descOption) {
      return <ArrowDownwardIcon sx={{ fontSize: 13 }} className="inline ml-1 text-primary" />;
    }
    return null;
  };

  if (!canAuditWallets) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Wallet Audit"
          subtitle="This workspace is available to finance administrators."
        />
        <div className="admin-panel p-8 text-center text-xs text-muted-foreground">
          You do not have permission to inspect user wallets.
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <PageHeader
          title="Wallet Audit"
          subtitle="Search wallet handles, inspect spendable balances and reservations, and reconcile the complete user ledger."
        />

        <MetricsGrid>
          <MetricCard
            icon={<PeopleOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Total User Wallets"
            value={metrics?.totalUserWallets.toLocaleString() ?? '—'}
            note="wallet handles allocated"
          />
          <MetricCard
            icon={<AccountBalanceWalletOutlinedIcon sx={{ fontSize: 16 }} />}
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
            icon={<CompareArrowsOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Active P2P Transfers"
            value={metrics?.activeP2pTransfers.toLocaleString() ?? '—'}
            note="completed in the last 24 hours"
          />
          <MetricCard
            icon={<PaidOutlinedIcon sx={{ fontSize: 16 }} />}
            label="Total P2P Volume"
            value={
              metrics
                ? formatMoney(metrics.totalP2pVolume, metrics.currency)
                : '—'
            }
            note="completed zero-fee transfers"
          />
        </MetricsGrid>

        <DataCard>
          <DataCardHeader>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_220px]">
              <div className="relative">
                <label htmlFor="wallet-audit-search" className="sr-only">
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
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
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
                    <ClearOutlinedIcon sx={{ fontSize: 16 }} />
                  </button>
                ) : null}
              </div>

              <SelectorMenu
                menuRef={sortMenu.menuRef}
                isOpen={sortMenu.isOpen}
                selectedLabel={
                  walletSortOptions.find((o) => o.value === sortBy)?.label ??
                  'Sort wallets'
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
          </DataCardHeader>

          {walletsQuery.isLoading && !data ? (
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
          ) : filteredAndSortedWallets.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              No wallets match this search.
            </div>
          ) : (
            <ResponsiveDataSurface
              mobile={filteredAndSortedWallets.map((wallet) => (
                <div
                  key={wallet.userId}
                  className="block w-full border-b border-border p-4 text-left hover:bg-muted/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedWallet(wallet)}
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
                      <StatusPill status={wallet.isActive ? 'active' : 'inactive'}>
                        {wallet.isActive ? 'Active' : 'Inactive'}
                      </StatusPill>
                      <RowActionsMenu
                        open={openActionsWalletId === wallet.userId}
                        onOpenChange={(open) =>
                          setOpenActionsWalletId((curr) =>
                            open ? wallet.userId : curr === wallet.userId ? null : curr,
                          )
                        }
                        items={[
                          {
                            label: 'View Wallet',
                            onSelect: () => setSelectedWallet(wallet),
                          },
                        ]}
                      />
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-4 gap-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Balance</dt>
                      <dd className="font-medium text-foreground">
                        {formatMoney(wallet.rideHubBalance)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Reserved</dt>
                      <dd className="font-medium text-amber-700 dark:text-amber-400">
                        {formatMoney(wallet.reservedBalance)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Spendable</dt>
                      <dd className="font-medium text-foreground">
                        {formatMoney(wallet.availableBalance)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Last Activity</dt>
                      <dd className="text-xs font-mono text-muted-foreground">
                        {formatDate(wallet.lastTransactionAt)}
                      </dd>
                    </div>
                  </dl>
                </div>
              ))}
              desktop={
                <TableSurface id="table-wallet-search-results">
                  <StandardTable className="w-full min-w-[960px] text-xs">
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell
                          className="cursor-pointer select-none py-2 w-[120px]"
                          onClick={() =>
                            handleHeaderSortToggle('handle_asc', 'handle_desc')
                          }
                        >
                          Wallet handle
                          {renderSortIndicator('handle_asc', 'handle_desc')}
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none py-2 min-w-[160px]"
                          onClick={() =>
                            handleHeaderSortToggle('name_asc', 'name_desc')
                          }
                        >
                          User
                          {renderSortIndicator('name_asc', 'name_desc')}
                        </StandardHeadCell>
                        <StandardHeadCell className="py-2 w-[240px]">
                          Contact
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none py-2"
                          onClick={() =>
                            handleHeaderSortToggle(
                              'activity_asc',
                              'activity_desc',
                            )
                          }
                        >
                          Last activity
                          {renderSortIndicator('activity_asc', 'activity_desc')}
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none text-right py-2"
                          onClick={() =>
                            handleHeaderSortToggle(
                              'balance_asc',
                              'balance_desc',
                            )
                          }
                        >
                          Balance
                          {renderSortIndicator('balance_asc', 'balance_desc')}
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none text-right py-2"
                          onClick={() =>
                            handleHeaderSortToggle(
                              'reserved_asc',
                              'reserved_desc',
                            )
                          }
                        >
                          Reserved
                          {renderSortIndicator('reserved_asc', 'reserved_desc')}
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="cursor-pointer select-none text-right py-2"
                          onClick={() =>
                            handleHeaderSortToggle(
                              'spendable_asc',
                              'spendable_desc',
                            )
                          }
                        >
                          Spendable
                          {renderSortIndicator(
                            'spendable_asc',
                            'spendable_desc',
                          )}
                        </StandardHeadCell>
                        <StandardHeadCell className="py-2">
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell className="sticky-actions-head w-[100px] text-right py-2">
                          Actions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                      {filteredAndSortedWallets.map((wallet) => (
                        <tr
                          key={wallet.userId}
                          className="cursor-pointer hover:bg-muted/40"
                          onClick={() => setSelectedWallet(wallet)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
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
                          <td className="px-4 py-2 text-xs font-mono text-muted-foreground whitespace-nowrap">
                            {formatDate(wallet.lastTransactionAt)}
                          </td>
                          <td className="px-4 py-2 text-right text-xs font-medium text-foreground whitespace-nowrap">
                            {formatMoney(wallet.rideHubBalance)}
                          </td>
                          <td className="px-4 py-2 text-right text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                            {formatMoney(wallet.reservedBalance)}
                          </td>
                          <td className="px-4 py-2 text-right text-xs font-semibold text-foreground whitespace-nowrap">
                            {formatMoney(wallet.availableBalance)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <StatusPill
                              status={wallet.isActive ? 'active' : 'inactive'}
                            >
                              {wallet.isActive ? 'Active' : 'Inactive'}
                            </StatusPill>
                          </td>
                          <td
                            className="sticky-actions-cell px-4 py-2 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <RowActionsMenu
                              open={openActionsWalletId === wallet.userId}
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
                                  onSelect: () => setSelectedWallet(wallet),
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

          {data ? (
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
              onPrev={() => setPage((current) => Math.max(1, current - 1))}
              onNext={() =>
                setPage((current) => Math.min(data.totalPages, current + 1))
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
    </>
  );
}
