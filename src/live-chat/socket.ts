import { LIVE_CHAT_SOCKET_PROTOCOL } from './client';
import { parseJson, parseServerEvent, type ServerEvent } from './contract';
import {
  LIVE_CHAT_MIN_RENEW_DELAY_MS,
  LIVE_CHAT_TOKEN_REFRESH_MARGIN_MS,
  readErrorStatus,
  type LiveChatSession,
} from './session-token';

/**
 * - `connecting`: the first attempt is under way.
 * - `open`: events are flowing.
 * - `reconnecting`: the socket dropped and a retry is pending or under way.
 * - `unauthorized`: the API refused a chat token, so nothing is retried.
 * - `closed`: not started, or disposed.
 */
export type LiveChatSocketStatus =
  'closed' | 'connecting' | 'open' | 'reconnecting' | 'unauthorized';

/** The part of a browser `WebSocket` the connection uses. */
export interface LiveChatSocketLike {
  onopen: ((event: never) => void) | null;
  onmessage: ((event: never) => void) | null;
  onclose: ((event: never) => void) | null;
  onerror: ((event: never) => void) | null;
  close: (code?: number, reason?: string) => void;
}

export interface LiveChatSocketOptions {
  url: string;
  getSession: (forceRefresh?: boolean) => Promise<LiveChatSession>;
  /**
   * Called for every valid frame. A frame can arrive twice around a token
   * renewal or a reconnect, so handlers must be idempotent.
   */
  onEvent: (event: ServerEvent) => void;
  onStatus: (status: LiveChatSocketStatus) => void;
  /**
   * Called when the socket opens after a gap, the first connection included.
   * Events sent during the gap are lost, so refetch here.
   */
  onOpen?: () => void;
  createSocket?: (url: string, protocols: string[]) => LiveChatSocketLike;
  delays?: readonly number[];
  renewMarginMs?: number;
  now?: () => number;
}

export const LIVE_CHAT_RECONNECT_DELAYS: readonly number[] = [
  1_000, 2_000, 5_000, 10_000, 30_000,
];

/**
 * A socket counts as healthy once it has stayed open this long or delivered
 * a frame. Only then does the backoff start again from its first step.
 */
export const LIVE_CHAT_STABLE_OPEN_MS = 10_000;

/**
 * Owns one Live Chat WebSocket: connect, reconnect with backoff, and token
 * renewal. The Worker closes a socket when its token expires, so shortly
 * before that a second socket is opened with a new token and the old one is
 * closed only after the new one is open.
 */
