import axios, { AxiosError } from 'axios';
import { getStoredAdminLoginSessionId } from '../api';
import { storagePrefix } from '../config/portal-scope';
import { getActionError, RESULT_UNKNOWN } from './answer-limit';
import { createRequestId } from './request-id';
import { UserFacingError } from './user-facing-error';

/** What we asked our server to do, next to the amount: for example the case, the provider and the destination. */
export type MoneyInstruction = Record<string, string>;

/**
 * A money action without a final answer yet. We keep it with its key, so another press can only send exactly the
 * same again. This browser knows only its own requests: what others have sent, only our server can tell.
 */
export interface OpenMoneyRequest {
  key: string;
  /** `null` when our server chooses the amount. */
  amount: number | null;
  instruction: MoneyInstruction;
  startedAt: number;
  /** When we last pressed, or last learned that there is no clear answer. */
  triedAt: number;
  tries: number;
  /** The tries that our server refused. */
  refused: number;
  /** The refund or withdrawal that our server named in its answer. Its result is not final yet. */
  answerId?: string;
  /** The refund that the case had before the first try. */
  before?: string;
}

/** Every try got a refusal. What our server has for the case then shows whether the request can be forgotten. */
export const isRefused = ({ tries, refused }: OpenMoneyRequest) =>
  refused >= tries;

/** True when the case shows the refund of this request, or one that came after it. */
export const showsRefundOf = (
  { answerId, before }: OpenMoneyRequest,
  refundId?: string | null,
) => Boolean(refundId) && (refundId === answerId || refundId !== before);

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
const SENT_PREFIX = `${storagePrefix}:money-sent:`;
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

function parse(raw: string | null): OpenMoneyRequest | null {
  try {
    const value = JSON.parse(raw ?? 'null') as OpenMoneyRequest | null;
    return value &&
      typeof value.key === 'string' &&
      value.key &&
      (value.amount === null || typeof value.amount === 'number') &&
      typeof value.instruction === 'object' &&
      value.instruction !== null &&
      typeof value.startedAt === 'number' &&
      typeof value.triedAt === 'number' &&
      typeof value.tries === 'number' &&
      typeof value.refused === 'number'
      ? value
      : null;
  } catch {
    return null;
  }
}

/** Runs when a request opens, changes or closes, in this tab or in another one. */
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

/** The open request of one scope at this moment. A scope has one at most. */
export const openMoneyRequest = (scope: string) => parse(read(nameOf(scope)));

/** The same as text, so React can compare it. */
export const openMoneyRequestText = (scope: string): string =>
  JSON.stringify(openMoneyRequest(scope));

/** Another tab holds the lock only to save. When it takes longer, the browser has paused that tab. */
const LOCK_WAIT_MS = 5_000;

/**
 * Every change of a kept request runs in here, so two tabs never change it at the same moment. With a `limit` the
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
 * Forgets the key after a clear answer. Not when another tab has started a new request since, or has sent this one
 * again: then its answer is missing. Says whether the key is gone.
 */
export const closeMoneyRequest = (scope: string, request: OpenMoneyRequest) =>
  locked(() => {
    const latest = openMoneyRequest(scope);
    return (
      latest?.key === request.key &&
      latest.tries === request.tries &&
      write(nameOf(scope), null)
    );
  });

export interface MoneyPress {
  /** The sign-in that pressed. The payment goes out in its name or not at all. */
  login: string | null;
  /**
   * False after a later press for the same rider or case, in this tab or in another one, and when another press has
   * sent something since this one began: its check of the case can be older than that.
   */
  isLatest: () => boolean;
  /** Notes that this press really sends something. */
  markSent: () => void;
  /** False once a later press has really sent something. */
  isLastSent: () => boolean;
}

/**
 * Call this when the button is pressed, before the first check. The names say what the payment is for. A later press
 * for one of them takes over, so an earlier check that ends late sends nothing, and an old refusal reports nothing.
 */
export function startMoneyPress(names: string[]): MoneyPress {
  const id = createRequestId();
  const take = (prefix: string) =>
    names.map((name) => write(`${prefix}${encodeURIComponent(name)}`, id));
  const holders = (prefix: string) =>
    names.map((name) => read(`${prefix}${encodeURIComponent(name)}`));
  const holds = (prefix: string) =>
    holders(prefix).every((holder) => holder === id);
  const sentBefore = holders(SENT_PREFIX).join();
  if (take(PRESS_PREFIX).includes(false))
    throw new UserFacingError(CANNOT_KEEP);
  return {
    login: getStoredAdminLoginSessionId(),
    isLatest: () =>
      holds(PRESS_PREFIX) && holders(SENT_PREFIX).join() === sentBefore,
    markSent: () => void take(SENT_PREFIX),
    isLastSent: () => holds(SENT_PREFIX),
  };
}

