import { describe, expect, it } from 'vitest';
import type {
  AdminTransaction,
  CriticalityCase,
  WalletWithdrawal,
} from '../types';
import { endOf, type MoneyRecord } from './money-request';
import {
  caseMoneyRules,
  caseWithdrawalText,
  withdrawalInstruction,
  withdrawalProof,
  withdrawalOutcome,
  withdrawalsOfCase,
} from './wallet-withdrawal';

const item = {
  id: 'c1',
  caseNumber: 12,
  maskedPhone: '*** 001',
} as unknown as CriticalityCase;
const recorded = (status: string, change: Partial<AdminTransaction> = {}) =>
  ({
    id: 'withdrawal:w1',
    sourceType: 'wallet_withdrawal',
    criticalityCaseId: 'c1',
    status,
    amount: 1000,
    currency: 'MWK',
    providerCode: 'airtel',
    ...change,
  }) as AdminTransaction;
const open = (change: Partial<CriticalityCase> = {}): MoneyRecord => ({
  key: 'k1',
  amount: 1000,
  instruction: withdrawalInstruction({ ...item, ...change }, ' Airtel '),
  v: 2,
  startedAt: 1,
  changedAt: 1,
  tries: [{ id: 't1', at: 1, state: 'unknown' }],
});
const rules = (change: Partial<Parameters<typeof caseMoneyRules>[0]> = {}) =>
  caseMoneyRules({
    item,
    withdrawals: [],
    canHaveWithdrawal: true,
    openWithdrawal: null,
    hasOpenRefund: false,
    ...change,
  });
const NOTHING = {
  canRefund: false,
  canWithdraw: false,
  canRepeatWithdrawal: false,
};

describe('caseMoneyRules', () => {
  it('offers a refund and a withdrawal when nothing is open', () => {
    expect(rules()).toMatchObject({
      canRefund: true,
      canWithdraw: true,
      canRepeatWithdrawal: false,
    });
  });

  it('offers no payment before we know which withdrawals our server has', () => {
    expect(rules({ withdrawals: null })).toMatchObject(NOTHING);
    // A case without withdrawals has nothing to look up.
    expect(
      rules({ withdrawals: null, canHaveWithdrawal: false }).canRefund,
    ).toBe(true);
  });

  it.each(['reserved', 'processing', 'unknown', 'a new status'])(
    'offers nothing while the withdrawal of another administrator is %s',
    (status) => {
      expect(rules({ withdrawals: [recorded(status)] })).toMatchObject(NOTHING);
    },
  );

  it.each(['succeeded', 'failed', 'cancelled'])(
    'offers no second withdrawal after one that is %s, but a refund',
    (status) => {
      expect(rules({ withdrawals: [recorded(status)] })).toMatchObject({
        ...NOTHING,
        canRefund: true,
      });
    },
  );

  it.each([null, []])(
    'offers nothing when the case names a withdrawal that we cannot see (%s)',
    (withdrawals) => {
      expect(
        rules({ item: { ...item, withdrawalId: 'w1' }, withdrawals }),
      ).toMatchObject(NOTHING);
    },
  );

  it('offers only exactly the same withdrawal while ours is unclear', () => {
    expect(rules({ openWithdrawal: open() })).toMatchObject({
      ...NOTHING,
      canRepeatWithdrawal: true,
    });
  });

  it('offers no repeat when our server has a withdrawal or the number changed', () => {
    for (const change of [
      { withdrawals: [recorded('unknown')] },
      { withdrawals: null },
      { item: { ...item, maskedPhone: '*** 002' } },
      { item: { ...item, refundId: 'r1', refundStatus: 'pending' } },
    ])
      expect(rules({ openWithdrawal: open(), ...change })).toMatchObject(
        NOTHING,
      );
  });

  it('offers no repeat while a refund of this browser is open', () => {
    expect(
      rules({ openWithdrawal: open(), hasOpenRefund: true })
        .canRepeatWithdrawal,
    ).toBe(false);
  });

  it('holds the next withdrawal of the same rider back, not the refund of another case', () => {
    expect(rules({ openWithdrawal: open({ id: 'c2' }) })).toMatchObject({
      isOpenHere: false,
      canRefund: true,
      canWithdraw: false,
      canRepeatWithdrawal: false,
    });
  });

  it('offers no withdrawal while a refund is unclear', () => {
    expect(rules({ hasOpenRefund: true }).canWithdraw).toBe(false);
    const withRefund = (refundStatus: string) =>
      rules({ item: { ...item, refundId: 'r1', refundStatus } });
    expect(withRefund('unknown')).toMatchObject(NOTHING);
    expect(withRefund('succeeded').canWithdraw).toBe(true);
  });
});

