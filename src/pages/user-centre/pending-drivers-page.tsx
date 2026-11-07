import { useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { useState, useEffect, useMemo } from 'react';
import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Link,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  getDrivers,
  approveDriver,
  reverseDriverRejection,
  forceApproveDriver,
  rejectDriver,
  getPendingDocuments,
  approveDocument,
  getCorporateDriverRequests,
  reviewCorporateDriverRequest,
  batchApproveDrivers,
  downloadDriverBatchReportZip,
  getVehicleRequests,
  reviewVehicleRequest,
  batchReviewVehicleRequests,
  getDriver,
  getPendingApprovalCount,
  getPendingDocumentsCount,
  getPendingCorporateRequestsCount,
  getPendingVehicleRequestsCount,
  sendPendingApprovalsReminder,
  assignPendingApprovals,
  getPendingApprovalAssignments,
  type ApprovalAssignmentKind,
  type PendingApprovalAssignment,
} from '../../api';
import {
  AssignActorPanel,
  approvalKindNoun,
} from '../../components/assign-actor-panel';
import { StatusPill } from '../../components/status-pill';
import {
  DataSelector,
  DateInputField,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  ScrollableTabNav,
  // SelectorMenu,
  ClickableSelectorTab,
  type ScrollableTabNavItem,
  type RowActionItem,
  MetricsGrid,
  MetricCard,
} from '../../components';
import { SchedulingPanel } from '../../components/scheduling-panel';
import { useAuth } from '../../context/auth-context';
// import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  CorporateDriverRequest,
  DriverSummary,
  DriverRegistrationCorrectionCode,
  DriverVehicleRequest,
  Vehicle,
} from '../../types';
import {
  adminPollingTiers,
  adminQueryKeys,
} from '../../utils/admin-query';
import {
  hasAnyAdminTier,
  hasAdminTier,
} from '../../utils/admin-access';
import {
  formatDate as formatAdminDate,
  formatMK,
  formatRegistrationOrigin,
} from '../../utils/formatters';
import {
  EcorideSearchIcon,
  EcorideSuccessIcon,
} from '@/icons-barrel';

type TabType =
  'drivers' | 'documents' | 'corporate' | 'vehicles';

const ASSIGNMENT_KIND_BY_TAB: Record<
  TabType,
  ApprovalAssignmentKind
> = {
  drivers: 'driver_registration',
  documents: 'compliance_document',
  corporate: 'corporate_enrolment',
  vehicles: 'vehicle_request',
};

const TAB_HEADER_CONFIG: Record<
  TabType,
  { title: string; subtitle: string }
> = {
  drivers: {
    title: 'Pending Driver Registrations',
    subtitle:
      'Review, approve, or reject new driver self-registrations and KYC profiles.',
  },
  documents: {
    title: 'Pending Compliance Documents',
    subtitle:
      'Verify vehicle certificates of fitness (COF), insurance policies, and driver licenses.',
  },
  corporate: {
    title: 'Corporate Driver Enrolment Requests',
    subtitle:
      'Review driver applications submitted for corporate fleet assignment and billing.',
  },
  vehicles: {
    title: 'Pending Vehicle Requests',
    subtitle:
      'Review driver requests to add, update, or reassign operational vehicles.',
  },
};

// const reviewStatusOptions = [
//   { value: 'pending', label: 'Pending' },
//   { value: 'reviewed', label: 'Reviewed' },
// ];

const registrationCorrectionOptions = [
  { value: 'licence', label: "Driver's licence" },
  { value: 'profile', label: 'Driver profile' },
  { value: 'vehicle', label: 'Vehicle information' },
  {
    value: 'support',
    label: 'Support-assisted correction',
  },
];

// Review timestamps belong to the approval decision, not registration or later
// profile edits. Older summary responses omit approvedAt; reuse driver details.
function getDriverReviewedAt(
  driver: Pick<
    DriverSummary,
    | 'approvalStatus'
    | 'approvedAt'
    | 'registrationRejectedAt'
    | 'rejectedAt'
  >,
): string | undefined {
  if (driver.approvalStatus === 'approved')
    return driver.approvedAt || undefined;
  if (driver.approvalStatus === 'rejected') {
    return (
      driver.registrationRejectedAt ||
      driver.rejectedAt ||
      undefined
    );
  }
  return undefined;
}

function DriverReviewMetadata({
  driver,
}: {
  driver: DriverSummary;
}) {
  const summaryReviewedAt = getDriverReviewedAt(driver);
  const review = useQuery({
    queryKey: adminQueryKeys.drivers.byId(driver.id),
    queryFn: () => getDriver(driver.id),
    enabled:
      !summaryReviewedAt &&
      ['approved', 'rejected'].includes(
        driver.approvalStatus,
      ),
    staleTime: adminPollingTiers.standard,
  });
  const reviewedAt =
    summaryReviewedAt ||
    (review.data && getDriverReviewedAt(review.data));

  return (
    <div className="mt-3 rounded-lg border border-border bg-gray-50 p-2 text-xs text-foreground">
      <span className="font-medium text-foreground">
        Reviewed:
      </span>{' '}
      <span className="font-mono text-xs">
        {reviewedAt
          ? formatAdminDate(reviewedAt)
          : review.isLoading
            ? 'Loading…'
            : '—'}
      </span>
      {driver.approvedBy && ` by ${driver.approvedBy}`}
      {driver.rejectionReason && (
        <div className="mt-1 text-red-600">
          <span className="font-medium text-red-500">
            Reason:
          </span>{' '}
          {driver.rejectionReason}
        </div>
      )}
    </div>
  );
}

// Inline document image preview component
function DocImagePreview({
  src,
  alt,
}: {
  src?: string | null;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src)
    return (
      <p className="text-xs text-muted-foreground italic">
        No image uploaded
      </p>
    );
  if (failed)
    return (
      <p className="text-xs text-muted-foreground italic">
        Preview unavailable
      </p>
    );
  return (
    <div className="overflow-hidden rounded-lg bg-white w-[256px]">
      <div className="aspect-square">
        <img
          src={src}
          alt={alt}
          className="h-[256px] w-[256px] object-cover object-center"
          onError={() => setFailed(true)}
        />
      </div>
    </div>
  );
}

type ReviewStatus = 'pending' | 'reviewed';

