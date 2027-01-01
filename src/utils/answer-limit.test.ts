import { AxiosError, CanceledError, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getActionError,
  mayHaveWorked,
  OUTCOME_UNKNOWN,
  RESULT_UNKNOWN,
  withAnswerLimit,
} from './answer-limit';
import { getUserFacingError } from './user-facing-error';

const answered = (status: number, data: unknown = {}) =>
  new AxiosError('failed', undefined, undefined, undefined, {
    status,
    data,
  } as AxiosResponse);
const textOf = (request: Promise<unknown>) =>
  withAnswerLimit(request, () => undefined).then(
    () => 'done',
    (error) => getUserFacingError(error, 'It was refused.'),
  );

describe('withAnswerLimit', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('gives the answer and stops its clock', async () => {
    await expect(textOf(Promise.resolve())).resolves.toBe('done');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps a refusal of our server a refusal', async () => {
    await expect(
      textOf(
        Promise.reject(answered(400, { error: 'The driver has a ride.' })),
      ),
    ).resolves.toBe('The driver has a ride.');
    await expect(textOf(Promise.reject(answered(500)))).resolves.toBe(
      'It was refused.',
    );
    await expect(textOf(Promise.reject(new CanceledError()))).resolves.toBe(
      'It was refused.',
    );
  });

  it('never calls a missing answer a refusal', async () => {
    await expect(
      textOf(Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK'))),
    ).resolves.toBe(OUTCOME_UNKNOWN);
    // These two come from the server in between, while ours may still be at work.
    for (const status of [502, 504])
      await expect(textOf(Promise.reject(answered(status)))).resolves.toBe(
        OUTCOME_UNKNOWN,
      );
  });

  it('does not call an action failed when our server may have done it', () => {
    const text = (error: unknown) => getActionError(error, 'It was refused.');
    expect(text(answered(400, { error: 'The driver has a ride.' }))).toBe(
      'The driver has a ride.',
    );
    expect(text(answered(403))).toBe('It was refused.');
    for (const error of [
      answered(500, { error: 'An unexpected error occurred' }),
      answered(504),
      new AxiosError('Network Error', 'ERR_NETWORK'),
    ]) {
      expect(text(error)).toBe(RESULT_UNKNOWN);
    }
  });

  it('still counts as a missing answer for the code that waits for it', async () => {
    const error = await withAnswerLimit(
      Promise.reject(answered(504)),
      () => undefined,
    ).catch((reason: unknown) => reason);
    expect(mayHaveWorked(error)).toBe(true);
    expect(mayHaveWorked(answered(400))).toBe(false);
  });

  it('stops waiting after the limit, and tells us when the answer comes later', async () => {
    const refusal = answered(400, { error: 'The driver has a ride.' });
    for (const refused of [false, true]) {
      let settle = () => {};
      const request = new Promise<void>((resolve, reject) => {
        settle = () => (refused ? reject(refusal) : resolve());
      });
      const onLateAnswer = vi.fn();
      const text = withAnswerLimit(request, onLateAnswer).catch((error) =>
        getUserFacingError(error, 'It was refused.'),
      );
      await vi.advanceTimersByTimeAsync(30_000);
      await expect(text).resolves.toBe(OUTCOME_UNKNOWN);
      expect(onLateAnswer).not.toHaveBeenCalled();
      settle();
      await vi.advanceTimersByTimeAsync(0);
      expect(onLateAnswer).toHaveBeenCalledOnce();
      expect(onLateAnswer.mock.calls[0][0]).toBe(refused ? refusal : undefined);
    }
  });
});
