import { AxiosError, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import type { SendDriverUpdateSmsResponse } from '../types';
import { afterSms, summarizeUpdateSms } from './update-sms';

const failure = (status?: number) =>
  new AxiosError(
    'example',
    undefined,
    undefined,
    undefined,
    status ? ({ status } as AxiosResponse) : undefined,
  );
const answer = (
  sentCount: number,
  failedDriverIds: string[] = [],
  skippedDriverIds: string[] = [],
): SendDriverUpdateSmsResponse => ({
  requestedCount: sentCount + failedDriverIds.length + skippedDriverIds.length,
  sentCount,
  failedCount: failedDriverIds.length,
  skippedCount: skippedDriverIds.length,
  sentAt: '2026-12-29T10:00:00Z',
  failedDriverIds,
  skippedDriverIds,
});

describe('summarizeUpdateSms', () => {
  it('is complete only when every driver got it', () => {
    expect(
      summarizeUpdateSms([{ driverIds: ['a'], response: answer(1) }]),
    ).toMatchObject({
      isComplete: true,
      text: 'Update SMS sent successfully to 1 driver.',
    });
  });

  it('does not call zero sent a success', () => {
    const outcome = summarizeUpdateSms([
      { driverIds: ['a'], response: answer(0, ['a']) },
    ]);
    expect(outcome).toMatchObject({ isComplete: false, failedIds: ['a'] });
    expect(outcome.text).toBe(
      'No update SMS was sent. It failed for 1 driver.',
    );
  });

  it('says who is left when a part was sent', () => {
    const outcome = summarizeUpdateSms(
      [{ driverIds: ['a', 'b', 'c'], response: answer(1, ['b'], ['c']) }],
      ['d'],
    );
    expect(outcome).toMatchObject({
      isComplete: false,
      failedIds: ['b'],
      unknownIds: [],
    });
    expect(outcome.text).toBe(
      'The update SMS went to 1 driver. It failed for 1 driver. We skipped 2 drivers without a phone number or a known app.',
    );
  });

  it.each([undefined, 500, 502])(
    'does not know the result after an error of our server (%s)',
    (status) => {
      const outcome = summarizeUpdateSms([
        { driverIds: ['a', 'b'], error: failure(status) },
      ]);
      expect(outcome).toMatchObject({
        isComplete: false,
        failedIds: [],
        unknownIds: ['a', 'b'],
      });
      expect(outcome.text).toMatch(/^We don't know whether it reached 2/);
    },
  );

  it('keeps the two requests of one press apart', () => {
    const outcome = summarizeUpdateSms([
      { driverIds: ['a'], response: answer(1) },
      { driverIds: ['b'], error: failure(400) },
      { driverIds: ['c'], error: failure() },
    ]);
    expect(outcome).toMatchObject({ failedIds: ['b'], unknownIds: ['c'] });
    expect(outcome.text).toBe(
      "The update SMS went to 1 driver. It failed for 1 driver. We don't know whether it reached 1 driver. Another one can arrive as a second SMS.",
    );
  });
});

it('keeps a driver in doubt until an SMS to that driver has clearly gone out', () => {
  const after = (
    unclear: string[],
    outcome: { sentIds?: string[]; unknownIds?: string[] },
  ) =>
    afterSms({ underWay: ['a', 'other'], unclear }, ['a'], {
      sentIds: [],
      unknownIds: [],
      ...outcome,
    });
  expect(after([], { unknownIds: ['a'] })).toEqual({
    underWay: ['other'],
    unclear: ['a'],
  });
  expect(after(['a'], { unknownIds: ['a'] }).unclear).toEqual(['a']);
  expect(after(['a', 'b'], { sentIds: ['a'] }).unclear).toEqual(['b']);
  // Nothing went out this time, so only an earlier SMS can still have arrived.
  expect(after([], {}).unclear).toEqual([]);
  expect(after(['a'], {}).unclear).toEqual(['a']);
});
