import axios, { AxiosError } from 'axios';
import { getStoredAdminLoginSessionId } from '../api';
import { storagePrefix } from '../config/portal-scope';
import {
  getActionError,
  OUTCOME_UNKNOWN,
  RESULT_UNKNOWN,
} from './answer-limit';
import { hasReason, NEVER_SENT } from './cancelled-request';
import { createRequestId } from './request-id';
import { UserFacingError } from './user-facing-error';

/** What we asked our server to do, next to the amount: for example the case, the provider and the destination. */
export type MoneyInstruction = Record<string, string>;

/** One press that went out. A press that was stopped before it left is not in the record. */
export interface MoneyTry {
  /** The `id` of its press. */
  id: string;
  /** When it was pressed. */
  at: number;
  /** `open` has no answer yet. `unknown` got one that says nothing clear, or lost it. */
  state: 'open' | 'accepted' | 'refused' | 'unknown';
  /** Our server refused it because of what it already has, so the case must show that there is nothing new. */
  isConflict?: boolean;
}

/**
 * Everything we know about one payment. All pages and tabs read it from here and keep nothing of their own. This
 * browser knows only its own payments: what others have sent, only our server can tell.
 */
export interface MoneyRecord {
  v: 2;
  /** Every try carries it, so our server makes one payment of them all. */
  key: string;
  /** `null` when our server chooses the amount. */
  amount: number | null;
  instruction: MoneyInstruction;
  startedAt: number;
  /** The last press or answer. What we show of the case must be newer. */
  changedAt: number;
  tries: MoneyTry[];
  /** The refund or withdrawal that our server named in its answer. */
  answerId?: string;
  /** The result in that answer was final. */
  isAnswerFinal?: boolean;
  /** The refund or withdrawal that the case had before the first try. */
  before?: string;
  /** Missing while the payment is open. An ended record blocks nothing and stays until the next payment goes out. */
  end?: 'refused' | 'done';
  /** The ended payment that this one replaced, until the first try of this one has an answer. */
  previous?: MoneyRecord;
}

/** What our server has for the case of a payment. */
export interface MoneyProof {
  /** When the request for it started. */
  readAt: number;
  /** The refund or withdrawal that the case names, or for a withdrawal the one that our server named in its answer. */
  id?: string | null;
  isFinal: boolean;
}

/** An ended payment keeps no instruction, because that can hold free text. Only the case stays, to show a refusal there. */
const ended = (record: MoneyRecord, end: MoneyRecord['end']): MoneyRecord => {
  if (!end) return record;
  const { caseId } = record.instruction;
  return {
    ...record,
    instruction: caseId ? { caseId } : {},
    end,
    previous: undefined,
  };
};

/** Every try got a refusal. */
export const isRefused = ({ tries }: Pick<MoneyRecord, 'tries'>) =>
  tries.length > 0 && tries.every(({ state }) => state === 'refused');

/** True when the case shows the refund of this payment, or one that came after it. */
export const showsRefundOf = (
  { answerId, before }: Pick<MoneyRecord, 'answerId' | 'before'>,
  refundId?: string | null,
) => Boolean(refundId) && (refundId === answerId || refundId !== before);

/**
 * nginx ends a request to our server after this time (`proxy_read_timeout`). So a try that is older and has no answer
 * is not at work any more.
 */
const LONGEST_REQUEST_MS = 24 * 60 * 60 * 1000;

/**
 * True when the case names this payment, and we asked for the case after the last press or answer. After a lost answer
 * every new one counts. When we know our own, a later one says nothing about it, unless our answer was final already.
 */
export const isNamedBy = (
  record: Pick<
    MoneyRecord,
    'changedAt' | 'answerId' | 'isAnswerFinal' | 'before'
  >,
  proof?: MoneyProof,
) =>
  !!proof &&
  proof.readAt >= record.changedAt &&
  showsRefundOf(record, proof.id) &&
  (!record.answerId || proof.id === record.answerId || !!record.isAnswerFinal);

/**
 * The only place that decides whether a payment has ended.
 * - `done`: this payment has a final result.
 * - `refused`: nothing was saved. Either every try has a clear refusal, or the case names nothing new and no try can
 *   still be at work. Our server can send a conflict after it has saved the payment, so a conflict needs the case too.
 * Anything else keeps the payment open.
 */
