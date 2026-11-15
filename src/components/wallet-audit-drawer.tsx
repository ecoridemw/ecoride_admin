import { WalletDeallocationPanel } from './wallet-deallocation-panel';
import { WalletAllocationPanel } from './wallet-allocation-panel';
import { useState } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import { RiderDetailsDialog } from './rider-details-dialog';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { getAdminWalletAudit } from '@/api';
import { useDropdownMenu } from '@/hooks/use-dropdown-menu';
import type { AdminWalletSearchItem } from '@/types';
import { adminQueryKeys } from '@/utils/admin-query';
import {
  dateStrToUtcIsoStart,
  formatDate,
  formatMoney,
  formatStatus,
} from '@/utils/formatters';
import { DateInputField } from './date-controls';
import {
  DataPagination,
  MetricCard,
  MetricsGrid,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { SelectorMenu } from './selector-menu';
import { StatusPill } from './status-pill';
import { PaymentInvestigationPanel } from './payment-investigation-panel';
import { useAuth } from '../context/auth-context';
import { hasAnyAdminTier } from '../utils/admin-access';

const transactionTypeOptions = [
  { value: 'all', label: 'All transaction types' },
  { value: 'topup', label: 'Top-ups' },
  { value: 'p2p_transfer_out', label: 'P2P sent' },
  { value: 'p2p_transfer_in', label: 'P2P received' },
  { value: 'ride_spend', label: 'Ride spend' },
  { value: 'refund', label: 'Refunds' },
  {
    value: 'admin_credit_deallocation',
    label: 'Admin credit deallocations',
  },
  { value: 'withdrawal', label: 'Withdrawals' },
];

function utcEndOfDay(value: string): string | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(
    Date.UTC(year, month - 1, day, 23, 59, 59, 999),
  ).toISOString();
}

