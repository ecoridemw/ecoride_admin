import { describe, expect, it } from 'vitest';
import {
  needsRefundAfterRejection,
  refundAfterRejection,
} from './registration-refund';

const paid = {
  id: 'paid',
  registrationFeeStatus: 'paid',
  registrationFeeSettlementMode: 'mobile_money',
} as const;
const deferred = {
  id: 'deferred',
  registrationFeeStatus: 'paid',
  registrationFeeSettlementMode: 'ledger_deferred',
} as const;
const unpaid = {
  id: 'unpaid',
  registrationFeeStatus: 'unpaid',
  registrationFeeSettlementMode: 'unpaid',
} as const;
const all = [paid, deferred, unpaid];

describe('a refund after a rejection', () => {
  it.each([
    [['paid'], true],
    [['deferred'], false],
    [['unpaid'], false],
    [['deferred', 'unpaid'], false],
    [['paid', 'deferred', 'unpaid'], true],
    [['not-loaded'], true],
  ])('selected %j: %s', (ids, expected) => {
    expect(needsRefundAfterRejection(new Set(ids), all)).toBe(expected);
  });

  it('names the amount only when we know it', () => {
    expect(refundAfterRejection(5000)).toContain(
      'if the fee of MWK\u00a05,000 has not gone back yet',
    );
    for (const amount of [undefined, null, 0])
      expect(refundAfterRejection(amount)).toContain(
        'if the fee has not gone back yet',
      );
  });
});