export default function PendingDriversPage() {
  const panelTitleId = useId();
  const dialog = useAdminDialog();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const canApproveDriverRequests =
    isSuperAdmin ||
    user?.approvalPrivileges?.canApproveDriverRequests ===
      true;
  const canApproveDocumentRequests =
    isSuperAdmin ||
    user?.approvalPrivileges?.canApproveDocumentRequests ===
      true;
  const canReviewCorporate = hasAnyAdminTier(user, [
    'super_admin',
    'admin',
  ]);
  const canApproveVehicleRequests =
    isSuperAdmin ||
    hasAdminTier(user, 'fleet_manager') ||
    user?.approvalPrivileges?.canApproveVehicleRequests ===
      true;

  const navigate = useNavigate();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState<TabType>(
    () => {
      const stateTab = (
        location.state as { activeTab?: TabType } | null
      )?.activeTab;
      if (stateTab) return stateTab;
      const params = new URLSearchParams(location.search);
      const tabParam = params.get('tab') as TabType;
      if (
        tabParam &&
        [
          'drivers',
          'documents',
          'corporate',
          'vehicles',
        ].includes(tabParam)
      ) {
        return tabParam;
      }
      return 'drivers';
    },
  );
  const [reviewStatus, setReviewStatus] =
    useState<ReviewStatus>('pending');
  // const statusMenu = useDropdownMenu();

  const [rejectingDriverId, setRejectingDriverId] =
    useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [
    rejectionCorrectionCode,
    setRejectionCorrectionCode,
  ] = useState<DriverRegistrationCorrectionCode>('support');
  const [error, setError] = useState('');

  const [rejectingDocId, setRejectingDocId] = useState<
    string | null
  >(null);
  const [docRejectReason, setDocRejectReason] =
    useState('');
  const [docError, setDocError] = useState('');

  const [rejectingCorporateId, setRejectingCorporateId] =
    useState<string | null>(null);
  const [corporateRejectReason, setCorporateRejectReason] =
    useState('');
  const [corporateError, setCorporateError] = useState('');

  const [
    selectedVehicleRequest,
    setSelectedVehicleRequest,
  ] = useState<DriverVehicleRequest | null>(null);
  const [
    expandedVehicleRequestId,
    setExpandedVehicleRequestId,
  ] = useState<string | null>(null);
  const [
    showVehicleRejectModal,
    setShowVehicleRejectModal,
  ] = useState(false);
  const [
    vehicleRejectionReason,
    setVehicleRejectionReason,
  ] = useState('');
  const [
    selectedVehicleRequestIds,
    setSelectedVehicleRequestIds,
  ] = useState<Set<string>>(new Set());
  const [
    showBatchVehicleRejectModal,
    setShowBatchVehicleRejectModal,
  ] = useState(false);
  const [
    batchVehicleRejectionReason,
    setBatchVehicleRejectionReason,
  ] = useState('');
  const [batchVehicleSuccess, setBatchVehicleSuccess] =
    useState('');
  const [batchVehicleError, setBatchVehicleError] =
    useState('');
  const [inspectionTarget, setInspectionTarget] = useState<{
    driverId: string;
    driverName?: string | null;
  } | null>(null);
  const [contextDriverId, setContextDriverId] = useState<
    string | null
  >(null);

  // Batch selection
  const [selectedDriverIds, setSelectedDriverIds] =
    useState<Set<string>>(() => {
      const addToBatch = (
        location.state as { addToBatch?: string } | null
      )?.addToBatch;
      return addToBatch ? new Set([addToBatch]) : new Set();
    });
  const [selectedDocumentIds, setSelectedDocumentIds] =
    useState<Set<string>>(new Set());
  const [selectedCorporateIds, setSelectedCorporateIds] =
    useState<Set<string>>(new Set());
  const [showBatchRejectModal, setShowBatchRejectModal] =
    useState(false);
  const [
    showBatchDocRejectModal,
    setShowBatchDocRejectModal,
  ] = useState(false);
  const [
    showBatchCorporateRejectModal,
    setShowBatchCorporateRejectModal,
  ] = useState(false);
  const [batchRejectReason, setBatchRejectReason] =
    useState('');
  const [
    batchRejectionCorrectionCode,
    setBatchRejectionCorrectionCode,
  ] = useState<DriverRegistrationCorrectionCode>('support');
  const [batchDocRejectReason, setBatchDocRejectReason] =
    useState('');
  const [
    batchCorporateRejectReason,
    setBatchCorporateRejectReason,
  ] = useState('');
  const [batchError, setBatchError] = useState('');
  const [batchDocError, setBatchDocError] = useState('');
  const [batchCorporateError, setBatchCorporateError] =
    useState('');
  const [batchSuccess, setBatchSuccess] = useState('');
  const [batchDocSuccess, setBatchDocSuccess] =
    useState('');
  const [batchCorporateSuccess, setBatchCorporateSuccess] =
    useState('');
  const [showSchedulingPanel, setShowSchedulingPanel] =
    useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Clear navigation state after reading
  useEffect(() => {
    if (
      (location.state as { addToBatch?: string } | null)
        ?.addToBatch
    ) {
      window.history.replaceState({}, '');
    }
  }, []);

  useEffect(() => {
    setReviewStatus('pending');
    setSelectedDriverIds(new Set());
    setSelectedDocumentIds(new Set());
    setSelectedCorporateIds(new Set());
    setSelectedVehicleRequestIds(new Set());
    setBatchVehicleSuccess('');
    setBatchVehicleError('');
  }, [activeTab]);

  useEffect(() => {
    setSelectedDriverIds(new Set());
    setSelectedDocumentIds(new Set());
    setSelectedCorporateIds(new Set());
    setSelectedVehicleRequestIds(new Set());
    setBatchVehicleSuccess('');
    setBatchVehicleError('');
  }, [reviewStatus]);

  const activeTabRefetchInterval = {
    drivers:
      activeTab === 'drivers'
        ? adminPollingTiers.queue
        : false,
    documents:
      activeTab === 'documents'
        ? adminPollingTiers.queue
        : false,
    corporate:
      activeTab === 'corporate'
        ? adminPollingTiers.queue
        : false,
    vehicles:
      activeTab === 'vehicles'
        ? adminPollingTiers.queue
        : false,
  } as const;

  const {
    data,
    isLoading,
    error: loadError,
  } = useQuery({
    queryKey: adminQueryKeys.drivers.pending,
    queryFn: () =>
      getDrivers({
        approvalStatus: 'pending_approval',
        pageSize: 50,
      }),
    refetchInterval: activeTabRefetchInterval.drivers,
    enabled:
      activeTab === 'drivers' && reviewStatus === 'pending',
  });

  const {
    data: approvedDriversData,
    isLoading: approvedLoading,
    error: approvedError,
  } = useQuery({
    queryKey: ['drivers', { approvalStatus: 'approved' }],
    queryFn: () =>
      getDrivers({
        approvalStatus: 'approved',
        pageSize: 50,
      }),
    enabled:
      activeTab === 'drivers' &&
      reviewStatus === 'reviewed',
  });

  const {
    data: rejectedDriversData,
    isLoading: rejectedLoading,
    error: rejectedError,
  } = useQuery({
    queryKey: ['drivers', { approvalStatus: 'rejected' }],
    queryFn: () =>
      getDrivers({
        approvalStatus: 'rejected',
        pageSize: 50,
      }),
    enabled:
      activeTab === 'drivers' &&
      reviewStatus === 'reviewed',
  });

  const isDriversLoading =
    isLoading || approvedLoading || rejectedLoading;
  const driversLoadError =
    loadError || approvedError || rejectedError;

  const {
    data: docsData,
    isLoading: docsLoading,
    error: docsLoadError,
  } = useQuery({
    queryKey: adminQueryKeys.compliance.pendingDocuments,
    queryFn: () => getPendingDocuments(),
    refetchInterval: activeTabRefetchInterval.documents,
    enabled: activeTab === 'documents',
  });

  const {
    data: corporateData,
    isLoading: corporateLoading,
    error: corporateLoadError,
  } = useQuery({
    queryKey:
      adminQueryKeys.corporate.requestsByStatus('pending'),
    queryFn: () =>
      getCorporateDriverRequests({
        status: 'pending',
        pageSize: 50,
      }),
    refetchInterval: activeTabRefetchInterval.corporate,
    enabled:
      activeTab === 'corporate' &&
      reviewStatus === 'pending',
  });

  const {
    data: approvedCorporateData,
    isLoading: approvedCorpLoading,
    error: approvedCorpError,
  } = useQuery({
    queryKey:
      adminQueryKeys.corporate.requestsByStatus('approved'),
    queryFn: () =>
      getCorporateDriverRequests({
        status: 'approved',
        pageSize: 50,
      }),
    enabled:
      activeTab === 'corporate' &&
      reviewStatus === 'reviewed',
  });

  const {
    data: rejectedCorporateData,
    isLoading: rejectedCorpLoading,
    error: rejectedCorpError,
  } = useQuery({
    queryKey:
      adminQueryKeys.corporate.requestsByStatus('rejected'),
    queryFn: () =>
      getCorporateDriverRequests({
        status: 'rejected',
        pageSize: 50,
      }),
    enabled:
      activeTab === 'corporate' &&
      reviewStatus === 'reviewed',
  });

  const isCorporateLoading =
    corporateLoading ||
    approvedCorpLoading ||
    rejectedCorpLoading;
  const corporateLoadErrorCombined =
    corporateLoadError ||
    approvedCorpError ||
    rejectedCorpError;

  const {
    data: allVehicleRequests,
    isLoading: vehiclesLoading,
  } = useQuery({
    queryKey:
      adminQueryKeys.vehicles.requestsByScope('all'),
    queryFn: () => getVehicleRequests(),
    enabled: activeTab === 'vehicles',
    refetchInterval: activeTabRefetchInterval.vehicles,
  });

  // Lightweight count queries — always enabled so tab badges show immediately.
  // These share query keys with the layout shell, so the cache is reused.
  const { data: shellDriverCount } = useQuery({
    queryKey: adminQueryKeys.shell.pendingApprovals,
    queryFn: getPendingApprovalCount,
    staleTime: adminPollingTiers.standard,
  });
  const { data: shellDocCount } = useQuery({
    queryKey: adminQueryKeys.shell.pendingDocuments,
    queryFn: getPendingDocumentsCount,
    staleTime: adminPollingTiers.standard,
  });
  const { data: shellCorporateCount } = useQuery({
    queryKey: adminQueryKeys.shell.pendingCorporateRequests,
    queryFn: getPendingCorporateRequestsCount,
    staleTime: adminPollingTiers.standard,
  });
  const { data: shellVehicleCount } = useQuery({
    queryKey: adminQueryKeys.shell.pendingVehicleRequests,
    queryFn: getPendingVehicleRequestsCount,
    staleTime: adminPollingTiers.standard,
  });

  const {
    data: contextDriver,
    isLoading: contextDriverLoading,
    error: contextDriverError,
  } = useQuery({
    queryKey: adminQueryKeys.drivers.byId(
      contextDriverId ?? undefined,
    ),
    queryFn: () => getDriver(contextDriverId!),
    enabled: Boolean(contextDriverId),
  });

  // Advisory follow-up actors. Any admin can still approve or reject an assigned item.
  const canAssignActors = hasAnyAdminTier(user, [
    'admin',
    'super_admin',
  ]);
  const activeAssignmentKind =
    ASSIGNMENT_KIND_BY_TAB[activeTab];
  // Documents has no Pending/Reviewed toggle; its list is always pending.
  const showAssignments =
    canAssignActors &&
    (reviewStatus === 'pending' ||
      activeTab === 'documents');
  const { data: assignmentRows } = useQuery({
    queryKey: adminQueryKeys.approvalAssignments.list(
      activeAssignmentKind,
    ),
    queryFn: () =>
      getPendingApprovalAssignments(activeAssignmentKind),
    enabled: showAssignments,
    refetchInterval: adminPollingTiers.standard,
  });
  const assignmentByItem = useMemo(
    () =>
      new Map<string, PendingApprovalAssignment>(
        (assignmentRows ?? []).map((row) => [
          row.itemId,
          row,
        ]),
      ),
    [assignmentRows],
  );
  const [assignTarget, setAssignTarget] = useState<{
    kind: ApprovalAssignmentKind;
    itemIds: string[];
  } | null>(null);

  const clearSelectionForKind = (
    kind: ApprovalAssignmentKind,
  ) => {
    if (kind === 'driver_registration')
      setSelectedDriverIds(new Set());
    else if (kind === 'compliance_document')
      setSelectedDocumentIds(new Set());
    else if (kind === 'corporate_enrolment')
      setSelectedCorporateIds(new Set());
    else setSelectedVehicleRequestIds(new Set());
  };

  const unassignMutation = useMutation({
    mutationFn: (target: {
      kind: ApprovalAssignmentKind;
      itemId: string;
    }) =>
      assignPendingApprovals({
        kind: target.kind,
        itemIds: [target.itemId],
        assigneeUserId: null,
      }),
    onSuccess: (_result, target) => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.approvalAssignments.list(
          target.kind,
        ),
      });
    },
    onError: (error: Error) => {
      void dialog.alert(error.message);
    },
  });

  const assignmentActions = (
    kind: ApprovalAssignmentKind,
    itemId: string,
    isPending: boolean,
  ): RowActionItem[] => {
    if (!canAssignActors || !isPending) return [];
    const current = assignmentByItem.get(itemId);
    const actions: RowActionItem[] = [
      {
        label: current ? 'Reassign actor' : 'Assign actor',
        onSelect: () =>
          setAssignTarget({ kind, itemIds: [itemId] }),
      },
    ];
    if (current) {
      actions.push({
        label: 'Unassign',
        disabled: unassignMutation.isPending,
        onSelect: () => {
          void dialog
            .confirm(
              `Remove ${current.assigneeName} as the actor for this ${approvalKindNoun(kind, 1)}?`,
              { confirmLabel: 'Unassign' },
            )
            .then((confirmed) => {
              if (confirmed)
                unassignMutation.mutate({ kind, itemId });
            });
        },
      });
    }
    return actions;
  };

  const renderAssignedPill = (itemId: string) => {
    const current = assignmentByItem.get(itemId);
    if (!current || !showAssignments) return null;
    return (
      <StatusPill
        tone="info"
        className="mr-2 whitespace-nowrap"
      >
        Assigned · {current.assigneeName}
      </StatusPill>
    );
  };

  const renderBulkAssignButton = (
    kind: ApprovalAssignmentKind,
    selectedIds: Set<string>,
    disabled: boolean,
  ) =>
    canAssignActors ? (
      <button
        type="button"
        onClick={() =>
          setAssignTarget({
            kind,
            itemIds: Array.from(selectedIds),
          })
        }
        disabled={disabled}
        className="btn-secondary text-xs"
      >
        Assign Actor to Selected
      </button>
    ) : null;

  const reminderMutation = useMutation({
    mutationFn: () => sendPendingApprovalsReminder(),
    onSuccess: (response) => {
      void dialog.alert(
        `Pending approvals reminder queued for ${response.recipientCount} operations recipient${response.recipientCount === 1 ? '' : 's'}.`,
      );
    },
    onError: (error: Error) => {
      void dialog.alert(error.message);
    },
  });

  const approveMutation = useMutation({
    mutationFn: approveDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.pending,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setError('');
    },
    onError: (err: Error) => setError(err.message),
  });

  const reverseRejectionMutation = useMutation({
    mutationFn: reverseDriverRejection,
    onSuccess: (driver) => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.pending,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.byId(driver.id),
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setError('');
      setBatchSuccess(
        `${driver.fullName} is pending review again. Registration fee and ledger records were preserved.`,
      );
      setReviewStatus('pending');
    },
    onError: (error: Error) => setError(error.message),
  });

  const forceApproveMutation = useMutation({
    mutationFn: forceApproveDriver,
    onSuccess: (response) => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.pending,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setError('');
      setBatchSuccess(
        `${response.driver.fullName} was approved. ${response.currency} ${response.amountMwk.toLocaleString()} was posted to the driver ledger as an owing balance.`,
      );
    },
    onError: (err: Error) => setError(err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: ({
      id,
      reason,
      correctionCode,
    }: {
      id: string;
      reason: string;
      correctionCode: DriverRegistrationCorrectionCode;
    }) => rejectDriver(id, reason, correctionCode),
    onSuccess: (updatedDriver) => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.pending,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setRejectingDriverId(null);
      setRejectReason('');
      setRejectionCorrectionCode('support');
      setError('');
      setBatchSuccess(
        updatedDriver.registrationFeeSettlementMode ===
          'ledger_deferred'
          ? 'Driver rejected. The existing ledger owing remains; no refund was created.'
          : `Driver rejected. Registration fee refund status: ${(updatedDriver.registrationFeeRefundStatus ?? 'not required').replace(/_/g, ' ')}.`,
      );
    },
    onError: (err: Error) => setError(err.message),
  });

  const approveDocMutation = useMutation({
    mutationFn: (variables: {
      id: string;
      approved: boolean;
      rejectionReason?: string;
    }) =>
      approveDocument(variables.id, {
        approved: variables.approved,
        rejectionReason: variables.rejectionReason,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey:
          adminQueryKeys.compliance.pendingDocuments,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setRejectingDocId(null);
      setDocRejectReason('');
      setDocError('');
    },
    onError: (err: Error) => setDocError(err.message),
  });

  const reviewCorporateMutation = useMutation({
    mutationFn: ({
      id,
      approved,
      rejectionReason,
    }: {
      id: string;
      approved: boolean;
      rejectionReason?: string;
    }) =>
      reviewCorporateDriverRequest(id, {
        approved,
        rejectionReason,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporate.requests,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setRejectingCorporateId(null);
      setCorporateRejectReason('');
      setCorporateError('');
    },
    onError: (err: Error) => setCorporateError(err.message),
  });

  const handleRejectDriver = (driverId: string) => {
    if (!rejectReason.trim()) {
      setError('Please provide a reason for rejection');
      return;
    }
    rejectMutation.mutate({
      id: driverId,
      reason: rejectReason,
      correctionCode: rejectionCorrectionCode,
    });
  };

  const handleApproveDocument = (docId: string) => {
    if (confirm('Approve this document?')) {
      approveDocMutation.mutate({
        id: docId,
        approved: true,
      });
    }
  };

  const handleRejectDocument = (docId: string) => {
    if (!docRejectReason.trim()) {
      setDocError('Please provide a reason for rejection');
      return;
    }
    approveDocMutation.mutate({
      id: docId,
      approved: false,
      rejectionReason: docRejectReason,
    });
  };

  const handleRejectCorporate = (requestId: string) => {
    if (!corporateRejectReason.trim()) {
      setCorporateError(
        'Please provide a reason for rejection',
      );
      return;
    }
    reviewCorporateMutation.mutate({
      id: requestId,
      approved: false,
      rejectionReason: corporateRejectReason,
    });
  };

  const approveVehicleMutation = useMutation({
    mutationFn: (request: DriverVehicleRequest) =>
      reviewVehicleRequest(request.id, { approved: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.vehicles.requests,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setSelectedVehicleRequest(null);
    },
  });

  const rejectVehicleMutation = useMutation({
    mutationFn: ({
      id,
      reason,
    }: {
      id: string;
      reason: string;
    }) =>
      reviewVehicleRequest(id, {
        approved: false,
        rejectionReason: reason,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.vehicles.requests,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setShowVehicleRejectModal(false);
      setVehicleRejectionReason('');
      setSelectedVehicleRequest(null);
    },
  });

  const batchReviewVehicleMutation = useMutation({
    mutationFn: (variables: {
      approved: boolean;
      rejectionReason?: string;
    }) =>
      batchReviewVehicleRequests({
        requestIds: Array.from(selectedVehicleRequestIds),
        approved: variables.approved,
        rejectionReason: variables.rejectionReason,
      }),
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.vehicles.requests,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setSelectedVehicleRequestIds(new Set());
      const action = variables.approved
        ? 'approved'
        : 'rejected';
      setBatchVehicleSuccess(
        `${result.totalSucceeded} vehicle request${result.totalSucceeded === 1 ? '' : 's'} ${action}.${result.totalFailed ? ` ${result.totalFailed} failed.` : ''}`,
      );
    },
    onError: (error) => {
      setBatchVehicleError(
        (error as Error).message ||
          'Failed to review selected vehicle requests.',
      );
    },
  });

  const handleApproveVehicle = async (
    request: DriverVehicleRequest,
  ) => {
    if (
      await dialog.confirm(
        `Approve this ${request.requestType} request from ${request.driverName || 'driver'}?`,
      )
    ) {
      approveVehicleMutation.mutate(request);
    }
  };

  const handleRejectVehicle = () => {
    if (
      selectedVehicleRequest &&
      vehicleRejectionReason.trim()
    ) {
      rejectVehicleMutation.mutate({
        id: selectedVehicleRequest.id,
        reason: vehicleRejectionReason,
      });
    }
  };

  const openVehicleRejectModal = (
    request: DriverVehicleRequest,
  ) => {
    setSelectedVehicleRequest(request);
    setShowVehicleRejectModal(true);
  };

  const handleBatchApproveVehicle = async () => {
    if (selectedVehicleRequestIds.size === 0) return;
    if (
      await dialog.confirm(
        `Approve ${selectedVehicleRequestIds.size} selected vehicle request${selectedVehicleRequestIds.size === 1 ? '' : 's'}?`,
      )
    ) {
      batchReviewVehicleMutation.mutate({ approved: true });
    }
  };

  const handleBatchRejectVehicle = () => {
    if (!batchVehicleRejectionReason.trim()) {
      setBatchVehicleError(
        'Please provide a rejection reason.',
      );
      return;
    }
    batchReviewVehicleMutation.mutate({
      approved: false,
      rejectionReason: batchVehicleRejectionReason.trim(),
    });
    setShowBatchVehicleRejectModal(false);
    setBatchVehicleRejectionReason('');
  };

  const batchApproveMutation = useMutation({
    mutationFn: () =>
      batchApproveDrivers({
        driverIds: Array.from(selectedDriverIds),
        approved: true,
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.pending,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      setBatchSuccess(
        `Approved ${result.totalSucceeded} driver${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`,
      );
      setSelectedDriverIds(new Set());
      setBatchError('');
    },
    onError: (err: Error) => setBatchError(err.message),
  });

  const batchRejectMutation = useMutation({
    mutationFn: () =>
      batchApproveDrivers({
        driverIds: Array.from(selectedDriverIds),
        approved: false,
        rejectionReason: batchRejectReason,
        correctionCode: batchRejectionCorrectionCode,
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.pending,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      const refundsNeedingAttention = (
        result.financialOutcomes ?? []
      ).filter((item) =>
        ['action_pending', 'failed', 'unknown'].includes(
          item.refundStatus,
        ),
      ).length;
      setBatchSuccess(
        `Rejected ${result.totalSucceeded} driver${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}${refundsNeedingAttention > 0 ? ` ${refundsNeedingAttention} refund case${refundsNeedingAttention === 1 ? '' : 's'} need Criticality attention.` : ''}`,
      );
      setSelectedDriverIds(new Set());
      setBatchRejectReason('');
      setBatchRejectionCorrectionCode('support');
      setShowBatchRejectModal(false);
      setBatchError('');
    },
    onError: (err: Error) => setBatchError(err.message),
  });

  const batchApproveDocumentsMutation = useMutation({
    mutationFn: async () => {
      const selectedIds = Array.from(selectedDocumentIds);
      const results = await Promise.allSettled(
        selectedIds.map((id) =>
          approveDocument(id, { approved: true }),
        ),
      );
      const totalSucceeded = results.filter(
        (result) => result.status === 'fulfilled',
      ).length;
      return {
        totalSucceeded,
        totalFailed: selectedIds.length - totalSucceeded,
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey:
          adminQueryKeys.compliance.pendingDocuments,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      setBatchDocSuccess(
        `Approved ${result.totalSucceeded} document${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`,
      );
      setSelectedDocumentIds(new Set());
      setBatchDocError('');
    },
    onError: (err: Error) => setBatchDocError(err.message),
  });

  const batchRejectDocumentsMutation = useMutation({
    mutationFn: async () => {
      const selectedIds = Array.from(selectedDocumentIds);
      const results = await Promise.allSettled(
        selectedIds.map((id) =>
          approveDocument(id, {
            approved: false,
            rejectionReason: batchDocRejectReason,
          }),
        ),
      );
      const totalSucceeded = results.filter(
        (result) => result.status === 'fulfilled',
      ).length;
      return {
        totalSucceeded,
        totalFailed: selectedIds.length - totalSucceeded,
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey:
          adminQueryKeys.compliance.pendingDocuments,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      setBatchDocSuccess(
        `Rejected ${result.totalSucceeded} document${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`,
      );
      setSelectedDocumentIds(new Set());
      setBatchDocRejectReason('');
      setShowBatchDocRejectModal(false);
      setBatchDocError('');
    },
    onError: (err: Error) => setBatchDocError(err.message),
  });

  const batchApproveCorporateMutation = useMutation({
    mutationFn: async () => {
      const selectedIds = Array.from(selectedCorporateIds);
      const results = await Promise.allSettled(
        selectedIds.map((id) =>
          reviewCorporateDriverRequest(id, {
            approved: true,
          }),
        ),
      );
      const totalSucceeded = results.filter(
        (result) => result.status === 'fulfilled',
      ).length;
      return {
        totalSucceeded,
        totalFailed: selectedIds.length - totalSucceeded,
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporate.requests,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      setBatchCorporateSuccess(
        `Approved ${result.totalSucceeded} request${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`,
      );
      setSelectedCorporateIds(new Set());
      setBatchCorporateError('');
    },
    onError: (err: Error) =>
      setBatchCorporateError(err.message),
  });

  const batchRejectCorporateMutation = useMutation({
    mutationFn: async () => {
      const selectedIds = Array.from(selectedCorporateIds);
      const results = await Promise.allSettled(
        selectedIds.map((id) =>
          reviewCorporateDriverRequest(id, {
            approved: false,
            rejectionReason: batchCorporateRejectReason,
          }),
        ),
      );
      const totalSucceeded = results.filter(
        (result) => result.status === 'fulfilled',
      ).length;
      return {
        totalSucceeded,
        totalFailed: selectedIds.length - totalSucceeded,
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporate.requests,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.drivers.all,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.stats.all,
      });
      setBatchCorporateSuccess(
        `Rejected ${result.totalSucceeded} request${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`,
      );
      setSelectedCorporateIds(new Set());
      setBatchCorporateRejectReason('');
      setShowBatchCorporateRejectModal(false);
      setBatchCorporateError('');
    },
    onError: (err: Error) =>
      setBatchCorporateError(err.message),
  });

  const handleBatchPrintReports = async () => {
    try {
      await downloadDriverBatchReportZip(
        Array.from(selectedDriverIds),
      );
    } catch (err) {
      setBatchError(
        err instanceof Error
          ? err.message
          : 'Failed to download reports.',
      );
    }
  };

  const toggleDriverSelection = (id: string) => {
    setSelectedDriverIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const allIds = filteredDrivers.map(
      (driver) => driver.id,
    );
    if (allIds.every((id) => selectedDriverIds.has(id))) {
      setSelectedDriverIds(new Set());
    } else {
      setSelectedDriverIds(new Set(allIds));
    }
  };

  const toggleDocumentSelection = (id: string) => {
    setSelectedDocumentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllDocuments = () => {
    const allIds = filteredDocuments.map((doc) => doc.id);
    if (allIds.every((id) => selectedDocumentIds.has(id))) {
      setSelectedDocumentIds(new Set());
    } else {
      setSelectedDocumentIds(new Set(allIds));
    }
  };

  const toggleCorporateSelection = (id: string) => {
    setSelectedCorporateIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllCorporate = () => {
    const allIds = filteredCorporateRequests.map(
      (request) => request.id,
    );
    if (
      allIds.every((id) => selectedCorporateIds.has(id))
    ) {
      setSelectedCorporateIds(new Set());
    } else {
      setSelectedCorporateIds(new Set(allIds));
    }
  };

  const toggleVehicleRequestSelection = (id: string) => {
    setSelectedVehicleRequestIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllSelectableVehicleRequests = () => {
    setBatchVehicleSuccess('');
    setBatchVehicleError('');
    setSelectedVehicleRequestIds((previous) => {
      if (
        filteredVehicleRequests.length > 0 &&
        filteredVehicleRequests.every((request) =>
          previous.has(request.id),
        )
      ) {
        return new Set();
      }
      return new Set(
        filteredVehicleRequests.map(
          (request) => request.id,
        ),
      );
    });
  };

  const formatDateTime = (value: string) =>
    formatAdminDate(value);

  const fromBoundary = fromDate
    ? new Date(`${fromDate}T00:00:00`)
    : null;
  const toBoundary = toDate
    ? new Date(`${toDate}T23:59:59.999`)
    : null;
  const normalizedSearch = searchTerm.trim().toLowerCase();

  const isDateInRange = (
    dateValue: string | null | undefined,
  ) => {
    if (!dateValue) return true;
    const parsedDate = new Date(dateValue);
    if (Number.isNaN(parsedDate.getTime())) return false;
    if (fromBoundary && parsedDate < fromBoundary)
      return false;
    if (toBoundary && parsedDate > toBoundary) return false;
    return true;
  };

  const driversList = useMemo(() => {
    if (reviewStatus === 'pending') {
      return data?.drivers ?? [];
    } else {
      const approved = approvedDriversData?.drivers ?? [];
      const rejected = rejectedDriversData?.drivers ?? [];
      return [...approved, ...rejected].sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      );
    }
  }, [
    reviewStatus,
    data?.drivers,
    approvedDriversData?.drivers,
    rejectedDriversData?.drivers,
  ]);

  const filteredDrivers = useMemo(() => {
    const drivers = driversList;
    return drivers.filter((driver) => {
      if (!isDateInRange(driver.createdAt)) return false;
      if (!normalizedSearch) return true;

      const driverId = driver.id?.toLowerCase() ?? '';
      const userId = driver.userId?.toLowerCase() ?? '';
      const cleanSearch = normalizedSearch.replace(
        /[^a-z0-9]/g,
        '',
      );
      const cleanDriverId = driverId.replace(
        /[^a-z0-9]/g,
        '',
      );
      const cleanUserId = userId.replace(/[^a-z0-9]/g, '');
      const matchesId =
        driverId.includes(normalizedSearch) ||
        userId.includes(normalizedSearch) ||
        (cleanSearch.length >= 4 &&
          (cleanDriverId.includes(cleanSearch) ||
            cleanUserId.includes(cleanSearch)));

      const searchableText = [
        driver.fullName,
        driver.email,
        driver.phone,
        driver.licenseNumber,
        driver.nationalId,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return (
        searchableText.includes(normalizedSearch) ||
        matchesId
      );
    });
  }, [
    driversList,
    normalizedSearch,
    fromBoundary,
    toBoundary,
  ]);

  const selectedDrivers = useMemo(
    () =>
      filteredDrivers.filter((driver) =>
        selectedDriverIds.has(driver.id),
      ),
    [filteredDrivers, selectedDriverIds],
  );

  const hasSelectedDriversWithUnpaidFee =
    selectedDrivers.some(
      (driver) => driver.registrationFeeStatus !== 'paid',
    );

  const buildDriverReviewActions = (
    driver: DriverSummary,
  ): RowActionItem[] => {
    if (reviewStatus !== 'pending') {
      const actions: RowActionItem[] = [
        {
          label: 'View details',
          onSelect: () => navigate(`/drivers/${driver.id}`),
        },
      ];
      if (
        driver.approvalStatus === 'rejected' &&
        canApproveDriverRequests
      ) {
        actions.push({
          label: 'Reverse rejection',
          disabled: reverseRejectionMutation.isPending,
          onSelect: async () => {
            if (
              await dialog.confirm(
                `Return ${driver.fullName} to pending review? Their registration fee, refund status and ledger owing will be preserved. Approval remains a separate action.`,
              )
            )
              reverseRejectionMutation.mutate(driver.id);
          },
        });
      }
      return actions;
    }

    const actions: RowActionItem[] = [
      {
        label: 'View details',
        onSelect: () => navigate(`/drivers/${driver.id}`),
      },
      {
        label: 'Approve',
        disabled:
          approveMutation.isPending ||
          forceApproveMutation.isPending ||
          driver.registrationFeeStatus !== 'paid',
        onSelect: () => {
          if (driver.registrationFeeStatus !== 'paid') {
            setError(
              'Registration fee must be paid before approval. A super admin can use Force Approval.',
            );
            return;
          }

          if (
            confirm(
              `Approve ${driver.fullName}? They will be able to log in and accept rides.`,
            )
          ) {
            approveMutation.mutate(driver.id);
          }
        },
      },
    ];

    if (
      isSuperAdmin &&
      driver.registrationFeeStatus !== 'paid'
    ) {
      actions.push({
        label: 'Force Approval',
        tone: 'danger',
        disabled:
          approveMutation.isPending ||
          forceApproveMutation.isPending,
        onSelect: () => {
          const confirmed = confirm(
            `Force approve ${driver.fullName}? The configured registration fee will be posted to their ledger as an owing balance, then their account and documents will be approved.`,
          );
          if (confirmed) {
            setError('');
            setBatchSuccess('');
            forceApproveMutation.mutate(driver.id);
          }
        },
      });
    }

    actions.push({
      label: 'Reject',
      tone: 'danger',
      disabled: forceApproveMutation.isPending,
      onSelect: () => setRejectingDriverId(driver.id),
    });

    return actions;
  };

  const filteredDocuments = useMemo(() => {
    const documents = docsData ?? [];
    return documents.filter((doc) => {
      if (
        !isDateInRange(
          (doc as { createdAt?: string }).createdAt,
        )
      )
        return false;
      if (!normalizedSearch) return true;

      const searchableText = [
        doc.driverName,
        doc.documentType,
        doc.vehicleMakeModel,
        doc.vehiclePlateNumber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(normalizedSearch);
    });
  }, [
    docsData,
    normalizedSearch,
    fromBoundary,
    toBoundary,
  ]);

  const corporateList = useMemo(() => {
    if (reviewStatus === 'pending') {
      return corporateData?.requests ?? [];
    } else {
      const approved =
        approvedCorporateData?.requests ?? [];
      const rejected =
        rejectedCorporateData?.requests ?? [];
      return [...approved, ...rejected].sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt).getTime() -
          new Date(a.updatedAt || a.createdAt).getTime(),
      );
    }
  }, [
    reviewStatus,
    corporateData?.requests,
    approvedCorporateData?.requests,
    rejectedCorporateData?.requests,
  ]);

  const filteredCorporateRequests = useMemo(() => {
    const requests = corporateList;
    return requests.filter((request) => {
      if (!isDateInRange(request.createdAt)) return false;
      if (!normalizedSearch) return true;

      const searchableText = [
        request.driverName,
        request.driverEmail,
        request.driverPhone,
        request.licenseNumber,
        request.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(normalizedSearch);
    });
  }, [
    corporateList,
    normalizedSearch,
    fromBoundary,
    toBoundary,
  ]);

  const pendingVehicleRequests = useMemo(
    () =>
      (allVehicleRequests ?? []).filter(
        (request) => request.status === 'pending',
      ),
    [allVehicleRequests],
  );

  const reviewedVehicleRequests = useMemo(
    () =>
      (allVehicleRequests ?? [])
        .filter(
          (request) =>
            request.status === 'approved' ||
            request.status === 'rejected',
        )
        .sort(
          (a, b) =>
            new Date(
              b.reviewedAt || b.createdAt,
            ).getTime() -
            new Date(a.reviewedAt || a.createdAt).getTime(),
        ),
    [allVehicleRequests],
  );

  const currentVehicleRequests =
    reviewStatus === 'pending'
      ? pendingVehicleRequests
      : reviewedVehicleRequests;

  const filteredVehicleRequests = useMemo(() => {
    const source = currentVehicleRequests ?? [];
    const term = normalizedSearch;

    return source.filter((request) => {
      if (!isDateInRange(request.createdAt)) return false;
      if (!term) return true;

      const searchable = [
        request.driverName,
        request.requestType,
        request.status,
        request.make,
        request.model,
        request.licensePlate,
        request.vehicleCode,
        request.notes,
        request.rejectionReason,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(term);
    });
  }, [
    currentVehicleRequests,
    normalizedSearch,
    fromBoundary,
    toBoundary,
  ]);

  const driverContextVehicleRequests = useMemo(() => {
    if (!contextDriverId) return [];
    return (allVehicleRequests ?? [])
      .filter(
        (request) => request.driverId === contextDriverId,
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime(),
      );
  }, [allVehicleRequests, contextDriverId]);

  const getVehicleRideCount = (
    vehicle: Vehicle,
  ): number | null => {
    const maybeVehicle = vehicle as Vehicle & {
      rideCount?: number;
      totalTrips?: number;
    };
    if (typeof maybeVehicle.rideCount === 'number')
      return maybeVehicle.rideCount;
    if (typeof maybeVehicle.totalTrips === 'number')
      return maybeVehicle.totalTrips;
    return null;
  };

  // Prefer full-data counts when the tab data is loaded; otherwise fall back
  // to the lightweight shell count so badges are visible before clicking a tab.
  const pendingDriverCount =
    data?.totalCount ?? shellDriverCount?.count ?? 0;
  const pendingDocumentCount = docsData
    ? docsData.length
    : (shellDocCount?.count ?? 0);
  const pendingCorporateCount =
    corporateData?.total ?? shellCorporateCount?.count ?? 0;
  const pendingVehicleCount = allVehicleRequests
    ? pendingVehicleRequests.length
    : (shellVehicleCount?.count ?? 0);

  // Scrollable Tabs
  const tabs: ScrollableTabNavItem<TabType>[] = [
    {
      value: 'drivers',
      label: 'Driver Registrations',
      count: pendingDriverCount,
    },
    {
      value: 'documents',
      label: 'Compliance Documents',
      count: pendingDocumentCount,
    },
    {
      value: 'corporate',
      label: 'Corporate Driver Enrolment',
      count: pendingCorporateCount,
    },
    {
      value: 'vehicles',
      label: 'Vehicle Requests',
      count: pendingVehicleCount,
    },
  ];

  const getDriverInitials = (fullName: string) =>
    fullName
      .split(' ')
      .map((name) => name[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  const resolveDocumentType = (doc: {
    documentType: 'cof' | 'insurance';
    cofPictureUrl?: string;
    cofNumber?: string;
    cofExpiryDate?: string;
    insurancePictureUrl?: string;
    insuranceNumber?: string;
    insuranceProvider?: string;
    insuranceExpiryDate?: string;
  }): 'cof' | 'insurance' => {
    const hasCofEvidence = Boolean(
      doc.cofPictureUrl ||
      doc.cofNumber ||
      doc.cofExpiryDate,
    );
    const hasInsuranceEvidence = Boolean(
      doc.insurancePictureUrl ||
      doc.insuranceNumber ||
      doc.insuranceProvider ||
      doc.insuranceExpiryDate,
    );

    if (hasCofEvidence && !hasInsuranceEvidence)
      return 'cof';
    if (hasInsuranceEvidence && !hasCofEvidence)
      return 'insurance';
    return doc.documentType;
  };

  const renderDocumentPill = (
    label: string,
    href?: string | null,
  ) => {
    const isEnabled = Boolean(href);

    return isEnabled ? (
      <a
        href={href!}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-full border border-primary-200 bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700 transition-colors hover:border-primary-300 hover:bg-primary-100 dark:border-[var(--admin-dark-border)] dark:bg-transparent dark:text-white dark:hover:bg-white/5"
      >
        {label}
      </a>
    ) : (
      <span
        className="inline-flex cursor-not-allowed items-center rounded-full border border-border bg-gray-100 px-2 py-0.5 text-xs font-medium text-muted-foreground dark:border-[var(--admin-dark-border)] dark:bg-transparent dark:text-white/60"
        aria-disabled="true"
      >
        {label}
      </span>
    );
  };

  if (driversLoadError && activeTab === 'drivers') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-600">
          Failed to load drivers
        </p>
      </div>
    );
  }

  if (docsLoadError && activeTab === 'documents') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-600">
          Failed to load pending documents
        </p>
      </div>
    );
  }

  if (
    corporateLoadErrorCombined &&
    activeTab === 'corporate'
  ) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-600">
          Failed to load corporate driver requests
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Scrollable Tabs */}
      <div className="mb-0 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between border-b border-border -mx-5 pb-5">
        <ScrollableTabNav
          className="px-5"
          items={tabs}
          activeValue={activeTab}
          onChange={setActiveTab}
        />
      </div>

      {activeTab !== 'documents' && (
        <div className="pt-2">
          <ClickableSelectorTab<ReviewStatus>
            ariaLabel="Message filters"
            items={[
              { value: 'pending', label: 'Pending' },
              { value: 'reviewed', label: 'Reviewed' },
              // { value: 'system', label: 'System' },
            ]}
            activeValue={reviewStatus}
            onChange={(value) =>
              setReviewStatus(value as ReviewStatus)
            }
          />
        </div>
      )}

      {/* Header */}
      <PageHeader
        title={TAB_HEADER_CONFIG[activeTab].title}
        subtitle={TAB_HEADER_CONFIG[activeTab].subtitle}
        right={
          hasAnyAdminTier(user, [
            'admin',
            'super_admin',
          ]) ? (
            <button
              type="button"
              className="btn-green disabled:opacity-50"
              disabled={reminderMutation.isPending}
              onClick={() => reminderMutation.mutate()}
            >
              {reminderMutation.isPending
                ? 'Sending reminder…'
                : 'Send admin email reminder'}
            </button>
          ) : undefined
        }
      />

      <div className="mb-4 flex w-full flex-col gap-2">
        <div className="flex flex-col gap-2 md:flex-row md:items-end">
          <form
            onSubmit={(event) => event.preventDefault()}
            className="w-full md:flex-1"
          >
            <div className="relative w-full">
              <InputControl
                type="text"
                placeholder="Search by name, email, phone, document, or license..."
                value={searchTerm}
                onChange={(event) =>
                  setSearchTerm(event.target.value)
                }
                className="input-corporate rounded-full"
                style={{ paddingLeft: '2.6rem' }}
              />
              <EcorideSearchIcon
                sx={{ fontSize: 16 }}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </form>

          <div className="grid w-full gap-2 md:w-auto md:grid-cols-2">
            <DateInputField
              id="pending-approvals-from-date"
              label="From"
              value={fromDate}
              onChange={setFromDate}
              inputClassName="input h-10"
              containerClassName="w-full md:w-44"
            />
            <DateInputField
              id="pending-approvals-to-date"
              label="To"
              value={toDate}
              onChange={setToDate}
              inputClassName="input h-10"
              containerClassName="w-full md:w-44"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setFromDate('');
              setToDate('');
            }}
            className="btn-tertiary text-xs"
          >
            Clear filters
          </button>
        </div>
      </div>

      {activeTab === 'drivers' && (
        <div>
          {error && (
            <div className="mb-2 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">
                {error}
              </p>
            </div>
          )}

          {batchError && (
            <div className="mb-2 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">
                {batchError}
              </p>
            </div>
          )}

          {batchSuccess && (
            <div className="mb-2 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between">
              <p className="text-xs text-green-700">
                {batchSuccess}
              </p>
              <button
                onClick={() => setBatchSuccess('')}
                className="text-green-600 hover:text-green-800 text-xs ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {isDriversLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredDrivers.length === 0 ? (
            <div className="card text-center py-12">
              <EcorideSuccessIcon
                sx={{ fontSize: 48 }}
                className="mx-auto text-green-400"
              />
              <h3 className="mt-2 text-base font-medium text-foreground">
                {reviewStatus === 'pending'
                  ? 'All caught up!'
                  : 'No reviewed drivers'}
              </h3>
              <p className="mt-1 text-muted-foreground">
                {reviewStatus === 'pending'
                  ? 'No pending driver approvals at this time.'
                  : 'No reviewed driver approvals found.'}
              </p>
              {reviewStatus === 'pending' && (
                <div className="my-4">
                  <Link
                    to="/drivers"
                    className="btn-secondary"
                  >
                    View All Drivers
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Select-all bar for admins with driver approval access */}
              {canApproveDriverRequests &&
                reviewStatus === 'pending' &&
                filteredDrivers.length > 0 && (
                  <div className="mb-5 flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <InputControl
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                        checked={
                          filteredDrivers.length > 0 &&
                          filteredDrivers.every((driver) =>
                            selectedDriverIds.has(
                              driver.id,
                            ),
                          )
                        }
                        onChange={toggleSelectAll}
                      />
                      Select all {filteredDrivers.length}{' '}
                      drivers
                    </label>
                    {selectedDriverIds.size > 0 && (
                      <span className="text-xs text-blue-600 dark:text-blue-400">
                        {selectedDriverIds.size} selected
                      </span>
                    )}
                  </div>
                )}

              {/* Batch action bar */}
              {canApproveDriverRequests &&
                reviewStatus === 'pending' &&
                selectedDriverIds.size > 0 && (
                  <div className="admin-panel mb-5 relative left-0 right-0 z-30 px-4 py-2">
                    <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {selectedDriverIds.size} driver
                        {selectedDriverIds.size !== 1
                          ? 's'
                          : ''}{' '}
                        selected
                      </span>
                      {hasSelectedDriversWithUnpaidFee && (
                        <span className="text-xs text-amber-700 dark:text-amber-300">
                          Registration fee must be paid
                          before batch approval.
                        </span>
                      )}
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <button
                          onClick={() => {
                            if (
                              hasSelectedDriversWithUnpaidFee
                            ) {
                              setBatchError(
                                'Registration fee must be paid for every selected driver before approval.',
                              );
                              return;
                            }

                            if (
                              confirm(
                                `Approve all ${selectedDriverIds.size} selected drivers?`,
                              )
                            ) {
                              batchApproveMutation.mutate();
                            }
                          }}
                          disabled={
                            batchApproveMutation.isPending ||
                            hasSelectedDriversWithUnpaidFee
                          }
                          className="btn-green text-xs"
                        >
                          {batchApproveMutation.isPending
                            ? 'Approving…'
                            : 'Approve Selected'}
                        </button>
                        {renderBulkAssignButton(
                          'driver_registration',
                          selectedDriverIds,
                          batchApproveMutation.isPending,
                        )}
                        <button
                          onClick={() =>
                            setShowSchedulingPanel(true)
                          }
                          className="btn-secondary text-xs"
                        >
                          Schedule Inspection
                        </button>
                        <button
                          onClick={handleBatchPrintReports}
                          className="btn-secondary text-xs"
                        >
                          Print Reports
                        </button>
                        <button
                          onClick={() =>
                            setShowBatchRejectModal(true)
                          }
                          className="btn-danger text-xs"
                        >
                          Reject All
                        </button>
                      </div>
                      <button
                        onClick={() =>
                          setSelectedDriverIds(new Set())
                        }
                        className="ml-auto text-xs text-muted-foreground hover:text-foreground dark:hover:text-gray-200 text-right"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

              {/* Pending Drivers */}
              <ResponsiveDataSurface
                id="table-pending-driver-approvals"
                className="border-t rounded-[0px] border-border -mx-5 px-5 bg-transparent"
                mobileClassName="space-y-0"
                desktopClassName="space-y-0"
                mobile={filteredDrivers.map((driver) => (
                  <div
                    key={driver.id}
                    className={`card ${selectedDriverIds.has(driver.id) ? 'ring-2 ring-blue-500' : ''}`}
                  >
                    <div className="flex items-center gap-2">
                      {canApproveDriverRequests &&
                        reviewStatus === 'pending' && (
                          <InputControl
                            type="checkbox"
                            className="h-4 w-4 shrink-0 rounded border-gray-300"
                            checked={selectedDriverIds.has(
                              driver.id,
                            )}
                            onChange={() =>
                              toggleDriverSelection(
                                driver.id,
                              )
                            }
                            aria-label={`Select ${driver.fullName}`}
                          />
                        )}
                      <Link
                        to={`/drivers/${driver.id}`}
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary-100"
                        aria-label={`View ${driver.fullName}`}
                      >
                        {driver.profilePictureUrl ? (
                          <img
                            src={driver.profilePictureUrl}
                            alt=""
                            className="h-16 w-16 rounded-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-medium text-primary-700">
                            {getDriverInitials(
                              driver.fullName,
                            )}
                          </span>
                        )}
                      </Link>

                      <div className="min-w-0 flex flex-1 flex-col justify-center">
                        <Link
                          to={`/drivers/${driver.id}`}
                          state={{
                            driverIds: filteredDrivers.map(
                              (item) => item.id,
                            ),
                          }}
                          className="block text-xs font-semibold text-foreground hover:text-primary-600"
                        >
                          {driver.fullName}
                        </Link>
                        {driver.approvalStatus ===
                        'pending_approval' ? (
                          <>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Pending account review
                            </p>
                            <span className="inline-flex items-center justify-center self-start text-xs text-muted-foreground">
                              Pending account review
                            </span>
                          </>
                        ) : (
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                                driver.approvalStatus ===
                                'approved'
                                  ? 'badge-green'
                                  : 'badge-red'
                              }`}
                            >
                              {driver.approvalStatus ===
                              'approved'
                                ? 'Approved'
                                : 'Rejected'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 grid gap-2">
                      <div>
                        <p className="admin-mobile-stat-label">
                          Email Address
                        </p>
                        <p className="admin-mobile-stat-value break-all font-mono">
                          {driver.email}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Phone No.
                        </p>
                        <p className="admin-mobile-stat-value break-all font-mono">
                          {driver.phone}
                        </p>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <p className="admin-mobile-stat-label">
                            National ID/Passport
                          </p>
                          <p className="admin-mobile-stat-value break-all font-mono">
                            {driver.nationalId ||
                              'Not provided'}
                          </p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">
                            Driver&apos;s License
                          </p>
                          <p className="admin-mobile-stat-value break-all font-mono">
                            {driver.licenseNumber}
                          </p>
                        </div>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Registered
                        </p>
                        <p className="admin-mobile-stat-value font-mono">
                          {formatDateTime(driver.createdAt)}
                        </p>
                        <p className="admin-mobile-stat-label mt-2">
                          Registration origin
                        </p>
                        <p className="admin-mobile-stat-value break-all">
                          {formatRegistrationOrigin(driver)}
                        </p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">
                          Registration Fee
                        </p>
                        <div className="mt-1 flex items-center gap-2 flex-wrap">
                          <span
                            className={`badge ${driver.registrationFeeStatus === 'paid' ? 'badge-green' : 'badge-yellow'}`}
                          >
                            {driver.registrationFeeStatus ===
                            'paid'
                              ? 'Fee Paid'
                              : 'Fee Unpaid'}
                          </span>
                          {driver.registrationFeeAmountMwk !=
                            null && (
                            <span className="text-xs font-mono text-foreground">
                              MWK{' '}
                              {driver.registrationFeeAmountMwk.toLocaleString()}
                            </span>
                          )}
                          {driver.registrationFeePaidAt && (
                            <span className="text-xs font-mono text-muted-foreground">
                              {formatDateTime(
                                driver.registrationFeePaidAt,
                              )}
                            </span>
                          )}
                          {driver.registrationFeeNotes && (
                            <span className="w-full text-xs text-muted-foreground">
                              {driver.registrationFeeNotes}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {renderDocumentPill(
                        "Driver's License",
                        driver.licenseUrl,
                      )}
                      {renderDocumentPill(
                        'Insurance Badge',
                        driver.insurancePictureUrl,
                      )}
                      {renderDocumentPill(
                        'COF Badge',
                        driver.cofPictureUrl,
                      )}
                    </div>

                    {driver.approvalStatus !==
                      'pending_approval' && (
                      <DriverReviewMetadata
                        driver={driver}
                      />
                    )}

                    <div className="mt-4 flex items-center justify-end border-t border-gray-100 pt-1">
                      {canApproveDriverRequests ? (
                        <>
                          {renderAssignedPill(driver.id)}
                          <RowActionsMenu
                            items={[
                              ...buildDriverReviewActions(
                                driver,
                              ),
                              ...assignmentActions(
                                'driver_registration',
                                driver.id,
                                driver.approvalStatus ===
                                  'pending_approval',
                              ),
                            ]}
                          />
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Approval privilege required
                        </span>
                      )}
                    </div>

                    {rejectingDriverId === driver.id && (
                      <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                        <h4 className="mb-2 font-medium text-red-800">
                          Reject {driver.fullName}
                        </h4>
                        <p className="mb-3 text-xs text-red-600">
                          Please provide a reason for
                          rejecting this registration. This
                          will be sent to the driver.
                        </p>
                        <label className="block text-xs font-semibold text-foreground mb-1">
                          Correction required
                        </label>
                        <DataSelector
                          ariaLabel="Registration correction required"
                          className="mb-3 w-full"
                          value={rejectionCorrectionCode}
                          onChange={(value) =>
                            setRejectionCorrectionCode(
                              value as DriverRegistrationCorrectionCode,
                            )
                          }
                          options={
                            registrationCorrectionOptions
                          }
                        />
                        <p className="mb-3 rounded-lg border border-red-200 bg-card p-3 text-xs text-foreground">
                          {driver.registrationFeeStatus !==
                          'paid'
                            ? 'No registration fee was paid; no refund will be created.'
                            : driver.registrationFeeSettlementMode ===
                                'ledger_deferred'
                              ? 'The single owing ledger balance remains; no refund or second fee is required.'
                              : `MWK ${(driver.registrationFeeAmountMwk ?? 0).toLocaleString()} will be refunded by mobile-money disbursement. The corrected registration requires a new immediate payment.`}
                        </p>
                        <TextAreaControl
                          value={rejectReason}
                          onChange={(e) =>
                            setRejectReason(e.target.value)
                          }
                          className="input mb-3 h-24 w-full resize-none"
                          placeholder="Enter rejection reason..."
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => {
                              setRejectingDriverId(null);
                              setRejectReason('');
                              setRejectionCorrectionCode(
                                'support',
                              );
                            }}
                            className="btn-secondary text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() =>
                              handleRejectDriver(driver.id)
                            }
                            className="btn-danger text-xs"
                            disabled={
                              rejectMutation.isPending ||
                              !rejectReason.trim()
                            }
                          >
                            {rejectMutation.isPending
                              ? 'Rejecting...'
                              : 'Confirm Rejection'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                desktop={filteredDrivers.map((driver) => (
                  <div
                    key={driver.id}
                    className={`card -mx-5 ${selectedDriverIds.has(driver.id) ? 'ring-2 ring-blue-500' : ''}`}
                  >
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                          {canApproveDriverRequests &&
                            reviewStatus === 'pending' && (
                              <InputControl
                                type="checkbox"
                                className="mt-1 h-4 w-4 shrink-0 rounded border-gray-300"
                                checked={selectedDriverIds.has(
                                  driver.id,
                                )}
                                onChange={() =>
                                  toggleDriverSelection(
                                    driver.id,
                                  )
                                }
                                aria-label={`Select ${driver.fullName}`}
                              />
                            )}
                          <Link
                            to={`/drivers/${driver.id}`}
                            className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-full bg-primary-100"
                            aria-label={`View ${driver.fullName}`}
                          >
                            {driver.profilePictureUrl ? (
                              <img
                                src={
                                  driver.profilePictureUrl
                                }
                                alt=""
                                className="h-20 w-20 rounded-full object-cover"
                              />
                            ) : (
                              <span className="text-base font-medium text-primary-700">
                                {getDriverInitials(
                                  driver.fullName,
                                )}
                              </span>
                            )}
                          </Link>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/drivers/${driver.id}`}
                                className="text-sm font-semibold text-foreground hover:text-primary-600"
                              >
                                {driver.fullName}
                              </Link>
                              {driver.approvalStatus !==
                                'pending_approval' && (
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                                    driver.approvalStatus ===
                                    'approved'
                                      ? 'badge-green'
                                      : 'badge-red'
                                  }`}
                                >
                                  {driver.approvalStatus ===
                                  'approved'
                                    ? 'Approved'
                                    : 'Rejected'}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-col gap-1 text-xs text-foreground">
                              <div>
                                <span className="text-muted-foreground">
                                  Email Address:
                                </span>{' '}
                                <span className="break-all font-mono text-foreground">
                                  {driver.email}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  Phone No.:
                                </span>{' '}
                                <span className="break-all font-mono text-foreground">
                                  {driver.phone}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  National ID/Passport No.:
                                </span>{' '}
                                <span className="break-all font-mono text-foreground">
                                  {driver.nationalId ||
                                    'Not provided'}
                                </span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">
                                  Driver&apos;s License:
                                </span>{' '}
                                <span className="break-all font-mono text-foreground">
                                  {driver.licenseNumber}
                                </span>
                              </div>
                              <div className="lg:col-span-2">
                                <span className="text-muted-foreground">
                                  Registered:
                                </span>{' '}
                                <span className="font-mono text-foreground">
                                  {formatDateTime(
                                    driver.createdAt,
                                  )}
                                </span>
                              </div>
                              <div className="lg:col-span-2">
                                <span className="text-muted-foreground">
                                  Registration origin:
                                </span>{' '}
                                <span className="break-all text-foreground">
                                  {formatRegistrationOrigin(
                                    driver,
                                  )}
                                </span>
                              </div>
                              <div className="lg:col-span-2 flex flex-wrap items-center gap-2">
                                <span className="text-muted-foreground">
                                  Registration Fee:
                                </span>
                                <span
                                  className={`badge ${driver.registrationFeeStatus === 'paid' ? 'badge-green' : 'badge-yellow'}`}
                                >
                                  {driver.registrationFeeStatus ===
                                  'paid'
                                    ? 'Fee Paid'
                                    : 'Fee Unpaid'}
                                </span>
                                {driver.registrationFeeAmountMwk !=
                                  null && (
                                  <span className="font-mono text-foreground">
                                    MWK{' '}
                                    {driver.registrationFeeAmountMwk.toLocaleString()}
                                  </span>
                                )}
                                {driver.registrationFeePaidAt && (
                                  <span className="font-mono text-foreground">
                                    {formatDateTime(
                                      driver.registrationFeePaidAt,
                                    )}
                                  </span>
                                )}
                                {driver.registrationFeeNotes && (
                                  <span className="w-full text-xs text-muted-foreground">
                                    {
                                      driver.registrationFeeNotes
                                    }
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {renderDocumentPill(
                                "Driver's License",
                                driver.licenseUrl,
                              )}
                              {renderDocumentPill(
                                'Insurance Badge',
                                driver.insurancePictureUrl,
                              )}
                              {renderDocumentPill(
                                'COF Badge',
                                driver.cofPictureUrl,
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 xl:justify-end">
                        {canApproveDriverRequests ? (
                          <>
                            {renderAssignedPill(driver.id)}
                            <RowActionsMenu
                              items={[
                                ...buildDriverReviewActions(
                                  driver,
                                ),
                                ...assignmentActions(
                                  'driver_registration',
                                  driver.id,
                                  driver.approvalStatus ===
                                    'pending_approval',
                                ),
                              ]}
                            />
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Approval privilege required
                          </span>
                        )}
                      </div>
                    </div>

                    {driver.approvalStatus !==
                      'pending_approval' && (
                      <DriverReviewMetadata
                        driver={driver}
                      />
                    )}

                    {rejectingDriverId === driver.id && (
                      <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                        <h4 className="mb-2 font-medium text-red-800">
                          Reject {driver.fullName}
                        </h4>
                        <p className="mb-3 text-xs text-red-600">
                          Please provide a reason for
                          rejecting this registration. This
                          will be sent to the driver.
                        </p>
                        <label className="block text-xs font-semibold text-foreground mb-1">
                          Correction required
                        </label>
                        <DataSelector
                          ariaLabel="Registration correction required"
                          className="mb-3 w-full"
                          value={rejectionCorrectionCode}
                          onChange={(value) =>
                            setRejectionCorrectionCode(
                              value as DriverRegistrationCorrectionCode,
                            )
                          }
                          options={
                            registrationCorrectionOptions
                          }
                        />
                        <p className="mb-3 rounded-lg border border-red-200 bg-card p-3 text-xs text-foreground">
                          {driver.registrationFeeStatus !==
                          'paid'
                            ? 'No registration fee was paid; no refund will be created.'
                            : driver.registrationFeeSettlementMode ===
                                'ledger_deferred'
                              ? 'The single owing ledger balance remains; no refund or second fee is required.'
                              : `MWK ${(driver.registrationFeeAmountMwk ?? 0).toLocaleString()} will be refunded by mobile-money disbursement. The corrected registration requires a new immediate payment.`}
                        </p>
                        <TextAreaControl
                          value={rejectReason}
                          onChange={(e) =>
                            setRejectReason(e.target.value)
                          }
                          className="input mb-3 h-24 w-full resize-none"
                          placeholder="Enter rejection reason..."
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => {
                              setRejectingDriverId(null);
                              setRejectReason('');
                              setRejectionCorrectionCode(
                                'support',
                              );
                            }}
                            className="btn-secondary text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() =>
                              handleRejectDriver(driver.id)
                            }
                            className="btn-danger text-xs"
                            disabled={
                              rejectMutation.isPending ||
                              !rejectReason.trim()
                            }
                          >
                            {rejectMutation.isPending
                              ? 'Rejecting...'
                              : 'Confirm Rejection'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              />
            </>
          )}
        </div>
      )}

      {/* Documents Tab */}
      {activeTab === 'documents' && (
        <div>
          {/* Error */}
          {docError && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">
                {docError}
              </p>
            </div>
          )}

          {batchDocError && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">
                {batchDocError}
              </p>
            </div>
          )}

          {batchDocSuccess && (
            <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between">
              <p className="text-xs text-green-700">
                {batchDocSuccess}
              </p>
              <button
                onClick={() => setBatchDocSuccess('')}
                className="text-green-600 hover:text-green-800 text-xs ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Loading Overlay */}
          {docsLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="card text-center py-12">
              <EcorideSuccessIcon
                sx={{ fontSize: 48 }}
                className="mx-auto text-green-400"
              />
              <h3 className="mt-2 text-base font-medium text-foreground">
                All caught up!
              </h3>
              <p className="mt-1 text-muted-foreground">
                No pending compliance documents at this
                time.
              </p>
            </div>
          ) : (
            <>
              {canApproveDocumentRequests &&
                filteredDocuments.length > 0 && (
                  <div className="mb-5 flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <InputControl
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                        checked={
                          filteredDocuments.length > 0 &&
                          filteredDocuments.every((doc) =>
                            selectedDocumentIds.has(doc.id),
                          )
                        }
                        onChange={toggleSelectAllDocuments}
                      />
                      Select all {filteredDocuments.length}{' '}
                      documents
                    </label>
                    {selectedDocumentIds.size > 0 && (
                      <span className="text-xs text-blue-600 dark:text-blue-400">
                        {selectedDocumentIds.size} selected
                      </span>
                    )}
                  </div>
                )}

              {canApproveDocumentRequests &&
                selectedDocumentIds.size > 0 && (
                  <div className="admin-panel mb-5 relative left-0 right-0 z-30 px-4 py-2">
                    <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {selectedDocumentIds.size} document
                        {selectedDocumentIds.size !== 1
                          ? 's'
                          : ''}{' '}
                        selected
                      </span>
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                `Approve all ${selectedDocumentIds.size} selected documents?`,
                              )
                            ) {
                              batchApproveDocumentsMutation.mutate();
                            }
                          }}
                          disabled={
                            batchApproveDocumentsMutation.isPending
                          }
                          className="btn-green text-xs"
                        >
                          {batchApproveDocumentsMutation.isPending
                            ? 'Approving…'
                            : 'Approve Selected'}
                        </button>
                        {renderBulkAssignButton(
                          'compliance_document',
                          selectedDocumentIds,
                          batchApproveDocumentsMutation.isPending,
                        )}
                        <button
                          onClick={() =>
                            setShowBatchDocRejectModal(true)
                          }
                          className="btn-danger text-xs"
                        >
                          Reject All
                        </button>
                      </div>
                      <button
                        onClick={() =>
                          setSelectedDocumentIds(new Set())
                        }
                        className="ml-auto text-xs text-muted-foreground hover:text-foreground dark:hover:text-gray-200 text-right"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

              <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-0 border-t rounded-[0px] border-border -mx-5 px-5">
                {filteredDocuments.map((doc) => {
                  const effectiveDocumentType =
                    resolveDocumentType(doc);

                  return (
                    <div
                      key={doc.id}
                      className={`card mr-5 -ml-5 flex flex-col hover:bg-green-100/60 transition-transform ${selectedDocumentIds.has(doc.id) ? 'ring-2 ring-blue-500' : ''}`}
                    >
                      {canApproveDocumentRequests && (
                        <div className="mb-1 flex justify-start gap-2">
                          <InputControl
                            type="checkbox"
                            className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                            checked={selectedDocumentIds.has(
                              doc.id,
                            )}
                            onChange={() =>
                              toggleDocumentSelection(
                                doc.id,
                              )
                            }
                            aria-label={`Select document for ${doc.driverName}`}
                          />
                          <div className="mb-0">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-xs font-semibold text-white ${
                                effectiveDocumentType ===
                                'cof'
                                  ? 'bg-blue-500'
                                  : 'bg-green-500'
                              }`}
                            >
                              {effectiveDocumentType ===
                              'cof'
                                ? 'Certificate of Fitness'
                                : 'Insurance'}
                            </span>
                          </div>
                        </div>
                      )}
                      <div className="mb-1">
                        {effectiveDocumentType === 'cof' &&
                        doc.cofPictureUrl ? (
                          <div className="relative">
                            {/* <img
                          src={doc.cofPictureUrl}
                          alt="COF Document"
                          className="w-full aspect-square object-cover rounded-lg bg-gray-100"
                        /> */}
                            <a
                              href={doc.cofPictureUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 text-primary-600 text-xs underline font-medium hover:text-primary-700 inline-flex items-center gap-1"
                            >
                              View COF Document
                              {/* <EcorideArrowRightIcon sx={{ fontSize: 16 }} /> */}
                            </a>
                          </div>
                        ) : effectiveDocumentType ===
                            'insurance' &&
                          doc.insurancePictureUrl ? (
                          <div className="relative">
                            {/* <img
                          src={doc.insurancePictureUrl}
                          alt="Insurance Document"
                          className="w-full aspect-square object-cover rounded-lg bg-gray-100"
                        /> */}
                            <a
                              href={doc.insurancePictureUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 text-primary-600 text-xs underline font-medium hover:text-primary-700 inline-flex items-center gap-1"
                            >
                              View Insurance Document
                              {/* <EcorideArrowRightIcon sx={{ fontSize: 16 }} /> */}
                            </a>
                          </div>
                        ) : (
                          <div className="w-full aspect-square bg-gray-100 rounded-lg flex items-center justify-center">
                            <span className="text-muted-foreground text-xs">
                              No image available
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex-grow mt-1">
                        <div className="space-y-2 text-xs">
                          <Link
                            to={`/drivers/${doc.driverId}`}
                            className="text-sm font-semibold text-foreground hover:text-primary-600"
                          >
                            {doc.driverName}
                          </Link>

                          <div>
                            <p className="text-muted-foreground text-xs">
                              Vehicle
                            </p>
                            <p className="text-xs font-mono text-foreground">
                              {doc.vehicleMakeModel}
                              {doc.vehiclePlateNumber && (
                                <span className="text-foreground">
                                  {' '}
                                  • {doc.vehiclePlateNumber}
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-0">
                            <div>
                              <p className="text-muted-foreground text-xs">
                                Submitted
                              </p>
                              <p className="text-foreground font-mono text-xs">
                                {formatAdminDate(
                                  doc.createdAt ||
                                    new Date().toISOString(),
                                )}
                              </p>
                            </div>
                            {(doc.cofExpiryDate ||
                              doc.insuranceExpiryDate) && (
                              <div>
                                <p className="text-muted-foreground text-xs">
                                  Expires
                                </p>
                                <p className="text-foreground font-mono text-xs">
                                  {formatAdminDate(
                                    (doc.cofExpiryDate ||
                                      doc.insuranceExpiryDate) as string,
                                  )}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 pt-2 border-t border-border">
                        {canApproveDocumentRequests ? (
                          <>
                            <div className="flex items-center justify-end">
                              {renderAssignedPill(doc.id)}
                              <RowActionsMenu
                                items={[
                                  {
                                    label: 'Approve',
                                    disabled:
                                      approveDocMutation.isPending,
                                    onSelect: () =>
                                      handleApproveDocument(
                                        doc.id,
                                      ),
                                  },
                                  {
                                    label: 'Reject',
                                    tone: 'danger',
                                    disabled:
                                      approveDocMutation.isPending,
                                    onSelect: () =>
                                      setRejectingDocId(
                                        doc.id,
                                      ),
                                  },
                                  ...assignmentActions(
                                    'compliance_document',
                                    doc.id,
                                    true,
                                  ),
                                ]}
                              />
                            </div>

                            {rejectingDocId === doc.id && (
                              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                                <p className="text-xs text-red-600 mb-2">
                                  Provide a reason for
                                  rejection:
                                </p>
                                <TextAreaControl
                                  value={docRejectReason}
                                  onChange={(e) =>
                                    setDocRejectReason(
                                      e.target.value,
                                    )
                                  }
                                  className="input w-full h-20 resize-none text-xs mb-2"
                                  placeholder="Enter rejection reason..."
                                />
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => {
                                      setRejectingDocId(
                                        null,
                                      );
                                      setDocRejectReason(
                                        '',
                                      );
                                    }}
                                    className="flex-1 btn-secondary text-xs"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    onClick={() =>
                                      handleRejectDocument(
                                        doc.id,
                                      )
                                    }
                                    disabled={
                                      approveDocMutation.isPending ||
                                      !docRejectReason.trim()
                                    }
                                    className="flex-1 btn-danger text-xs"
                                  >
                                    {approveDocMutation.isPending
                                      ? 'Rejecting...'
                                      : 'Confirm'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        ) : (
                          <p className="text-xs text-muted-foreground text-center">
                            Approval privilege required
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'corporate' && (
        <div>
          {corporateError && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">
                {corporateError}
              </p>
            </div>
          )}

          {batchCorporateError && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">
                {batchCorporateError}
              </p>
            </div>
          )}

          {batchCorporateSuccess && (
            <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between">
              <p className="text-xs text-green-700">
                {batchCorporateSuccess}
              </p>
              <button
                onClick={() => setBatchCorporateSuccess('')}
                className="text-green-600 hover:text-green-800 text-xs ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {isCorporateLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredCorporateRequests.length === 0 ? (
            <div className="card text-center py-12">
              <EcorideSuccessIcon
                sx={{ fontSize: 48 }}
                className="mx-auto text-green-400"
              />
              <h3 className="mt-2 text-base font-medium text-foreground">
                {reviewStatus === 'pending'
                  ? 'All caught up!'
                  : 'No reviewed requests'}
              </h3>
              <p className="mt-1 text-muted-foreground">
                {reviewStatus === 'pending'
                  ? 'No pending corporate driver enrolment requests at this time'
                  : 'No reviewed corporate driver enrolment requests found.'}
              </p>
            </div>
          ) : (
            <>
              {canReviewCorporate &&
                reviewStatus === 'pending' &&
                filteredCorporateRequests.length > 0 && (
                  <div className="mb-5 flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <InputControl
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                        checked={
                          filteredCorporateRequests.length >
                            0 &&
                          filteredCorporateRequests.every(
                            (request) =>
                              selectedCorporateIds.has(
                                request.id,
                              ),
                          )
                        }
                        onChange={toggleSelectAllCorporate}
                      />
                      Select all{' '}
                      {filteredCorporateRequests.length}{' '}
                      requests
                    </label>
                    {selectedCorporateIds.size > 0 && (
                      <span className="text-xs text-blue-600 dark:text-blue-400">
                        {selectedCorporateIds.size} selected
                      </span>
                    )}
                  </div>
                )}

              {canReviewCorporate &&
                reviewStatus === 'pending' &&
                selectedCorporateIds.size > 0 && (
                  <div className="admin-panel mb-5 relative left-0 right-0 z-30 px-4 py-2">
                    <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {selectedCorporateIds.size} request
                        {selectedCorporateIds.size !== 1
                          ? 's'
                          : ''}{' '}
                        selected
                      </span>
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                `Approve all ${selectedCorporateIds.size} selected corporate enrolment requests?`,
                              )
                            ) {
                              batchApproveCorporateMutation.mutate();
                            }
                          }}
                          disabled={
                            batchApproveCorporateMutation.isPending
                          }
                          className="btn-green text-xs"
                        >
                          {batchApproveCorporateMutation.isPending
                            ? 'Approving…'
                            : 'Approve Selected'}
                        </button>
                        {renderBulkAssignButton(
                          'corporate_enrolment',
                          selectedCorporateIds,
                          batchApproveCorporateMutation.isPending,
                        )}
                        <button
                          onClick={() =>
                            setShowBatchCorporateRejectModal(
                              true,
                            )
                          }
                          className="btn-danger text-xs"
                        >
                          Reject All
                        </button>
                      </div>
                      <button
                        onClick={() =>
                          setSelectedCorporateIds(new Set())
                        }
                        className="ml-auto text-xs text-muted-foreground hover:text-foreground dark:hover:text-gray-200 text-right"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

              {/* Pending Corporate Approvals */}
              <ResponsiveDataSurface
                id="table-pending-document-approvals"
                className="border-t rounded-[0px] border-border -mx-5 px-5 bg-transparent"
                mobileClassName="space-y-0"
                desktopClassName="space-y-0"
                mobile={filteredCorporateRequests.map(
                  (request: CorporateDriverRequest) => (
                    <div
                      key={request.id}
                      className={`card ${selectedCorporateIds.has(request.id) ? 'ring-2 ring-blue-500' : ''}`}
                    >
                      {canReviewCorporate &&
                        reviewStatus === 'pending' && (
                          <div className="mb-2 flex justify-start">
                            <InputControl
                              type="checkbox"
                              className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                              checked={selectedCorporateIds.has(
                                request.id,
                              )}
                              onChange={() =>
                                toggleCorporateSelection(
                                  request.id,
                                )
                              }
                              aria-label={`Select corporate request for ${request.driverName}`}
                            />
                          </div>
                        )}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                          Corporate Driver Enrolment Request
                        </span>
                        {request.status === 'pending' ? (
                          <span className="inline-flex items-center rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800">
                            Pending
                          </span>
                        ) : request.status ===
                          'approved' ? (
                          <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                            Approved
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                            Rejected
                          </span>
                        )}
                      </div>

                      <div className="mt-3">
                        <Link
                          to={`/drivers/${request.driverId}`}
                          className="text-xs font-semibold text-foreground hover:text-primary-600"
                        >
                          {request.driverName}
                        </Link>
                        <div className="mt-2 grid gap-2">
                          {request.driverEmail ? (
                            <div>
                              <p className="admin-mobile-stat-label">
                                Email Address
                              </p>
                              <p className="admin-mobile-stat-value break-all">
                                {request.driverEmail}
                              </p>
                            </div>
                          ) : null}
                          {request.driverPhone ? (
                            <div>
                              <p className="admin-mobile-stat-label">
                                Phone No.
                              </p>
                              <p className="admin-mobile-stat-value break-all">
                                {request.driverPhone}
                              </p>
                            </div>
                          ) : null}
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <p className="admin-mobile-stat-label">
                                Driver&apos;s License
                              </p>
                              <p className="admin-mobile-stat-value break-all font-mono">
                                {request.licenseNumber}
                              </p>
                            </div>
                            <div>
                              <p className="admin-mobile-stat-label">
                                Submitted
                              </p>
                              <p className="admin-mobile-stat-value font-medium">
                                {formatDateTime(
                                  request.createdAt,
                                )}
                              </p>
                            </div>
                            <div>
                              <p className="admin-mobile-stat-label">
                                Terms
                              </p>
                              <p className="admin-mobile-stat-value font-medium">
                                {request.termsAccepted
                                  ? 'Accepted'
                                  : 'Missing'}
                              </p>
                            </div>
                            <div>
                              <p className="admin-mobile-stat-label">
                                Current Flag
                              </p>
                              <p className="admin-mobile-stat-value font-medium">
                                {request.isCorporateDriver
                                  ? 'Enabled'
                                  : 'Disabled'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {request.notes && (
                        <div className="mt-3 rounded-lg border border-border bg-gray-50 p-3 text-xs text-foreground">
                          <span className="font-medium text-foreground">
                            Driver note:
                          </span>{' '}
                          {request.notes}
                        </div>
                      )}

                      {request.status !== 'pending' && (
                        <div className="mt-3 rounded-lg border border-border bg-gray-50 p-2 text-xs text-foreground">
                          <span className="font-medium text-foreground">
                            Reviewed:
                          </span>{' '}
                          {formatDateTime(
                            request.reviewedAt ||
                              request.updatedAt,
                          )}
                          {request.reviewedByName &&
                            ` by ${request.reviewedByName}`}
                          {request.rejectionReason && (
                            <div className="mt-1 text-red-600">
                              <span className="font-medium text-red-500">
                                Reason:
                              </span>{' '}
                              {request.rejectionReason}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="mt-4 flex items-center justify-end border-t border-gray-100 pt-3">
                        {canReviewCorporate ? (
                          <>
                            {renderAssignedPill(request.id)}
                            <RowActionsMenu
                              items={
                                reviewStatus === 'pending'
                                  ? [
                                      {
                                        label:
                                          'View Driver',
                                        onSelect: () =>
                                          navigate(
                                            `/drivers/${request.driverId}`,
                                          ),
                                      },
                                      {
                                        label: 'Approve',
                                        disabled:
                                          reviewCorporateMutation.isPending,
                                        onSelect: () => {
                                          if (
                                            confirm(
                                              `Approve corporate driver enrolment for ${request.driverName}? This will enable corporate trips on the driver's profile.`,
                                            )
                                          ) {
                                            reviewCorporateMutation.mutate(
                                              {
                                                id: request.id,
                                                approved: true,
                                              },
                                            );
                                          }
                                        },
                                      },
                                      {
                                        label: 'Reject',
                                        tone: 'danger',
                                        onSelect: () =>
                                          setRejectingCorporateId(
                                            request.id,
                                          ),
                                      },
                                      ...assignmentActions(
                                        'corporate_enrolment',
                                        request.id,
                                        true,
                                      ),
                                    ]
                                  : [
                                      {
                                        label:
                                          'View Driver',
                                        onSelect: () =>
                                          navigate(
                                            `/drivers/${request.driverId}`,
                                          ),
                                      },
                                    ]
                              }
                            />
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Admin approval required
                          </span>
                        )}
                      </div>

                      {rejectingCorporateId ===
                        request.id && (
                        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                          <h4 className="mb-2 font-medium text-red-800">
                            Reject {request.driverName}
                          </h4>
                          <p className="mb-3 text-xs text-red-600">
                            Provide a reason. The driver
                            must wait 7 days before
                            resubmitting after rejection.
                          </p>
                          <TextAreaControl
                            value={corporateRejectReason}
                            onChange={(e) =>
                              setCorporateRejectReason(
                                e.target.value,
                              )
                            }
                            className="input mb-3 h-24 w-full resize-none"
                            placeholder="Enter rejection reason..."
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => {
                                setRejectingCorporateId(
                                  null,
                                );
                                setCorporateRejectReason(
                                  '',
                                );
                              }}
                              className="btn-secondary text-xs"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() =>
                                handleRejectCorporate(
                                  request.id,
                                )
                              }
                              className="btn-danger text-xs"
                              disabled={
                                reviewCorporateMutation.isPending ||
                                !corporateRejectReason.trim()
                              }
                            >
                              {reviewCorporateMutation.isPending
                                ? 'Rejecting...'
                                : 'Confirm Rejection'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ),
                )}
                desktop={filteredCorporateRequests.map(
                  (request: CorporateDriverRequest) => (
                    <div
                      key={request.id}
                      className={`card -mx-5 ${selectedCorporateIds.has(request.id) ? 'ring-2 ring-blue-500' : ''}`}
                    >
                      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {canReviewCorporate &&
                              reviewStatus ===
                                'pending' && (
                                <InputControl
                                  type="checkbox"
                                  className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                                  checked={selectedCorporateIds.has(
                                    request.id,
                                  )}
                                  onChange={() =>
                                    toggleCorporateSelection(
                                      request.id,
                                    )
                                  }
                                  aria-label={`Select corporate request for ${request.driverName}`}
                                />
                              )}
                            <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                              Corporate Driver Enrolment
                              Request
                            </span>
                            {request.status ===
                            'pending' ? (
                              <span className="inline-flex items-center rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800">
                                Pending
                              </span>
                            ) : request.status ===
                              'approved' ? (
                              <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                                Approved
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                                Rejected
                              </span>
                            )}
                          </div>

                          <div className="mt-2">
                            <Link
                              to={`/drivers/${request.driverId}`}
                              className="text-sm font-semibold text-foreground hover:text-primary-600"
                            >
                              {request.driverName}
                            </Link>
                          </div>

                          <div className="mt-1 flex flex-col text-xs space-y-1">
                            <div>
                              <span className="text-muted-foreground">
                                Phone No.:
                              </span>{' '}
                              {request.driverPhone ? (
                                <span className="break-all font-mono">
                                  {request.driverPhone}
                                </span>
                              ) : null}
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                Email Address:
                              </span>{' '}
                              {request.driverEmail ? (
                                <span className="break-all font-mono">
                                  {request.driverEmail}
                                </span>
                              ) : null}
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                Driver&apos;s License:
                              </span>{' '}
                              <span className="break-all font-mono">
                                {request.licenseNumber}
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                Submitted:
                              </span>{' '}
                              <span className="break-all font-mono">
                                {formatDateTime(
                                  request.createdAt,
                                )}
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                Terms:
                              </span>{' '}
                              <span className="font-medium font-mono">
                                {request.termsAccepted
                                  ? 'Accepted'
                                  : 'Missing'}
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                Current flag:
                              </span>{' '}
                              <span className="font-medium font-mono">
                                {request.isCorporateDriver
                                  ? 'Enabled'
                                  : 'Disabled'}
                              </span>
                            </div>
                          </div>

                          {request.notes && (
                            <div className="mt-3 rounded-lg border border-border bg-gray-50 p-2 text-xs text-foreground">
                              <span className="font-medium text-foreground">
                                Driver note:
                              </span>{' '}
                              {request.notes}
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2 xl:justify-end">
                          {canReviewCorporate ? (
                            <>
                              {renderAssignedPill(
                                request.id,
                              )}
                              <RowActionsMenu
                                items={
                                  reviewStatus === 'pending'
                                    ? [
                                        {
                                          label:
                                            'View Driver',
                                          onSelect: () =>
                                            navigate(
                                              `/drivers/${request.driverId}`,
                                            ),
                                        },
                                        {
                                          label: 'Approve',
                                          disabled:
                                            reviewCorporateMutation.isPending,
                                          onSelect: () => {
                                            if (
                                              confirm(
                                                `Approve corporate driver enrolment for ${request.driverName}? This will enable corporate trips on the driver's profile.`,
                                              )
                                            ) {
                                              reviewCorporateMutation.mutate(
                                                {
                                                  id: request.id,
                                                  approved: true,
                                                },
                                              );
                                            }
                                          },
                                        },
                                        {
                                          label: 'Reject',
                                          tone: 'danger',
                                          onSelect: () =>
                                            setRejectingCorporateId(
                                              request.id,
                                            ),
                                        },
                                        ...assignmentActions(
                                          'corporate_enrolment',
                                          request.id,
                                          true,
                                        ),
                                      ]
                                    : [
                                        {
                                          label:
                                            'View Driver',
                                          onSelect: () =>
                                            navigate(
                                              `/drivers/${request.driverId}`,
                                            ),
                                        },
                                      ]
                                }
                              />
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Admin approval required
                            </span>
                          )}
                        </div>
                      </div>

                      {request.status !== 'pending' && (
                        <div className="mt-3 rounded-lg border border-border bg-gray-50 p-2 text-xs text-foreground">
                          <span className="font-medium text-foreground">
                            Reviewed:
                          </span>{' '}
                          {formatDateTime(
                            request.reviewedAt ||
                              request.updatedAt,
                          )}
                          {request.reviewedByName &&
                            ` by ${request.reviewedByName}`}
                          {request.rejectionReason && (
                            <div className="mt-1 text-red-600">
                              <span className="font-medium text-red-500">
                                Reason:
                              </span>{' '}
                              {request.rejectionReason}
                            </div>
                          )}
                        </div>
                      )}

                      {rejectingCorporateId ===
                        request.id && (
                        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                          <h4 className="mb-2 font-medium text-red-800">
                            Reject {request.driverName}
                          </h4>
                          <p className="mb-3 text-xs text-red-600">
                            Provide a reason. The driver
                            must wait 7 days before
                            resubmitting after rejection.
                          </p>
                          <TextAreaControl
                            value={corporateRejectReason}
                            onChange={(e) =>
                              setCorporateRejectReason(
                                e.target.value,
                              )
                            }
                            className="input mb-3 h-24 w-full resize-none"
                            placeholder="Enter rejection reason..."
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => {
                                setRejectingCorporateId(
                                  null,
                                );
                                setCorporateRejectReason(
                                  '',
                                );
                              }}
                              className="btn-secondary text-xs"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() =>
                                handleRejectCorporate(
                                  request.id,
                                )
                              }
                              className="btn-danger text-xs"
                              disabled={
                                reviewCorporateMutation.isPending ||
                                !corporateRejectReason.trim()
                              }
                            >
                              {reviewCorporateMutation.isPending
                                ? 'Rejecting...'
                                : 'Confirm Rejection'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ),
                )}
              />
            </>
          )}
        </div>
      )}

      {activeTab === 'vehicles' && (
        <div className="mb-4">
          {batchVehicleError && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">
                {batchVehicleError}
              </p>
            </div>
          )}

          {batchVehicleSuccess && (
            <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between">
              <p className="text-xs text-green-700">
                {batchVehicleSuccess}
              </p>
              <button
                onClick={() => setBatchVehicleSuccess('')}
                className="text-green-600 hover:text-green-800 text-xs ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {vehiclesLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredVehicleRequests.length === 0 ? (
            <div className="card text-center py-12">
              <EcorideSuccessIcon
                sx={{ fontSize: 48 }}
                className="mx-auto text-green-400"
              />
              <h3 className="mt-2 text-base font-medium text-foreground">
                {reviewStatus === 'pending'
                  ? 'All caught up!'
                  : 'No reviewed requests'}
              </h3>
              <p className="mt-1 text-muted-foreground">
                {reviewStatus === 'pending'
                  ? 'No pending vehicle requests at this time.'
                  : 'No reviewed vehicle requests found.'}
              </p>
            </div>
          ) : (
            <>
              {/* Select-all bar */}
              {canApproveVehicleRequests &&
                reviewStatus === 'pending' &&
                filteredVehicleRequests.length > 0 && (
                  <div className="mb-5 flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <InputControl
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                        checked={
                          filteredVehicleRequests.length >
                            0 &&
                          filteredVehicleRequests.every(
                            (request) =>
                              selectedVehicleRequestIds.has(
                                request.id,
                              ),
                          )
                        }
                        onChange={
                          toggleAllSelectableVehicleRequests
                        }
                      />
                      Select all{' '}
                      {filteredVehicleRequests.length}{' '}
                      requests
                    </label>
                    {selectedVehicleRequestIds.size > 0 && (
                      <span className="text-xs text-blue-600 dark:text-blue-400">
                        {selectedVehicleRequestIds.size}{' '}
                        selected
                      </span>
                    )}
                  </div>
                )}

              {/* Batch actions bar */}
              {canApproveVehicleRequests &&
                reviewStatus === 'pending' &&
                selectedVehicleRequestIds.size > 0 && (
                  <div className="admin-panel mb-2 relative left-0 right-0 z-30 px-4 py-2">
                    <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {selectedVehicleRequestIds.size}{' '}
                        request
                        {selectedVehicleRequestIds.size !==
                        1
                          ? 's'
                          : ''}{' '}
                        selected
                      </span>
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <button
                          onClick={
                            handleBatchApproveVehicle
                          }
                          disabled={
                            batchReviewVehicleMutation.isPending
                          }
                          className="btn-green text-xs"
                        >
                          {batchReviewVehicleMutation.isPending
                            ? 'Approving…'
                            : 'Approve Selected'}
                        </button>
                        {renderBulkAssignButton(
                          'vehicle_request',
                          selectedVehicleRequestIds,
                          batchReviewVehicleMutation.isPending,
                        )}
                        <button
                          onClick={() => {
                            setBatchVehicleError('');
                            setShowBatchVehicleRejectModal(
                              true,
                            );
                          }}
                          disabled={
                            batchReviewVehicleMutation.isPending
                          }
                          className="btn-danger text-xs"
                        >
                          Reject Selected
                        </button>
                      </div>
                      <button
                        onClick={() =>
                          setSelectedVehicleRequestIds(
                            new Set(),
                          )
                        }
                        className="ml-auto text-xs text-muted-foreground hover:text-foreground dark:hover:text-gray-200 text-right"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

              <div className="grid grid-cols-2 -mx-5 mt-2 border-t border-border">
                {filteredVehicleRequests.map((request) => (
                  <div
                    key={request.id}
                    className="bg-white dark:bg-slate-900 border-r border-b p-5 border-border hover:bg-green-100/60 transition-all"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-2">
                      <div className="flex flex-1 items-start gap-2">
                        {reviewStatus === 'pending' &&
                          canApproveVehicleRequests && (
                            <InputControl
                              type="checkbox"
                              checked={selectedVehicleRequestIds.has(
                                request.id,
                              )}
                              onChange={() =>
                                toggleVehicleRequestSelection(
                                  request.id,
                                )
                              }
                              className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                              aria-label={`Select vehicle request from ${request.driverName || 'driver'}`}
                            />
                          )}

                        <div className="flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Request Type Badge */}
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                request.requestType ===
                                'add'
                                  ? 'bg-blue-100 text-blue-800'
                                  : request.requestType ===
                                      'update'
                                    ? 'bg-purple-100 text-purple-800'
                                    : request.requestType ===
                                        'remove'
                                      ? 'bg-gray-100 text-foreground'
                                      : 'bg-indigo-100 text-indigo-800'
                              }`}
                            >
                              {request.requestType === 'add'
                                ? 'Add Vehicle'
                                : request.requestType ===
                                    'update'
                                  ? 'Update Vehicle'
                                  : request.requestType ===
                                      'remove'
                                    ? 'Remove Vehicle'
                                    : request.requestType}
                            </span>

                            {/* Status Badge */}
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                request.status === 'pending'
                                  ? 'bg-yellow-100 text-yellow-800'
                                  : request.status ===
                                      'approved'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {request.status
                                .charAt(0)
                                .toUpperCase() +
                                request.status.slice(1)}
                            </span>

                            {request.isFleetVehicle && (
                              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                                Fleet Vehicle
                              </span>
                            )}
                            {request.isDriverActive !==
                              undefined && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-xs font-medium ${request.isDriverActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-500'}`}
                              >
                                {request.isDriverActive
                                  ? 'Active Driver'
                                  : 'Inactive Driver'}
                              </span>
                            )}
                          </div>

                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setContextDriverId(
                                  request.driverId,
                                )
                              }
                              className="text-left text-sm font-semibold text-foreground underline decoration-transparent transition hover:text-red-500"
                            >
                              {request.driverName ||
                                'Unknown Driver'}
                            </button>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Submitted{' '}
                              {formatDateTime(
                                request.createdAt,
                              )}
                            </p>
                          </div>

                          {request.notes && (
                            <div className="text-xs text-foreground">
                              <span className="font-medium text-foreground">
                                Notes:
                              </span>{' '}
                              <span>{request.notes}</span>
                            </div>
                          )}

                          {request.status === 'rejected' &&
                            request.rejectionReason && (
                              <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-800">
                                <strong>
                                  Rejection reason:
                                </strong>{' '}
                                {request.rejectionReason}
                              </div>
                            )}

                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedVehicleRequestId(
                                  (curr) =>
                                    curr === request.id
                                      ? null
                                      : request.id,
                                )
                              }
                              className="btn-secondary"
                            >
                              {expandedVehicleRequestId ===
                              request.id
                                ? 'Hide details'
                                : 'View details'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/drivers/${request.driverId}`,
                                )
                              }
                              className="btn-secondary"
                            >
                              Open Driver Record
                            </button>
                          </div>

                          {expandedVehicleRequestId ===
                            request.id && (
                            <div className="space-y-3 pt-2">
                              {(request.make ||
                                request.vehicleCode ||
                                request.licensePlate) && (
                                <div className="bg-gray-50 dark:bg-slate-800 rounded-lg p-3">
                                  <p className="text-xs font-semibold text-foreground mb-1">
                                    Vehicle Details
                                  </p>
                                  <div className="grid grid-cols-2 gap-1 text-xs text-foreground">
                                    {request.vehicleCode && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Code:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {
                                            request.vehicleCode
                                          }
                                        </span>
                                      </div>
                                    )}
                                    {request.make && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Make:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {request.make}
                                        </span>
                                      </div>
                                    )}
                                    {request.model && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Model:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {request.model}
                                        </span>
                                      </div>
                                    )}
                                    {request.year && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Year:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {request.year}
                                        </span>
                                      </div>
                                    )}
                                    {request.color && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Color:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {request.color}
                                        </span>
                                      </div>
                                    )}
                                    {request.licensePlate && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Driver&apos;s
                                          License:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {
                                            request.licensePlate
                                          }
                                        </span>
                                      </div>
                                    )}
                                    {request.vehicleType && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Type:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {
                                            request.vehicleType
                                          }
                                        </span>
                                      </div>
                                    )}
                                    {request.capacity && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Capacity:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {request.capacity}{' '}
                                          passengers
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

                              {(request.cofPictureUrl ||
                                request.cofNumber ||
                                request.cofExpiryDate ||
                                request.insurancePictureUrl ||
                                request.insuranceNumber ||
                                request.insuranceDocumentExpiryDate) && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {/* COF */}
                                  <div className="bg-gray-50 dark:bg-slate-800 rounded-lg p-3">
                                    <p className="text-xs font-semibold text-foreground mb-1">
                                      Certificate of Fitness
                                    </p>
                                    {request.cofNumber ||
                                    request.cofExpiryDate ? (
                                      <div className="text-xs text-muted-foreground space-y-1 mb-2">
                                        {request.cofNumber && (
                                          <p>
                                            Number:{' '}
                                            <span className="font-medium text-foreground">
                                              {
                                                request.cofNumber
                                              }
                                            </span>
                                          </p>
                                        )}
                                        {request.cofExpiryDate && (
                                          <p>
                                            Expires:{' '}
                                            <span
                                              className={`font-medium ${new Date(request.cofExpiryDate) < new Date() ? 'text-red-600' : 'text-foreground'}`}
                                            >
                                              {formatAdminDate(
                                                request.cofExpiryDate,
                                              )}
                                            </span>
                                          </p>
                                        )}
                                      </div>
                                    ) : null}
                                    <DocImagePreview
                                      src={
                                        request.cofPictureUrl
                                      }
                                      alt="Certificate of Fitness"
                                    />
                                    {request.cofPictureUrl && (
                                      <a
                                        href={
                                          request.cofPictureUrl
                                        }
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-1 inline-block text-xs text-blue-600 underline hover:text-blue-800"
                                      >
                                        View full document
                                      </a>
                                    )}
                                  </div>

                                  {/* Insurance */}
                                  <div className="bg-gray-50 dark:bg-slate-800 rounded-lg p-3">
                                    <p className="text-xs font-semibold text-foreground mb-1">
                                      Insurance Badge{' '}
                                      {request.insuranceProvider && (
                                        <span>
                                          Provider:{' '}
                                          <span className="font-semibold">
                                            {
                                              request.insuranceProvider
                                            }
                                          </span>
                                        </span>
                                      )}
                                    </p>
                                    {request.insuranceNumber ||
                                    request.insuranceDocumentExpiryDate ? (
                                      <div className="text-xs text-muted-foreground space-y-1 mb-2">
                                        {request.insuranceNumber && (
                                          <p>
                                            Number:{' '}
                                            <span className="font-medium text-foreground">
                                              {
                                                request.insuranceNumber
                                              }
                                            </span>
                                          </p>
                                        )}
                                        {request.insuranceDocumentExpiryDate && (
                                          <p>
                                            Expires:{' '}
                                            <span
                                              className={`font-medium ${new Date(request.insuranceDocumentExpiryDate) < new Date() ? 'text-red-600' : 'text-foreground'}`}
                                            >
                                              {formatAdminDate(
                                                request.insuranceDocumentExpiryDate,
                                              )}
                                            </span>
                                          </p>
                                        )}
                                      </div>
                                    ) : null}
                                    <DocImagePreview
                                      src={
                                        request.insurancePictureUrl
                                      }
                                      alt="Insurance Badge"
                                    />
                                    {request.insurancePictureUrl && (
                                      <a
                                        href={
                                          request.insurancePictureUrl
                                        }
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-1 inline-block text-xs text-blue-600 underline hover:text-blue-800"
                                      >
                                        View full document
                                      </a>
                                    )}
                                  </div>
                                </div>
                              )}

                              {request.reviewedAt && (
                                <div className="text-xs text-muted-foreground bg-gray-50 dark:bg-slate-800 p-2 rounded-lg">
                                  Reviewed{' '}
                                  {formatDateTime(
                                    request.reviewedAt,
                                  )}
                                  {request.reviewedByName &&
                                    ` by ${request.reviewedByName}`}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex shrink-0 items-center justify-end">
                        {request.status === 'pending' ? (
                          <>
                            {renderAssignedPill(request.id)}
                            <RowActionsMenu
                              items={[
                                ...(canApproveVehicleRequests
                                  ? [
                                      {
                                        label: 'Approve',
                                        disabled:
                                          approveVehicleMutation.isPending,
                                        onSelect: () =>
                                          handleApproveVehicle(
                                            request,
                                          ),
                                      },
                                      {
                                        label: 'Reject',
                                        tone: 'danger' as const,
                                        disabled:
                                          rejectVehicleMutation.isPending,
                                        onSelect: () =>
                                          openVehicleRejectModal(
                                            request,
                                          ),
                                      },
                                    ]
                                  : []),
                                {
                                  label:
                                    'Schedule Inspection',
                                  onSelect: () =>
                                    setInspectionTarget({
                                      driverId:
                                        request.driverId,
                                      driverName:
                                        request.driverName,
                                    }),
                                },
                                ...assignmentActions(
                                  'vehicle_request',
                                  request.id,
                                  true,
                                ),
                              ]}
                            />
                          </>
                        ) : (
                          <RowActionsMenu
                            items={[
                              {
                                label:
                                  'Schedule Inspection',
                                onSelect: () =>
                                  setInspectionTarget({
                                    driverId:
                                      request.driverId,
                                    driverName:
                                      request.driverName,
                                  }),
                              },
                            ]}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {assignTarget && (
        <AssignActorPanel
          kind={assignTarget.kind}
          itemIds={assignTarget.itemIds}
          assignments={assignmentByItem}
          onClose={() => setAssignTarget(null)}
          onAssigned={(result, assigneeName) => {
            const target = assignTarget;
            setAssignTarget(null);
            if (target.itemIds.length > 1)
              clearSelectionForKind(target.kind);
            const noun = approvalKindNoun(
              target.kind,
              result.assignedCount,
            );
            void dialog.alert(
              `Assigned ${result.assignedCount} ${noun} to ${assigneeName}. ${
                result.emailQueued
                  ? 'An email with the list is on its way.'
                  : 'Email delivery is off, so no email was sent.'
              }`,
            );
          }}
        />
      )}

      {/* Batch reject modal */}
      {showBatchRejectModal && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={() => {
            setShowBatchRejectModal(false);
            setBatchRejectReason('');
            setBatchRejectionCorrectionCode('support');
            setBatchError('');
          }}
          size="md"
        >
          <div className="w-full space-y-4 overflow-y-auto border border-border bg-card p-6 text-card-foreground min-h-full">
            <h3
              id={panelTitleId + '-1'}
              className="mb-2 text-base font-semibold text-foreground"
            >
              Reject {selectedDriverIds.size} Driver
              {selectedDriverIds.size !== 1 ? 's' : ''}
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              This rejection reason will be sent to all
              selected drivers.
            </p>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Correction required for all selected drivers
            </label>
            <DataSelector
              ariaLabel="Batch registration correction required"
              className="mb-3 w-full"
              value={batchRejectionCorrectionCode}
              onChange={(value) =>
                setBatchRejectionCorrectionCode(
                  value as DriverRegistrationCorrectionCode,
                )
              }
              options={registrationCorrectionOptions}
            />
            <p className="mb-3 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
              Each paid non-ledger fee will be refunded
              independently to its original payer or
              verified driver phone. Ledger-deferred fees
              remain owing and are not refunded.
            </p>
            <TextAreaControl
              value={batchRejectReason}
              onChange={(e) =>
                setBatchRejectReason(e.target.value)
              }
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason…"
            />
            {batchError && (
              <p className="mb-2 text-xs text-red-600">
                {batchError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowBatchRejectModal(false);
                  setBatchRejectReason('');
                  setBatchRejectionCorrectionCode(
                    'support',
                  );
                  setBatchError('');
                }}
                className="btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => batchRejectMutation.mutate()}
                disabled={
                  batchRejectMutation.isPending ||
                  !batchRejectReason.trim()
                }
                className="btn-danger flex-1 text-xs"
              >
                {batchRejectMutation.isPending
                  ? 'Rejecting…'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}

      {showBatchDocRejectModal && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-2'}
          onClose={() => {
            setShowBatchDocRejectModal(false);
            setBatchDocRejectReason('');
            setBatchDocError('');
          }}
          size="sm"
        >
          <div className="w-full border border-border bg-card p-6 min-h-full">
            <h3
              id={panelTitleId + '-2'}
              className="mb-2 text-base font-semibold text-foreground"
            >
              Reject {selectedDocumentIds.size} Document
              {selectedDocumentIds.size !== 1 ? 's' : ''}
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              This rejection reason will be sent to all
              selected documents.
            </p>
            <TextAreaControl
              value={batchDocRejectReason}
              onChange={(e) =>
                setBatchDocRejectReason(e.target.value)
              }
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason..."
            />
            {batchDocError && (
              <p className="mb-2 text-xs text-red-600">
                {batchDocError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowBatchDocRejectModal(false);
                  setBatchDocRejectReason('');
                  setBatchDocError('');
                }}
                className="btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  batchRejectDocumentsMutation.mutate()
                }
                disabled={
                  batchRejectDocumentsMutation.isPending ||
                  !batchDocRejectReason.trim()
                }
                className="btn-danger flex-1 text-xs"
              >
                {batchRejectDocumentsMutation.isPending
                  ? 'Rejecting...'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}

      {showBatchCorporateRejectModal && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-3'}
          onClose={() => {
            setShowBatchCorporateRejectModal(false);
            setBatchCorporateRejectReason('');
            setBatchCorporateError('');
          }}
          size="sm"
        >
          <div className="w-full border border-border bg-card p-6 min-h-full">
            <h3
              id={panelTitleId + '-3'}
              className="mb-2 text-base font-semibold text-foreground"
            >
              Reject {selectedCorporateIds.size} Request
              {selectedCorporateIds.size !== 1 ? 's' : ''}
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              This rejection reason will be sent to all
              selected corporate requests.
            </p>
            <TextAreaControl
              value={batchCorporateRejectReason}
              onChange={(e) =>
                setBatchCorporateRejectReason(
                  e.target.value,
                )
              }
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason..."
            />
            {batchCorporateError && (
              <p className="mb-2 text-xs text-red-600">
                {batchCorporateError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowBatchCorporateRejectModal(false);
                  setBatchCorporateRejectReason('');
                  setBatchCorporateError('');
                }}
                className="btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  batchRejectCorporateMutation.mutate()
                }
                disabled={
                  batchRejectCorporateMutation.isPending ||
                  !batchCorporateRejectReason.trim()
                }
                className="btn-danger flex-1 text-xs"
              >
                {batchRejectCorporateMutation.isPending
                  ? 'Rejecting...'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}

      {showBatchVehicleRejectModal && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-4'}
          onClose={() => {
            setShowBatchVehicleRejectModal(false);
            setBatchVehicleRejectionReason('');
            setBatchVehicleError('');
          }}
          size="sm"
        >
          <div className="w-full border border-border bg-card p-6 min-h-full">
            <h3
              id={panelTitleId + '-4'}
              className="mb-2 text-base font-semibold text-foreground"
            >
              Reject Selected Vehicle Requests
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              This reason will be sent by SMS to each
              selected driver.
            </p>
            <TextAreaControl
              value={batchVehicleRejectionReason}
              onChange={(e) =>
                setBatchVehicleRejectionReason(
                  e.target.value,
                )
              }
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason…"
            />
            {batchVehicleError && (
              <p className="mb-2 text-xs text-red-600">
                {batchVehicleError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowBatchVehicleRejectModal(false);
                  setBatchVehicleRejectionReason('');
                  setBatchVehicleError('');
                }}
                className="btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleBatchRejectVehicle}
                disabled={
                  batchReviewVehicleMutation.isPending ||
                  !batchVehicleRejectionReason.trim()
                }
                className="btn-danger flex-1 text-xs"
              >
                {batchReviewVehicleMutation.isPending
                  ? 'Rejecting…'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}

      {showVehicleRejectModal && selectedVehicleRequest && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-5'}
          onClose={() => {
            setShowVehicleRejectModal(false);
            setVehicleRejectionReason('');
            setSelectedVehicleRequest(null);
          }}
          size="sm"
        >
          <div className="w-full border border-border bg-card p-6 min-h-full">
            <h3
              id={panelTitleId + '-5'}
              className="mb-2 text-base font-semibold text-foreground"
            >
              Reject Vehicle Request
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              Please provide a reason for rejecting this{' '}
              {selectedVehicleRequest.requestType} request.
            </p>
            <TextAreaControl
              value={vehicleRejectionReason}
              onChange={(e) =>
                setVehicleRejectionReason(e.target.value)
              }
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason…"
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowVehicleRejectModal(false);
                  setVehicleRejectionReason('');
                  setSelectedVehicleRequest(null);
                }}
                className="btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleRejectVehicle}
                disabled={
                  rejectVehicleMutation.isPending ||
                  !vehicleRejectionReason.trim()
                }
                className="btn-danger flex-1 text-xs"
              >
                {rejectVehicleMutation.isPending
                  ? 'Rejecting…'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}

      {inspectionTarget &&
        createPortal(
          <SchedulingPanel
            driverIds={[inspectionTarget.driverId]}
            driverNames={
              inspectionTarget.driverName
                ? [inspectionTarget.driverName]
                : undefined
            }
            onClose={() => setInspectionTarget(null)}
            onScheduled={() => setInspectionTarget(null)}
          />,
          document.body,
        )}

      {contextDriverId &&
        typeof document !== 'undefined' && (
          <AdminSidePanel
            labelledBy={panelTitleId + '-6'}
            onClose={() => setContextDriverId(null)}
            size="lg"
          >
            <div
              className="w-full overflow-y-auto bg-white dark:bg-slate-900 p-5 min-h-full"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-4 flex items-start justify-between gap-4">
                <PageHeader
                  title={
                    contextDriver?.fullName ||
                    'Loading driver...'
                  }
                  subtitle={
                    contextDriver && (
                      <p className="">
                        {contextDriver.email} •{' '}
                        {contextDriver.phone || 'No phone'}
                      </p>
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => setContextDriverId(null)}
                  className="btn-secondary"
                >
                  Close
                </button>
              </div>

              {contextDriverLoading && (
                <p className="text-xs text-foreground">
                  Loading driver context...
                </p>
              )}

              {contextDriverError && (
                <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-500">
                  Failed to load driver context:{' '}
                  {(contextDriverError as Error).message ||
                    'Unknown error'}
                </p>
              )}

              {contextDriver && (
                <div className="space-y-4">
                  <MetricsGrid gridSize={3}>
                    {/* <MetricCard
                      label="Driver Status"
                      value={contextDriver.status}
                    /> */}
                    <MetricCard
                      label="Total Earnings"
                      value={formatMK(
                        contextDriver.totalEarnings,
                      )}
                    />
                    <MetricCard
                      label="Total Rides"
                      value={contextDriver.totalTrips.toLocaleString()}
                    />
                    <MetricCard
                      label="Cars Owned/Driven"
                      value={contextDriver.vehicles.length}
                    />
                  </MetricsGrid>

                  <div className="rounded-lg">
                    <h4 className="mb-2 text-xs font-semibold text-foreground">
                      Owned/Driven Cars
                    </h4>
                    {contextDriver.vehicles.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No registered vehicles found for
                        this driver.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {contextDriver.vehicles.map(
                          (vehicle) => {
                            const rideCount =
                              getVehicleRideCount(vehicle);
                            return (
                              <div
                                key={vehicle.id}
                                className="rounded-md border border-border bg-gray-50 dark:bg-slate-800 p-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-xs font-medium text-foreground">
                                    {vehicle.year}{' '}
                                    {vehicle.make}{' '}
                                    {vehicle.model} •{' '}
                                    {vehicle.licensePlate}
                                  </p>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${vehicle.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-foreground'}`}
                                  >
                                    {vehicle.isActive
                                      ? 'Active'
                                      : 'Inactive'}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-foreground">
                                  Type:{' '}
                                  {vehicle.vehicleType} •
                                  Capacity:{' '}
                                  {vehicle.capacity}
                                  {rideCount !== null
                                    ? ` • Rides on this car: ${rideCount}`
                                    : ' • Rides on this car: unavailable in current API payload'}
                                </p>
                              </div>
                            );
                          },
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg">
                    <h4 className="mb-2 text-xs font-semibold text-foreground">
                      Vehicle Request History
                    </h4>
                    {driverContextVehicleRequests.length ===
                    0 ? (
                      <p className="text-xs text-muted-foreground">
                        No vehicle requests found for this
                        driver.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {driverContextVehicleRequests
                          .slice(0, 8)
                          .map((req) => (
                            <div
                              key={req.id}
                              className="rounded-md border border-border bg-gray-50 dark:bg-slate-800 p-3"
                            >
                              <p className="text-xs font-medium text-foreground">
                                {req.requestType.toUpperCase()}{' '}
                                request • Plate:{' '}
                                {req.licensePlate || 'N/A'}{' '}
                                • Status:{' '}
                                <span
                                  className={
                                    req.status ===
                                    'approved'
                                      ? 'text-green-600'
                                      : req.status ===
                                          'rejected'
                                        ? 'text-red-600'
                                        : 'text-yellow-600'
                                  }
                                >
                                  {req.status}
                                </span>
                              </p>
                              <p className="text-[10px] text-muted-foreground">
                                Submitted{' '}
                                {formatDateTime(
                                  req.createdAt,
                                )}
                                {req.reviewedAt &&
                                  ` • Reviewed ${formatDateTime(req.reviewedAt)}`}
                              </p>
                              {req.rejectionReason && (
                                <p className="mt-1 text-xs text-red-600">
                                  Rejection reason:{' '}
                                  {req.rejectionReason}
                                </p>
                              )}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </AdminSidePanel>
        )}

      {/* Scheduling panel */}
      {showSchedulingPanel &&
        typeof window !== 'undefined' &&
        createPortal(
          <SchedulingPanel
            driverIds={Array.from(selectedDriverIds)}
            driverNames={data?.drivers
              .filter((driver) =>
                selectedDriverIds.has(driver.id),
              )
              .map((driver) => driver.fullName)}
            onClose={() => setShowSchedulingPanel(false)}
            onScheduled={() =>
              setShowSchedulingPanel(false)
            }
          />,
          document.body,
        )}
    </div>
  );
}
