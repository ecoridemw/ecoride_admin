import { useId } from 'react';
import { PayoutAccountNumber } from './payout-account-number';
import { AdminSidePanel } from './admin-side-panel';
import { PlatformFundingPanel } from './platform-funding-panel';
import {
  AdminPeriodSelector,
  useAdminPeriod,
} from './admin-period-selector';
import type { StandardTableSort } from './data-page-primitives';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  approveManualDisbursementImport,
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
  resolveDriverDisbursementReview,
  retryDriverDisbursement,
  reverseDriverDisbursement,
  submitManualDisbursementImport,
} from '../api';
import type {
  DisbursementRunPreview,
  DriverFinancialPositionCandidate,
  DriverDisbursementBatchDetail,
  DriverDisbursementDetail,
  ManualDisbursementImport,
} from '../types';
import {
  formatDate,
  formatMoney,
} from '../utils/formatters';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import {
  DataCard,
  DataCardHeader,
  DataPagination,
  LongPressTableRow,
  MetricCard,
  MetricsGridFive,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  ScrollableTabNav,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  TargetedDisbursementDialog,
  type ScrollableTabNavItem,
} from '.';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import { EcorideSearchIcon } from '@/icons-barrel';
import {
  InputControl,
  TextAreaControl,
} from './form-controls';
import { DriverOwingForgivenessDialog } from './driver-owing-forgiveness-dialog';
import { LINK_STYLE_1 } from './shared-classes-2';

type WorkspaceTab =
  'disbursements' | 'positions' | 'batches' | 'manual';
type PositionView = 'owed' | 'owing';
type ActionDialog =
  | { kind: 'execute' }
  | { kind: 'resolve'; id: string }
  | { kind: 'reverse'; id: string }
  | { kind: 'reject-import'; id: string };

const PAGE_SIZE = 25;

const HEADING_CLASS =
  'mb-1 text-sm font-semibold text-foreground';

const operationQueryKeys = {
  payouts: (
    status: string,
    method: string,
    source: string,
    page: number,
  ) =>
    [
      'driverDisbursements',
      status,
      method,
      source,
      page,
    ] as const,
  batches: ['driverDisbursementBatches'] as const,
  imports: ['manualDriverDisbursementImports'] as const,
  payChanguBalance: ['payChanguAccountBalance'] as const,
};

function statusPill(status: string | null | undefined) {
  const value = (status ?? '').toLowerCase();
  if (value === 'completed' || value === 'succeeded')
    return 'badge badge-green';
  if (value === 'cancelled' || value === 'failed')
    return 'badge badge-red';
  if (value === 'in_progress') return 'badge badge-blue';
  if (
    value === 'requested' ||
    value === 'matching' ||
    value === 'accepted'
  )
    return 'badge badge-yellow';
  return 'badge badge-gray';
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
    description:
      'Provider payouts created by scheduled runs.',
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
    description:
      'Reserved, submitted, processing, or unknown.',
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
    description:
      'Payouts eligible for investigation or retry.',
  },
  {
    value: 'reversed',
    label: 'Reversed',
    description:
      'Previously posted payouts that were reversed.',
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
    description:
      'Automated or manually recorded bank payments.',
  },
];

const resolutionOptions = [
  {
    value: 'succeeded',
    label: 'Succeeded',
    description:
      'Evidence confirms the driver received the payout.',
  },
  {
    value: 'failed',
    label: 'Failed',
    description:
      'Evidence confirms that no payout reached the driver.',
  },
];

const positionOptions = [
  {
    value: 'owed',
    label: 'Owed drivers',
    description:
      'Drivers with a positive Ecoride ledger position.',
  },
  {
    value: 'owing',
    label: 'Owing drivers',
    description:
      'Drivers whose ledger position is negative.',
  },
];

function textColorClasses(status: string) {
  const value = status.toLowerCase();
  if (
    value.includes('succeed') ||
    value.includes('approved') ||
    value === 'completed'
  ) {
    return 'text-emerald-600';
  }
  if (value.includes('fail') || value.includes('reject')) {
    return 'text-red-600';
  }
  if (
    value.includes('review') ||
    value.includes('unknown')
  ) {
    return 'text-orange-600';
  }
  if (
    value.includes('process') ||
    value.includes('submit') ||
    value.includes('reserved') ||
    value === 'pending'
  ) {
    return 'text-amber-600';
  }
  if (value.includes('reverse')) return 'text-purple-600';
  return 'text-foreground';
}

function borderClasses(status: string) {
  const value = status.toLowerCase();
  if (
    value.includes('succeed') ||
    value.includes('approved') ||
    value === 'completed'
  ) {
    return 'border-emerald-600';
  }
  if (value.includes('fail') || value.includes('reject')) {
    return 'border-red-600';
  }
  if (
    value.includes('review') ||
    value.includes('unknown')
  ) {
    return 'border-orange-600';
  }
  if (
    value.includes('process') ||
    value.includes('submit') ||
    value.includes('reserved') ||
    value === 'pending'
  ) {
    return 'border-amber-600';
  }
  if (value.includes('reverse')) return 'border-purple-600';
  return 'border-gray-600';
}

function statusClasses(status: string) {
  const value = status.toLowerCase();
  if (
    value.includes('succeed') ||
    value.includes('approved') ||
    value === 'completed'
  ) {
    return 'bg-emerald-100 text-emerald-600';
  }
  if (value.includes('fail') || value.includes('reject')) {
    return 'bg-red-100 text-red-600';
  }
  if (
    value.includes('review') ||
    value.includes('unknown')
  ) {
    return 'bg-orange-100 text-orange-600';
  }
  if (
    value.includes('process') ||
    value.includes('submit') ||
    value.includes('reserved') ||
    value === 'pending'
  ) {
    return 'bg-amber-100 text-amber-600';
  }
  if (value.includes('reverse'))
    return 'bg-purple-100 text-purple-600';
  return 'bg-gray-100 text-gray-600';
}

function formatStatus(status: string) {
  const value = status.toLowerCase();
  if (value === 'unknown') return 'Verification pending';
  if (value === 'requires_review') return 'Requires review';
  return (
    status.replace(/_/g, ' ')[0].toUpperCase() +
    status.replace(/_/g, ' ').slice(1)
  );
}

function selectorLabel(
  options: Array<{ value: string; label: string }>,
  value: string,
) {
  return (
    options.find((option) => option.value === value)
      ?.label ?? value
  );
}

function payChanguHealthClasses(status: string) {
  const value = status.toLowerCase();
  if (value === 'healthy')
    return 'bg-emerald-100 text-emerald-700';
  if (value === 'insufficient')
    return 'bg-red-100 text-red-700';
  return 'bg-amber-100 text-amber-700';
}

