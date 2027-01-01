import { AxiosError, CanceledError, type AxiosResponse } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../api';
import { storagePrefix } from '../config/portal-scope';
import { mayHaveWorked } from './answer-limit';
import {
  ANOTHER_IS_OPEN,
  ANSWERED_MEANWHILE,
  CANNOT_KEEP,
  closeMoneyRequest,
  isRefused,
  NOT_CHECKED,
  openMoneyRequest,
  sendMoneyRequest,
  showsRefundOf,
  startMoneyPress,
  type MoneyPress,
  type OpenMoneyRequest,
} from './money-request';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (name: string) => stored.get(name) ?? null,
  setItem: (name: string, value: string) => void stored.set(name, value),
  removeItem: (name: string) => void stored.delete(name),
});

const answer = (status?: number, data?: object) =>
  new AxiosError(
    'example',
    undefined,
    undefined,
    undefined,
    status ? ({ status, data } as AxiosResponse) : undefined,
  );
/** The open request of a scope as a list, so that none is an empty one. */
const open = (scope: string) => {
  const request = openMoneyRequest(scope);
  return request ? [request] : [];
};
/** Presses once and returns the key that went out. */
const press = async (scope: string, amount: number | null, error?: unknown) => {
  let sent = '';
  await sendMoneyRequest(
    { press: startMoneyPress(['example']), scope, amount },
    async (key) => {
      sent = key;
      if (error) throw error;
    },
  ).catch(() => undefined);
  return sent;
};

