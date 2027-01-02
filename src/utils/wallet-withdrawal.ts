import type {
  AdminTransaction,
  CriticalityCase,
  WalletWithdrawal,
} from '../types';
import { formatMoney, formatStatus } from './formatters';
import {
  showsRefundOf,
  type MoneyProof,
  type MoneyRecord,
} from './money-request';

/** Nothing more can happen to this payment. Every other status, also one that we do not know, can still change. */
export const isFinalStatus = (status?: string | null) =>
  ['succeeded', 'failed', 'cancelled'].includes(status ?? '');

/** The provider can still pay it out, so the money must not go out a second time. */
export const isPayoutOpen = ({ status }: { status: string }) =>
  !isFinalStatus(status);

/** The withdrawals of one case among the transactions that our server found, whoever sent them. */
export const withdrawalsOfCase = (
  transactions: AdminTransaction[],
  caseId: string,
) =>
  transactions.filter(
    (transaction) =>
      transaction.sourceType === 'wallet_withdrawal' &&
      transaction.criticalityCaseId === caseId,
  );

export type CaseRefund = Pick<
  CriticalityCase,
  'refundId' | 'refundStatus' | 'readAt'
>;

/** What the case says about its refund. */
export const refundProof = (item: CaseRefund): MoneyProof => ({
  readAt: item.readAt ?? 0,
  id: item.refundId,
  isFinal: isFinalStatus(item.refundStatus),
});

/**
 * What our server has for an open withdrawal: the one that it named in its answer, or that the case names. Only the
 * list knows its status. We ask for the list after every press and answer.
 */
export const withdrawalProof = (
  request: MoneyRecord,
  item: Pick<CriticalityCase, 'withdrawalId' | 'readAt'>,
  withdrawals: AdminTransaction[],
): MoneyProof => {
  const idOf = ({ id }: AdminTransaction) => id.replace('withdrawal:', '');
  const named = request.answerId ?? item.withdrawalId;
  // The list can be newer than the case. Then we wait until the case names it.
  const isNew = showsRefundOf(request, named);
  const id = isNew
    ? named
    : withdrawals.map(idOf).find((one) => one !== request.before);
  return {
    readAt: item.readAt ?? 0,
    id,
    isFinal:
      isNew &&
      withdrawals.some((one) => idOf(one) === id && !isPayoutOpen(one)),
  };
};

/** What decides a withdrawal. Another value means another withdrawal. */
export const withdrawalInstruction = (
  item: CriticalityCase,
  provider: string,
) => ({
  caseId: item.id,
  caseNumber: String(item.caseNumber),
  provider: provider.trim().toLowerCase(),
  // Our server pays to the phone number of the rider.
  destination: item.maskedPhone ?? '',
});

/**
 * Which money actions a case can offer. While a refund or a withdrawal has no clear result, there is no other one,
 * and a case has one withdrawal at most.
 */
export function caseMoneyRules({
  item,
  withdrawals,
  canHaveWithdrawal,
  openWithdrawal,
  hasOpenRefund,
}: {
  item: CriticalityCase;
  /** What our server has for this case, or `null` while we do not know. */
  withdrawals: AdminTransaction[] | null;
  /** The case allows a withdrawal, so another administrator can have sent one. */
  canHaveWithdrawal: boolean;
  /** The open withdrawal of the rider in this browser, also for another case. */
  openWithdrawal: MoneyRecord | null;
  hasOpenRefund: boolean;
}) {
  const isOpenHere = openWithdrawal?.instruction.caseId === item.id;
  const hasWithdrawal = Boolean(item.withdrawalId || withdrawals?.length);
  const isWithdrawalOpen =
    isOpenHere ||
    (hasWithdrawal && (!withdrawals?.length || withdrawals.some(isPayoutOpen)));
  const hasUnclearRefund = Boolean(
    item.refundId && !isFinalStatus(item.refundStatus),
  );
  const canWithdrawAtAll =
    withdrawals !== null &&
    !hasWithdrawal &&
    !hasOpenRefund &&
    !hasUnclearRefund;

  return {
    isOpenHere,
    hasWithdrawal,
    hasUnclearRefund,
    canRefund:
      !isWithdrawalOpen &&
      !hasUnclearRefund &&
      (withdrawals !== null || !canHaveWithdrawal),
    canWithdraw: canWithdrawAtAll && !openWithdrawal,
    canRepeatWithdrawal:
      canWithdrawAtAll &&
      isOpenHere &&
      openWithdrawal.instruction.destination === (item.maskedPhone ?? ''),
  };
}

/** What our server answered to a withdrawal. */
export function withdrawalOutcome(
  withdrawal: WalletWithdrawal,
  isRepeat: boolean,
): string {
  const amount = formatMoney(withdrawal.grossAmount, withdrawal.currency);
  const start = isRepeat
    ? `Our server has one withdrawal of ${amount} to ${withdrawal.providerCode} for all our tries.`
    : `Withdrawal of ${amount} to ${withdrawal.providerCode} recorded.`;
  return `${start} ${withdrawalState(withdrawal.status)}`;
}

const withdrawalState = (status: string) =>
  status === 'succeeded'
    ? 'The provider has paid it out.'
    : status === 'failed'
      ? 'The payout failed, and the money is back in the wallet.'
      : isFinalStatus(status)
        ? `Status: ${formatStatus(status)}.`
        : 'The provider has not confirmed the payout yet. Do not send it again.';

/** The withdrawals that a case has, as text. */
export const caseWithdrawalText = (withdrawals: AdminTransaction[]) =>
  withdrawals
    .map(
      ({ amount, currency, providerCode, status }) =>
        `This case has a withdrawal of ${formatMoney(amount, currency)} to ${providerCode ?? 'the rider'}. ${withdrawalState(status)}`,
    )
    .join(' ');
