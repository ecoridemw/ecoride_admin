import { formatMoney, formatStatus } from './formatters';
import type { MoneyInstruction } from './money-request';

/** The actions that can close linked cases, as our server names them. */
export type CaseAction =
  'credit_topup' | 'refund_to_source' | 'refund_to_wallet' | 'resolve';

export const CASE_ACTION_NAMES: Record<string, string> = {
  credit_topup: 'Credit top-up',
  refund_to_source: 'Refund to source',
  refund_to_wallet: 'Refund to wallet',
  wallet_withdrawal: 'Manual wallet withdrawal',
  resolve: 'Resolve',
};

export interface CaseReason {
  code: string;
  text: string;
}

export interface RelatedCase {
  id: string;
  caseNumber: number;
  category: string;
  severity: string;
  status: string;
  /** Shown only when the case belongs to another person than the open one. */
  userName?: string | null;
  samePerson?: boolean;
  amountAtRisk?: number | null;
  currency: string;
  /** What both cases are about. Null when our team linked them by hand. */
  inCommon: 'payment' | 'refund' | 'withdrawal' | 'ride' | 'person' | null;
  /** How many other cases are in its group. */
  linkedCaseCount?: number;
  /** Whether the action that we asked about can close it. Null when we asked about none. */
  canClose?: boolean | null;
  reason?: CaseReason | null;
  /** Only for a case whose guided review has started. */
  playbookRevision?: number | null;
}

export interface RelatedCases {
  linked: RelatedCase[];
  suggested: RelatedCase[];
  /** How many more suggestions there are. */
  moreSuggested?: number;
  /** The case itself, for the action that we asked about. */
  self?: Pick<RelatedCase, 'canClose' | 'reason' | 'playbookRevision'> | null;
  /** What this action moves. Our server calculates the amount and knows the number. */
  money?: {
    amount?: number | null;
    currency: string;
    maskedDestination?: string | null;
  } | null;
}

/** What an action did to one case. */
export interface CaseOutcome {
  id: string;
  caseNumber: number;
  outcome: 'closed' | 'waiting' | 'open';
  reason?: CaseReason | null;
}

/** The action and the case that closed a case, or that it waits for. */
export interface CaseClosing {
  action: string;
  caseId: string;
  caseNumber: number;
  by?: string | null;
  at: string;
}

export interface CaseToClose {
  caseId: string;
  playbookRevision?: number;
}

/** What the person saw in the last step. Our server refuses when it is no longer true. */
export interface CaseStep {
  closeCases: CaseToClose[];
  expectedAmount?: number;
  expectedDestination?: string;
}

/** The new sentences of this page. Our server sends its own ones with its answers. */
export const CASE_TEXTS = {
  alreadyChosen: 'Cases about the same payment are already chosen.',
  amountUnknown:
    'We do not know the amount or the number, so we cannot send this here.',
  caseNotReopened: 'The case could not be reopened. Try again.',
  caseNotUnlinked: 'The case could not be unlinked. Try again.',
  casesNotLinked: 'The cases could not be linked. Try again.',
  casesNotLoaded: 'The cases could not be loaded.',
  comeAlong: (count: number | undefined) =>
    count
      ? `Its ${count} linked ${count === 1 ? 'case comes' : 'cases come'} along.`
      : null,
  linksNotLoaded: 'The linked cases could not be loaded.',
  more: (count: number) => `${count} more. Use “Find a case”.`,
  noMoneyMoved: 'No money moved.',
  noMoneyMoves: 'No money moves.',
  reopen: 'Only this case opens again. No money moves.',
  topUpNotCredited: 'The top-up could not be credited. Try again.',
  unlink: (caseNumber: number) =>
    `CR-${caseNumber} leaves this group. Every case keeps its status.`,
  waiting:
    'The cases close when our payment provider confirms the payment. If it fails, they stay open.',
};

export const isCaseClosed = (status: string) =>
  ['resolved', 'dismissed'].includes(status);

export const inCommonText = ({ inCommon }: Pick<RelatedCase, 'inCommon'>) =>
  inCommon ? formatStatus(inCommon) : 'Linked by hand';

export const caseAmountText = ({
  amountAtRisk,
  currency,
}: Pick<RelatedCase, 'amountAtRisk' | 'currency'>) =>
  amountAtRisk == null ? '—' : formatMoney(amountAtRisk, currency);

export const caseNumbers = (items: { caseNumber: number }[]) =>
  items.map(({ caseNumber }) => `CR-${caseNumber}`).join(', ');

/** Cases about the same money. An action chooses them for us, and a person chooses every other one. */
const isSameMoney = ({ inCommon }: RelatedCase) =>
  inCommon === 'payment' || inCommon === 'refund' || inCommon === 'withdrawal';

/** Open cases that an action can close too: our linked ones, and those about the same money before we link them. */
export const casesForAction = (related: RelatedCases | undefined) =>
  [
    ...(related?.linked ?? []),
    ...(related?.suggested ?? []).filter(isSameMoney),
  ].filter(({ status }) => !isCaseClosed(status));

export const isChosenCase = (
  item: RelatedCase,
  choices: Record<string, boolean>,
  sent?: CaseStep,
) =>
  sent
    ? sent.closeCases.some(({ caseId }) => caseId === item.id)
    : item.canClose === true && (choices[item.id] ?? isSameMoney(item));

/** The list belongs to the key of the action, so it always has the same order. */
export const caseStep = (
  items: Pick<RelatedCase, 'id' | 'playbookRevision'>[],
  money?: RelatedCases['money'],
): CaseStep => ({
  closeCases: items
    .map(({ id, playbookRevision }) => ({
      caseId: id,
      ...(playbookRevision == null ? {} : { playbookRevision }),
    }))
    .sort((a, b) => (a.caseId < b.caseId ? -1 : 1)),
  ...(money?.amount == null ? {} : { expectedAmount: money.amount }),
  ...(money?.maskedDestination
    ? { expectedDestination: money.maskedDestination }
    : {}),
});

/** Kept with an open payment of this browser, because a repeat must say exactly the same. */
export const stepInstruction = (
  step: CaseStep | undefined,
): MoneyInstruction => (step ? { step: JSON.stringify(step) } : {});

/** What an open payment already said. Undefined when nothing was sent, or when it was sent without this step. */
export const sentStep = (
  record: { instruction: MoneyInstruction } | null | undefined,
): CaseStep | undefined => {
  try {
    const step: unknown = JSON.parse(record?.instruction.step ?? 'null');
    return step && Array.isArray((step as CaseStep).closeCases)
      ? (step as CaseStep)
      : undefined;
  } catch {
    return undefined;
  }
};
