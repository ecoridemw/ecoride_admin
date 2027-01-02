import { ContactEmail, ContactPhone } from './active-contact-details';
import { useId } from 'react';
import type { AdminDriverDisbursementItem } from '../types';
import { compareFilterValues, filterCombinations, unionPage } from '../utils/filter-union';
import { PayoutAccountNumber } from './payout-account-number';
import { AdminSidePanel } from './admin-side-panel';
import { PlatformFundingPanel } from './platform-funding-panel';
import { AdminPeriodSelector, useAdminPeriod } from './admin-period-selector';
import type { StandardTableSort } from './data-page-primitives';
import {
  mutationOptions,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  approveManualDisbursementImport,
  confirmManualPayoutReconciliation,
  downloadManualDisbursementTemplate,
  executeDriverDisbursementRun,
  getDriverDisbursement,
  getDriverDisbursementBatch,
  getDriverDisbursementBatches,
  getDriverDisbursements,
  getDriverFinancialPositions,
  getManualDisbursementImport,
  getManualDisbursementImports,
  getPayChanguAccountBalanceHealth,
  previewDriverDisbursementRun,
  previewManualDisbursementImport,
  reconcileDriverDisbursement,
  rejectManualDisbursementImport,
  releaseHeldDriverDisbursement,
  requestManualPayoutReconciliationOtp,
  resolveDriverDisbursementReview,
  retryDriverDisbursement,
  restartDriverDisbursementRetryCycle,
  reverseDriverDisbursement,
  submitManualDisbursementImport,
  getUserFacingError,
  type ManualPayoutReconciliationEvidence,
} from '../api';
import type {
  WalletAllocationOtp,
  DisbursementRunPreview,
  DriverFinancialPositionCandidate,
  DriverDisbursementBatchDetail,
  DriverDisbursementDetail,
  ManualDisbursementImport,
} from '../types';
import { formatDate, formatMoney } from '../utils/formatters';
import { adminPollingTiers, shouldRetryAdminQuery } from '../utils/admin-query';
import {
  asksForProviderFailure,
  isHoldReleased,
  ownsPayoutDialog,
  payoutResendSeconds,
  clampReviewPage,
  payoutAwaitingVerification,
  reviewQueueParams,
  payoutActionMessage,
  scheduledPayoutRetry,
} from '../utils/driver-disbursement-review';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import {
  BorderedPageSection,
  DataCard,
  DataCardHeader,
  DataPagination,
  DataState,
  InlineNotice,
  LongPressTableRow,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  ScrollableTabNav,
  SearchInputControl,
  SelectorMenu,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
  TargetedDisbursementDialog,
  TABLE_NUMERIC_CELL,
  type ScrollableTabNavItem,
} from '.';
import {
  CheckboxField,
  FORM_LABEL_CLASS,
  InputControl,
  TextAreaControl,
} from './form-controls';
import { DriverOwingForgivenessDialog } from './driver-owing-forgiveness-dialog';
import OtpCodeInput, { OTP_LENGTH, formatOtpCountdown } from './otp-code-input';
import {
  canOfferMaturityRelease,
  type MaturityReleaseRequest,
} from '../utils/driver-maturity-release';
import { DriverMaturityReleaseDialog } from './driver-maturity-release-dialog';
import {
  LINK_STYLE_1,
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
  PANEL_BOTTOM_STYLE,
} from './shared-classes-2';

type WorkspaceTab =
  'disbursements' | 'review' | 'positions' | 'batches' | 'manual';
type PositionView = 'owed' | 'owing';
type ActionDialog =
  | { kind: 'execute' }
  | { kind: 'resolve'; id: string; manualOnly: boolean }
  | { kind: 'reverse'; id: string }
  | { kind: 'restart'; id: string }
  | { kind: 'release-hold'; id: string }
  | { kind: 'reject-import'; id: string };

const PAGE_SIZE = 25;

const HEADING_CLASS = 'admin-text-section mb-1';

const operationQueryKeys = {
  payouts: (status: string[], method: string[], source: string[], page: number) =>
    ['driverDisbursements', status, method, source, page] as const,
  batches: ['driverDisbursementBatches'] as const,
  imports: ['manualDriverDisbursementImports'] as const,
  payChanguBalance: ['payChanguAccountBalance'] as const,
};

function payoutDetailOptions(id: string) {
  return queryOptions({
    queryKey: ['driverDisbursementDetail', id],
    queryFn: ({ signal }) => getDriverDisbursement(id, signal),
    retry: shouldRetryAdminQuery,
    staleTime: 0,
    refetchOnMount: 'always',
  });
}

const sourceOptions = [
  {
    value: 'all',
    label: 'All sources',
    description: 'Automated and manually recorded payouts.',
  },
  {
    value: 'automated',
    label: 'Automated',
    description: 'Provider payouts created by scheduled runs.',
  },
  {
    value: 'manual',
    label: 'Manual',
    description: 'Approved manual bank disbursements.',
  },
];

const statusOptions = [
  {
    value: 'all',
    label: 'All statuses',
    description: 'Every payout state.',
  },
  {
    value: 'pending',
    label: 'Pending',
    description: 'Reserved, submitted, processing, or unknown.',
  },
  {
    value: 'successful',
    label: 'Successful',
    description: 'Verified completed payouts.',
  },
  {
    value: 'requires_review',
    label: 'Requires review',
    description: 'Provider outcomes requiring evidence.',
  },
  {
    value: 'failed',
    label: 'Failed',
    description: 'Payouts eligible for investigation or retry.',
  },
  {
    value: 'reversed',
    label: 'Reversed',
    description: 'Previously posted payouts that were reversed.',
  },
];

const methodOptions = [
  {
    value: 'all',
    label: 'All methods',
    description: 'Mobile money and bank payouts.',
  },
  {
    value: 'mobile_money',
    label: 'Mobile money',
    description: 'Airtel Money or TNM Mpamba.',
  },
  {
    value: 'bank',
    label: 'Bank transfer',
    description: 'Automated or manually recorded bank payments.',
  },
];

const resolutionOptions = [
  {
    value: 'succeeded',
    label: 'Succeeded',
    description: 'Evidence confirms the driver received the payout.',
  },
  {
    value: 'failed',
    label: 'Failed',
    description: 'Evidence confirms that no payout reached the driver.',
  },
];

const positionOptions = [
  {
    value: 'owed',
    label: 'Owed drivers',
    description: 'Drivers with a positive Ecoride ledger position.',
  },
  {
    value: 'owing',
    label: 'Owing drivers',
    description: 'Drivers whose ledger position is negative.',
  },
];

function formatStatus(status: string) {
  const value = status.toLowerCase();
  if (value === 'unknown') return 'Verification pending';
  if (value === 'requires_review') return 'Requires review';
  return (
    status.replace(/_/g, ' ')[0].toUpperCase() +
    status.replace(/_/g, ' ').slice(1)
  );
}

type ProviderAttempt = DriverDisbursementDetail['attempts'][number];

function AttemptDetails({ attempt }: { attempt: ProviderAttempt }) {
  return (
    <div className="space-y-1 text-xs [overflow-wrap:anywhere]">
      <div className="text-muted-foreground">{attempt.providerChargeId}</div>
      {attempt.status !== 'succeeded' && attempt.errorCode ? (
        <div className="font-medium text-foreground">
          {formatStatus(attempt.errorCode)}
        </div>
      ) : null}
      {attempt.status !== 'succeeded' && attempt.sanitizedErrorMessage ? (
        <div className="text-muted-foreground">
          {attempt.sanitizedErrorMessage}
        </div>
      ) : null}
    </div>
  );
}

