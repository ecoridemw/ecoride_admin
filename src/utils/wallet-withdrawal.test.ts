import { describe, expect, it } from 'vitest';
import type { AdminWalletAudit, WalletWithdrawal } from '../types';
import type { OpenMoneyRequest } from './money-request';
import {
  isNotInHistory,
  withdrawalIds,
  withdrawalOutcome,
} from './wallet-withdrawal';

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
const history = (
  transactions: Array<{
    type: string;
    amount: number;
    createdAt: string;
    metadata?: string;
  }>,
) => ({ transactions }) as unknown as AdminWalletAudit;

describe('withdrawalOutcome', () => {
  const say = (
    change: Partial<WalletWithdrawal> = {},
    options: Partial<Parameters<typeof withdrawalOutcome>[1]> = {},
  ) =>
    withdrawalOutcome(
      { ...withdrawal, ...change },
      { provider: 'airtel', isRepeat: false, knownIds: [], ...options },
    );

  it('tells a new withdrawal from the one of an earlier try', () => {
    expect(say()).toMatch(/^Withdrawal of .* recorded\./);
    expect(say({}, { isRepeat: true, knownIds: ['w1'] })).toMatch(
      /already had this withdrawal .* did not make a second one/,
    );
    expect(say({}, { isRepeat: true })).toMatch(
      /has one withdrawal .* for all our tries/,
    );
  });

  it('says when it went to the provider of the earlier try', () => {
    expect(say({}, { provider: ' Airtel ' })).not.toContain('did not go to');
    expect(say({}, { provider: 'tnm', isRepeat: true })).toContain(
      'did not go to tnm',
    );
  });

  it.each([
    ['succeeded', 'has paid it out'],
    ['failed', 'the money is back in the wallet'],
    ['reserved', 'has not confirmed the payout yet'],
    ['unknown', 'has not confirmed the payout yet'],
    ['cancelled', 'Status: '],
  ])('says what happened to a payout that is %s', (status, words) => {
    expect(say({ status })).toContain(words);
  });
});

it('reads the ids of the withdrawals and skips what it cannot read', () => {
  const at = '2026-12-26T10:00:00Z';
  expect(
    withdrawalIds(
      history([
        {
          type: 'withdrawal',
          amount: -1,
          createdAt: at,
          metadata: '{"withdrawalId":"w1"}',
        },
        { type: 'withdrawal', amount: -1, createdAt: at, metadata: 'broken' },
        { type: 'withdrawal', amount: -1, createdAt: at },
        {
          type: 'topup',
          amount: 1,
          createdAt: at,
          metadata: '{"withdrawalId":"w2"}',
        },
      ]),
    ),
  ).toEqual(['w1']);
});

describe('isNotInHistory', () => {
  const request: OpenMoneyRequest = {
    key: 'k1',
    amount: 1000,
    startedAt: Date.parse('2026-12-26T10:00:00Z'),
    triedAt: 0,
  };
  it.each([
    ['nothing', [], true],
    ['the same amount', [['withdrawal', -1000, '2026-12-26T10:00:01Z']], false],
    [
      'the same amount, wrong clock',
      [['withdrawal', -1000, '2026-12-26T01:00:00Z']],
      false,
    ],
    [
      'the same amount, long ago',
      [['withdrawal', -1000, '2026-12-01T10:00:00Z']],
      true,
    ],
    ['another amount', [['withdrawal', -2000, '2026-12-26T10:00:01Z']], true],
  ] as Array<[string, Array<[string, number, string]>, boolean]>)(
    'with %s in the wallet',
    (_, entries, expected) => {
      expect(
        isNotInHistory(
          request,
          history(
            entries.map(([type, amount, createdAt]) => ({
              type,
              amount,
              createdAt,
            })),
          ),
        ),
      ).toBe(expected);
    },
  );
});