function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
      {String((error as Error).message)}
    </div>
  );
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
  const [fundingOpen, setFundingOpen] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sourceMenu = useDropdownMenu();
  const statusMenu = useDropdownMenu();
  const methodMenu = useDropdownMenu();
  const resolutionMenu = useDropdownMenu();
  const positionMenu = useDropdownMenu();

  const [activeTab, setActiveTab] =
    useState<WorkspaceTab>('disbursements');
  const [status, setStatus] = useState('all');
  const { period, setPeriod, bounds } = useAdminPeriod();
  const [payoutSort, setPayoutSort] =
    useState<StandardTableSort>({
      key: 'created_at',
      direction: 'descending',
    });
  const [method, setMethod] = useState('all');
  const [source, setSource] = useState('all');
  const [page, setPage] = useState(1);
  const [positionView, setPositionView] =
    useState<PositionView>('owed');
  const [positionPage, setPositionPage] = useState(1);
  const [positionSearch, setPositionSearch] = useState('');
  const [positionSearchInput, setPositionSearchInput] =
    useState('');
  const [selectedDriverIds, setSelectedDriverIds] =
    useState<Set<string>>(new Set());
  const [targetedDrivers, setTargetedDrivers] = useState<
    DriverFinancialPositionCandidate[] | null
  >(null);
  const [forgivenessDrivers, setForgivenessDrivers] =
    useState<DriverFinancialPositionCandidate[] | null>(
      null,
    );
  const [selectedImport, setSelectedImport] =
    useState<ManualDisbursementImport | null>(null);
  const [selectedDisbursement, setSelectedDisbursement] =
    useState<DriverDisbursementDetail | null>(null);
  const [selectedBatch, setSelectedBatch] =
    useState<DriverDisbursementBatchDetail | null>(null);
  const [runPreview, setRunPreview] =
    useState<DisbursementRunPreview | null>(null);
  const [operationMessage, setOperationMessage] = useState<
    string | null
  >(null);
  const [actionDialog, setActionDialog] =
    useState<ActionDialog | null>(null);
  const [actionStatus, setActionStatus] = useState<
    'succeeded' | 'failed'
  >('succeeded');
  const [actionReason, setActionReason] = useState('');
  const [actionReference, setActionReference] =
    useState('');

  const payoutsQuery = useQuery({
    queryKey: [
      ...operationQueryKeys.payouts(
        status,
        method,
        source,
        page,
      ),
      bounds.fromUtc,
      bounds.toUtc,
      payoutSort,
    ],
    queryFn: ({ signal }) =>
      getDriverDisbursements(
        {
          status,
          methodType: method,
          source,
          kind: 'driver_payout',
          dateBasis: 'disbursed',
          fromUtc: bounds.fromUtc,
          toUtc: bounds.toUtc,
          sortBy: payoutSort.key,
          sortOrder:
            payoutSort.direction === 'ascending'
              ? 'asc'
              : 'desc',
          page,
          pageSize: PAGE_SIZE,
        },
        signal,
      ),
    enabled: !bounds.error,
    staleTime: 15_000,
  });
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

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ['driverDisbursements'],
      }),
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
      setActionDialog(null);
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
      setOperationMessage(
        'Import submitted for independent finance approval.',
      );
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
    mutationFn: ({
      id,
      reason,
    }: {
      id: string;
      reason: string;
    }) => rejectManualDisbursementImport(id, reason),
    onSuccess: async (data) => {
      setActionDialog(null);
      setSelectedImport(data);
      setOperationMessage(
        'Manual payment import rejected.',
      );
      await invalidate();
    },
  });
  const loadImportMutation = useMutation({
    mutationFn: getManualDisbursementImport,
    onSuccess: setSelectedImport,
  });
  const loadDisbursementMutation = useMutation({
    mutationFn: getDriverDisbursement,
    onSuccess: setSelectedDisbursement,
  });
  const loadBatchMutation = useMutation({
    mutationFn: getDriverDisbursementBatch,
    onSuccess: setSelectedBatch,
  });
  const disbursementActionMutation = useMutation({
    mutationFn: async ({
      action,
      id,
      status: resolutionStatus,
      reason,
      reference,
    }: {
      action: 'reconcile' | 'retry' | 'resolve' | 'reverse';
      id: string;
      status?: 'succeeded' | 'failed';
      reason?: string;
      reference?: string;
    }) => {
      if (action === 'reconcile') {
        await reconcileDriverDisbursement(id);
      } else if (action === 'retry') {
        await retryDriverDisbursement(id);
      } else if (
        action === 'resolve' &&
        resolutionStatus &&
        reason
      ) {
        await resolveDriverDisbursementReview(
          id,
          resolutionStatus,
          reason,
          reference || undefined,
        );
      } else if (action === 'reverse' && reason) {
        await reverseDriverDisbursement(id, reason);
      }
      return getDriverDisbursement(id);
    },
    onSuccess: async (data) => {
      setActionDialog(null);
      setActionReason('');
      setActionReference('');
      setSelectedDisbursement(data);
      setOperationMessage(
        `Disbursement is now ${formatStatus(data.status)}.`,
      );
      await invalidate();
    },
  });

  const allMutationError =
    runPreviewMutation.error ??
    executeRunMutation.error ??
    uploadMutation.error ??
    submitMutation.error ??
    approveMutation.error ??
    rejectMutation.error ??
    loadImportMutation.error ??
    loadDisbursementMutation.error ??
    loadBatchMutation.error ??
    disbursementActionMutation.error;

  const payoutItems = payoutsQuery.data?.items ?? [];
  const batches = batchesQuery.data ?? [];
  const imports = importsQuery.data ?? [];
  const financialPositions =
    positionsQuery.data?.items ?? [];
  const totalPages = Math.max(
    1,
    Math.ceil(
      (payoutsQuery.data?.totalCount ?? 0) / PAGE_SIZE,
    ),
  );
  const attentionCount = payoutItems.filter((item) =>
    ['failed', 'unknown', 'requires_review'].includes(
      item.status.toLowerCase(),
    ),
  ).length;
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
    ['preview', 'submitted'].includes(
      item.status.toLowerCase(),
    ),
  ).length;
  const payChanguBalance = payChanguBalanceQuery.data;

  const tabs: ScrollableTabNavItem<WorkspaceTab>[] = [
    {
      value: 'disbursements',
      label: 'Disbursements',
      count: payoutsQuery.data?.totalCount ?? 0,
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
  const selectedPositionDrivers = financialPositions.filter(
    (driver) => selectedDriverIds.has(driver.driverId),
  );
  const selectedOwingDrivers =
    selectedPositionDrivers.filter(
      (driver) => driver.position === 'owing',
    );

  const driverNameLink = (
    driverId: string | null | undefined,
    label: string | null | undefined,
    className = `text-sm font-semibold ${LINK_STYLE_1}`,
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

  const toggleDriverSelection = (
    driver: DriverFinancialPositionCandidate,
  ) => {
    if (
      positionView === 'owed' &&
      !driver.eligibleForDisbursement
    )
      return;
    if (
      positionView === 'owing' &&
      driver.position !== 'owing'
    )
      return;
    setSelectedDriverIds((current) => {
      const next = new Set(current);
      if (next.has(driver.driverId))
        next.delete(driver.driverId);
      else next.add(driver.driverId);
      return next;
    });
  };

  const closeActionDialog = () => {
    setActionDialog(null);
    setActionReason('');
    setActionReference('');
    setActionStatus('succeeded');
  };

  const submitActionDialog = () => {
    if (!actionDialog) return;
    if (actionDialog.kind === 'execute') {
      executeRunMutation.mutate();
      return;
    }
    if (!actionReason.trim()) return;
    if (actionDialog.kind === 'reject-import') {
      rejectMutation.mutate({
        id: actionDialog.id,
        reason: actionReason.trim(),
      });
      return;
    }
    disbursementActionMutation.mutate({
      action: actionDialog.kind,
      id: actionDialog.id,
      status:
        actionDialog.kind === 'resolve'
          ? actionStatus
          : undefined,
      reason: actionReason.trim(),
      reference: actionReference.trim(),
    });
  };

  const disbursementActions = (
    id: string,
    itemStatus: string,
  ) => [
    {
      label: 'View details',
      onSelect: () => loadDisbursementMutation.mutate(id),
    },
    ...([
      'submitted',
      'processing',
      'unknown',
      'requires_review',
    ].includes(itemStatus)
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
            onSelect: () =>
              disbursementActionMutation.mutate({
                action: 'retry',
                id,
              }),
            disabled: !canManage,
          },
        ]
      : []),
    ...(itemStatus === 'requires_review'
      ? [
          {
            label: 'Resolve review',
            onSelect: () =>
              setActionDialog({ kind: 'resolve', id }),
            disabled: !canManage,
          },
        ]
      : []),
    ...(itemStatus === 'succeeded'
      ? [
          {
            label: 'Reverse payout',
            tone: 'danger' as const,
            onSelect: () =>
              setActionDialog({ kind: 'reverse', id }),
            disabled: !canManage,
          },
        ]
      : []),
  ];

  const previewEligibleCandidates = useMemo(
    () =>
      runPreview?.candidates.filter(
        (candidate) => candidate.eligible,
      ) ?? [],
    [runPreview],
  );

  return (
    <div className="space-y-4">
      <div className="mb-0 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between border-b border-border -mx-5 pb-5">
        <ScrollableTabNav
          items={tabs}
          className="px-5"
          activeValue={activeTab}
          onChange={setActiveTab}
        />
      </div>

      <PageHeader
        title="Settlement operations"
        subtitle="Provider initiation only reserves funds. A verified provider success or independently approved manual bank record posts the ledger debit."
        right={
          <div className="flex flex-wrap gap-3">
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
              {runPreviewMutation.isPending
                ? 'Preparing…'
                : 'Preview run'}
            </button>
            {canManage ? (
              <button
                type="button"
                className="btn-red"
                onClick={() =>
                  setActionDialog({ kind: 'execute' })
                }
              >
                Execute run
              </button>
            ) : null}
          </div>
        }
      />

      {/* <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"> */}
      {operationMessage ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {operationMessage}
        </div>
      ) : null}
      <ErrorNotice error={allMutationError} />
      {/* </div> */}

      {/* <Pag>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h2 className="text-base font-semibold text-foreground">Settlement operations</h2>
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

      <MetricsGridFive>
        <MetricCard
          label="Disbursement records"
          value={(
            payoutsQuery.data?.totalCount ?? 0
          ).toLocaleString()}
          note="matching the current filters"
        />
        <MetricCard
          label="Needs attention"
          value={attentionCount.toLocaleString()}
          note="review-required payouts"
        />
        <MetricCard
          label="Successful payouts"
          value={formatMoney(totalSucceededMwk)}
          note={
            bounds.fromUtc || bounds.toUtc
              ? `${totalSucceededCount.toLocaleString()} payouts in selected period`
              : `${totalSucceededCount.toLocaleString()} all-time payouts`
          }
        />
        <MetricCard
          label="PayChangu Account Balance"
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
              <span
                className={`rounded-full px-2 py-1 text-xs font-semibold ${payChanguHealthClasses(payChanguBalance?.healthStatus ?? 'unavailable')}`}
              >
                {payChanguBalanceQuery.isLoading
                  ? 'Checking'
                  : payChanguBalance?.healthStatus ===
                      'insufficient'
                    ? 'Low balance'
                    : payChanguBalance?.healthStatus ===
                        'healthy'
                      ? 'Healthy'
                      : 'Unavailable'}
              </span>
            </span>
          }
          note={
            payChanguBalance
              ? `mature today: ${formatMoney(payChanguBalance.matureDriverBalancesMwk)}`
              : 'checking mature balances.'
          }
          onClick={() => setFundingOpen(true)}
        />
        <MetricCard
          label="Manual queue"
          value={pendingImports.toLocaleString()}
          note="awaiting manual approval"
        />
      </MetricsGridFive>

      {/* <DataCard>
      </DataCard> */}

      {activeTab === 'disbursements' ? (
        <DataCard>
          <DataCardHeader>
            <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Disbursement feed
                </h2>
                <p className="text-xs text-muted-foreground">
                  Inspect automated and manual driver
                  payouts through the shared state model.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <SelectorMenu
                  menuRef={sourceMenu.menuRef}
                  isOpen={sourceMenu.isOpen}
                  selectedLabel={selectorLabel(
                    sourceOptions,
                    source,
                  )}
                  options={sourceOptions}
                  onToggle={sourceMenu.toggleMenu}
                  onSelect={(value) => {
                    setSource(value);
                    setPage(1);
                    sourceMenu.closeMenu();
                  }}
                  variant="compact"
                  showDescriptions
                />
                <SelectorMenu
                  menuRef={statusMenu.menuRef}
                  isOpen={statusMenu.isOpen}
                  selectedLabel={selectorLabel(
                    statusOptions,
                    status,
                  )}
                  options={statusOptions}
                  onToggle={statusMenu.toggleMenu}
                  onSelect={(value) => {
                    setStatus(value);
                    setPage(1);
                    statusMenu.closeMenu();
                  }}
                  variant="compact"
                  showDescriptions
                />
                <SelectorMenu
                  menuRef={methodMenu.menuRef}
                  isOpen={methodMenu.isOpen}
                  selectedLabel={selectorLabel(
                    methodOptions,
                    method,
                  )}
                  options={methodOptions}
                  onToggle={methodMenu.toggleMenu}
                  onSelect={(value) => {
                    setMethod(value);
                    setPage(1);
                    methodMenu.closeMenu();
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
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading disbursements…
            </div>
          ) : payoutItems.length === 0 ? (
            <div className="rounded-md border border-dashed border-border py-12 text-center">
              <p className="text-sm font-medium text-foreground">
                No disbursements match these filters
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Change a selector or wait for the next
                payout operation.
              </p>
            </div>
          ) : (
            <ResponsiveDataSurface
              mobile={payoutItems.map((item) => {
                const id = item.id.replace(
                  'driver_disbursement:',
                  '',
                );
                return (
                  <div
                    key={item.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {driverNameLink(
                          item.driverId,
                          item.userName,
                          'block truncate text-sm font-semibold text-foreground',
                        )}
                        <p className="mt-0.5 text-xs capitalize text-muted-foreground">
                          {formatStatus(item.methodType)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClasses(item.status)}`}
                      >
                        {formatStatus(item.status)}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <div className="admin-mobile-stat-label">
                          Amount
                        </div>
                        <div className="admin-mobile-stat-value font-semibold">
                          {formatMoney(
                            item.amount,
                            item.currency,
                          )}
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
                        {item.reference ??
                          'No provider reference'}
                      </span>
                      <RowActionsMenu
                        items={disbursementActions(
                          id,
                          item.status,
                        )}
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
                          className="w-[150px] text-right"
                        >
                          Amount
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="disbursed_at"
                          className="w-[160px]"
                        >
                          Date disbursed
                        </StandardHeadCell>
                        <StandardHeadCell
                          className={
                            TABLE_STYLE_ROW_ACTIONS
                          }
                        >
                          Actions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                      {payoutItems.map((item) => {
                        const id = item.id.replace(
                          'driver_disbursement:',
                          '',
                        );
                        return (
                          <tr
                            key={item.id}
                            className="cursor-pointer hover:bg-muted/40"
                            onClick={() =>
                              item.kind ===
                                'driver_payout' &&
                              loadDisbursementMutation.mutate(
                                id,
                              )
                            }
                          >
                            <td
                              data-sort-type="text"
                              data-sort-value={
                                item.userName ?? ''
                              }
                              className="px-4 py-2"
                            >
                              {driverNameLink(
                                item.driverId,
                                item.userName,
                              )}
                              <div className="text-xs font-mono text-muted-foreground">
                                {formatDate(item.createdAt)}
                              </div>
                            </td>
                            <td className="px-4 py-2 text-xs capitalize text-muted-foreground">
                              {formatStatus(
                                item.methodType,
                              )}
                            </td>
                            <td className="px-4 py-2">
                              <span
                                className={statusPill(
                                  item.status,
                                )}
                              >
                                {formatStatus(item.status)}
                              </span>
                            </td>
                            <td className="truncate px-4 py-2 text-xs text-muted-foreground">
                              {item.reference ?? '—'}
                            </td>
                            <td className="px-4 py-2 text-right text-xs font-semibold text-foreground">
                              {formatMoney(
                                item.amount,
                                item.currency,
                              )}
                            </td>
                            <td
                              data-sort-type="date"
                              data-sort-value={
                                item.disbursedAt ?? ''
                              }
                              className="px-4 py-2 text-xs font-mono"
                            >
                              {formatDate(item.disbursedAt)}
                            </td>
                            <td className="sticky-actions-cell px-4 py-2 text-right">
                              <RowActionsMenu
                                items={disbursementActions(
                                  id,
                                  item.status,
                                )}
                              />
                            </td>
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
            onPrev={() =>
              setPage((current) => Math.max(1, current - 1))
            }
            onNext={() =>
              setPage((current) =>
                Math.min(totalPages, current + 1),
              )
            }
            summary={`${(payoutsQuery.data?.totalCount ?? 0).toLocaleString()} disbursements`}
          />
        </DataCard>
      ) : null}

      {activeTab === 'positions' ? (
        <DataCard>
          <DataCardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Driver financial positions
                </h2>
                <p className="text-xs text-muted-foreground">
                  Owed means Ecoride has a positive
                  liability to the driver. Owing means the
                  driver’s net ledger position is negative.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row w-full lg:w-auto">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setPositionSearch(positionSearchInput);
                    setPositionPage(1);
                  }}
                  className="relative w-full sm:w-[240px]"
                >
                  <InputControl
                    type="text"
                    value={positionSearchInput}
                    onChange={(event) =>
                      setPositionSearchInput(
                        event.target.value,
                      )
                    }
                    placeholder="Search name, email, phone"
                    className="input-corporate rounded-full py-1 text-xs"
                    style={{ paddingLeft: '2.2rem' }}
                  />
                  <EcorideSearchIcon
                    sx={{ fontSize: 14 }}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                </form>
                <SelectorMenu
                  menuRef={positionMenu.menuRef}
                  isOpen={positionMenu.isOpen}
                  selectedLabel={selectorLabel(
                    positionOptions,
                    positionView,
                  )}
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
                    onClick={() =>
                      setTargetedDrivers(
                        selectedPositionDrivers,
                      )
                    }
                  >
                    Disburse selected (
                    {selectedPositionDrivers.length})
                  </button>
                ) : null}
                {canManage &&
                positionView === 'owing' &&
                selectedOwingDrivers.length > 0 ? (
                  <button
                    type="button"
                    className="btn-red whitespace-nowrap"
                    onClick={() =>
                      setForgivenessDrivers(
                        selectedOwingDrivers,
                      )
                    }
                  >
                    Forgive owing (
                    {selectedOwingDrivers.length})
                  </button>
                ) : null}
              </div>
            </div>
          </DataCardHeader>

          {positionView === 'owed' ? (
            <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
              Long-press eligible rows to build a payout
              batch. You can also use the row checkbox or
              action menu. Amounts are recalculated when the
              run is submitted.
            </div>
          ) : (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Owing balances represent money the driver owes
              Ecoride. They cannot be selected for payout.
            </div>
          )}

          {positionsQuery.isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading driver positions…
            </div>
          ) : financialPositions.length === 0 ? (
            <div className="rounded-md border border-dashed border-border py-12 text-center">
              <p className="text-sm font-medium text-foreground">
                No {positionView} drivers
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                The driver ledger currently has no matching
                positions.
              </p>
            </div>
          ) : (
            <ResponsiveDataSurface
              mobile={financialPositions.map((driver) => {
                const selected = selectedDriverIds.has(
                  driver.driverId,
                );
                return (
                  <div
                    key={driver.driverId}
                    className={`admin-mobile-data-card ${selected ? 'bg-blue-50 dark:bg-blue-950/20' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {driverNameLink(
                          driver.driverId,
                          driver.driverName,
                          'block truncate text-sm font-semibold text-foreground',
                        )}
                        <p className="truncate text-xs text-muted-foreground">
                          {driver.email ??
                            driver.phone ??
                            'No contact detail'}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${driver.position === 'owed' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}
                      >
                        {driver.position}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <div className="admin-mobile-stat-label">
                          Net position
                        </div>
                        <div className="admin-mobile-stat-value font-semibold">
                          {formatMoney(
                            Math.abs(
                              driver.currentNetBalance,
                            ),
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="admin-mobile-stat-label">
                          Mature available
                        </div>
                        <div className="admin-mobile-stat-value font-semibold">
                          {formatMoney(
                            Math.max(
                              0,
                              driver.matureAvailableBalance,
                            ),
                          )}
                        </div>
                      </div>
                    </div>
                    {!driver.eligibleForDisbursement &&
                    driver.position === 'owed' ? (
                      <p className="mt-2 text-xs text-amber-700">
                        {driver.ineligibilityReason}
                      </p>
                    ) : null}
                    <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                      {positionView === 'owed' ||
                      positionView === 'owing' ? (
                        <button
                          type="button"
                          className={
                            selected
                              ? 'btn-blue'
                              : 'btn-secondary'
                          }
                          disabled={
                            positionView === 'owed'
                              ? !driver.eligibleForDisbursement
                              : driver.position !== 'owing'
                          }
                          onClick={() =>
                            toggleDriverSelection(driver)
                          }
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
                              navigate(
                                `/drivers/${driver.driverId}`,
                              ),
                          },
                          ...(canManage
                            ? [
                                {
                                  label:
                                    'Trigger Disbursement',
                                  onSelect: () =>
                                    setTargetedDrivers([
                                      driver,
                                    ]),
                                },
                              ]
                            : []),
                          ...(canManage &&
                          driver.position === 'owing'
                            ? [
                                {
                                  label:
                                    'Forgive owing balance',
                                  onSelect: () =>
                                    setForgivenessDrivers([
                                      driver,
                                    ]),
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
                  <StandardTable className="min-w-[1160px] text-sm">
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell className="w-[48px]">
                          Select
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[156px]">
                          Driver
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[64px]">
                          Position
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[84px] text-right">
                          Net balance
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[84px] text-right">
                          Available
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[112px]">
                          Payout method
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[212px]">
                          Eligibility
                        </StandardHeadCell>
                        <StandardHeadCell
                          className={
                            TABLE_STYLE_ROW_ACTIONS
                          }
                        >
                          Actions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                      {financialPositions.map((driver) => {
                        const selected =
                          selectedDriverIds.has(
                            driver.driverId,
                          );
                        return (
                          <LongPressTableRow
                            key={driver.driverId}
                            className={`${selected ? 'bg-blue-50 dark:bg-blue-950/20' : 'hover:bg-muted/40'} ${driver.eligibleForDisbursement && positionView === 'owed' ? 'cursor-pointer' : ''}`}
                            onLongPress={() =>
                              toggleDriverSelection(driver)
                            }
                          >
                            <td className="px-4 py-2">
                              <InputControl
                                type="checkbox"
                                aria-label={`Select ${driver.driverName}`}
                                checked={selected}
                                disabled={
                                  positionView === 'owed'
                                    ? !driver.eligibleForDisbursement
                                    : positionView !==
                                        'owing' ||
                                      driver.position !==
                                        'owing'
                                }
                                onChange={() =>
                                  toggleDriverSelection(
                                    driver,
                                  )
                                }
                              />
                            </td>
                            <td className="px-4 py-2">
                              {driverNameLink(
                                driver.driverId,
                                driver.driverName,
                              )}
                              <div className="truncate text-xs text-muted-foreground">
                                {driver.email ??
                                  driver.phone ??
                                  '—'}
                              </div>
                            </td>
                            <td className="px-4 py-2">
                              <span
                                className={`rounded-full px-2 py-1 text-xs font-semibold ${driver.position === 'owed' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}
                              >
                                {driver.position[0].toUpperCase() +
                                  driver.position
                                    .slice(1)
                                    .toLowerCase()}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-right text-xs font-semibold">
                              {formatMoney(
                                Math.abs(
                                  driver.currentNetBalance,
                                ),
                              )}
                            </td>
                            <td className="px-4 py-2 text-right text-xs font-semibold">
                              {formatMoney(
                                Math.max(
                                  0,
                                  driver.matureAvailableBalance,
                                ),
                              )}
                            </td>
                            <td className="truncate px-4 py-2 text-xs capitalize text-muted-foreground">
                              {driver.payoutMethodType ? (
                                <>
                                  {formatStatus(
                                    driver.payoutMethodType,
                                  )}{' '}
                                  {driver.payoutMethodMasked && (
                                    <PayoutAccountNumber
                                      target={{
                                        kind: 'driver',
                                        id: driver.driverId,
                                      }}
                                      masked={
                                        driver.payoutMethodMasked
                                      }
                                    />
                                  )}
                                </>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {driver.eligibleForDisbursement ? (
                                <span className="font-semibold text-emerald-700">
                                  Eligible
                                </span>
                              ) : (
                                <span className="text-amber-700">
                                  {driver.ineligibilityReason ??
                                    'Not eligible'}
                                </span>
                              )}
                            </td>
                            <td className="sticky-actions-cell px-4 py-2 text-right">
                              <RowActionsMenu
                                items={[
                                  {
                                    label: 'View driver',
                                    onSelect: () =>
                                      navigate(
                                        `/drivers/${driver.driverId}`,
                                      ),
                                  },
                                  ...(canManage
                                    ? [
                                        {
                                          label:
                                            'Trigger Disbursement',
                                          onSelect: () =>
                                            setTargetedDrivers(
                                              [driver],
                                            ),
                                        },
                                      ]
                                    : []),
                                  ...(canManage &&
                                  driver.position ===
                                    'owing'
                                    ? [
                                        {
                                          label:
                                            'Forgive owing balance',
                                          onSelect: () =>
                                            setForgivenessDrivers(
                                              [driver],
                                            ),
                                        },
                                      ]
                                    : []),
                                ]}
                              />
                            </td>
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
              Math.ceil(
                (positionsQuery.data?.totalCount ?? 0) /
                  PAGE_SIZE,
              ),
            )}
            canPrev={positionPage > 1}
            canNext={
              positionPage <
              Math.max(
                1,
                Math.ceil(
                  (positionsQuery.data?.totalCount ?? 0) /
                    PAGE_SIZE,
                ),
              )
            }
            onPrev={() =>
              setPositionPage((current) =>
                Math.max(1, current - 1),
              )
            }
            onNext={() =>
              setPositionPage((current) =>
                Math.min(
                  Math.max(
                    1,
                    Math.ceil(
                      (positionsQuery.data?.totalCount ??
                        0) / PAGE_SIZE,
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
              <h2 className="text-base font-semibold text-foreground">
                Payout batches
              </h2>
              <p className="text-xs text-muted-foreground">
                Scheduled windows, reserved totals, and
                verified outcomes.
              </p>
            </div>
          </DataCardHeader>
          {batchesQuery.isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading payout batches…
            </div>
          ) : batches.length === 0 ? (
            <div className="rounded-md border border-dashed border-border py-12 text-center">
              <p className="text-sm font-medium text-foreground">
                No payout batches yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Preview a run before creating the first
                batch.
              </p>
            </div>
          ) : (
            <ResponsiveDataSurface
              mobile={batches.map((batch) => (
                <button
                  type="button"
                  key={batch.id}
                  className="admin-mobile-data-card w-full text-left"
                  onClick={() =>
                    loadBatchMutation.mutate(batch.id)
                  }
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {batch.cadence} payout
                      </p>
                      <p className="text-xs font-mono text-muted-foreground">
                        {formatDate(batch.windowEndUtc)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClasses(batch.status)}`}
                    >
                      {formatStatus(batch.status)}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div>
                      <div className="admin-mobile-stat-label">
                        Drivers
                      </div>
                      <div className="admin-mobile-stat-value">
                        {batch.eligibleDriverCount}
                      </div>
                    </div>
                    <div>
                      <div className="admin-mobile-stat-label">
                        Paid
                      </div>
                      <div className="admin-mobile-stat-value">
                        {formatMoney(
                          batch.totalSucceededMwk,
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="admin-mobile-stat-label">
                        Failed
                      </div>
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
                        <StandardHeadCell className="w-[114px] text-right">
                          Drivers in batch
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[160px] text-right">
                          Succeeded batch value
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[160px] text-right">
                          Failed batch value
                        </StandardHeadCell>
                        <StandardHeadCell
                          className={
                            TABLE_STYLE_ROW_ACTIONS
                          }
                        >
                          Actions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                      {batches.map((batch) => (
                        <tr
                          key={batch.id}
                          className="hover:bg-muted/40"
                        >
                          <td
                            data-sort-type="date"
                            data-sort-value={
                              batch.windowStartUtc ?? ''
                            }
                            className="px-4 py-2"
                          >
                            <div className="text-xs font-mono font-medium text-foreground">
                              {formatDate(
                                batch.windowStartUtc,
                              )}{' '}
                              –{' '}
                              {formatDate(
                                batch.windowEndUtc,
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {batch.timeZone} · delay{' '}
                              {
                                batch.settlementDelayDaysSnapshot
                              }{' '}
                              days
                            </div>
                          </td>
                          <td className="px-4 py-2 text-xs capitalize text-muted-foreground">
                            {batch.cadence}
                          </td>
                          <td className="px-4 py-2">
                            <span
                              className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClasses(batch.status)}`}
                            >
                              {formatStatus(batch.status)}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right text-xs font-semibold">
                            {batch.eligibleDriverCount}
                          </td>
                          <td className="px-4 py-2 text-right text-xs font-semibold text-emerald-700">
                            {formatMoney(
                              batch.totalSucceededMwk,
                            )}
                          </td>
                          <td className="px-4 py-2 text-right text-xs font-semibold text-red-700">
                            {formatMoney(
                              batch.totalFailedMwk,
                            )}
                          </td>
                          <td className="sticky-actions-cell px-4 py-2 text-right">
                            <RowActionsMenu
                              items={[
                                {
                                  label: 'View batch',
                                  onSelect: () =>
                                    loadBatchMutation.mutate(
                                      batch.id,
                                    ),
                                },
                              ]}
                            />
                          </td>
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
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Manual bank disbursement CSV
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Download the versioned template,
                    validate the upload, then complete
                    independent approval.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      void downloadManualDisbursementTemplate()
                    }
                  >
                    Download template
                  </button>
                  {canManage ? (
                    <button
                      type="button"
                      className="btn-blue"
                      onClick={() =>
                        fileInputRef.current?.click()
                      }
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
            <div className="grid gap-3 md:grid-cols-3">
              <div className="admin-panel-muted p-3">
                <div className="text-xs font-semibold text-foreground">
                  1. Validate
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Uploading previews rows without changing
                  balances.
                </div>
              </div>
              <div className="admin-panel-muted p-3">
                <div className="text-xs font-semibold text-foreground">
                  2. Submit
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Only a fully valid import can enter the
                  approval queue.
                </div>
              </div>
              <div className="admin-panel-muted p-3">
                <div className="text-xs font-semibold text-foreground">
                  3. Approve
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  A separate super administrator posts
                  ledger debits.
                </div>
              </div>
            </div>
          </DataCard>

          {selectedImport ? (
            <DataCard>
              <DataCardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        {selectedImport.fileName}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClasses(selectedImport.status)}`}
                      >
                        {formatStatus(
                          selectedImport.status,
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {selectedImport.validRows} valid ·{' '}
                      {selectedImport.invalidRows} invalid ·{' '}
                      {formatMoney(
                        selectedImport.totalAmountMwk,
                      )}
                    </p>
                  </div>
                  {canManage ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedImport.status ===
                      'preview' ? (
                        <button
                          type="button"
                          className="btn-blue"
                          disabled={
                            selectedImport.invalidRows >
                              0 || submitMutation.isPending
                          }
                          onClick={() =>
                            submitMutation.mutate(
                              selectedImport.id,
                            )
                          }
                        >
                          Submit for approval
                        </button>
                      ) : null}
                      {selectedImport.status ===
                      'submitted' ? (
                        <>
                          <button
                            type="button"
                            className="btn-green"
                            onClick={() =>
                              approveMutation.mutate(
                                selectedImport.id,
                              )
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
                        onClick={() =>
                          setSelectedImport(null)
                        }
                      >
                        Close preview
                      </button>
                    </div>
                  ) : null}
                </div>
              </DataCardHeader>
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
                      <StandardHeadCell className="w-[150px] text-right">
                        Amount
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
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
                            {row.bankName} ·{' '}
                            {row.maskedAccountNumber}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-xs text-muted-foreground">
                          {row.bankTransactionReference}
                        </td>
                        <td className="px-4 py-2 text-xs">
                          {row.isValid ? (
                            <span className="font-semibold text-emerald-700">
                              Valid
                            </span>
                          ) : (
                            <span className="text-red-700">
                              {row.validationErrors.join(
                                '; ',
                              )}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right text-sm font-semibold">
                          {formatMoney(row.amountMwk)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            </DataCard>
          ) : null}

          <DataCard>
            <DataCardHeader>
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Import history
                </h2>
                <p className="text-xs text-muted-foreground">
                  Validation, submission, approval, and
                  rejection history for manual records.
                </p>
              </div>
            </DataCardHeader>
            {importsQuery.isLoading ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Loading manual imports…
              </div>
            ) : imports.length === 0 ? (
              <div className="rounded-md border border-dashed border-border py-12 text-center">
                <p className="text-sm font-medium text-foreground">
                  No manual imports yet
                </p>
              </div>
            ) : (
              <ResponsiveDataSurface
                mobile={imports.map((item) => (
                  <div
                    key={item.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {item.fileName}
                        </p>
                        <p className="text-xs font-mono text-muted-foreground">
                          {formatDate(item.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClasses(item.status)}`}
                      >
                        {formatStatus(item.status)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-end justify-between gap-3">
                      <div className="text-xs text-muted-foreground">
                        {item.totalRows} rows ·{' '}
                        {formatMoney(item.totalAmountMwk)}
                      </div>
                      <RowActionsMenu
                        items={[
                          {
                            label: 'View import',
                            onSelect: () =>
                              loadImportMutation.mutate(
                                item.id,
                              ),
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
                          <StandardHeadCell className="w-[120px] text-right">
                            Rows
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[170px] text-right">
                            Amount
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[220px]">
                            Uploaded by
                          </StandardHeadCell>
                          <StandardHeadCell
                            className={
                              TABLE_STYLE_ROW_ACTIONS
                            }
                          >
                            Actions
                          </StandardHeadCell>
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                        {imports.map((item) => (
                          <tr
                            key={item.id}
                            className="hover:bg-muted/40"
                          >
                            <td
                              data-sort-type="text"
                              data-sort-value={
                                item.fileName
                              }
                              className="px-4 py-2"
                            >
                              <div className="text-sm font-semibold">
                                {item.fileName}
                              </div>
                              <div className="text-xs font-mono text-muted-foreground">
                                {formatDate(item.createdAt)}
                              </div>
                            </td>
                            <td className="px-4 py-2">
                              <span
                                className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClasses(item.status)}`}
                              >
                                {formatStatus(item.status)}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-right text-sm">
                              {item.totalRows}
                            </td>
                            <td className="px-4 py-2 text-right text-sm font-semibold">
                              {formatMoney(
                                item.totalAmountMwk,
                              )}
                            </td>
                            <td className="px-4 py-2 text-xs text-muted-foreground">
                              {item.uploadedBy}
                            </td>
                            <td className="sticky-actions-cell px-4 py-2 text-right">
                              <RowActionsMenu
                                items={[
                                  {
                                    label: 'View import',
                                    onSelect: () =>
                                      loadImportMutation.mutate(
                                        item.id,
                                      ),
                                  },
                                ]}
                              />
                            </td>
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
            className="w-full overflow-y-auto bg-white dark:bg-slate-950 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-border p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Payout run preview
                </p>
                <h3
                  id={panelTitleId + '-1'}
                  className="mt-1 text-lg font-semibold text-foreground"
                >
                  {runPreview.eligibleDriverCount} eligible
                  drivers ·{' '}
                  {formatMoney(runPreview.proposedTotalMwk)}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {runPreview.cadence === 'instant'
                    ? 'instant (eligible 1 minute after completion)'
                    : runPreview.cadence === 'hourly'
                      ? 'hourly (every :55)'
                      : `${runPreview.cadence} at ${runPreview.runLocalTime}`}{' '}
                  · {runPreview.timeZone} ·{' '}
                  {runPreview.settlementDelayDays}-day delay
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setRunPreview(null)}
              >
                Close
              </button>
            </div>
            <div className="p-5">
              <div
                className={`mb-4 rounded-md border px-3 py-2 text-xs ${runPreview.dryRun ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-red-200 bg-red-50 text-red-700'}`}
              >
                {runPreview.dryRun
                  ? 'Dry-run mode is active. Executing will not contact PayChangu.'
                  : 'Live provider submission is enabled. Review candidates and configured limits carefully.'}
              </div>
              <TableSurface>
                <StandardTable>
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[280px]">
                        Driver
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[170px] text-right">
                        Mature balance
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[170px] text-right">
                        Reserved
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[170px] text-right">
                        Proposed payout
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {previewEligibleCandidates.map(
                      (candidate) => (
                        <tr key={candidate.id}>
                          <td className="px-4 py-2">
                            {driverNameLink(
                              candidate.id,
                              candidate.name,
                              'text-sm font-semibold',
                            )}
                          </td>
                          <td className="px-4 py-2 text-right text-sm">
                            {formatMoney(
                              candidate.matureAvailableBalance,
                            )}
                          </td>
                          <td className="px-4 py-2 text-right text-sm">
                            {formatMoney(
                              candidate.pendingReservedAmount,
                            )}
                          </td>
                          <td className="px-4 py-2 text-right text-sm font-semibold">
                            {formatMoney(
                              candidate.proposedAmountMwk,
                            )}
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </StandardTable>
              </TableSurface>
              {previewEligibleCandidates.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No drivers are currently eligible.
                </p>
              ) : null}
            </div>
          </div>
        </AdminSidePanel>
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
          onClose={() => setSelectedDisbursement(null)}
          size="lg"
        >
          <aside
            className="h-full w-full overflow-y-auto bg-white p-5 dark:bg-slate-950 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-4 px-5 -mx-5">
              <div>
                <h3
                  id={panelTitleId + '-2'}
                  className="mt-1"
                >
                  {driverNameLink(
                    selectedDisbursement.driverId,
                    selectedDisbursement.driverName,
                    'text-lg font-semibold',
                  )}
                </h3>
                <p className="text-sm text-muted-foreground">
                  <PayoutAccountNumber
                    target={{
                      kind: 'disbursement',
                      id: selectedDisbursement.id,
                    }}
                    masked={
                      selectedDisbursement.maskedAccountNumber
                    }
                  />{' '}
                  ·{' '}
                  {formatStatus(
                    selectedDisbursement.methodType,
                  )}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  setSelectedDisbursement(null)
                }
              >
                Close
              </button>
            </div>

            <section aria-labelledby="disbursment-details-heading">
              <h3
                id="disbursement-details-heading"
                className={`pt-5 ${HEADING_CLASS}`}
              >
                Disbursement Details
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <MetricCard
                  label="Amount"
                  value={formatMoney(
                    selectedDisbursement.amountMwk,
                  )}
                />
                <MetricCard
                  label="Status"
                  value={
                    <span className="capitalize">
                      {formatStatus(
                        selectedDisbursement.status,
                      )}
                    </span>
                  }
                />
                <MetricCard
                  label="Source"
                  value={
                    <span className="capitalize">
                      {formatStatus(
                        selectedDisbursement.source,
                      )}
                    </span>
                  }
                />
                <MetricCard
                  label="Reference"
                  value={
                    <span className="break-all text-sm">
                      {selectedDisbursement.bankTransactionReference ??
                        selectedDisbursement.providerReference ??
                        '—'}
                    </span>
                  }
                />
              </div>
            </section>
            {selectedDisbursement.failureCode ||
            selectedDisbursement.failureMessage ? (
              <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <div className="font-semibold">
                  {selectedDisbursement.failureCode
                    ? formatStatus(
                        selectedDisbursement.failureCode,
                      )
                    : 'Provider update'}
                </div>
                {selectedDisbursement.failureMessage ? (
                  <div className="mt-1 text-xs leading-relaxed">
                    {selectedDisbursement.failureMessage}
                  </div>
                ) : null}
              </div>
            ) : null}
            {canManage ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  'submitted',
                  'processing',
                  'unknown',
                  'requires_review',
                ].includes(selectedDisbursement.status) ? (
                  <button
                    type="button"
                    className="btn-secondary"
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
                {selectedDisbursement.status ===
                'failed' ? (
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
                {selectedDisbursement.status ===
                'requires_review' ? (
                  <button
                    type="button"
                    className="btn-blue"
                    onClick={() =>
                      setActionDialog({
                        kind: 'resolve',
                        id: selectedDisbursement.id,
                      })
                    }
                  >
                    Resolve review
                  </button>
                ) : null}
                {selectedDisbursement.status ===
                'succeeded' ? (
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
            <h4 className={`pt-5 ${HEADING_CLASS}`}>
              Provider Attempts
            </h4>
            <div className="mt-2 space-y-2">
              {selectedDisbursement.attempts.map(
                (attempt) => (
                  <div
                    key={attempt.id}
                    className={`bg-card shadow-0 space-y-0 pb-0.5 border-l-4 ${borderClasses(attempt.status)} pl-3`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold">
                        Attempt {attempt.attemptNumber}
                      </span>
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClasses(attempt.status)}`}
                      >
                        {formatStatus(attempt.status)}
                      </span>
                    </div>
                    <div className="mt-1 break-all text-xs text-muted-foreground">
                      Ref: {attempt.providerChargeId}
                    </div>
                    {attempt.errorCode ? (
                      <div className="mt-1 text-xs font-medium text-amber-600">
                        {formatStatus(attempt.errorCode)}
                      </div>
                    ) : null}
                    {attempt.sanitizedErrorMessage ? (
                      <div
                        className={`mt-1 text-xs ${textColorClasses(attempt.status)}`}
                      >
                        {attempt.sanitizedErrorMessage}
                      </div>
                    ) : null}
                  </div>
                ),
              )}
              {selectedDisbursement.attempts.length ===
              0 ? (
                <p className="text-sm text-muted-foreground">
                  No provider attempts. This may be a manual
                  bank payment.
                </p>
              ) : null}
            </div>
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
            className="h-full w-full overflow-y-auto bg-white p-5 dark:bg-slate-950 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Payout batch
                </p>
                <h3
                  id={panelTitleId + '-3'}
                  className="mt-1 text-lg font-semibold"
                >
                  {selectedBatch.scheduleKey}
                </h3>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelectedBatch(null)}
              >
                Close
              </button>
            </div>
            <div className="mt-5 space-y-2">
              {selectedBatch.disbursements.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="admin-panel-muted flex w-full items-center justify-between gap-4 p-3 text-left hover:bg-muted"
                  onClick={() => {
                    setSelectedBatch(null);
                    loadDisbursementMutation.mutate(
                      item.id,
                    );
                  }}
                >
                  <div>
                    <div>
                      {driverNameLink(
                        item.driverId,
                        item.driverName,
                        'text-sm font-semibold',
                      )}
                    </div>
                    <div className="text-xs capitalize text-muted-foreground">
                      {formatStatus(item.source)} ·{' '}
                      {formatStatus(item.methodType)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold">
                      {formatMoney(item.amountMwk)}
                    </div>
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClasses(item.status)}`}
                    >
                      {formatStatus(item.status)}
                    </span>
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
          size="sm"
        >
          <div
            className="w-full bg-white dark:bg-slate-950 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="border-b border-border p-5">
              <h3
                id={panelTitleId + '-4'}
                className="text-base font-semibold text-foreground"
              >
                {actionDialog.kind === 'execute'
                  ? 'Execute payout run'
                  : actionDialog.kind === 'resolve'
                    ? 'Resolve provider review'
                    : actionDialog.kind === 'reverse'
                      ? 'Reverse successful payout'
                      : 'Reject manual import'}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {actionDialog.kind === 'execute'
                  ? 'The active system configuration still determines dry-run versus live provider submission.'
                  : actionDialog.kind === 'reverse'
                    ? 'The driver will owe the payout amount, recovered from future earnings. To link the reversal to a fare dispute, reverse it from that dispute’s page.'
                    : 'This financial action is audited. Record enough evidence for a later reconciliation review.'}
              </p>
            </div>
            <div className="space-y-4 p-5">
              {actionDialog.kind === 'resolve' ? (
                <div>
                  <label className="mb-2 block text-xs font-semibold text-gray-700">
                    Resolution
                  </label>
                  <SelectorMenu
                    menuRef={resolutionMenu.menuRef}
                    isOpen={resolutionMenu.isOpen}
                    selectedLabel={selectorLabel(
                      resolutionOptions,
                      actionStatus,
                    )}
                    options={resolutionOptions}
                    onToggle={resolutionMenu.toggleMenu}
                    onSelect={(value) => {
                      setActionStatus(
                        value as 'succeeded' | 'failed',
                      );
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
                    <label className="mb-2 block text-xs font-semibold text-gray-700">
                      Evidence and reason
                    </label>
                    <TextAreaControl
                      className="input-corporate min-h-28 py-2"
                      value={actionReason}
                      onChange={(event) =>
                        setActionReason(event.target.value)
                      }
                      placeholder="Describe the provider evidence, bank record, or correction reason."
                    />
                  </div>
                  {actionDialog.kind === 'resolve' ? (
                    <div>
                      <label className="mb-2 block text-xs font-semibold text-gray-700">
                        Provider reference (optional)
                      </label>
                      <InputControl
                        className="input-corporate"
                        value={actionReference}
                        onChange={(event) =>
                          setActionReference(
                            event.target.value,
                          )
                        }
                      />
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
            <div className="flex flex-row-reverse gap-2 border-t border-border bg-gray-50 p-4 dark:bg-slate-900">
              <button
                type="button"
                className={
                  actionDialog.kind === 'execute' ||
                  actionDialog.kind === 'reverse'
                    ? 'btn-red'
                    : 'btn-green'
                }
                disabled={
                  (actionDialog.kind !== 'execute' &&
                    !actionReason.trim()) ||
                  executeRunMutation.isPending ||
                  disbursementActionMutation.isPending ||
                  rejectMutation.isPending
                }
                onClick={submitActionDialog}
              >
                {actionDialog.kind === 'execute'
                  ? 'Execute run'
                  : actionDialog.kind === 'resolve'
                    ? 'Apply resolution'
                    : actionDialog.kind === 'reverse'
                      ? 'Reverse payout'
                      : 'Reject import'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={closeActionDialog}
              >
                Cancel
              </button>
            </div>
          </div>
        </AdminSidePanel>
      ) : null}
      {fundingOpen && (
        <PlatformFundingPanel
          onClose={() => setFundingOpen(false)}
        />
      )}
    </div>
  );
}
