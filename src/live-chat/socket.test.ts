import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from './contract';
import {
  createLiveChatSocket,
  type LiveChatSocketLike,
  type LiveChatSocketStatus,
} from './socket';

const FIFTEEN_MINUTES = 15 * 60_000;

class FakeSocket implements LiveChatSocketLike {
  onopen: ((event: never) => void) | null = null;
  onmessage: ((event: never) => void) | null = null;
  onclose: ((event: never) => void) | null = null;
  onerror: ((event: never) => void) | null = null;
  closed = false;

  constructor(
    readonly url: string,
    readonly protocols: string[],
  ) {}

  close() {
    this.closed = true;
  }
  open() {
    this.onopen?.({} as never);
  }
  drop() {
    this.onclose?.({} as never);
  }
  receive(data: unknown) {
    this.onmessage?.({ data } as never);
  }
}

function setup(
  getSessionImpl?: (forceRefresh?: boolean) => Promise<{
    accessToken: string;
    expiresAt: number;
  }>,
) {
  const sockets: FakeSocket[] = [];
  const statuses: LiveChatSocketStatus[] = [];
  const events: ServerEvent[] = [];
  let minted = 0;
  const getSession = vi.fn(
    getSessionImpl ??
      (async () => {
        minted += 1;
        return {
          accessToken: `token-${minted}`,
          expiresAt: Date.now() + FIFTEEN_MINUTES,
        };
      }),
  );
  const onOpen = vi.fn();
  const socket = createLiveChatSocket({
    url: 'wss://chat.test/ws',
    getSession,
    onEvent: (event) => events.push(event),
    onStatus: (status) => statuses.push(status),
    onOpen,
    createSocket: (url, protocols) => {
      const created = new FakeSocket(url, protocols);
      sockets.push(created);
      return created;
    },
    delays: [1_000, 2_000, 5_000],
  });
  return { socket, sockets, statuses, events, getSession, onOpen };
}

/** Lets the awaited token request settle without moving the clock. */
const settle = () => vi.advanceTimersByTimeAsync(0);

const message = {
  id: 'm1',
  conversationId: 'c1',
  senderId: 'a2',
  body: 'Hello',
  createdAt: '2026-11-25T10:00:00Z',
};

