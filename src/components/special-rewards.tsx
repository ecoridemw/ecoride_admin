import { useQueryErrorNotice } from '../hooks/use-query-error-notice';
import { FieldHelpButton } from './field-help-button';
import {
  DataCard,
  DataCardHeader,
  DateInputField,
  MetricCard,
  MetricsGridFive,
  ResponsiveDataSurface,
  RowActionsMenu,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './index';
import { InputControl } from './form-controls';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { EcorideSearchIcon } from '@/icons-barrel';
import { CreationDrafts } from './creation-drafts';
import {
  saveCreationDraft,
  type CreationDraft,
} from '../creation-drafts-api';
import { RiderImportPreview } from './rider-import-preview';
import type { RiderImportSelection } from '../rider-imports-api';
import { WalletRecipientSelector } from './wallet-recipient-selector';
import {
  Fragment,
  useCallback,
  useId,
  useRef,
  useState,
} from 'react';
import { CampaignAuditLog } from './campaign-audit-log';
import useMediaQuery from '@mui/material/useMediaQuery';
import {
  ActionSnackbar,
  type ActionSnackbarMessage,
} from './action-snackbar';
import {
  useMutation,
  useQuery,
  useQueries,
  useQueryClient,
} from '@tanstack/react-query';
import {
  continueSpecialReward,
  activateSpecialReward,
  approveSpecialReward,
  approveWalletAllocation,
  createSpecialReward,
  getRewardReallocationSources,
  reallocateSpecialReward,
  updateSpecialReward,
  addSpecialRewardRiders,
  drawSpecialReward,
  getSpecialRewards,
  getWalletAllocation,
  getSystemConfiguration,
  pauseSpecialReward,
  resumeSpecialReward,
  stopSpecialReward,
  requestSpecialRewardOtp,
} from '../api';
import type {
  SpecialRewardCampaign,
  SpecialRewardRequest,
  WalletAllocationOtp,
  WalletAudienceFilter,
  WalletAudienceMember,
} from '../types';
import { useAuth } from '../context/auth-context';
import { useAdminDialog } from '../context/admin-dialog-context';
import { hasAdminTier } from '../utils/admin-access';
import {
  formatDate,
  formatLocalDateTimeForInput,
  formatMoney,
  formatStatus,
} from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import { SplitDateTimeField } from './date-controls';
import { TextInputField } from './form-controls';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import { createRequestId } from '../utils/request-id';
import { WalletAllocationPanel } from './wallet-allocation-panel';
import { RewardRecipientsPanel } from './reward-recipients-panel';
import {
  WalletAudienceRanges,
  walletAudienceRangeFields,
  type WalletAudienceRangesValue,
} from './wallet-audience-ranges';
import {
  PANEL_BOTTOM_STYLE,
  SUBTITLE_STYLE_3,
  SUBTITLE_STYLE_4_SUPER,
  // GRID_STYLE_PROMOS,
  GRID_STYLE_PROMOS_NO_BORDER,
  SUBTITLE_STYLE_2,
} from '@/components/shared-classes-2';

function rewardStatus(campaign: SpecialRewardCampaign) {
  return ['paused', 'stopped'].includes(campaign.status)
    ? campaign.status
    : new Date(campaign.endsAt).getTime() <= Date.now()
      ? 'expired'
      : campaign.status;
}
function rewardBadge(campaign: SpecialRewardCampaign) {
  const status = rewardStatus(campaign);
  return ['expired', 'stopped'].includes(status)
    ? 'badge-red'
    : status === 'active'
      ? 'badge-green'
      : ['paused', 'draft'].includes(status)
        ? 'badge-yellow'
        : 'badge-blue';
}

function rewardError(error: unknown) {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: { error?: string };
      };
    }
  )?.response;
  return response?.status &&
    [400, 403, 409, 429].includes(response.status)
    ? (response.data?.error ??
        'Check the campaign terms and try again.')
    : 'Special rewards are unavailable. Refresh campaign status before retrying the same request.';
}

