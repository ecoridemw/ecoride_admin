import { AxiosError, CanceledError, type AxiosResponse } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../api';
import { storagePrefix } from '../config/portal-scope';
import { mayHaveWorked } from './answer-limit';
import { cancelledRequest, NEVER_SENT } from './cancelled-request';
import {
  ANOTHER_IS_OPEN,
  ANSWERED_MEANWHILE,
  CANNOT_KEEP,
  endOf,
  isRefused,
  moneyRecord,
  NOT_CHECKED,
  openMoneyRequest,
  refusalOf,
  sendMoneyRequest,
  settleMoneyRequest,
  showsRefundOf,
  startMoneyPress,
  type MoneyPress,
  type MoneyProof,
  type MoneyRecord,
} from './money-request';
import { UserFacingError } from './user-facing-error';

/** The case names a final result of this payment now. */
const settle = (scope: string, seen: MoneyRecord) =>
  settleMoneyRequest(scope, seen, {
    readAt: Date.now(),
    id: 'result',
    isFinal: true,
  });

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

  it('ends when the late answers of all tries are refusals', async () => {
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
    expect(moneyRecord('both')?.end).toBe('refused');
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
      const send = (request: Pick<MoneyRecord, 'amount' | 'instruction'>) =>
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
    await settle('newer', old);
    await press('newer', 1000, answer());
    await settle('newer', old);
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
    expect(await sendMoneyRequest(request(), send)).toMatchObject({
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
  expect(showsRefundOf({ answerId, before }, refundId)).toBe(expected);
});

it('does not close a request that another tab has sent again since', async () => {
  await press('sent again', 1000, answer());
  const [seen] = open('sent again');
  await press('sent again', 1000, answer());
  expect(await settle('sent again', seen)).toBeUndefined();
  expect(open('sent again')).toHaveLength(1);
  const [latest] = open('sent again');
  expect(await settle('sent again', latest)).toBe('done');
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
  });

  it('says that another one is open while it is', async () => {
    const first = startMoneyPress(['case-3']);
    await press('checks open', 1000, answer(502));
    startMoneyPress(['case-3']);
    expect(await pay(first, 'checks open')).toBe(ANOTHER_IS_OPEN);
  });

  it('sends nothing after a check that began before another press sent something', async () => {
    const second = startMoneyPress(['case-7'], ['old check']);
    await press('old check', 1000);
    expect(await pay(second, 'old check')).toBe(ANSWERED_MEANWHILE);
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
  expect(open('ended twice')).toMatchObject([
    { tries: [{ state: 'unknown' }, { state: 'refused' }] },
  ]);
});

describe('the record of a payment', () => {
  const reason = (scope: string) => refusalOf(moneyRecord(scope));

  it('stays after its end, until the next payment goes out', async () => {
    const first = await press('ends', 1000);
    expect(moneyRecord('ends')).toMatchObject({ key: first, end: 'done' });
    const next = await press('ends', 1000, answer());
    expect(moneyRecord('ends')).toMatchObject({ key: next });
    expect(moneyRecord('ends')?.end).toBeUndefined();
  });

  it('keeps a refusal when a later press sends nothing', async () => {
    const refusal = answer(400, { error: 'Example refusal.' });
    await press('kept', 1000, refusal);
    expect(reason('kept')).toBe(refusal);
    startMoneyPress(['kept']);
    await sendMoneyRequest(
      {
        press: startMoneyPress(['kept']),
        scope: 'kept',
        amount: 1000,
        expectedKey: 'another',
      },
      async () => 'example',
    ).catch(() => undefined);
    expect(reason('kept')).toBe(refusal);
    await press('kept', 1000, answer());
    expect(reason('kept')).toBeUndefined();
  });

  it('shows no refusal of an early try once our server has taken a later one', async () => {
    let refuse = () => undefined as void;
    const first = sendMoneyRequest(
      { press: startMoneyPress(['a']), scope: 'taken', amount: 1000 },
      () =>
        new Promise((_, reject) => {
          refuse = () => reject(answer(400));
        }),
    ).catch(() => undefined);
    await vi.waitFor(() => expect(open('taken')).toHaveLength(1));
    await sendMoneyRequest(
      {
        press: startMoneyPress(['b']),
        scope: 'taken',
        amount: 1000,
        isFinal: () => false,
      },
      async () => 'example',
    );
    refuse();
    await first;
    expect(reason('taken')).toBeUndefined();
    expect(open('taken')).toHaveLength(1);
  });

  it('shows a refusal only to the sign-in that pressed', async () => {
    const login = vi.spyOn(api, 'getStoredAdminLoginSessionId');
    login.mockReturnValue('first');
    await press('private', 1000, answer(422, { error: 'Example refusal.' }));
    expect(reason('private')).toBeDefined();
    login.mockReturnValue('next');
    expect(reason('private')).toBeUndefined();
    login.mockRestore();
    expect(JSON.stringify([...stored])).not.toContain('Example refusal.');
  });

  it.each([
    ['stopped before it left', cancelledRequest(NEVER_SENT), NOT_CHECKED],
    [
      'without a new sign-in',
      Object.assign(new UserFacingError('Example: sign in again.'), {
        status: NEVER_SENT,
      }),
      'Example: sign in again.',
    ],
  ])('is not open after a payment %s', async (name, notSent, expected) => {
    await expect(
      sendMoneyRequest(
        { press: startMoneyPress([name]), scope: name, amount: 2000 },
        () => Promise.reject(notSent),
      ),
    ).rejects.toThrow(expected);
    expect(moneyRecord(name)).toBeNull();
  });

  it('keeps what happened to the other tries when one did not leave', async () => {
    let refuse = () => undefined as void;
    const refusal = answer(400);
    const first = sendMoneyRequest(
      { press: startMoneyPress(['c']), scope: 'left alone', amount: 1000 },
      () =>
        new Promise((_, reject) => {
          refuse = () => reject(refusal);
        }),
    ).catch(() => undefined);
    await vi.waitFor(() => expect(open('left alone')).toHaveLength(1));
    await sendMoneyRequest(
      { press: startMoneyPress(['d']), scope: 'left alone', amount: 1000 },
      async () => {
        refuse();
        await first;
        throw cancelledRequest(NEVER_SENT);
      },
    ).catch(() => undefined);
    expect(moneyRecord('left alone')).toMatchObject({
      tries: [{ state: 'refused' }],
      end: 'refused',
    });
    expect(reason('left alone')).toBe(refusal);
  });

  it('keeps the mark of a conflict after the sign-in has ended, without its text', async () => {
    const conflict = answer(409, { error: 'Example conflict.' });
    await press('marked', 1000, cancelledRequest(conflict));
    expect(open('marked')).toMatchObject([
      { tries: [{ state: 'refused', isConflict: true }] },
    ]);
    expect(JSON.stringify(cancelledRequest(conflict))).not.toContain(
      'Example conflict.',
    );
    await press('unmarked', 1000, cancelledRequest(answer(409)));
    expect(open('unmarked')).toMatchObject([{ tries: [{ state: 'unknown' }] }]);
  });

  it('shows a conflict without a reason until the payment is done', async () => {
    const bare = answer(409);
    await press('bare', 1000, bare);
    expect(reason('bare')).toBe(bare);
    await settle('bare', open('bare')[0]);
    expect(reason('bare')).toBeUndefined();
  });

  it('keeps no instruction after the end, only the case', async () => {
    const instruction = { caseId: 'c1', note: 'Example reason' };
    for (const [scope, send] of [
      ['told', async () => 'example'],
      ['told no', () => Promise.reject(answer(400))],
    ] as const) {
      await sendMoneyRequest(
        { press: startMoneyPress([scope]), scope, amount: 1000, instruction },
        send,
      ).catch(() => undefined);
      expect(moneyRecord(scope)?.instruction).toEqual({ caseId: 'c1' });
    }
    await press('told later', 1000, answer());
    await settle('told later', open('told later')[0]);
    expect(moneyRecord('told later')?.instruction).toEqual({});
  });

  it('brings the refused payment back when the next one did not leave', async () => {
    const refusal = answer(400);
    await press('came back', 1000, refusal);
    const before = moneyRecord('came back');
    await press('came back', 2000, cancelledRequest(NEVER_SENT));
    expect(moneyRecord('came back')).toEqual(before);
    expect(reason('came back')).toBe(refusal);
    await press('came back', 2000);
    expect(moneyRecord('came back')).not.toHaveProperty('previous');
    expect(reason('came back')).toBeUndefined();
  });

  it('is held back by a withdrawal for its own case, not for another one', async () => {
    await sendMoneyRequest(
      {
        press: startMoneyPress(['g']),
        scope: 'rider',
        amount: 1000,
        instruction: { caseId: 'c1' },
      },
      () => Promise.reject(answer()),
    ).catch(() => undefined);
    const refund = (caseId: string) =>
      sendMoneyRequest(
        {
          press: startMoneyPress([caseId]),
          scope: `refund of ${caseId}`,
          amount: null,
          blockedBy: ['rider'],
          caseId,
        },
        async () => 'example',
      );
    await expect(refund('c1')).rejects.toThrow(ANOTHER_IS_OPEN);
    await expect(refund('c2')).resolves.toMatchObject({ result: 'example' });
    stored.set(`${storagePrefix}:money-request:rider`, 'not readable');
    await expect(refund('c3')).rejects.toThrow(CANNOT_KEEP);
  });

  it('never opens again after a late answer', async () => {
    let lose = () => undefined as void;
    const first = sendMoneyRequest(
      { press: startMoneyPress(['e']), scope: 'late end', amount: 1000 },
      () =>
        new Promise((_, reject) => {
          lose = () => reject(answer());
        }),
    ).catch(() => undefined);
    await vi.waitFor(() => expect(open('late end')).toHaveLength(1));
    await settle('late end', open('late end')[0]);
    lose();
    await first;
    expect(moneyRecord('late end')?.end).toBe('done');
  });

  it('sends nothing while there is a record that we cannot read', async () => {
    stored.set(
      `${storagePrefix}:money-request:old`,
      JSON.stringify({ key: 'example', amount: 1, instruction: {}, tries: 1 }),
    );
    const send = vi.fn(async () => 'example');
    for (const where of [
      { scope: 'old' },
      { scope: 'beside', blockedBy: ['old'] },
    ])
      await expect(
        sendMoneyRequest(
          { press: startMoneyPress(['f']), amount: 1000, ...where },
          send,
        ),
      ).rejects.toThrow(CANNOT_KEEP);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('the end of a payment', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const refused = { id: 'a', at: 10, state: 'refused' } as const;
  const conflict = { ...refused, isConflict: true };
  const lost = { id: 'b', at: 10, state: 'unknown' } as const;
  const waiting = { id: 'c', at: 10, state: 'open' } as const;
  const taken = { id: 'd', at: 10, state: 'accepted' } as const;
  const record = (change: Partial<MoneyRecord>): MoneyRecord => ({
    v: 2,
    key: 'k1',
    amount: 1000,
    instruction: {},
    startedAt: 10,
    changedAt: 20,
    before: 'old',
    tries: [lost],
    ...change,
  });
  const proof = (change: Partial<MoneyProof> = {}): MoneyProof => ({
    readAt: 20,
    id: 'own',
    isFinal: true,
    ...change,
  });
  const nothing = proof({ id: 'old' });
  const old = proof({ id: 'old', readAt: 11 + DAY });

  it.each<[string, Partial<MoneyRecord>, MoneyProof | undefined, unknown]>([
    ['every try refused', { tries: [refused, refused] }, undefined, 'refused'],
    ['no answer yet', { tries: [waiting] }, nothing, undefined],
    [
      'refused after a lost one',
      { tries: [lost, refused] },
      nothing,
      undefined,
    ],
    ['the same a day later', { tries: [lost, refused] }, old, 'refused'],
    ['an accepted one a day later', { tries: [taken] }, old, undefined],
    ['a conflict alone', { tries: [conflict] }, undefined, undefined],
    ['a conflict, nothing new', { tries: [conflict] }, nothing, 'refused'],
    [
      'a conflict, the case read before it',
      { tries: [conflict] },
      proof({ id: 'old', readAt: 19 }),
      undefined,
    ],
    [
      'a conflict while the first try has no answer',
      { tries: [waiting, conflict] },
      nothing,
      undefined,
    ],
    [
      'a conflict, a new one without a final result',
      { tries: [conflict] },
      proof({ isFinal: false }),
      undefined,
    ],
    ['a lost answer, a final new one', {}, proof(), 'done'],
    ['the same, read earlier', {}, proof({ readAt: 19 }), undefined],
    [
      'our own, not final',
      { answerId: 'own' },
      proof({ isFinal: false }),
      undefined,
    ],
    ['our own, final', { answerId: 'own' }, proof(), 'done'],
    [
      'a later one than ours',
      { answerId: 'own' },
      proof({ id: 'later' }),
      undefined,
    ],
    [
      'a later one, ours was final',
      { answerId: 'own', isAnswerFinal: true },
      proof({ id: 'later' }),
      'done',
    ],
  ])('%s', (_name, change, shown, expected) => {
    expect(endOf(record(change), shown)).toBe(expected);
  });
});
