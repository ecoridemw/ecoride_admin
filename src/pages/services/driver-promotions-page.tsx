import { useQuery } from '@tanstack/react-query';
import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import { EcorideAddIcon } from '@/icons-barrel';
import {
  ScrollableTabNav,
  DataCard,
  DataCardHeader,
  DataSelector,
  DataState,
  DateInputField,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SearchInputControl,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from '../../components/admin-period-selector';
import { AdminSidePanel } from '../../components/admin-side-panel';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
  PANEL_BOTTOM_STYLE,
  SUBTITLE_STYLE_2,
} from '../../components/shared-classes-2';
import {
  getDriverPromotionCampaigns,
  getDriverPromotionDefinitions,
  getDriverPromotionDefinitionsQueryKey,
  getStoredAdminLoginSessionId,
  subscribeAdminLoginChanges,
  type DriverPromotionCampaign,
  type DriverPromotionDefinition,
  type DriverPromotionKind,
  type DriverPromotionSafetyAction,
} from '../../api';
import { useAuth } from '../../context/auth-context';
import { formatMoney } from '../../utils/formatters';
import { DriverPromotionConfirmation } from '../settings/system-configs-page';
import DriverPromotionEditor, {
  DriverPromotionAudit,
} from './driver-promotion-editor';
import {
  awardScheduleLabel,
  awardSettlementLabel,
  driverPromotionForm,
  canCreateDriverPromotion,
  canSetUpDriverPromotion,
  driverPromotionDateLabel,
  driverPromotionDefinitionForRow,
  driverPromotionSetupRows,
  driverPromotionDraftRows,
  subscribeDriverPromotionDrafts,
  driverPromotionIcon,
  driverPromotionKinds,
  driverPromotionListState,
  driverPromotionMetrics,
  driverPromotionSettlementDates,
  driverPromotionStatuses,
  filterDriverPromotions,
  isEditableDriverPromotionDefinition,
  matchesDriverPromotionDefinition,
  resolveDriverPromotionEditorLink,
  supportsDriverPromotionEditor,
  type DriverPromotionReview,
} from '../../utils/driver-promotions';
import { driverPromotionSchedule } from '../../utils/driver-promotion-schedule';

const statuses = [
  { value: 'all', label: 'All statuses' },
  ...Object.entries(driverPromotionStatuses)
    .filter(([value]) => value !== 'draft')
    .map(([value, label]) => ({
      value,
      label,
    })),
];

const managementActions = [
  { action: 'setup', label: 'Set up' },
  { action: 'manage', label: 'Manage' },
  { action: 'stop', label: 'Stop admission' },
  { action: 'hold', label: 'Hold settlement' },
] as const;

type ManagementAction = (typeof managementActions)[number]['action'];
type LinkedEditor = ReturnType<typeof resolveDriverPromotionEditorLink>;

function openWithKeyboard(event: KeyboardEvent, open: () => void) {
  if (event.currentTarget !== event.target) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    open();
  }
}

function distanceLabel(campaign: DriverPromotionCampaign, noLimit: string) {
  const distance = campaign.exclusiveDistanceLimitMeters;
  return campaign.kind === 'shortRidesChampion'
    ? distance == null
      ? '—'
      : `Under ${distance / 1000} km`
    : noLimit;
}