interface RewardFormDraft {
  name: string;
  kind: 'signup' | 'raffle' | 'upload' | 'targeted';
  selectedRiders: WalletAudienceMember[];
  prize: string;
  budget: string;
  awards: string;
  start: string;
  end: string;
  ranges: WalletAudienceRangesValue & {
    minEstimates?: string;
    maxEstimates?: string;
    minAppVersion?: string;
    maxAppVersion?: string;
  };
  importSelection?: RiderImportSelection;
}
function CampaignForm({
  reallocationCampaign,
  initialDraft,
  onClose,
  onCreated,
  onNotice,
}: {
  reallocationCampaign?: SpecialRewardCampaign;
  initialDraft?: CreationDraft<RewardFormDraft>;
  onClose: () => void;
  onCreated: (id: string) => void;
  onNotice: (message: ActionSnackbarMessage | null) => void;
}) {
  const cache = useQueryClient();
  const [draft, setDraft] = useState(initialDraft);
  const [draftId] = useState(
    () => initialDraft?.id ?? createRequestId(),
  );
  const initial = initialDraft?.payload;

  const [name, setName] = useState(
    reallocationCampaign?.name ?? initial?.name ?? '',
  );
  const [dateError, setDateError] = useState('');
  const [kind, setKind] = useState<
    'signup' | 'raffle' | 'upload' | 'targeted'
  >(
    reallocationCampaign
      ? 'raffle'
      : (initial?.kind ?? 'signup'),
  );
  const [selectedRiders, setSelectedRiders] = useState<
    WalletAudienceMember[]
  >(initial?.selectedRiders ?? []);
  const [prize, setPrize] = useState(
    initial?.prize ??
      String(reallocationCampaign?.prize ?? 5000),
  );
  const [budget, setBudget] = useState(
    initial?.budget ?? '',
  );
  const [awards, setAwards] = useState(
    initial?.awards ?? '',
  );
  const [start, setStart] = useState(
    () =>
      initial?.start ??
      formatLocalDateTimeForInput(
        reallocationCampaign
          ? new Date(reallocationCampaign.startsAt)
          : new Date(),
      ),
  );
  const [end, setEnd] = useState(
    initial?.end ??
      (reallocationCampaign
        ? formatLocalDateTimeForInput(
            new Date(reallocationCampaign.endsAt),
          )
        : ''),
  );
  const [ranges, setRanges] = useState<
    RewardFormDraft['ranges']
  >(initial?.ranges ?? {});
  const [matching, setMatching] = useState(false);
  const [importSelection, setImportSelection] = useState<
    RiderImportSelection | undefined
  >(initial?.importSelection);
  const [requestId, setRequestId] =
    useState(createRequestId);
  const awardCount =
    kind === 'targeted'
      ? selectedRiders.length
      : kind === 'upload'
        ? (importSelection?.recipientCount ?? 0)
        : Number(awards);
  const sourceReview = useQuery({
    queryKey: [
      'adminSpecialRewards',
      reallocationCampaign?.id,
      'reallocation',
    ],
    queryFn: ({ signal }) => {
      if (!reallocationCampaign)
        throw new Error('No reward selected');
      return getRewardReallocationSources(
        reallocationCampaign.id,
        signal,
      );
    },
    enabled: !!reallocationCampaign,
    retry: false,
  });
  useQueryErrorNotice(
    sourceReview.error,
    'Could not load untouched awards',
    rewardError,
    onNotice,
  );
  const effectiveBudget = reallocationCampaign
    ? String(sourceReview.data?.reclaimedAmount ?? 0)
    : budget;
  const sourceUnavailable =
    !!reallocationCampaign &&
    (!sourceReview.data?.sources.length ||
      sourceReview.isError ||
      sourceReview.isFetching);
  const prizeCents = Math.round(Number(prize) * 100);
  const budgetCents = Math.round(
    Number(effectiveBudget) * 100,
  );
  const requiredBudget = (prizeCents * awardCount) / 100;
  const hasAwardTotal =
    Number.isFinite(requiredBudget) &&
    requiredBudget > 0 &&
    Number.isInteger(awardCount) &&
    awardCount > 0;
  const budgetTooLow =
    hasAwardTotal &&
    effectiveBudget.trim() !== '' &&
    budgetCents < prizeCents * awardCount;
  const create = useMutation({
    mutationFn: async (request: SpecialRewardRequest) => {
      if (!reallocationCampaign)
        return createSpecialReward(request);
      if (
        request.rewardType === 'signup' ||
        !sourceReview.data
      )
        throw new Error(
          'Reallocation review is unavailable',
        );
      return reallocateSpecialReward(
        reallocationCampaign.id,
        {
          requestId: request.requestId,
          expectedTermsHash: reallocationCampaign.termsHash,
          rewardType: request.rewardType,
          prize: request.prize,
          maxAwards: request.maxAwards,
          audience: request.audience,
          userIds: request.userIds,
          importReviewId: request.importReviewId,
          importSnapshotHash: request.importSnapshotHash,
          importRowIds: request.importRowIds,
        },
      );
    },
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Campaign review failed',
        description: rewardError(error),
      }),
    onSuccess: (value) => {
      onCreated(value.id);
      onNotice({
        tone: 'info',
        title: reallocationCampaign
          ? 'Reallocation ready for review'
          : 'Campaign ready for review',
        description: reallocationCampaign
          ? 'No credit has moved. Review the untouched awards and new recipients, then complete verification and any required approval.'
          : 'Campaign details saved. No credit has been issued; complete verification and any required approval to publish.',
      });
    },
  });
  const save = useMutation({
    mutationFn: () =>
      saveCreationDraft(
        'reward',
        draftId,
        name,
        {
          name,
          kind,
          selectedRiders,
          prize,
          budget,
          awards,
          start,
          end,
          ranges,
          importSelection,
        },
        draft?.revision ?? 0,
      ),
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Draft could not be saved',
        description: rewardError(error),
      }),
    onSuccess: (value) => {
      setDraft(value);
      onNotice({
        tone: 'info',
        title: 'Draft saved',
        description:
          'Draft saved and shared with super administrators. No credit has been issued.',
      });
      void cache.invalidateQueries({
        queryKey: ['adminCreationDrafts'],
      });
    },
  });
  const edited = () => {
    onNotice(null);
    setDateError('');
    setRequestId(createRequestId());
    create.reset();
  };

  const dateField = (
    label: string,
    value: string,
    setter: (value: string) => void,
  ) => (
    <SplitDateTimeField
      label={label}
      dateId={`special-reward-${label.startsWith('Starts') ? 'start' : 'end'}-date`}
      timeId={`special-reward-${label.startsWith('Starts') ? 'start' : 'end'}-time`}
      dateValue={value.split('T')[0] ?? ''}
      timeValue={value.split('T')[1] ?? ''}
      onDateChange={(date) => {
        setter(`${date}T${value.split('T')[1] || '00:00'}`);
        edited();
      }}
      onTimeChange={(time) => {
        setter(`${value.split('T')[0] || ''}T${time}`);
        edited();
      }}
      helperText="Your local time; saved with a UTC offset."
      dateInputProps={{
        required: true,
        readOnly: !!reallocationCampaign,
      }}
      timeInputProps={{
        required: true,
        'aria-label': `${label} time`,
        readOnly: !!reallocationCampaign,
      }}
    />
  );
  return (
    <AdminSidePanel
      labelledBy="special-reward-create-title"
      onClose={onClose}
      closeDisabled={
        create.isPending || save.isPending || matching
      }
      size="lg"
    >
      <header className="flex items-center justify-between border-b border-border p-4">
        <h2
          id="special-reward-create-title"
          className="text-base font-semibold"
        >
          {reallocationCampaign
            ? 'Reallocate unused rewards'
            : 'Create Special Reward'}
        </h2>
        <button
          type="button"
          className="btn-secondary"
          disabled={create.isPending || save.isPending}
          onClick={onClose}
        >
          Close
        </button>
      </header>
      <form
        className="space-y-4 p-4"
        onInvalidCapture={(event) => {
          const field = event.target;
          if (
            field instanceof HTMLInputElement ||
            field instanceof HTMLSelectElement ||
            field instanceof HTMLTextAreaElement
          ) {
            onNotice({
              tone: 'error',
              title: 'Check reward details',
              description: field.validationMessage,
            });
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const rejectReview = (description: string) => {
            setDateError(description);
            onNotice({
              tone: 'error',
              title: 'Campaign cannot be reviewed',
              description,
            });
          };
          if (kind === 'upload' && !importSelection) {
            rejectReview(
              'Please upload a spreadsheet and match at least one rider.',
            );
            return;
          }
          if (
            kind === 'targeted' &&
            selectedRiders.length === 0
          ) {
            rejectReview('Select at least one rider.');
            return;
          }
          if (sourceUnavailable) return;
          if (budgetTooLow) {
            onNotice({
              tone: 'error',
              title: reallocationCampaign
                ? 'Insufficient untouched credit'
                : 'Campaign budget is too low',
              description: `The budget must cover all ${awardCount.toLocaleString()} awards: ${formatMoney(requiredBudget)}.`,
            });
            return;
          }
          const audience: WalletAudienceFilter = {
            balanceBasis: 'total',
          };
          for (const [
            ,
            min,
            max,
          ] of walletAudienceRangeFields) {
            if (ranges[min]?.trim())
              audience[min] = Number(ranges[min]);
            if (ranges[max]?.trim())
              audience[max] = Number(ranges[max]);
          }
          if (ranges.minEstimates?.trim())
            audience.minEstimates = Number(
              ranges.minEstimates,
            );
          if (ranges.maxEstimates?.trim())
            audience.maxEstimates = Number(
              ranges.maxEstimates,
            );
          if (ranges.minAppVersion?.trim())
            audience.minAppVersion =
              ranges.minAppVersion.trim();
          if (ranges.maxAppVersion?.trim())
            audience.maxAppVersion =
              ranges.maxAppVersion.trim();
          const from = new Date(start);
          const to = new Date(end);
          if (
            !Number.isFinite(from.getTime()) ||
            !Number.isFinite(to.getTime()) ||
            from >= to
          ) {
            rejectReview(
              'Enter a valid start and end, with the end after the start.',
            );
            return;
          }
          if (to.getTime() <= Date.now()) {
            rejectReview(
              'The end date is in the past. Choose a future end date.',
            );
            return;
          }
          if (
            !reallocationCampaign &&
            from.getTime() < Date.now() - 5 * 60 * 1000
          ) {
            rejectReview(
              'The start time is more than five minutes in the past. Set “Starts at” to the current time or a future time, then review again.',
            );
            return;
          }
          setDateError('');
          const request: SpecialRewardRequest = {
            requestId,
            creationDraftId: draft?.id,
            draftRevision: draft?.revision,
            name,
            rewardType: kind,
            prize: Number(prize),
            budget: Number(effectiveBudget),
            maxAwards: awardCount,
            startsAt: from.toISOString(),
            endsAt: to.toISOString(),
            audience:
              kind === 'upload' || kind === 'targeted'
                ? undefined
                : audience,
            userIds:
              kind === 'targeted'
                ? selectedRiders.map((r) => r.userId)
                : undefined,
            ...(kind === 'upload' && importSelection
              ? {
                  importReviewId:
                    importSelection.importReviewId,
                  importSnapshotHash:
                    importSelection.importSnapshotHash,
                  importRowIds:
                    importSelection.importRowIds,
                }
              : {}),
          };
          create.mutate(request);
        }}
      >
        <fieldset
          disabled={
            create.isPending || save.isPending || matching
          }
          className="space-y-2"
        >
          <ClickableSelectorTab
            items={[
              ...(!reallocationCampaign
                ? [
                    {
                      value: 'signup',
                      label: 'New-signup reward',
                    },
                  ]
                : []),
              { value: 'raffle', label: 'Random raffle' },
              {
                value: 'targeted',
                label: 'Selected riders',
              },
              {
                value: 'upload',
                label: 'Uploaded list (CSV / XLSX)',
              },
            ]}
            activeValue={kind}
            onChange={(value) => {
              setKind(
                value as
                  | 'signup'
                  | 'raffle'
                  | 'upload'
                  | 'targeted',
              );
              setSelectedRiders([]);
              setImportSelection(undefined);
              edited();
            }}
            ariaLabel="Special reward type"
          />
          {reallocationCampaign && (
            <div className="space-y-2 text-xs text-muted-foreground">
              <p>
                Reallocate within{' '}
                {reallocationCampaign.name}. Only wholly
                untouched, credited awards can be reclaimed.
                Partially used awards, refunded spend, ride
                reservations and unclaimed awards are
                excluded. Previous recipients can receive a
                new award.
              </p>
              <p>
                All awards listed in the review will be
                reclaimed after verification and approval.
                Any amount not assigned to new recipients
                returns to this campaign’s unallocated
                budget. The fixed prize and campaign dates
                stay unchanged.
              </p>
              {sourceReview.isFetching ? (
                <p role="status">
                  Checking untouched awards…
                </p>
              ) : sourceReview.isError ? (
                <>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      void sourceReview.refetch()
                    }
                  >
                    Retry
                  </button>
                </>
              ) : (
                <p role="status">
                  {sourceReview.data?.sources.length ?? 0}{' '}
                  untouched awards ·{' '}
                  {formatMoney(
                    sourceReview.data?.reclaimedAmount ?? 0,
                  )}{' '}
                  available to reallocate.
                </p>
              )}
            </div>
          )}
          <TextInputField
            id="special-reward-name"
            label="Campaign name"
            readOnly={!!reallocationCampaign}
            value={name}
            required
            minLength={3}
            maxLength={120}
            onChange={(value) => {
              setName(value);
              edited();
            }}
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <TextInputField
              id="special-reward-prize"
              label="Fixed prize per rider (MWK)"
              readOnly={!!reallocationCampaign}
              type="number"
              min="500"
              step="0.01"
              required
              value={prize}
              onChange={(value) => {
                setPrize(value);
                if (kind === 'targeted')
                  setBudget(
                    String(
                      selectedRiders.length *
                        (Number(value) || 0),
                    ),
                  );
                if (kind === 'upload' && importSelection) {
                  setBudget(
                    String(
                      importSelection.recipientCount *
                        (Number(value) || 0),
                    ),
                  );
                }
                edited();
              }}
            />
            <TextInputField
              id="special-reward-awards"
              label={
                kind === 'raffle'
                  ? 'Number of winners'
                  : kind === 'upload' || kind === 'targeted'
                    ? 'Selected award recipients'
                    : 'Maximum signup awards'
              }
              type="number"
              min="1"
              step="1"
              required
              readOnly={
                kind === 'targeted' || kind === 'upload'
              }
              value={
                kind === 'targeted'
                  ? String(selectedRiders.length)
                  : kind === 'upload'
                    ? String(
                        importSelection?.recipientCount ??
                          0,
                      )
                    : awards
              }
              onChange={(value) => {
                setAwards(value);
                edited();
              }}
            />
            <TextInputField
              id="special-reward-budget"
              label={
                reallocationCampaign
                  ? 'Untouched credit available (MWK)'
                  : 'Total campaign budget (MWK)'
              }
              readOnly={!!reallocationCampaign}
              type="number"
              min="500"
              step="0.01"
              required
              value={effectiveBudget}
              onChange={(value) => {
                setBudget(value);
                edited();
              }}
            />
          </div>
          {hasAwardTotal && (
            <p className="text-xs text-muted-foreground">
              {awardCount.toLocaleString()} awards ×{' '}
              {formatMoney(Number(prize))} per rider
              requires {formatMoney(requiredBudget)}. The
              award count is the number of riders, not an
              amount of money.
            </p>
          )}
          {budgetTooLow && (
            <p
              role="alert"
              className="text-xs text-destructive"
            >
              {reallocationCampaign
                ? 'Reduce the award count. Untouched credit covers '
                : `Increase the budget to at least ${formatMoney(requiredBudget)} or reduce the award count. Your current budget covers `}
              {Math.max(
                0,
                Math.floor(budgetCents / prizeCents),
              ).toLocaleString()}{' '}
              awards at {formatMoney(Number(prize))} each.
            </p>
          )}
          {dateField('Starts at', start, setStart)}
          {dateField('Ends at', end, setEnd)}
          {dateError && (
            <p className="text-xs text-destructive">
              {dateError}
            </p>
          )}

          {kind === 'targeted' ? (
            <WalletRecipientSelector
              value={selectedRiders}
              onChange={(value) => {
                setSelectedRiders(value);
                setBudget(
                  String(value.length * Number(prize)),
                );
                edited();
              }}
            />
          ) : kind === 'upload' ? (
            <>
              <RiderImportPreview
                onBusyChange={setMatching}
                onChange={(value) => {
                  setImportSelection(value);
                  setBudget(
                    String(
                      (value?.recipientCount ?? 0) *
                        Number(prize),
                    ),
                  );
                  edited();
                }}
              />
              {importSelection && (
                <p className="text-xs text-muted-foreground">
                  {importSelection.recipientCount -
                    importSelection.preparedCount}{' '}
                  riders eligible for immediate credit;{' '}
                  {importSelection.preparedCount} awards
                  await verified claim before the campaign
                  ends.
                </p>
              )}
            </>
          ) : (
            <section className="space-y-3">
              <h3
                className={`${SUBTITLE_STYLE_3} flex items-center gap-2`}
              >
                Eligible rider segment
                <FieldHelpButton
                  title="Eligible rider segment"
                  description="All ranges combine. Blank bounds have no limit. Balance includes all wallet funds and reservations. Spend uses completed-ride effective fares; rating includes the default rating. Estimates count organic rider estimates; app version uses the latest rider-app session and numeric version order. Riders without a recorded app version are excluded when version bounds are set."
                />
              </h3>
              <WalletAudienceRanges
                value={ranges}
                onChange={(value) => {
                  setRanges(value);
                  edited();
                }}
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <fieldset className="rounded-[12px] border border-muted bg-muted px-4 pt-2 pb-4">
                  <legend className={SUBTITLE_STYLE_3}>
                    Rider estimates
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        'minEstimates',
                        'maxEstimates',
                      ] as const
                    ).map((key, index) => (
                      <TextInputField
                        key={key}
                        type="number"
                        min="0"
                        step="1"
                        label={
                          index === 0
                            ? 'Minimum'
                            : 'Maximum'
                        }
                        placeholder={
                          index === 0
                            ? 'No minimum'
                            : 'No maximum'
                        }
                        value={ranges[key] ?? ''}
                        onChange={(next) => {
                          setRanges({
                            ...ranges,
                            [key]: next,
                          });
                          edited();
                        }}
                      />
                    ))}
                  </div>
                </fieldset>
                <fieldset className="rounded-[12px] border border-muted bg-muted px-4 pt-2 pb-4">
                  <legend className={SUBTITLE_STYLE_3}>
                    Rider app version
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        'minAppVersion',
                        'maxAppVersion',
                      ] as const
                    ).map((key, index) => (
                      <TextInputField
                        key={key}
                        type="text"
                        pattern="[vV]?[0-9]+(\.[0-9]+){1,3}(\+[0-9]+)?"
                        label={
                          index === 0
                            ? 'Minimum'
                            : 'Maximum'
                        }
                        placeholder={
                          index === 0
                            ? 'No minimum'
                            : 'No maximum'
                        }
                        value={ranges[key] ?? ''}
                        onChange={(next) => {
                          setRanges({
                            ...ranges,
                            [key]: next,
                          });
                          edited();
                        }}
                      />
                    ))}
                  </div>
                </fieldset>
              </div>
            </section>
          )}

          <p className="text-xs text-muted-foreground">
            {kind === 'signup'
              ? 'Only new, verified rider identities registered after activation qualify. Recovery checks missed signups automatically; existing profiles and repeat logins do not receive another award.'
              : kind === 'targeted'
                ? 'Awards every selected eligible rider once. The reviewed recipient list is immutable.'
                : kind === 'upload'
                  ? 'Allocates ride credit to the matched riders from your uploaded list. Reviewing and freezing the allocation stages their awards for OTP verification.'
                  : 'Randomness selects the winners only. The server freezes eligible candidates and winners when you review the draw; retries keep those winners.'}{' '}
            Every award is non-withdrawable,
            non-transferable ride credit. Notifications use
            available rider channels; prepared profiles must
            complete verified setup before credit is issued.
          </p>
          <div className="flex flex-wrap gap-2">
            {!reallocationCampaign && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => save.mutate()}
              >
                {save.isPending ? 'Saving…' : 'Save draft'}
              </button>
            )}
            <button
              type="submit"
              className="btn-primary"
              disabled={budgetTooLow || sourceUnavailable}
            >
              {create.isPending
                ? 'Saving review…'
                : reallocationCampaign
                  ? 'Review reallocation'
                  : 'Review campaign for publication'}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            {reallocationCampaign
              ? 'Reviewing does not move credit. Reallocation requires admin OTP verification and any required approval; changed awards require a new review.'
              : 'Saving does not issue credit. Signup activation or raffle issuance requires admin OTP verification and any required approval.'}
          </p>
        </fieldset>
      </form>
    </AdminSidePanel>
  );
}

