import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import CheckOutlinedIcon from '@mui/icons-material/CheckOutlined';
import DoneAllOutlinedIcon from '@mui/icons-material/DoneAllOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import MailOutlineOutlinedIcon from '@mui/icons-material/MailOutlineOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import {
  getAdminMessages,
  markAdminMessageRead,
  markAllAdminMessagesRead,
  type AdminMessageItem,
} from '../api';
import {
  DataCard,
  DataCardHeader,
  MetricCard,
  MetricsGrid,
  PageHeader,
} from '../components';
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

type MessageFilter = 'all' | 'unread' | 'system';

export default function AdminMessagesPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const focusedMessageId = searchParams.get('messageId');
  const [expandedMessageId, setExpandedMessageId] = useState<string | null>(focusedMessageId);
  const [filter, setFilter] = useState<MessageFilter>('all');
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

  const messages = useMemo(() => mergeMessages(apiMessages, fallbackMessages), [apiMessages, fallbackMessages]);

  useEffect(() => {
    if (!focusedMessageId) return;
    setExpandedMessageId(focusedMessageId);
  }, [focusedMessageId]);

  const unreadCount = useMemo(() => messages.reduce((count, item) => count + (item.isReadByMe ? 0 : 1), 0), [messages]);
  const urgentCount = useMemo(
    () => messages.filter((message) => ['high', 'critical'].includes((message.severity ?? '').toLowerCase())).length,
    [messages],
  );
  const systemCount = useMemo(
    () => messages.filter((message) => (message.postedByName ?? '').toLowerCase() === 'system').length,
    [messages],
  );
  const resolvedCount = messages.length - unreadCount;

  const filteredMessages = useMemo(() => {
    if (filter === 'unread') return messages.filter((message) => !message.isReadByMe);
    if (filter === 'system') return messages.filter((message) => (message.postedByName ?? '').toLowerCase() === 'system');
    return messages;
  }, [filter, messages]);

  const onSelectMessage = (message: AdminMessageItem) => {
    setExpandedMessageId((current) => (current === message.messageId ? null : message.messageId));
    const isSignalRLocal = message.metadata?.source === 'signalr-local';

    if (!message.isReadByMe) {
      if (!isSignalRLocal) {
        markReadMutation.mutate(message.messageId);
      }
      markNotificationRead(message.messageId);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Messages"
        subtitle="View and manage system communications and admin alerts."
        right={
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
            className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-teal-100 px-3 text-sm font-medium text-teal-800 hover:bg-teal-200 disabled:opacity-50"
          >
            <DoneAllOutlinedIcon sx={{ fontSize: 16 }} />
            {apiMessages.length > 0 && markAllReadMutation.isPending ? 'Marking...' : 'Mark All Read'}
          </button>
        }
      />

      <MetricsGrid>
        <MetricCard icon={<MailOutlineOutlinedIcon sx={{ fontSize: 16 }} />} label="Unread Messages" value={unreadCount} />
        <MetricCard icon={<ErrorOutlineOutlinedIcon sx={{ fontSize: 16 }} />} label="Urgent Alerts" value={urgentCount} />
        <MetricCard icon={<NotificationsNoneOutlinedIcon sx={{ fontSize: 16 }} />} label="System Notifications" value={systemCount} />
        <MetricCard icon={<CheckOutlinedIcon sx={{ fontSize: 16 }} />} label="Resolved Issues" value={resolvedCount} />
      </MetricsGrid>

      <DataCard>
        <DataCardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex w-fit items-center rounded-md border border-border bg-muted/40 p-1 text-xs">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded-sm px-3 py-1.5 ${filter === 'all' ? 'bg-background text-foreground' : 'text-muted-foreground'}`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`rounded-sm px-3 py-1.5 ${filter === 'unread' ? 'bg-background text-foreground' : 'text-muted-foreground'}`}
              >
                Unread
              </button>
              <button
                type="button"
                onClick={() => setFilter('system')}
                className={`rounded-sm px-3 py-1.5 ${filter === 'system' ? 'bg-background text-foreground' : 'text-muted-foreground'}`}
              >
                System
              </button>
            </div>

            <button type="button" className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-xs text-foreground hover:bg-muted">
              <TuneOutlinedIcon sx={{ fontSize: 16 }} />
              Newest First
            </button>
          </div>
        </DataCardHeader>

        {messagesQuery.isError ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Unable to load archived messages. Showing live session notifications when available.
          </div>
        ) : null}

        {messagesQuery.isLoading ? (
          <div className="rounded-md border border-border bg-background p-6 text-sm text-muted-foreground">Loading messages...</div>
        ) : filteredMessages.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center">
            <p className="text-sm font-medium text-foreground">No messages yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Messages posted to admins will appear here.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-border">
            {filteredMessages.map((message) => {
              const isExpanded = expandedMessageId === message.messageId;
              const postedBy = resolveInitiator(message);

              return (
                <article
                  key={message.messageId}
                  className={`border-b border-border bg-white dark:bg-slate-950 p-4 last:border-b-0 ${!message.isReadByMe ? 'bg-muted/30' : ''}`}
                >
                  <button type="button" onClick={() => onSelectMessage(message)} className="w-full text-left">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {!message.isReadByMe ? <span className="h-2.5 w-2.5 rounded-full bg-teal-600" /> : null}
                          <p className="truncate text-sm font-semibold text-foreground">{message.title}</p>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">Posted by {postedBy}</p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Read by {message.readByOtherAdminsCount} other admin{message.readByOtherAdminsCount === 1 ? '' : 's'}
                          {message.recipientCount > 0 ? ` · ${message.readCount}/${message.recipientCount} total` : ''}
                        </p>
                      </div>
                      <p className="shrink-0 text-xs text-muted-foreground">{formatDateTime(message.createdAt)}</p>
                    </div>
                  </button>

                  {isExpanded ? (
                    <div className="mt-3 rounded-md border border-border bg-background p-3 text-sm text-foreground">
                      {message.message}
                    </div>
                  ) : null}
                </article>
              );
            })}

            <button type="button" className="w-full border-t border-border bg-background py-3 text-sm font-medium text-teal-700 hover:bg-muted">
              Load More
            </button>
          </div>
        )}
      </DataCard>
    </div>
  );
}