export default function DriverPromotionsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const loginSessionId = useSyncExternalStore(
    subscribeAdminLoginChanges,
    getStoredAdminLoginSessionId,
  );
  const { period, setPeriod, bounds } = useAdminPeriod({
    preset: 'month',
    from: '',
    to: '',
  });
  const [selection, setSelection] = useState<
    | { mode: 'create'; kind: DriverPromotionKind; preselected?: boolean }
    | {
        mode: 'safety';
        kind: DriverPromotionKind;
        action: DriverPromotionSafetyAction;
        expectedRevisionId: string | null;
      }
    | { mode: 'view' | 'edit' | 'audit'; campaign: DriverPromotionCampaign }
  >();
  const [review, setReview] = useState<DriverPromotionReview>();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const dates = driverPromotionSettlementDates(bounds);
  const campaigns = useQuery({
    queryKey: ['adminDriverPromotions', user?.id, loginSessionId, dates],
    queryFn: ({ signal }) =>
      getDriverPromotionCampaigns(dates, signal, {
        adminLoginSessionId: loginSessionId,
      }),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === user?.id &&
      previousQuery?.queryKey[2] === loginSessionId
        ? previous
        : undefined,
    enabled: !bounds.error,
  });
  const definitionsQuery = useQuery({
    queryKey: getDriverPromotionDefinitionsQueryKey(user?.id, loginSessionId),
    queryFn: ({ signal }) =>
      getDriverPromotionDefinitions(signal, {
        adminLoginSessionId: loginSessionId,
      }),
    enabled: Boolean(user),
    retry: false,
  });
  const availableDefinitions = definitionsQuery.isSuccess
    ? definitionsQuery.data.definitions
    : undefined;
  const definitions = useMemo(
    () =>
      availableDefinitions?.filter(isEditableDriverPromotionDefinition) ?? [],
    [availableDefinitions],
  );
  const listState = driverPromotionListState(bounds, campaigns.status);
  const campaignRows =
    listState === 'invalidPeriod' ? undefined : campaigns.data;
  const currentCampaigns =
    listState === 'success' && !campaigns.isPlaceholderData
      ? (campaigns.data ?? [])
      : undefined;
  const creationKinds = currentCampaigns
    ? definitions
        .filter((definition) =>
          canCreateDriverPromotion(definition, currentCampaigns),
        )
        .map(({ kind }) => kind)
    : [];
  const requestedKind = params.get('kind');
  const requestedAction = params.get('action');
  const hasEditorLink = params.has('kind') || params.has('action');
  const draftLink = requestedAction === 'setup' || requestedAction === 'manage';
  const linkedEditor = useMemo(
    () =>
      draftLink && !currentCampaigns
        ? undefined
        : resolveDriverPromotionEditorLink(
            requestedKind,
            requestedAction,
            definitions,
            currentCampaigns ?? [],
          ),
    [draftLink, currentCampaigns, requestedKind, requestedAction, definitions],
  );
  useEffect(() => {
    if (!linkedEditor) return;
    setSelection(
      linkedEditor.mode === 'create'
        ? { ...linkedEditor, preselected: true }
        : linkedEditor,
    );
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('kind');
        next.delete('action');
        return next;
      },
      { replace: true },
    );
  }, [linkedEditor, setParams]);

  const tab = params.get('tab') === 'drafts' ? 'drafts' : 'active';
  const [draftVersion, setDraftVersion] = useState(0);
  useEffect(
    () =>
      subscribeDriverPromotionDrafts(() =>
        setDraftVersion((version) => version + 1),
      ),
    [],
  );
  const drafts = useMemo(
    () => driverPromotionDraftRows(user?.id, campaignRows ?? []),
    [user?.id, campaignRows, draftVersion],
  );
  const published = campaignRows?.filter((row) => row.status !== 'draft');
  const setupRows =
    status.length === 0 && !from && !through
      ? driverPromotionSetupRows(
          availableDefinitions ?? [],
          campaignRows ?? [],
        ).filter((row) =>
          row.displayName.toLowerCase().includes(search.trim().toLowerCase()),
        )
      : [];
  const definitionFor = (campaign: DriverPromotionCampaign) =>
    driverPromotionDefinitionForRow(availableDefinitions ?? [], campaign);
  const visible = filterDriverPromotions(published ?? [], {
    search,
    status,
    from,
    through,
  });
  const metrics = driverPromotionMetrics(visible);
  const close = () => setSelection(undefined);
  const canEdit = (campaign: DriverPromotionCampaign) =>
    Boolean(
      currentCampaigns &&
      definitions.some(
        (definition) =>
          definition.actions.includes('manage') &&
          currentCampaigns.some(
            (row) =>
              row.campaignId === campaign.campaignId &&
              row.kind === campaign.kind &&
              matchesDriverPromotionDefinition(definition, row),
          ),
      ),
    );
  const view = (campaign: DriverPromotionCampaign) =>
    setSelection({ mode: 'view', campaign });
  const edit = (campaign: DriverPromotionCampaign) => {
    if (canEdit(campaign)) setSelection({ mode: 'edit', campaign });
  };
  const actions = (campaign: DriverPromotionCampaign) => [
    ...(supportsDriverPromotionEditor(campaign.kind) ||
    availableDefinitions?.some(({ kind }) => kind === campaign.kind)
      ? [
          {
            label: 'Show Audit Log',
            onSelect: () => setSelection({ mode: 'audit', campaign }),
          },
        ]
      : []),
    { label: 'View details', onSelect: () => view(campaign) },
    ...managementItems(definitionFor(campaign)),
  ];
  const editorKind =
    selection?.mode === 'edit'
      ? selection.campaign.kind
      : selection?.mode === 'create' || selection?.mode === 'safety'
        ? selection.kind
        : undefined;
  const linkPending =
    definitionsQuery.isPending || (draftLink && campaigns.isPending);
  const editorForAction = (
    kind: string,
    action: ManagementAction,
  ): LinkedEditor =>
    (action === 'setup' || action === 'manage') && !currentCampaigns
      ? undefined
      : resolveDriverPromotionEditorLink(
          kind,
          action,
          definitions,
          currentCampaigns ?? [],
        );

  function managementItems(
    definition?: DriverPromotionDefinition,
    safetyOnly = false,
  ) {
    if (!definition || !isEditableDriverPromotionDefinition(definition))
      return [];
    return managementActions.flatMap(({ action, label }) => {
      if (safetyOnly && action !== 'stop' && action !== 'hold') return [];
      const editor = editorForAction(definition.kind, action);
      if (!editor) return [];
      return [
        {
          label,
          onSelect: () =>
            setSelection(
              editor.mode === 'create'
                ? { ...editor, preselected: true }
                : editor,
            ),
        },
      ];
    });
  }
  function setupMenu(definition: DriverPromotionDefinition) {
    const items = managementItems(definition);
    return items.length ? (
      <RowActionsMenu
        ariaLabel={`Actions for ${definition.displayName}`}
        items={items}
      />
    ) : null;
  }
  function draftActions(row: (typeof drafts)[number]) {
    const { campaign, kind, preselected } = row;
    const allowed = campaign
      ? canEdit(campaign)
      : preselected
        ? !!editorForAction(kind, 'setup')
        : creationKinds.includes(kind);
    const items =
      campaign && campaign.status === 'draft'
        ? managementItems(definitionFor(campaign), true)
        : [];
    return (
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          className="btn-secondary whitespace-nowrap"
          disabled={!allowed}
          onClick={() =>
            campaign
              ? edit(campaign)
              : setSelection({ mode: 'create', kind, preselected })
          }
        >
          Continue draft
        </button>
        {items.length > 0 && (
          <RowActionsMenu
            ariaLabel={`Actions for ${row.title}`}
            items={items}
          />
        )}
      </div>
    );
  }
  function draftSource(row: (typeof drafts)[number]) {
    return (
      <StatusPill status={row.browser ? 'pending' : 'draft'}>
        {row.browser ? 'Browser draft' : 'Saved campaign'}
      </StatusPill>
    );
  }
  function draftTitle(row: (typeof drafts)[number]) {
    return (
      <>
        {row.title}
        <p className="text-xs text-muted-foreground">
          {row.campaign?.campaignId ?? 'Saved in this browser'}
        </p>
        {row.campaign && (
          <DefinitionStatus definition={definitionFor(row.campaign)} />
        )}
      </>
    );
  }

  if (review) {
    return (
      <DriverPromotionConfirmation
        review={review}
        onClose={() => {
          setReview(undefined);
          void definitionsQuery.refetch();
          void campaigns.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav<'active' | 'drafts'>
          className={PAGE_TAB_NAV}
          ariaLabel="Driver promotion folders"
          items={[
            {
              value: 'active',
              label: 'Active',
              count: listState === 'success' ? published?.length : undefined,
            },
            {
              value: 'drafts',
              label: 'Drafts',
              count: listState === 'success' ? drafts.length : undefined,
            },
          ]}
          activeValue={tab}
          onChange={(value) =>
            setParams(
              (current) => {
                const next = new URLSearchParams(current);
                next.set('tab', value);
                return next;
              },
              { replace: true },
            )
          }
          showZeroCount
        />
      </div>
      <PageHeader
        title="Driver Promotions"
        subtitle="Manage campaigns and rewards for drivers."
        right={
          <button
            type="button"
            className="btn-green flex items-center gap-2 max-sm:w-full max-sm:justify-center"
            disabled={!creationKinds.length}
            onClick={() => {
              const [kind] = creationKinds;
              if (kind) setSelection({ mode: 'create', kind });
            }}
          >
            <EcorideAddIcon sx={{ fontSize: 16 }} />
            Create New Driver Promotion
          </button>
        }
      />
      {definitionsQuery.isError ? (
        <InlineNotice
          tone="warning"
          action={{
            label: 'Retry',
            onClick: () => void definitionsQuery.refetch(),
          }}
        >
          Campaign management availability could not be loaded.
        </InlineNotice>
      ) : (
        hasEditorLink && (
          <InlineNotice tone={linkPending ? 'info' : 'warning'}>
            {linkPending
              ? 'Checking campaign availability…'
              : !linkedEditor
                ? 'This campaign action is unavailable.'
                : 'Opening campaign editor…'}
          </InlineNotice>
        )
      )}
      {tab === 'active' && (
        <MetricsGrid>
          <MetricCard
            label="Visible campaigns"
            value={campaignRows ? visible.length : '—'}
            note={
              <span className="max-sm:hidden">based on current filters</span>
            }
          />
          <MetricCard
            label="Active campaigns"
            value={campaignRows ? metrics.active : '—'}
            note={
              <span className="max-sm:hidden">currently accepting trips</span>
            }
          />
          <MetricCard
            label="Ended campaigns"
            value={campaignRows ? metrics.ended : '—'}
            note={<span className="max-sm:hidden">past campaign end date</span>}
          />
          <MetricCard
            label="Scheduled campaigns"
            value={campaignRows ? metrics.scheduled : '—'}
          />
          <MetricCard
            label="Posted awards"
            value={
              campaignRows && !campaigns.isPlaceholderData
                ? metrics.posted
                : '—'
            }
            note={
              <span className="max-sm:hidden">
                within the selected settlement period
              </span>
            }
          />
          <MetricCard
            label="Rewards credited"
            value={
              campaignRows && !campaigns.isPlaceholderData
                ? formatMoney(metrics.credited)
                : '—'
            }
            note={
              <span className="max-sm:hidden">
                posted driver balance credits
              </span>
            }
          />
          <MetricCard
            label="Configured budget"
            value={campaignRows ? formatMoney(metrics.budget) : '—'}
          />
          <MetricCard
            label="Unspent budget"
            value={campaignRows ? formatMoney(metrics.unspent) : '—'}
          />
        </MetricsGrid>
      )}
      {(tab === 'active' || listState === 'invalidPeriod') && (
        <AdminPeriodSelector
          label="Settled campaign results"
          value={period}
          onChange={setPeriod}
        />
      )}
      <DataCard>
        {tab === 'active' && (
          <DataCardHeader>
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-2 max-sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_140px_176px_176px_96px] lg:items-end">
                <SearchInputControl
                  wrapperClassName="max-sm:col-span-2"
                  placeholder="Search by campaign ID, title, or description…"
                  aria-label="Search driver promotions"
                  value={search}
                  onValueChange={setSearch}
                />
                <div className="max-sm:col-span-2">
                  <DataSelector
                    ariaLabel="Campaign status"
                    multiple
                    options={statuses}
                    value={status}
                    onChange={setStatus}
                  />
                </div>
                <DateInputField
                  id="campaign-from"
                  label="Campaign starts from"
                  value={from}
                  onChange={setFrom}
                  inputClassName="input h-10"
                  containerClassName="w-full"
                />
                <DateInputField
                  id="campaign-through"
                  label="Campaign starts through"
                  value={through}
                  onChange={setThrough}
                  inputClassName="input h-10"
                  containerClassName="w-full"
                />
                <button
                  type="button"
                  className="btn-secondary text-xs max-sm:col-span-2"
                  onClick={() => {
                    setSearch('');
                    setStatus([]);
                    setFrom('');
                    setThrough('');
                  }}
                >
                  Clear filters
                </button>
              </div>
            </div>
          </DataCardHeader>
        )}
        {tab === 'drafts' && (
          <h3 className="px-4 py-3 text-sm font-medium">
            Driver promotion drafts
          </h3>
        )}
        {listState === 'invalidPeriod' ? (
          <DataState
            kind="empty"
            title="Select a valid settlement period"
          />
        ) : listState === 'pending' ? (
          <DataState
            kind="loading"
            label="Loading driver promotions"
          />
        ) : listState === 'error' ? (
          <DataState
            kind="error"
            message="Unable to load driver promotions."
            onRetry={() => void campaigns.refetch()}
          />
        ) : tab === 'drafts' ? (
          drafts.length === 0 ? (
            <DataState
              kind="empty"
              title="No driver promotion drafts"
            />
          ) : (
            <ResponsiveDataSurface
              mobile={drafts.map((row) => (
                <div
                  key={row.key}
                  className="admin-mobile-data-card space-y-2"
                >
                  <div className="text-sm font-medium">{draftTitle(row)}</div>
                  {draftSource(row)}
                  {draftActions(row)}
                </div>
              ))}
              desktop={
                <TableSurface>
                  <StandardTable>
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell>Draft</StandardHeadCell>
                        <StandardHeadCell>Source</StandardHeadCell>
                        <StandardHeadCell className="text-right">
                          Actions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {drafts.map((row) => (
                        <tr key={row.key}>
                          <td className="px-4 py-2 text-sm font-medium">
                            {draftTitle(row)}
                          </td>
                          <td className="px-4 py-2">{draftSource(row)}</td>
                          <td className="px-4 py-2 text-right">
                            {draftActions(row)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )
        ) : visible.length === 0 && setupRows.length === 0 ? (
          <DataState
            kind="empty"
            title={
              published?.length
                ? 'No matching campaigns'
                : 'No driver promotions'
            }
          />
        ) : (
          <ResponsiveDataSurface
            mobile={
              <>
                {setupRows.map((definition) => (
                  <div
                    key={definition.kind}
                    className="admin-mobile-data-card flex items-start justify-between gap-2"
                  >
                    <div className="text-sm font-medium">
                      {definition.displayName}
                      <DefinitionStatus definition={definition} />
                    </div>
                    {setupMenu(definition)}
                  </div>
                ))}
                {visible.map((campaign) => (
                  <div
                    key={campaign.campaignId}
                    className="admin-mobile-data-card cursor-pointer"
                    tabIndex={0}
                    role="button"
                    aria-label={`View ${campaign.title}`}
                    onClick={() => view(campaign)}
                    onKeyDown={(event) =>
                      openWithKeyboard(event, () => view(campaign))
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        <span
                          className="text-2xl"
                          aria-hidden="true"
                        >
                          {driverPromotionIcon(campaign)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-foreground max-sm:text-xs">
                            {campaign.title}
                          </div>
                          <div className="mt-1 truncate text-xs text-muted-foreground">
                            {campaign.description}
                          </div>
                          <code className="mt-2 inline-block max-w-full break-all rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                            {campaign.campaignId}
                          </code>
                        </div>
                      </div>
                      <StatusPill status={campaign.status}>
                        {driverPromotionStatuses[campaign.status]}
                      </StatusPill>
                    </div>
                    <DefinitionStatus definition={definitionFor(campaign)} />
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div>
                        <p className="admin-mobile-stat-label">Type</p>
                        <p className="admin-mobile-stat-value">
                          {driverPromotionKinds[campaign.kind]}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Ends</p>
                        <p className="admin-mobile-stat-value font-mono">
                          {driverPromotionDateLabel(campaign.endsOn)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Distance limit
                        </p>
                        <p className="admin-mobile-stat-value">
                          {distanceLabel(campaign, 'No limit')}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Prize per winner</p>
                        <p className="admin-mobile-stat-value">
                          {campaign.rewardAmount == null
                            ? '—'
                            : formatMoney(campaign.rewardAmount)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {awardScheduleLabel(campaign)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Eligibility</p>
                        <p className="admin-mobile-stat-value">Nationwide</p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Awards</p>
                        <p className="admin-mobile-stat-value">
                          {campaign.postedAwards}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-end border-t border-border pt-3">
                      <RowActionsMenu
                        ariaLabel={`Actions for ${campaign.title}`}
                        items={actions(campaign)}
                      />
                    </div>
                  </div>
                ))}
              </>
            }
            desktop={
              <TableSurface id="table-driver-promotions-list">
                <StandardTable className="w-full min-w-[1100px] table-fixed text-sm">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[220px]">
                        Campaign
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[127px]">
                        Campaign ID
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[100px]">
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[115px]">
                        Type
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[110px]">
                        Distance
                      </StandardHeadCell>
                      <StandardHeadCell
                        className="w-[108px]"
                        numeric
                      >
                        Prize per winner
                      </StandardHeadCell>
                      <StandardHeadCell
                        className="w-[88px]"
                        numeric
                      >
                        Awards
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[130px]">
                        Ends
                      </StandardHeadCell>
                      <StandardActionsHead />
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {setupRows.map((definition) => (
                      <tr key={definition.kind}>
                        <td className="px-4 py-2 font-medium">
                          {definition.displayName}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">—</td>
                        <td className="px-4 py-2">
                          <DefinitionStatus definition={definition} />
                        </td>
                        <td className="px-4 py-2 text-xs">
                          {definition.displayName}
                        </td>
                        <td className="px-4 py-2 text-xs text-muted-foreground">
                          —
                        </td>
                        <td colSpan={3} />
                        <StandardActionsCell>
                          {setupMenu(definition)}
                        </StandardActionsCell>
                      </tr>
                    ))}
                    {visible.map((campaign) => (
                      <tr
                        key={campaign.campaignId}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => view(campaign)}
                        onKeyDown={(event) =>
                          openWithKeyboard(event, () => view(campaign))
                        }
                        tabIndex={0}
                        role="button"
                        aria-label={`View ${campaign.title}`}
                      >
                        <td className="overflow-hidden whitespace-nowrap px-4 py-2">
                          <div className="flex items-center">
                            <span
                              className="mr-3 shrink-0 text-2xl"
                              aria-hidden="true"
                            >
                              {driverPromotionIcon(campaign)}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-medium text-foreground">
                                {campaign.title}
                              </div>
                              <div className="truncate text-xs text-muted-foreground">
                                {campaign.description}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2">
                          <code className="inline-block max-w-full break-all rounded bg-muted px-2 py-0.5 font-mono text-xs text-foreground">
                            {campaign.campaignId}
                          </code>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2">
                          <StatusPill status={campaign.status}>
                            {driverPromotionStatuses[campaign.status]}
                          </StatusPill>
                          <DefinitionStatus
                            definition={definitionFor(campaign)}
                          />
                        </td>
                        <td className="px-4 py-2 text-xs">
                          {driverPromotionKinds[campaign.kind]}
                          <div className="text-xs text-muted-foreground">
                            {awardScheduleLabel(campaign)}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-xs">
                          {distanceLabel(campaign, 'No distance cap')}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-xs">
                          {campaign.rewardAmount == null
                            ? '—'
                            : formatMoney(campaign.rewardAmount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-xs">
                          {campaign.postedAwards}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 font-mono text-xs text-muted-foreground">
                          {driverPromotionDateLabel(campaign.endsOn)}
                        </td>
                        <StandardActionsCell className="whitespace-nowrap text-xs font-medium">
                          <RowActionsMenu
                            ariaLabel={`Actions for ${campaign.title}`}
                            items={actions(campaign)}
                          />
                        </StandardActionsCell>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
      </DataCard>
      {selection?.mode === 'view' && (
        <CampaignDetails
          campaign={selection.campaign}
          periodTotals={currentCampaigns?.find((row) =>
            row.campaignId === selection.campaign.campaignId &&
            row.revisionId === selection.campaign.revisionId
          )}
          onClose={close}
          onEdit={
            canEdit(selection.campaign)
              ? () => edit(selection.campaign)
              : undefined
          }
        />
      )}
      {user && selection?.mode === 'audit' && (
        <DriverPromotionAudit
          campaign={selection.campaign}
          definition={availableDefinitions?.find(
            ({ kind }) => kind === selection.campaign.kind,
          )}
          adminId={user.id}
          loginSessionId={loginSessionId}
          onClose={close}
        />
      )}
      {user && editorKind && selection && (
        <DriverPromotionEditor
          key={`${loginSessionId}:${selection.mode === 'edit' ? selection.campaign.campaignId : selection.mode}:${editorKind}:${selection.mode === 'safety' ? selection.action : ''}`}
          campaign={selection.mode === 'edit' ? selection.campaign : undefined}
          initialKind={editorKind}
          preselected={selection.mode === 'create' && selection.preselected}
          safetyAction={
            selection.mode === 'safety' ? selection.action : undefined
          }
          safetyRevisionId={
            selection.mode === 'safety'
              ? selection.expectedRevisionId
              : undefined
          }
          definitions={definitions}
          publicationPushAvailable={definitionsQuery.data?.publicationPushAvailable === true}
          creationKinds={creationKinds}
          canEditCampaign={
            selection.mode === 'edit' && canEdit(selection.campaign)
          }
          adminId={user.id}
          loginSessionId={loginSessionId}
          onClose={close}
          onRefresh={async (kind) => {
            const [latestDefinitions, latestCampaigns] = await Promise.all([
              definitionsQuery.refetch(),
              selection.mode === 'safety' ? undefined : campaigns.refetch(),
            ]);
            const definition = latestDefinitions.isSuccess
              ? latestDefinitions.data.definitions.find(
                  (item) =>
                    item.kind === kind &&
                    isEditableDriverPromotionDefinition(item),
                )
              : undefined;
            const campaign =
              definition && latestCampaigns?.isSuccess
                ? latestCampaigns.data.find((row) =>
                    matchesDriverPromotionDefinition(definition, row),
                  )
                : undefined;
            return { definition, campaign };
          }}
          onReview={(driverPromotionReview) => {
            close();
            setReview(driverPromotionReview);
          }}
        />
      )}
    </div>
  );
}

function DefinitionStatus({
  definition,
}: {
  definition?: DriverPromotionDefinition;
}) {
  if (!definition) return null;
  const unavailable =
    !isEditableDriverPromotionDefinition(definition) ||
    (definition.setupStatus === 'unconfigured' &&
      !canSetUpDriverPromotion(definition));
  const reason =
    definition.managementUnavailableReason ||
    (unavailable && definition.setupStatus === 'unconfigured'
      ? supportsDriverPromotionEditor(definition.kind)
        ? 'Setup is unavailable with the current campaign settings.'
        : 'This campaign type does not support setup here.'
      : null);
  return (
    <div className="flex flex-wrap gap-1 whitespace-normal text-xs empty:hidden">
      {definition.setupStatus === 'unconfigured' && (
        <StatusPill status="pending">Setup required</StatusPill>
      )}
      {definition.setupStatus === 'invalid' && (
        <StatusPill status="warning">Invalid settings</StatusPill>
      )}
      {definition.settlementStatus === 'held' && (
        <StatusPill status="pending">Settlement held</StatusPill>
      )}
      {unavailable && (
        <StatusPill status="pending">Management unavailable</StatusPill>
      )}
      {reason && <p className="text-muted-foreground">{reason}</p>}
    </div>
  );
}

function CampaignDetails({
  campaign,
  periodTotals,
  onClose,
  onEdit,
}: {
  campaign: DriverPromotionCampaign;
  periodTotals?: DriverPromotionCampaign;
  onClose: () => void;
  onEdit?: () => void;
}) {
  const titleId = useId();
  // Legacy campaigns have no settlement summary. Use only this revision's
  // terms, never the current definition or the date of an actual posting.
  const schedule = driverPromotionSchedule(driverPromotionForm(campaign));
  const first = campaign.firstSettlementLocal ?? schedule?.firstSettlementLocal;
  const last = campaign.lastSettlementLocal ?? schedule?.lastSettlementLocal;
  const facts = [
    ['Campaign ID', campaign.campaignId],
    [
      'Campaign dates',
      `${driverPromotionDateLabel(campaign.startsOn)} to ${driverPromotionDateLabel(campaign.endsOn)}`,
    ],
    [
      'Prize per winner',
      campaign.rewardAmount == null ? '—' : formatMoney(campaign.rewardAmount),
    ],
    ['Award cadence', awardScheduleLabel(campaign)],
    ['Award periods', campaign.awardCount ?? schedule?.awardCount ?? '—'],
    ['First scheduled payment (CAT)', first ? awardSettlementLabel(first) : '—'],
    ['Last scheduled payment (CAT)', last ? awardSettlementLabel(last) : '—'],
    ['Eligibility', 'Nationwide'],
    ['Minimum completed rides per period', campaign.minimumCompletedRides ?? '—'],
    ['Number of winners', campaign.winnerCount ?? 1],
    ['Distance limit', distanceLabel(campaign, 'No distance cap')],
    ['Posted awards (campaign)', campaign.postedAwards],
    ['Rewards credited (campaign)', formatMoney(campaign.creditedAmount)],
    ['Posted awards (selected settlement period)', periodTotals?.periodPostedAwards ?? '—'],
    ['Rewards credited (selected settlement period)', periodTotals ? formatMoney(periodTotals.periodCreditedAmount) : '—'],
    ['Counting cutoff (CAT)', campaign.cutoffLocalTime ?? '—'],
    ['Payment time (CAT)', campaign.paymentLocalTime ?? '—'],
    [
      'Campaign budget',
      campaign.budgetAmount == null ? '—' : formatMoney(campaign.budgetAmount),
    ],
    ['Campaign admission', campaign.enabled ? 'Enabled' : 'Disabled'],
    ['Settlement', campaign.pauseSettlement ? 'Paused' : 'Scheduled'],
  ];
  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      size="lg"
    >
      <div className="relative flex w-full flex-col bg-card px-4 pt-4 min-h-full">
        <div className="flex items-center justify-between mb-4 border-b border-border -mx-4 px-4 pb-4">
          <h3
            id={titleId}
            className={SUBTITLE_STYLE_2}
          >
            Driver Promotion Details
          </h3>
        </div>
        <div className="flex flex-1 flex-col space-y-2">
          <div className="flex items-center gap-3">
            <span
              className="text-3xl"
              aria-hidden="true"
            >
              {driverPromotionIcon(campaign)}
            </span>
            <div>
              <h4 className={SUBTITLE_STYLE_2}>{campaign.title}</h4>
              <p className="text-xs text-muted-foreground">
                {campaign.description}
              </p>
            </div>
            <StatusPill status={campaign.status}>
              {driverPromotionStatuses[campaign.status]}
            </StatusPill>
          </div>
          <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className={`${PANEL_BOTTOM_STYLE} !mt-auto`}>
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
            >
              Close
            </button>
            {onEdit && (
              <button
                type="button"
                className="btn-green"
                onClick={onEdit}
              >
                Edit Driver Promotion
              </button>
            )}
          </div>
        </div>
      </div>
    </AdminSidePanel>
  );
}