function AdditionalRewardRiders({
  campaign,
  onNotice,
  initialBudget,
  onClose,
  onReviewed,
}: {
  campaign: SpecialRewardCampaign;
  onNotice: (message: ActionSnackbarMessage | null) => void;
  initialBudget: number;
  onClose: () => void;
  onReviewed: (
    campaign: SpecialRewardCampaign,
    batchId: string,
  ) => void;
}) {
  const dialog = useAdminDialog();
  const [mode, setMode] = useState<'selected' | 'upload'>(
    'selected',
  );
  const [riders, setRiders] = useState<
    WalletAudienceMember[]
  >([]);
  const [importSelection, setImportSelection] =
    useState<RiderImportSelection>();
  const [matching, setMatching] = useState(false);
  const [requestId, setRequestId] =
    useState(createRequestId);
  const [budget, setBudget] = useState(
    String(initialBudget),
  );
  const count =
    mode === 'selected'
      ? riders.length
      : (importSelection?.recipientCount ?? 0);
  const requiredBudget =
    (campaign.maxAwards + count) * campaign.prize;
  const review = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Could not review additional riders',
        description: rewardError(error),
      }),
    mutationFn: () =>
      addSpecialRewardRiders(campaign.id, {
        requestId,
        expectedTermsHash: campaign.termsHash,
        budget: Number(budget),
        ...(mode === 'selected'
          ? { userIds: riders.map((r) => r.userId) }
          : {
              importReviewId:
                importSelection?.importReviewId,
              importSnapshotHash:
                importSelection?.importSnapshotHash,
              importRowIds: importSelection?.importRowIds,
            }),
      }),
    onSuccess: (value) =>
      onReviewed(value.campaign, value.allocation.id),
  });
  const edited = (nextCount: number) => {
    setRequestId(createRequestId());
    review.reset();
    setBudget((current) =>
      String(
        Math.max(
          Number(current) || 0,
          (campaign.maxAwards + nextCount) * campaign.prize,
        ),
      ),
    );
  };
  const close = async () => {
    if (review.isPending || matching) return;
    if (
      count > 0 &&
      !(await dialog.confirm(
        'Discard the additional rider selection?',
        {
          confirmLabel: 'Discard selection',
        },
      ))
    )
      return;
    onClose();
  };
  return (
    <AdminSidePanel
      labelledBy="additional-reward-riders-title"
      size="lg"
      closeDisabled={review.isPending || matching}
      onClose={() => void close()}
    >
      <div className="relative w-full overflow-y-auto bg-white p-4 min-h-full">
        <div className="flex items-center justify-between mb-4">
          <h3
            id="additional-reward-riders-title"
            className="text-base font-semibold text-foreground"
          >
            Add more riders
          </h3>
          <button
            type="button"
            className="btn-secondary"
            disabled={review.isPending || matching}
            onClick={() => void close()}
          >
            Close
          </button>
        </div>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              count > 0 &&
              Number(budget) >= requiredBudget &&
              !review.isPending &&
              !matching
            )
              review.mutate();
          }}
        >
          <fieldset
            className="space-y-4"
            disabled={review.isPending || matching}
          >
            <p className="text-xs text-muted-foreground">
              Add new awardees to {campaign.name} at{' '}
              {formatMoney(campaign.prize)} per rider.
              Existing awards stay unchanged. Riders already
              awarded by this reward cannot be selected
              again.
            </p>
            <ClickableSelectorTab
              items={[
                {
                  value: 'selected',
                  label: 'Select riders',
                },
                {
                  value: 'upload',
                  label: 'Upload list (CSV / XLSX)',
                },
              ]}
              activeValue={mode}
              ariaLabel="Additional reward recipients"
              onChange={(value) => {
                setMode(value as 'selected' | 'upload');
                setRiders([]);
                setImportSelection(undefined);
                edited(0);
              }}
            />
          </fieldset>
          {mode === 'selected' ? (
            <WalletRecipientSelector
              value={riders}
              disabled={review.isPending}
              onChange={(value) => {
                setRiders(value);
                edited(value.length);
              }}
            />
          ) : (
            <fieldset disabled={review.isPending}>
              <RiderImportPreview
                onBusyChange={setMatching}
                onChange={(value) => {
                  setImportSelection(value);
                  edited(value?.recipientCount ?? 0);
                }}
              />
            </fieldset>
          )}
          <fieldset
            className="space-y-4"
            disabled={review.isPending || matching}
          >
            <p className="text-xs">
              {count} new riders ·{' '}
              {campaign.maxAwards + count} total awards ·{' '}
              {formatMoney(count * campaign.prize)}{' '}
              additional credit
            </p>
            <TextInputField
              id="additional-reward-budget"
              label="Updated campaign budget (MWK)"
              type="number"
              min={requiredBudget}
              step="0.01"
              required
              value={budget}
              onChange={(value) => {
                setBudget(value);
                setRequestId(createRequestId());
                review.reset();
              }}
            />
            <p className="text-xs text-muted-foreground">
              Minimum budget: {formatMoney(requiredBudget)}.
              Reviewing reserves these awards; credit is
              issued only after OTP verification and any
              required approval. Prepared riders keep the
              reward’s current claim deadline.
            </p>
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void close()}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-green"
                disabled={
                  count === 0 ||
                  Number(budget) < requiredBudget ||
                  review.isPending ||
                  matching
                }
              >
                {review.isPending
                  ? 'Reviewing…'
                  : 'Review additional awards'}
              </button>
            </div>
          </fieldset>
        </form>
      </div>
    </AdminSidePanel>
  );
}