describe('createLiveChatSocket', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: Date.parse('2026-11-25T10:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends the token as the second subprotocol and never in the URL', async () => {
    const { socket, sockets, statuses, onOpen } = setup();

    socket.start();
    await settle();
    sockets[0].open();

    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe('wss://chat.test/ws');
    expect(sockets[0].protocols).toEqual(['ecoride-live-chat.v1', 'token-1']);
    expect(statuses).toEqual(['connecting', 'open']);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('delivers valid frames and drops malformed ones', async () => {
    const { socket, sockets, events } = setup();
    socket.start();
    await settle();
    sockets[0].open();

    sockets[0].receive(JSON.stringify({ type: 'message.created', message }));
    sockets[0].receive('not json');
    sockets[0].receive(JSON.stringify({ type: 'something.new' }));
    sockets[0].receive(new ArrayBuffer(4));

    expect(events).toEqual([{ type: 'message.created', message }]);
  });

  it('reconnects with growing delays and resets them after an open', async () => {
    const { socket, sockets, statuses, onOpen } = setup();
    socket.start();
    await settle();
    sockets[0].open();

    sockets[0].drop();
    expect(statuses[statuses.length - 1]).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(999);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);

    sockets[1].drop();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(sockets).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(3);

    sockets[2].drop();
    await vi.advanceTimersByTimeAsync(5_000);
    sockets[3].drop();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(sockets).toHaveLength(5);

    sockets[4].open();
    expect(statuses[statuses.length - 1]).toBe('open');
    expect(onOpen).toHaveBeenCalledTimes(2);

    sockets[4].drop();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sockets).toHaveLength(6);
  });

  it('forces a new token after a rejected handshake', async () => {
    const { socket, sockets, getSession } = setup();
    socket.start();
    await settle();

    sockets[0].drop();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(getSession).toHaveBeenNthCalledWith(1, false);
    expect(getSession).toHaveBeenNthCalledWith(2, true);
    expect(sockets[1].protocols[1]).toBe('token-2');
  });

  it('retries when the token request fails for a reason other than auth', async () => {
    let calls = 0;
    const { socket, sockets, statuses } = setup(async () => {
      calls += 1;
      if (calls === 1) throw Object.assign(new Error('down'), { status: 503 });
      return { accessToken: 'token', expiresAt: Date.now() + FIFTEEN_MINUTES };
    });

    socket.start();
    await settle();
    expect(sockets).toHaveLength(0);
    expect(statuses).toEqual(['connecting', 'reconnecting']);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(sockets).toHaveLength(1);
  });

  it.each([401, 403])(
    'stops for good when the token request answers %i',
    async (status) => {
      const { socket, sockets, statuses } = setup(async () => {
        throw { response: { status } };
      });

      socket.start();
      await settle();
      socket.wake();
      await vi.advanceTimersByTimeAsync(60_000);

      expect(sockets).toHaveLength(0);
      expect(statuses).toEqual(['connecting', 'unauthorized']);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('opens a replacement with a new token before the old one expires', async () => {
    const { socket, sockets, statuses, events, getSession, onOpen } = setup();
    socket.start();
    await settle();
    sockets[0].open();

    await vi.advanceTimersByTimeAsync(FIFTEEN_MINUTES - 60_001);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(getSession).toHaveBeenLastCalledWith(true);
    expect(sockets).toHaveLength(2);
    expect(sockets[1].protocols[1]).toBe('token-2');
    // The old socket keeps serving until the new one is open.
    expect(sockets[0].closed).toBe(false);
    sockets[0].receive(JSON.stringify({ type: 'message.created', message }));
    expect(events).toHaveLength(1);

    sockets[1].open();
    expect(sockets[0].closed).toBe(true);
    expect(statuses).toEqual(['connecting', 'open']);
    // No gap, so no refetch.
    expect(onOpen).toHaveBeenCalledTimes(1);

    sockets[1].receive(JSON.stringify({ type: 'message.created', message }));
    expect(events).toHaveLength(2);
  });

  it('wake reconnects at once instead of waiting for the backoff', async () => {
    const { socket, sockets } = setup();
    socket.start();
    await settle();
    sockets[0].open();
    sockets[0].drop();

    socket.wake();
    await settle();
    expect(sockets).toHaveLength(2);

    // The pending backoff timer was replaced, not left to open a third socket.
    sockets[1].open();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sockets).toHaveLength(2);
  });

  it('wake does nothing while the socket is healthy', async () => {
    const { socket, sockets, getSession } = setup();
    socket.start();
    await settle();
    sockets[0].open();

    socket.wake();
    await settle();

    expect(sockets).toHaveLength(1);
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it('wake renews a token whose timer was held back in a background tab', async () => {
    const { socket, sockets } = setup();
    socket.start();
    await settle();
    sockets[0].open();

    // The clock moves on but the throttled timer has not fired.
    vi.setSystemTime(Date.now() + FIFTEEN_MINUTES);
    socket.wake();
    await settle();

    expect(sockets).toHaveLength(2);
    expect(sockets[1].protocols[1]).toBe('token-2');
  });

  it('dispose closes the socket and clears every timer', async () => {
    const { socket, sockets, statuses, events } = setup();
    socket.start();
    await settle();
    sockets[0].open();
    expect(vi.getTimerCount()).toBe(1);

    socket.dispose();

    expect(sockets[0].closed).toBe(true);
    expect(sockets[0].onclose).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(statuses[statuses.length - 1]).toBe('closed');

    sockets[0].receive(JSON.stringify({ type: 'message.created', message }));
    socket.wake();
    await vi.advanceTimersByTimeAsync(FIFTEEN_MINUTES);
    expect(events).toHaveLength(0);
    expect(sockets).toHaveLength(1);
  });

  it('dispose during the token request opens no socket', async () => {
    const { socket, sockets } = setup();
    socket.start();
    socket.dispose();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(sockets).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('dispose while reconnecting cancels the retry', async () => {
    const { socket, sockets } = setup();
    socket.start();
    await settle();
    sockets[0].open();
    sockets[0].drop();

    socket.dispose();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(sockets).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
