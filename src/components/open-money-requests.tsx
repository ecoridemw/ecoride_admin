import type { UseQueryResult } from '@tanstack/react-query';
import type { AdminWalletAudit } from '../types';
import { formatDate, formatMoney } from '../utils/formatters';
import type { OpenMoneyRequest } from '../utils/money-request';
import { withdrawalEntries } from '../utils/wallet-withdrawal';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from './data-page-primitives';
import { DetailItem } from './detail-item';
import { InlineNotice } from './inline-notice';

/** Withdrawals without a clear answer, with the wallet as our server has it now. */
export function OpenWithdrawals({
  requests,
  wallet,
  onNotInWallet,
}: {
  requests: OpenMoneyRequest[];
  wallet: UseQueryResult<AdminWalletAudit>;
  /** We checked the wallet: these withdrawals, which our server refused, are not in it. */
  onNotInWallet: (refused: OpenMoneyRequest[]) => void;
}) {
  const isLoaded = wallet.isSuccess && !wallet.isFetching;
  const entries = withdrawalEntries(wallet.data).slice(0, 5);
  const refused = requests.filter((request) => request.conflict);

  return (
    <section
      aria-label="Withdrawals without a final answer"
      className="mt-4 border-t border-border pt-3"
    >
      <InlineNotice
        tone="warning"
        title={requests.map((request) => (
          <span
            key={request.key}
            className="block"
          >
            {request.recorded
              ? 'The provider has not confirmed'
              : "We don't know whether"}{' '}
            the withdrawal of {formatMoney(request.amount)} from{' '}
            {formatDate(new Date(request.startedAt).toISOString())}{' '}
            {request.recorded ? 'yet. Do not send it again.' : 'worked.'}
          </span>
        ))}
        action={
          wallet.isError && !wallet.isFetching
            ? { label: 'Load the wallet', onClick: () => void wallet.refetch() }
            : undefined
        }
        onDismiss={
          isLoaded && refused.length ? () => onNotInWallet(refused) : undefined
        }
        dismissLabel="Not in the wallet"
      >
        {isLoaded
          ? 'Check the wallet below. The same amount again continues the same withdrawal: our server does not make a second one. Another amount is a separate withdrawal.'
          : wallet.isError && !wallet.isFetching
            ? 'The wallet could not be loaded. We can withdraw again after it has loaded.'
            : 'We are loading the wallet. We can withdraw again after that.'}
      </InlineNotice>
      {isLoaded ? (
        <>
          <div className="mt-3">
            <DetailItem
              label="Available in the wallet"
              value={formatMoney(wallet.data.rideHubAvailableBalance)}
            />
          </div>
          <h3 className="admin-section-heading mb-2 mt-3">Last withdrawals</h3>
          {entries.length ? (
            <TableSurface>
              <StandardTable className="w-full text-xs">
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell sortable={false}>
                      Recorded
                    </StandardHeadCell>
                    <StandardHeadCell sortable={false}>What</StandardHeadCell>
                    <StandardHeadCell
                      numeric
                      sortable={false}
                    >
                      Amount
                    </StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="px-4 py-2 font-mono">
                        {formatDate(entry.createdAt)}
                      </td>
                      <td className="px-4 py-2">
                        {entry.type === 'withdrawal_release'
                          ? 'Paid back to the wallet'
                          : entry.description}
                      </td>
                      <td className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}>
                        {formatMoney(Math.abs(entry.amount), entry.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          ) : (
            <p className="py-3 text-xs text-muted-foreground">
              This wallet has no recent withdrawals.
            </p>
          )}
        </>
      ) : null}
    </section>
  );
}

/** A refund without a clear answer, after the case was loaded again and shows no refund. */
export function OpenRefund({
  request,
  destination,
  isCaseLoaded,
}: {
  request: OpenMoneyRequest;
  destination: string;
  isCaseLoaded: boolean;
}) {
  return (
    <InlineNotice
      tone="warning"
      className="mt-3"
      title={`We don't know whether the refund to ${destination} from ${formatDate(new Date(request.startedAt).toISOString())} worked.`}
    >
      {isCaseLoaded
        ? 'The case does not show it yet. The same refund again continues this one: our server does not make a second one.'
        : 'We are loading the case. We can refund again after that.'}
    </InlineNotice>
  );
}
