import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveChat, useLiveChatEvents } from '../context/live-chat-context';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';

/**
 * The signed-in admin's Live Chat conversations, shared by the sidebar badge
 * and the Live Chat page. A realtime event reloads the list; while the socket
 * is down the list polls instead.
 */
export function useLiveChatConversations() {
  const { client, isEnabled, isConnected } = useLiveChat();
  const queryClient = useQueryClient();

  // Events can repeat, and invalidation is idempotent.
  useLiveChatEvents(() => {
    void queryClient.invalidateQueries({
      queryKey: adminQueryKeys.liveChat.conversations,
    });
  });

  return useQuery({
    queryKey: adminQueryKeys.liveChat.conversations,
    queryFn: () => client.listConversations(),
    select: (data) => data.conversations,
    enabled: isEnabled,
    refetchInterval: isConnected ? false : adminPollingTiers.standard,
  });
}

/** Total unread messages across every conversation, for the sidebar badge. */
export function useLiveChatUnreadTotal(): number {
  const { data } = useLiveChatConversations();
  return (data ?? []).reduce(
    (total, conversation) => total + conversation.unreadCount,
    0,
  );
}