describe('the key of a money action', () => {
  it.each([undefined, 409, 500, 502, 504])(
    'stays the same after no clear answer (%s)',
    async (status) => {
      const scope = `open-${status}`;
      const first = await press(scope, 1000, answer(status));
      expect(open(scope)).toMatchObject([{ key: first, amount: 1000 }]);
      expect(await press(scope, 1000)).toBe(first);
      expect(open(scope)).toEqual([]);
    },
  );

  it.each([400, 401, 403, 404, 422])(
    'is new after our server refused the only try (%s)',
    async (status) => {
      const scope = `refused-${status}`;
      const first = await press(scope, 1000, answer(status));
      expect(open(scope)).toEqual([]);
      expect(await press(scope, 1000)).not.toBe(first);
    },
  );

  it('stays when an earlier try is still open and the next one is refused', async () => {
    const first = await press('mixed', 1000, answer());
    expect(await press('mixed', 1000, answer(400))).toBe(first);
    expect(open('mixed')).toHaveLength(1);
    expect(isRefused(open('mixed')[0])).toBe(false);
  });

  it('gives one withdrawal when our server says conflict after the payout', async () => {
    // Our server saves the withdrawal, and then its connection breaks. It knows the key after that.
    const saved = new Map<string, string>();
    const withdraw = (breaks: boolean) =>
      sendMoneyRequest(
        { press: startMoneyPress(['example']), scope: 'broken', amount: 1000 },
        async (key) => {
          if (!saved.has(key)) saved.set(key, `withdrawal-${saved.size + 1}`);
          if (breaks) throw answer(409);
          return saved.get(key);
        },
      );
    await withdraw(true).catch(() => undefined);
    await withdraw(true).catch(() => undefined);
    expect(open('broken')).toHaveLength(1);
    expect((await withdraw(false)).result).toBe('withdrawal-1');
    expect(saved.size).toBe(1);
  });

  it('stays while the result is not final, also when a later answer is lost', async () => {
    const pay = (status: string, error?: unknown) => {
      let sent = '';
      return sendMoneyRequest(
        {
          press: startMoneyPress(['example']),
          scope: 'payout',
          amount: 1000,
          idOf: () => 'w1',
          isFinal: (result: string) => result === 'succeeded',
        },
        async (key) => {
          sent = key;
          if (error) throw error;
          return status;
        },
      ).then(
        () => sent,
        () => sent,
      );
    };
    const first = await pay('submitted');
    expect(open('payout')).toMatchObject([{ key: first, answerId: 'w1' }]);
    expect(await pay('', answer())).toBe(first);
    expect(open('payout')).toMatchObject([{ key: first, answerId: 'w1' }]);
    expect(await pay('succeeded')).toBe(first);
    expect(open('payout')).toEqual([]);
  });

  it('keeps a newer try open after a late refusal of the first one, until both are refused', async () => {
    let refuse = () => {};
    const first = sendMoneyRequest(
      { press: startMoneyPress(['example']), scope: 'late', amount: 1000 },
      () =>
        new Promise((_, reject) => {
          refuse = () => reject(answer(400));
        }),
    ).catch(() => undefined);
    await vi.waitFor(() => expect(open('late')).toHaveLength(1));
    const { key } = open('late')[0];
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await press('late', 1000, answer())).toBe(key);
    refuse();
    await first;
    expect(open('late')).toMatchObject([{ key }]);
    expect(isRefused(open('late')[0])).toBe(false);
  });

  it('is refused when the late answers of all tries are refusals', async () => {
    const refuse: (() => void)[] = [];
    const send = () =>
      sendMoneyRequest(
        { press: startMoneyPress(['example']), scope: 'both', amount: 1000 },
        () =>
          new Promise((_, reject) => {
            refuse.push(() => reject(answer(400)));
          }),
      ).catch(() => undefined);
    const tries = [send()];
    await vi.waitFor(() => expect(refuse).toHaveLength(1));
    tries.push(send());
    await vi.waitFor(() => expect(refuse).toHaveLength(2));
    refuse[1]();
    await tries[1];
    expect(isRefused(open('both')[0])).toBe(false);
    refuse[0]();
    await tries[0];
    expect(isRefused(open('both')[0])).toBe(true);
  });

  it('is new after success and for another person', async () => {
    const first = await press('person-1', 1000);
    const second = await press('person-1', 1000, answer());
    expect(second).not.toBe(first);
    expect(await press('person-10', 1000, answer())).not.toBe(second);
    expect(open('person-1')).toMatchObject([{ key: second }]);
  });

  it.each([
    ['amount', 2000, { caseId: 'c1', provider: 'airtel', destination: '1' }],
    ['case', 1000, { caseId: 'c2', provider: 'airtel', destination: '1' }],
    ['provider', 1000, { caseId: 'c1', provider: 'tnm', destination: '1' }],
    ['number', 1000, { caseId: 'c1', provider: 'airtel', destination: '2' }],
  ])(
    'sends nothing with another %s while the first one is open',
    async (field, amount, instruction) => {
      const scope = `changed-${field}`;
      const sent: string[] = [];
      const send = (
        request: Pick<OpenMoneyRequest, 'amount' | 'instruction'>,
      ) =>
        sendMoneyRequest(
          { press: startMoneyPress(['example']), scope, ...request },
          async (key) => {
            sent.push(key);
            throw answer();
          },
        );
      const first = {
        amount: 1000,
        instruction: { caseId: 'c1', provider: 'airtel', destination: '1' },
      };
      await expect(send(first)).rejects.toThrow('example');
      await expect(send({ amount, instruction })).rejects.toThrow(
        ANOTHER_IS_OPEN,
      );
      await expect(send(first)).rejects.toThrow('example');
      expect(sent).toHaveLength(2);
      expect(sent[1]).toBe(sent[0]);
    },
  );

  it('sends nothing new while another payment is open, but the open one again', async () => {
    const send = (scope: string, blockedBy: string[]) =>
      sendMoneyRequest(
        { press: startMoneyPress(['example']), scope, amount: null, blockedBy },
        async () => {
          throw answer();
        },
      );
    await expect(send('wallet', ['source'])).rejects.toThrow('example');
    await expect(send('source', ['wallet'])).rejects.toThrow(ANOTHER_IS_OPEN);
    expect(open('source')).toEqual([]);
    await expect(send('wallet', ['source'])).rejects.toThrow('example');
  });

  it('counts the refusals, and keeps the refund from before the first try', async () => {
    const scope = 'refusals';
    await sendMoneyRequest(
      {
        press: startMoneyPress(['example']),
        scope,
        amount: null,
        before: 'refund-1',
      },
      () => Promise.reject(answer(409, { error: 'Example conflict.' })),
    ).catch(() => undefined);
    expect(isRefused(open(scope)[0])).toBe(true);
    expect(open(scope)[0].before).toBe('refund-1');
    await press(scope, null, answer(400));
    expect(isRefused(open(scope)[0])).toBe(true);
    // Without an answer this try can still be at work, whatever a later one says.
    await press(scope, null, answer());
    await press(scope, null, answer(409, { error: 'Example conflict.' }));
    expect(isRefused(open(scope)[0])).toBe(false);
  });

  it('does not count a conflict without a reason as a refusal', async () => {
    await press('bare conflict', 1000, answer(409));
    expect(isRefused(open('bare conflict')[0])).toBe(false);
  });

  it('sends nothing when this browser does not keep the key', async () => {
    const send = vi.fn(async () => 'example');
    const started = startMoneyPress(['example']);
    const kept = stored.set;
    stored.set = () => stored;
    try {
      expect(() => startMoneyPress(['example'])).toThrow(CANNOT_KEEP);
      await expect(
        sendMoneyRequest(
          { press: started, scope: 'not-kept', amount: 1000 },
          send,
        ),
      ).rejects.toThrow(CANNOT_KEEP);
    } finally {
      stored.set = kept;
    }
    expect(send).not.toHaveBeenCalled();
    expect(open('not-kept')).toEqual([]);
  });

  it('does not close a newer request', async () => {
    await press('newer', 1000, answer());
    const [old] = open('newer');
    await closeMoneyRequest('newer', old);
    await press('newer', 1000, answer());
    await closeMoneyRequest('newer', old);
    expect(open('newer')).toHaveLength(1);
  });

  it('sends nothing when the request we saw got its answer since then', async () => {
    const first = await press('answered', 1000, answer());
    await press('answered', 1000);
    let isSent = false;
    await expect(
      sendMoneyRequest(
        {
          press: startMoneyPress(['example']),
          scope: 'answered',
          amount: 1000,
          expectedKey: first,
        },
        async () => {
          isSent = true;
        },
      ),
    ).rejects.toThrow(ANSWERED_MEANWHILE);
    expect(isSent).toBe(false);
    expect(open('answered')).toEqual([]);
  });

  it('says whether an earlier try was open', async () => {
    const send = () => Promise.resolve('example');
    const request = () => ({
      press: startMoneyPress(['repeat']),
      scope: 'repeat',
      amount: 1000,
    });
    expect(await sendMoneyRequest(request(), send)).toMatchObject({
      isRepeat: false,
    });
    await press('repeat', 1000, answer());
    expect(await sendMoneyRequest(request(), send)).toEqual({
      result: 'example',
      isRepeat: true,
    });
  });
});