export function WalletAuditDrawer({
  wallet,
  ledgerContext,
  onClose,
}: {
  wallet: Pick<AdminWalletSearchItem, 'userId' | 'name' | 'email' | 'phone'> & {
    walletHandle?: string;
  };
  onClose: () => void;
  ledgerContext?: { rideId?: string; paymentId?: string };
}) {
  const { user } = useAuth();
  const [investigatingPaymentId, setInvestigatingPaymentId] = useState<
    string | null
  >(null);
  const [deallocationOpen, setDeallocationOpen] = useState(false);
  const [allocationOpen, setAllocationOpen] = useState(false);
  const transactionTypeMenu = useDropdownMenu();
  const [transactionType, setTransactionType] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const auditFilters = {
    ...ledgerContext,
    transactionType,
    fromUtc: dateStrToUtcIsoStart(fromDate),
    toUtc: utcEndOfDay(toDate),
    page,
    pageSize,
  };
  const auditQuery = useQuery({
    queryKey: adminQueryKeys.wallets.audit(wallet.userId, auditFilters),
    queryFn: ({ signal }) =>
      getAdminWalletAudit(
        wallet.userId,
        {
          ...ledgerContext,
          transactionType:
            transactionType === 'all' ? undefined : transactionType,
          fromUtc: auditFilters.fromUtc,
          toUtc: auditFilters.toUtc,
          page,
          pageSize,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  });
  const [isRiderDetailsOpen, setIsRiderDetailsOpen] = useState(false);

  const audit = auditQuery.data;

  if (deallocationOpen) {
    return (
      <WalletDeallocationPanel
        userId={wallet.userId}
        onClose={() => {
          setDeallocationOpen(false);
          void auditQuery.refetch();
        }}
      />
    );
  }

  if (allocationOpen) {
    return (
      <WalletAllocationPanel
        initialRecipient={{
          userId: wallet.userId,
          name: audit?.name ?? wallet.name,
        }}
        onClose={() => {
          setAllocationOpen(false);
          void auditQuery.refetch();
        }}
      />
    );
  }

  return (
    <>
      {investigatingPaymentId && (
        <PaymentInvestigationPanel
          key={investigatingPaymentId}
          paymentId={investigatingPaymentId}
          onClose={() => setInvestigatingPaymentId(null)}
        />
      )}
      <AdminSidePanel
        size="xl"
        labelledBy="wallet-audit-title"
        onClose={onClose}
      >
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="wallet-audit-title"
                className="text-base font-medium text-foreground sm:text-lg"
              >
                {audit?.walletHandle ?? wallet.walletHandle} Wallet Audit
              </h2>
              {/* <span className="badge badge-blue font-mono text-sm">{audit?.walletHandle ?? wallet.walletHandle}</span> */}
              <StatusPill status={audit?.isActive ? 'active' : 'inactive'}>
                {audit?.isActive ? 'Active' : 'Inactive'}
              </StatusPill>
            </div>
            <p className="mt-0 text-xs text-muted-foreground">
              <button
                type="button"
                className="admin-touch-target max-sm:inline-flex max-sm:items-center text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                onClick={(event) => {
                  event.stopPropagation();
                  setIsRiderDetailsOpen(true);
                }}
              >
                {audit?.name || wallet.name || 'Unknown rider'}
              </button>
              {' · '}
              {audit?.email ?? wallet.email ?? 'No email'} ·{' '}
              {audit?.phone ?? wallet.phone ?? 'No phone'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="admin-icon-button admin-touch-target max-sm:w-11"
            aria-label="Close wallet audit"
          >
            <CloseOutlinedIcon sx={{ fontSize: 16 }} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {(ledgerContext?.rideId || ledgerContext?.paymentId) && (
            <p className="break-all text-xs text-muted-foreground">
              Ledger filtered to{' '}
              {ledgerContext.paymentId
                ? `payment ${ledgerContext.paymentId}`
                : `ride ${ledgerContext.rideId}`}
              . Balances, reconciliation and summary breakdown remain
              account-wide.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-green"
              onClick={() => setAllocationOpen(true)}
            >
              Allocate user wallet funds
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setDeallocationOpen(true)}
            >
              Inspect / deallocate unused admin credit
            </button>
          </div>
          {auditQuery.isLoading && !audit ? (
            <div
              className="rounded-md border border-border p-6 text-center text-sm text-muted-foreground max-sm:border-0 max-sm:px-0 max-sm:text-xs"
              role="status"
            >
              Loading wallet audit…
            </div>
          ) : auditQuery.isError ? (
            <div
              className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700 max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:!shadow-none max-sm:text-xs"
              role="alert"
            >
              The wallet audit could not be loaded.
            </div>
          ) : audit ? (
            <>
              <section aria-labelledby="wallet-balances-heading">
                <h3
                  id="wallet-balances-heading"
                  className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2"
                >
                  Live Balances and Reservations
                </h3>
                <MetricsGrid extraClass="border-0 pt-2">
                  <MetricCard
                    label="Cash available to transfer or withdraw"
                    value={formatMoney(audit.rideHubAvailableBalance)}
                  />
                  <MetricCard
                    label="RideHub balance"
                    value={formatMoney(audit.rideHubBalance)}
                  />
                  <MetricCard
                    label="RideHub reserved"
                    value={formatMoney(audit.rideHubReservedBalance)}
                  />
                  <MetricCard
                    label="Referral balance"
                    value={formatMoney(audit.referralBalance)}
                  />
                  <MetricCard
                    label="Referral reserved"
                    value={formatMoney(audit.referralReservedBalance)}
                  />
                  <MetricCard
                    label="Ride credit (non-withdrawable)"
                    value={
                      audit.restrictedCreditBalance == null
                        ? '—'
                        : formatMoney(audit.restrictedCreditBalance)
                    }
                  />
                  <MetricCard
                    label="Ride credit reserved"
                    value={
                      audit.restrictedCreditReservedBalance == null
                        ? '—'
                        : formatMoney(audit.restrictedCreditReservedBalance)
                    }
                  />
                  <MetricCard
                    label="Total"
                    value={formatMoney(audit.totalDisplayedBalance)}
                  />
                </MetricsGrid>
              </section>

              <section
                className={`rounded-md border p-3 max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:!shadow-none dark:max-sm:bg-transparent ${
                  audit.isReconciled
                    ? 'border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/30'
                    : 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30'
                }`}
                aria-label="Wallet reconciliation status"
              >
                <div className="flex items-start gap-2">
                  {audit.isReconciled ? (
                    <VerifiedOutlinedIcon
                      sx={{ fontSize: 16 }}
                      className="mt-0.5 text-green-700"
                    />
                  ) : (
                    <WarningAmberOutlinedIcon
                      sx={{ fontSize: 16 }}
                      className="mt-0.5 text-amber-700"
                    />
                  )}
                  <div>
                    <p className="text-xs font-medium text-foreground sm:text-sm">
                      {audit.isReconciled
                        ? 'Ledger reconciled'
                        : 'Ledger variance requires review'}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Latest ledger balance:{' '}
                      {audit.latestLedgerBalance == null
                        ? 'No ledger entries'
                        : formatMoney(audit.latestLedgerBalance)}
                      {' · '}Variance:{' '}
                      {formatMoney(audit.reconciliationVariance)}
                    </p>
                  </div>
                </div>
              </section>

              <section aria-labelledby="wallet-breakdown-heading">
                <h3
                  id="wallet-breakdown-heading"
                  className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2"
                >
                  Financial Breakdown
                </h3>
                <MetricsGrid extraClass="border-0 pt-2">
                  <MetricCard
                    label="Top-ups"
                    value={formatMoney(audit.breakdown.topUps)}
                  />
                  <MetricCard
                    label="P2P sent"
                    value={formatMoney(audit.breakdown.p2pSent)}
                  />
                  <MetricCard
                    label="P2P received"
                    value={formatMoney(audit.breakdown.p2pReceived)}
                  />
                  <MetricCard
                    label="Ride spend"
                    value={formatMoney(audit.breakdown.rideSpend)}
                  />
                  <MetricCard
                    label="Refunds"
                    value={formatMoney(audit.breakdown.refunds)}
                  />
                  <MetricCard
                    label="Withdrawals"
                    value={formatMoney(audit.breakdown.withdrawals)}
                  />
                </MetricsGrid>
              </section>

              <section
                className="space-y-4"
                aria-labelledby="wallet-trail-heading"
              >
                <div className="flex flex-col gap-2">
                  <div className="min-w-0 flex-1">
                    <h3
                      id="wallet-trail-heading"
                      className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2"
                    >
                      Audit Trail
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Complete chronological wallet ledger with server-side
                      filters.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-row">
                    <SelectorMenu
                      menuRef={transactionTypeMenu.menuRef}
                      isOpen={transactionTypeMenu.isOpen}
                      selectedValue={transactionType}
                      selectedLabel={
                        transactionTypeOptions.find(
                          (option) => option.value === transactionType,
                        )?.label ?? 'All transaction types'
                      }
                      options={transactionTypeOptions}
                      onToggle={transactionTypeMenu.toggleMenu}
                      onSelect={(value) => {
                        setTransactionType(value);
                        setPage(1);
                        transactionTypeMenu.closeMenu();
                      }}
                      wrapperClassName="w-full max-sm:col-span-2 lg:w-52"
                    />
                    <DateInputField
                      label="From"
                      value={fromDate}
                      onChange={(value) => {
                        setFromDate(value);
                        setPage(1);
                      }}
                      containerClassName="w-full lg:w-40"
                      max={toDate || undefined}
                    />
                    <DateInputField
                      label="To"
                      value={toDate}
                      onChange={(value) => {
                        setToDate(value);
                        setPage(1);
                      }}
                      containerClassName="w-full lg:w-40"
                      min={fromDate || undefined}
                    />
                  </div>
                </div>

                {audit.transactions.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground max-sm:border-0 max-sm:px-0 max-sm:text-xs">
                    No wallet transactions match these filters.
                  </div>
                ) : (
                  <ResponsiveDataSurface
                    className="border-0 bg-transparent shadow-none"
                    mobile={audit.transactions.map((transaction) => (
                      <div
                        key={transaction.id}
                        className="admin-mobile-data-card"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <StatusPill status={transaction.type}>
                            {formatStatus(transaction.type)}
                          </StatusPill>
                          <p
                            className={`text-xs font-medium ${
                              transaction.amount >= 0
                                ? 'text-green-600'
                                : 'text-red-600'
                            }`}
                          >
                            {formatMoney(
                              transaction.amount,
                              transaction.currency,
                            )}
                          </p>
                        </div>
                        <p className="mt-2 break-words text-xs text-foreground">
                          {transaction.description}
                        </p>
                        {transaction.metadata ? (
                          <details className="mt-1 text-xs text-muted-foreground">
                            <summary className="admin-touch-target flex cursor-pointer select-none items-center">
                              Ledger Metadata
                            </summary>
                            <pre className="mt-1 whitespace-pre-wrap break-all bg-muted p-2 font-mono text-[11px]">
                              {transaction.metadata}
                            </pre>
                          </details>
                        ) : null}
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <div className="min-w-0">
                            <p className="admin-mobile-stat-label">Occurred</p>
                            <p className="admin-mobile-stat-value font-mono">
                              {formatDate(transaction.createdAt)}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="admin-mobile-stat-label">
                              Balance After
                            </p>
                            <p className="admin-mobile-stat-value font-medium">
                              {formatMoney(
                                transaction.balanceAfter,
                                transaction.currency,
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                          <p className="break-all font-mono">
                            ID {transaction.id}
                          </p>
                          {transaction.rideId ? (
                            <p className="break-all font-mono">
                              Ride {transaction.rideId}
                            </p>
                          ) : null}
                          {transaction.paymentId ? (
                            <p className="break-all font-mono">
                              {hasAnyAdminTier(user, [
                                'admin',
                                'super_admin',
                              ]) ? (
                                <button
                                  type="button"
                                  className="admin-touch-target inline-flex items-center text-left text-primary underline"
                                  onClick={() =>
                                    setInvestigatingPaymentId(
                                      transaction.paymentId!,
                                    )
                                  }
                                >
                                  Investigate payment {transaction.paymentId}
                                </button>
                              ) : (
                                <>Payment {transaction.paymentId}</>
                              )}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                    desktop={
                      <TableSurface>
                        <StandardTable className="min-w-[900px] text-sm">
                          <StandardTableHead>
                            <tr>
                              <StandardHeadCell className="w-[112px]">
                                Occurred
                              </StandardHeadCell>
                              <StandardHeadCell className="w-[212px]">
                                Type
                              </StandardHeadCell>
                              <StandardHeadCell className="w-[224px]">
                                Description
                              </StandardHeadCell>
                              <StandardHeadCell className="text-right w-[112px]">
                                Amount
                              </StandardHeadCell>
                              <StandardHeadCell className="text-right w-[112px]">
                                Balance After
                              </StandardHeadCell>
                              <StandardHeadCell className="w-[160px]">
                                References
                              </StandardHeadCell>
                            </tr>
                          </StandardTableHead>
                          <tbody className="divide-y divide-border">
                            {audit.transactions.map((transaction) => (
                              <tr
                                key={transaction.id}
                                className="hover:bg-muted/40"
                              >
                                <td
                                  data-sort-type="date"
                                  data-sort-value={transaction.createdAt ?? ''}
                                  className="px-4 py-2 text-xs text-muted-foreground font-mono"
                                >
                                  {formatDate(transaction.createdAt)}
                                </td>
                                <td className="px-4 py-2">
                                  <StatusPill status={transaction.type}>
                                    {formatStatus(transaction.type)}
                                  </StatusPill>
                                </td>
                                <td className="px-4 py-2 text-xs text-foreground">
                                  {transaction.description}
                                  {transaction.metadata ? (
                                    <details className="mt-1 text-muted-foreground">
                                      <summary className="cursor-pointer select-none">
                                        Ledger Metadata
                                      </summary>
                                      <pre className="mt-1 max-w-xs whitespace-pre-wrap break-all rounded bg-muted p-2 font-mono text-[10px]">
                                        {transaction.metadata}
                                      </pre>
                                    </details>
                                  ) : null}
                                </td>
                                <td
                                  className={`px-4 py-2 text-right text-xs font-medium ${
                                    transaction.amount >= 0
                                      ? 'text-green-600'
                                      : 'text-red-600'
                                  }`}
                                >
                                  {formatMoney(
                                    transaction.amount,
                                    transaction.currency,
                                  )}
                                </td>
                                <td className="px-4 py-2 text-right text-xs font-medium text-foreground">
                                  {formatMoney(
                                    transaction.balanceAfter,
                                    transaction.currency,
                                  )}
                                </td>
                                <td className="px-4 py-2 text-xs text-muted-foreground">
                                  <p className="font-mono">
                                    ID {transaction.id}
                                  </p>
                                  {transaction.rideId ? (
                                    <p className="font-mono">
                                      Ride {transaction.rideId}
                                    </p>
                                  ) : null}
                                  {transaction.paymentId ? (
                                    <p className="font-mono">
                                      {hasAnyAdminTier(user, [
                                        'admin',
                                        'super_admin',
                                      ]) ? (
                                        <button
                                          type="button"
                                          className="text-left text-primary underline"
                                          onClick={() =>
                                            setInvestigatingPaymentId(
                                              transaction.paymentId!,
                                            )
                                          }
                                        >
                                          Investigate payment{' '}
                                          {transaction.paymentId}
                                        </button>
                                      ) : (
                                        <>Payment {transaction.paymentId}</>
                                      )}
                                    </p>
                                  ) : null}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </StandardTable>
                      </TableSurface>
                    }
                  />
                )}

                <DataPagination
                  page={audit.page}
                  totalPages={audit.totalPages}
                  totalCount={audit.totalTransactions}
                  pageSize={audit.pageSize}
                  canPrev={audit.page > 1}
                  canNext={audit.page < audit.totalPages}
                  onPrev={() => setPage((current) => Math.max(1, current - 1))}
                  onNext={() =>
                    setPage((current) =>
                      Math.min(audit.totalPages, current + 1),
                    )
                  }
                />
              </section>
            </>
          ) : null}
        </div>
      </AdminSidePanel>
      {isRiderDetailsOpen && (
        <RiderDetailsDialog
          riderId={wallet.userId}
          onClose={() => setIsRiderDetailsOpen(false)}
        />
      )}
    </>
  );
}
