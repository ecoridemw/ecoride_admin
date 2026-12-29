import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { liveChatClient, liveChatSessionTokens } from '../live-chat';
import { readOpenConversationPath } from '../live-chat/browser-push';
import type { LiveChatClient } from '../live-chat/client';
import type { ServerEvent } from '../live-chat/contract';
import type { LiveChatSocketStatus } from '../live-chat/socket';
import {
  createUnsentMessages,
  type UnsentMessages,
} from '../live-chat/unsent-messages';
import { useLiveChatSocket } from '../live-chat/use-live-chat-socket';
import { isCorporatePortal, storagePrefix } from '../config/portal-scope';
import { hasAnyAdminTier } from '../utils/admin-access';
import { adminQueryKeys } from '../utils/admin-query';
import { useAuth } from './auth-context';

type LiveChatEventListener = (event: ServerEvent) => void;

interface LiveChatContextType {
  /** False when `VITE_LIVE_CHAT_URL` is unset, so Live Chat is off. */
  isConfigured: boolean;
  /**
   * True when the portal is configured and the signed-in user is an
   * operations admin or super admin. Live Chat queries run only then.
   */
  isEnabled: boolean;
  client: LiveChatClient;
  status: LiveChatSocketStatus;
  isConnected: boolean;
  /** The text of every message box, by conversation. Kept until we send it, delete it, log out or reload. */
  unsent: UnsentMessages;
  /** Null when nobody who can use Live Chat is signed in. */
  adminId: string | null;
  /** False when that admin has signed out since. Also works after the page that asks is gone. */
  isSignedIn: (adminId: string) => boolean;
  /**
   * Registers a listener for realtime events and returns its unsubscribe
   * function. An event can arrive twice, so listeners must be idempotent.
   */
  subscribe: (listener: LiveChatEventListener) => () => void;
}

const LiveChatContext = createContext<LiveChatContextType | undefined>(
  undefined,
);

interface LiveChatProviderProps {
  children: ReactNode;
}

/**
 * Owns the app's one Live Chat WebSocket. Mount it once, inside
 * `AuthProvider` and the React Query provider. Pages never open a socket.
 */
export function LiveChatProvider({ children }: LiveChatProviderProps) {
  const { user, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const listeners = useRef(new Set<LiveChatEventListener>());
  const [unsent] = useState(() =>
    createUnsentMessages(() => window.sessionStorage),
  );
  const signedIn = useRef<string | null>(null);
  // Live Chat is for operations admins only; other roles never open a socket.
  const isEligible =
    isAuthenticated &&
    !isCorporatePortal &&
    hasAnyAdminTier(user, ['admin', 'super_admin']);
  const adminId = isEligible ? (user?.id ?? null) : null;
  const isEnabled = liveChatClient.isConfigured && adminId !== null;

  // The token is per admin. Explicit logout fires no event, so drop it here too.
  useEffect(() => {
    unsent.belongTo(adminId && `${storagePrefix}:live-chat-unsent:${adminId}`);
    if (adminId === null) return;
    signedIn.current = adminId;
    return () => {
      signedIn.current = null;
      liveChatSessionTokens.clear();
      // A sign-out takes this provider away. React can also mount it again at once, and then the messages stay.
      queueMicrotask(() => {
        if (signedIn.current === null) unsent.belongTo(null);
      });
    };
  }, [adminId, unsent]);

  const status = useLiveChatSocket({
    url: liveChatClient.socketUrl,
    adminId,
    getSession: liveChatSessionTokens.getSession,
    onEvent: (event) => {
      listeners.current.forEach((listener) => listener(event));
    },
    // Events sent while the socket was down are gone; reload from the Worker.
    onOpen: () => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.liveChat.conversations,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.liveChat.allMessages,
      });
    },
  });

  // A notification click in `/sw.js` asks an open tab to show the
  // conversation, so the app routes there without a reload.
  const navigate = useNavigate();
  useEffect(() => {
    const container =
      typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
    if (!container) return;
    const onMessage = (event: MessageEvent) => {
      const path = readOpenConversationPath(event.data, window.location.origin);
      if (path !== null) navigate(path);
    };
    container.addEventListener('message', onMessage);
    container.startMessages();
    return () => container.removeEventListener('message', onMessage);
  }, [navigate]);

  const subscribe = useCallback((listener: LiveChatEventListener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const isSignedIn = useCallback((id: string) => signedIn.current === id, []);

  const value = useMemo<LiveChatContextType>(
    () => ({
      isConfigured: liveChatClient.isConfigured,
      isEnabled,
      client: liveChatClient,
      status,
      isConnected: status === 'open',
      unsent,
      adminId,
      isSignedIn,
      subscribe,
    }),
    [adminId, isEnabled, isSignedIn, status, subscribe, unsent],
  );

  return (
    <LiveChatContext.Provider value={value}>
      {children}
    </LiveChatContext.Provider>
  );
}

export function useLiveChat() {
  const context = useContext(LiveChatContext);
  if (context === undefined) {
    throw new Error('useLiveChat must be used within a LiveChatProvider');
  }
  return context;
}

/** Runs `handler` for every realtime event while the component is mounted. */
export function useLiveChatEvents(handler: LiveChatEventListener) {
  const { subscribe } = useLiveChat();
  const latest = useRef(handler);

  useEffect(() => {
    latest.current = handler;
  });

  useEffect(() => subscribe((event) => latest.current(event)), [subscribe]);
}
