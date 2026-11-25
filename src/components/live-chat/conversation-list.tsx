import { ClickableSelectorTab } from '../clickable-selector-tabs';
import { DataState } from '../data-state';
import { StatusPill } from '../status-pill';
import type { ConversationDto } from '../../live-chat/contract';
import { formatConversationTime } from '../../live-chat/conversation-time';

export type ConversationFilter = 'all' | 'unread';

/** A conversation with its display name resolved from the admin directory. */
export interface ConversationListItem {
  conversation: ConversationDto;
  name: string;
}

function previewText(
  conversation: ConversationDto,
  currentAdminId: string | null,
): string {
  const last = conversation.lastMessage;
  if (!last) return 'No messages yet';
  return last.senderId === currentAdminId ? `You: ${last.body}` : last.body;
}

/**
 * The Live Chat list pane: a title with a count badge, the All/Unread filter
 * and one divided row per conversation (name, time, preview, unread dot).
 */
export function ConversationList({
  items,
  filter,
  onFilterChange,
  selectedId,
  onSelect,
  currentAdminId,
  isLoading,
  isError,
  onRetry,
}: {
  items: ConversationListItem[];
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
  selectedId: string | null;
  onSelect: (conversationId: string) => void;
  currentAdminId: string | null;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const visible =
    filter === 'unread'
      ? items.filter((item) => item.conversation.unreadCount > 0)
      : items;
  const now = new Date();

  return (
    <section
      aria-labelledby="live-chat-conversations-title"
      className="flex min-h-0 min-w-0 flex-col"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-gutter py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            id="live-chat-conversations-title"
            className="admin-text-section"
          >
            Conversations
          </h2>
          {!isLoading && !isError ? (
            <StatusPill
              tone="success"
              className="admin-text-badge"
            >
              {visible.length}
            </StatusPill>
          ) : null}
        </div>
        <ClickableSelectorTab<ConversationFilter>
          ariaLabel="Conversation filter"
          items={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: 'Unread' },
          ]}
          activeValue={filter}
          onChange={onFilterChange}
        />
      </div>

      {isLoading ? (
        <DataState
          kind="loading"
          label="Loading conversations"
        />
      ) : isError ? (
        <DataState
          kind="error"
          message="Conversations could not be loaded."
          onRetry={onRetry}
        />
      ) : visible.length === 0 ? (
        <DataState
          kind="empty"
          title={
            filter === 'unread'
              ? 'No unread conversations'
              : 'No conversations yet'
          }
          description={
            filter === 'unread'
              ? 'You are all caught up.'
              : 'Conversations with other admins appear here.'
          }
        />
      ) : (
        <ul
          id="live-chat-conversations"
          data-tour="page-data"
          className="min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-y-contain border-b border-border"
        >
          {visible.map(({ conversation, name }) => {
            const unread = conversation.unreadCount > 0;
            const isSelected = conversation.id === selectedId;
            const timestamp =
              conversation.lastMessage?.createdAt ?? conversation.updatedAt;
            return (
              <li key={conversation.id}>
                <button
                  type="button"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => onSelect(conversation.id)}
                  className={`block w-full px-gutter py-3 text-left transition-colors hover:bg-muted/40 focus:outline-none focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:px-5 ${
                    isSelected ? 'bg-muted/60' : ''
                  }`}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={`truncate text-xs text-foreground ${
                          unread ? 'font-semibold' : ''
                        }`}
                      >
                        {name}
                      </span>
                      {unread ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full bg-[color:var(--status-success-fg)]"
                          />
                          <span className="sr-only">
                            {conversation.unreadCount} unread
                          </span>
                        </>
                      ) : null}
                    </span>
                    <time
                      dateTime={timestamp}
                      className={`shrink-0 text-xs ${
                        unread
                          ? 'font-semibold text-foreground'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {formatConversationTime(timestamp, now)}
                    </time>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {previewText(conversation, currentAdminId)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
