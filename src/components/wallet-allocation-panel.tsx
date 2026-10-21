import {
  ActionSnackbar,
  type ActionSnackbarMessage,
} from './action-snackbar';
import { useQueryErrorNotice } from '../hooks/use-query-error-notice';
import { WalletAuditDrawer } from './wallet-audit-drawer';
import { FieldHelpButton } from './field-help-button';
import { StatusPill } from './status-pill';
import { RowActionsMenu } from './row-actions-menu';
import { WalletDeallocationPanel } from './wallet-deallocation-panel';
import { RiderImportPreview } from './rider-import-preview';
import type { RiderImportSelection } from '../rider-imports-api';
import { SplitDateTimeField } from './date-controls';
import {
  WalletAudienceRanges,
  walletAudienceRangeFields as rangeFields,
  type WalletAudienceRangeKey as RangeKey,
} from './wallet-audience-ranges';
import {
  useCallback,
  useRef,
  useDeferredValue,
  useMemo,
  useState,
} from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  approveWalletAllocation,
  approveSelectedWalletAllocation,
  getWalletAllocation,
  getWalletAllocationRecipients,
  listWalletAllocations,
  previewWalletAllocation,
  requestWalletAllocationOtp,
  resumeWalletAllocation,
  searchWalletAllocationAudience,
  submitWalletAllocation,
} from '../api';
import type {
  WalletAllocationRecipient,
  WalletAllocationOtp,
  WalletAllocationPreviewRequest,
  WalletAudienceFilter,
  WalletAudienceMember,
} from '../types';
import { useAuth } from '../context/auth-context';
import { hasAdminTier } from '../utils/admin-access';
import {
  formatDate,
  formatMoney,
  formatLocalDateTimeForInput,
  formatStatus,
} from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from './admin-period-selector';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import { DataSelector } from './data-selector';
import {
  DataPagination,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import {
  InputControl,
  CheckboxField,
  TextAreaField,
  TextInputField,
} from './form-controls';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
// import { EcorideCloseIcon } from '@/icons-barrel';
import { createRequestId } from '../utils/request-id';
import {
  GRID_STYLE_PROMOS,
  LINK_STYLE_1,
  PANEL_BOTTOM_STYLE,
  SUBTITLE_STYLE_2,
  SUBTITLE_STYLE_3,
} from './shared-classes-2';
import { setSelectedRiderId } from '@/utils/common-functions';
import { useSearchParams } from 'react-router-dom';

type SelectionMode =
  'single' | 'multiple' | 'segment' | 'upload';

function allocationError(error: unknown) {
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
        'Check the allocation details and try again.')
    : response?.status === 404
      ? 'Wallet allocation is unavailable. The API may need updating.'
      : 'The allocation request could not be completed. Retry the same review to check its status.';
}

function AllocationPagination({
  page,
  count,
  onChange,
}: {
  page: number;
  count: number;
  onChange: (page: number) => void;
}) {
  return (
    <DataPagination
      page={page}
      pageSize={20}
      totalCount={count}
      totalPages={Math.max(1, Math.ceil(count / 20))}
      canPrev={page > 1}
      canNext={page * 20 < count}
      onPrev={() => onChange(page - 1)}
      onNext={() => onChange(page + 1)}
      summary={count === 0 ? 'No entries' : undefined}
    />
  );
}

