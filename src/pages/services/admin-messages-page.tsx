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
  type AdminCountResponse,
  type AdminMessageItem,
  type AdminMessagesResponse,
} from '../../api';
import { DataCard, DataCardHeader, MetricCard, MetricsGrid, PageHeader } from '../../components';
import { useAuth } from '../../context/auth-context';
import { useSignalR } from '../../context/signal-r-context';
import { getPrimaryAdminRole, hasAnyAdminTier } from '../../utils/admin-access';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { formatDate as formatDateTime } from '../../utils/formatters';

const PAGE_LIMIT = 200;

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
  const { user } = useAuth();
  const primaryAdminRole = getPrimaryAdminRole(user);
  const isCorporateAdmin = primaryAdminRole === 'corporate_admin';
  const canUseAdminMessageApi = hasAnyAdminTier(user, ['admin', 'super_admin']);

  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const focusedMessageId = searchParams.get('messageId');
  const [expandedMessageId, setExpandedMessageId] = useState<string | null>(focusedMessageId);
  const [filter, setFilter] = useState<MessageFilter>('all');
  const { notifications, markNotificationRead, markAllNotificationsRead } = useSignalR();
  const messageQueryKey = adminQueryKeys.messages.list(PAGE_LIMIT, 0);
  const unreadCountQueryKey = adminQueryKeys.messages.unreadCount;

  const markMessageReadLocally = (messageId: string) => {
    let changed = false;

    queryClient.setQueryData<AdminMessagesResponse>(messageQueryKey, (current) => {
      if (!current) return current;

      const items = current.items.map((message) => {
        if (message.messageId !== messageId || message.isReadByMe) {
          return message;
        }

        changed = true;

        return {
          ...message,
          isReadByMe: true,
          readCount: message.readCount + 1,
        };
      });

      return changed ? { ...current, items } : current;
    });

    if (changed) {
      queryClient.setQueryData<AdminCountResponse>(unreadCountQueryKey, (current) => {
        if (!current) return current;
        return {
          ...current,
          count: Math.max(0, current.count - 1),
        };
      });
    }

    markNotificationRead(messageId);
  };

  const markAllMessagesReadLocally = () => {
    queryClient.setQueryData<AdminMessagesResponse>(messageQueryKey, (current) => {
      if (!current) return current;

      let changed = false;
      const items = current.items.map((message) => {
        if (message.isReadByMe) {
          return message;
        }

        changed = true;

        return {
          ...message,
          isReadByMe: true,
          readCount: message.readCount + 1,
        };
      });

      return changed ? { ...current, items } : current;
    });

    queryClient.setQueryData<AdminCountResponse>(unreadCountQueryKey, (current) => {
      if (!current) return current;
      return {
        ...current,
        count: 0,
      };
    });

    markAllNotificationsRead();
  };

  const messagesQuery = useQuery({
    queryKey: messageQueryKey,
    queryFn: () => getAdminMessages(PAGE_LIMIT, 0),
    refetchInterval: adminPollingTiers.standard,
    enabled: canUseAdminMessageApi,
  });

  const markReadMutation = useMutation({
    mutationFn: (messageId: string) => markAdminMessageRead(messageId),
    onMutate: (messageId) => {
      markMessageReadLocally(messageId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.messages.all });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.messages.all });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => markAllAdminMessagesRead(),
    onMutate: () => {
      markAllMessagesReadLocally();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.messages.all });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.messages.all });
    },
  });

  const apiMessages = canUseAdminMessageApi ? (messagesQuery.data?.items ?? []) : [];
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

  useEffect(() => {
    if (!expandedMessageId) return;

    const expandedMessage = messages.find((message) => message.messageId === expandedMessageId);
    if (!expandedMessage || expandedMessage.isReadByMe) {
      return;
    }

    if (expandedMessage.metadata?.source === 'signalr-local') {
      markNotificationRead(expandedMessage.messageId);
      return;
    }

    markReadMutation.mutate(expandedMessage.messageId);
  }, [expandedMessageId, markNotificationRead, markReadMutation, messages]);

  const scopedMessages = useMemo(() => {
    let result = messages;
    if (isCorporateAdmin && user?.companyId) {
      const companyIdLower = user.companyId.toLowerCase();
      const companyNameLower = (user.companyName ?? '').toLowerCase();

      result = messages.filter((msg) => {
        const titleLower = (msg.title ?? '').toLowerCase();
        const bodyLower = (msg.message ?? '').toLowerCase();
        const routeLower = (msg.route ?? '').toLowerCase();
        const metadataStr = JSON.stringify(msg.metadata || {}).toLowerCase();

        // 1. Must be corporate/ride/admin related
        const isCorporateRelated =
          titleLower.includes('corporate') ||
          titleLower.includes('company') ||
          titleLower.includes('ride') ||
          titleLower.includes('trip') ||
          titleLower.includes('booking') ||
          titleLower.includes('admin') ||
          bodyLower.includes('corporate') ||
          bodyLower.includes('company') ||
          bodyLower.includes('ride') ||
          bodyLower.includes('trip') ||
          bodyLower.includes('booking') ||
          bodyLower.includes('admin');

        if (!isCorporateRelated) return false;

        // 2. Must be scoped to this organisation
        const isScopedToCompany =
          (companyNameLower &&
            (titleLower.includes(companyNameLower) ||
              bodyLower.includes(companyNameLower) ||
              metadataStr.includes(companyNameLower))) ||
          titleLower.includes(companyIdLower) ||
          bodyLower.includes(companyIdLower) ||
          routeLower.includes(companyIdLower) ||
          metadataStr.includes(companyIdLower) ||
          routeLower.includes('company-rides') ||
          routeLower.includes('company-spending') ||
          routeLower.includes('company-employees') ||
          routeLower.includes('company-drivers');

        return isScopedToCompany;
      });
    }
    return result;
  }, [messages, isCorporateAdmin, user]);

  const unreadCount = useMemo(
    () => scopedMessages.reduce((count, item) => count + (item.isReadByMe ? 0 : 1), 0),
    [scopedMessages],
  );
  const urgentCount = useMemo(
    () =>
      scopedMessages.filter((message) => ['high', 'critical'].includes((message.severity ?? '').toLowerCase())).length,
    [scopedMessages],
  );
  const systemCount = useMemo(
    () => scopedMessages.filter((message) => (message.postedByName ?? '').toLowerCase() === 'system').length,
    [scopedMessages],
  );
  const resolvedCount = scopedMessages.length - unreadCount;

  const filteredMessages = useMemo(() => {
    if (filter === 'unread') return scopedMessages.filter((message) => !message.isReadByMe);
    if (filter === 'system')
      return scopedMessages.filter((message) => (message.postedByName ?? '').toLowerCase() === 'system');
    return scopedMessages;
  }, [filter, scopedMessages]);

  const onSelectMessage = (message: AdminMessageItem) => {
    setExpandedMessageId((current) => (current === message.messageId ? null : message.messageId));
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
              if (apiMessages.length > 0) {
                markAllReadMutation.mutate();
              } else if (fallbackMessages.length > 0) {
                markAllNotificationsRead();
              }
            }}
            disabled={
              messages.length === 0 || unreadCount === 0 || (apiMessages.length > 0 && markAllReadMutation.isPending)
            }
            className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-teal-100 px-3 text-xs font-medium text-teal-800 hover:bg-teal-200 disabled:opacity-50"
          >
            <DoneAllOutlinedIcon sx={{ fontSize: 16 }} />
            {apiMessages.length > 0 && markAllReadMutation.isPending ? 'Marking...' : 'Mark All Read'}
          </button>
        }
      />

      <MetricsGrid>
        <MetricCard
          icon={<MailOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Unread Messages"
          value={unreadCount}
        />
        <MetricCard
          icon={<ErrorOutlineOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Urgent Alerts"
          value={urgentCount}
        />
        <MetricCard
          icon={<NotificationsNoneOutlinedIcon sx={{ fontSize: 16 }} />}
          label="System Notifications"
          value={systemCount}
        />
        <MetricCard icon={<CheckOutlinedIcon sx={{ fontSize: 16 }} />} label="Resolved Issues" value={resolvedCount} />
      </MetricsGrid>

      <DataCard>
        <DataCardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex w-fit items-center rounded-md border border-border bg-muted-fg-bg-color p-1.5 text-xs">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded-sm px-3 h-5 ${filter === 'all' ? 'bg-background text-foreground' : 'text-foreground'}`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`rounded-sm px-3 h-5 ${filter === 'unread' ? 'bg-background text-foreground' : 'text-foreground'}`}
              >
                Unread
              </button>
              <button
                type="button"
                onClick={() => setFilter('system')}
                className={`rounded-sm px-3 h-5 ${filter === 'system' ? 'bg-background text-foreground' : 'text-foreground'}`}
              >
                System
              </button>
            </div>

            <button type="button" className="btn-secondary">
              <TuneOutlinedIcon sx={{ fontSize: 16 }} />
              Newest First
            </button>
          </div>
        </DataCardHeader>

        {messagesQuery.isError ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
            Unable to load archived messages. Showing live session notifications when available.
          </div>
        ) : null}

        {messagesQuery.isLoading ? (
          <div className="rounded-md border border-border bg-background p-6 text-sm text-muted-foreground">
            Loading messages...
          </div>
        ) : filteredMessages.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center">
            <p className="text-sm font-medium text-foreground">No messages yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Messages posted to admins will appear here.</p>
          </div>
        ) : (
          <div id="table-admin-messages" className="overflow-hidden rounded-md border border-border">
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
                          Read by {message.readByOtherAdminsCount} other admin
                          {message.readByOtherAdminsCount === 1 ? '' : 's'}
                          {message.recipientCount > 0 ? ` · ${message.readCount}/${message.recipientCount} total` : ''}
                        </p>
                      </div>
                      <p className="shrink-0 text-xs font-mono text-muted-foreground">
                        {formatDateTime(message.createdAt)}
                      </p>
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

            <button
              type="button"
              className="w-full border-t border-border bg-background py-3 text-sm font-medium text-teal-700 hover:bg-muted"
            >
              Load More
            </button>
          </div>
        )}
      </DataCard>
    </div>
  );
}
