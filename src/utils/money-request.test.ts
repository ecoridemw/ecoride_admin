import { AxiosError, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import {
  ANOTHER_IS_OPEN,
  ANSWERED_MEANWHILE,
  closeMoneyRequest,
  openMoneyRequest,
  sendMoneyRequest,
  type OpenMoneyRequest,
} from './money-request';

const answer = (status?: number) =>
  new AxiosError(
    'example',
    undefined,
    undefined,
    undefined,
    status ? ({ status } as AxiosResponse) : undefined,
  );
/** The open request of a scope as a list, so that none is an empty one. */
const open = (scope: string) => {
  const request = openMoneyRequest(scope);
  return request ? [request] : [];
};
/** Presses once and returns the key that went out. */
const press = async (scope: string, amount: number | null, error?: unknown) => {
  let sent = '';
  await sendMoneyRequest({ scope, amount }, async (key) => {
    sent = key;
    if (error) throw error;
  }).catch(() => undefined);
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
    expect(open('mixed')[0].conflict).toBeFalsy();
  });

  it('gives one withdrawal when our server says conflict after the payout', async () => {
    // Our server saves the withdrawal, and then its connection breaks. It knows the key after that.
    const saved = new Map<string, string>();
    const withdraw = (breaks: boolean) =>
      sendMoneyRequest({ scope: 'broken', amount: 1000 }, async (key) => {
        if (!saved.has(key)) saved.set(key, `withdrawal-${saved.size + 1}`);
        if (breaks) throw answer(409);
        return saved.get(key);
      });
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
          scope: 'payout',
          amount: 1000,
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
    expect(open('payout')).toMatchObject([{ key: first, recorded: true }]);
    expect(await pay('', answer())).toBe(first);
    expect(open('payout')).toMatchObject([{ key: first, recorded: true }]);
    expect(await pay('succeeded')).toBe(first);
    expect(open('payout')).toEqual([]);
  });

  it('lets a late refusal of the first try not decide about a newer one', async () => {
    let refuse = () => {};
    const first = sendMoneyRequest(
      { scope: 'late', amount: 1000 },
      () =>
        new Promise((_, reject) => {
          refuse = () => reject(answer(400));
        }),
    ).catch(() => undefined);
    const { key } = open('late')[0];
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await press('late', 1000, answer())).toBe(key);
    refuse();
    await first;
    expect(open('late')).toMatchObject([{ key }]);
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
        sendMoneyRequest({ scope, ...request }, async (key) => {
          sent.push(key);
          throw answer();
        });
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
      sendMoneyRequest({ scope, amount: null, blockedBy }, async () => {
        throw answer();
      });
    await expect(send('wallet', ['source'])).rejects.toThrow('example');
    await expect(send('source', ['wallet'])).rejects.toThrow(ANOTHER_IS_OPEN);
    expect(open('source')).toEqual([]);
    await expect(send('wallet', ['source'])).rejects.toThrow('example');
  });

  it('marks a conflict on the only try, and what was on record before it', async () => {
    await sendMoneyRequest(
      { scope: 'conflict', amount: null, before: 'refund-1:failed' },
      () => Promise.reject(answer(409)),
    ).catch(() => undefined);
    expect(open('conflict')).toMatchObject([
      { conflict: true, before: 'refund-1:failed' },
    ]);
    await press('conflict', null, answer(409));
    expect(open('conflict')[0].conflict).toBe(true);
    // Without an answer the last try can still be at work.
    await press('conflict', null, answer());
    await press('conflict', null, answer(409));
    expect(open('conflict')[0].conflict).toBeFalsy();
  });

  it('does not close a newer request', async () => {
    await press('newer', 1000, answer());
    const [old] = open('newer');
    closeMoneyRequest('newer', old);
    await press('newer', 1000, answer());
    closeMoneyRequest('newer', old);
    expect(open('newer')).toHaveLength(1);
  });

  it('sends nothing when the request we saw got its answer since then', async () => {
    const first = await press('answered', 1000, answer());
    await press('answered', 1000);
    let isSent = false;
    await expect(
      sendMoneyRequest(
        { scope: 'answered', amount: 1000, expectedKey: first },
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
    const request = { scope: 'repeat', amount: 1000 };
    expect(await sendMoneyRequest(request, send)).toMatchObject({
      isRepeat: false,
    });
    await press('repeat', 1000, answer());
    expect(await sendMoneyRequest(request, send)).toEqual({
      result: 'example',
      isRepeat: true,
    });
  });
});