export function WalletAllocationPanel({
  onClose,
  initialBatchId,
  initialRecipient,
  initialSelectedRecipientId,
}: {
  onClose: () => void;
  initialBatchId?: string;
  initialSelectedRecipientId?: string;
  initialRecipient?: Pick<
    WalletAudienceMember,
    'userId' | 'name'
  >;
}) {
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
  const { user } = useAuth();
  const canIssue = hasAdminTier(user, 'super_admin');
  const cache = useQueryClient();
  const [inspectedWallet, setInspectedWallet] =
    useState<WalletAllocationRecipient>();
  const [selectionMode, setSelectionMode] = useState(
    !!initialSelectedRecipientId,
  );
  const [selectedRecipients, setSelectedRecipients] =
    useState<Set<string>>(
      () =>
        new Set(
          initialSelectedRecipientId
            ? [initialSelectedRecipientId]
            : [],
        ),
    );
  const [revocation, setRevocation] = useState<{
    allocationId: string;
    recipientIds?: string[];
  }>();
  const [deallocation, setDeallocation] = useState<{
    userId?: string;
    recipientId?: string;
  }>();
  const [section, setSection] = useState<'new' | 'history'>(
    'new',
  );
  const [mode, setMode] = useState<SelectionMode>('single');
  const [search, setSearch] = useState(
    initialRecipient?.userId ?? '',
  );
  const term = useDeferredValue(search);
  const [ranges, setRanges] = useState<
    Partial<Record<RangeKey, string>>
  >({});
  const [basis, setBasis] =
    useState<WalletAudienceFilter['balanceBasis']>('total');
  const [selected, setSelected] = useState<
    Pick<WalletAudienceMember, 'userId' | 'name'>[]
  >(() => (initialRecipient ? [initialRecipient] : []));
  const [page, setPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [recipientPage, setRecipientPage] = useState(1);
  const [amount, setAmount] = useState('');
  const [budget, setBudget] = useState('');
  const [reason, setReason] = useState('');
  const [requestId, setRequestId] =
    useState(createRequestId);
  const [batchId, setBatchId] = useState<
    string | undefined
  >(initialBatchId);
  const [otp, setOtp] = useState<WalletAllocationOtp>();
  const [digits, setDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill(''),
  );
  const joined = useAdminPeriod();
  const activity = useAdminPeriod();
  const observation = useAdminPeriod();
  const dateError =
    joined.bounds.error ||
    activity.bounds.error ||
    observation.bounds.error;
  const filter = useMemo<WalletAudienceFilter>(() => {
    const result: WalletAudienceFilter = {
      search: term.trim() || undefined,
    };
    if (mode === 'segment') {
      result.balanceBasis = basis;
      for (const [, min, max] of rangeFields) {
        if (ranges[min]?.trim())
          result[min] = Number(ranges[min]);
        if (ranges[max]?.trim())
          result[max] = Number(ranges[max]);
      }
      result.joinedFromUtc = joined.bounds.fromUtc;
      result.joinedToUtc = joined.bounds.toUtc;
      result.activityFromUtc = activity.bounds.fromUtc;
      result.activityToUtc = activity.bounds.toUtc;
      result.observationFromUtc =
        observation.bounds.fromUtc;
      result.observationToUtc = observation.bounds.toUtc;
    }
    return result;
  }, [
    term,
    mode,
    basis,
    ranges,
    joined.bounds.fromUtc,
    joined.bounds.toUtc,
    activity.bounds.fromUtc,
    activity.bounds.toUtc,
    observation.bounds.fromUtc,
    observation.bounds.toUtc,
  ]);
  const [matching, setMatching] = useState(false);
  const [importSelection, setImportSelection] =
    useState<RiderImportSelection>();
  const [claimDeadline, setClaimDeadline] = useState('');
  const selectedCount =
    mode === 'upload'
      ? (importSelection?.recipientCount ?? 0)
      : selected.length;

  const audience = useQuery({
    queryKey: [
      'adminWallets',
      'allocationAudience',
      filter,
      page,
    ],
    queryFn: ({ signal }) =>
      searchWalletAllocationAudience(filter, page, signal),
    enabled:
      section === 'new' &&
      !batchId &&
      mode !== 'upload' &&
      !(mode === 'segment' && dateError),
  });
  const batchQuery = useQuery({
    queryKey: ['adminWallets', 'allocation', batchId],
    queryFn: ({ signal }) => {
      if (!batchId)
        throw new Error('No allocation selected');
      return getWalletAllocation(batchId, signal);
    },
    enabled: !!batchId,
    refetchInterval: 5000,
  });
  const recipients = useQuery({
    queryKey: [
      'adminWallets',
      'allocationRecipients',
      batchId,
      recipientPage,
    ],
    queryFn: ({ signal }) => {
      if (!batchId)
        throw new Error('No allocation selected');
      return getWalletAllocationRecipients(
        batchId,
        recipientPage,
        signal,
      );
    },
    enabled: !!batchId,
    refetchInterval: 5000,
  });
  const history = useQuery({
    queryKey: ['adminWallets', 'allocations', historyPage],
    queryFn: ({ signal }) =>
      listWalletAllocations(historyPage, signal),
    enabled: section === 'history' && !batchId,
    refetchInterval: 10000,
  });
  const batch = batchQuery.data;
  const preview = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Allocation action failed',
        description: allocationError(error),
      }),
    mutationFn: (request: WalletAllocationPreviewRequest) =>
      previewWalletAllocation(request),
    onSuccess: (value) => {
      cache.setQueryData(
        ['adminWallets', 'allocation', value.id],
        value,
      );
      setBatchId(value.id);
      setRecipientPage(1);
    },
  });
  const sendOtp = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Allocation action failed',
        description: allocationError(error),
      }),
    mutationFn: requestWalletAllocationOtp,
    onSuccess: (value) => {
      setOtp(value);
      setDigits(Array(OTP_LENGTH).fill(''));
    },
  });
  const submit = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Allocation action failed',
        description: allocationError(error),
      }),
    mutationFn: async () => {
      if (!batch || !otp)
        throw new Error(
          'Review and verification are required',
        );
      return submitWalletAllocation(
        batch.id,
        otp.otpId,
        digits.join(''),
        batch.snapshotHash,
        selectionMode ? [...selectedRecipients] : undefined,
      );
    },
    onSuccess: (value) => {
      cache.setQueryData(
        ['adminWallets', 'allocation', value.id],
        value,
      );
      setDigits(Array(OTP_LENGTH).fill(''));
      void cache.invalidateQueries({
        queryKey: [
          'adminWallets',
          'allocationRecipients',
          value.id,
        ],
      });
      void cache.invalidateQueries({
        queryKey: ['adminSpecialRewards'],
      });
    },
  });
  const approve = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Allocation action failed',
        description: allocationError(error),
      }),
    mutationFn: (id: string) =>
      selectionMode
        ? approveSelectedWalletAllocation(id, [
            ...selectedRecipients,
          ])
        : approveWalletAllocation(id),
    onSuccess: (value) => {
      cache.setQueryData(
        ['adminWallets', 'allocation', value.id],
        value,
      );
      void cache.invalidateQueries({
        queryKey: [
          'adminWallets',
          'allocationRecipients',
          value.id,
        ],
      });
      void cache.invalidateQueries({
        queryKey: ['adminSpecialRewards'],
      });
    },
  });
  const resume = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Allocation action failed',
        description: allocationError(error),
      }),
    mutationFn: resumeWalletAllocation,
    onSuccess: (value) =>
      cache.setQueryData(
        ['adminWallets', 'allocation', value.id],
        value,
      ),
  });
  const busy =
    matching ||
    preview.isPending ||
    sendOtp.isPending ||
    submit.isPending ||
    approve.isPending ||
    resume.isPending;
  useQueryErrorNotice(
    audience.error,
    'Could not load eligible riders',
    allocationError,
    notify,
  );
  useQueryErrorNotice(
    history.error,
    'Could not load allocation history',
    allocationError,
    notify,
  );
  useQueryErrorNotice(
    batchQuery.error,
    'Could not load allocation',
    allocationError,
    notify,
  );
  useQueryErrorNotice(
    recipients.error,
    'Could not load recipients',
    allocationError,
    notify,
  );
  const resetErrors = () => {
    preview.reset();
    sendOtp.reset();
    submit.reset();
    approve.reset();
    resume.reset();
  };
  const editTerms = () => {
    setRequestId(createRequestId());
    preview.reset();
  };
  const leaveReview = () => {
    setBatchId(undefined);
    setOtp(undefined);
    setDigits(Array(OTP_LENGTH).fill(''));
    resetErrors();
    setRequestId(createRequestId());
  };
  const openReview = (id: string) => {
    setSelectionMode(false);
    setSelectedRecipients(new Set());
    setBatchId(id);
    setRecipientPage(1);
    setOtp(undefined);
    resetErrors();
  };
  const selectRider = (item: WalletAllocationRecipient) => {
    setSelectionMode(true);
    setSelectedRecipients(new Set([item.id]));
  };
  const toggleRecipient = (
    id: string,
    checked: boolean,
  ) => {
    setSelectionMode(true);
    setSelectedRecipients((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const selectedOnPage =
    recipients.data?.items.filter((item) =>
      selectedRecipients.has(item.id),
    ) ?? [];
  const selectionInvalidForApproval =
    selectionMode &&
    (selectedRecipients.size === 0 ||
      selectedOnPage.some(
        (item) =>
          item.approvalStatus === 'revoked' ||
          !['pending', 'awaiting_claim'].includes(
            item.status,
          ),
      ));
  const selectionInvalidForRevoke =
    selectionMode &&
    (selectedRecipients.size === 0 ||
      selectedOnPage.some(
        (item) =>
          item.approvalStatus === 'revoked' ||
          item.status === 'revoked',
      ));
  const selectionLabel = selectionMode
    ? ` selected (${selectedRecipients.size})`
    : '';
  const isOwner = user?.id === batch?.actorId;
  const expired =
    !!batch &&
    !batch.reallocationAppliedAt &&
    new Date(batch.expiresAt).getTime() <= Date.now();
  const [searchParams, setSearchParams] = useSearchParams();
  const handleSelectRider = (id: string | null) => {
    setSelectedRiderId({
      searchParams,
      setSearchParams,
      riderId: id,
    });
  };

  return (
    <>
      <AdminSidePanel
        labelledBy="allocate-wallet-title"
        onClose={onClose}
        size="xl"
        closeDisabled={busy}
      >
        <header className="flex items-center justify-between gap-2 px-4 py-4 mb-4 border-b border-border">
          <div>
            <h3
              id="allocate-wallet-title"
              className={SUBTITLE_STYLE_2}
            >
              {batchId
                ? 'Allocation Details'
                : 'Allocate User Wallet Funds'}
            </h3>
          </div>
          {/* <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="admin-icon-button shrink-0"
            aria-label="Close wallet allocation panel"
          >
            <EcorideCloseIcon sx={{ fontSize: 24 }} />
          </button> */}
        </header>
        <div className="space-y-2 px-4 pb-4">
          {!batchId && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => setDeallocation({})}
            >
              Deallocate unused credit / history
            </button>
          )}
          {!batchId && (
            <ClickableSelectorTab
              items={[
                { value: 'new', label: 'New allocation' },
                {
                  value: 'history',
                  label: 'Reviews and progress',
                },
              ]}
              activeValue={section}
              onChange={(value) => {
                setSection(value);
                resetErrors();
              }}
              ariaLabel="Wallet allocation sections"
            />
          )}
          {!batchId && section === 'new' && (
            <form
              className="space-y-4 px-5 -mx-5 pb-2 py-3 border-t border-border"
              onSubmit={(event) => {
                event.preventDefault();
                preview.mutate({
                  requestId,
                  amountPerUser: Number(amount),
                  budget: Number(budget),
                  reason: reason.trim(),
                  ...(mode === 'segment'
                    ? { filter }
                    : mode === 'upload' && importSelection
                      ? {
                          importReviewId:
                            importSelection.importReviewId,
                          importSnapshotHash:
                            importSelection.importSnapshotHash,
                          importRowIds:
                            importSelection.importRowIds,
                          claimExpiresAt:
                            importSelection.preparedCount
                              ? new Date(
                                  claimDeadline,
                                ).toISOString()
                              : undefined,
                        }
                      : {
                          userIds: selected.map(
                            (member) => member.userId,
                          ),
                        }),
                });
              }}
            >
              <fieldset
                disabled={busy}
                className="space-y-2"
              >
                <legend className="mb-0 text-sm font-semibold">
                  Recipients
                </legend>
                <ClickableSelectorTab
                  items={[
                    {
                      value: 'single',
                      label: 'Single rider',
                    },
                    {
                      value: 'multiple',
                      label: 'Multiple riders',
                    },
                    {
                      value: 'segment',
                      label: 'Rider segment',
                    },
                    {
                      value: 'upload',
                      label: 'Upload CSV / XLSX',
                    },
                  ]}
                  activeValue={mode}
                  onChange={(value) => {
                    setMode(value as SelectionMode);
                    setSelected([]);
                    setPage(1);
                    setImportSelection(undefined);
                    editTerms();
                  }}
                  ariaLabel="Recipient selection"
                />
                {mode === 'upload' ? (
                  <>
                    <RiderImportPreview
                      onBusyChange={setMatching}
                      onChange={(value) => {
                        setImportSelection(value);
                        setBudget(
                          String(
                            (value?.recipientCount ?? 0) *
                              Number(amount),
                          ),
                        );
                        if (
                          value?.preparedCount &&
                          !claimDeadline
                        )
                          setClaimDeadline(
                            formatLocalDateTimeForInput(
                              new Date(
                                Date.now() +
                                  value.defaultClaimDays *
                                    86_400_000,
                              ),
                            ),
                          );
                        editTerms();
                      }}
                    />
                    {!!importSelection?.preparedCount && (
                      <>
                        <p className="text-xs text-muted-foreground">
                          {importSelection.recipientCount -
                            importSelection.preparedCount}{' '}
                          riders eligible for immediate
                          credit;{' '}
                          {importSelection.preparedCount}{' '}
                          awards await verified claim.
                          Unclaimed awards expire at this
                          deadline.
                        </p>
                        <SplitDateTimeField
                          label="Claim deadline"
                          dateId="allocation-claim-date"
                          timeId="allocation-claim-time"
                          dateValue={
                            claimDeadline.split('T')[0] ??
                            ''
                          }
                          timeValue={
                            claimDeadline.split('T')[1] ??
                            ''
                          }
                          onDateChange={(date) => {
                            setClaimDeadline(
                              `${date}T${claimDeadline.split('T')[1] || '00:00'}`,
                            );
                            editTerms();
                          }}
                          onTimeChange={(time) => {
                            setClaimDeadline(
                              `${claimDeadline.split('T')[0] || ''}T${time}`,
                            );
                            editTerms();
                          }}
                          helperText="Your local time; included in the immutable review."
                          dateInputProps={{
                            required: true,
                          }}
                          timeInputProps={{
                            required: true,
                          }}
                        />
                      </>
                    )}
                  </>
                ) : (
                  <TextInputField
                    label="Search name, wallet handle, phone, email or user ID"
                    value={search}
                    onChange={(value) => {
                      setSearch(value);
                      setPage(1);
                      editTerms();
                    }}
                  />
                )}
                {mode === 'segment' && (
                  <>
                    <DataSelector
                      label="Balance basis"
                      value={basis ?? 'total'}
                      onChange={(value) => {
                        setBasis(
                          value as WalletAudienceFilter['balanceBasis'],
                        );
                        setPage(1);
                        editTerms();
                      }}
                      options={[
                        {
                          value: 'total',
                          label:
                            'Total wallet balance (including reservations)',
                        },
                        {
                          value: 'cash_available',
                          label:
                            'Cash available to transfer or withdraw',
                        },
                        {
                          value: 'restricted',
                          label:
                            'Non-withdrawable ride credit',
                        },
                      ]}
                    />
                    <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                      Audience filters
                      <FieldHelpButton
                        title="Audience filters"
                        description="Ranges are inclusive and combine together. Blank bounds have no limit. Rating includes the default rating. Spend uses the effective fare of completed rides."
                      />
                    </div>
                    <WalletAudienceRanges
                      value={ranges}
                      onChange={(value) => {
                        setRanges(value);
                        setPage(1);
                        editTerms();
                      }}
                    />
                    <AdminPeriodSelector
                      label="Registration"
                      value={joined.period}
                      onChange={(value) => {
                        joined.setPeriod(value);
                        setPage(1);
                        editTerms();
                      }}
                    />
                    <AdminPeriodSelector
                      label="Last wallet transaction"
                      value={activity.period}
                      onChange={(value) => {
                        activity.setPeriod(value);
                        setPage(1);
                        editTerms();
                      }}
                    />
                    <AdminPeriodSelector
                      label="Completed trips and spend observation period"
                      value={observation.period}
                      onChange={(value) => {
                        observation.setPeriod(value);
                        setPage(1);
                        editTerms();
                      }}
                    />
                  </>
                )}
                {mode !== 'segment' &&
                  selectedCount > 0 && (
                    <div
                      className="flex flex-wrap gap-2"
                      aria-label="Selected riders"
                    >
                      {selected.map((member) => (
                        <button
                          key={member.userId}
                          type="button"
                          className="btn-secondary"
                          aria-label={`Remove ${member.name}`}
                          onClick={() => {
                            setSelected((current) =>
                              current.filter(
                                (item) =>
                                  item.userId !==
                                  member.userId,
                              ),
                            );
                            editTerms();
                          }}
                        >
                          {member.name} ×
                        </button>
                      ))}
                    </div>
                  )}
                {mode !== 'upload' &&
                  (audience.isFetching ? (
                    <p
                      role="status"
                      className="text-xs"
                    >
                      Searching riders…
                    </p>
                  ) : audience.isError ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() =>
                        void audience.refetch()
                      }
                    >
                      Retry loading riders
                    </button>
                  ) : (
                    audience.data && (
                      <>
                        <p className="text-xs text-muted-foreground">
                          {audience.data.totalCount.toLocaleString()}{' '}
                          eligible active riders.{' '}
                          {mode === 'segment'
                            ? 'Review includes all matching riders across every page.'
                            : `${selected.length} selected across pages.`}
                        </p>
                        <div className="divide-y divide-border rounded-md border border-border">
                          {audience.data.items.map(
                            (member) => (
                              <label
                                key={member.userId}
                                className="flex items-start gap-3 p-3 text-xs"
                              >
                                {mode !== 'segment' && (
                                  <InputControl
                                    type={
                                      mode === 'single'
                                        ? 'radio'
                                        : 'checkbox'
                                    }
                                    name="allocation-recipient"
                                    checked={selected.some(
                                      (item) =>
                                        item.userId ===
                                        member.userId,
                                    )}
                                    onChange={(event) => {
                                      setSelected(
                                        (current) =>
                                          mode === 'single'
                                            ? [member]
                                            : event.target
                                                  .checked
                                              ? [
                                                  ...current,
                                                  member,
                                                ]
                                              : current.filter(
                                                  (item) =>
                                                    item.userId !==
                                                    member.userId,
                                                ),
                                      );
                                      editTerms();
                                    }}
                                  />
                                )}
                                <span className="min-w-0">
                                  <span className="font-medium">
                                    {member.name}
                                  </span>{' '}
                                  <span className="text-muted-foreground">
                                    @{member.walletHandle}
                                  </span>
                                  <span className="mt-1 block text-muted-foreground">
                                    Balance{' '}
                                    {formatMoney(
                                      member.balance,
                                    )}{' '}
                                    · Rating {member.rating}{' '}
                                    · {member.trips} trips ·
                                    Spend{' '}
                                    {formatMoney(
                                      member.spend,
                                    )}
                                  </span>
                                </span>
                              </label>
                            ),
                          )}
                        </div>
                        <AllocationPagination
                          page={page}
                          count={audience.data.totalCount}
                          onChange={setPage}
                        />
                      </>
                    )
                  ))}
              </fieldset>
              <fieldset
                disabled={busy}
                className="space-y-2"
              >
                <legend className="mb-0 text-sm font-semibold">
                  Amount and purpose
                </legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextInputField
                    label="Credit per rider (MWK)"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(value) => {
                      setAmount(value);
                      if (
                        mode !== 'segment' &&
                        selectedCount > 0
                      ) {
                        setBudget(
                          String(
                            selectedCount *
                              (Number(value) || 0),
                          ),
                        );
                      }
                      editTerms();
                    }}
                  />
                  <TextInputField
                    label="Maximum batch budget (MWK)"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={budget}
                    onChange={(value) => {
                      setBudget(value);
                      editTerms();
                    }}
                  />
                </div>
                <TextAreaField
                  label="Reason (shown in the wallet ledger)"
                  value={reason}
                  required
                  minLength={3}
                  maxLength={500}
                  onChange={(value) => {
                    setReason(value);
                    editTerms();
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  Funded by Ecoride as non-withdrawable ride
                  credit. Contact delivery uses SMS, or
                  email for email-only riders. Reviewing
                  does not issue funds. Only a super
                  administrator can authorize issuance by
                  OTP.
                </p>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    busy ||
                    (mode !== 'upload' &&
                      (audience.isFetching ||
                        audience.isError ||
                        search !== term)) ||
                    (mode === 'segment'
                      ? !!dateError ||
                        !audience.data?.totalCount
                      : selectedCount === 0)
                  }
                >
                  {preview.isPending
                    ? 'Freezing review…'
                    : 'Review allocation'}
                </button>
              </fieldset>
            </form>
          )}
          {!batchId && section === 'history' && (
            <>
              {history.isPending ? (
                <p role="status">Loading allocations…</p>
              ) : history.isError ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void history.refetch()}
                >
                  Retry loading allocation history
                </button>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    Newest reviews first. Open a review to
                    verify, approve or inspect credit and
                    push progress.
                  </p>
                  <div className="divide-y divide-border">
                    {history.data.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openReview(item.id)}
                        className="block w-full p-3 text-left text-xs hover:bg-muted"
                      >
                        <span className="font-medium">
                          {item.reason}
                        </span>
                        <span className="mt-1 block">
                          {formatMoney(item.totalAmount)} ·{' '}
                          {item.recipientCount} riders ·{' '}
                          {item.status.replace(/_/g, ' ')}
                        </span>
                        <span className="text-muted-foreground">
                          {formatDate(item.createdAt)}
                        </span>
                      </button>
                    ))}
                  </div>
                  <AllocationPagination
                    page={historyPage}
                    count={history.data.totalCount}
                    onChange={setHistoryPage}
                  />
                </>
              )}
            </>
          )}
          {batchId && (
            <>
              {!initialBatchId && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy}
                  onClick={leaveReview}
                >
                  Back to allocations
                </button>
              )}
              {batchQuery.isPending ? (
                <p role="status">
                  Loading reviewed allocation…
                </p>
              ) : batchQuery.isError ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void batchQuery.refetch()}
                >
                  Retry loading allocation
                </button>
              ) : (
                batch && (
                  <>
                    <section
                      className="space-y-2"
                      aria-label="Immutable allocation review"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-4xl">🎉</span>
                        <div>
                          <h3 className="text-xl font-semibold text-foreground">
                            {batch.reason}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {batch.status === 'preview'
                              ? 'Review before authorization'
                              : 'Allocation progress'}
                          </p>
                        </div>
                        <StatusPill
                          status={batch.status}
                          className="ml-auto"
                        />
                      </div>
                      <FieldHelpButton
                        title="Allocation credit"
                        description="Ecoride ride credit cannot be withdrawn or transferred. Credited riders receive an inbox notice; push and contact delivery are tracked separately."
                      />
                      <div className={GRID_STYLE_PROMOS}>
                        {[
                          [
                            'Credit Per Rider',
                            formatMoney(
                              batch.amountPerUser,
                            ),
                          ],
                          [
                            'Total Allocation',
                            formatMoney(batch.totalAmount),
                          ],
                          [
                            'Budget',
                            formatMoney(batch.budget),
                          ],
                          [
                            'Recipients',
                            batch.recipientCount.toLocaleString(),
                          ],
                          [
                            'Credited',
                            String(batch.creditedCount),
                          ],
                          [
                            'Ineligible',
                            String(batch.failedCount),
                          ],
                          [
                            'Push Accepted',
                            String(batch.pushAcceptedCount),
                          ],
                          [
                            'Push Awaiting Delivery Attempt',
                            String(batch.pushPendingCount),
                          ],
                          [
                            'Created At',
                            formatDate(batch.createdAt),
                          ],
                          [
                            'Review Expires',
                            formatDate(batch.expiresAt),
                          ],
                          [
                            'Requires Approval',
                            batch.requiresApproval
                              ? 'Yes'
                              : 'No',
                          ],
                          ...(batch.awaitingClaimCount
                            ? [
                                [
                                  'Awaiting Verified Claim',
                                  String(
                                    batch.awaitingClaimCount,
                                  ),
                                ],
                                [
                                  'Claim Deadline',
                                  formatDate(
                                    batch.claimExpiresAt,
                                  ),
                                ],
                              ]
                            : []),
                        ].map(([label, value]) => (
                          <div key={label}>
                            <div className="text-xs text-muted-foreground">
                              {label}
                            </div>
                            <div className="font-medium">
                              {value}
                            </div>
                          </div>
                        ))}
                      </div>
                      {batch.reallocation && (
                        <section
                          className="space-y-2"
                          aria-label="Awards to reclaim"
                        >
                          <h3 className={SUBTITLE_STYLE_3}>
                            {batch.reallocationAppliedAt
                              ? 'Reclaimed untouched awards'
                              : 'Untouched awards to reclaim'}
                          </h3>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <span>
                              {formatMoney(
                                batch.reallocation
                                  .reclaimedAmount,
                              )}{' '}
                              from{' '}
                              {
                                batch.reallocation.sources
                                  .length
                              }{' '}
                              awards.
                            </span>
                            <FieldHelpButton
                              title="Reclaiming awards"
                              description={`${formatMoney(batch.reallocation.reclaimedAmount - batch.totalAmount)} returns to the campaign’s unallocated budget. ${batch.reallocationAppliedAt ? 'Reclamation is recorded; new awards follow the allocation progress below.' : 'No credit has moved. Verification and any required approval reclaim these awards and queue the recipients. Awards used or reserved since this review prevent the entire operation.'}`}
                            />
                          </div>
                          <details>
                            <summary className="cursor-pointer text-xs text-foreground">
                              View awards being reclaimed
                            </summary>
                            <TableSurface>
                              <StandardTable>
                                <StandardTableHead>
                                  <tr>
                                    <StandardHeadCell>
                                      Rider
                                    </StandardHeadCell>
                                    <StandardHeadCell>
                                      Untouched award
                                    </StandardHeadCell>
                                  </tr>
                                </StandardTableHead>
                                <tbody>
                                  {batch.reallocation.sources.map(
                                    (source) => (
                                      <tr
                                        key={source.grantId}
                                      >
                                        <td className="p-3 text-xs">
                                          {source.name}
                                        </td>
                                        <td className="p-3 text-xs">
                                          {formatMoney(
                                            source.amount,
                                          )}
                                        </td>
                                      </tr>
                                    ),
                                  )}
                                </tbody>
                              </StandardTable>
                            </TableSurface>
                          </details>
                        </section>
                      )}
                      {batch.requiresApproval && (
                        <FieldHelpButton
                          title="Second approval"
                          description="A different super administrator must approve this batch after the issuing administrator verifies by OTP."
                        />
                      )}
                    </section>
                    {recipients.isError ? (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() =>
                          void recipients.refetch()
                        }
                      >
                        Retry loading recipients
                      </button>
                    ) : (
                      recipients.data && (
                        <>
                          <p className={SUBTITLE_STYLE_3}>
                            Rider Allocation Table
                          </p>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <span>
                              {recipients.data.totalCount.toLocaleString()}{' '}
                              riders in this allocation.
                            </span>
                            <FieldHelpButton
                              title="Delivery status"
                              description="Push accepted means queued for delivery; it does not confirm display on a handset. Missing-device and failed pushes retry without issuing more credit."
                            />
                          </div>
                          {canIssue && (
                            <div className="flex flex-wrap items-center gap-3 text-xs">
                              <CheckboxField
                                label="Select this page"
                                disabled={
                                  busy ||
                                  batch.status === 'revoked'
                                }
                                checked={
                                  recipients.data.items.filter(
                                    (item) =>
                                      item.approvalStatus !==
                                        'revoked' &&
                                      item.status !==
                                        'revoked',
                                  ).length > 0 &&
                                  recipients.data.items
                                    .filter(
                                      (item) =>
                                        item.approvalStatus !==
                                          'revoked' &&
                                        item.status !==
                                          'revoked',
                                    )
                                    .every((item) =>
                                      selectedRecipients.has(
                                        item.id,
                                      ),
                                    )
                                }
                                onChange={(checked) => {
                                  setSelectionMode(true);
                                  setSelectedRecipients(
                                    (previous) => {
                                      const next = new Set(
                                        previous,
                                      );
                                      for (const item of recipients
                                        .data.items) {
                                        if (
                                          item.approvalStatus ===
                                            'revoked' ||
                                          item.status ===
                                            'revoked'
                                        )
                                          continue;
                                        if (checked)
                                          next.add(item.id);
                                        else
                                          next.delete(
                                            item.id,
                                          );
                                      }
                                      return next;
                                    },
                                  );
                                }}
                              />
                              {selectionMode && (
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  disabled={busy}
                                  onClick={() => {
                                    setSelectionMode(false);
                                    setSelectedRecipients(
                                      new Set(),
                                    );
                                  }}
                                >
                                  Whole allocation
                                </button>
                              )}
                            </div>
                          )}
                          <div className="relative isolate">
                            <TableSurface id="table-allocation-recipients">
                              <StandardTable>
                                <StandardTableHead>
                                  <tr>
                                    {canIssue && (
                                      <StandardHeadCell>
                                        Select
                                      </StandardHeadCell>
                                    )}
                                    <StandardHeadCell className="w-[148px]">
                                      Rider
                                    </StandardHeadCell>
                                    <StandardHeadCell>
                                      Wallet
                                    </StandardHeadCell>
                                    <StandardHeadCell>
                                      Amount
                                    </StandardHeadCell>
                                    <StandardHeadCell>
                                      Credit
                                    </StandardHeadCell>
                                    <StandardHeadCell>
                                      Push
                                    </StandardHeadCell>
                                    <StandardHeadCell>
                                      Contact
                                    </StandardHeadCell>
                                    <StandardHeadCell className="sticky-actions-head text-right">
                                      Actions
                                    </StandardHeadCell>
                                  </tr>
                                </StandardTableHead>
                                <tbody className="divide-y divide-border">
                                  {recipients.data.items.map(
                                    (item) => (
                                      <tr
                                        key={item.id}
                                        className="hover:bg-muted/40"
                                      >
                                        {canIssue && (
                                          <td className="px-4 py-2">
                                            <CheckboxField
                                              label={
                                                <span className="sr-only">
                                                  Select{' '}
                                                  {
                                                    item.name
                                                  }
                                                </span>
                                              }
                                              checked={selectedRecipients.has(
                                                item.id,
                                              )}
                                              disabled={
                                                busy ||
                                                item.approvalStatus ===
                                                  'revoked' ||
                                                item.status ===
                                                  'revoked'
                                              }
                                              onChange={(
                                                checked,
                                              ) =>
                                                toggleRecipient(
                                                  item.id,
                                                  checked,
                                                )
                                              }
                                            />
                                          </td>
                                        )}
                                        <td className="px-4 py-2 text-xs font-medium text-foreground">
                                          <button
                                            type="button"
                                            className={`text-left ${LINK_STYLE_1}`}
                                            onClick={() =>
                                              handleSelectRider(
                                                item?.id ??
                                                  null,
                                              )
                                            }
                                            aria-label={`View ${item.name}`}
                                          >
                                            {item.name}
                                          </button>
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap">
                                          <button
                                            type="button"
                                            className={`font-mono ${LINK_STYLE_1}`}
                                            aria-label={`Audit wallet ${item.walletHandle ?? item.name}`}
                                            onClick={() =>
                                              setInspectedWallet(
                                                item,
                                              )
                                            }
                                          >
                                            {item.walletHandle
                                              ? `@${item.walletHandle}`
                                              : 'View wallet'}
                                          </button>
                                        </td>
                                        <td
                                          className="px-4 py-2 whitespace-nowrap text-xs"
                                          title={
                                            item.ledgerId
                                              ? `Ledger ${item.ledgerId}`
                                              : undefined
                                          }
                                        >
                                          {formatMoney(
                                            item.amount,
                                          )}
                                        </td>
                                        <td className="px-4 py-2 text-xs">
                                          <div className="flex flex-wrap items-center gap-1 whitespace-nowrap">
                                            <StatusPill
                                              status={
                                                item.status
                                              }
                                              tone={
                                                item.status ===
                                                'credited'
                                                  ? 'success'
                                                  : undefined
                                              }
                                            />
                                            {item.approvalStatus &&
                                              item.approvalStatus !==
                                                'approved' &&
                                              item.status !==
                                                'revoked' && (
                                                <StatusPill
                                                  status={
                                                    item.approvalStatus
                                                  }
                                                />
                                              )}
                                          </div>
                                          {item.failureCode && (
                                            <p className="mt-1 text-muted-foreground">
                                              {formatStatus(
                                                item.failureCode,
                                              )}
                                            </p>
                                          )}
                                          {item.claimExpiresAt && (
                                            <p className="mt-1 text-muted-foreground">
                                              Claim by{' '}
                                              {formatDate(
                                                item.claimExpiresAt,
                                              )}
                                            </p>
                                          )}
                                        </td>
                                        <td className="px-4 py-2 text-xs">
                                          <StatusPill
                                            status={
                                              item.pushStatus
                                            }
                                          />
                                        </td>
                                        <td className="px-4 py-2 text-xs">
                                          {item.contactStatus ? (
                                            <>
                                              <StatusPill
                                                status={
                                                  item.contactStatus
                                                }
                                              />
                                              <span className="mt-1 ml-1 text-foreground">
                                                {formatStatus(
                                                  item.contactChannel?.toLocaleUpperCase() ??
                                                    'NOT SELECTED',
                                                  'Not selected',
                                                )}
                                              </span>
                                            </>
                                          ) : (
                                            '—'
                                          )}
                                        </td>
                                        <td className="sticky-actions-cell px-4 py-2 text-right text-xs">
                                          <RowActionsMenu
                                            items={[
                                              ...(canIssue
                                                ? [
                                                    {
                                                      label:
                                                        'Approve',
                                                      disabled:
                                                        busy ||
                                                        expired ||
                                                        item.approvalStatus ===
                                                          'revoked' ||
                                                        ![
                                                          'pending',
                                                          'awaiting_claim',
                                                        ].includes(
                                                          item.status,
                                                        ),
                                                      onSelect:
                                                        () =>
                                                          selectRider(
                                                            item,
                                                          ),
                                                    },
                                                    {
                                                      label:
                                                        'Revoke',
                                                      disabled:
                                                        busy ||
                                                        item.approvalStatus ===
                                                          'revoked' ||
                                                        item.status ===
                                                          'revoked',
                                                      onSelect:
                                                        () => {
                                                          selectRider(
                                                            item,
                                                          );
                                                          setRevocation(
                                                            {
                                                              allocationId:
                                                                batch.id,
                                                              recipientIds:
                                                                [
                                                                  item.id,
                                                                ],
                                                            },
                                                          );
                                                        },
                                                    },
                                                  ]
                                                : []),
                                              {
                                                label:
                                                  'View Wallet',
                                                onSelect:
                                                  () =>
                                                    setInspectedWallet(
                                                      item,
                                                    ),
                                              },
                                              ...(item.status ===
                                              'credited'
                                                ? [
                                                    {
                                                      label:
                                                        'Inspect / deallocate unused credit',
                                                      disabled:
                                                        busy,
                                                      onSelect:
                                                        () =>
                                                          setDeallocation(
                                                            {
                                                              userId:
                                                                item.userId,
                                                              recipientId:
                                                                item.id,
                                                            },
                                                          ),
                                                    },
                                                  ]
                                                : []),
                                            ]}
                                          />
                                        </td>
                                      </tr>
                                    ),
                                  )}
                                </tbody>
                              </StandardTable>
                            </TableSurface>
                          </div>
                          <AllocationPagination
                            page={recipientPage}
                            count={
                              recipients.data.totalCount
                            }
                            onChange={setRecipientPage}
                          />
                        </>
                      )
                    )}
                    {batch.status === 'preview' && (
                      <div className="space-y-2 pb-2">
                        {expired ? (
                          <p
                            role="alert"
                            className="text-xs"
                          >
                            This review expired. Create a
                            new allocation review.
                          </p>
                        ) : !isOwner ? (
                          <p className="text-xs">
                            The issuing administrator must
                            verify this review by OTP.
                          </p>
                        ) : !canIssue ? (
                          <p className="text-xs">
                            A super administrator must
                            authorize this review.
                          </p>
                        ) : otp ? (
                          <>
                            <p className="text-xs">
                              Code sent to{' '}
                              {otp.destinationMasked}.
                              Expires{' '}
                              {formatDate(otp.expiresAt)}.
                            </p>
                            <OtpCodeInput
                              digits={digits}
                              onDigitsChange={setDigits}
                              autoFocusKey={otp.otpId}
                              disabled={busy}
                              extraClasses="otp-code-input-alt"
                            />
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={busy}
                              onClick={() =>
                                sendOtp.mutate(batch.id)
                              }
                            >
                              Resend code
                            </button>
                          </>
                        ) : null}
                      </div>
                    )}
                    {batch.status === 'awaiting_approval' &&
                      isOwner &&
                      batch.requiresApproval && (
                        <p
                          role="status"
                          className="text-xs text-muted-foreground"
                        >
                          Waiting for a different super
                          administrator to approve.
                        </p>
                      )}
                    {batch.status === 'paused' &&
                      canIssue &&
                      (isOwner ||
                        batch.approverId === user?.id) && (
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={busy}
                          onClick={() =>
                            resume.mutate(batch.id)
                          }
                        >
                          Resume authorized allocation
                        </button>
                      )}
                    {batch.status === 'queued' && (
                      <p
                        className="text-xs"
                        role="status"
                      >
                        The allocation worker will process
                        this batch automatically. You can
                        close this panel and return to
                        Reviews and progress.
                      </p>
                    )}
                  </>
                )
              )}
            </>
          )}
          <div
            className={`${PANEL_BOTTOM_STYLE} sticky bottom-0 z-10`}
          >
            {batch?.status === 'preview' &&
              canIssue &&
              isOwner && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    busy ||
                    expired ||
                    selectionInvalidForApproval ||
                    (!!otp &&
                      digits.join('').length !== OTP_LENGTH)
                  }
                  onClick={() => {
                    if (
                      selectionMode &&
                      batch.unapprovedCount === undefined
                    ) {
                      notify({
                        tone: 'error',
                        title: 'API update needed',
                        description:
                          'Update the API before approving selected riders.',
                      });
                      return;
                    }
                    if (otp) submit.mutate();
                    else sendOtp.mutate(batch.id);
                  }}
                >
                  {busy
                    ? 'Processing…'
                    : otp
                      ? `${batch.requiresApproval ? 'Request approval' : 'Approve'}${selectionLabel}`
                      : `Verify with OTP${selectionLabel}`}
                </button>
              )}
            {batch &&
              (batch.status === 'awaiting_approval' ||
                (batch.status === 'queued' &&
                  (batch.unapprovedCount ?? 0) > 0)) &&
              canIssue && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    busy ||
                    expired ||
                    selectionInvalidForApproval ||
                    (isOwner && batch.requiresApproval)
                  }
                  onClick={() => approve.mutate(batch.id)}
                >
                  Approve{selectionLabel}
                </button>
              )}

            {batch &&
              batch.status !== 'revoked' &&
              canIssue && (
                <button
                  type="button"
                  className="btn-danger"
                  disabled={
                    busy || selectionInvalidForRevoke
                  }
                  onClick={() =>
                    setRevocation({
                      allocationId: batch.id,
                      recipientIds: selectionMode
                        ? [...selectedRecipients]
                        : undefined,
                    })
                  }
                >
                  Revoke
                  {selectionMode
                    ? selectionLabel
                    : ' allocation'}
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
        </div>
      </AdminSidePanel>
      {notice && (
        <ActionSnackbar
          key={notice.id}
          {...notice}
          onDismiss={dismissNotice}
        />
      )}
      {inspectedWallet && (
        <WalletAuditDrawer
          wallet={inspectedWallet}
          onClose={() => setInspectedWallet(undefined)}
        />
      )}
      {revocation && (
        <WalletDeallocationPanel
          revocation={revocation}
          onClose={() => {
            setRevocation(undefined);
            void cache.invalidateQueries({
              queryKey: ['adminWallets'],
            });
            void cache.invalidateQueries({
              queryKey: ['adminSpecialRewards'],
            });
          }}
        />
      )}
      {deallocation && (
        <WalletDeallocationPanel
          {...deallocation}
          onClose={() => setDeallocation(undefined)}
        />
      )}
    </>
  );
}