export function endOf(
  record: MoneyRecord,
  proof?: MoneyProof,
): MoneyRecord['end'] {
  const { tries } = record;
  if (isRefused(record) && !tries.some(({ isConflict }) => isConflict))
    return 'refused';
  if (!proof || proof.readAt < record.changedAt) return undefined;
  if (showsRefundOf(record, proof.id))
    return isNamedBy(record, proof) && proof.isFinal ? 'done' : undefined;
  return tries.every(
    ({ state, at }) =>
      state === 'refused' ||
      (state !== 'accepted' && proof.readAt - at > LONGEST_REQUEST_MS),
  )
    ? 'refused'
    : undefined;
}

export const ANSWERED_MEANWHILE =
  'We did not send this. The earlier try got its answer in the meantime. Check the result before you send another one.';

export const ANOTHER_IS_OPEN =
  "We did not send this. We don't know the result of an earlier payment yet. That one comes first.";

export const CANNOT_KEEP =
  'We did not send this. This browser cannot save the payment, so we could lose track of it. Allow this page to store data, or use another browser.';

/** Our check of the case or of the sign-in failed, so nothing went out. */
export const NOT_CHECKED =
  'We did not send this. The case and its payments could not be checked first. Try again.';

const PREFIX = `${storagePrefix}:money-request:`;
const PRESS_PREFIX = `${storagePrefix}:money-press:`;
/** One lock for all payments, because a withdrawal belongs to a case and to a rider. We hold it only to save. */
const LOCK = `${storagePrefix}:money-request`;
const listeners = new Set<() => void>();

const nameOf = (scope: string) => `${PREFIX}${encodeURIComponent(scope)}`;

function read(name: string): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

/** False when the browser did not keep it. */
function write(name: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, value);
  } catch {
    // The comparison below tells.
  }
  listeners.forEach((listener) => listener());
  return read(name) === value;
}

function parse(raw: string | null): MoneyRecord | null {
  try {
    const value = JSON.parse(raw ?? 'null') as MoneyRecord | null;
    return value?.v === 2 &&
      typeof value.key === 'string' &&
      value.key &&
      (value.amount === null || typeof value.amount === 'number') &&
      typeof value.instruction === 'object' &&
      value.instruction !== null &&
      typeof value.startedAt === 'number' &&
      typeof value.changedAt === 'number' &&
      Array.isArray(value.tries)
      ? value
      : null;
  } catch {
    return null;
  }
}

/** Runs when a record changes, in this tab or in another one. */
export function subscribeMoneyRequests(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(PREFIX)) listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** The last payment of one scope, open or ended. */
export const moneyRecord = (scope: string) => parse(read(nameOf(scope)));

/** The same as text, so React can compare it. */
export const moneyRecordText = (scope: string): string =>
  JSON.stringify(moneyRecord(scope));

/** There is a record, but we cannot read it. Its payment can still be at work, so nothing may go out. */
const isUnreadable = (scope: string) =>
  read(nameOf(scope)) !== null && !moneyRecord(scope);

/** The payment of one scope that has no end yet. A scope has one at most. */
export const openMoneyRequest = (scope: string) => {
  const record = moneyRecord(scope);
  return record?.end ? null : record;
};

const lastTry = (record: MoneyRecord | null): MoneyTry | undefined =>
  record?.tries[record.tries.length - 1];

/** Why our server refused a try, or its conflict without a reason, and who pressed. Only this tab knows it, and it is never saved. */
const reasons = new Map<string, { login: string | null; error: unknown }>();

/**
 * The refusal or conflict to show for a payment: the one of its last try, if this tab pressed it under the sign-in of
 * now. There is none once our server has taken the payment.
 */
export const refusalOf = (record: MoneyRecord | null): unknown => {
  const last = lastTry(record);
  const reason = last && reasons.get(last.id);
  return record?.end !== 'done' &&
    !record?.tries.some(({ state }) => state === 'accepted') &&
    reason?.login === getStoredAdminLoginSessionId()
    ? reason.error
    : undefined;
};

/** Another tab holds the lock only to save. When it takes longer, the browser has paused that tab. */
const LOCK_WAIT_MS = 5_000;

/**
 * Every change of a record runs in here, so two tabs never change it at the same moment. With a `limit` the
 * wait ends in time, and then `change` never runs.
 */
const locked = async <T>(change: () => T, limit?: AbortSignal): Promise<T> => {
  if (!navigator.locks) return change();
  let hasStarted = false;
  try {
    return await navigator.locks.request(
      LOCK,
      limit ? { signal: limit } : {},
      async () => {
        hasStarted = true;
        return change();
      },
    );
  } catch (error) {
    throw limit && !hasStarted ? new UserFacingError(NOT_CHECKED) : error;
  }
};

