import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import {
  BorderedPageSection,
  DataState,
  InlineNotice,
  PageHeader,
} from '../../components';
import {
  ActionSnackbar,
  type ActionSnackbarMessage,
} from '../../components/action-snackbar';
import {
  ConversationList,
  type ConversationFilter,
  type ConversationListItem,
} from '../../components/live-chat/conversation-list';
import { NewConversationPanel } from '../../components/live-chat/new-conversation-panel';
import { ThreadPane } from '../../components/live-chat/thread-pane';
import { EcorideArrowLeftIcon } from '@/icons-barrel';
import { getLiveChatDirectory, getUserFacingError } from '../../api';
import { canRepeat, type PendingSend } from '../../live-chat/thread';
import { useAuth } from '../../context/auth-context';
import { useLiveChat } from '../../context/live-chat-context';
import { useLiveChatConversations } from '../../hooks/use-live-chat-conversations';
import { useBrowserPush } from '../../hooks/use-browser-push';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';

/** `/live-chat?c=<id>`; push notifications open this link too. */
const CONVERSATION_PARAM = 'c';
const FILTER_PARAM = 'filter';
const UNKNOWN_ADMIN_NAME = 'Former admin';

function readFilter(value: string | null): ConversationFilter {
  return value === 'unread' ? 'unread' : 'all';
}

/**
 * Admin-to-admin Live Chat: the conversation list on the left and the thread
 * pane on the right, under the page header. On phones one pane shows at a time.
 */
