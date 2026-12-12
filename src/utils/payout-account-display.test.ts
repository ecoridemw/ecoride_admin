import { describe, expect, it } from 'vitest';
import { formatRevealedPayoutAccount } from './payout-account-display';

describe('formatRevealedPayoutAccount', () => {
  it.each([
    ['999123456', '+265999123456'],
    ['888654321', '+265888654321'],
    ['0999 123 456', '+265999123456'],
    ['+265999123456', '+265999123456'],
    ['265999123456', '+265999123456'],
    ['00265 999-123-456', '+265999123456'],
  ])('displays mobile money number %s as %s', (number, expected) => {
    expect(formatRevealedPayoutAccount(number, 'mobile_money')).toBe(expected);
  });

  it.each(['bank', 'bank_transfer', undefined, null])(
    'preserves a nine-digit account number for method %s',
    (methodType) => {
      expect(formatRevealedPayoutAccount('999123456', methodType)).toBe(
        '999123456',
      );
    },
  );

  it.each(['+265•••••3456', '9991234567', '+27111234567', '999123456 ext 1'])(
    'preserves a mobile money value outside the supported formats (%s)',
    (number) => {
      expect(formatRevealedPayoutAccount(number, 'mobile_money')).toBe(number);
    },
  );
});
