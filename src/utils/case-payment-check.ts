import { getAdminTransactions, getCriticalityCase } from '../api';
import type { AdminTransaction, CriticalityCase } from '../types';
import { withAnswerLimit } from './answer-limit';
import { bindToLogin } from './same-login';
import { UserFacingError } from './user-facing-error';
import { withdrawalsOfCase } from './wallet-withdrawal';

const CHECK_LIMIT_MS = 15_000;

/** Every withdrawal of a case, also the ones that others sent. */
export const getCaseWithdrawals = async (
  { id, createdAt }: Pick<CriticalityCase, 'id' | 'createdAt'>,
  signal?: AbortSignal,
): Promise<AdminTransaction[]> => {
  const { items } = await getAdminTransactions(
    {
      intent: 'wallet_withdrawal',
      search: id,
      fromUtc: createdAt,
      pageSize: 50,
    },
    signal,
  );
  return withdrawalsOfCase(items, id);
};

/** We send no money to a phone number that the person who pressed did not see. */
export function checkSeenPhone(
  seen: string | null | undefined,
  now: string | null | undefined,
) {
  if ((seen ?? '') === (now ?? '')) return;
  throw new UserFacingError(
    now
      ? `We did not send this. The phone number of the rider has changed to ${now}. Check it first.`
      : 'We did not send this. The case now has no phone number. Check it first.',
  );
}

/** What our server has for a case right now. Every payment needs this first, because the open page can be old. */
export async function checkCaseBeforePayment(
  caseId: string,
  canHaveWithdrawal: (item: CriticalityCase) => boolean,
): Promise<{
  item: CriticalityCase;
  /** `null` when the case allows no withdrawal. */
  withdrawals: AdminTransaction[] | null;
}> {
  const checkLogin = bindToLogin();
  try {
    const item = await withAnswerLimit(
      getCriticalityCase(caseId),
      () => undefined,
      CHECK_LIMIT_MS,
    );
    const withdrawals = canHaveWithdrawal(item)
      ? await getCaseWithdrawals(item, AbortSignal.timeout(CHECK_LIMIT_MS))
      : null;
    // The payment that follows must not go out in the name of the next person.
    checkLogin();
    return { item, withdrawals };
  } catch {
    throw new UserFacingError(
      'We did not send this. The case and its payments could not be checked first. Try again.',
    );
  }
}
