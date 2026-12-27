import axios from 'axios';
import { storagePrefix } from '../config/portal-scope';
import { createRequestId } from './request-id';
import { UserFacingError } from './user-facing-error';

/** A money action without a final answer yet. We keep its key, so another press cannot become a second action. */
export interface OpenMoneyRequest {
  key: string;
  /** `null` when our server chooses the amount. */
  amount: number | null;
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

const PREFIX = `${storagePrefix}:money-request:`;
// Used when the browser refuses storage; the key then lives until the page is reloaded.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

const nameOf = (scope: string, amount: number | null) =>
  `${PREFIX}${encodeURIComponent(scope)}:${amount ?? 'all'}`;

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

/** The open requests of one scope as text, oldest first, so React can compare it. */
export function openMoneyRequestsText(scope: string): string {
  const start = nameOf(scope, null).slice(0, -'all'.length);
  let stored: string[] = [];
  try {
    stored = Object.keys(localStorage);
  } catch {
    // Only the memory is left.
  }
  const names = new Set([...stored, ...memory.keys()]);
  return JSON.stringify(
    [...names]
      .filter((name) => name.startsWith(start))
      .map((name) => parse(read(name)))
      .filter((request) => request !== null)
      .sort((a, b) => a.startedAt - b.startedAt),
  );
}

/** The open requests of one scope at this moment, oldest first. */
export const openMoneyRequests = (scope: string) =>
  JSON.parse(openMoneyRequestsText(scope)) as OpenMoneyRequest[];

/** Forgets the key after a clear answer, unless another tab has started a new request since. */
export function closeMoneyRequest(scope: string, request: OpenMoneyRequest) {
  const name = nameOf(scope, request.amount);
  if (parse(read(name))?.key === request.key) write(name, null);
}

/** A refusal that our server gives before it saves anything. */
const isClearRefusal = (error: unknown) =>
  axios.isAxiosError(error) &&
  [400, 401, 403, 404, 422].includes(error.response?.status ?? 0);

/**
 * Sends a money action with the key of the earlier try, if that try has no clear answer yet. The scope names the
 * action and the person or case it is for. A refusal closes the request only when it was the only try: another one
 * can still be at work. A result that is not final keeps the key too. `expectedKey` is the open request that we saw when we pressed. If it got its answer since
 * then, we send nothing, because this press was meant to continue it.
 */
export async function sendMoneyRequest<T>(
  {
    scope,
    amount,
    before,
    expectedKey,
    isFinal = () => true,
  }: {
    scope: string;
    amount: number | null;
    before?: string;
    expectedKey?: string;
    isFinal?: (result: T) => boolean;
  },
  send: (key: string) => Promise<T>,
): Promise<{ result: T; isRepeat: boolean }> {
  const name = nameOf(scope, amount);
  const earlier = parse(read(name));
  if (expectedKey && earlier?.key !== expectedKey)
    throw new UserFacingError(ANSWERED_MEANWHILE);
  const now = Date.now();
  const request: OpenMoneyRequest = {
    ...(earlier ?? {
      key: createRequestId(),
      amount,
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
