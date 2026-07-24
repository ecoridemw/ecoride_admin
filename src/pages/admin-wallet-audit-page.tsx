import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useMemo, useState } from 'react';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import CompareArrowsOutlinedIcon from '@mui/icons-material/CompareArrowsOutlined';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import PeopleOutlineOutlinedIcon from '@mui/icons-material/PeopleOutlineOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import { searchAdminWallets } from '../api';
import {
  DataCard,
  DataPagination,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  WalletAuditDrawer,
} from '../components';
import { useAuth } from '../context/auth-context';
import type { AdminWalletSearchItem } from '../types';
import { hasAnyAdminTier } from '../utils/admin-access';
import { adminQueryKeys } from '../utils/admin-query';
import { formatDate, formatMoney } from '../utils/formatters';

export default function AdminWalletAuditPage() {
  const { user } = useAuth();
  const canAuditWallets = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const [searchInput, setSearchInput] = useState('');
  const deferredSearch = useDeferredValue(searchInput.trim());
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [selectedWallet, setSelectedWallet] =
    useState<AdminWalletSearchItem | null>(null);
  const searchParams = useMemo(
    () => ({
      query: deferredSearch || undefined,
      page,
      pageSize,
    }),
    [deferredSearch, page],
  );

  const walletsQuery = useQuery({
    queryKey: adminQueryKeys.wallets.search(searchParams),
    queryFn: () => searchAdminWallets(searchParams),
    placeholderData: keepPreviousData,
    enabled: canAuditWallets,
  });

  if (!canAuditWallets) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Wallet Audit"
          subtitle="This workspace is available to finance administrators."
        />
        <div className="admin-panel p-8 text-center text-sm text-muted-foreground">
          You do not have permission to inspect user wallets.
        </div>
      </div>
    );
  }

  const data = walletsQuery.data;
  const metrics = data?.metrics;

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
          <div className="relative">
            <label htmlFor="wallet-audit-search" className="sr-only">
              Search wallets
            </label>
            <input
              id="wallet-audit-search"
              type="search"
              value={searchInput}
              onChange={event => {
                setSearchInput(event.target.value);
                setPage(1);
              }}
              placeholder="Search wallet handle, user name, phone, or email"
              className="input-corporate rounded-full"
              style={{ paddingLeft: '2.6rem' }}
            />
            <SearchOutlinedIcon
              sx={{ fontSize: 16 }}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
          </div>

          {walletsQuery.isLoading && !data ? (
            <div
              className="rounded-md border border-border p-8 text-center text-sm text-muted-foreground"
              role="status"
            >
              Loading wallets…
            </div>
          ) : walletsQuery.isError ? (
            <div
              className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              role="alert"
            >
              Wallet search is currently unavailable.
            </div>
          ) : (data?.wallets.length ?? 0) === 0 ? (
            <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No wallets match this search.
            </div>
          ) : (
            <ResponsiveDataSurface
              mobile={data?.wallets.map(wallet => (
                <button
                  key={wallet.userId}
                  type="button"
                  onClick={() => setSelectedWallet(wallet)}
                  className="block w-full p-4 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-semibold text-primary">
                        {wallet.walletHandle}
                      </p>
                      <p className="truncate text-sm font-medium text-foreground">
                        {wallet.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {wallet.email ?? wallet.phone ?? 'No contact details'}
                      </p>
                    </div>
                    <StatusPill status={wallet.isActive ? 'active' : 'inactive'}>
                      {wallet.isActive ? 'Active' : 'Inactive'}
                    </StatusPill>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Balance</dt>
                      <dd className="font-medium text-foreground">
                        {formatMoney(wallet.rideHubBalance)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Reserved</dt>
                      <dd className="font-medium text-foreground">
                        {formatMoney(wallet.reservedBalance)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Spendable</dt>
                      <dd className="font-medium text-foreground">
                        {formatMoney(wallet.availableBalance)}
                      </dd>
                    </div>
                  </dl>
                </button>
              ))}
              desktop={
                <StandardTable className="min-w-[980px] text-sm">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell>Wallet handle</StandardHeadCell>
                      <StandardHeadCell>User</StandardHeadCell>
                      <StandardHeadCell>Contact</StandardHeadCell>
                      <StandardHeadCell className="text-right">Balance</StandardHeadCell>
                      <StandardHeadCell className="text-right">Reserved</StandardHeadCell>
                      <StandardHeadCell className="text-right">Spendable</StandardHeadCell>
                      <StandardHeadCell>Status</StandardHeadCell>
                      <StandardHeadCell>Last activity</StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {data?.wallets.map(wallet => (
                      <tr
                        key={wallet.userId}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => setSelectedWallet(wallet)}
                        onKeyDown={event => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setSelectedWallet(wallet);
                          }
                        }}
                        tabIndex={0}
                        aria-label={`Audit wallet ${wallet.walletHandle}`}
                      >
                        <td className="px-4 py-2 font-mono text-sm font-semibold text-primary">
                          {wallet.walletHandle}
                        </td>
                        <td className="px-4 py-2 text-sm font-medium text-foreground">
                          {wallet.name}
                        </td>
                        <td className="px-4 py-2 text-xs text-muted-foreground">
                          <p>{wallet.email ?? '—'}</p>
                          <p>{wallet.phone ?? '—'}</p>
                        </td>
                        <td className="px-4 py-2 text-right font-medium text-foreground">
                          {formatMoney(wallet.rideHubBalance)}
                        </td>
                        <td className="px-4 py-2 text-right text-amber-700">
                          {formatMoney(wallet.reservedBalance)}
                        </td>
                        <td className="px-4 py-2 text-right font-medium text-foreground">
                          {formatMoney(wallet.availableBalance)}
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill
                            status={wallet.isActive ? 'active' : 'inactive'}
                          >
                            {wallet.isActive ? 'Active' : 'Inactive'}
                          </StatusPill>
                        </td>
                        <td className="px-4 py-2 text-xs text-muted-foreground">
                          {formatDate(wallet.lastTransactionAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              }
            />
          )}

          {data ? (
            <DataPagination
              page={data.page}
              totalPages={data.totalPages}
              totalCount={data.totalCount}
              pageSize={data.pageSize}
              canPrev={data.page > 1}
              canNext={data.page < data.totalPages}
              onPrev={() => setPage(current => Math.max(1, current - 1))}
              onNext={() =>
                setPage(current => Math.min(data.totalPages, current + 1))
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
