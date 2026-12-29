import axios from 'axios';
import { storagePrefix } from '../config/portal-scope';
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
  /** Our server answered every try with a conflict; what it has saved shows whether that is final. */
  conflict?: boolean;
  /** Our server has it, but its result is not final yet. */
  recorded?: boolean;
  /** What was on record before the first try. */
  before?: string;
}

export const ANSWERED_MEANWHILE =
  'We did not send this. The earlier try got its answer in the meantime. Check the result before you send another one.';

export const ANOTHER_IS_OPEN =
  "We did not send this. We don't know the result of an earlier payment yet. That one comes first.";

const PREFIX = `${storagePrefix}:money-request:`;
// Used when the browser refuses storage; the key then lives until the page is reloaded.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

const nameOf = (scope: string) => `${PREFIX}${encodeURIComponent(scope)}`;

function read(name: string): string | null {
  try {
    return localStorage.getItem(name) ?? memory.get(name) ?? null;
  } catch {
    return memory.get(name) ?? null;
  }
}

function write(name: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, value);
    memory.delete(name);
  } catch {
    if (value === null) memory.delete(name);
    else memory.set(name, value);
  }
  listeners.forEach((listener) => listener());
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
      typeof value.triedAt === 'number'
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

/** Forgets the key after a clear answer, unless another tab has started a new request since. */
export function closeMoneyRequest(scope: string, request: OpenMoneyRequest) {
  if (openMoneyRequest(scope)?.key === request.key) write(nameOf(scope), null);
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

/** A refusal that our server gives before it saves anything. */
const isClearRefusal = (error: unknown) =>
  axios.isAxiosError(error) &&
  [400, 401, 403, 404, 422].includes(error.response?.status ?? 0);

/**
 * Sends a money action with the key of the earlier try, if that try has no clear answer yet. The scope names the
 * action and the person or case it is for. While a request is open, only exactly the same one goes out again, and
 * nothing new goes out while one is open in `blockedBy`. A refusal closes the request only when it was the only try:
 * another one can still be at work. A result that is not final keeps the key too. `expectedKey` is the open request
 * that we saw when we pressed. If it got its answer since then, we send nothing, because this press was meant to
 * continue it.
 */
export async function sendMoneyRequest<T>(
  {
    scope,
    amount,
    instruction = {},
    before,
    expectedKey,
    blockedBy = [],
    isFinal = () => true,
  }: {
    scope: string;
    amount: number | null;
    instruction?: MoneyInstruction;
    before?: string;
    expectedKey?: string;
    /** Other scopes in which a payment can be open. */
    blockedBy?: string[];
    isFinal?: (result: T) => boolean;
  },
  send: (key: string) => Promise<T>,
): Promise<{ result: T; isRepeat: boolean }> {
  const name = nameOf(scope);
  const earlier = openMoneyRequest(scope);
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
      before,
    }),
    triedAt: now,
    conflict: undefined,
  };
  write(name, JSON.stringify(request));
  const update = (change: Partial<OpenMoneyRequest>) =>
    write(name, JSON.stringify({ ...request, triedAt: Date.now(), ...change }));
  try {
    const result = await send(request.key);
    if (isFinal(result)) closeMoneyRequest(scope, request);
    else if (parse(read(name))?.key === request.key) update({ recorded: true });
    return { result, isRepeat: Boolean(earlier) };
  } catch (error) {
    const latest = parse(read(name));
    // After a newer try with the same key, that one decides: this answer says nothing about it.
    if (latest?.key === request.key && latest.triedAt === request.triedAt) {
      if (!earlier && isClearRefusal(error)) closeMoneyRequest(scope, request);
      else
        update({
          conflict:
            (!earlier || earlier.conflict === true) &&
            axios.isAxiosError(error) &&
            error.response?.status === 409,
        });
    }
    throw error;
  }
}