function CampaignEditor({
  campaign,
  onNotice,
  onClose,
  onSaved,
  onReviewAllocation,
}: {
  campaign: SpecialRewardCampaign;
  onNotice: (message: ActionSnackbarMessage | null) => void;
  onClose: () => void;
  onSaved: (campaign: SpecialRewardCampaign) => void;
  onReviewAllocation: (id: string) => void;
}) {
  const dialog = useAdminDialog();
  const initialStart = formatLocalDateTimeForInput(
    new Date(campaign.startsAt),
  );
  const initialEnd = formatLocalDateTimeForInput(
    new Date(campaign.endsAt),
  );
  const [name, setName] = useState(campaign.name);
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const [prize, setPrize] = useState(
    String(campaign.prize),
  );
  const [budget, setBudget] = useState(
    String(campaign.budget),
  );
  const [awards, setAwards] = useState(
    String(campaign.maxAwards),
  );
  const [dateError, setDateError] = useState('');
  const [budgetError, setBudgetError] = useState('');
  const [addingRiders, setAddingRiders] = useState(false);
  const canEditTerms = campaign.canEditTerms === true;
  const fixedRecipients = ['upload', 'targeted'].includes(
    campaign.rewardType,
  );
  const canAddRiders =
    !!campaign.drawBatchId &&
    campaign.status === 'draw_review' &&
    new Date(campaign.endsAt).getTime() > Date.now();
  const otherChanges =
    name !== campaign.name ||
    start !== initialStart ||
    end !== initialEnd ||
    prize !== String(campaign.prize) ||
    awards !== String(campaign.maxAwards);
  const dirty =
    name !== campaign.name ||
    start !== initialStart ||
    end !== initialEnd ||
    prize !== String(campaign.prize) ||
    budget !== String(campaign.budget) ||
    awards !== String(campaign.maxAwards);
  const save = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Could not save reward',
        description: rewardError(error),
      }),
    mutationFn: () =>
      updateSpecialReward(campaign.id, {
        expectedTermsHash: campaign.termsHash,
        name: name.trim(),
        budget: Number(budget),
        endsAt:
          end === initialEnd
            ? campaign.endsAt
            : new Date(end).toISOString(),
        ...(canEditTerms
          ? {
              startsAt:
                start === initialStart
                  ? campaign.startsAt
                  : new Date(start).toISOString(),
              prize: Number(prize),
              maxAwards: Number(awards),
            }
          : {}),
      }),
    onSuccess: onSaved,
  });
  const close = async () => {
    if (save.isPending) return;
    if (
      dirty &&
      !(await dialog.confirm(
        'Discard your unsaved reward changes?',
        {
          title: 'Unsaved reward changes',
          confirmLabel: 'Discard changes',
        },
      ))
    )
      return;
    onClose();
  };
  const dates = (
    label: string,
    value: string,
    setter: (value: string) => void,
    disabled = false,
  ) => (
    <SplitDateTimeField
      label={label}
      dateId={`edit-reward-${label === 'Starts at' ? 'start' : 'end'}-date`}
      timeId={`edit-reward-${label === 'Starts at' ? 'start' : 'end'}-time`}
      dateValue={value.split('T')[0] ?? ''}
      timeValue={value.split('T')[1] ?? ''}
      onDateChange={(date) => {
        setter(`${date}T${value.split('T')[1] || '00:00'}`);
        setDateError('');
      }}
      onTimeChange={(time) => {
        setter(`${value.split('T')[0] || ''}T${time}`);
        setDateError('');
      }}
      helperText="Your local time; saved with a UTC offset."
      dateInputProps={{ required: true, disabled }}
      timeInputProps={{
        required: true,
        disabled,
        'aria-label': `${label} time`,
      }}
    />
  );
  if (addingRiders)
    return (
      <AdditionalRewardRiders
        onNotice={onNotice}
        campaign={campaign}
        initialBudget={Math.max(
          Number(budget) || 0,
          campaign.budget,
        )}
        onClose={() => setAddingRiders(false)}
        onReviewed={(updated, batchId) => {
          onSaved(updated);
          onReviewAllocation(batchId);
        }}
      />
    );
  return (
    <AdminSidePanel
      labelledBy="special-reward-edit-title"
      onClose={() => void close()}
      closeDisabled={save.isPending}
      size="md"
    >
      <div className="relative w-full overflow-y-auto bg-white p-4 min-h-full">
        <div className="flex items-center justify-between mb-4 -mx-4 px-4 pb-4 border-b border-border">
          <h3
            id="special-reward-edit-title"
            className="text-base font-semibold text-foreground"
          >
            Edit reward
          </h3>
          <button
            type="button"
            className="btn-secondary"
            disabled={save.isPending}
            onClick={() => void close()}
          >
            Close
          </button>
        </div>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (save.isPending) return;
            const from = new Date(
              start === initialStart
                ? campaign.startsAt
                : start,
            );
            const to = new Date(
              end === initialEnd ? campaign.endsAt : end,
            );
            if (
              !Number.isFinite(from.getTime()) ||
              !Number.isFinite(to.getTime()) ||
              from >= to ||
              (end !== initialEnd && to <= new Date()) ||
              (start !== initialStart &&
                from.getTime() < Date.now() - 300000)
            ) {
              setDateError(
                'Choose an end after the start. Changed dates must be current or future.',
              );
              return;
            }
            if (
              Number(budget) <
              Number(prize) * Number(awards)
            ) {
              setBudgetError(
                'The budget must cover the prize for every award.',
              );
              return;
            }
            setDateError('');
            setBudgetError('');
            save.mutate();
          }}
        >
          <fieldset
            disabled={save.isPending}
            className="space-y-4"
          >
            <TextInputField
              id="edit-reward-name"
              label="Campaign name"
              value={name}
              onChange={setName}
              required
              minLength={3}
              maxLength={120}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextInputField
                id="edit-reward-prize"
                label="Prize per rider (MWK)"
                type="number"
                min="500"
                step="0.01"
                required
                value={prize}
                onChange={setPrize}
                disabled={!canEditTerms}
              />
              <TextInputField
                id="edit-reward-budget"
                label="Budget (MWK)"
                type="number"
                min="500"
                step="0.01"
                required
                value={budget}
                onChange={(value) => {
                  setBudget(value);
                  setBudgetError('');
                }}
              />
            </div>
            {budgetError && (
              <p
                role="alert"
                className="text-xs text-destructive"
              >
                {budgetError}
              </p>
            )}
            <TextInputField
              id="edit-reward-awards"
              label="Award count"
              type="number"
              min="1"
              step="1"
              required
              value={awards}
              onChange={setAwards}
              disabled={!canEditTerms || fixedRecipients}
            />
            <button
              type="button"
              className="btn-green"
              disabled={
                !canAddRiders ||
                otherChanges ||
                save.isPending
              }
              onClick={() => setAddingRiders(true)}
            >
              Add more riders
            </button>
            {otherChanges && (
              <p className="text-xs text-muted-foreground">
                Save changes to the name, dates or prize
                before adding riders.
              </p>
            )}
            {!canAddRiders && (
              <p className="text-xs text-muted-foreground">
                Additional riders can be added to a
                published, unexpired list reward or raffle.
                Resume paused rewards first.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {canEditTerms
                ? fixedRecipients
                  ? 'The award count matches the saved recipient list.'
                  : 'Financial details can be changed until allocation or authorization.'
                : 'You can change the budget or add more riders. Existing prizes and the start date stay unchanged; adding riders updates the award count.'}
            </p>
            {dates(
              'Starts at',
              start,
              setStart,
              !canEditTerms,
            )}
            {dates('Ends at', end, setEnd)}
            {dateError && (
              <p
                role="alert"
                className="text-xs text-destructive"
              >
                {dateError}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              The end date controls further issuance. Issued
              credit and existing claim-link deadlines stay
              unchanged. Editing does not resume paused
              allocations or restore expired claims or
              removed credit.
            </p>
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void close()}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-green"
                disabled={!dirty || save.isPending}
              >
                {save.isPending
                  ? 'Saving…'
                  : 'Save changes'}
              </button>
            </div>
          </fieldset>
        </form>
      </div>
    </AdminSidePanel>
  );
}

function CampaignReview({
  campaign,
  initiallyEditing = false,
  inline = false,
  onNotice,
  onClose,
  onChanged,
  onDraw,
}: {
  campaign: SpecialRewardCampaign;
  initiallyEditing?: boolean;
  inline?: boolean;
  onNotice: (message: ActionSnackbarMessage | null) => void;
  onClose: () => void;
  onChanged: () => void;
  onDraw: (id: string) => void;
}) {
  const titleId = useId();
  const latestAllocationId =
    campaign.additionalAllocationIds?.[
      campaign.additionalAllocationIds.length - 1
    ] ?? campaign.drawBatchId;
  const allocationIds = Array.from(
    new Set([
      ...(campaign.drawBatchId
        ? [campaign.drawBatchId]
        : []),
      ...(campaign.additionalAllocationIds ?? []),
    ]),
  );
  const allocationStates = useQueries({
    queries: allocationIds.map((id) => ({
      queryKey: ['adminWallets', 'allocation', id],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        getWalletAllocation(id, signal),
      refetchInterval: 5000,
    })),
  });
  const latestAllocation = useQuery({
    queryKey: [
      'adminWallets',
      'allocation',
      latestAllocationId,
    ],
    queryFn: ({ signal }) =>
      getWalletAllocation(latestAllocationId!, signal),
    enabled: !!latestAllocationId,
    refetchInterval: 5000,
  });
  const secondApproval = useQuery({
    queryKey: [
      'systemConfig',
      'SpecialRewards:RequireSecondApproval',
    ],
    queryFn: () =>
      getSystemConfiguration(
        'SpecialRewards:RequireSecondApproval',
      ),
    refetchInterval: 5000,
  });
  const secondApprovalEnabled =
    (
      secondApproval.data?.effectiveValue ??
      (secondApproval.data?.isActive
        ? secondApproval.data.value
        : 'false')
    )
      ?.trim()
      .toLowerCase() === 'true';
  useQueryErrorNotice(
    latestAllocation.error,
    'Could not load allocation',
    rewardError,
    onNotice,
  );
  useQueryErrorNotice(
    allocationStates.find(
      (query, index) =>
        allocationIds[index] !== latestAllocationId &&
        query.error,
    )?.error,
    'Could not load allocation history',
    rewardError,
    onNotice,
  );
  useQueryErrorNotice(
    secondApproval.error,
    'Could not load approval setting',
    rewardError,
    onNotice,
  );
  const [reviewingRecipients, setReviewingRecipients] =
    useState(false);
  const [reallocating, setReallocating] =
    useState<SpecialRewardCampaign>();
  const { user } = useAuth();
  const canManage = hasAdminTier(user, 'super_admin');
  const cache = useQueryClient();
  const [editing, setEditing] = useState<
    SpecialRewardCampaign | undefined
  >(() =>
    initiallyEditing &&
    canManage &&
    campaign.status !== 'stopped'
      ? campaign
      : undefined,
  );
  const owner = user?.id === campaign.actorId;
  const [otp, setOtp] = useState<WalletAllocationOtp>();
  const [digits, setDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill(''),
  );
  const [confirmAction, setConfirmAction] = useState<
    'pause' | 'stop' | null
  >(null);
  const send = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Reward action failed',
        description: rewardError(error),
      }),
    mutationFn: () => requestSpecialRewardOtp(campaign.id),
    onSuccess: (value) => {
      setOtp(value);
      setDigits(Array(OTP_LENGTH).fill(''));
    },
  });
  const activate = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Reward action failed',
        description: rewardError(error),
      }),
    mutationFn: () => {
      if (!otp) throw new Error('OTP required');
      return activateSpecialReward(
        campaign.id,
        otp.otpId,
        digits.join(''),
        campaign.termsHash,
      );
    },
    onSuccess: onChanged,
  });
  const approveAllocation = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Reward action failed',
        description: rewardError(error),
      }),
    mutationFn: () =>
      approveWalletAllocation(latestAllocationId!),
    onSuccess: (value) => {
      cache.setQueryData(
        ['adminWallets', 'allocation', value.id],
        value,
      );
      onChanged();
    },
  });
  const approve = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Reward action failed',
        description: rewardError(error),
      }),
    mutationFn: () => approveSpecialReward(campaign.id),
    onSuccess: onChanged,
  });
  const pause = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Reward action failed',
        description: rewardError(error),
      }),
    mutationFn: () => pauseSpecialReward(campaign.id),
    onSuccess: () => {
      setConfirmAction(null);
      onChanged();
    },
  });
  const resume = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Reward action failed',
        description: rewardError(error),
      }),
    mutationFn: () => resumeSpecialReward(campaign.id),
    onSuccess: onChanged,
  });
  const stop = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Reward action failed',
        description: rewardError(error),
      }),
    mutationFn: () => stopSpecialReward(campaign.id),
    onSuccess: () => {
      setConfirmAction(null);
      onChanged();
    },
  });
  const draw = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Reward action failed',
        description: rewardError(error),
      }),
    mutationFn: () => drawSpecialReward(campaign.id),
    onSuccess: (value) => {
      onChanged();
      onDraw(value.id);
    },
  });
  const takeOver = useMutation({
    onMutate: () => onNotice(null),
    onError: (error) =>
      onNotice({
        tone: 'error',
        title: 'Reward action failed',
        description: rewardError(error),
      }),
    mutationFn: () =>
      continueSpecialReward(
        campaign.id,
        campaign.actorId,
        campaign.termsHash,
      ),
    onSuccess: () => {
      setOtp(undefined);
      setDigits(Array(OTP_LENGTH).fill(''));
      onChanged();
    },
  });
  const busy =
    takeOver.isPending ||
    send.isPending ||
    activate.isPending ||
    approve.isPending ||
    approveAllocation.isPending ||
    pause.isPending ||
    resume.isPending ||
    stop.isPending ||
    draw.isPending;
  const expired =
    new Date(campaign.endsAt).getTime() <= Date.now();

  const rewardActions = (
    <RowActionsMenu
      triggerLabel="Reward actions"
      ariaLabel="Reward actions"
      triggerClassName="btn-secondary inline-flex items-center gap-2"
      items={[
        {
          label: 'Edit reward',
          disabled: busy,
          onSelect: () => setEditing(campaign),
        },
        ...(!expired &&
        ['active', 'draw_review'].includes(campaign.status)
          ? [
              {
                label: 'Reallocate unused rewards',
                disabled: busy,
                onSelect: () => setReallocating(campaign),
              },
            ]
          : []),
        ...(campaign.status === 'paused'
          ? campaign.canResume
            ? [
                {
                  label: 'Resume reward',
                  disabled: busy,
                  onSelect: () => resume.mutate(),
                },
              ]
            : []
          : [
              {
                label: 'Pause reward',
                disabled: busy,
                onSelect: () => setConfirmAction('pause'),
              },
            ]),
        {
          label: 'Stop reward',
          tone: 'danger',
          disabled: busy,
          onSelect: () => setConfirmAction('stop'),
        },
      ]}
    />
  );

  if (reallocating)
    return (
      <CampaignForm
        reallocationCampaign={reallocating}
        onNotice={onNotice}
        onClose={() => setReallocating(undefined)}
        onCreated={(id) => {
          setReallocating(undefined);
          onChanged();
          onDraw(id);
        }}
      />
    );
  if (editing)
    return (
      <CampaignEditor
        onNotice={onNotice}
        campaign={editing}
        onReviewAllocation={onDraw}
        onClose={() => setEditing(undefined)}
        onSaved={(updated) => {
          cache.setQueryData<SpecialRewardCampaign[]>(
            ['adminSpecialRewards'],
            (items) =>
              items?.map((item) =>
                item.id === updated.id ? updated : item,
              ),
          );
          setEditing(undefined);
          setOtp(undefined);
          setDigits(Array(OTP_LENGTH).fill(''));
          onChanged();
        }}
      />
    );
  const content = (
    <div
      className={
        inline
          ? 'space-y-5 bg-background/80 p-4 text-foreground'
          : 'relative w-full overflow-y-auto bg-white p-4 min-h-full'
      }
      onClick={(event) => event.stopPropagation()}
    >
      {!inline && (
        <div className="flex items-center gap-2 border-b border-border -mx-4 px-4 pt-0 pb-4">
          <h3
            id={titleId}
            className={SUBTITLE_STYLE_2}
          >
            Reward Details
          </h3>
        </div>
      )}
      <div className="space-y-2">
        {!inline && (
          <div className="my-2">
            <div className="flex items-center gap-2">
              <span className="text-3xl">🎉</span>
              <div>
                <h4 className={SUBTITLE_STYLE_4_SUPER}>
                  {campaign.name}
                </h4>
                <span className="text-xs text-muted-foreground">
                  {campaign.rewardType === 'upload'
                    ? 'Uploaded list reward'
                    : campaign.rewardType === 'targeted'
                      ? 'Selected riders reward'
                      : campaign.rewardType === 'signup'
                        ? 'New-signup reward'
                        : 'Random raffle'}
                </span>
              </div>
              <span
                className={`badge ${rewardBadge(campaign)} ml-auto`}
              >
                {formatStatus(rewardStatus(campaign))}
              </span>
            </div>
            <div className="my-4 flex flex-wrap items-center gap-2 border-b border-border -mx-4 px-4 pb-4">
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => setReviewingRecipients(true)}
              >
                View reward recipients
              </button>
              {!!allocationIds.length && (
                <RowActionsMenu
                  triggerLabel="Allocations"
                  ariaLabel="Review reward allocations"
                  triggerClassName="btn-secondary inline-flex items-center gap-2"
                  items={allocationIds.map((id, index) => ({
                    label: `Allocation ${index + 1}${allocationStates[index]?.data?.status === 'revoked' ? ' · Revoked' : ''}`,
                    disabled:
                      busy ||
                      allocationStates[index]?.isPending ||
                      allocationStates[index]?.isError ||
                      allocationStates[index]?.data
                        ?.status === 'revoked',
                    onSelect: () => onDraw(id),
                  }))}
                />
              )}
              {inline &&
                canManage &&
                campaign.status !== 'stopped' &&
                !confirmAction &&
                rewardActions}
              <FieldHelpButton
                title="Reward credit"
                description="Fixed, non-withdrawable ride credit. Inbox, push and SMS/email delivery are tracked separately."
              />
            </div>
            {reviewingRecipients && (
              <RewardRecipientsPanel
                campaign={campaign}
                onClose={() => {
                  setReviewingRecipients(false);
                  onChanged();
                }}
              />
            )}
          </div>
        )}

        <div className={GRID_STYLE_PROMOS_NO_BORDER}>
          {[
            [
              'Prize Per Rider',
              formatMoney(campaign.prize),
            ],
            [
              'Original Budget',
              formatMoney(campaign.budget),
            ],
            [
              'Allocated',
              formatMoney(campaign.reservedAmount),
            ],
            [
              'Unallocated Budget',
              formatMoney(
                campaign.status === 'stopped'
                  ? 0
                  : Math.max(
                      0,
                      campaign.budget -
                        campaign.reservedAmount,
                    ),
              ),
            ],
            [
              'Awards Reserved',
              `${campaign.reservedAwards} / ${campaign.maxAwards}`,
            ],
            [
              'Awards Credited (Lifetime)',
              String(campaign.creditedCount),
            ],
            [
              'Available Credit',
              formatMoney(campaign.availableCredit ?? 0),
            ],
            [
              'Frozen Credit',
              formatMoney(campaign.frozenCredit ?? 0),
            ],
            [
              'Removed Credit',
              formatMoney(campaign.removedCredit ?? 0),
            ],
            [
              'Held For Rides',
              formatMoney(campaign.rideReservedCredit ?? 0),
            ],
            [
              'Discount Impact',
              campaign.discountImpactMwk == null
                ? '—'
                : formatMoney(campaign.discountImpactMwk),
            ],
            [
              'Requires Approval',
              campaign.requiresApproval ? 'Yes' : 'No',
            ],
            ['Starts At', formatDate(campaign.startsAt)],
            ['Expires At', formatDate(campaign.endsAt)],
          ].map(([label, value]) => (
            <div key={label}>
              <div className="text-xs text-muted-foreground">
                {label}
              </div>
              <div className="font-medium">{value}</div>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <span className="text-xs text-foreground">
            Press the icon to read reward rules
          </span>
          <FieldHelpButton
            title="Reward rules"
            description="Discount impact is lifetime reward credit used, net of refunds. Existing ride reservations settle normally; unused released credit follows the reward’s pause or stop state. Pausing preserves credit without extending the dates."
          />
          {secondApprovalEnabled &&
            campaign.requiresApproval && (
              <FieldHelpButton
                title="Second approval"
                description="A different super administrator must approve issuance after the issuing administrator’s OTP."
              />
            )}
        </div>
      </div>
      {inline && (
        <CampaignAuditLog
          entityId={campaign.id}
          reward
          allocationIds={allocationIds}
          revokedIds={allocationIds.filter(
            (_, index) =>
              allocationStates[index]?.data?.status ===
              'revoked',
          )}
          onAllocation={onDraw}
        />
      )}
      <div className="space-y-4 pt-2 px-4 -mx-4">
        {canManage &&
          !owner &&
          !expired &&
          (campaign.status === 'draft' ||
            (campaign.status === 'draw_review' &&
              campaign.drawStatus === 'preview')) && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Continue this unpublished reward using your
                own verification code. Its terms and saved
                recipients remain unchanged.
              </p>
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={() => takeOver.mutate()}
              >
                Continue as issuing administrator
              </button>
            </div>
          )}
        {campaign.rewardType === 'signup' &&
          campaign.status === 'draft' &&
          canManage &&
          owner &&
          !expired && (
            <div className="space-y-3">
              <FieldHelpButton
                title="Activate reward"
                description="Activation authorizes automatic awards to eligible verified signups during the campaign window, within its prize, budget and award cap."
              />
              {otp && (
                <>
                  <p className="text-xs">
                    Enter the code sent to{' '}
                    {otp.destinationMasked}.
                  </p>
                  <OtpCodeInput
                    digits={digits}
                    onDigitsChange={setDigits}
                    disabled={busy}
                    autoFocusKey={otp.otpId}
                    extraClasses="otp-code-input-alt"
                  />
                </>
              )}
            </div>
          )}
        {campaign.status === 'draft' &&
          campaign.rewardType !== 'signup' && (
            <FieldHelpButton
              title="Publish reward"
              description="Publishing freezes the selected recipients or raffle winners. Verify the allocation by OTP before credit is issued."
            />
          )}
        {canManage &&
          campaign.status !== 'stopped' &&
          (confirmAction ? (
            <div className="space-y-2 rounded-md border border-border p-4 gap-2 bg-muted">
              <p className="text-xs">
                {confirmAction === 'pause'
                  ? 'Pause this reward? Further awards and unused credited balances will be frozen until resumed.'
                  : 'Stop this reward permanently? Further awards will end and all unused reward credit, including frozen credit, will be removed. This cannot be undone.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={
                    confirmAction === 'stop'
                      ? 'btn-red'
                      : 'btn-primary'
                  }
                  disabled={busy}
                  onClick={() =>
                    confirmAction === 'stop'
                      ? stop.mutate()
                      : pause.mutate()
                  }
                >
                  {busy
                    ? 'Applying…'
                    : `Confirm ${confirmAction}`}
                </button>{' '}
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy}
                  onClick={() => setConfirmAction(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            !inline && rewardActions
          ))}

        {!inline && (
          <div
            className={`${PANEL_BOTTOM_STYLE} ${inline ? '' : 'sticky bottom-0 z-10'}`}
          >
            {canManage &&
              !expired &&
              !['paused', 'stopped'].includes(
                campaign.status,
              ) &&
              latestAllocationId &&
              ['preview', 'awaiting_approval'].includes(
                latestAllocation.data?.status ??
                  campaign.drawStatus ??
                  '',
              ) && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    busy ||
                    latestAllocation.isPending ||
                    latestAllocation.isError ||
                    (latestAllocation.data?.status ===
                      'awaiting_approval' &&
                      latestAllocation.data
                        .requiresApproval &&
                      latestAllocation.data.actorId ===
                        user?.id)
                  }
                  onClick={() =>
                    latestAllocation.data?.status ===
                    'awaiting_approval'
                      ? approveAllocation.mutate()
                      : onDraw(latestAllocationId)
                  }
                >
                  {(latestAllocation.data?.status ??
                    campaign.drawStatus) ===
                  'awaiting_approval'
                    ? 'Approve'
                    : 'Activate reward'}
                </button>
              )}
            {canManage &&
              !expired &&
              campaign.status === 'awaiting_approval' && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    busy ||
                    (owner && campaign.requiresApproval)
                  }
                  onClick={() => approve.mutate()}
                >
                  Approve
                </button>
              )}
            {canManage &&
              owner &&
              !expired &&
              campaign.status === 'draft' && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    busy ||
                    (campaign.rewardType === 'signup' &&
                      !!otp &&
                      digits.join('').length !==
                        OTP_LENGTH) ||
                    (campaign.rewardType === 'raffle' &&
                      new Date(
                        campaign.startsAt,
                      ).getTime() > Date.now())
                  }
                  onClick={() =>
                    campaign.rewardType === 'signup'
                      ? otp
                        ? activate.mutate()
                        : send.mutate()
                      : draw.mutate()
                  }
                >
                  {busy
                    ? 'Processing…'
                    : campaign.rewardType === 'signup' &&
                        otp
                      ? 'Activate reward'
                      : 'Publish reward'}
                </button>
              )}

            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={onClose}
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
  return inline ? (
    content
  ) : (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      closeDisabled={busy}
      size="lg"
    >
      {content}
    </AdminSidePanel>
  );
}