it.each([
  ['the refund that our server named', 'own', 'own', 'old', true],
  ['a new refund after a lost answer', 'new', undefined, 'old', true],
  ['a later refund than the named one', 'later', 'own', 'old', true],
  ['the first refund of the case', 'own', undefined, undefined, true],
  ['the older refund only', 'old', 'own', 'old', false],
  ['no refund', null, 'own', undefined, false],
])('a case with %s', (_case, refundId, answerId, before, expected) => {
  const request = { answerId, before } as OpenMoneyRequest;
  expect(showsRefundOf(request, refundId)).toBe(expected);
});

it('does not close a request that another tab has sent again since', async () => {
  await press('sent again', 1000, answer());
  const [seen] = open('sent again');
  await press('sent again', 1000, answer());
  expect(await closeMoneyRequest('sent again', seen)).toBe(false);
  expect(open('sent again')).toHaveLength(1);
  const [latest] = open('sent again');
  expect(await closeMoneyRequest('sent again', latest)).toBe(true);
  expect(open('sent again')).toEqual([]);
});

it('sends nothing when somebody else signs in while it waits for another tab', async () => {
  let free = () => undefined as void;
  void navigator.locks.request(
    `${storagePrefix}:money-request`,
    () => new Promise<void>((resolve) => (free = resolve)),
  );
  const send = vi.fn(async () => 'example');
  const login = vi.spyOn(api, 'getStoredAdminLoginSessionId');
  login.mockReturnValue('first');
  const started = startMoneyPress(['lock']);
  const sending = sendMoneyRequest(
    { press: started, scope: 'lock', amount: 1000 },
    send,
  );
  login.mockReturnValue('next');
  free();
  await expect(sending).rejects.toThrow(NOT_CHECKED);
  expect(send).not.toHaveBeenCalled();
  expect(open('lock')).toEqual([]);
  login.mockRestore();
});

