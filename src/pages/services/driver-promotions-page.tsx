import { useQuery } from '@tanstack/react-query';
import {
  useId,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { EcorideAddIcon } from '@/icons-barrel';
import {
  DataCard,
  DataCardHeader,
  DataSelector,
  DataState,
  DateInputField,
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
  PANEL_BOTTOM_STYLE,
  SUBTITLE_STYLE_2,
} from '../../components/shared-classes-2';
import {
  getDriverPromotionCampaigns,
  getStoredAdminLoginSessionId,
  subscribeAdminLoginChanges,
  type DriverPromotionCampaign,
} from '../../api';
import { useAuth } from '../../context/auth-context';
import { formatMoney } from '../../utils/formatters';
import DriverPromotionEditor, {
  DriverPromotionAudit,
} from './driver-promotion-editor';
import {
  driverPromotionDateLabel,
  driverPromotionIcon,
  driverPromotionKinds,
  driverPromotionListState,
  driverPromotionMetrics,
  driverPromotionSettlementDates,
  driverPromotionStatuses,
  filterDriverPromotions,
} from '../../utils/driver-promotions';

const statuses = [
  { value: 'all', label: 'All statuses' },
  ...Object.entries(driverPromotionStatuses).map(([value, label]) => ({
    value,
    label,
  })),
];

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
  const navigate = useNavigate();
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
    | { mode: 'create' }
    | { mode: 'view' | 'edit' | 'audit'; campaign: DriverPromotionCampaign }
  >();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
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
  const listState = driverPromotionListState(bounds, campaigns.status);
  const campaignRows =
    listState === 'invalidPeriod' ? undefined : campaigns.data;
  const visible = filterDriverPromotions(campaignRows ?? [], {
    search,
    status,
    from,
    through,
  });
  const metrics = driverPromotionMetrics(visible);
  const close = () => setSelection(undefined);
  const view = (campaign: DriverPromotionCampaign) =>
    setSelection({ mode: 'view', campaign });
  const edit = (campaign: DriverPromotionCampaign) =>
    setSelection({ mode: 'edit', campaign });
  const actions = (campaign: DriverPromotionCampaign) => [
    ...(campaign.editable
      ? [
          {
            label: 'Show Audit Log',
            onSelect: () => setSelection({ mode: 'audit', campaign }),
          },
        ]
      : []),
    { label: 'View details', onSelect: () => view(campaign) },
    ...(campaign.editable
      ? [{ label: 'Edit', onSelect: () => edit(campaign) }]
      : []),
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Driver Promotions"
        subtitle="Manage campaigns and rewards for drivers."
        right={
          <button
            type="button"
            className="btn-green flex items-center gap-2 max-sm:w-full max-sm:justify-center"
            disabled={!campaignRows || listState === 'error'}
            onClick={() => setSelection({ mode: 'create' })}
          >
            <EcorideAddIcon sx={{ fontSize: 16 }} />
            Create New Driver Promotion
          </button>
        }
      />
      <MetricsGrid>
        <MetricCard
          label="Visible campaigns"
          value={campaignRows ? visible.length : '—'}
          note={<span className="max-sm:hidden">based on current filters</span>}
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
            campaignRows && !campaigns.isPlaceholderData ? metrics.posted : '—'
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
            <span className="max-sm:hidden">posted driver balance credits</span>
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
      <AdminPeriodSelector
        label="Settled campaign results"
        value={period}
        onChange={setPeriod}
      />
      <DataCard>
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
                  setStatus('all');
                  setFrom('');
                  setThrough('');
                }}
              >
                Clear filters
              </button>
            </div>
          </div>
        </DataCardHeader>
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
        ) : visible.length === 0 ? (
          <DataState
            kind="empty"
            title={
              campaignRows?.length
                ? 'No matching campaigns'
                : 'No driver promotions'
            }
          />
        ) : (
          <ResponsiveDataSurface
            mobile={visible.map((campaign) => (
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
                      <code className="mt-2 inline-flex rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                        {campaign.campaignId}
                      </code>
                    </div>
                  </div>
                  <StatusPill status={campaign.status}>
                    {driverPromotionStatuses[campaign.status]}
                  </StatusPill>
                </div>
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
                    <p className="admin-mobile-stat-label">Distance limit</p>
                    <p className="admin-mobile-stat-value">
                      {distanceLabel(campaign, 'No limit')}
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">Daily award</p>
                    <p className="admin-mobile-stat-value">
                      {campaign.rewardAmount == null
                        ? '—'
                        : formatMoney(campaign.rewardAmount)}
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
                        Daily award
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
                        <td className="whitespace-nowrap px-4 py-2">
                          <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-foreground">
                            {campaign.campaignId}
                          </code>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2">
                          <StatusPill status={campaign.status}>
                            {driverPromotionStatuses[campaign.status]}
                          </StatusPill>
                        </td>
                        <td className="px-4 py-2 text-xs">
                          {driverPromotionKinds[campaign.kind]}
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
          onClose={close}
          onEdit={() => edit(selection.campaign)}
        />
      )}
      {user && selection?.mode === 'audit' && (
        <DriverPromotionAudit
          campaign={selection.campaign}
          adminId={user.id}
          loginSessionId={loginSessionId}
          onClose={close}
        />
      )}
      {user && (selection?.mode === 'create' || selection?.mode === 'edit') && (
        <DriverPromotionEditor
          key={`${loginSessionId}:${selection.mode === 'edit' ? selection.campaign.campaignId : 'create'}`}
          campaign={selection.mode === 'edit' ? selection.campaign : undefined}
          campaigns={campaigns.data ?? []}
          adminId={user.id}
          loginSessionId={loginSessionId}
          onClose={close}
          onRefresh={async () => (await campaigns.refetch()).data ?? []}
          onReview={(driverPromotionReview) =>
            navigate('/system-configs', { state: { driverPromotionReview } })
          }
        />
      )}
    </div>
  );
}

function CampaignDetails({
  campaign,
  onClose,
  onEdit,
}: {
  campaign: DriverPromotionCampaign;
  onClose: () => void;
  onEdit: () => void;
}) {
  const titleId = useId();
  const facts = [
    ['Campaign ID', campaign.campaignId],
    [
      'Campaign dates',
      `${driverPromotionDateLabel(campaign.startsOn)} to ${driverPromotionDateLabel(campaign.endsOn)}`,
    ],
    [
      'Daily reward',
      campaign.rewardAmount == null ? '—' : formatMoney(campaign.rewardAmount),
    ],
    ['Eligibility', 'Nationwide'],
    ['Minimum completed rides', campaign.minimumCompletedRides ?? '—'],
    ['Distance limit', distanceLabel(campaign, 'No distance cap')],
    ['Posted awards', campaign.postedAwards],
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
            {campaign.editable && (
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
