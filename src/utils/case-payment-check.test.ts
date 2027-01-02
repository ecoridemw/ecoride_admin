import { expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => ({ token: 'a' as string | null, login: '1' }));
vi.mock('../api', () => ({
  getStoredAdminToken: () => stored.token,
  getStoredAdminLoginSessionId: () => stored.login,
  getCriticalityCase: vi.fn(),
  getAdminTransactions: vi.fn(),
}));

import { getAdminTransactions, getCriticalityCase } from '../api';
import type { CriticalityCase } from '../types';
import { checkCaseBeforePayment, checkSeenPhone } from './case-payment-check';

const item = {
  id: 'case-1',
  createdAt: '2026-12-01T00:00:00Z',
} as CriticalityCase;

it('gives the case and its withdrawals', async () => {
  vi.mocked(getCriticalityCase).mockResolvedValue(item);
  vi.mocked(getAdminTransactions).mockResolvedValue({ items: [] } as never);
  expect(await checkCaseBeforePayment('case-1', () => true)).toEqual({
    item,
    withdrawals: [],
  });
});

it.each([
  ['we signed out', () => (stored.token = null)],
  ['the next person has signed in', () => (stored.login = '2')],
])('stops the payment when %s during the check', async (_, change) => {
  stored.token = 'a';
  stored.login = '1';
  vi.mocked(getCriticalityCase).mockImplementation(async () => {
    change();
    return item;
  });
  await expect(checkCaseBeforePayment('case-1', () => false)).rejects.toThrow(
    'We did not send this.',
  );
});

it('sends no money to a phone number that we did not see', () => {
  expect(() => checkSeenPhone('*** 001', '*** 002')).toThrow(
    'We did not send this. The phone number of the rider has changed to *** 002. Check it first.',
  );
  expect(() => checkSeenPhone(null, '*** 002')).toThrow('*** 002');
  expect(() => checkSeenPhone('*** 001', null)).toThrow(
    'We did not send this. The case now has no phone number. Check it first.',
  );
  expect(() => checkSeenPhone('*** 001', '*** 001')).not.toThrow();
  expect(() => checkSeenPhone(null, undefined)).not.toThrow();
});