/**
 * Ends a payment when `endOf` says so for what the case or the list shows. Not when somebody has pressed again since:
 * then an answer is missing. Says how it has ended now.
 */
export const settleMoneyRequest = (
  scope: string,
  seen: MoneyRecord,
  proof: MoneyProof,
) =>
  locked(() => {
    const latest = openMoneyRequest(scope);
    if (latest?.key !== seen.key || lastTry(latest)?.id !== lastTry(seen)?.id)
      return undefined;
    const end = endOf(latest, proof);
    return end && write(nameOf(scope), JSON.stringify(ended(latest, end)))
      ? end
      : undefined;
  });

export interface MoneyPress {
  id: string;
  /** The sign-in that pressed. The payment goes out in its name or not at all. */
  login: string | null;
  /**
   * False after a later press for the same rider or case, in this tab or in another one, and when something went out in
   * one of the scopes since this press began: its check of the case can be older than that.
   */
  isLatest: () => boolean;
}

/**
 * Call this when the button is pressed, before the first check. The names say what the payment is for. A later press
 * for one of them takes over, so an earlier check that ends late sends nothing. The scopes are the payments that the
 * check looks at.
 */
export function startMoneyPress(
  names: string[],
  scopes: string[] = [],
): MoneyPress {
  const id = createRequestId();
  const marks = names.map(
    (name) => `${PRESS_PREFIX}${encodeURIComponent(name)}`,
  );
  const lastTries = () =>
    scopes.map((scope) => lastTry(moneyRecord(scope))?.id).join();
  const before = lastTries();
  if (marks.map((mark) => write(mark, id)).includes(false))
    throw new UserFacingError(CANNOT_KEEP);
  return {
    id,
    login: getStoredAdminLoginSessionId(),
    isLatest: () =>
      marks.every((mark) => read(mark) === id) && lastTries() === before,
  };
}

/** True when we stopped a press ourselves, so nothing went out. */
export const isNotSent = (error: unknown) =>
  error instanceof UserFacingError && error.message !== OUTCOME_UNKNOWN;

const isSame = (
  request: MoneyRecord,
  amount: number | null,
  instruction: MoneyInstruction,
) =>
  request.amount === amount &&
  Object.keys(request.instruction).length === Object.keys(instruction).length &&
  Object.entries(instruction).every(
    ([field, value]) => request.instruction[field] === value,
  );

export const isConflict = (error: unknown) =>
  axios.isAxiosError(error) && error.response?.status === 409;

/** What an answer says about its try. `null` when the try never left. */
function stateAfter(
  error: unknown,
): Pick<MoneyTry, 'state' | 'isConflict'> | null {
  if (
    error instanceof Error &&
    'status' in error &&
    error.status === NEVER_SENT
  )
    return null;
  if (!axios.isAxiosError(error)) return { state: 'unknown' };
  // After the sign-in has ended we know only the status.
  const status = error.response?.status ?? error.status;
  // These refusals come before our server saves anything.
  if ([400, 401, 403, 404, 422].includes(status ?? 0))
    return { state: 'refused' };
  // A conflict without a reason says nothing about this payment.
  return status === 409 &&
    (hasReason(error) || ('hadReason' in error && error.hadReason === true))
    ? { state: 'refused', isConflict: true }
    : { state: 'unknown' };
}

/**
 * Sends a payment and keeps its record. The scope names the action and the person or case it is for. While a payment is
 * open, only exactly the same one goes out again, with the same key, and nothing new goes out while one is open in
 * `blockedBy`. A withdrawal there counts only when it is for `caseId`, if that is given. Nothing goes out at all when this browser cannot save the record. `expectedKey` is the open payment that
 * we saw when we pressed: if it has ended since then, we send nothing, because this press was meant to continue it. The
 * same holds after a later `press`.
 */