export function SpecialRewards() {
  const desktopLayout = useMediaQuery('(min-width: 640px)');
  const { user } = useAuth();
  const noticeSequence = useRef(0);
  const [notice, setNotice] = useState<
    (ActionSnackbarMessage & { id: number }) | null
  >(null);
  const notify = useCallback(
    (message: ActionSnackbarMessage | null) => {
      setNotice(
        message
          ? { ...message, id: ++noticeSequence.current }
          : null,
      );
    },
    [],
  );
  const dismissNotice = useCallback(
    () => setNotice(null),
    [],
  );
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const statusMenu = useDropdownMenu();
  const cache = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editingDraft, setEditingDraft] =
    useState<CreationDraft<RewardFormDraft>>();
  const [selectedId, setSelectedId] = useState<string>();
  const [expandedId, setExpandedId] = useState<string>();
  const [editingId, setEditingId] = useState<string>();
  const [drawId, setDrawId] = useState<string>();
  const campaigns = useQuery({
    queryKey: ['adminSpecialRewards'],
    queryFn: ({ signal }) => getSpecialRewards(signal),
    refetchInterval: 10000,
  });
  useQueryErrorNotice(
    campaigns.error,
    'Could not load rewards',
    rewardError,
    notify,
  );
  const selected = campaigns.data?.find(
    (item) => item.id === selectedId,
  );
  const refresh = () => {
    void cache.invalidateQueries({
      queryKey: ['adminActions', 'campaign'],
    });
    void cache.invalidateQueries({
      queryKey: ['adminCreationDrafts'],
    });
    void cache.invalidateQueries({
      queryKey: ['adminSpecialRewards'],
    });
    void cache.invalidateQueries({
      queryKey: ['adminWallets'],
    });
  };
  const state = rewardStatus;
  const label = (item: SpecialRewardCampaign) =>
    ({
      signup: 'New-signup reward',
      targeted: 'Selected riders',
      upload: 'Uploaded list',
      raffle: 'Random raffle',
    })[item.rewardType];
  const badge = rewardBadge;
  const visible = (campaigns.data ?? []).filter(
    (item) =>
      (!search.trim() ||
        `${item.name} ${label(item)}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())) &&
      (status === 'all' || state(item) === status) &&
      (!from ||
        new Date(item.startsAt) >=
          new Date(`${from}T00:00:00`)) &&
      (!to ||
        new Date(item.startsAt) <=
          new Date(`${to}T23:59:59.999`)),
  );
  const open = (id: string, edit = false) => {
    setEditingId(edit ? id : undefined);
    setSelectedId(id);
  };
  const inlineReview = (item: SpecialRewardCampaign) => (
    <CampaignReview
      key={item.id}
      campaign={item}
      inline
      onNotice={notify}
      onClose={() => setExpandedId(undefined)}
      onChanged={refresh}
      onDraw={setDrawId}
    />
  );
  const actions = (item: SpecialRewardCampaign) => [
    {
      label:
        expandedId === item.id
          ? 'Hide Audit Log'
          : 'Show Audit Log',
      onSelect: () =>
        setExpandedId((current) =>
          current === item.id ? undefined : item.id,
        ),
    },
    {
      label: 'View details',
      onSelect: () => open(item.id),
    },
    ...(hasAdminTier(user, 'super_admin') &&
    item.status !== 'stopped'
      ? [
          {
            label: 'Edit reward',
            onSelect: () => open(item.id, true),
          },
        ]
      : []),
    ...(hasAdminTier(user, 'super_admin') &&
    ['draft', 'draw_review'].includes(state(item))
      ? [
          {
            label: 'Continue publication',
            onSelect: () => open(item.id),
          },
        ]
      : []),
  ];
  const statusOptions = [
    'all',
    'draft',
    'draw_review',
    'awaiting_approval',
    'active',
    'paused',
    'stopped',
    'expired',
  ].map((value) => ({
    value,
    label:
      value === 'all'
        ? 'All statuses'
        : value
            .replace(/_/g, ' ')
            .replace(/^./, (letter) =>
              letter.toUpperCase(),
            ),
  }));
  return (
    <section
      className="space-y-4"
      aria-label="Special wallet rewards"
    >
      <MetricsGridFive>
        <MetricCard
          label="Visible Rewards"
          value={visible.length}
          note="based on current filters"
        />
        <MetricCard
          label="Awards Credited"
          value={visible.reduce(
            (sum, item) => sum + item.creditedCount,
            0,
          )}
          note="successfully issued to riders"
        />
        <MetricCard
          label="Expired Rewards"
          value={
            visible.filter(
              (item) => state(item) === 'expired',
            ).length
          }
          note="past expiry date"
        />
        <MetricCard
          label="Reward Budget"
          value={formatMoney(
            visible.reduce(
              (sum, item) => sum + item.budget,
              0,
            ),
          )}
          note="original budget in current filters"
        />
        <MetricCard
          label="Discount Impact"
          value={
            campaigns.isPending ||
            campaigns.isError ||
            visible.some(
              (item) => item.discountImpactMwk == null,
            )
              ? '—'
              : formatMoney(
                  visible.reduce(
                    (sum, item) =>
                      sum + (item.discountImpactMwk ?? 0),
                    0,
                  ),
                )
          }
          note="reward credit consumed in current filters"
        />
      </MetricsGridFive>
      <DataCard>
        <DataCardHeader>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_220px_176px_176px] lg:items-end">
              <div className="relative w-full">
                <InputControl
                  type="text"
                  placeholder="Search by reward name or type..."
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  className="input-corporate rounded-full"
                  style={{ paddingLeft: '2.6rem' }}
                />
                <EcorideSearchIcon
                  sx={{ fontSize: 16 }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
              </div>
              <div>
                <SelectorMenu
                  menuRef={statusMenu.menuRef}
                  isOpen={statusMenu.isOpen}
                  selectedLabel={
                    statusOptions.find(
                      (option) => option.value === status,
                    )?.label ?? 'All statuses'
                  }
                  options={statusOptions}
                  onToggle={statusMenu.toggleMenu}
                  onSelect={(value) => {
                    setStatus(value);
                    statusMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
              </div>
              <DateInputField
                id="rewards-from-date"
                label="From"
                value={from}
                onChange={setFrom}
                inputClassName="input h-10"
                containerClassName="w-full"
              />
              <DateInputField
                id="rewards-to-date"
                label="To"
                value={to}
                onChange={setTo}
                inputClassName="input h-10"
                containerClassName="w-full"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                className="btn-secondary text-xs"
                onClick={() => {
                  setSearch('');
                  setStatus('all');
                  setFrom('');
                  setTo('');
                }}
              >
                Clear filters
              </button>
              {hasAdminTier(user, 'super_admin') && (
                <button
                  type="button"
                  className="btn-green flex items-center gap-2"
                  onClick={() => {
                    setEditingDraft(undefined);
                    setCreating(true);
                  }}
                >
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                    />
                  </svg>
                  Create Special Reward
                </button>
              )}
            </div>
          </div>
        </DataCardHeader>
        {campaigns.isPending ? (
          <div
            className="flex justify-center py-12"
            role="status"
            aria-label="Loading Special rewards"
          >
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
          </div>
        ) : campaigns.isError ? (
          <div className="px-4 py-3">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void campaigns.refetch()}
            >
              Retry loading rewards
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="card text-center py-12">
            <div className="text-4xl mb-4">🎉</div>
            <h3 className="text-lg font-medium text-foreground mb-2">
              No matching rewards
            </h3>
            <p className="text-muted-foreground mb-4">
              Create a reward or adjust the filters.
            </p>
          </div>
        ) : (
          <ResponsiveDataSurface
            mobile={visible.map((item) => (
              <Fragment key={item.id}>
                <div
                  className="admin-mobile-data-card cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`View reward ${item.name}`}
                  onClick={() => open(item.id)}
                  onKeyDown={(event) => {
                    if (
                      event.target ===
                        event.currentTarget &&
                      ['Enter', ' '].includes(event.key)
                    ) {
                      event.preventDefault();
                      open(item.id);
                    }
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="text-2xl">🎉</span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-foreground">
                          {item.name}
                        </div>
                        <div className="mt-1 truncate text-xs text-muted-foreground">
                          {label(item)} ·{' '}
                          {formatMoney(item.prize)} per
                          rider
                        </div>
                      </div>
                    </div>
                    <span
                      className={`badge ${badge(item)}`}
                    >
                      {formatStatus(state(item))}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <p className="admin-mobile-stat-label">
                        Awards
                      </p>
                      <p className="admin-mobile-stat-value font-medium">
                        {item.creditedCount} credited ·{' '}
                        {item.reservedAwards}/
                        {item.maxAwards} reserved
                      </p>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">
                        Valid Until
                      </p>
                      <p className="admin-mobile-stat-value font-mono">
                        {formatDate(item.endsAt)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3">
                    <p className="admin-mobile-stat-label">
                      Reward Budget
                    </p>
                    <p className="admin-mobile-stat-value">
                      {formatMoney(item.budget)}
                    </p>
                  </div>
                  <div className="mt-3">
                    <p className="admin-mobile-stat-label">
                      Discount Impact · Lifetime consumed
                      credit
                    </p>
                    <p className="admin-mobile-stat-value">
                      {item.discountImpactMwk == null
                        ? '—'
                        : formatMoney(
                            item.discountImpactMwk,
                          )}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-end border-t border-gray-700 pt-3">
                    <RowActionsMenu items={actions(item)} />
                  </div>
                </div>
                {expandedId === item.id &&
                  !desktopLayout &&
                  inlineReview(item)}
              </Fragment>
            ))}
            desktop={
              <TableSurface id="table-special-rewards-list">
                <StandardTable>
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[320px]">
                        Reward
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[150px]">
                        Awards
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[140px]">
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[160px]">
                        Reward Budget
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[160px]">
                        <span title="Lifetime reward credit consumed on rides">
                          Discount Impact
                        </span>
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[150px]">
                        Valid Until
                      </StandardHeadCell>
                      <StandardHeadCell className="sticky-actions-head w-[170px] text-right">
                        Actions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {visible.map((item) => (
                      <Fragment key={item.id}>
                        <tr
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => open(item.id)}
                          tabIndex={0}
                          role="button"
                          aria-label={`View reward ${item.name}`}
                          onKeyDown={(event) => {
                            if (
                              event.target ===
                                event.currentTarget &&
                              ['Enter', ' '].includes(
                                event.key,
                              )
                            ) {
                              event.preventDefault();
                              open(item.id);
                            }
                          }}
                        >
                          <td className="px-4 py-2 whitespace-nowrap">
                            <div className="flex items-center">
                              <span className="text-2xl mr-3">
                                🎉
                              </span>
                              <div>
                                <div className="font-medium text-foreground">
                                  {item.name}
                                </div>
                                <div className="text-xs text-muted-foreground max-w-xs truncate">
                                  {label(item)} ·{' '}
                                  {formatMoney(item.prize)}{' '}
                                  per rider
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-xs">
                            <div>
                              {item.creditedCount} credited
                            </div>
                            <div className="text-muted-foreground">
                              {item.reservedAwards}/
                              {item.maxAwards} reserved
                            </div>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span
                              className={`badge ${badge(item)}`}
                            >
                              {formatStatus(state(item))}
                            </span>
                          </td>
                          <td
                            className="px-4 py-2 whitespace-nowrap text-xs"
                            data-sort-type="number"
                            data-sort-value={item.budget}
                          >
                            {formatMoney(item.budget)}
                          </td>
                          <td
                            className="px-4 py-2 whitespace-nowrap text-xs"
                            data-sort-type="number"
                            data-sort-value={
                              item.discountImpactMwk ?? ''
                            }
                            title="Lifetime reward credit consumed on rides"
                          >
                            {item.discountImpactMwk == null
                              ? '—'
                              : formatMoney(
                                  item.discountImpactMwk,
                                )}
                          </td>
                          <td
                            data-sort-type="date"
                            data-sort-value={item.endsAt}
                            className="px-4 py-2 whitespace-nowrap text-xs font-mono text-muted-foreground"
                          >
                            {formatDate(item.endsAt)}
                          </td>
                          <td className="sticky-actions-cell px-4 py-2 whitespace-nowrap text-right text-xs font-medium">
                            <RowActionsMenu
                              items={actions(item)}
                            />
                          </td>
                        </tr>
                        {expandedId === item.id &&
                          desktopLayout && (
                            <tr className="bg-muted/30">
                              <td
                                className="p-0 text-xs text-muted-foreground"
                                colSpan={7}
                              >
                                {inlineReview(item)}
                              </td>
                            </tr>
                          )}
                      </Fragment>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
      </DataCard>
      {hasAdminTier(user, 'super_admin') && (
        <CreationDrafts<RewardFormDraft>
          kind="reward"
          onOpen={(draft) => {
            setEditingDraft(draft);
            setCreating(true);
          }}
        />
      )}
      {creating && (
        <CampaignForm
          key={editingDraft?.id ?? 'new'}
          initialDraft={editingDraft}
          onNotice={notify}
          onClose={() => {
            dismissNotice();
            setCreating(false);
            setEditingDraft(undefined);
          }}
          onCreated={(id) => {
            setCreating(false);
            setEditingDraft(undefined);
            setSelectedId(id);
            refresh();
          }}
        />
      )}
      {selected && (
        <CampaignReview
          key={selected.id}
          campaign={selected}
          initiallyEditing={editingId === selected.id}
          onNotice={notify}
          onClose={() => setSelectedId(undefined)}
          onChanged={refresh}
          onDraw={setDrawId}
        />
      )}
      {drawId && (
        <WalletAllocationPanel
          key={drawId}
          initialBatchId={drawId}
          onClose={() => {
            setDrawId(undefined);
            refresh();
          }}
        />
      )}
      {notice && (
        <ActionSnackbar
          key={notice.id}
          {...notice}
          onDismiss={dismissNotice}
        />
      )}
    </section>
  );
}
