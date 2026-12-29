import { useEffect, useRef, useState } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useLiveChat, useLiveChatEvents } from '../context/live-chat-context';
import type {
  ListConversationsResponse,
  ListMessagesResponse,
  MessageDto,
  PostMessageRequest,
} from '../live-chat/contract';
import {
  applyMessageToConversations,
  canRepeat,
  insertMessage,
  setConversationUnread,
  shouldMarkRead,
  upsertConversation,
} from '../live-chat/thread';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';
import { UserFacingError } from '../utils/user-facing-error';

type MessageData = InfiniteData<ListMessagesResponse, string | undefined>;

/**
 * One conversation's messages, newest page first; older pages load with
 * `fetchNextPage`. A realtime `message.created` event adds its message at
 * once. While the socket is down the thread polls instead, so it stays
 * current even when no event ever arrives.
 */
export function useLiveChatMessages(conversationId: string) {
  const { client, isEnabled, isConnected } = useLiveChat();
  const queryClient = useQueryClient();
  const queryKey = adminQueryKeys.liveChat.messages(conversationId);

  // Events can repeat; `insertMessage` ignores a message it already has.
  useLiveChatEvents((event) => {
    if (
      event.type !== 'message.created' ||
      event.message.conversationId !== conversationId
    ) {
      return;
    }
    const insert = () =>
      queryClient.setQueryData<MessageData>(queryKey, (data) =>
        insertMessage(data, event.message),
      );
    insert();
    const query = queryClient
      .getQueryCache()
      .find<ListMessagesResponse>({ queryKey, exact: true });
    if (query?.state.fetchStatus !== 'fetching') return;
    if (query.state.fetchMeta?.fetchMore) {
      // A "load older" fetch builds on the pages it started with, so it would
      // drop this message. Add it again once that fetch settles; cancelling
      // it would lose the click.
      void query.promise?.then(insert, insert);
    } else {
      // A refetch in flight (for example after a send) started before this
      // message existed and would drop it. Restart it.
      void queryClient.invalidateQueries({ queryKey });
    }
  });

  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      client.listMessages(conversationId, { before: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isEnabled,
    refetchInterval: isConnected ? false : adminPollingTiers.realtime,
  });
}

/** Writes a sent or received message into the cached thread and list. */
function useRecordMessage() {
  const queryClient = useQueryClient();
  return (message: MessageDto) => {
    queryClient.setQueryData<MessageData>(
      adminQueryKeys.liveChat.messages(message.conversationId),
      (data) => insertMessage(data, message),
    );
    queryClient.setQueryData<ListConversationsResponse>(
      adminQueryKeys.liveChat.conversations,
      (data) => applyMessageToConversations(data, message),
    );
  };
}

/**
 * Posts a message. Pass the same `clientMessageId` when retrying the same
 * text: the Worker then stores it once. After a send the thread and the list
 * reload, in case no realtime event follows.
 */
export function useSendLiveChatMessage(conversationId: string) {
  const { client, adminId, isSignedIn } = useLiveChat();
  const queryClient = useQueryClient();
  const recordMessage = useRecordMessage();

  return useMutation({
    onMutate: () => adminId,
    mutationFn: (request: Required<PostMessageRequest>) =>
      client.postMessage(conversationId, request),
    onSuccess: ({ message }, _, sender) => {
      if (sender === null || !isSignedIn(sender)) return;
      recordMessage(message);
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.liveChat.messages(conversationId),
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.liveChat.conversations,
      });
    },
  });
}

function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(
    () =>
      typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

/**
 * Marks the open conversation read up to its newest loaded message while the
 * tab is visible. The list's unread dot, its count and the sidebar badge read
 * the same cached list, so they update together.
 */
export function useMarkLiveChatRead(
  conversationId: string,
  unreadCount: number,
  newestMessageId: string | null,
) {
  const { client, adminId, isSignedIn } = useLiveChat();
  const queryClient = useQueryClient();
  const visible = useDocumentVisible();
  const lastMarked = useRef<string | null>(null);

  const { mutate, isPending } = useMutation({
    mutationFn: async (mark: { messageId: string; adminId: string }) => {
      // A repeat can come after we signed out. It must not go out in the name of the next admin on this tab.
      if (!isSignedIn(mark.adminId))
        throw new UserFacingError(
          'Your session expired. Please sign in again.',
          401,
        );
      return client.markRead(conversationId, mark.messageId);
    },
    onSuccess: (result, mark) => {
      if (!isSignedIn(mark.adminId)) return;
      queryClient.setQueryData<ListConversationsResponse>(
        adminQueryKeys.liveChat.conversations,
        (data) =>
          setConversationUnread(
            data,
            result.conversationId,
            result.unreadCount,
          ),
      );
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.liveChat.conversations,
      });
    },
    // Marking twice changes nothing, so a mark without an answer repeats by itself, up to 30 seconds apart.
    // After ten tries the conversation stays unread in the list until the next new message.
    retry: (failures, error) => failures < 10 && canRepeat(error),
  });

  useEffect(() => {
    if (!visible || isPending || adminId === null) return;
    if (
      !shouldMarkRead({
        unreadCount,
        newestMessageId,
        lastMarkedMessageId: lastMarked.current,
      })
    ) {
      return;
    }
    lastMarked.current = newestMessageId;
    if (newestMessageId !== null)
      mutate({ messageId: newestMessageId, adminId });
  }, [adminId, visible, isPending, unreadCount, newestMessageId, mutate]);
}

/**
 * Opens the direct conversation with another admin. The Worker returns the
 * existing one when it already exists, so a repeat never makes a duplicate.
 */
export function useOpenLiveChatConversation() {
  const { client } = useLiveChat();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (adminId: string) => client.openDirectConversation(adminId),
    onSuccess: ({ conversation }) => {
      queryClient.setQueryData<ListConversationsResponse>(
        adminQueryKeys.liveChat.conversations,
        (data) => upsertConversation(data, conversation),
      );
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.liveChat.conversations,
      });
    },
  });
}
