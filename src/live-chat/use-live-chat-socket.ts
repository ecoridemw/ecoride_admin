import { useEffect, useRef, useState } from 'react';
import type { ServerEvent } from './contract';
import type { LiveChatSession } from './session-token';
import { createLiveChatSocket, type LiveChatSocketStatus } from './socket';

export interface UseLiveChatSocketOptions {
  /** The Worker's WebSocket URL, or null to stay disconnected. */
  url: string | null;
  /** Changes when a different admin signs in, which replaces the socket. */
  adminId: string | null;
  getSession: (forceRefresh?: boolean) => Promise<LiveChatSession>;
  onEvent: (event: ServerEvent) => void;
  /** The socket opened after a gap: refetch what may have been missed. */
  onOpen?: () => void;
}

/**
 * Keeps one Live Chat WebSocket open while mounted. Use it only inside
 * `LiveChatProvider`; pages read events and status from the context.
 */
export function useLiveChatSocket({
  url,
  adminId,
  getSession,
  onEvent,
  onOpen,
}: UseLiveChatSocketOptions): LiveChatSocketStatus {
  const [status, setStatus] = useState<LiveChatSocketStatus>('closed');
  const handlers = useRef({ getSession, onEvent, onOpen });

  useEffect(() => {
    handlers.current = { getSession, onEvent, onOpen };
  });

  useEffect(() => {
    if (url === null || adminId === null) return;

    const socket = createLiveChatSocket({
      url,
      getSession: (forceRefresh) => handlers.current.getSession(forceRefresh),
      onEvent: (event) => handlers.current.onEvent(event),
      onOpen: () => handlers.current.onOpen?.(),
      onStatus: setStatus,
    });
    const wakeWhenVisible = () => {
      if (document.visibilityState === 'visible') socket.wake();
    };
    window.addEventListener('online', socket.wake);
    window.addEventListener('admin-auth-expired', socket.dispose);
    document.addEventListener('visibilitychange', wakeWhenVisible);
    socket.start();

    return () => {
      window.removeEventListener('online', socket.wake);
      window.removeEventListener('admin-auth-expired', socket.dispose);
      document.removeEventListener('visibilitychange', wakeWhenVisible);
      socket.dispose();
    };
  }, [url, adminId]);

  return status;
}