function ProviderAttemptsTable({
  attempts,
  labelledBy,
}: {
  attempts: ProviderAttempt[];
  labelledBy: string;
}) {
  if (!attempts.length) {
    return (
      <p className="mt-2 text-sm max-sm:text-xs text-muted-foreground">
        No provider attempts. This may be a manual bank payment.
      </p>
    );
  }

  const statusPill = (status: string) => (
    <StatusPill
      status={status}
      className="max-w-full"
    >
      <span
        className="truncate"
        title={formatStatus(status)}
      >
        {formatStatus(status)}
      </span>
    </StatusPill>
  );

  return (
    <ResponsiveDataSurface
      className="mt-2 shrink-0"
      mobile={attempts.map((attempt) => (
        <div
          key={attempt.id}
          className="admin-mobile-data-card space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium">
              Attempt {attempt.attemptNumber}
            </span>
            {statusPill(attempt.status)}
          </div>
          <div className="text-xs tabular-nums text-muted-foreground">
            Started {formatDate(attempt.initiatedAt)}
          </div>
          <AttemptDetails attempt={attempt} />
        </div>
      ))}
      desktop={
        <TableSurface
          scrollLabelledBy={labelledBy}
          className="focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <StandardTable
            id="disbursement-provider-attempts"
            className="min-w-[704px] text-sm"
          >
            <caption className="sr-only">Provider Attempts</caption>
            <StandardTableHead>
              <tr>
                <StandardHeadCell
                  numeric
                  className="w-[112px]"
                  sortable={false}
                >
                  Attempt
                </StandardHeadCell>
                <StandardHeadCell
                  className="w-[180px] text-left"
                  sortable={false}
                >
                  Started
                </StandardHeadCell>
                <StandardHeadCell
                  className="w-[180px] text-left"
                  sortable={false}
                >
                  Status
                </StandardHeadCell>
                <StandardHeadCell
                  className="text-left"
                  sortable={false}
                >
                  Provider details
                </StandardHeadCell>
              </tr>
            </StandardTableHead>
            <tbody className="divide-y divide-border bg-card">
              {attempts.map((attempt) => (
                <tr key={attempt.id}>
                  <th
                    scope="row"
                    className={`px-4 py-2 font-medium ${TABLE_NUMERIC_CELL}`}
                  >
                    {attempt.attemptNumber}
                  </th>
                  <td className="px-4 py-2 text-xs tabular-nums">
                    {formatDate(attempt.initiatedAt)}
                  </td>
                  <td className="px-4 py-2">{statusPill(attempt.status)}</td>
                  <td className="px-4 py-2">
                    <AttemptDetails attempt={attempt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </StandardTable>
        </TableSurface>
      }
    />
  );
}

function selectorLabel(
  options: Array<{ value: string; label: string }>,
  value: string,
) {
  return options.find((option) => option.value === value)?.label ?? value;
}

// function errorToneFromMessage(errorMsg: string) {
//   if (errorMsg.toLowerCase().includes('success')) {
//     return 'text-green-600';
//   }
//   return 'text-red-600';
// }

export function DriverDisbursementOperations({
  canManage,
}: {
  canManage: boolean;
}) {
  const panelTitleId = useId();
  const actionReasonId = useId();
  const actionReferenceId = useId();
  const paymentMethodId = useId();
  const [fundingOpen, setFundingOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sourceMenu = useDropdownMenu();
  const statusMenu = useDropdownMenu();
  const methodMenu = useDropdownMenu();
  const resolutionMenu = useDropdownMenu();
  const positionMenu = useDropdownMenu();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('disbursements');
  const [status, setStatus] = useState<string[]>([]);
  const { period, setPeriod, bounds } = useAdminPeriod();
  const [payoutSort, setPayoutSort] = useState<StandardTableSort>({
    key: 'created_at',
    direction: 'descending',
  });
  const [method, setMethod] = useState<string[]>([]);
  const [source, setSource] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [reviewPage, setReviewPage] = useState(1);
  const [positionView, setPositionView] = useState<PositionView>('owed');
  const [positionPage, setPositionPage] = useState(1);
  const [positionSearch, setPositionSearch] = useState('');
  const [positionSearchInput, setPositionSearchInput] = useState('');
  const [selectedDriverIds, setSelectedDriverIds] = useState<Set<string>>(
    new Set(),
  );
  const [targetedDrivers, setTargetedDrivers] = useState<
    DriverFinancialPositionCandidate[] | null
  >(null);
  const maturityRequests = useRef(new Map<string, MaturityReleaseRequest>());
  const [maturityDriver, setMaturityDriver] =
    useState<DriverFinancialPositionCandidate | null>(null);
  const [forgivenessDrivers, setForgivenessDrivers] = useState<
    DriverFinancialPositionCandidate[] | null
  >(null);
  const [selectedImport, setSelectedImport] =
    useState<ManualDisbursementImport | null>(null);
  const [selectedDisbursementId, setSelectedDisbursementId] =
    useState<string | null>(null);
  const [elapsedRetryAt, setElapsedRetryAt] = useState<string | null>(null);
  const [selectedBatch, setSelectedBatch] =
    useState<DriverDisbursementBatchDetail | null>(null);
  const [runPreview, setRunPreview] = useState<DisbursementRunPreview | null>(
    null,
  );
  const [operationMessage, setOperationMessage] = useState<string | null>(null);
  const [actionDialog, updateActionDialog] = useState<ActionDialog | null>(null);
  const currentDialog = useRef<ActionDialog | null>(null);
  const setActionDialog = (dialog: ActionDialog | null) => {
    currentDialog.current = dialog;
    updateActionDialog(dialog);
  };
  const [actionStatus, setActionStatus] = useState<'succeeded' | 'failed'>(
    'succeeded',
  );
  const [actionReason, setActionReason] = useState('');
  const [actionReference, setActionReference] = useState('');
  const [manualReceipt, setManualReceipt] = useState('');
  const [confirmedNoTransfer, setConfirmedNoTransfer] = useState(false);
  const [confirmedProviderFailed, setConfirmedProviderFailed] = useState(false);
  const [manualReconciliation, setManualReconciliation] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const usingManualReconciliation =
    actionDialog?.kind === 'resolve' && canManage && manualReconciliation;
  const boundedActionReason =
    usingManualReconciliation ||
    actionDialog?.kind === 'restart' ||
    actionDialog?.kind === 'release-hold';
  const actionReasonLength = actionReason.trim().length;
  const reasonBelowMinimum =
    actionReasonLength < (usingManualReconciliation ? 1 : 3);
  const manualEvidence = {
    reason: actionReason.trim(),
    providerReference: manualReceipt.trim(),
    paymentMethod: paymentMethod.trim(),
  };
  const validManualEvidence =
    actionReasonLength > 0 &&
    actionReasonLength <= 500 &&
    manualEvidence.providerReference.length > 0 &&
    manualEvidence.providerReference.length <= 100 &&
    manualEvidence.paymentMethod.length > 0 &&
    manualEvidence.paymentMethod.length <= 100;

  const payoutDetailQuery = useQuery({
    ...payoutDetailOptions(selectedDisbursementId ?? ''),
    enabled: selectedDisbursementId !== null,
    refetchInterval: ({ state: { data } }) =>
      data && (scheduledPayoutRetry(data) || payoutAwaitingVerification(data))
        ? adminPollingTiers.realtime
        : false,
    refetchIntervalInBackground: false,
  });
  const selectedDisbursement = payoutDetailQuery.data;
  const needsProviderFailure =
    actionDialog?.kind === 'release-hold' &&
    asksForProviderFailure(actionDialog.id, selectedDisbursement);
  const retryAt = selectedDisbursement
    ? scheduledPayoutRetry(selectedDisbursement)
    : null;
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setTimeout(
      () => setElapsedRetryAt(retryAt),
      Math.max(0, Date.parse(retryAt) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [retryAt]);
  const retryDue =
    retryAt !== null &&
    (elapsedRetryAt === retryAt ||
      Date.parse(retryAt) <= payoutDetailQuery.dataUpdatedAt);
  const providerAttempts = [...(selectedDisbursement?.attempts ?? [])].sort(
    (a, b) => b.attemptNumber - a.attemptNumber,
  );
  const latestAttempt = providerAttempts[0];

  const payoutsQuery = useQuery({
    queryKey: [
      ...operationQueryKeys.payouts(status, method, source, page),
      bounds.fromUtc,
      bounds.toUtc,
      payoutSort,
    ],
    queryFn: ({ signal }) =>
      unionPage({
        filters: filterCombinations({
          // Pending already includes the provider outcomes requiring review.
          status: status.includes('pending')
            ? status.filter((value) => value !== 'requires_review')
            : status,
          methodType: method,
          source,
        }),
        page,
        pageSize: PAGE_SIZE,
        signal,
        fetchPage: (filter, current, pageSize) =>
          getDriverDisbursements(
            {
              ...filter,
              kind: 'driver_payout',
              dateBasis: 'disbursed',
              fromUtc: bounds.fromUtc,
              toUtc: bounds.toUtc,
              sortBy: payoutSort.key,
              sortOrder: payoutSort.direction === 'ascending' ? 'asc' : 'desc',
              page: current,
              pageSize,
            },
            signal,
          ),
        items: (response) => response.items,
        total: (response) => response.totalCount,
        id: (item) => item.id,
        compare: (a, b) => {
          const value = (row: AdminDriverDisbursementItem) => {
            switch (payoutSort.key) {
              case 'driver': return row.userName;
              case 'method': return row.methodType;
              case 'status': return row.status;
              case 'reference': return row.reference;
              case 'amount': return row.amount;
              case 'disbursed_at': return row.disbursedAt;
              default: return row.createdAt;
            }
          };
          return compareFilterValues(value(a), value(b), payoutSort.direction)
            || a.id.localeCompare(b.id);
        },
        // The API computes both succeeded totals before filtering by payout attributes.
        merge: (first, items, totalCount) => ({ ...first, page, items, totalCount }),
      }),
    enabled: !bounds.error,
    staleTime: 15_000,
  });
  const reviewQuery = useQuery({
    queryKey: ['driverDisbursements', 'review', reviewPage],
    queryFn: ({ signal }) =>
      getDriverDisbursements(reviewQueueParams(reviewPage, PAGE_SIZE), signal),
    staleTime: 15_000,
  });
  useEffect(() => {
    if (reviewQuery.data) {
      const totalCount = reviewQuery.data.totalCount;
      setReviewPage((current) =>
        clampReviewPage(current, totalCount, PAGE_SIZE),
      );
    }
  }, [reviewQuery.data]);
  const batchesQuery = useQuery({
    queryKey: operationQueryKeys.batches,
    queryFn: getDriverDisbursementBatches,
    staleTime: 30_000,
  });
  const importsQuery = useQuery({
    queryKey: operationQueryKeys.imports,
    queryFn: getManualDisbursementImports,
    staleTime: 15_000,
  });
  const payChanguBalanceQuery = useQuery({
    queryKey: operationQueryKeys.payChanguBalance,
    queryFn: getPayChanguAccountBalanceHealth,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
  const positionsQuery = useQuery({
    queryKey: [
      'driverFinancialPositions',
      positionView,
      positionPage,
      positionSearch,
    ],
    queryFn: () =>
      getDriverFinancialPositions({
        position: positionView,
        search: positionSearch || undefined,
        page: positionPage,
        pageSize: PAGE_SIZE,
      }),
    staleTime: 15_000,
  });

  const invalidate = async (requireReviewRefresh = false) => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ['driverDisbursements'],
        predicate: (query) =>
          !requireReviewRefresh || query.queryKey[1] !== 'review',
      }),
      ...(requireReviewRefresh
        ? [
            queryClient.invalidateQueries(
              { queryKey: ['driverDisbursements', 'review'] },
              { throwOnError: true },
            ),
          ]
        : []),
      queryClient.invalidateQueries({
        queryKey: operationQueryKeys.batches,
      }),
      queryClient.invalidateQueries({
        queryKey: operationQueryKeys.imports,
      }),
      queryClient.invalidateQueries({
        queryKey: operationQueryKeys.payChanguBalance,
      }),
      queryClient.invalidateQueries({
        queryKey: ['financeOverview'],
      }),
      queryClient.invalidateQueries({
        queryKey: ['adminFinanceLedger'],
      }),
      queryClient.invalidateQueries({
        queryKey: ['driverFinancialPositions'],
      }),
    ]);
  };

  const runPreviewMutation = useMutation({
    mutationFn: previewDriverDisbursementRun,
    onSuccess: setRunPreview,
  });
  const executeRunMutation = useMutation({
    mutationFn: executeDriverDisbursementRun,
    onSuccess: async (batch) => {
      if (currentDialog.current?.kind === 'execute') setActionDialog(null);
      setOperationMessage(
        `Payout batch ${batch.scheduleKey} was created with status ${formatStatus(batch.status)}.`,
      );
      await invalidate();
    },
  });
  const uploadMutation = useMutation({
    mutationFn: previewManualDisbursementImport,
    onSuccess: (data) => {
      setSelectedImport(data);
      setOperationMessage(
        `Validated ${data.totalRows} manual disbursement rows.`,
      );
      void queryClient.invalidateQueries({
        queryKey: operationQueryKeys.imports,
      });
    },
  });
  const submitMutation = useMutation({
    mutationFn: submitManualDisbursementImport,
    onSuccess: async (data) => {
      setSelectedImport(data);
      setOperationMessage('Import submitted for independent finance approval.');
      await invalidate();
    },
  });
  const approveMutation = useMutation({
    mutationFn: approveManualDisbursementImport,
    onSuccess: async (data) => {
      setSelectedImport(data);
      setOperationMessage(
        'Manual payments approved and posted to the driver ledger.',
      );
      await invalidate();
    },
  });
  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      rejectManualDisbursementImport(id, reason),
    onSuccess: async (data) => {
      if (currentDialog.current?.kind === 'reject-import' &&
          currentDialog.current.id === data.id) setActionDialog(null);
      setSelectedImport(data);
      setOperationMessage('Manual payment import rejected.');
      await invalidate();
    },
  });
  const loadImportMutation = useMutation({
    mutationFn: getManualDisbursementImport,
    onSuccess: setSelectedImport,
  });
  const loadDisbursementMutation = useMutation({
    mutationFn: (id: string) => queryClient.fetchQuery(payoutDetailOptions(id)),
  });
  const loadBatchMutation = useMutation({
    mutationFn: getDriverDisbursementBatch,
    onSuccess: setSelectedBatch,
  });
  // A rejected resend must leave the previously approved evidence and code usable.
  const [challenge, setChallenge] = useState<{
    dialog: ActionDialog;
    evidence: ManualPayoutReconciliationEvidence;
    otp: WalletAllocationOtp;
    sentAt: number;
  } | null>(null);
  const [clock, setClock] = useState(Date.now);
  const resendSeconds = payoutResendSeconds(challenge?.sentAt, clock);
  const countdownActive = resendSeconds > 0;
  useEffect(() => {
    if (!countdownActive) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [countdownActive]);
  const sendManualVerification = useMutation({
    mutationFn: ({
      id,
      evidence,
    }: {
      id: string;
      evidence: ManualPayoutReconciliationEvidence;
    }) => requestManualPayoutReconciliationOtp(id, evidence),
  });
  const manualOtp =
    usingManualReconciliation && challenge?.dialog === actionDialog
      ? challenge.otp
      : undefined;
  const payoutOptions = mutationOptions({
    mutationFn: async ({
      action,
      id,
      status: resolutionStatus,
      reason,
      reference,
      confirmedNoTransfer,
      confirmedProviderFailed,
    }: {
      action:
        | 'reconcile'
        | 'retry'
        | 'resolve'
        | 'resolve-manual'
        | 'reverse'
        | 'restart'
        | 'release-hold';
      dialog?: ActionDialog;
      id: string;
      status?: 'succeeded' | 'failed';
      reason?: string;
      reference?: string;
      confirmedNoTransfer?: boolean;
      confirmedProviderFailed?: boolean;
    }) => {
      if (action === 'reconcile') {
        return { status: (await reconcileDriverDisbursement(id)).status };
      } else if (action === 'retry') {
        return { status: (await retryDriverDisbursement(id)).status };
      } else if (action === 'resolve' && resolutionStatus && reason) {
        const payout = await resolveDriverDisbursementReview(
          id,
          resolutionStatus,
          reason,
          reference || undefined,
        );
        return { status: payout.status };
      } else if (
        action === 'resolve-manual' &&
        manualOtp &&
        challenge?.dialog.kind === 'resolve' &&
        challenge.dialog.id === id
      ) {
        const payout = await confirmManualPayoutReconciliation(id, {
          ...challenge.evidence,
          otpId: manualOtp.otpId,
          otpCode: digits.join(''),
        });
        return { status: payout.status };
      } else if (action === 'release-hold' && reason && confirmedNoTransfer) {
        const payout = await releaseHeldDriverDisbursement(
          id,
          reason,
          confirmedNoTransfer,
          confirmedProviderFailed,
        );
        return { status: payout.status };
      } else if (action === 'restart' && reason) {
        return restartDriverDisbursementRetryCycle(id, reason);
      } else if (action === 'reverse' && reason) {
        await reverseDriverDisbursement(id, reason);
        return { status: undefined };
      }
      throw new Error('Invalid payout action');
    },
    onMutate: () => setOperationMessage(null),
    onSuccess: async (result, { action, id, dialog }) => {
      if (ownsPayoutDialog(currentDialog.current, dialog)) closeActionDialog();
      if (action !== 'release-hold' && action !== 'restart') {
        setSelectedDisbursementId((current) => (current === id ? null : current));
      }
      if ('nextAutomaticRetryAt' in result && result.nextAutomaticRetryAt) {
        queryClient.setQueryData(payoutDetailOptions(id).queryKey, (current) =>
          current?.canRestartRetryCycle
            ? {
                ...current,
                status: result.status,
                failureCode: 'automatic_retry_restarted',
                failureMessage: null,
                nextAutomaticRetryAt: result.nextAutomaticRetryAt,
                canRestartRetryCycle: false,
              }
            : current,
        );
      }
      const isReleased =
        action === 'release-hold' && isHoldReleased(result.status);
      const message = isReleased
        ? 'Payout hold released. Use Trigger Disbursement from the driver’s financial position to send a new payout.'
        : action === 'restart'
          ? 'Automatic retry cycle restarted.'
          : action === 'resolve-manual' && result.status === 'succeeded'
            ? 'Manual payout reconciled.'
            : payoutActionMessage(result.status);
      setOperationMessage(`${message} Refreshing the queue and balances.`);
      try {
        await Promise.all([
          invalidate(true),
          action === 'release-hold' || action === 'restart'
            ? refreshSelectedPayout(id)
            : undefined,
        ]);
        setOperationMessage(
          isReleased
            ? message
            : `${message} Check the queue for current details.`,
        );
      } catch {
        setOperationMessage(
          `${message} The queue could not be refreshed. Refresh the page before taking further action.`,
        );
      }
    },
    onError: async (_error, { action, dialog, id }) => {
      if (action === 'release-hold') {
        // The payout can have changed, so each confirmation is needed again. The reason stays.
        if (ownsPayoutDialog(currentDialog.current, dialog)) {
          setConfirmedNoTransfer(false);
          setConfirmedProviderFailed(false);
        }
        await Promise.allSettled([loadPayoutAgain(id), invalidate()]);
      }
    },
  });
  // Background reconciliation and retries must not replace the drawer observer.
  const disbursementActionMutation = useMutation(payoutOptions);
  const dialogMutation = useMutation(payoutOptions);
  const dialogPending =
    dialogMutation.isPending && dialogMutation.variables.dialog === actionDialog;
  const manualBusy =
    usingManualReconciliation &&
    (sendManualVerification.isPending || dialogPending);
  const manualEvidenceLocked =
    usingManualReconciliation &&
    (sendManualVerification.isPending || Boolean(manualOtp));

  const allMutationError =
    runPreviewMutation.error ??
    executeRunMutation.error ??
    uploadMutation.error ??
    submitMutation.error ??
    approveMutation.error ??
    rejectMutation.error ??
    loadImportMutation.error ??
    loadDisbursementMutation.error ??
    (!selectedDisbursement ? payoutDetailQuery.error : null) ??
    loadBatchMutation.error ??
    dialogMutation.error ??
    disbursementActionMutation.error;

  const payoutItems = payoutsQuery.data?.items ?? [];
  const batches = batchesQuery.data ?? [];
  const imports = importsQuery.data ?? [];
  const financialPositions = positionsQuery.data?.items ?? [];
  const totalPages = Math.max(
    1,
    Math.ceil((payoutsQuery.data?.totalCount ?? 0) / PAGE_SIZE),
  );
  const totalSucceededMwk =
    payoutsQuery.data?.totalSucceededMwk ??
    payoutItems
      .filter((item) =>
        ['successful', 'succeeded', 'completed'].includes(
          item.status.toLowerCase(),
        ),
      )
      .reduce((sum, item) => sum + (item.amount || 0), 0);
  const totalSucceededCount =
    payoutsQuery.data?.totalSucceededCount ??
    payoutItems.filter((item) =>
      ['successful', 'succeeded', 'completed'].includes(
        item.status.toLowerCase(),
      ),
    ).length;
  const pendingImports = imports.filter((item) =>
    ['preview', 'submitted'].includes(item.status.toLowerCase()),
  ).length;
  const payChanguBalance = payChanguBalanceQuery.data;

  const tabs: ScrollableTabNavItem<WorkspaceTab>[] = [
    {
      value: 'disbursements',
      label: 'Disbursements',
      count: payoutsQuery.data?.totalCount ?? 0,
    },
    {
      value: 'review',
      label: 'Requires review',
      count: reviewQuery.data?.totalCount,
    },
    {
      value: 'positions',
      label: 'Owed/Owing drivers',
      count: positionsQuery.data?.totalCount ?? 0,
    },
    {
      value: 'batches',
      label: 'Payout batches',
      count: batches.length,
    },
    {
      value: 'manual',
      label: 'Manual CSV',
      count: imports.length,
    },
  ];
  const selectedPositionDrivers = financialPositions.filter((driver) =>
    selectedDriverIds.has(driver.driverId),
  );
  const selectedOwingDrivers = selectedPositionDrivers.filter(
    (driver) => driver.position === 'owing',
  );

  const driverNameLink = (
    driverId: string | null | undefined,
    label: string | null | undefined,
    className = `text-sm max-sm:text-xs font-medium ${LINK_STYLE_1}`,
  ) => {
    const display = label?.trim() || 'Driver';
    if (!driverId) {
      return <span className={className}>{display}</span>;
    }

    const openDriver = (event: {
      stopPropagation: () => void;
      preventDefault?: () => void;
    }) => {
      event.stopPropagation();
      event.preventDefault?.();
      navigate(`/drivers/${driverId}`);
    };

    return (
      <span
        role="link"
        tabIndex={0}
        className={`${className} cursor-pointer hover:text-blue-700 hover:underline`}
        onClick={openDriver}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            openDriver(event);
          }
        }}
      >
        {display}
      </span>
    );
  };

  const toggleDriverSelection = (driver: DriverFinancialPositionCandidate) => {
    if (positionView === 'owed' && !driver.eligibleForDisbursement) return;
    if (positionView === 'owing' && driver.position !== 'owing') return;
    setSelectedDriverIds((current) => {
      const next = new Set(current);
      if (next.has(driver.driverId)) next.delete(driver.driverId);
      else next.add(driver.driverId);
      return next;
    });
  };

  const refreshSelectedPayout = (id: string) =>
    queryClient.invalidateQueries(
      { queryKey: payoutDetailOptions(id).queryKey, exact: true },
      { throwOnError: true },
    );

  /** Also when its details are closed or we no longer keep them. */
  const loadPayoutAgain = async (id: string) => {
    const options = payoutDetailOptions(id);
    // A request from before the refusal can carry the old state.
    await queryClient.cancelQueries({
      queryKey: options.queryKey,
      exact: true,
    });
    return queryClient.fetchQuery(options);
  };

  const openDisbursement = (id: string) => {
    if (id === selectedDisbursementId) {
      void payoutDetailQuery.refetch();
    } else {
      setSelectedDisbursementId(id);
    }
  };

  const clearManualVerification = () => {
    sendManualVerification.reset();
    setChallenge(null);
    setDigits(Array(OTP_LENGTH).fill(''));
  };

  const closeActionDialog = () => {
    setActionDialog(null);
    setActionReason('');
    setActionReference('');
    setManualReceipt('');
    setActionStatus('succeeded');
    setConfirmedNoTransfer(false);
    setConfirmedProviderFailed(false);
    setManualReconciliation(false);
    setPaymentMethod('');
    clearManualVerification();
  };

  const openResolveDialog = (detail: DriverDisbursementDetail) => {
    closeActionDialog();
    dialogMutation.reset();
    resolutionMenu.closeMenu();
    const manualOnly = detail.attempts.length === 0;
    setManualReconciliation(manualOnly);
    setActionDialog({ kind: 'resolve', id: detail.id, manualOnly });
  };

  const requestManualVerification = () => {
    if (!usingManualReconciliation || !validManualEvidence || manualBusy || resendSeconds > 0) return;
    dialogMutation.reset();
    sendManualVerification.mutate(
      { id: actionDialog.id, evidence: manualEvidence },
      {
        onSuccess: (otp, { evidence }) => {
          if (!ownsPayoutDialog(currentDialog.current, actionDialog)) return;
          const sentAt = Date.now();
          setClock(sentAt);
          setChallenge({ dialog: actionDialog, evidence, otp, sentAt });
          setDigits(Array(OTP_LENGTH).fill(''));
        },
      },
    );
  };

  const submitActionDialog = () => {
    if (!actionDialog) return;
    if (actionDialog.kind === 'execute') {
      executeRunMutation.mutate();
      return;
    }
    if (!actionReasonLength) return;
    if (
      boundedActionReason &&
      (reasonBelowMinimum || actionReasonLength > 500)
    )
      return;
    if (
      actionDialog.kind === 'release-hold' &&
      (!confirmedNoTransfer ||
        (needsProviderFailure && !confirmedProviderFailed))
    )
      return;
    if (actionDialog.kind === 'resolve' && manualReconciliation) {
      if (!usingManualReconciliation || !validManualEvidence || manualBusy) return;
      if (!manualOtp) {
        requestManualVerification();
        return;
      }
      if (digits.join('').length !== OTP_LENGTH) return;
      dialogMutation.mutate({
        dialog: actionDialog,
        action: 'resolve-manual',
        id: actionDialog.id,
      });
      return;
    }
    if (actionDialog.kind === 'reject-import') {
      rejectMutation.mutate({
        id: actionDialog.id,
        reason: actionReason.trim(),
      });
      return;
    }
    dialogMutation.mutate({
      dialog: actionDialog,
      action: actionDialog.kind,
      id: actionDialog.id,
      status: actionDialog.kind === 'resolve' ? actionStatus : undefined,
      reason: actionReason.trim(),
      reference: actionReference.trim(),
      confirmedNoTransfer,
      // A server that did not ask for it does not know this field. The details can be closed by now.
      confirmedProviderFailed:
        queryClient.getQueryData(payoutDetailOptions(actionDialog.id).queryKey)
          ?.releaseNeedsProviderFailure === true && confirmedProviderFailed,
    });
  };

  const disbursementActions = (id: string, itemStatus: string) => [
    {
      label: 'View details',
      onSelect: () => openDisbursement(id),
    },
    ...(['submitted', 'processing', 'unknown', 'requires_review'].includes(
      itemStatus,
    )
      ? [
          {
            label: 'Reconcile now',
            onSelect: () =>
              disbursementActionMutation.mutate({
                action: 'reconcile',
                id,
              }),
            disabled: !canManage,
          },
        ]
      : []),
    ...(itemStatus === 'failed'
      ? [
          {
            label: 'Retry payout',
            onSelect: () => {
              setSelectedDisbursementId(id);
              loadDisbursementMutation.mutate(id, {
                onSuccess: (detail) => {
                  if (!detail.canRestartRetryCycle)
                    disbursementActionMutation.mutate({ action: 'retry', id });
                },
              });
            },
            disabled: !canManage,
          },
        ]
      : []),
    ...(itemStatus === 'requires_review'
      ? [
          {
            label: 'Resolve review',
            onSelect: () => {
              setSelectedDisbursementId(id);
              loadDisbursementMutation.mutate(id, {
                onSuccess: (detail) => {
                  if (detail.canResolveReview === true)
                    openResolveDialog(detail);
                },
              });
            },
            disabled: !canManage,
          },
        ]
      : []),
    ...(itemStatus === 'succeeded'
      ? [
          {
            label: 'Reverse payout',
            tone: 'danger' as const,
            onSelect: () => setActionDialog({ kind: 'reverse', id }),
            disabled: !canManage,
          },
        ]
      : []),
  ];

  const previewEligibleCandidates = useMemo(
    () =>
      runPreview?.candidates.filter((candidate) => candidate.eligible) ?? [],
    [runPreview],
  );

  return (
    <div className="space-y-4">
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          items={tabs}
          className={PAGE_TAB_NAV}
          activeValue={activeTab}
          onChange={setActiveTab}
        />
      </div>

      <PageHeader
        title="Settlement operations"
        subtitle="Provider initiation only reserves funds. A verified provider success or independently approved manual bank record posts the ledger debit."
        right={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-green"
              onClick={() => setFundingOpen(true)}
            >
              Deposit Into Wallet
            </button>
            <Link
              to="/system-configs"
              className="btn-secondary inline-flex items-center justify-center"
            >
              Disbursement settings
            </Link>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => runPreviewMutation.mutate()}
              disabled={runPreviewMutation.isPending}
            >
              {runPreviewMutation.isPending ? 'Preparing…' : 'Preview run'}
            </button>
            {canManage ? (
              <button
                type="button"
                className="btn-red"
                onClick={() => setActionDialog({ kind: 'execute' })}
              >
                Execute run
              </button>
            ) : null}
          </div>
        }
      />

      {/* <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between"> */}
      {operationMessage ? (
        <InlineNotice tone="success">{operationMessage}</InlineNotice>
      ) : null}
      {allMutationError ? (
        <InlineNotice tone="error">
          {getUserFacingError(
            allMutationError,
            'The disbursement action could not be completed. Try again.',
          )}
        </InlineNotice>
      ) : null}
      {/* </div> */}

      {/* <Pag>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">Settlement operations</h2>
              <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
                Provider initiation only reserves funds. A verified provider success or independently approved manual bank record posts the ledger debit.
              </p>
            </div> */}
      {/* <div className="flex flex-wrap gap-2">
              <Link to="/system-configs" className="btn-secondary inline-flex items-center justify-center">
                Disbursement settings
              </Link>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => runPreviewMutation.mutate()}
                disabled={runPreviewMutation.isPending}
              >
                {runPreviewMutation.isPending ? 'Preparing…' : 'Preview run'}
              </button>
              {canManage ? (
                <button type="button" className="btn-red" onClick={() => setActionDialog({ kind: 'execute' })}>
                  Execute run
                </button>
              ) : null}
            </div> */}
      {/* </div> */}
      {/* </DataCardHeader> */}

      <MetricsGrid gridSize={5}>
        <MetricCard
          label="Disbursement records"
          value={(payoutsQuery.data?.totalCount ?? 0).toLocaleString()}
          note={
            <span className="max-sm:hidden">matching the current filters</span>
          }
        />
        <MetricCard
          label="Needs attention"
          value={
            reviewQuery.data
              ? reviewQuery.data.totalCount.toLocaleString()
              : '—'
          }
          note={<span className="max-sm:hidden">review-required payouts</span>}
        />
        <MetricCard
          label="Successful payouts"
          value={formatMoney(totalSucceededMwk)}
          note={
            <span className="max-sm:hidden">
              {bounds.fromUtc || bounds.toUtc
                ? `${totalSucceededCount.toLocaleString()} payouts in selected period`
                : `${totalSucceededCount.toLocaleString()} all-time payouts`}
            </span>
          }
        />
        <MetricCard
          label="Payment Provider Account Balance"
          value={
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <span>
                {payChanguBalance?.mainBalance == null
                  ? '—'
                  : formatMoney(
                      payChanguBalance.mainBalance,
                      payChanguBalance.currency || 'MWK',
                    )}
              </span>
              <StatusPill
                status={payChanguBalance?.healthStatus ?? 'unavailable'}
              >
                {payChanguBalanceQuery.isLoading
                  ? 'Checking'
                  : payChanguBalance?.healthStatus === 'insufficient'
                    ? 'Low balance'
                    : payChanguBalance?.healthStatus === 'healthy'
                      ? 'Healthy'
                      : 'Unavailable'}
              </StatusPill>
            </span>
          }
          note={
            <span className="max-sm:hidden">
              {payChanguBalance
                ? `mature today: ${formatMoney(payChanguBalance.matureDriverBalancesMwk)}`
                : 'checking mature balances.'}
            </span>
          }
          onClick={() => setFundingOpen(true)}
        />
        <MetricCard
          label="Manual queue"
          value={pendingImports.toLocaleString()}
          note={<span className="max-sm:hidden">awaiting manual approval</span>}
        />
      </MetricsGrid>

      {/* <DataCard>
      </DataCard> */}

      {activeTab === 'disbursements' ? (
        <DataCard>
          <DataCardHeader>
            <div className="flex flex-col gap-2 xl:flex-row xl:items-start xl:justify-between">
              <div>
                <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                  Disbursement feed
                </h2>
                <p className="text-xs text-muted-foreground">
                  Inspect automated and manual driver payouts through the shared
                  state model.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <SelectorMenu
                  menuRef={sourceMenu.menuRef}
                  isOpen={sourceMenu.isOpen}
                  multiple
                  selectedValue={source}
                  options={sourceOptions}
                  onToggle={sourceMenu.toggleMenu}
                  onSelect={(value) => {
                    setSource(value);
                    setPage(1);
                  }}
                  variant="compact"
                  showDescriptions
                />
                <SelectorMenu
                  menuRef={statusMenu.menuRef}
                  isOpen={statusMenu.isOpen}
                  multiple
                  selectedValue={status}
                  options={statusOptions}
                  onToggle={statusMenu.toggleMenu}
                  onSelect={(value) => {
                    setStatus(value);
                    setPage(1);
                  }}
                  variant="compact"
                  showDescriptions
                />
                <SelectorMenu
                  menuRef={methodMenu.menuRef}
                  isOpen={methodMenu.isOpen}
                  multiple
                  selectedValue={method}
                  options={methodOptions}
                  onToggle={methodMenu.toggleMenu}
                  onSelect={(value) => {
                    setMethod(value);
                    setPage(1);
                  }}
                  variant="compact"
                  showDescriptions
                />
              </div>
            </div>
            <AdminPeriodSelector
              label="Date disbursed"
              value={period}
              onChange={(next) => {
                setPeriod(next);
                setPage(1);
              }}
            />
          </DataCardHeader>

          {bounds.error ? null : payoutsQuery.isLoading ? (
            <DataState
              kind="loading"
              label="Loading disbursements…"
            />
          ) : payoutItems.length === 0 ? (
            <DataState
              kind="empty"
              title="No disbursements match these filters"
              description="Change a selector or wait for the next payout operation."
            />
          ) : (
            <ResponsiveDataSurface
              mobile={payoutItems.map((item) => {
                const id = item.id.replace('driver_disbursement:', '');
                return (
                  <div
                    key={item.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {driverNameLink(
                          item.driverId,
                          item.userName,
                          'block truncate text-sm max-sm:text-xs font-medium text-foreground',
                        )}
                        <p className="mt-0.5 text-xs capitalize text-muted-foreground">
                          {formatStatus(item.methodType)}
                        </p>
                      </div>
                      <StatusPill status={item.status}>
                        {formatStatus(item.status)}
                      </StatusPill>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div>
                        <div className="admin-mobile-stat-label">Amount</div>
                        <div className="admin-mobile-stat-value font-medium">
                          {formatMoney(item.amount, item.currency)}
                        </div>
                      </div>
                      <div>
                        <div className="admin-mobile-stat-label">
                          Date disbursed
                        </div>
                        <div className="admin-mobile-stat-value font-mono">
                          {formatDate(item.disbursedAt)}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                      <span className="truncate pr-3 text-xs text-muted-foreground">
                        {item.reference ?? 'No provider reference'}
                      </span>
                      <RowActionsMenu
                        items={disbursementActions(id, item.status)}
                      />
                    </div>
                  </div>
                );
              })}
              desktop={
                <TableSurface>
                  <StandardTable
                    id="disbursement-feed"
                    sortMode="server"
                    sort={payoutSort}
                    onSortChange={(next) => {
                      setPayoutSort(next);
                      setPage(1);
                    }}
                  >
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell
                          sortKey="driver"
                          className="w-[172px]"
                        >
                          Driver
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="method"
                          className="w-[120px]"
                        >
                          Payment method
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="status"
                          className="w-[120px]"
                        >
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="reference"
                          className="w-[248px]"
                        >
                          Reference
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="amount"
                          numeric
                          className="w-[150px]"
                        >
                          Amount
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="disbursed_at"
                          className="w-[160px]"
                        >
                          Date disbursed
                        </StandardHeadCell>
                        <StandardActionsHead />
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-card">
                      {payoutItems.map((item) => {
                        const id = item.id.replace('driver_disbursement:', '');
                        return (
                          <tr
                            key={item.id}
                            className="cursor-pointer hover:bg-muted/40"
                            onClick={() =>
                              item.kind === 'driver_payout' &&
                              openDisbursement(id)
                            }
                          >
                            <td
                              data-sort-type="text"
                              data-sort-value={item.userName ?? ''}
                              className="px-4 py-2"
                            >
                              {driverNameLink(item.driverId, item.userName)}
                              <div className="text-xs font-mono text-muted-foreground">
                                {formatDate(item.createdAt)}
                              </div>
                            </td>
                            <td className="px-4 py-2 text-xs capitalize text-muted-foreground">
                              {formatStatus(item.methodType)}
                            </td>
                            <td className="px-4 py-2">
                              <StatusPill status={item.status}>
                                {formatStatus(item.status)}
                              </StatusPill>
                            </td>
                            <td className="truncate px-4 py-2 text-xs text-muted-foreground">
                              {item.reference ?? '—'}
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-xs font-medium text-foreground`}
                            >
                              {formatMoney(item.amount, item.currency)}
                            </td>
                            <td
                              data-sort-type="date"
                              data-sort-value={item.disbursedAt ?? ''}
                              className="px-4 py-2 text-xs font-mono"
                            >
                              {formatDate(item.disbursedAt)}
                            </td>
                            <StandardActionsCell>
                              <RowActionsMenu
                                items={disbursementActions(id, item.status)}
                              />
                            </StandardActionsCell>
                          </tr>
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
            onNext={() =>
              setPage((current) => Math.min(totalPages, current + 1))
            }
            summary={`${(payoutsQuery.data?.totalCount ?? 0).toLocaleString()} disbursements`}
          />
        </DataCard>
      ) : null}

      {activeTab === 'review' ? (
        <DataCard>
          <DataCardHeader>
            <h2 className="admin-text-section">Requires review</h2>
            <p className="text-xs text-muted-foreground">
              Open a payout to see its review reason and provider attempt
              history.
            </p>
          </DataCardHeader>
          {reviewQuery.isLoading ? (
            <DataState
              kind="loading"
              label="Loading review queue…"
            />
          ) : reviewQuery.isError ? (
            <DataState
              kind="error"
              message="The review queue could not be loaded."
              onRetry={() => void reviewQuery.refetch()}
            />
          ) : !reviewQuery.data?.items.length ? (
            <DataState
              kind="empty"
              title="No payouts require review"
            />
          ) : (
            <ResponsiveDataSurface
              mobile={reviewQuery.data.items.map((item) => {
                const id = item.id.replace('driver_disbursement:', '');
                return (
                  <div
                    key={item.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium">
                        {item.userName}
                      </span>
                      <StatusPill status={item.status}>
                        {formatStatus(item.status)}
                      </StatusPill>
                    </div>
                    <p className="mt-2 text-xs">
                      {formatMoney(item.amount, item.currency)} · Last payout
                      event {formatDate(item.createdAt)}
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => openDisbursement(id)}
                      >
                        View reason and attempts
                      </button>
                      <RowActionsMenu
                        items={disbursementActions(id, item.status)}
                      />
                    </div>
                  </div>
                );
              })}
              desktop={
                <TableSurface>
                  <StandardTable>
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell sortable={false}>
                          Driver
                        </StandardHeadCell>
                        <StandardHeadCell sortable={false}>
                          Reference
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortable={false}
                          numeric
                        >
                          Amount
                        </StandardHeadCell>
                        <StandardHeadCell sortable={false}>
                          Last payout event
                        </StandardHeadCell>
                        <StandardActionsHead />
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-card">
                      {reviewQuery.data.items.map((item) => {
                        const id = item.id.replace('driver_disbursement:', '');
                        return (
                          <tr key={item.id}>
                            <td className="px-4 py-2">
                              <button
                                type="button"
                                className={LINK_STYLE_1}
                                onClick={() =>
                                  openDisbursement(id)
                                }
                              >
                                {item.userName}
                              </button>
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {item.reference ?? '—'}
                            </td>
                            <td className={`px-4 py-2 ${TABLE_NUMERIC_CELL}`}>
                              {formatMoney(item.amount, item.currency)}
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {formatDate(item.createdAt)}
                            </td>
                            <StandardActionsCell>
                              <RowActionsMenu
                                items={disbursementActions(id, item.status)}
                              />
                            </StandardActionsCell>
                          </tr>
                        );
                      })}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )}
          {reviewQuery.data ? (
            <DataPagination
              page={reviewPage}
              totalPages={Math.max(
                1,
                Math.ceil(reviewQuery.data.totalCount / PAGE_SIZE),
              )}
              canPrev={reviewPage > 1}
              canNext={
                reviewPage < Math.ceil(reviewQuery.data.totalCount / PAGE_SIZE)
              }
              onPrev={() =>
                setReviewPage((current) => Math.max(1, current - 1))
              }
              onNext={() => setReviewPage((current) => current + 1)}
              summary={`${reviewQuery.data.totalCount.toLocaleString()} payouts require review`}
            />
          ) : null}
        </DataCard>
      ) : null}

      {activeTab === 'positions' ? (
        <DataCard>
          <DataCardHeader>
            <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                  Driver financial positions
                </h2>
                <p className="text-xs text-muted-foreground">
                  Owed means Ecoride has a positive liability to the driver.
                  Owing means the driver’s net ledger position is negative.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row w-full lg:w-auto">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setPositionSearch(positionSearchInput);
                    setPositionPage(1);
                  }}
                  className="w-full sm:w-[240px]"
                >
                  <SearchInputControl
                    value={positionSearchInput}
                    onValueChange={setPositionSearchInput}
                    onClear={() => {
                      setPositionSearch('');
                      setPositionPage(1);
                    }}
                    placeholder="Search name, email, phone"
                  />
                </form>
                <SelectorMenu
                  menuRef={positionMenu.menuRef}
                  isOpen={positionMenu.isOpen}
                  selectedLabel={selectorLabel(positionOptions, positionView)}
                  options={positionOptions}
                  onToggle={positionMenu.toggleMenu}
                  onSelect={(value) => {
                    setPositionView(value as PositionView);
                    setSelectedDriverIds(new Set());
                    setPositionPage(1);
                    setPositionSearch('');
                    setPositionSearchInput('');
                    positionMenu.closeMenu();
                  }}
                  variant="compact"
                  showDescriptions
                />
                {canManage &&
                positionView === 'owed' &&
                selectedPositionDrivers.length > 0 ? (
                  <button
                    type="button"
                    className="btn-red whitespace-nowrap"
                    onClick={() => setTargetedDrivers(selectedPositionDrivers)}
                  >
                    Disburse selected ({selectedPositionDrivers.length})
                  </button>
                ) : null}
                {canManage &&
                positionView === 'owing' &&
                selectedOwingDrivers.length > 0 ? (
                  <button
                    type="button"
                    className="btn-red whitespace-nowrap"
                    onClick={() => setForgivenessDrivers(selectedOwingDrivers)}
                  >
                    Forgive owing ({selectedOwingDrivers.length})
                  </button>
                ) : null}
              </div>
            </div>
          </DataCardHeader>

          {positionView === 'owed' ? (
            <InlineNotice tone="info">
              Long-press eligible rows to build a payout batch. You can also use
              the row checkbox or action menu. Amounts are recalculated when the
              run is submitted.
            </InlineNotice>
          ) : (
            <InlineNotice tone="warning">
              Owing balances represent money the driver owes Ecoride. They
              cannot be selected for payout.
            </InlineNotice>
          )}

          {positionsQuery.isLoading ? (
            <DataState
              kind="loading"
              label="Loading driver positions…"
            />
          ) : financialPositions.length === 0 ? (
            <DataState
              kind="empty"
              title={`No ${positionView} drivers`}
              description="The driver ledger currently has no matching positions."
            />
          ) : (
            <ResponsiveDataSurface
              mobile={financialPositions.map((driver) => {
                const selected = selectedDriverIds.has(driver.driverId);
                return (
                  <div
                    key={driver.driverId}
                    className={`admin-mobile-data-card ${selected ? 'bg-blue-50 dark:bg-blue-950/20' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {driverNameLink(
                          driver.driverId,
                          driver.driverName,
                          'block truncate text-sm max-sm:text-xs font-medium text-foreground',
                        )}
                        <p className="truncate text-xs text-muted-foreground">
                          {driver.email ? (
                            <ContactEmail email={driver.email} />
                          ) : (
                            <ContactPhone phone={driver.phone} fallbackText="No contact detail" />
                          )}
                        </p>
                      </div>
                      <StatusPill status={driver.position} />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div>
                        <div className="admin-mobile-stat-label">
                          Net position
                        </div>
                        <div className="admin-mobile-stat-value font-medium">
                          {formatMoney(Math.abs(driver.currentNetBalance))}
                        </div>
                      </div>
                      <div>
                        <div className="admin-mobile-stat-label">
                          Mature available
                        </div>
                        <div className="admin-mobile-stat-value font-medium">
                          {formatMoney(
                            Math.max(0, driver.matureAvailableBalance),
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div>
                        <div className="admin-mobile-stat-label">Immature</div>
                        <div className="admin-mobile-stat-value">
                          {driver.immatureBalance == null
                            ? '—'
                            : formatMoney(driver.immatureBalance)}
                        </div>
                      </div>
                      <div>
                        <div className="admin-mobile-stat-label">Reserved</div>
                        <div className="admin-mobile-stat-value">
                          {formatMoney(driver.pendingReservedAmount)}
                        </div>
                      </div>
                    </div>
                    {driver.pendingReservedAmount > 0 ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Reserved across active payouts.
                        {driver.pendingDisbursementId
                          ? ` Latest payout: ${driver.pendingDisbursementId}.`
                          : ''}
                      </p>
                    ) : null}
                    {!driver.eligibleForDisbursement &&
                    driver.position === 'owed' ? (
                      <p className="mt-2 text-xs text-[color:var(--status-warning-fg)]">
                        {driver.ineligibilityReason}
                      </p>
                    ) : null}
                    <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                      {positionView === 'owed' || positionView === 'owing' ? (
                        <button
                          type="button"
                          className={selected ? 'btn-blue' : 'btn-secondary'}
                          disabled={
                            positionView === 'owed'
                              ? !driver.eligibleForDisbursement
                              : driver.position !== 'owing'
                          }
                          onClick={() => toggleDriverSelection(driver)}
                        >
                          {selected ? 'Selected' : 'Select'}
                        </button>
                      ) : (
                        <span />
                      )}
                      <RowActionsMenu
                        items={[
                          {
                            label: 'View driver',
                            onSelect: () =>
                              navigate(`/drivers/${driver.driverId}`),
                          },
                          ...(canManage
                            ? [
                                {
                                  label: 'Trigger Disbursement',
                                  onSelect: () => setTargetedDrivers([driver]),
                                },
                              ]
                            : []),
                          ...((canManage &&
                            maturityRequests.current.has(driver.driverId)) ||
                          canOfferMaturityRelease(canManage, driver)
                            ? [
                                {
                                  label: 'Release immature earnings',
                                  onSelect: () => setMaturityDriver(driver),
                                },
                              ]
                            : []),
                          ...(canManage && driver.position === 'owing'
                            ? [
                                {
                                  label: 'Forgive owing balance',
                                  onSelect: () =>
                                    setForgivenessDrivers([driver]),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </div>
                  </div>
                );
              })}
              desktop={
                <TableSurface>
                  <StandardTable className="min-w-[1160px] text-sm max-sm:text-xs">
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell
                          sortable={false}
                          className="w-[72px]"
                        >
                          Select
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[156px]">
                          Driver
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[64px]">
                          Position
                        </StandardHeadCell>
                        <StandardHeadCell
                          numeric
                          className="w-[84px]"
                        >
                          Net balance
                        </StandardHeadCell>
                        <StandardHeadCell
                          numeric
                          className="w-[84px]"
                        >
                          Available
                        </StandardHeadCell>
                        <StandardHeadCell numeric>Immature</StandardHeadCell>
                        <StandardHeadCell numeric>Reserved</StandardHeadCell>
                        <StandardHeadCell className="w-[112px]">
                          Payout method
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[212px]">
                          Eligibility
                        </StandardHeadCell>
                        <StandardActionsHead />
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-card">
                      {financialPositions.map((driver) => {
                        const selected = selectedDriverIds.has(driver.driverId);
                        return (
                          <LongPressTableRow
                            key={driver.driverId}
                            className={`${selected ? 'bg-blue-50 dark:bg-blue-950/20' : 'hover:bg-muted/40'} ${driver.eligibleForDisbursement && positionView === 'owed' ? 'cursor-pointer' : ''}`}
                            onLongPress={() => toggleDriverSelection(driver)}
                          >
                            <td className="px-4 py-2">
                              <InputControl
                                type="checkbox"
                                aria-label={`Select ${driver.driverName}`}
                                checked={selected}
                                disabled={
                                  positionView === 'owed'
                                    ? !driver.eligibleForDisbursement
                                    : positionView !== 'owing' ||
                                      driver.position !== 'owing'
                                }
                                onChange={() => toggleDriverSelection(driver)}
                              />
                            </td>
                            <td className="px-4 py-2">
                              {driverNameLink(
                                driver.driverId,
                                driver.driverName,
                              )}
                              <div className="truncate text-xs text-muted-foreground">
                                {driver.email ? (
                                  <ContactEmail email={driver.email} />
                                ) : (
                                  <ContactPhone phone={driver.phone} fallbackText="—" />
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2">
                              <StatusPill status={driver.position} />
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-xs font-medium`}
                            >
                              {formatMoney(Math.abs(driver.currentNetBalance))}
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-xs font-medium`}
                            >
                              {formatMoney(
                                Math.max(0, driver.matureAvailableBalance),
                              )}
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-xs`}
                            >
                              {driver.immatureBalance == null
                                ? '—'
                                : formatMoney(driver.immatureBalance)}
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-xs`}
                            >
                              {formatMoney(driver.pendingReservedAmount)}
                              {driver.pendingReservedAmount > 0 ? (
                                <div className="text-muted-foreground">
                                  {driver.pendingDisbursementId
                                    ? `Active payouts · latest: ${driver.pendingDisbursementId}`
                                    : 'Active payouts'}
                                </div>
                              ) : null}
                            </td>
                            <td className="truncate px-4 py-2 text-xs capitalize text-muted-foreground">
                              {driver.payoutMethodType ? (
                                <>
                                  {formatStatus(driver.payoutMethodType)}{' '}
                                  {driver.payoutMethodMasked && (
                                    <PayoutAccountNumber
                                      target={{
                                        kind: 'driver',
                                        id: driver.driverId,
                                      }}
                                      masked={driver.payoutMethodMasked}
                                      methodType={driver.payoutMethodType}
                                    />
                                  )}
                                </>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {driver.eligibleForDisbursement ? (
                                <span className="font-medium text-[color:var(--status-success-fg)]">
                                  Eligible
                                </span>
                              ) : (
                                <span className="text-[color:var(--status-warning-fg)]">
                                  {driver.ineligibilityReason ?? 'Not eligible'}
                                </span>
                              )}
                            </td>
                            <StandardActionsCell>
                              <RowActionsMenu
                                items={[
                                  {
                                    label: 'View driver',
                                    onSelect: () =>
                                      navigate(`/drivers/${driver.driverId}`),
                                  },
                                  ...(canManage
                                    ? [
                                        {
                                          label: 'Trigger Disbursement',
                                          onSelect: () =>
                                            setTargetedDrivers([driver]),
                                        },
                                      ]
                                    : []),
                                  ...((canManage &&
                                    maturityRequests.current.has(
                                      driver.driverId,
                                    )) ||
                                  canOfferMaturityRelease(canManage, driver)
                                    ? [
                                        {
                                          label: 'Release immature earnings',
                                          onSelect: () =>
                                            setMaturityDriver(driver),
                                        },
                                      ]
                                    : []),
                                  ...(canManage && driver.position === 'owing'
                                    ? [
                                        {
                                          label: 'Forgive owing balance',
                                          onSelect: () =>
                                            setForgivenessDrivers([driver]),
                                        },
                                      ]
                                    : []),
                                ]}
                              />
                            </StandardActionsCell>
                          </LongPressTableRow>
                        );
                      })}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )}
          <DataPagination
            page={positionPage}
            totalPages={Math.max(
              1,
              Math.ceil((positionsQuery.data?.totalCount ?? 0) / PAGE_SIZE),
            )}
            canPrev={positionPage > 1}
            canNext={
              positionPage <
              Math.max(
                1,
                Math.ceil((positionsQuery.data?.totalCount ?? 0) / PAGE_SIZE),
              )
            }
            onPrev={() =>
              setPositionPage((current) => Math.max(1, current - 1))
            }
            onNext={() =>
              setPositionPage((current) =>
                Math.min(
                  Math.max(
                    1,
                    Math.ceil(
                      (positionsQuery.data?.totalCount ?? 0) / PAGE_SIZE,
                    ),
                  ),
                  current + 1,
                ),
              )
            }
            summary={`${(positionsQuery.data?.totalCount ?? 0).toLocaleString()} positions`}
          />
        </DataCard>
      ) : null}

      {activeTab === 'batches' ? (
        <DataCard>
          <DataCardHeader>
            <div>
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                Payout batches
              </h2>
              <p className="text-xs text-muted-foreground">
                Scheduled windows, reserved totals, and verified outcomes.
              </p>
            </div>
          </DataCardHeader>
          {batchesQuery.isLoading ? (
            <DataState
              kind="loading"
              label="Loading payout batches…"
            />
          ) : batches.length === 0 ? (
            <DataState
              kind="empty"
              title="No payout batches yet"
              description="Preview a run before creating the first batch."
            />
          ) : (
            <ResponsiveDataSurface
              mobile={batches.map((batch) => (
                <button
                  type="button"
                  key={batch.id}
                  className="admin-mobile-data-card w-full text-left"
                  onClick={() => loadBatchMutation.mutate(batch.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm max-sm:text-xs font-medium text-foreground">
                        {batch.cadence} payout
                      </p>
                      <p className="text-xs font-mono text-muted-foreground">
                        {formatDate(batch.windowEndUtc)}
                      </p>
                    </div>
                    <StatusPill status={batch.status}>
                      {formatStatus(batch.status)}
                    </StatusPill>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div>
                      <div className="admin-mobile-stat-label">Drivers</div>
                      <div className="admin-mobile-stat-value">
                        {batch.eligibleDriverCount}
                      </div>
                    </div>
                    <div>
                      <div className="admin-mobile-stat-label">Paid</div>
                      <div className="admin-mobile-stat-value">
                        {formatMoney(batch.totalSucceededMwk)}
                      </div>
                    </div>
                    <div>
                      <div className="admin-mobile-stat-label">Failed</div>
                      <div className="admin-mobile-stat-value">
                        {formatMoney(batch.totalFailedMwk)}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
              desktop={
                <TableSurface>
                  <StandardTable>
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell className="w-[300px]">
                          Settlement window
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[102px]">
                          Cadence
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[126px]">
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell
                          numeric
                          className="w-[114px]"
                        >
                          Drivers in batch
                        </StandardHeadCell>
                        <StandardHeadCell
                          numeric
                          className="w-[160px]"
                        >
                          Succeeded batch value
                        </StandardHeadCell>
                        <StandardHeadCell
                          numeric
                          className="w-[160px]"
                        >
                          Failed batch value
                        </StandardHeadCell>
                        <StandardActionsHead />
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-card">
                      {batches.map((batch) => (
                        <tr
                          key={batch.id}
                          className="hover:bg-muted/40"
                        >
                          <td
                            data-sort-type="date"
                            data-sort-value={batch.windowStartUtc ?? ''}
                            className="px-4 py-2"
                          >
                            <div className="text-xs font-mono font-medium text-foreground">
                              {formatDate(batch.windowStartUtc)} –{' '}
                              {formatDate(batch.windowEndUtc)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {batch.timeZone} · delay{' '}
                              {batch.settlementDelayDaysSnapshot} days
                            </div>
                          </td>
                          <td className="px-4 py-2 text-xs capitalize text-muted-foreground">
                            {batch.cadence}
                          </td>
                          <td className="px-4 py-2">
                            <StatusPill status={batch.status}>
                              {formatStatus(batch.status)}
                            </StatusPill>
                          </td>
                          <td
                            className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-xs font-medium`}
                          >
                            {batch.eligibleDriverCount}
                          </td>
                          <td
                            className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-xs font-medium text-[color:var(--status-success-fg)]`}
                          >
                            {formatMoney(batch.totalSucceededMwk)}
                          </td>
                          <td
                            className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-xs font-medium text-[color:var(--status-danger-fg)]`}
                          >
                            {formatMoney(batch.totalFailedMwk)}
                          </td>
                          <StandardActionsCell>
                            <RowActionsMenu
                              items={[
                                {
                                  label: 'View batch',
                                  onSelect: () =>
                                    loadBatchMutation.mutate(batch.id),
                                },
                              ]}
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
      ) : null}

      {activeTab === 'manual' ? (
        <div className="space-y-4">
          <DataCard>
            <DataCardHeader>
              <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                    Manual bank disbursement CSV
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Download the versioned template, validate the upload, then
                    complete independent approval.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void downloadManualDisbursementTemplate()}
                  >
                    Download template
                  </button>
                  {canManage ? (
                    <button
                      type="button"
                      className="btn-blue"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Upload CSV
                    </button>
                  ) : null}
                  <InputControl
                    ref={fileInputRef}
                    className="hidden"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) uploadMutation.mutate(file);
                      event.currentTarget.value = '';
                    }}
                  />
                </div>
              </div>
            </DataCardHeader>
            <BorderedPageSection
              dividers="both"
              padding="none"
              divideCells
              className="grid md:grid-cols-3"
            >
              <div className="py-3 md:px-4 md:first:pl-0 md:last:pr-0">
                <div className="text-xs font-medium text-foreground">
                  1. Validate
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Uploading previews rows without changing balances.
                </div>
              </div>
              <div className="py-3 md:px-4 md:first:pl-0 md:last:pr-0">
                <div className="text-xs font-medium text-foreground">
                  2. Submit
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Only a fully valid import can enter the approval queue.
                </div>
              </div>
              <div className="py-3 md:px-4 md:first:pl-0 md:last:pr-0">
                <div className="text-xs font-medium text-foreground">
                  3. Approve
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  A separate super administrator posts ledger debits.
                </div>
              </div>
            </BorderedPageSection>
          </DataCard>

          {selectedImport ? (
            <DataCard>
              <DataCardHeader>
                <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="admin-text-section">
                        {selectedImport.fileName}
                      </h3>
                      <StatusPill status={selectedImport.status}>
                        {formatStatus(selectedImport.status)}
                      </StatusPill>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {selectedImport.validRows} valid ·{' '}
                      {selectedImport.invalidRows} invalid ·{' '}
                      {formatMoney(selectedImport.totalAmountMwk)}
                    </p>
                  </div>
                  {canManage ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedImport.status === 'preview' ? (
                        <button
                          type="button"
                          className="btn-blue"
                          disabled={
                            selectedImport.invalidRows > 0 ||
                            submitMutation.isPending
                          }
                          onClick={() =>
                            submitMutation.mutate(selectedImport.id)
                          }
                        >
                          Submit for approval
                        </button>
                      ) : null}
                      {selectedImport.status === 'submitted' ? (
                        <>
                          <button
                            type="button"
                            className="btn-green"
                            onClick={() =>
                              approveMutation.mutate(selectedImport.id)
                            }
                          >
                            Approve and post
                          </button>
                          <button
                            type="button"
                            className="btn-secondary text-red-700"
                            onClick={() =>
                              setActionDialog({
                                kind: 'reject-import',
                                id: selectedImport.id,
                              })
                            }
                          >
                            Reject
                          </button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setSelectedImport(null)}
                      >
                        Close preview
                      </button>
                    </div>
                  ) : null}
                </div>
              </DataCardHeader>
              <ResponsiveDataSurface
                className="border-0 bg-transparent shadow-none"
                mobile={selectedImport.rows.map((row) => (
                  <div
                    key={row.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {driverNameLink(
                          row.driverId,
                          row.driverName ?? row.driverId ?? 'Unresolved driver',
                          'block break-words text-xs font-medium',
                        )}
                        <p className="admin-mobile-stat-label break-words">
                          {row.bankName} · {row.maskedAccountNumber}
                        </p>
                      </div>
                      <p className="admin-mobile-stat-value shrink-0 font-medium">
                        {formatMoney(row.amountMwk)}
                      </p>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Row</p>
                        <p className="admin-mobile-stat-value">
                          {row.rowNumber}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">
                          Bank reference
                        </p>
                        <p className="admin-mobile-stat-value break-all">
                          {row.bankTransactionReference}
                        </p>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <p className="admin-mobile-stat-label">Validation</p>
                        {row.isValid ? (
                          <p className="admin-mobile-stat-value font-medium text-[color:var(--status-success-fg)]">
                            Valid
                          </p>
                        ) : (
                          <p className="admin-mobile-stat-value break-words text-[color:var(--status-danger-fg)]">
                            {row.validationErrors.join('; ')}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                desktop={
                  <TableSurface>
                    <StandardTable>
                      <StandardTableHead>
                        <tr>
                          <StandardHeadCell className="w-[70px]">
                            Row
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[230px]">
                            Driver
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[210px]">
                            Bank reference
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[300px]">
                            Validation
                          </StandardHeadCell>
                          <StandardHeadCell
                            numeric
                            className="w-[150px]"
                          >
                            Amount
                          </StandardHeadCell>
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border bg-card">
                        {selectedImport.rows.map((row) => (
                          <tr key={row.id}>
                            <td className="px-4 py-2 text-xs text-muted-foreground">
                              {row.rowNumber}
                            </td>
                            <td className="px-4 py-2">
                              {driverNameLink(
                                row.driverId,
                                row.driverName ??
                                  row.driverId ??
                                  'Unresolved driver',
                              )}
                              <div className="text-xs text-muted-foreground">
                                {row.bankName} · {row.maskedAccountNumber}
                              </div>
                            </td>
                            <td className="px-4 py-2 text-xs text-muted-foreground">
                              {row.bankTransactionReference}
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {row.isValid ? (
                                <span className="font-medium text-[color:var(--status-success-fg)]">
                                  Valid
                                </span>
                              ) : (
                                <span className="text-[color:var(--status-danger-fg)]">
                                  {row.validationErrors.join('; ')}
                                </span>
                              )}
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-sm max-sm:text-xs font-medium`}
                            >
                              {formatMoney(row.amountMwk)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                }
              />
            </DataCard>
          ) : null}

          <DataCard>
            <DataCardHeader>
              <div>
                <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                  Import history
                </h2>
                <p className="text-xs text-muted-foreground">
                  Validation, submission, approval, and rejection history for
                  manual records.
                </p>
              </div>
            </DataCardHeader>
            {importsQuery.isLoading ? (
              <DataState
                kind="loading"
                label="Loading manual imports…"
              />
            ) : imports.length === 0 ? (
              <DataState
                kind="empty"
                title="No manual imports yet"
              />
            ) : (
              <ResponsiveDataSurface
                mobile={imports.map((item) => (
                  <div
                    key={item.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm max-sm:text-xs font-medium">
                          {item.fileName}
                        </p>
                        <p className="text-xs font-mono text-muted-foreground">
                          {formatDate(item.createdAt)}
                        </p>
                      </div>
                      <StatusPill status={item.status}>
                        {formatStatus(item.status)}
                      </StatusPill>
                    </div>
                    <div className="mt-3 flex items-end justify-between gap-2">
                      <div className="text-xs text-muted-foreground">
                        {item.totalRows} rows ·{' '}
                        {formatMoney(item.totalAmountMwk)}
                      </div>
                      <RowActionsMenu
                        items={[
                          {
                            label: 'View import',
                            onSelect: () => loadImportMutation.mutate(item.id),
                          },
                        ]}
                      />
                    </div>
                  </div>
                ))}
                desktop={
                  <TableSurface>
                    <StandardTable>
                      <StandardTableHead>
                        <tr>
                          <StandardHeadCell className="w-[300px]">
                            File
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[150px]">
                            Status
                          </StandardHeadCell>
                          <StandardHeadCell
                            numeric
                            className="w-[120px]"
                          >
                            Rows
                          </StandardHeadCell>
                          <StandardHeadCell
                            numeric
                            className="w-[170px]"
                          >
                            Amount
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[220px]">
                            Uploaded by
                          </StandardHeadCell>
                          <StandardActionsHead />
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border bg-card">
                        {imports.map((item) => (
                          <tr
                            key={item.id}
                            className="hover:bg-muted/40"
                          >
                            <td
                              data-sort-type="text"
                              data-sort-value={item.fileName}
                              className="px-4 py-2"
                            >
                              <div className="text-sm max-sm:text-xs font-medium">
                                {item.fileName}
                              </div>
                              <div className="text-xs font-mono text-muted-foreground">
                                {formatDate(item.createdAt)}
                              </div>
                            </td>
                            <td className="px-4 py-2">
                              <StatusPill status={item.status}>
                                {formatStatus(item.status)}
                              </StatusPill>
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-sm max-sm:text-xs`}
                            >
                              {item.totalRows}
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-sm max-sm:text-xs font-medium`}
                            >
                              {formatMoney(item.totalAmountMwk)}
                            </td>
                            <td className="px-4 py-2 text-xs text-muted-foreground">
                              {item.uploadedBy}
                            </td>
                            <StandardActionsCell>
                              <RowActionsMenu
                                items={[
                                  {
                                    label: 'View import',
                                    onSelect: () =>
                                      loadImportMutation.mutate(item.id),
                                  },
                                ]}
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
        </div>
      ) : null}

      {runPreview ? (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={() => setRunPreview(null)}
          size="xl"
        >
          <div
            className="w-full overflow-y-auto bg-card min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-border p-5 max-sm:p-4">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Payout run preview
                </p>
                <h3
                  id={panelTitleId + '-1'}
                  className="mt-1 text-lg max-sm:text-base font-medium text-foreground"
                >
                  {runPreview.eligibleDriverCount} eligible drivers ·{' '}
                  {formatMoney(runPreview.proposedTotalMwk)}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {runPreview.cadence === 'instant'
                    ? 'instant (eligible 1 minute after completion)'
                    : runPreview.cadence === 'hourly'
                      ? 'hourly (every :55)'
                      : `${runPreview.cadence} at ${runPreview.runLocalTime}`}{' '}
                  · {runPreview.timeZone} · {runPreview.settlementDelayDays}-day
                  delay
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary shrink-0"
                onClick={() => setRunPreview(null)}
              >
                Close
              </button>
            </div>
            <div className="p-5 max-sm:p-4">
              <InlineNotice
                tone={runPreview.dryRun ? 'warning' : 'error'}
                className="mb-4"
              >
                {runPreview.dryRun
                  ? 'Dry-run mode is active. Executing will not contact our payment provider.'
                  : 'Live provider submission is enabled. Review candidates and configured limits carefully.'}
              </InlineNotice>
              <ResponsiveDataSurface
                className="border-0 bg-transparent shadow-none"
                mobile={previewEligibleCandidates.map((candidate) => (
                  <div
                    key={candidate.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {driverNameLink(
                          candidate.id,
                          candidate.name,
                          'block break-words text-xs font-medium',
                        )}
                      </div>
                      <p className="admin-mobile-stat-value shrink-0 font-medium">
                        {formatMoney(candidate.proposedAmountMwk)}
                      </p>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">
                          Mature balance
                        </p>
                        <p className="admin-mobile-stat-value">
                          {formatMoney(candidate.matureAvailableBalance)}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Reserved</p>
                        <p className="admin-mobile-stat-value">
                          {formatMoney(candidate.pendingReservedAmount)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
                desktop={
                  <TableSurface>
                    <StandardTable>
                      <StandardTableHead>
                        <tr>
                          <StandardHeadCell className="w-[280px]">
                            Driver
                          </StandardHeadCell>
                          <StandardHeadCell
                            numeric
                            className="w-[170px]"
                          >
                            Mature balance
                          </StandardHeadCell>
                          <StandardHeadCell
                            numeric
                            className="w-[170px]"
                          >
                            Reserved
                          </StandardHeadCell>
                          <StandardHeadCell
                            numeric
                            className="w-[170px]"
                          >
                            Proposed payout
                          </StandardHeadCell>
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border">
                        {previewEligibleCandidates.map((candidate) => (
                          <tr key={candidate.id}>
                            <td className="px-4 py-2">
                              {driverNameLink(
                                candidate.id,
                                candidate.name,
                                'text-sm max-sm:text-xs font-medium',
                              )}
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-sm max-sm:text-xs`}
                            >
                              {formatMoney(candidate.matureAvailableBalance)}
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-sm max-sm:text-xs`}
                            >
                              {formatMoney(candidate.pendingReservedAmount)}
                            </td>
                            <td
                              className={`px-4 py-2 ${TABLE_NUMERIC_CELL} text-sm max-sm:text-xs font-medium`}
                            >
                              {formatMoney(candidate.proposedAmountMwk)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                }
              />
              {previewEligibleCandidates.length === 0 ? (
                <DataState
                  kind="empty"
                  title="No drivers are currently eligible."
                />
              ) : null}
            </div>
          </div>
        </AdminSidePanel>
      ) : null}

      {maturityDriver && canManage ? (
        <DriverMaturityReleaseDialog
          driver={maturityDriver}
          pendingRequest={
            maturityRequests.current.get(maturityDriver.driverId) ?? null
          }
          onRequestChange={(request) => {
            if (request)
              maturityRequests.current.set(maturityDriver.driverId, request);
            else maturityRequests.current.delete(maturityDriver.driverId);
          }}
          onClose={() => setMaturityDriver(null)}
          onApplied={async () => {
            setMaturityDriver(null);
            setOperationMessage(
              'Immature earnings released. Existing payout controls still apply.',
            );
            await invalidate();
            if (runPreview) {
              setRunPreview(null);
              runPreviewMutation.mutate();
            }
          }}
        />
      ) : null}

      {targetedDrivers ? (
        <TargetedDisbursementDialog
          drivers={targetedDrivers}
          onClose={() => setTargetedDrivers(null)}
          onCompleted={(message) => {
            setOperationMessage(message);
            setSelectedDriverIds(new Set());
          }}
        />
      ) : null}

      {forgivenessDrivers ? (
        <DriverOwingForgivenessDialog
          drivers={forgivenessDrivers}
          onClose={() => setForgivenessDrivers(null)}
          onApplied={(operation) => {
            setForgivenessDrivers(null);
            setSelectedDriverIds(new Set());
            setOperationMessage(
              `Forgave ${operation.driverCount} driver${operation.driverCount === 1 ? '' : 's'} owing ${formatMoney(operation.totalAmountMwk)}.`,
            );
            void invalidate();
          }}
        />
      ) : null}

      {selectedDisbursement ? (
        <AdminSidePanel
          labelledBy={panelTitleId + '-2'}
          onClose={() => setSelectedDisbursementId(null)}
          size="lg"
        >
          <aside
            className="flex h-full min-h-full w-full flex-col bg-card p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <BorderedPageSection
              dividers="bottom"
              padding="none"
              className="flex items-start justify-between gap-2 pb-4 [--page-gutter:1rem]"
            >
              <div className="min-w-0">
                <h3
                  id={panelTitleId + '-2'}
                  className="mt-1"
                >
                  {driverNameLink(
                    selectedDisbursement.driverId,
                    selectedDisbursement.driverName,
                    'text-lg max-sm:text-base font-medium',
                  )}
                </h3>
                <p className="text-sm max-sm:text-xs text-muted-foreground">
                  <PayoutAccountNumber
                    target={{
                      kind: 'disbursement',
                      id: selectedDisbursement.id,
                    }}
                    masked={selectedDisbursement.maskedAccountNumber}
                    methodType={selectedDisbursement.methodType}
                  />{' '}
                  · {formatStatus(selectedDisbursement.methodType)}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary shrink-0"
                onClick={() => setSelectedDisbursementId(null)}
              >
                Close
              </button>
            </BorderedPageSection>

            {disbursementActionMutation.variables?.id ===
            selectedDisbursement.id ? (
              disbursementActionMutation.isPending ? (
                <InlineNotice tone="info">Updating payout…</InlineNotice>
              ) : disbursementActionMutation.isError ? (
                <InlineNotice tone="error">
                  The payout action could not be completed. Try again.
                </InlineNotice>
              ) : disbursementActionMutation.isSuccess &&
                disbursementActionMutation.variables.action !== 'restart' ? (
                <InlineNotice tone="success">
                  Disbursement is now{' '}
                  {formatStatus(selectedDisbursement.status)}.
                </InlineNotice>
              ) : null
            ) : null}

            <section aria-labelledby="disbursment-details-heading">
              <h3
                id="disbursement-details-heading"
                className={`pt-5 ${HEADING_CLASS}`}
              >
                Disbursement Details
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <MetricCard
                  label="Amount"
                  value={formatMoney(selectedDisbursement.amountMwk)}
                />
                <MetricCard
                  label="Status"
                  value={
                    <span className="capitalize">
                      {formatStatus(selectedDisbursement.status)}
                    </span>
                  }
                />
                <MetricCard
                  label="Source"
                  value={
                    <span className="capitalize">
                      {formatStatus(selectedDisbursement.source)}
                    </span>
                  }
                />
                <MetricCard
                  label="Reference"
                  value={
                    <span className="break-all text-sm max-sm:text-xs">
                      {selectedDisbursement.bankTransactionReference ??
                        selectedDisbursement.providerReference ??
                        '—'}
                    </span>
                  }
                />
              </div>
            </section>
            {payoutDetailQuery.isRefetchError ? (
              <InlineNotice tone="warning" className="mt-4">
                Could not refresh. Showing the last confirmed payout details.
              </InlineNotice>
            ) : null}
            {retryAt ? (
              <InlineNotice
                tone="info"
                className="mt-4"
                title={
                  retryDue ? 'Automatic retry due' : 'Automatic retry scheduled'
                }
              >
                {retryDue
                  ? `Waiting for the payout worker. Scheduled for ${formatDate(retryAt)}.`
                  : formatDate(retryAt)}
              </InlineNotice>
            ) : payoutAwaitingVerification(selectedDisbursement) ? (
              <InlineNotice
                tone="info"
                className="mt-4"
                title={
                  latestAttempt &&
                  ['submitted', 'processing'].includes(latestAttempt.status)
                    ? `Attempt ${latestAttempt.attemptNumber} ${latestAttempt.status}`
                    : 'Provider verification pending'
                }
              >
                This payout’s amount stays reserved during verification. Other
                mature earnings can be paid separately.
              </InlineNotice>
            ) : null}
            {(selectedDisbursement.failureCode ||
              selectedDisbursement.failureMessage) &&
            !(retryAt &&
              selectedDisbursement.failureCode === 'automatic_retry_restarted') ? (
              <InlineNotice
                tone="warning"
                className="mt-4"
                title={
                  selectedDisbursement.failureCode
                    ? formatStatus(selectedDisbursement.failureCode)
                    : 'Provider update'
                }
              >
                {selectedDisbursement.failureMessage}
              </InlineNotice>
            ) : null}
            <h4
              id={`${panelTitleId}-provider-attempts`}
              className={`pt-5 ${HEADING_CLASS}`}
            >
              Provider Attempts
            </h4>
            <ProviderAttemptsTable
              attempts={providerAttempts}
              labelledBy={`${panelTitleId}-provider-attempts`}
            />
            {canManage &&
            (selectedDisbursement.failureCode === 'operator_released_hold' ||
              [
                'submitted',
                'processing',
                'unknown',
                'requires_review',
                'failed',
                'succeeded',
              ].includes(selectedDisbursement.status)) ? (
              <div className={`${PANEL_BOTTOM_STYLE} max-sm:flex-wrap`}>
                {[
                  'submitted',
                  'processing',
                  'unknown',
                  'requires_review',
                ].includes(selectedDisbursement.status) ||
                selectedDisbursement.failureCode ===
                  'operator_released_hold' ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={disbursementActionMutation.isPending}
                    onClick={() =>
                      disbursementActionMutation.mutate({
                        action: 'reconcile',
                        id: selectedDisbursement.id,
                      })
                    }
                  >
                    Reconcile now
                  </button>
                ) : null}
                {selectedDisbursement.status === 'failed' &&
                !selectedDisbursement.canRestartRetryCycle ? (
                  <button
                    type="button"
                    className="btn-blue"
                    onClick={() =>
                      disbursementActionMutation.mutate({
                        action: 'retry',
                        id: selectedDisbursement.id,
                      })
                    }
                  >
                    Retry payout
                  </button>
                ) : null}
                {selectedDisbursement.status === 'requires_review' &&
                selectedDisbursement.canResolveReview === true ? (
                  <button
                    type="button"
                    className="btn-blue"
                    onClick={() => openResolveDialog(selectedDisbursement)}
                  >
                    Resolve review
                  </button>
                ) : null}
                {selectedDisbursement.canReleaseHold === true ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={disbursementActionMutation.isPending}
                    onClick={() => {
                      dialogMutation.reset();
                      setActionDialog({
                        kind: 'release-hold',
                        id: selectedDisbursement.id,
                      });
                    }}
                  >
                    Release payout hold
                  </button>
                ) : null}
                {selectedDisbursement.canRestartRetryCycle ? (
                  <button
                    type="button"
                    className="btn-blue"
                    onClick={() =>
                      setActionDialog({
                        kind: 'restart',
                        id: selectedDisbursement.id,
                      })
                    }
                  >
                    Restart retry cycle
                  </button>
                ) : null}
                {selectedDisbursement.status === 'succeeded' ? (
                  <button
                    type="button"
                    className="btn-secondary text-red-700"
                    onClick={() =>
                      setActionDialog({
                        kind: 'reverse',
                        id: selectedDisbursement.id,
                      })
                    }
                  >
                    Reverse payout
                  </button>
                ) : null}
              </div>
            ) : null}
          </aside>
        </AdminSidePanel>
      ) : null}

      {selectedBatch ? (
        <AdminSidePanel
          labelledBy={panelTitleId + '-3'}
          onClose={() => setSelectedBatch(null)}
          size="md"
        >
          <aside
            className="h-full w-full overflow-y-auto bg-card p-5 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Payout batch
                </p>
                <h3
                  id={panelTitleId + '-3'}
                  className="mt-1 text-lg max-sm:text-base font-medium"
                >
                  {selectedBatch.scheduleKey}
                </h3>
              </div>
              <button
                type="button"
                className="btn-secondary shrink-0"
                onClick={() => setSelectedBatch(null)}
              >
                Close
              </button>
            </div>
            <div className="mt-5 divide-y divide-border border-b border-border">
              {selectedBatch.disbursements.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="flex w-full items-center justify-between gap-4 !rounded-none py-3 text-left hover:bg-muted/40"
                  onClick={() => {
                    setSelectedBatch(null);
                    openDisbursement(item.id);
                  }}
                >
                  <div>
                    <div>
                      {driverNameLink(
                        item.driverId,
                        item.driverName,
                        'text-sm max-sm:text-xs font-medium',
                      )}
                    </div>
                    <div className="text-xs capitalize text-muted-foreground">
                      {formatStatus(item.source)} ·{' '}
                      {formatStatus(item.methodType)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm max-sm:text-xs font-medium">
                      {formatMoney(item.amountMwk)}
                    </div>
                    <StatusPill status={item.status}>
                      {formatStatus(item.status)}
                    </StatusPill>
                  </div>
                </button>
              ))}
            </div>
          </aside>
        </AdminSidePanel>
      ) : null}

      {actionDialog ? (
        <AdminSidePanel
          labelledBy={panelTitleId + '-4'}
          onClose={closeActionDialog}
          closeDisabled={manualBusy || dialogPending}
          size="sm"
        >
          <div
            className="flex min-h-full w-full flex-col bg-card px-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="-mx-4 border-b border-border px-4 py-5 max-sm:py-4">
              <h3
                id={panelTitleId + '-4'}
                className="text-base font-medium text-foreground"
              >
                {actionDialog.kind === 'release-hold'
                  ? 'Release payout hold'
                  : actionDialog.kind === 'execute'
                    ? 'Execute payout run'
                    : actionDialog.kind === 'restart'
                      ? 'Restart payout retry cycle'
                      : actionDialog.kind === 'resolve'
                        ? usingManualReconciliation
                          ? 'Record an already-paid payout'
                          : 'Resolve provider review'
                        : actionDialog.kind === 'reverse'
                          ? 'Reverse successful payout'
                          : 'Reject manual import'}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {actionDialog.kind === 'release-hold'
                  ? 'This cancels the held payout and releases its reserved balance. You can then trigger a new payout from the driver’s financial position. The original charge and your reason stay in the audit history.'
                  : actionDialog.kind === 'execute'
                    ? 'The active system configuration still determines dry-run versus live provider submission.'
                    : actionDialog.kind === 'restart'
                      ? 'Restarting schedules a new automatic retry cycle. Record the reason for this audited recovery.'
                      : actionDialog.kind === 'reverse'
                        ? 'The driver will owe the payout amount, recovered from future earnings. To link the reversal to a fare dispute, reverse it from that dispute’s page.'
                        : actionDialog.kind === 'resolve'
                          ? usingManualReconciliation
                            ? 'This action is audited and requires a verification code sent to your admin email.'
                            : 'Provider confirmation is required for the selected outcome. This action is audited.'
                          : 'This financial action is audited. Record enough evidence for a later reconciliation review.'}
              </p>
            </div>
            <div className="space-y-4 py-5 max-sm:py-4">
              {(actionDialog.kind === 'resolve' ||
                actionDialog.kind === 'release-hold' ||
                actionDialog.kind === 'restart') &&
              dialogMutation.isError && dialogMutation.variables.dialog === actionDialog ? (
                <InlineNotice tone="error">
                  {actionDialog.kind === 'resolve'
                    ? getUserFacingError(
                        dialogMutation.error,
                        usingManualReconciliation
                          ? 'The manual payout could not be reconciled. Try again.'
                          : 'The payout review could not be resolved. Try again.',
                      )
                    : actionDialog.kind === 'release-hold'
                      ? getUserFacingError(
                          dialogMutation.error,
                          'The payout hold could not be released.',
                        )
                      : 'The payout action could not be completed. Check the reason and try again.'}
                </InlineNotice>
              ) : null}
              {(actionDialog.kind === 'resolve' ||
                actionDialog.kind === 'release-hold' ||
                actionDialog.kind === 'restart') &&
              dialogPending ? (
                <InlineNotice tone="info">Applying action…</InlineNotice>
              ) : null}
              {actionDialog.kind === 'resolve' && canManage ? (
                <CheckboxField
                  label="Record an already-paid payout manually"
                  checked={manualReconciliation}
                  disabled={actionDialog.manualOnly || manualBusy || dialogPending}
                  onChange={(checked) => {
                    setManualReconciliation(checked);
                    resolutionMenu.closeMenu();
                    clearManualVerification();
                    dialogMutation.reset();
                  }}
                />
              ) : null}
              {usingManualReconciliation ? (
                <>
                  <InlineNotice
                    tone="warning"
                    title="Use only after confirming the driver was paid"
                  >
                    Use your receipt even if provider details are missing or
                    differ. Wait for any active transfer to finish. This records
                    the payout as succeeded without sending money.
                  </InlineNotice>
                  <div>
                    <span className={`${FORM_LABEL_CLASS} mb-1`}>Resolution</span>
                    <p className="text-sm text-foreground">Succeeded</p>
                  </div>
                </>
              ) : null}
              {actionDialog.kind === 'resolve' && !usingManualReconciliation ? (
                <div>
                  <span className={`${FORM_LABEL_CLASS} mb-1`}>Resolution</span>
                  <SelectorMenu
                    ariaLabel="Resolution"
                    menuRef={resolutionMenu.menuRef}
                    isOpen={resolutionMenu.isOpen}
                    selectedLabel={selectorLabel(
                      resolutionOptions,
                      actionStatus,
                    )}
                    options={resolutionOptions}
                    onToggle={resolutionMenu.toggleMenu}
                    onSelect={(value) => {
                      setActionStatus(value as 'succeeded' | 'failed');
                      resolutionMenu.closeMenu();
                    }}
                    showDescriptions
                    wrapperClassName="w-full"
                  />
                </div>
              ) : null}
              {actionDialog.kind !== 'execute' ? (
                <>
                  <div>
                    <label
                      htmlFor={actionReasonId}
                      className={`${FORM_LABEL_CLASS} mb-1`}
                    >
                      Evidence and reason
                    </label>
                    <TextAreaControl
                      id={actionReasonId}
                      aria-describedby={
                        boundedActionReason
                          ? `${actionReasonId}-hint`
                          : undefined
                      }
                      aria-invalid={
                        boundedActionReason &&
                        actionReason.length > 0 &&
                        reasonBelowMinimum
                          ? true
                          : undefined
                      }
                      className="input-corporate min-h-28 py-2"
                      value={actionReason}
                      onChange={(event) => setActionReason(event.target.value)}
                      placeholder="Describe the provider evidence, bank record, or correction reason."
                      maxLength={boundedActionReason ? 500 : undefined}
                      disabled={manualEvidenceLocked}
                      required={usingManualReconciliation}
                    />
                    {boundedActionReason ? (
                      <p
                        id={`${actionReasonId}-hint`}
                        className="mt-1 text-xs text-muted-foreground"
                      >
                        {usingManualReconciliation
                          ? 'Enter up to 500 characters.'
                          : 'Enter 3–500 characters.'}
                      </p>
                    ) : null}
                  </div>
                  {actionDialog.kind === 'release-hold' ? (
                    <label className="flex items-start gap-2 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={confirmedNoTransfer}
                        onChange={(event) =>
                          setConfirmedNoTransfer(event.target.checked)
                        }
                      />
                      I looked in our payment provider’s own records and found
                      no completed or pending transfer for this payout.
                    </label>
                  ) : null}
                  {needsProviderFailure ? (
                    <label className="flex items-start gap-2 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={confirmedProviderFailed}
                        onChange={(event) =>
                          setConfirmedProviderFailed(event.target.checked)
                        }
                      />
                      Our payment provider told us that this transfer failed and
                      will not be sent.
                    </label>
                  ) : null}
                  {actionDialog.kind === 'resolve' ? (
                    <div>
                      <label
                        htmlFor={actionReferenceId}
                        className={`${FORM_LABEL_CLASS} mb-1 mt-3`}
                      >
                        {usingManualReconciliation
                          ? 'Payment receipt reference'
                          : 'Provider reference (optional)'}
                      </label>
                      <InputControl
                        id={actionReferenceId}
                        className="input-corporate"
                        placeholder={
                          usingManualReconciliation
                            ? 'Reference on the payment receipt'
                            : undefined
                        }
                        value={usingManualReconciliation ? manualReceipt : actionReference}
                        onChange={(event) =>
                          usingManualReconciliation
                            ? setManualReceipt(event.target.value)
                            : setActionReference(event.target.value)
                        }
                        maxLength={usingManualReconciliation ? 100 : undefined}
                        disabled={manualEvidenceLocked}
                        required={usingManualReconciliation}
                      />
                    </div>
                  ) : null}
                </>
              ) : null}
              {usingManualReconciliation ? (
                <div>
                  <label
                    htmlFor={paymentMethodId}
                    className={`${FORM_LABEL_CLASS} mb-1`}
                  >
                    How was the money sent?
                  </label>
                  <InputControl
                    id={paymentMethodId}
                    aria-describedby={`${paymentMethodId}-hint`}
                    className="input-corporate"
                    value={paymentMethod}
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    placeholder="e.g. mobile money or bank transfer"
                    maxLength={100}
                    disabled={manualEvidenceLocked}
                    required
                  />
                  <p
                    id={`${paymentMethodId}-hint`}
                    className="mt-1 text-xs text-muted-foreground"
                  >
                    Enter the payment method here. Put the receipt number in the
                    reference field above.
                  </p>
                </div>
              ) : null}
              {manualOtp ? (
                <div className="space-y-3">
                  <InlineNotice
                    tone="info"
                    action={{
                      label: resendSeconds > 0
                        ? `Resend in ${formatOtpCountdown(resendSeconds)}`
                        : 'Resend code',
                      onClick: requestManualVerification,
                      disabled: manualBusy || resendSeconds > 0,
                    }}
                  >
                    Enter the {OTP_LENGTH}-digit code sent to{' '}
                    <span className="font-medium">
                      {manualOtp.destinationMasked}
                    </span>.
                  </InlineNotice>
                  <OtpCodeInput
                    digits={digits}
                    onDigitsChange={setDigits}
                    autoFocusKey={manualOtp.otpId}
                    disabled={manualBusy}
                    extraClasses="otp-code-input-alt"
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      clearManualVerification();
                      dialogMutation.reset();
                    }}
                    disabled={manualBusy}
                  >
                    Edit details
                  </button>
                </div>
              ) : null}
              {usingManualReconciliation && sendManualVerification.isError ? (
                <InlineNotice tone="error">
                  {getUserFacingError(
                    sendManualVerification.error,
                    'The verification code could not be sent. Try again.',
                  )}
                </InlineNotice>
              ) : null}
            </div>
            <div className={`${PANEL_BOTTOM_STYLE} mt-auto`}>
              <button
                type="button"
                className="btn-secondary"
                onClick={closeActionDialog}
                disabled={manualBusy || dialogPending}
              >
                Cancel
              </button>
              <button
                type="button"
                className={
                  actionDialog.kind === 'execute' ||
                  actionDialog.kind === 'reverse' ||
                  actionDialog.kind === 'release-hold'
                    ? 'btn-red'
                    : 'btn-green'
                }
                disabled={
                  (actionDialog.kind !== 'execute' && !actionReasonLength) ||
                  (boundedActionReason &&
                    (reasonBelowMinimum || actionReasonLength > 500)) ||
                  (actionDialog.kind === 'release-hold' &&
                    (!confirmedNoTransfer ||
                      (needsProviderFailure && !confirmedProviderFailed))) ||
                  (manualReconciliation &&
                    (!usingManualReconciliation ||
                      !validManualEvidence ||
                      Boolean(manualOtp && digits.join('').length !== OTP_LENGTH))) ||
                  manualBusy ||
                  executeRunMutation.isPending ||
                  dialogPending ||
                  rejectMutation.isPending
                }
                onClick={submitActionDialog}
              >
                {actionDialog.kind === 'release-hold'
                  ? 'Release hold'
                  : actionDialog.kind === 'execute'
                    ? 'Execute run'
                    : actionDialog.kind === 'restart'
                      ? 'Restart retry cycle'
                      : actionDialog.kind === 'resolve'
                        ? usingManualReconciliation
                          ? sendManualVerification.isPending
                            ? 'Sending code…'
                            : dialogPending
                              ? 'Reconciling…'
                              : manualOtp
                                ? 'Reconcile manual payout'
                                : 'Send verification code'
                          : 'Apply resolution'
                        : actionDialog.kind === 'reverse'
                          ? 'Reverse payout'
                          : 'Reject import'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      ) : null}
      {fundingOpen && (
        <PlatformFundingPanel onClose={() => setFundingOpen(false)} />
      )}
    </div>
  );
}