export function createLiveChatSocket({
  url,
  getSession,
  onEvent,
  onStatus,
  onOpen,
  createSocket = (socketUrl, protocols) => new WebSocket(socketUrl, protocols),
  delays = LIVE_CHAT_RECONNECT_DELAYS,
  renewMarginMs = LIVE_CHAT_TOKEN_REFRESH_MARGIN_MS,
  now = Date.now,
}: LiveChatSocketOptions) {
  let disposed = false;
  let stopped = false;
  let attempted = false;
  let connecting = false;
  let failures = 0;
  // A handshake rejection carries no reason in the browser. After one, or
  // after a socket that closed before it proved healthy, the next attempt
  // mints a new token in case the cached one was refused.
  let refreshTokenNext = false;
  // The last token minted on a forced refresh. A failed attempt that used it
  // does not force another mint.
  let freshToken: string | undefined;
  let renewAt: number | undefined;
  let current: LiveChatSocketLike | undefined;
  // Whether `current` has proved healthy, and the token it was opened with.
  let currentStable = false;
  let currentToken: string | undefined;
  let candidate: LiveChatSocketLike | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let renewTimer: ReturnType<typeof setTimeout> | undefined;
  let stableTimer: ReturnType<typeof setTimeout> | undefined;
  let status: LiveChatSocketStatus = 'closed';

  const setStatus = (next: LiveChatSocketStatus) => {
    if (status === next) return;
    status = next;
    onStatus(next);
  };

  const clearRetry = () => {
    if (retryTimer !== undefined) clearTimeout(retryTimer);
    retryTimer = undefined;
  };

  const clearRenew = () => {
    if (renewTimer !== undefined) clearTimeout(renewTimer);
    renewTimer = undefined;
    renewAt = undefined;
  };

  const clearStable = () => {
    if (stableTimer !== undefined) clearTimeout(stableTimer);
    stableTimer = undefined;
  };

  const markStable = () => {
    clearStable();
    currentStable = true;
    failures = 0;
  };

  /** After a failed attempt, mint a new token unless that one was just minted. */
  const refreshUnlessFresh = (token: string | undefined) => {
    refreshTokenNext = token !== freshToken;
  };

  const release = (socket: LiveChatSocketLike) => {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.onerror = null;
    try {
      socket.close(1000);
    } catch {
      // Already closed.
    }
  };

  const scheduleRetry = () => {
    clearRetry();
    const delay = delays[Math.min(failures, delays.length - 1)] ?? 30_000;
    failures += 1;
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      void connect();
    }, delay);
  };

  const scheduleRenew = (expiresAt: number) => {
    clearRenew();
    // The floor keeps a skewed or nearly spent expiry from renewing in a loop.
    const delay = Math.max(
      LIVE_CHAT_MIN_RENEW_DELAY_MS,
      expiresAt - renewMarginMs - now(),
    );
    renewAt = now() + delay;
    renewTimer = setTimeout(() => {
      renewTimer = undefined;
      refreshTokenNext = true;
      void connect();
    }, delay);
  };

  const handleMessage = (data: unknown) => {
    if (typeof data !== 'string') return;
    const json = parseJson(data);
    if (!json.ok) return;
    const event = parseServerEvent(json.value);
    // An unknown or malformed frame is dropped: a newer Worker must not break this client.
    if (event.ok) onEvent(event.value);
  };

  async function connect(): Promise<void> {
    if (disposed || stopped || connecting) return;
    clearRetry();
    connecting = true;
    if (current === undefined) {
      setStatus(attempted ? 'reconnecting' : 'connecting');
    }
    attempted = true;

    const forceRefresh = refreshTokenNext;
    refreshTokenNext = false;
    let session: LiveChatSession;
    try {
      session = await getSession(forceRefresh);
      if (forceRefresh) freshToken = session.accessToken;
    } catch (error) {
      connecting = false;
      if (disposed) return;
      const httpStatus = readErrorStatus(error);
      if (httpStatus === 401 || httpStatus === 403) {
        // The admin session ended or lost chat access. Retrying cannot help.
        stopped = true;
        clearRenew();
        clearStable();
        if (current !== undefined) release(current);
        current = undefined;
        setStatus('unauthorized');
        return;
      }
      if (current === undefined) setStatus('reconnecting');
      scheduleRetry();
      return;
    }
    if (disposed) {
      connecting = false;
      return;
    }

    let socket: LiveChatSocketLike;
    try {
      socket = createSocket(url, [
        LIVE_CHAT_SOCKET_PROTOCOL,
        session.accessToken,
      ]);
    } catch {
      connecting = false;
      if (current === undefined) setStatus('reconnecting');
      scheduleRetry();
      return;
    }
    candidate = socket;

    socket.onopen = () => {
      if (candidate !== socket) return;
      candidate = undefined;
      connecting = false;
      const previous = current;
      current = socket;
      currentToken = session.accessToken;
      currentStable = false;
      if (previous !== undefined) release(previous);
      // The backoff resets only once this socket proves healthy, so a socket
      // that the Worker closes right after the handshake still backs off.
      clearStable();
      stableTimer = setTimeout(() => {
        stableTimer = undefined;
        if (socket === current) markStable();
      }, LIVE_CHAT_STABLE_OPEN_MS);
      scheduleRenew(session.expiresAt);
      setStatus('open');
      if (previous === undefined) onOpen?.();
    };
    socket.onmessage = (event: { data: unknown }) => {
      if (socket !== current) return;
      if (!currentStable) markStable();
      handleMessage(event.data);
    };
    socket.onerror = () => {
      // A close event always follows; recovery happens there.
    };
    socket.onclose = () => {
      if (disposed) return;
      if (socket === candidate) {
        candidate = undefined;
        connecting = false;
        refreshUnlessFresh(session.accessToken);
        if (current === undefined) setStatus('reconnecting');
        scheduleRetry();
        return;
      }
      if (socket !== current) return;
      if (!currentStable) refreshUnlessFresh(currentToken);
      current = undefined;
      currentToken = undefined;
      currentStable = false;
      clearStable();
      clearRenew();
      setStatus('reconnecting');
      // A replacement that is already connecting takes over when it opens.
      if (!connecting) scheduleRetry();
    };
  }

  return {
    /** Starts the first connection. Safe to call again. */
    start: () => {
      if (!attempted) void connect();
    },
    /**
     * Call on `online` and when the tab becomes visible. Reconnects at once
     * when the socket is down, and renews a token whose timer was held back
     * while the tab was in the background.
     */
    wake: () => {
      if (disposed || stopped || connecting) return;
      if (current === undefined) {
        failures = 0;
        void connect();
      } else if (renewAt !== undefined && now() >= renewAt) {
        clearRenew();
        refreshTokenNext = true;
        void connect();
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      clearRetry();
      clearRenew();
      clearStable();
      if (candidate !== undefined) release(candidate);
      if (current !== undefined) release(current);
      candidate = undefined;
      current = undefined;
      setStatus('closed');
    },
  };
}

export type LiveChatSocket = ReturnType<typeof createLiveChatSocket>;