const isSame = (
  request: OpenMoneyRequest,
  amount: number | null,
  instruction: MoneyInstruction,
) =>
  request.amount === amount &&
  Object.keys(request.instruction).length === Object.keys(instruction).length &&
  Object.entries(instruction).every(
    ([field, value]) => request.instruction[field] === value,
  );

const isConflict = (error: unknown) =>
  axios.isAxiosError(error) && error.response?.status === 409;

/** A conflict without a reason says nothing about this request, so its key stays. */
export const isUnexplained = (error: unknown) =>
  isConflict(error) && getActionError(error, RESULT_UNKNOWN) === RESULT_UNKNOWN;

/** A refusal that our server gives before it saves anything. After the sign-in has ended we know only its status. */
const isClearRefusal = (error: unknown) =>
  axios.isAxiosError(error) &&
  [400, 401, 403, 404, 422].includes(
    error.response?.status ?? error.status ?? 0,
  );

/**
 * Sends a money action with the key of the earlier try, if that try has no clear answer yet. The scope names the
 * action and the person or case it is for. While a request is open, only exactly the same one goes out again, and
 * nothing new goes out while one is open in `blockedBy`. Nothing goes out at all when this browser cannot keep the
 * key. A refusal closes the request only when it was the only try; after more tries the view decides, once all of them
 * are refused. A result that is not final keeps the key too. `expectedKey` is the open request that we saw when we
 * pressed. If it got its answer since then, we send nothing, because this press was meant to continue it. The same
 * holds after a later `press`.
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
    idOf,
    isFinal = () => true,
  }: {
    press: MoneyPress;
    scope: string;
    amount: number | null;
    instruction?: MoneyInstruction;
    before?: string;
    expectedKey?: string;
    /** Other scopes in which a payment can be open. */
    blockedBy?: string[];
    /** The refund or withdrawal in the answer. */
    idOf?: (result: T) => string;
    isFinal?: (result: T) => boolean;
  },
  send: (key: string, login: string | null) => Promise<T>,
): Promise<{ result: T; isRepeat: boolean }> {
  const name = nameOf(scope);
  // Two tabs can press at the same moment. The lock is free again before we wait for our server.
  const { earlier, request } = await locked(() => {
    // Somebody else can have signed in while we waited.
    if (getStoredAdminLoginSessionId() !== press.login)
      throw new UserFacingError(NOT_CHECKED);
    const earlier = openMoneyRequest(scope);
    if (!press.isLatest())
      throw new UserFacingError(earlier ? ANOTHER_IS_OPEN : ANSWERED_MEANWHILE);
    if (expectedKey && earlier?.key !== expectedKey)
      throw new UserFacingError(ANSWERED_MEANWHILE);
    if (
      earlier
        ? !isSame(earlier, amount, instruction)
        : blockedBy.some((other) => openMoneyRequest(other))
    )
      throw new UserFacingError(ANOTHER_IS_OPEN);
    const now = Date.now();
    const request: OpenMoneyRequest = {
      ...(earlier ?? {
        key: createRequestId(),
        amount,
        instruction,
        startedAt: now,
        refused: 0,
        before,
      }),
      tries: (earlier?.tries ?? 0) + 1,
      triedAt: now,
    };
    if (!write(name, JSON.stringify(request))) {
      if (!earlier) write(name, null);
      throw new UserFacingError(CANNOT_KEEP);
    }
    press.markSent();
    return { earlier, request };
  }, AbortSignal.timeout(LOCK_WAIT_MS));
  /** Another try can have changed the request since, so each answer changes only its own part. */
  const settle = (change: (latest: OpenMoneyRequest) => object | null) =>
    locked(() => {
      const latest = openMoneyRequest(scope);
      if (latest?.key !== request.key) return;
      const changed = change(latest);
      write(
        name,
        changed &&
          JSON.stringify({ ...latest, triedAt: Date.now(), ...changed }),
      );
    });
  try {
    const result = await send(request.key, press.login);
    await settle(() => (isFinal(result) ? null : { answerId: idOf?.(result) }));
    return { result, isRepeat: Boolean(earlier) };
  } catch (error) {
    await settle(({ tries, refused }) => {
      if (isClearRefusal(error) && tries === 1) return null;
      return isClearRefusal(error) ||
        (isConflict(error) && !isUnexplained(error))
        ? { refused: refused + 1 }
        : {};
    });
    // A payment that was cancelled can have left already. Without a clear refusal we do not know its result.
    throw axios.isCancel(error) && !isClearRefusal(error)
      ? new AxiosError(error.message)
      : error;
  }
}

/** The text of a failed money action. A conflict without a reason is not a refusal: we do not know the result. */
export const getMoneyActionError = (error: unknown, fallback: string) =>
  getActionError(error, isConflict(error) ? RESULT_UNKNOWN : fallback);