export async function sendMoneyRequest<T>(
  {
    press,
    scope,
    amount,
    instruction = {},
    before,
    expectedKey,
    blockedBy = [],
    caseId,
    idOf,
    isFinal = () => true,
    mustBeNamed = false,
  }: {
    press: MoneyPress;
    scope: string;
    amount: number | null;
    instruction?: MoneyInstruction;
    before?: string;
    expectedKey?: string;
    /** Other scopes in which a payment can be open. */
    blockedBy?: string[];
    caseId?: string;
    /** The refund or withdrawal in the answer. */
    idOf?: (result: T) => string;
    isFinal?: (result: T) => boolean;
    /** Also after a final answer the payment stays open until the case names it. */
    mustBeNamed?: boolean;
  },
  send: (key: string, login: string | null) => Promise<T>,
): Promise<{ result: T; key: string; isRepeat: boolean }> {
  const name = nameOf(scope);
  // Two tabs can press at the same moment. The lock is free again before we wait for our server.
  const { earlier, key } = await locked(() => {
    // Somebody else can have signed in while we waited.
    if (getStoredAdminLoginSessionId() !== press.login)
      throw new UserFacingError(NOT_CHECKED);
    if ([scope, ...blockedBy].some(isUnreadable))
      throw new UserFacingError(CANNOT_KEEP);
    const earlier = openMoneyRequest(scope);
    if (!press.isLatest())
      throw new UserFacingError(earlier ? ANOTHER_IS_OPEN : ANSWERED_MEANWHILE);
    if (expectedKey && earlier?.key !== expectedKey)
      throw new UserFacingError(ANSWERED_MEANWHILE);
    if (
      earlier
        ? !isSame(earlier, amount, instruction)
        : blockedBy.map(openMoneyRequest).some((other) => {
            const otherCase = other?.instruction.caseId;
            return other && !(caseId && otherCase && otherCase !== caseId);
          })
    )
      throw new UserFacingError(ANOTHER_IS_OPEN);
    const now = Date.now();
    const replaced = read(name);
    const record: MoneyRecord = {
      ...(earlier ?? {
        v: 2,
        key: createRequestId(),
        amount,
        instruction,
        startedAt: now,
        before,
        previous: moneyRecord(scope) ?? undefined,
      }),
      changedAt: now,
      tries: [
        ...(earlier?.tries ?? []),
        { id: press.id, at: now, state: 'open' },
      ],
    };
    if (!write(name, JSON.stringify(record))) {
      write(name, replaced);
      throw new UserFacingError(CANNOT_KEEP);
    }
    return { earlier, key: record.key };
  }, AbortSignal.timeout(LOCK_WAIT_MS));
  /**
   * Each answer changes only its own try. Without a state the try never left, so it is taken out again. If it was the
   * only one, nothing of this payment has happened, and the record that it replaced stands again.
   */
  const answerTry = (
    answer: Pick<MoneyTry, 'state' | 'isConflict'> | null,
    answerId?: string,
    isFinal = false,
  ) =>
    locked(() => {
      const latest = moneyRecord(scope);
      if (latest?.key !== key) return;
      const tries = latest.tries.flatMap((one) =>
        one.id !== press.id ? [one] : answer ? [{ ...one, ...answer }] : [],
      );
      if (!tries.length) {
        write(name, latest.previous ? JSON.stringify(latest.previous) : null);
        return;
      }
      const now = Date.now();
      const next: MoneyRecord = {
        ...latest,
        changedAt: now,
        tries,
        answerId: answerId ?? latest.answerId,
        isAnswerFinal: isFinal || latest.isAnswerFinal,
        previous: undefined,
      };
      const end =
        latest.end ??
        endOf(
          next,
          isFinal && !mustBeNamed
            ? { readAt: now, id: next.answerId ?? key, isFinal: true }
            : undefined,
        );
      write(name, JSON.stringify(ended(next, end)));
    });
  try {
    const result = await send(key, press.login);
    await answerTry({ state: 'accepted' }, idOf?.(result), isFinal(result));
    return { result, key, isRepeat: Boolean(earlier) };
  } catch (error) {
    const answer = stateAfter(error);
    if (answer?.state === 'refused' || isConflict(error))
      reasons.set(press.id, { login: press.login, error });
    await answerTry(answer);
    if (!answer)
      throw isNotSent(error) ? error : new UserFacingError(NOT_CHECKED);
    // A payment that was cancelled can have left already, so it counts as one without an answer.
    throw axios.isCancel(error) && answer.state === 'unknown'
      ? new AxiosError(error.message)
      : error;
  }
}

/** The text of a failed money action. A conflict without a reason is not a refusal: we do not know the result. */
export const getMoneyActionError = (error: unknown, fallback: string) =>
  getActionError(error, isConflict(error) ? RESULT_UNKNOWN : fallback);
