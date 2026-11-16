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
  getAdminMessages,
  getAdminMessageCampaign,
  getAdminMessageCampaigns,
  getAfricasTalkingBalance,
  markAdminMessageRead,
  markAllAdminMessagesRead,
  type AdminCountResponse,
  type AdminMessageItem,
  type AdminMessageCampaign,
  type AdminMessagesResponse,
} from '../../api';
import {
  DataCard,
  DataCardHeader,
  DataPagination,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  MetricsGridFive,
  PageHeader,
  ResponsiveDataSurface,
  RiderDetailsDialog,
  ScrollableTabNav,
  SendCustomMessageDialog,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TABLE_NUMERIC_CELL,
  TableSurface,
  toTitleCase,
} from '../../components';
import { useAuth } from '../../context/auth-context';
import { useSignalR } from '../../context/signal-r-context';
import { getPrimaryAdminRole, hasAnyAdminTier } from '../../utils/admin-access';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import {
  formatDate as formatDateTime,
  formatMKDecimal,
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

function pushOpensText(campaign: AdminMessageCampaign) {
  if (!(
    campaign.riderExternalUrl ||
    campaign.riderContextRoute ||
    campaign.riderWidget ||
    campaign.driverContextRoute
  ))
    return null;
  return [
    campaign.riderWidget
      ? `rider widget (${campaign.riderWidget.blocks.length} block${campaign.riderWidget.blocks.length === 1 ? '' : 's'}${campaign.riderWidget.primaryAction?.kind === 'route' ? `, button opens ${campaign.riderWidget.primaryAction.route}` : ''})`
      : campaign.riderExternalUrl
        ? `rider URL ${campaign.riderExternalUrl}`
        : campaign.riderContextRoute === '/update-app'
          ? 'rider app store (update app)'
          : campaign.riderContextRoute
            ? `rider app ${campaign.riderContextRoute}`
            : null,
    campaign.driverContextRoute
      ? `driver app ${campaign.driverContextRoute}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function deliverySummary(campaign: AdminMessageCampaign) {
  return `${
    campaign.acceptedCount > 0 ? `${campaign.acceptedCount} sent · ` : ''
  }${campaign.queuedCount > 0 ? `${campaign.queuedCount} queued · ` : ''}${
    campaign.acceptedCount === 0 && campaign.queuedCount === 0
      ? '0 sent · '
      : ''
  }${campaign.skippedCount} skipped · ${campaign.failedCount} failed`;
}

function SentCampaigns() {
  const [sort, setSort] = useState({
    key: 'created_at',
    direction: 'descending' as 'ascending' | 'descending',
  });
  const [page, setPage] = useState(1);
  const [expandedCampaignId, setExpandedCampaignId] = useState<string | null>(
    null,
  );
  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const pageSize = 50;
  const campaignsQuery = useQuery({
    queryKey: [...adminQueryKeys.messages.campaigns(page, pageSize), sort],
    queryFn: () =>
      getAdminMessageCampaigns(
        page,
        pageSize,
        sort.key,
        sort.direction === 'ascending' ? 'asc' : 'desc',
      ),
    refetchInterval: adminPollingTiers.standard,
  });
  const detailQuery = useQuery({
    queryKey: adminQueryKeys.messages.campaign(expandedCampaignId),
    queryFn: () => getAdminMessageCampaign(expandedCampaignId!),
    enabled: Boolean(expandedCampaignId),
    refetchInterval: (query) =>
      query.state.data &&
      ['queued', 'processing'].includes(query.state.data.status)
        ? adminPollingTiers.standard
        : false,
  });
  const campaigns = campaignsQuery.data?.items ?? [];
  const totalPages = Math.max(
    1,
    Math.ceil((campaignsQuery.data?.total ?? 0) / pageSize),
  );

  return (
    <DataCard>
      {campaignsQuery.isLoading ? (
        <DataState
          kind="loading"
          label="Loading sent messages"
        />
      ) : campaignsQuery.isError ? (
        <DataState
          kind="error"
          message="Unable to load sent messages."
        />
      ) : campaigns.length === 0 ? (
        <DataState
          kind="empty"
          title="No custom messages sent yet"
          description="Compose a message to selected drivers or riders."
        />
      ) : (
        <ResponsiveDataSurface
          mobile={campaigns.map((campaign: AdminMessageCampaign) => {
            const expanded = expandedCampaignId === campaign.id;
            const pushOpens = pushOpensText(campaign);
            return (
              <div
                key={campaign.id}
                className="admin-mobile-data-card"
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  className="block w-full text-left"
                  onClick={() =>
                    setExpandedCampaignId((current) =>
                      current === campaign.id ? null : campaign.id,
                    )
                  }
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="admin-text-body block truncate font-medium">
                        {campaign.title}
                      </span>
                      <span className="admin-text-caption block truncate">
                        {campaign.body}
                      </span>
                    </span>
                    <StatusPill
                      status={campaign.status}
                      className="whitespace-nowrap"
                    />
                  </span>
                  <span className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
                    <span className="min-w-0">
                      <span className="admin-mobile-stat-label block">
                        Created
                      </span>
                      <span className="admin-mobile-stat-value block font-mono">
                        {formatDateTime(campaign.createdAt)}
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="admin-mobile-stat-label block">
                        Recipients
                      </span>
                      <span className="admin-mobile-stat-value block">
                        {campaign.recipientCount} ·{' '}
                        <span className="uppercase">
                          {campaign.channels.join(', ')}
                        </span>
                      </span>
                    </span>
                    <span className="col-span-2 min-w-0">
                      <span className="admin-mobile-stat-label block">
                        Delivery · Sent by {campaign.createdByName}
                      </span>
                      <span className="admin-mobile-stat-value block">
                        {deliverySummary(campaign)}
                      </span>
                    </span>
                  </span>
                </button>
                {expanded ? (
                  <div className="mt-3 space-y-3 border-t border-border pt-3">
                    <div>
                      <p className="admin-text-body font-medium">
                        {campaign.title}
                      </p>
                      <p className="admin-text-caption mt-1 whitespace-pre-wrap break-words">
                        {campaign.body}
                      </p>
                      {pushOpens ? (
                        <p className="admin-text-caption mt-2 break-words">
                          Push opens: {pushOpens}
                        </p>
                      ) : null}
                    </div>
                    {detailQuery.isLoading ? (
                      <DataState
                        kind="loading"
                        label="Loading delivery history"
                      />
                    ) : detailQuery.data ? (
                      <div className="divide-y divide-border border-t border-border">
                        {detailQuery.data.deliveries.map((delivery) => (
                          <div
                            key={delivery.id}
                            className="py-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="admin-text-body min-w-0 break-words">
                                {delivery.audience === 'rider' &&
                                delivery.userId ? (
                                  <button
                                    type="button"
                                    className="text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                                    onClick={() =>
                                      setSelectedRiderId(delivery.userId)
                                    }
                                  >
                                    {delivery.recipientName}
                                  </button>
                                ) : (
                                  delivery.recipientName
                                )}
                              </p>
                              <StatusPill
                                status={delivery.status}
                                className="whitespace-nowrap"
                              />
                            </div>
                            <p className="admin-text-caption break-words">
                              <span className="capitalize">
                                {delivery.audience}
                              </span>{' '}
                              ·{' '}
                              <span className="uppercase">
                                {delivery.channel}
                              </span>{' '}
                              ·{' '}
                              <span className="font-mono">
                                {toTitleCase(delivery.destinationMasked ?? '—')}
                              </span>
                            </p>
                            <p className="admin-text-caption">
                              <span className="font-mono">
                                {delivery.attemptedAt
                                  ? formatDateTime(delivery.attemptedAt)
                                  : '—'}
                              </span>
                              {delivery.failureCode
                                ? ` · ${delivery.failureCode.replace(/_/g, ' ')}`
                                : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : detailQuery.isError ? (
                      <InlineNotice tone="error">
                        Unable to load delivery history.
                      </InlineNotice>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          desktop={
            <TableSurface id="table-admin-sent-messages">
              <StandardTable
                sortMode="server"
                sort={sort}
                onSortChange={(next) => {
                  setSort(next);
                  setPage(1);
                }}
              >
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell
                      sortKey="created_at"
                      className="w-[150px]"
                    >
                      Created
                    </StandardHeadCell>
                    <StandardHeadCell sortKey="message">
                      Message
                    </StandardHeadCell>
                    <StandardHeadCell
                      sortKey="recipients"
                      className="w-[120px]"
                      numeric
                    >
                      Recipients
                    </StandardHeadCell>
                    <StandardHeadCell
                      sortKey="channels"
                      className="w-[120px]"
                    >
                      Channels
                    </StandardHeadCell>
                    <StandardHeadCell
                      sortKey="delivery"
                      className="w-[180px]"
                    >
                      Delivery
                    </StandardHeadCell>
                    <StandardHeadCell
                      sortKey="status"
                      className="w-[160px]"
                    >
                      Status
                    </StandardHeadCell>
                    <StandardHeadCell
                      sortKey="sender"
                      className="w-[160px]"
                    >
                      Sent By
                    </StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {campaigns.map((campaign: AdminMessageCampaign) => {
                    const expanded = expandedCampaignId === campaign.id;
                    return (
                      <Fragment key={campaign.id}>
                        <tr
                          className="cursor-pointer text-xs hover:bg-muted/40"
                          onClick={() =>
                            setExpandedCampaignId((current) =>
                              current === campaign.id ? null : campaign.id,
                            )
                          }
                        >
                          <td
                            data-sort-type="date"
                            data-sort-value={campaign.createdAt ?? ''}
                            className="px-4 py-2 font-mono text-muted-foreground"
                          >
                            {formatDateTime(campaign.createdAt)}
                          </td>
                          <td className="px-4 py-2">
                            <p className="truncate font-medium text-foreground">
                              {campaign.title}
                            </p>
                            <p className="truncate text-muted-foreground">
                              {campaign.body}
                            </p>
                          </td>
                          <td
                            className={`px-4 py-2 text-foreground ${TABLE_NUMERIC_CELL}`}
                          >
                            {campaign.recipientCount}
                          </td>
                          <td className="px-4 py-2 uppercase text-muted-foreground">
                            {campaign.channels.join(', ')}
                          </td>
                          <td className="px-4 py-2 text-muted-foreground">
                            {campaign.acceptedCount > 0
                              ? `${campaign.acceptedCount} sent · `
                              : ''}
                            {campaign.queuedCount > 0
                              ? `${campaign.queuedCount} queued · `
                              : ''}
                            {campaign.acceptedCount === 0 &&
                            campaign.queuedCount === 0
                              ? '0 sent · '
                              : ''}
                            {campaign.skippedCount} skipped ·{' '}
                            {campaign.failedCount} failed
                          </td>
                          <td className="px-4 py-2">
                            <StatusPill status={campaign.status} />
                          </td>
                          <td className="px-4 py-2 text-muted-foreground">
                            {campaign.createdByName}
                          </td>
                        </tr>
                        {expanded ? (
                          <tr className="bg-muted/30">
                            <td
                              colSpan={7}
                              className="p-4"
                            >
                              <div className="space-y-3">
                                <div>
                                  <p className="text-xs font-medium text-foreground">
                                    {campaign.title}
                                  </p>
                                  <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                                    {campaign.body}
                                  </p>
                                  {pushOpensText(campaign) ? (
                                    <p className="mt-2 text-xs text-muted-foreground">
                                      Push opens: {pushOpensText(campaign)}
                                    </p>
                                  ) : null}
                                </div>
                                {detailQuery.isLoading ? (
                                  <DataState
                                    kind="loading"
                                    label="Loading delivery history"
                                  />
                                ) : detailQuery.data ? (
                                  <TableSurface>
                                    <StandardTable className="w-full min-w-[800px] table-fixed text-xs">
                                      <StandardTableHead>
                                        <tr>
                                          <StandardHeadCell className="w-[120px]">
                                            Recipient
                                          </StandardHeadCell>
                                          <StandardHeadCell className="w-[120px]">
                                            Audience
                                          </StandardHeadCell>
                                          <StandardHeadCell className="w-[120px]">
                                            Channel
                                          </StandardHeadCell>
                                          <StandardHeadCell className="w-[160px]">
                                            Destination
                                          </StandardHeadCell>
                                          <StandardHeadCell className="w-[120px]">
                                            Status
                                          </StandardHeadCell>
                                          <StandardHeadCell className="w-[200px]">
                                            Attempted
                                          </StandardHeadCell>
                                        </tr>
                                      </StandardTableHead>
                                      <tbody className="divide-y divide-border">
                                        {detailQuery.data.deliveries.map(
                                          (delivery) => (
                                            <tr key={delivery.id}>
                                              <td className="px-4 py-2 text-foreground">
                                                {delivery.audience ===
                                                  'rider' && delivery.userId ? (
                                                  <button
                                                    type="button"
                                                    className="text-left font-medium text-blue-600 underline decoration-blue-400 underline-offset-2 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                                                    onClick={(event) => {
                                                      event.stopPropagation();
                                                      setSelectedRiderId(
                                                        delivery.userId,
                                                      );
                                                    }}
                                                  >
                                                    {delivery.recipientName}
                                                  </button>
                                                ) : (
                                                  delivery.recipientName
                                                )}
                                              </td>
                                              <td className="px-4 py-2 capitalize text-muted-foreground">
                                                {delivery.audience}
                                              </td>
                                              <td className="px-4 py-2 uppercase text-muted-foreground">
                                                {delivery.channel}
                                              </td>
                                              <td className="px-4 py-2 font-mono text-muted-foreground">
                                                {toTitleCase(
                                                  delivery.destinationMasked ??
                                                    '—',
                                                )}
                                              </td>
                                              <td className="px-4 py-2">
                                                <StatusPill
                                                  status={delivery.status}
                                                />
                                                {delivery.failureCode ? (
                                                  <span className="mt-0.5 block text-xs text-muted-foreground">
                                                    {delivery.failureCode.replace(
                                                      /_/g,
                                                      ' ',
                                                    )}
                                                  </span>
                                                ) : null}
                                              </td>
                                              <td
                                                data-sort-type="date"
                                                data-sort-value={
                                                  delivery.attemptedAt ?? ''
                                                }
                                                className="px-4 py-2 font-mono text-muted-foreground"
                                              >
                                                {delivery.attemptedAt
                                                  ? formatDateTime(
                                                      delivery.attemptedAt,
                                                    )
                                                  : '—'}
                                              </td>
                                            </tr>
                                          ),
                                        )}
                                      </tbody>
                                    </StandardTable>
                                  </TableSurface>
                                ) : detailQuery.isError ? (
                                  <InlineNotice tone="error">
                                    Unable to load delivery history.
                                  </InlineNotice>
                                ) : null}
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
      )}
      <DataPagination
        page={page}
        totalPages={totalPages}
        canPrev={page > 1}
        canNext={page < totalPages}
        onPrev={() => setPage((current) => Math.max(1, current - 1))}
        onNext={() => setPage((current) => Math.min(totalPages, current + 1))}
      />
      {selectedRiderId ? (
        <RiderDetailsDialog
          riderId={selectedRiderId}
          onClose={() => setSelectedRiderId(null)}
        />
      ) : null}
    </DataCard>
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
      [
        metadataText(metadata, 'devicePlatform'),
        metadataText(metadata, 'deviceOsVersion'),
      ]
        .filter(Boolean)
        .join(' '),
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

export default function AdminMessagesPage() {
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
  const [view, setView] = useState<'inbox' | 'sent'>('inbox');
  const [composeOpen, setComposeOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const { notifications, markNotificationRead, markAllNotificationsRead } =
    useSignalR();
  const messageQueryKey = adminQueryKeys.messages.list(PAGE_LIMIT, 0);
  const unreadCountQueryKey = adminQueryKeys.messages.unreadCount;

  const markMessageReadLocally = (messageId: string) => {
    let changed = false;

    queryClient.setQueryData<AdminMessagesResponse>(
      messageQueryKey,
      (current) => {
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
      },
    );

    if (changed) {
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

    markAllNotificationsRead();
  };

  const messagesQuery = useQuery({
    queryKey: messageQueryKey,
    queryFn: () => getAdminMessages(PAGE_LIMIT, 0),
    refetchInterval: adminPollingTiers.standard,
    enabled: canUseAdminMessageApi,
  });

  // Share the Sent list's first-page cache; its total covers every campaign page.
  const campaignsCountQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.messages.campaigns(1, 50),
      { key: 'created_at', direction: 'descending' },
    ],
    queryFn: () => getAdminMessageCampaigns(1, 50, 'created_at', 'desc'),
    refetchInterval: adminPollingTiers.standard,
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

  const unreadCount = useMemo(
    () =>
      scopedMessages.reduce(
        (count, item) => count + (item.isReadByMe ? 0 : 1),
        0,
      ),
    [scopedMessages],
  );
  const urgentCount = useMemo(
    () =>
      scopedMessages.filter((message) =>
        ['high', 'critical'].includes((message.severity ?? '').toLowerCase()),
      ).length,
    [scopedMessages],
  );
  const systemCount = useMemo(
    () =>
      scopedMessages.filter(
        (message) => (message.postedByName ?? '').toLowerCase() === 'system',
      ).length,
    [scopedMessages],
  );
  const resolvedCount = scopedMessages.length - unreadCount;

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
    if (filter === 'system')
      return scopedMessages.filter(
        (message) => (message.postedByName ?? '').toLowerCase() === 'system',
      );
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
          <ScrollableTabNav<'inbox' | 'sent'>
            className={PAGE_TAB_NAV}
            ariaLabel="Message folders"
            items={[
              {
                value: 'inbox',
                label: 'Inbox',
                count:
                  messagesQuery.data || scopedMessages.length > 0
                    ? scopedMessages.length
                    : undefined,
              },
              {
                value: 'sent',
                label: 'Sent',
                count: campaignsCountQuery.isError
                  ? undefined
                  : campaignsCountQuery.data?.total,
              },
            ]}
            activeValue={view}
            onChange={setView}
            showZeroCount
          />
        </div>
      ) : null}

      <PageHeader
        title="Messages"
        subtitle="View and manage system communications and admin alerts."
        right={
          <div className="flex flex-wrap justify-end gap-2">
            {view === 'inbox' ? (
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
            ) : null}
            {canUseAdminMessageApi ? (
              <button
                type="button"
                className="btn-green"
                onClick={() => setComposeOpen(true)}
              >
                Compose Message
              </button>
            ) : null}
          </div>
        }
      />

      {successMessage ? (
        <InlineNotice tone="success">{successMessage}</InlineNotice>
      ) : null}

      {view === 'sent' && canUseAdminMessageApi ? (
        <SentCampaigns />
      ) : (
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
      )}

      {composeOpen ? (
        <SendCustomMessageDialog
          onClose={() => setComposeOpen(false)}
          onSuccess={(message) => {
            setSuccessMessage(message);
            setView('sent');
          }}
        />
      ) : null}
      {apiErrorRiderId ? (
        <RiderDetailsDialog
          riderId={apiErrorRiderId}
          onClose={() => setApiErrorRiderId(null)}
        />
      ) : null}
    </div>
  );
}
