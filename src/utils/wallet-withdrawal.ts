import type { AdminWalletAudit, WalletWithdrawal } from '../types';
import { formatDate, formatMoney, formatStatus } from './formatters';
import type { OpenMoneyRequest } from './money-request';

/** The withdrawals in a wallet's history and the ones that were paid back, newest first. */
export const withdrawalEntries = (audit?: AdminWalletAudit) =>
  (audit?.transactions ?? []).filter(({ type }) =>
    ['withdrawal', 'withdrawal_release'].includes(type),
  );

/** The ids of the withdrawals in a wallet's history. */
export const withdrawalIds = (audit?: AdminWalletAudit): string[] =>
  withdrawalEntries(audit).flatMap(({ metadata }) => {
    try {
      const id: unknown = JSON.parse(metadata ?? 'null')?.withdrawalId;
      return typeof id === 'string' ? [id] : [];
    } catch {
      return [];
    }
  });

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * True when a refused withdrawal is not in the wallet's history. We allow for a wrong clock on this computer: a
 * withdrawal of the same amount up to a day before the try keeps the question open.
 */
export const isNotInHistory = (
  request: OpenMoneyRequest,
  audit: AdminWalletAudit,
) =>
  !withdrawalEntries(audit).some(
    ({ type, amount, createdAt }) =>
      type === 'withdrawal' &&
      Math.abs(amount) === request.amount &&
      new Date(createdAt).getTime() > request.startedAt - DAY_MS,
  );

/** The provider can still pay it out, so the money must not go out a second time. */
export const isPayoutOpen = ({ status }: WalletWithdrawal) =>
  ['reserved', 'submitted', 'processing', 'unknown'].includes(status);

const isSame = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** What our server says about a withdrawal, and whether it is the one of an earlier try. */
export function withdrawalOutcome(
  withdrawal: WalletWithdrawal,
  {
    provider,
    isRepeat,
    knownIds,
  }: { provider: string; isRepeat: boolean; knownIds: string[] },
): string {
  const amount = formatMoney(withdrawal.grossAmount, withdrawal.currency);
  const start = !isRepeat
    ? `Withdrawal of ${amount} to ${withdrawal.providerCode} recorded.`
    : knownIds.includes(withdrawal.id)
      ? `Our server already had this withdrawal of ${amount} to ${withdrawal.providerCode} from ${formatDate(withdrawal.requestedAt)}. It did not make a second one.`
      : `Our server has one withdrawal of ${amount} to ${withdrawal.providerCode} for all our tries, from ${formatDate(withdrawal.requestedAt)}.`;
  const otherProvider = isSame(withdrawal.providerCode, provider)
    ? ''
    : ` It did not go to ${provider.trim()}.`;
  const state =
    withdrawal.status === 'succeeded'
      ? 'The provider has paid it out.'
      : withdrawal.status === 'failed'
        ? 'The payout failed, and the money is back in the wallet.'
        : isPayoutOpen(withdrawal)
          ? 'The provider has not confirmed the payout yet. Do not send it again.'
          : `Status: ${formatStatus(withdrawal.status)}.`;
  return `${start}${otherProvider} ${state}`;
}