describe('two presses whose checks run at the same time', () => {
  const pay = (press: MoneyPress, scope: string) => {
    const send = vi.fn(async () => 'example');
    return sendMoneyRequest({ press, scope, amount: 1000 }, send).then(
      () => send,
      (error: Error) => {
        expect(send).not.toHaveBeenCalled();
        return error.message;
      },
    );
  };

  it('sends only the later one, also after that has its answer', async () => {
    const first = startMoneyPress(['case-1', 'rider-1']);
    const second = startMoneyPress(['case-2', 'rider-1']);
    expect(await pay(second, 'checks')).toHaveBeenCalledOnce();
    expect(open('checks')).toEqual([]);
    expect(await pay(first, 'checks')).toBe(ANSWERED_MEANWHILE);
    expect([first.isLastSent(), second.isLastSent()]).toEqual([false, true]);
  });

  it('says that another one is open while it is', async () => {
    const first = startMoneyPress(['case-3']);
    await press('checks open', 1000, answer(502));
    startMoneyPress(['case-3']);
    expect(await pay(first, 'checks open')).toBe(ANOTHER_IS_OPEN);
  });

  it('sends nothing after a check that began before another press sent something', async () => {
    const first = startMoneyPress(['rider-6', 'case-6']);
    const second = startMoneyPress(['rider-6', 'case-7']);
    first.markSent();
    expect(await pay(second, 'old check')).toBe(ANSWERED_MEANWHILE);
  });

  it('keeps the last one that sent something when a later press sends nothing', async () => {
    const first = startMoneyPress(['case-8']);
    expect(await pay(first, 'repeat unchecked')).toHaveBeenCalledOnce();
    startMoneyPress(['case-8']);
    expect(first.isLastSent()).toBe(true);
  });

  it('leaves another case alone', async () => {
    const first = startMoneyPress(['case-4']);
    startMoneyPress(['case-5']);
    expect(await pay(first, 'other case')).toHaveBeenCalledOnce();
  });
});

it('sends nothing when another tab does not free the lock in time', async () => {
  let free = () => undefined as void;
  void navigator.locks.request(
    `${storagePrefix}:money-request`,
    () => new Promise<void>((resolve) => (free = resolve)),
  );
  const limit = new AbortController();
  const timeout = vi
    .spyOn(AbortSignal, 'timeout')
    .mockReturnValue(limit.signal);
  const send = vi.fn(async () => 'example');
  const sending = sendMoneyRequest(
    { press: startMoneyPress(['held']), scope: 'held', amount: 1000 },
    send,
  );
  limit.abort(new DOMException('example', 'TimeoutError'));
  setTimeout(() => free(), 50);
  await expect(sending).rejects.toThrow(NOT_CHECKED);
  timeout.mockRestore();
  // The lock is free now, and the payment still does not go out.
  await press('after held', 1000);
  expect(send).not.toHaveBeenCalled();
  expect(open('held')).toEqual([]);
});

it('does not know the result of a payment that was cancelled on its way', async () => {
  const error = await sendMoneyRequest(
    { press: startMoneyPress(['left']), scope: 'left', amount: 1000 },
    async () => {
      throw new CanceledError();
    },
  ).catch((reason: unknown) => reason);
  expect(mayHaveWorked(error)).toBe(true);
  expect(open('left')).toHaveLength(1);
});

it('knows a clear refusal that came after the sign-in had ended', async () => {
  const ended = Object.assign(new CanceledError(), { status: 403 });
  await press('ended', 1000, ended);
  expect(open('ended')).toEqual([]);
  await press('ended twice', 1000, answer());
  await press('ended twice', 1000, ended);
  expect(open('ended twice')).toMatchObject([{ tries: 2, refused: 1 }]);
});
