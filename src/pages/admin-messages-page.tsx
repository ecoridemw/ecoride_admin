import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  getAdminMessages,
  markAdminMessageRead,
  markAllAdminMessagesRead,
  type AdminMessageItem,
} from '../api';
import { useSignalR } from '../context/signal-r-context';
import { adminQueryKeys } from '../utils/admin-query';

const PAGE_LIMIT = 200;

function formatDateTime(value: string) {
  return new Date(value).toLocaleString();
}

function resolveInitiator(message: AdminMessageItem) {
  if (message.postedByName && message.postedByName.trim().length > 0) {
    return message.postedByName;
  }

  if (message.postedByEmail && message.postedByEmail.trim().length > 0) {
    return message.postedByEmail;
  }

  return 'System';
}

function toSummaryList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    .map((entry) => entry.trim());
}

function mergeMessages(apiMessages: AdminMessageItem[], liveMessages: AdminMessageItem[]) {
  const merged = new Map<string, AdminMessageItem>();

  for (const message of liveMessages) {
    merged.set(message.messageId, message);
  }

  for (const message of apiMessages) {
    merged.set(message.messageId, message);
  }

  return Array.from(merged.values()).sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
}

export default function AdminMessagesPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const focusedMessageId = searchParams.get('messageId');
  const [expandedMessageId, setExpandedMessageId] = useState<string | null>(focusedMessageId);
  const { notifications, markNotificationRead, markAllNotificationsRead } = useSignalR();

  const messagesQuery = useQuery({
    queryKey: adminQueryKeys.messages.list(PAGE_LIMIT, 0),
    queryFn: () => getAdminMessages(PAGE_LIMIT, 0),
    refetchInterval: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: (messageId: string) => markAdminMessageRead(messageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.messages.list(PAGE_LIMIT, 0) });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => markAllAdminMessagesRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.messages.list(PAGE_LIMIT, 0) });
    },
  });

  const apiMessages = messagesQuery.data?.items ?? [];
  const fallbackMessages = useMemo<AdminMessageItem[]>(
    () =>
      notifications.map((notification) => ({
        messageId: notification.id,
        type: notification.type,
        severity: notification.severity,
        title: notification.title,
        message: notification.message,
        route: notification.route,
        createdAt: notification.createdAt,
        postedByUserId: null,
        postedByName: 'System',
        postedByEmail: null,
        recipientCount: 0,
        readCount: notification.isRead ? 1 : 0,
        readByOtherAdminsCount: 0,
        isReadByMe: notification.isRead,
        metadata: {
          ...(notification.metadata ?? {}),
          source: 'signalr-local',
        },
      })),
    [notifications],
  );

  const usesFallbackMessages = apiMessages.length === 0 && fallbackMessages.length > 0;
  const messages = useMemo(
    () => mergeMessages(apiMessages, fallbackMessages),
    [apiMessages, fallbackMessages],
  );

  useEffect(() => {
    if (!focusedMessageId) {
      return;
    }

    setExpandedMessageId(focusedMessageId);
  }, [focusedMessageId]);

  const unreadCount = useMemo(
    () => messages.reduce((count, item) => count + (item.isReadByMe ? 0 : 1), 0),
    [messages],
  );

  const toggleExpanded = (message: AdminMessageItem) => {
    const nextExpanded = expandedMessageId === message.messageId ? null : message.messageId;
    setExpandedMessageId(nextExpanded);
    const isSignalRLocal = message.metadata?.source === 'signalr-local';

    if (nextExpanded && !message.isReadByMe) {
      if (!isSignalRLocal) {
        markReadMutation.mutate(message.messageId);
      }
      markNotificationRead(message.messageId);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="ecoride-header">Messages</h1>
          <p className="text-xs text-gray-600">
            View all admin messages, open details, and track how many admins have read each message.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 text-xs font-bold text-gray-700">Unread: {unreadCount}</span>
          <button
            type="button"
            onClick={() => {
              if (fallbackMessages.length > 0) {
                markAllNotificationsRead();
              }

              if (apiMessages.length > 0) {
                markAllReadMutation.mutate();
              }
            }}
            disabled={messages.length === 0 || unreadCount === 0 || (apiMessages.length > 0 && markAllReadMutation.isPending)}
            className="btn-green disabled:opacity-50"
          >
            {apiMessages.length > 0 && markAllReadMutation.isPending ? 'Marking...' : 'Mark All Read'}
          </button>
        </div>
      </div>

      {messagesQuery.isError ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Unable to load message history from the server right now. Showing live notification data when available.
        </div>
      ) : null}

      {usesFallbackMessages ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs text-teal-800">
          Showing live notifications from this session because archived admin messages are currently empty.
        </div>
      ) : null}

      {messagesQuery.isLoading ? (
        <div className="rounded-lg bg-white p-6 text-sm text-gray-600 shadow">Loading messages...</div>
      ) : messages.length === 0 ? (
        <div className="rounded-lg bg-white p-8 text-center shadow">
          <p className="text-sm font-medium text-gray-700">No messages yet.</p>
          <p className="mt-1 text-xs text-gray-500">Messages posted to admins will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((message) => {
            const isExpanded = expandedMessageId === message.messageId;
            const postedBy = resolveInitiator(message);
            const summaries = toSummaryList(message.metadata?.summaries);

            return (
              <article
                key={message.messageId}
                className={`rounded-xl border bg-white shadow transition ${
                  message.isReadByMe ? 'border-gray-200' : 'border-teal-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleExpanded(message)}
                  className="w-full px-4 py-4 text-left"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{message.title}</p>
                      <p className="mt-1 text-xs text-gray-600">
                        Posted by {postedBy} · {formatDateTime(message.createdAt)}
                      </p>
                      {message.metadata?.source === 'signalr-local' ? (
                        <p className="mt-1 text-xs text-gray-500">Live session notification</p>
                      ) : (
                        <p className="mt-1 text-xs text-gray-500">
                          Read by {message.readByOtherAdminsCount} other admin{message.readByOtherAdminsCount === 1 ? '' : 's'}
                          {' · '}
                          {message.readCount}/{message.recipientCount} total
                        </p>
                      )}
                    </div>
                    {!message.isReadByMe ? <span className="mt-1 h-2.5 w-2.5 rounded-full bg-teal-600" /> : null}
                  </div>
                </button>

                {isExpanded ? (
                  <div className="border-t border-gray-100 px-4 py-4 text-sm text-gray-700">
                    <p className="leading-6">{message.message}</p>

                    {summaries.length > 0 ? (
                      <div className="mt-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Details</p>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-700">
                          {summaries.map((summary, index) => (
                            <li key={`${message.messageId}-summary-${index}`}>{summary}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    <div className="mt-4 grid grid-cols-1 gap-3 text-xs text-gray-500 sm:grid-cols-2">
                      <p>Type: {message.type}</p>
                      <p>Severity: {message.severity}</p>
                      <p>Route: {message.route ?? 'N/A'}</p>
                      <p>Message ID: {message.messageId}</p>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
