import { expect, it, vi } from 'vitest';
import {
  confirmedDriverAccess,
  runningDriverAccess,
  subscribeDriverAccess,
  trackDriverAccess,
} from './driver-access-requests';

it.each(['an answer', 'a refusal'])(
  'locks only this driver until %s',
  async (kind) => {
    const listener = vi.fn();
    const before = confirmedDriverAccess('driver-1');
    const stop = subscribeDriverAccess(listener);
    let finish = () => {};
    const request = trackDriverAccess(
      'driver-1',
      'restrict',
      new Promise<void>((resolve, reject) => {
        finish = kind === 'an answer' ? resolve : reject;
      }),
    );
    expect(runningDriverAccess('driver-1')).toBe('restrict');
    expect(runningDriverAccess('driver-2')).toBeUndefined();
    finish();
    await request.catch(() => undefined);
    expect(runningDriverAccess('driver-1')).toBeUndefined();
    expect(confirmedDriverAccess('driver-1') - before).toBe(
      kind === 'an answer' ? 1 : 0,
    );
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  },
);
