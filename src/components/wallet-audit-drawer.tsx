import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { getAdminWalletAudit } from '../api';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { AdminWalletSearchItem } from '../types';
import { adminQueryKeys } from '../utils/admin-query';
import {
  dateStrToUtcIsoStart,
  formatDate,
  formatMoney,
  formatStatus,
} from '../utils/formatters';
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
import { SelectorMenu } from './selector-menu';
import { StatusPill } from './status-pill';

const transactionTypeOptions = [
  { value: 'all', label: 'All transaction types' },
  { value: 'topup', label: 'Top-ups' },
  { value: 'p2p_transfer_out', label: 'P2P sent' },
  { value: 'p2p_transfer_in', label: 'P2P received' },
  { value: 'ride_spend', label: 'Ride spend' },
  { value: 'refund', label: 'Refunds' },
  { value: 'withdrawal', label: 'Withdrawals' },
];

function utcEndOfDay(value: string): string | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999)).toISOString();
}

export function WalletAuditDrawer({
  wallet,
  onClose,
}: {
  wallet: AdminWalletSearchItem;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const transactionTypeMenu = useDropdownMenu();
  const [transactionType, setTransactionType] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const auditFilters = {
    transactionType,
    fromUtc: dateStrToUtcIsoStart(fromDate),
    toUtc: utcEndOfDay(toDate),
    page,
    pageSize,
  };
  const auditQuery = useQuery({
    queryKey: adminQueryKeys.wallets.audit(wallet.userId, auditFilters),
    queryFn: () =>
      getAdminWalletAudit(wallet.userId, {
        transactionType:
          transactionType === 'all' ? undefined : transactionType,
        fromUtc: auditFilters.fromUtc,
        toUtc: auditFilters.toUtc,
        page,
        pageSize,
      }),
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const audit = auditQuery.data;

  return createPortal(
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 cursor-default bg-black/45"
        onClick={onClose}
        aria-label="Close wallet audit"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-audit-title"
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-5xl flex-col overflow-hidden border-l border-border bg-card shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="wallet-audit-title"
                className="text-lg font-semibold text-foreground"
              >
                Wallet audit
              </h2>
              <span className="badge badge-blue font-mono text-xs">
                {audit?.walletHandle ?? wallet.walletHandle}
              </span>
              <StatusPill status={audit?.isActive ? 'active' : 'inactive'}>
                {audit?.isActive ? 'Active' : 'Inactive'}
              </StatusPill>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {audit?.name ?? wallet.name} · {audit?.email ?? wallet.email ?? 'No email'} ·{' '}
              {audit?.phone ?? wallet.phone ?? 'No phone'}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="admin-icon-button"
            aria-label="Close wallet audit"
          >
            <CloseOutlinedIcon sx={{ fontSize: 16 }} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {auditQuery.isLoading && !audit ? (
            <div
              className="rounded-md border border-border p-8 text-center text-sm text-muted-foreground"
              role="status"
            >
              Loading wallet audit…
            </div>
          ) : auditQuery.isError ? (
            <div
              className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              role="alert"
            >
              The wallet audit could not be loaded.
            </div>
          ) : audit ? (
            <>
              <section aria-labelledby="wallet-balances-heading">
                <h3
                  id="wallet-balances-heading"
                  className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Live balances and reservations
                </h3>
                <MetricsGrid>
                  <MetricCard label="Spendable" value={formatMoney(audit.rideHubAvailableBalance)} />
                  <MetricCard label="RideHub balance" value={formatMoney(audit.rideHubBalance)} />
                  <MetricCard label="RideHub reserved" value={formatMoney(audit.rideHubReservedBalance)} />
                  <MetricCard label="Referral balance" value={formatMoney(audit.referralBalance)} />
                  <MetricCard label="Referral reserved" value={formatMoney(audit.referralReservedBalance)} />
                  <MetricCard label="Displayed total" value={formatMoney(audit.totalDisplayedBalance)} />
                </MetricsGrid>
              </section>

              <section
                className={`rounded-md border p-3 ${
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
                    <p className="text-sm font-semibold text-foreground">
                      {audit.isReconciled
                        ? 'Ledger reconciled'
                        : 'Ledger variance requires review'}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Latest ledger balance:{' '}
                      {audit.latestLedgerBalance == null
                        ? 'No ledger entries'
                        : formatMoney(audit.latestLedgerBalance)}
                      {' · '}Variance: {formatMoney(audit.reconciliationVariance)}
                    </p>
                  </div>
                </div>
              </section>

              <section aria-labelledby="wallet-breakdown-heading">
                <h3
                  id="wallet-breakdown-heading"
                  className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Financial breakdown
                </h3>
                <MetricsGrid>
                  <MetricCard label="Top-ups" value={formatMoney(audit.breakdown.topUps)} />
                  <MetricCard label="P2P sent" value={formatMoney(audit.breakdown.p2pSent)} />
                  <MetricCard label="P2P received" value={formatMoney(audit.breakdown.p2pReceived)} />
                  <MetricCard label="Ride spend" value={formatMoney(audit.breakdown.rideSpend)} />
                  <MetricCard label="Refunds" value={formatMoney(audit.breakdown.refunds)} />
                  <MetricCard label="Withdrawals" value={formatMoney(audit.breakdown.withdrawals)} />
                </MetricsGrid>
              </section>

              <section className="space-y-3" aria-labelledby="wallet-trail-heading">
                <div className="flex flex-col gap-2 lg:flex-row lg:items-end">
                  <div className="min-w-0 flex-1">
                    <h3
                      id="wallet-trail-heading"
                      className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                    >
                      Audit trail
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Complete chronological wallet ledger with server-side filters.
                    </p>
                  </div>
                  <SelectorMenu
                    menuRef={transactionTypeMenu.menuRef}
                    isOpen={transactionTypeMenu.isOpen}
                    selectedValue={transactionType}
                    selectedLabel={
                      transactionTypeOptions.find(
                        option => option.value === transactionType,
                      )?.label ?? 'All transaction types'
                    }
                    options={transactionTypeOptions}
                    onToggle={transactionTypeMenu.toggleMenu}
                    onSelect={value => {
                      setTransactionType(value);
                      setPage(1);
                      transactionTypeMenu.closeMenu();
                    }}
                    wrapperClassName="w-full lg:w-52"
                  />
                  <DateInputField
                    label="From"
                    value={fromDate}
                    onChange={value => {
                      setFromDate(value);
                      setPage(1);
                    }}
                    containerClassName="w-full lg:w-40"
                    max={toDate || undefined}
                  />
                  <DateInputField
                    label="To"
                    value={toDate}
                    onChange={value => {
                      setToDate(value);
                      setPage(1);
                    }}
                    containerClassName="w-full lg:w-40"
                    min={fromDate || undefined}
                  />
                </div>

                {audit.transactions.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                    No wallet transactions match these filters.
                  </div>
                ) : (
                  <TableSurface>
                    <StandardTable className="min-w-[900px] text-sm">
                      <StandardTableHead>
                        <tr>
                          <StandardHeadCell>Occurred</StandardHeadCell>
                          <StandardHeadCell>Type</StandardHeadCell>
                          <StandardHeadCell>Description</StandardHeadCell>
                          <StandardHeadCell className="text-right">Amount</StandardHeadCell>
                          <StandardHeadCell className="text-right">Balance after</StandardHeadCell>
                          <StandardHeadCell>References</StandardHeadCell>
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border">
                        {audit.transactions.map(transaction => (
                          <tr key={transaction.id} className="hover:bg-muted/40">
                            <td className="px-4 py-2 text-xs text-muted-foreground">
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
                                    Ledger metadata
                                  </summary>
                                  <pre className="mt-1 max-w-xs whitespace-pre-wrap break-all rounded bg-muted p-2 font-mono text-[10px]">
                                    {transaction.metadata}
                                  </pre>
                                </details>
                              ) : null}
                            </td>
                            <td
                              className={`px-4 py-2 text-right text-sm font-medium ${
                                transaction.amount >= 0
                                  ? 'text-green-700'
                                  : 'text-red-700'
                              }`}
                            >
                              {formatMoney(transaction.amount, transaction.currency)}
                            </td>
                            <td className="px-4 py-2 text-right text-sm text-foreground">
                              {formatMoney(
                                transaction.balanceAfter,
                                transaction.currency,
                              )}
                            </td>
                            <td className="px-4 py-2 text-xs text-muted-foreground">
                              <p className="font-mono">ID {transaction.id}</p>
                              {transaction.rideId ? (
                                <p className="font-mono">Ride {transaction.rideId}</p>
                              ) : null}
                              {transaction.paymentId ? (
                                <p className="font-mono">
                                  Payment {transaction.paymentId}
                                </p>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                )}

                <DataPagination
                  page={audit.page}
                  totalPages={audit.totalPages}
                  totalCount={audit.totalTransactions}
                  pageSize={audit.pageSize}
                  canPrev={audit.page > 1}
                  canNext={audit.page < audit.totalPages}
                  onPrev={() => setPage(current => Math.max(1, current - 1))}
                  onNext={() =>
                    setPage(current => Math.min(audit.totalPages, current + 1))
                  }
                />
              </section>
            </>
          ) : null}
        </div>
      </aside>
    </>,
    document.body,
  );
}
