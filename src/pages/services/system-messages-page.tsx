import { ClickableSelectorTab } from '../../components/clickable-selector-tabs';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import CheckOutlinedIcon from '@mui/icons-material/CheckOutlined';
import DoneAllOutlinedIcon from '@mui/icons-material/DoneAllOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import MailOutlineOutlinedIcon from '@mui/icons-material/MailOutlineOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import {
  getAdminMessageSummary,
  getAdminMessages,
  getAdminUnreadMessageCount,
  getAfricasTalkingBalance,
  markAdminMessageRead,
  markAllAdminMessagesRead,
  type AdminCountResponse,
  type AdminMessageItem,
  type AdminMessageSummary,
  type AdminMessagesResponse,
} from '../../api';
import {
  DataCard,
  DataCardHeader,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  MetricsGridFive,
  PageHeader,
  ResponsiveDataSurface,
  RiderDetailsDialog,
  ScrollableTabNav,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import { useAuth } from '../../context/auth-context';
import { useSignalR } from '../../context/signal-r-context';
import { getPrimaryAdminRole, hasAnyAdminTier } from '../../utils/admin-access';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { getActionError } from '../../utils/answer-limit';
import {
  applyMessageReadToSummary,
  applyReadAllToSummary,
  isPostedBySystem,
  resolveMessageInboxTiles,
} from '../../utils/admin-message-counters';
import {
  formatDate as formatDateTime,
  formatMKDecimal,
  formatOsLabel,
} from '../../utils/formatters';
import { PAGE_TAB_NAV, PAGE_TAB_WRAPPER } from '@/components/shared-classes-2';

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

function mergeMessages(
  apiMessages: AdminMessageItem[],
  liveMessages: AdminMessageItem[],
) {
  const merged = new Map<string, AdminMessageItem>();

  for (const message of liveMessages) {
    merged.set(message.messageId, message);
  }

  for (const message of apiMessages) {
    merged.set(message.messageId, message);
  }

  return Array.from(merged.values()).sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
}

type MessageFilter =
  'all' | 'unread' | 'system' | 'api_errors' | 'client_errors' | 'internal';

/** API failures and admin portal 4xx responses, both recorded by the API's error alert path. */
const isRecordedRequestError = (type: string | null | undefined) =>
  type === 'api_error' || type === 'client_error';

function metadataText(
  metadata: Record<string, unknown> | undefined,
  key: string,
): string | null {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** User and device behind an API or client error, recorded by the API from the caller's token and login session. */
function ApiErrorCaller({
  metadata,
  onOpenRider,
}: {
  metadata: Record<string, unknown> | undefined;
  onOpenRider: (riderId: string) => void;
}) {
  const userId = metadataText(metadata, 'userId');
  if (!userId) return null;
  const kind = metadataText(metadata, 'userKind');
  const name = metadataText(metadata, 'userName') ?? userId;
  const driverId = metadataText(metadata, 'driverId');
  const appVersion = metadataText(metadata, 'deviceAppVersion');
  const rawDeviceModel = metadataText(metadata, 'deviceModel');
  const deviceMarketingName = metadataText(metadata, 'deviceMarketingName');
  // The raw model code stays discoverable as a tooltip when the catalogue renamed it.
  const deviceRawTitle =
    deviceMarketingName &&
    rawDeviceModel &&
    rawDeviceModel !== deviceMarketingName
      ? rawDeviceModel
      : undefined;
  const device =
    [
      formatOsLabel(
        metadataText(metadata, 'devicePlatform'),
        metadataText(metadata, 'deviceOsVersion'),
      ),
      deviceMarketingName ?? rawDeviceModel,
    ]
      .filter(Boolean)
      .join(' · ') || null;
  const linkClass =
    'font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300';

  return (
    <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground">
      <dt>User</dt>
      <dd className="min-w-0 break-words">
        {kind === 'driver' && driverId ? (
          <Link
            to={`/drivers/${driverId}`}
            className={linkClass}
          >
            {name}
          </Link>
        ) : kind === 'rider' ? (
          <button
            type="button"
            className={`text-left ${linkClass}`}
            onClick={(event) => {
              event.stopPropagation();
              onOpenRider(userId);
            }}
          >
            {name}
          </button>
        ) : (
          <span className="text-foreground">{name}</span>
        )}{' '}
        ({kind ?? 'user'} · {userId})
      </dd>
      {appVersion ? (
        <>
          <dt>App version</dt>
          <dd className="min-w-0 break-words">{appVersion}</dd>
        </>
      ) : null}
      {device ? (
        <>
          <dt>Device</dt>
          <dd
            className="min-w-0 break-words"
            title={deviceRawTitle}
          >
            {device}
          </dd>
        </>
      ) : null}
    </dl>
  );
}

export default function SystemMessagesPage() {
  const { user } = useAuth();
  const primaryAdminRole = getPrimaryAdminRole(user);
  const isCorporateAdmin = primaryAdminRole === 'corporate_admin';
  const canUseAdminMessageApi = hasAnyAdminTier(user, ['admin', 'super_admin']);

  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const focusedMessageId = searchParams.get('messageId');
  const [apiErrorRiderId, setApiErrorRiderId] = useState<string | null>(null);
  const [expandedMessageId, setExpandedMessageId] = useState<string | null>(
    focusedMessageId,
  );
  const [filter, setFilter] = useState<MessageFilter>('all');
  const { notifications, markNotificationRead, markAllNotificationsRead } =
    useSignalR();
  const messageQueryKey = adminQueryKeys.messages.list(PAGE_LIMIT, 0);
  const unreadCountQueryKey = adminQueryKeys.messages.unreadCount;
  const summaryQueryKey = adminQueryKeys.messages.summary;

  const markMessageReadLocally = (messageId: string) => {
    let changed = false;
    let readMessage: AdminMessageItem | undefined;

    queryClient.setQueryData<AdminMessagesResponse>(
      messageQueryKey,
      (current) => {
        if (!current) return current;

        const items = current.items.map((message) => {
          if (message.messageId !== messageId || message.isReadByMe) {
            return message;
          }

          changed = true;
          readMessage = message;

          return {
            ...message,
            isReadByMe: true,
            readCount: message.readCount + 1,
          };
        });

        return changed ? { ...current, items } : current;
      },
    );

    if (changed && readMessage) {
      const message = readMessage;
      queryClient.setQueryData<AdminMessageSummary | null>(
        summaryQueryKey,
        (current) => applyMessageReadToSummary(current, message),
      );
      queryClient.setQueryData<AdminCountResponse>(
        unreadCountQueryKey,
        (current) => {
          if (!current) return current;
          return {
            ...current,
            count: Math.max(0, current.count - 1),
          };
        },
      );
    }

    markNotificationRead(messageId);
  };

  const markAllMessagesReadLocally = () => {
    queryClient.setQueryData<AdminMessagesResponse>(
      messageQueryKey,
      (current) => {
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
      },
    );

    queryClient.setQueryData<AdminCountResponse>(
      unreadCountQueryKey,
      (current) => {
        if (!current) return current;
        return {
          ...current,
          count: 0,
        };
      },
    );
    queryClient.setQueryData<AdminMessageSummary | null>(
      summaryQueryKey,
      applyReadAllToSummary,
    );

    markAllNotificationsRead();
  };

  const messagesQuery = useQuery({
    queryKey: messageQueryKey,
    queryFn: () => getAdminMessages(PAGE_LIMIT, 0),
    refetchInterval: adminPollingTiers.standard,
    enabled: canUseAdminMessageApi,
  });

  // Tiles cover the whole inbox; an older API without the endpoint falls back to the loaded rows.
  const summaryQuery = useQuery({
    queryKey: summaryQueryKey,
    queryFn: ({ signal }) => getAdminMessageSummary(signal),
    refetchInterval: adminPollingTiers.standard,
    enabled: canUseAdminMessageApi,
  });

  // Shares the layout's unread-count cache entry (same key and stale time), so no extra request.
  const unreadCountQuery = useQuery({
    queryKey: unreadCountQueryKey,
    queryFn: getAdminUnreadMessageCount,
    staleTime: adminPollingTiers.standard,
    enabled: canUseAdminMessageApi,
  });

  const providerBalanceQuery = useQuery({
    queryKey: adminQueryKeys.messages.providerBalance,
    queryFn: () => getAfricasTalkingBalance(),
    refetchInterval: adminPollingTiers.standard,
    enabled: canUseAdminMessageApi,
    staleTime: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: (messageId: string) => markAdminMessageRead(messageId),
    onMutate: (messageId) => {
      markMessageReadLocally(messageId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.messages.all,
      });
    },
    onError: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.messages.all,
      });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => markAllAdminMessagesRead(),
    onMutate: () => {
      markAllMessagesReadLocally();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.messages.all,
      });
    },
    onError: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.messages.all,
      });
    },
  });

  const apiMessages = canUseAdminMessageApi
    ? (messagesQuery.data?.items ?? [])
    : [];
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

  const messages = useMemo(
    () => mergeMessages(apiMessages, fallbackMessages),
    [apiMessages, fallbackMessages],
  );

  useEffect(() => {
    if (!focusedMessageId) return;
    setExpandedMessageId(focusedMessageId);
  }, [focusedMessageId]);

  useEffect(() => {
    if (!expandedMessageId) return;

    const expandedMessage = messages.find(
      (message) => message.messageId === expandedMessageId,
    );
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

  const messageSummary = canUseAdminMessageApi ? summaryQuery.data : undefined;
  const sidebarUnreadCount = canUseAdminMessageApi
    ? unreadCountQuery.data?.count
    : undefined;
  const {
    unread: unreadCount,
    urgent: urgentCount,
    system: systemCount,
    read: resolvedCount,
  } = useMemo(
    () =>
      resolveMessageInboxTiles(
        messageSummary,
        scopedMessages,
        sidebarUnreadCount,
      ),
    [messageSummary, scopedMessages, sidebarUnreadCount],
  );

  const filteredMessages = useMemo(() => {
    if (filter === 'api_errors')
      return scopedMessages.filter((message) => message.type === 'api_error');
    if (filter === 'client_errors')
      return scopedMessages.filter(
        (message) => message.type === 'client_error',
      );
    // Internal: messages shared inside the admin portal, i.e. everything except API and client errors.
    if (filter === 'internal')
      return scopedMessages.filter(
        (message) => !isRecordedRequestError(message.type),
      );
    if (filter === 'unread')
      return scopedMessages.filter((message) => !message.isReadByMe);
    if (filter === 'system') return scopedMessages.filter(isPostedBySystem);
    return scopedMessages;
  }, [filter, scopedMessages]);

  const readByText = (message: AdminMessageItem) =>
    `Read by ${message.readByOtherAdminsCount} other admin${
      message.readByOtherAdminsCount === 1 ? '' : 's'
    }${
      message.recipientCount > 0
        ? ` · ${message.readCount}/${message.recipientCount} total`
        : ''
    }`;

  const renderMessageBody = (message: AdminMessageItem) => (
    <>
      {message.message}
      {isRecordedRequestError(message.type) &&
      typeof message.metadata?.occurredAtUtc === 'string' ? (
        <p className="mt-2 text-xs font-mono text-muted-foreground">
          Occurred: {formatDateTime(message.metadata.occurredAtUtc)}
        </p>
      ) : null}
      {isRecordedRequestError(message.type) ? (
        <ApiErrorCaller
          metadata={message.metadata}
          onOpenRider={setApiErrorRiderId}
        />
      ) : null}
    </>
  );

  const onSelectMessage = (message: AdminMessageItem) => {
    setExpandedMessageId((current) =>
      current === message.messageId ? null : message.messageId,
    );
  };

  return (
    <div className="space-y-4">
      {canUseAdminMessageApi ? (
        // <div className="mb-0 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between border-b border-border -mx-5 pb-5">
        //   <ScrollableTabNav
        //     items={tabs}
        //     className="px-5"
        //     activeValue={activeTab}
        //     onChange={setActiveTab}
        //   />
        // </div>
        <div className={PAGE_TAB_WRAPPER}>
          <ScrollableTabNav<'inbox'>
            className={PAGE_TAB_NAV}
            ariaLabel="Message folders"
            items={[
              {
                value: 'inbox',
                label: 'Inbox',
                // Server total over every page; older APIs report the loaded rows.
                count: messagesQuery.data
                  ? messagesQuery.data.total
                  : scopedMessages.length > 0
                    ? scopedMessages.length
                    : undefined,
              },
            ]}
            activeValue="inbox"
            onChange={() => undefined}
            showZeroCount
          />
        </div>
      ) : null}

      <PageHeader
        title="System Messages"
        subtitle="View and manage system communications and admin alerts."
        right={
          <div className="flex flex-wrap justify-end gap-2">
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
                messages.length === 0 ||
                unreadCount === 0 ||
                (apiMessages.length > 0 && markAllReadMutation.isPending)
              }
              className="btn-secondary inline-flex items-center gap-2 disabled:opacity-50"
            >
              <DoneAllOutlinedIcon sx={{ fontSize: 16 }} />
              {apiMessages.length > 0 && markAllReadMutation.isPending
                ? 'Marking...'
                : 'Mark All Read'}
            </button>
          </div>
        }
      />
      {markAllReadMutation.isError ? (
        <InlineNotice tone="error">
          {getActionError(
            markAllReadMutation.error,
            'The messages could not be marked as read. Try again.',
          )}
        </InlineNotice>
      ) : null}

      <>
          {canUseAdminMessageApi ? (
            <MetricsGridFive>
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
              <MetricCard
                icon={<CheckOutlinedIcon sx={{ fontSize: 16 }} />}
                label="Resolved Issues"
                value={resolvedCount}
              />
              <MetricCard
                icon={
                  <AccountBalanceWalletOutlinedIcon sx={{ fontSize: 16 }} />
                }
                label="AfricasTalking Balance"
                value={
                  providerBalanceQuery.isLoading
                    ? '...'
                    : providerBalanceQuery.isError
                      ? 'Unavailable'
                      : providerBalanceQuery.data?.currency
                            ?.trim()
                            .toUpperCase() === 'MWK' &&
                          typeof providerBalanceQuery.data.amount === 'number'
                        ? formatMKDecimal(providerBalanceQuery.data.amount)
                        : providerBalanceQuery.data?.balance || '—'
                }
                note={
                  providerBalanceQuery.data?.status === 'not_configured'
                    ? 'Provider not configured'
                    : providerBalanceQuery.data?.isLive === false
                      ? 'Sandbox / Test Mode'
                      : 'SMS & Airtime Wallet'
                }
              />
            </MetricsGridFive>
          ) : (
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
              <MetricCard
                icon={<CheckOutlinedIcon sx={{ fontSize: 16 }} />}
                label="Resolved Issues"
                value={resolvedCount}
              />
            </MetricsGrid>
          )}

          <DataCard>
            <DataCardHeader>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <ClickableSelectorTab<MessageFilter>
                  ariaLabel="Message filters"
                  items={[
                    { value: 'all', label: 'All' },
                    { value: 'unread', label: 'Unread' },
                    { value: 'system', label: 'System' },
                    ...(canUseAdminMessageApi
                      ? [
                          {
                            value: 'api_errors' as const,
                            label: 'API Errors',
                          },
                          {
                            value: 'client_errors' as const,
                            label: 'Client Errors',
                          },
                          {
                            value: 'internal' as const,
                            label: 'Internal',
                          },
                        ]
                      : []),
                  ]}
                  activeValue={filter}
                  onChange={setFilter}
                />

                <button
                  type="button"
                  className="btn-secondary"
                >
                  <TuneOutlinedIcon sx={{ fontSize: 16 }} />
                  Newest First
                </button>
              </div>
            </DataCardHeader>

            {messagesQuery.isError ? (
              <InlineNotice tone="warning">
                Unable to load archived messages. Showing live session
                notifications when available.
              </InlineNotice>
            ) : null}

            {messagesQuery.isLoading ? (
              <DataState
                kind="loading"
                label="Loading messages"
              />
            ) : filteredMessages.length === 0 ? (
              <DataState
                kind="empty"
                title="No messages yet"
                description="Messages posted to admins will appear here."
              />
            ) : (
              <>
                <ResponsiveDataSurface
                  id="table-admin-messages"
                  mobile={filteredMessages.map((message) => {
                    const isExpanded = expandedMessageId === message.messageId;
                    const postedBy = resolveInitiator(message);

                    return (
                      <article
                        key={message.messageId}
                        className="py-4"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectMessage(message)}
                          className="w-full text-left"
                        >
                          <div className="flex flex-col items-start justify-between gap-1">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                {!message.isReadByMe ? (
                                  <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
                                ) : null}
                                <p className="truncate text-xs font-medium text-foreground">
                                  {message.title}
                                </p>
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">
                                Posted by {postedBy}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {readByText(message)}
                              </p>
                            </div>
                            <p className="shrink-0 text-xs font-mono text-muted-foreground">
                              {formatDateTime(message.createdAt)}
                            </p>
                          </div>
                        </button>

                        {isExpanded ? (
                          <div className="mt-4 whitespace-pre-wrap break-words border-t border-border pt-4 text-xs text-foreground">
                            {renderMessageBody(message)}
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                  desktop={
                    <TableSurface>
                      <StandardTable sortMode="none">
                        <StandardTableHead>
                          <tr>
                            <StandardHeadCell className="text-left">
                              Message
                            </StandardHeadCell>
                            <StandardHeadCell className="w-[180px] text-left">
                              Posted By
                            </StandardHeadCell>
                            <StandardHeadCell className="w-[240px] text-left">
                              Read By
                            </StandardHeadCell>
                            <StandardHeadCell className="w-[190px] text-left">
                              Created
                            </StandardHeadCell>
                          </tr>
                        </StandardTableHead>
                        <tbody className="divide-y divide-border">
                          {filteredMessages.map((message) => {
                            const isExpanded =
                              expandedMessageId === message.messageId;

                            return (
                              <Fragment key={message.messageId}>
                                <tr
                                  className={`cursor-pointer text-xs hover:bg-muted/40 ${!message.isReadByMe ? 'bg-muted/30' : ''}`}
                                  onClick={() => onSelectMessage(message)}
                                >
                                  <td className="px-4 py-2">
                                    <button
                                      type="button"
                                      aria-expanded={isExpanded}
                                      className="flex w-full items-center gap-2 text-left"
                                    >
                                      {!message.isReadByMe ? (
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-teal-600" />
                                      ) : null}
                                      <span className="truncate font-medium text-foreground">
                                        {message.title}
                                      </span>
                                    </button>
                                  </td>
                                  <td className="px-4 py-2 text-muted-foreground">
                                    {resolveInitiator(message)}
                                  </td>
                                  <td className="px-4 py-2 text-muted-foreground">
                                    {readByText(message)}
                                  </td>
                                  <td className="px-4 py-2 font-mono text-muted-foreground">
                                    {formatDateTime(message.createdAt)}
                                  </td>
                                </tr>
                                {isExpanded ? (
                                  <tr className="bg-muted/30">
                                    <td
                                      colSpan={4}
                                      className="p-4"
                                    >
                                      <div className="whitespace-pre-wrap break-words text-xs text-foreground">
                                        {renderMessageBody(message)}
                                      </div>
                                    </td>
                                  </tr>
                                ) : null}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </StandardTable>
                    </TableSurface>
                  }
                />

                <button
                  type="button"
                  className="w-full border-y border-border bg-background py-3 text-xs font-medium text-teal-700 hover:bg-muted"
                >
                  Load More
                </button>
              </>
            )}
          </DataCard>
      </>

      {apiErrorRiderId ? (
        <RiderDetailsDialog
          riderId={apiErrorRiderId}
          onClose={() => setApiErrorRiderId(null)}
        />
      ) : null}
    </div>
  );
}