it('keeps only the withdrawals of this case', () => {
  const own = recorded('succeeded');
  expect(
    withdrawalsOfCase(
      [
        own,
        recorded('succeeded', { criticalityCaseId: 'c2' }),
        recorded('succeeded', { sourceType: 'refund' }),
      ],
      'c1',
    ),
  ).toEqual([own]);
});

it('ends an open withdrawal only for an answer about that very one', () => {
  const lost = open();
  const named = { ...lost, answerId: 'w1' };
  const refused: MoneyRecord = {
    ...lost,
    tries: [{ id: 't1', at: 1, state: 'refused', isConflict: true }],
  };
  const end = (
    request: MoneyRecord,
    withdrawals: AdminTransaction[],
    withdrawalId?: string,
    readAt = 2,
  ) =>
    endOf(
      request,
      withdrawalProof(request, { withdrawalId, readAt }, withdrawals),
    );
  const other = recorded('succeeded', { id: 'withdrawal:w2' });
  expect(end(lost, [])).toBeUndefined();
  expect(end(lost, [recorded('processing')], 'w1')).toBeUndefined();
  expect(end(lost, [recorded('succeeded')], 'w1')).toBe('done');
  expect(end(lost, [recorded('succeeded')], 'w1', 0)).toBeUndefined();
  // The list is newer than the case, so we wait until the case names it.
  expect(end(lost, [recorded('succeeded')])).toBeUndefined();
  expect(end(named, [])).toBeUndefined();
  expect(end(named, [other], 'w2')).toBeUndefined();
  expect(end(named, [recorded('failed')], 'w1')).toBe('done');
  expect(end(refused, [])).toBe('refused');
  // The case names one that the list does not show yet.
  expect(end(refused, [], 'w1')).toBeUndefined();
  expect(end(refused, [recorded('processing')], 'w1')).toBeUndefined();
  // An earlier one of the same case says nothing about this one.
  expect(end({ ...refused, before: 'w2' }, [other], 'w2')).toBe('refused');
  expect(end({ ...lost, before: 'w2' }, [other], 'w2')).toBeUndefined();
});

describe('what we say about a withdrawal', () => {
  const withdrawal: WalletWithdrawal = {
    id: 'w1',
    grossAmount: 1000,
    feeAmount: 50,
    netAmount: 950,
    currency: 'MWK',
    providerCode: 'airtel',
    status: 'processing',
    requestedAt: '2026-12-26T10:00:00Z',
  };

  it('tells a new withdrawal from the one of an earlier try', () => {
    expect(withdrawalOutcome(withdrawal, false)).toMatch(
      /^Withdrawal of .* recorded\./,
    );
    expect(withdrawalOutcome(withdrawal, true)).toMatch(
      /has one withdrawal .* for all our tries/,
    );
  });

  it.each([
    ['succeeded', 'has paid it out'],
    ['failed', 'the money is back in the wallet'],
    ['reserved', 'has not confirmed the payout yet'],
    ['unknown', 'has not confirmed the payout yet'],
    ['cancelled', 'Status: '],
  ])('says what happened to a payout that is %s', (status, words) => {
    expect(withdrawalOutcome({ ...withdrawal, status }, false)).toContain(
      words,
    );
    expect(caseWithdrawalText([recorded(status)])).toContain(words);
  });
});