export default function LiveChatPage() {
  const { user } = useAuth();
  const { isConfigured, isEnabled, client } = useLiveChat();
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = readFilter(searchParams.get(FILTER_PARAM));
  const selectedId = searchParams.get(CONVERSATION_PARAM);
  const currentAdminId = user?.id ?? null;
  const [isPickerOpen, setPickerOpen] = useState(false);
  const [notice, setNotice] = useState<ActionSnackbarMessage | null>(null);
  const [unsent] = useState(() => new Map<string, PendingSend>());
  const dismissNotice = useCallback(() => setNotice(null), []);

  // Browser notifications: off until the admin clicks the control below.
  const push = useBrowserPush({
    enabled: isEnabled,
    api: client,
    onNotice: setNotice,
  });
  // Blocked and unsupported browsers get an inline notice instead of the button.
  const showPushControl = isEnabled && (push.state === 'on' || push.state === 'off');

  const conversations = useLiveChatConversations();
  const directory = useQuery({
    queryKey: adminQueryKeys.liveChat.directory,
    queryFn: getLiveChatDirectory,
    enabled: isEnabled,
    staleTime: adminPollingTiers.slow,
  });

  const names = useMemo(
    () =>
      new Map((directory.data ?? []).map((entry) => [entry.id, entry.name])),
    [directory.data],
  );
  const items = useMemo<ConversationListItem[]>(() => {
    return [...(conversations.data ?? [])]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((conversation) => {
        const others = conversation.participantIds.filter(
          (id) => id !== currentAdminId,
        );
        const name =
          others.length === 0
            ? 'You'
            : others
                .map((id) => names.get(id) ?? UNKNOWN_ADMIN_NAME)
                .join(', ');
        return { conversation, name };
      });
  }, [conversations.data, names, currentAdminId]);

  const selected =
    items.find((item) => item.conversation.id === selectedId) ?? null;

  const updateParams = (
    changes: Record<string, string | null>,
    replace: boolean,
  ) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace });
  };

  // Names fill in when the directory arrives; until then, or if it fails,
  // rows show the "Former admin" fallback.
  const isLoading = conversations.isLoading;
  const isError = conversations.isError;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live Chat"
        subtitle="Message other admins in real time."
        right={
          isEnabled ? (
            <div className="flex flex-wrap items-center gap-2">
              {showPushControl ? (
                push.state === 'on' ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={push.isBusy}
                    onClick={push.disable}
                  >
                    Turn off notifications
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={push.isBusy}
                    onClick={push.enable}
                  >
                    Turn on notifications
                  </button>
                )
              ) : null}
              <button
                type="button"
                className="btn-primary"
                onClick={() => setPickerOpen(true)}
              >
                New conversation
              </button>
            </div>
          ) : undefined
        }
      />

      {isEnabled && push.state === 'blocked' ? (
        <InlineNotice
          tone="warning"
          icon
          title="Notifications are blocked"
        >
          Your browser blocks notifications for this site. To get Live Chat
          notifications, allow them in the site settings and reload the page.
        </InlineNotice>
      ) : null}
      {isEnabled && push.state === 'unsupported' ? (
        <InlineNotice
          tone="info"
          icon
          title="Notifications are not available in this browser"
        >
          Use desktop Chrome, Edge or Firefox to get Live Chat notifications.
          On iPhone and iPad they need the portal added to the Home Screen.
        </InlineNotice>
      ) : null}

      <BorderedPageSection
        padding="none"
        dividers="both"
      >
        {!isConfigured ? (
          <DataState
            kind="empty"
            icon={
              <InboxOutlinedIcon
                sx={{ fontSize: 48 }}
                className="text-muted-foreground"
              />
            }
            title="Live Chat is not available"
            description="Live Chat has not been set up for this portal yet."
          />
        ) : (
          <div
            role="region"
            aria-label="Live Chat conversations"
            className="-mx-gutter grid lg:h-[calc(100dvh-14rem)] lg:min-h-[28rem] lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]"
          >
            <div
              className={`min-h-0 min-w-0 flex-col border-border lg:flex lg:border-r ${
                selected ? 'hidden' : 'flex'
              }`}
            >
              <ConversationList
                items={items}
                filter={filter}
                onFilterChange={(next) =>
                  updateParams(
                    { [FILTER_PARAM]: next === 'all' ? null : next },
                    true,
                  )
                }
                selectedId={selected?.conversation.id ?? null}
                onSelect={(id) =>
                  updateParams({ [CONVERSATION_PARAM]: id }, false)
                }
                currentAdminId={currentAdminId}
                isLoading={isLoading}
                isError={isError}
                onRetry={() => {
                  void conversations.refetch();
                  void directory.refetch();
                }}
              />
            </div>

            <section
              aria-label="Conversation"
              data-tour="page-content"
              className={`min-h-0 min-w-0 flex-col lg:flex ${
                selected ? 'flex max-lg:h-[calc(100dvh-13rem)]' : 'hidden'
              }`}
            >
              {selected ? (
                <div className="flex items-center gap-2 border-b border-border px-gutter py-3 sm:px-5">
                  <button
                    type="button"
                    className="btn-clear lg:hidden"
                    aria-label="Back to conversations"
                    onClick={() =>
                      updateParams({ [CONVERSATION_PARAM]: null }, false)
                    }
                  >
                    <EcorideArrowLeftIcon sx={{ fontSize: 16 }} />
                  </button>
                  <h2 className="admin-text-section truncate">
                    {selected.name}
                  </h2>
                </div>
              ) : null}
              {selected ? (
                <ThreadPane
                  key={selected.conversation.id}
                  conversation={selected.conversation}
                  title={selected.name}
                  currentAdminId={currentAdminId}
                  senderName={(adminId) =>
                    names.get(adminId) ?? UNKNOWN_ADMIN_NAME
                  }
                  unsent={unsent}
                  onSendError={(error) =>
                    setNotice(
                      canRepeat(error)
                        ? {
                            tone: 'error',
                            title: "We don't know whether your message arrived",
                            description:
                              'We kept your text. You can send it again, it arrives only once.',
                          }
                        : {
                            tone: 'error',
                            title: 'Message not sent',
                            description: getUserFacingError(
                              error,
                              'Your message was kept. Try sending it again.',
                            ),
                          },
                    )
                  }
                />
              ) : (
                <div className="flex flex-1 items-center justify-center px-gutter py-12">
                  <DataState
                    kind="empty"
                    icon={
                      <InboxOutlinedIcon
                        sx={{ fontSize: 96 }}
                        className="text-muted-foreground opacity-60"
                      />
                    }
                    title="No conversation selected"
                    description="Choose a conversation from the list, or start a new one."
                  />
                </div>
              )}
            </section>
          </div>
        )}
      </BorderedPageSection>

      {isPickerOpen && currentAdminId !== null ? (
        <NewConversationPanel
          directory={directory.data ?? []}
          isDirectoryLoading={directory.isLoading}
          isDirectoryError={directory.isError}
          conversations={conversations.data ?? []}
          currentAdminId={currentAdminId}
          onClose={() => setPickerOpen(false)}
          onOpened={(conversationId) => {
            setPickerOpen(false);
            updateParams({ [CONVERSATION_PARAM]: conversationId }, false);
          }}
        />
      ) : null}

      {notice ? (
        <ActionSnackbar
          {...notice}
          onDismiss={dismissNotice}
        />
      ) : null}
    </div>
  );
}
