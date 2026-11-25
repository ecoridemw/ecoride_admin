import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  getAdminMessageCampaign,
  getAdminMessageCampaigns,
  type AdminMessageCampaign,
} from '../../api';
import {
  ActionSnackbar,
  type ActionSnackbarMessage,
} from '../../components/action-snackbar';
import { CreationDrafts } from '../../components/creation-drafts';
import {
  getCreationDrafts,
  type CreationDraft,
} from '../../creation-drafts-api';
import {
  MESSAGE_DRAFT_KIND,
  MESSAGE_DRAFTS_QUERY_KEY,
  removeSentMessageDraft,
  saveMessageDraft,
} from '../../message-drafts-api';
import {
  parseMessageDraft,
  type MessageDraftSerializeResult,
  type MessageDraftState,
} from '../../utils/message-draft';
import { createRequestId } from '../../utils/request-id';
import {
  DataCard,
  DataPagination,
  DataState,
  InlineNotice,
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
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { formatDate as formatDateTime } from '../../utils/formatters';
import { PAGE_TAB_NAV, PAGE_TAB_WRAPPER } from '@/components/shared-classes-2';

const MARKETING_TABS = ['sent', 'drafts'] as const;
type MarketingTab = (typeof MARKETING_TABS)[number];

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

/** The open compose panel and the shared draft it saves to. */
interface ComposeSession {
  /** Remounts the dialog for every opening, so a draft loads fresh. */
  key: string;
  draftId: string;
  /** 0 until the draft exists on the server. */
  revision: number;
  initialState?: MessageDraftState;
}

/**
 * Feedback carried across a tab change. The layout remounts the page whenever
 * the URL search changes, so page state would be lost.
 */
interface MarketingNavigationState {
  sentMessage?: string;
  notice?: ActionSnackbarMessage;
}

function isMarketingNavigationState(
  value: unknown,
): value is MarketingNavigationState {
  return (
    typeof value === 'object' &&
    value !== null &&
    ('sentMessage' in value || 'notice' in value)
  );
}

function newComposeSession(): ComposeSession {
  return { key: createRequestId(), draftId: createRequestId(), revision: 0 };
}

export default function MarketingMessagesPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab: MarketingTab =
    MARKETING_TABS.find((value) => value === requestedTab) ?? 'sent';
  const setTab = (value: MarketingTab, state?: MarketingNavigationState) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set('tab', value);
        return next;
      },
      { replace: true, state },
    );
  };
  const location = useLocation();
  const navigate = useNavigate();
  const [arrived] = useState(() =>
    isMarketingNavigationState(location.state) ? location.state : null,
  );
  // Show carried feedback once; a reload must not repeat it. Keyed on the
  // state itself, because a tab change to the open tab does not remount.
  useEffect(() => {
    if (isMarketingNavigationState(location.state))
      navigate(
        { pathname: location.pathname, search: location.search },
        { replace: true, state: null },
      );
  }, [location.state, navigate, location.pathname, location.search]);
  const [compose, setCompose] = useState<ComposeSession | null>(null);
  // Read when the send finishes, after the dialog may have closed.
  const composeRef = useRef<ComposeSession | null>(null);
  useEffect(() => {
    composeRef.current = compose;
  }, [compose]);
  /** Updates the open session now, so a send right after a save sees its revision. */
  const updateCompose = (key: string, patch: Partial<ComposeSession>) => {
    const current = composeRef.current;
    if (current?.key !== key) return;
    const next = { ...current, ...patch };
    composeRef.current = next;
    setCompose(next);
  };
  const latestDraft = useRef<{
    state: MessageDraftState;
    serialized: MessageDraftSerializeResult;
  } | null>(null);
  const [successMessage, setSuccessMessage] = useState(
    arrived?.sentMessage ?? '',
  );
  const noticeSequence = useRef(0);
  const [notice, setNotice] = useState<
    (ActionSnackbarMessage & { id: number }) | null
  >(() => (arrived?.notice ? { ...arrived.notice, id: 0 } : null));
  const notify = useCallback((message: ActionSnackbarMessage | null) => {
    setNotice(message ? { ...message, id: ++noticeSequence.current } : null);
  }, []);
  const dismissNotice = useCallback(() => setNotice(null), []);

  // Share the Sent list's first-page cache; its total covers every campaign page.
  const campaignsCountQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.messages.campaigns(1, 50),
      { key: 'created_at', direction: 'descending' },
    ],
    queryFn: () => getAdminMessageCampaigns(1, 50, 'created_at', 'desc'),
    refetchInterval: adminPollingTiers.standard,
  });
  // Same key as the Drafts table, so the tab count and the table share one cache.
  const drafts = useQuery({
    queryKey: MESSAGE_DRAFTS_QUERY_KEY,
    queryFn: ({ signal }) =>
      getCreationDrafts<unknown>(MESSAGE_DRAFT_KIND, signal),
    refetchInterval: adminPollingTiers.standard,
  });

  const openCompose = (session: ComposeSession) => {
    latestDraft.current = null;
    setSuccessMessage('');
    dismissNotice();
    setCompose(session);
  };

  const continueDraft = (draft: CreationDraft<unknown>) => {
    const parsed = parseMessageDraft(draft.payload);
    if (!parsed.ok) {
      notify({
        tone: 'error',
        title: 'Draft could not be opened',
        description:
          'This draft was saved in a format this page cannot read. Delete it and compose the message again.',
      });
      return;
    }
    openCompose({
      key: createRequestId(),
      draftId: draft.id,
      revision: draft.revision,
      initialState: parsed.state,
    });
  };

  const saveDraft = useMutation({
    mutationFn: async () => {
      const session = composeRef.current;
      const latest = latestDraft.current;
      if (!session || !latest)
        throw new Error('The compose panel is not open.');
      return {
        session,
        result: await saveMessageDraft({
          id: session.draftId,
          revision: session.revision,
          title: latest.state.title,
          serialized: latest.serialized,
        }),
      };
    },
    onMutate: () => notify(null),
    onSuccess: ({ session, result }) => {
      if (result.ok) {
        updateCompose(session.key, { revision: result.draft.revision });
        void queryClient.invalidateQueries({
          queryKey: MESSAGE_DRAFTS_QUERY_KEY,
        });
        notify({
          tone: 'info',
          title: 'Draft saved',
          description:
            'Any administrator can continue it from the Drafts tab. Nothing has been sent.',
        });
        return;
      }
      if (result.reason === 'conflict') {
        // Keep the open form; the next save creates a new draft.
        updateCompose(session.key, { draftId: createRequestId(), revision: 0 });
        void queryClient.invalidateQueries({
          queryKey: MESSAGE_DRAFTS_QUERY_KEY,
        });
      }
      notify({
        tone: 'error',
        title: 'Draft not saved',
        description: result.message,
      });
    },
    onError: () =>
      notify({
        tone: 'error',
        title: 'Draft not saved',
        description:
          'The draft could not be saved. Your form is still open; please try again.',
      }),
  });

  /**
   * Every batch is queued: the message is sent, so its draft leaves Drafts.
   * Returns the warning to show when the delete failed; the send stands.
   */
  const removeDraftOfSentMessage = async (
    session: ComposeSession,
  ): Promise<ActionSnackbarMessage | undefined> => {
    if (session.revision === 0) return undefined;
    const removed = await removeSentMessageDraft(session.draftId);
    // Awaited: the tab change that follows remounts the page, which would
    // cancel an in-flight refetch and leave the sent draft listed.
    await queryClient.invalidateQueries({ queryKey: MESSAGE_DRAFTS_QUERY_KEY });
    return removed
      ? undefined
      : {
          tone: 'warning',
          title: 'Draft not removed',
          description:
            'The message was sent, but its draft is still listed. Delete it from the Drafts tab so it is not sent twice.',
        };
  };

  const handleSent = async (message: string) => {
    const session = composeRef.current;
    const warning = session
      ? await removeDraftOfSentMessage(session)
      : undefined;
    // Shown here when the URL already says Sent; otherwise the remounted page
    // reads them from the navigation state.
    setSuccessMessage(message);
    if (warning) notify(warning);
    setTab('sent', { sentMessage: message, notice: warning });
  };

  return (
    <div className="space-y-4">
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav<MarketingTab>
          className={PAGE_TAB_NAV}
          ariaLabel="Marketing message folders"
          items={[
            {
              value: 'sent',
              label: 'Sent',
              count: campaignsCountQuery.isError
                ? undefined
                : campaignsCountQuery.data?.total,
            },
            {
              value: 'drafts',
              label: 'Drafts',
              count: drafts.isError ? undefined : drafts.data?.length,
            },
          ]}
          activeValue={tab}
          onChange={setTab}
          showZeroCount
        />
      </div>

      <PageHeader
        title="Marketing Messages"
        subtitle="View sent custom messages, continue shared drafts and compose new ones for drivers and riders."
        right={
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className="btn-green"
              onClick={() => openCompose(newComposeSession())}
            >
              Compose Message
            </button>
          </div>
        }
      />

      {successMessage ? (
        <InlineNotice tone="success">{successMessage}</InlineNotice>
      ) : null}

      {tab === 'sent' ? <SentCampaigns /> : null}

      {tab === 'drafts' ? (
        drafts.data?.length === 0 ? (
          <DataCard>
            <DataState
              kind="empty"
              title="No message drafts"
              description="Compose a message and choose Save draft to continue it later or share it with other administrators."
            />
          </DataCard>
        ) : (
          <CreationDrafts<unknown>
            kind={MESSAGE_DRAFT_KIND}
            onOpen={continueDraft}
          />
        )
      ) : null}

      {compose ? (
        <SendCustomMessageDialog
          key={compose.key}
          initialState={compose.initialState}
          onStateChange={(state, serialized) => {
            latestDraft.current = { state, serialized };
          }}
          onSaveDraft={() => saveDraft.mutate()}
          savingDraft={saveDraft.isPending}
          onClose={() => setCompose(null)}
          onSuccess={(message) => void handleSent(message)}
        />
      ) : null}

      {notice ? (
        <ActionSnackbar
          key={notice.id}
          {...notice}
          onDismiss={dismissNotice}
        />
      ) : null}
    </div>
  );
}
