import { LicensePlateDisplay } from '../../components/license-plate-display';
import { ContactEmail, ContactPhone } from '../../components/active-contact-details';
import { useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  FORM_LABEL_CLASS,
  InputControl,
  SearchInputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  getUserFacingError,
} from '../../api';
import {
  AssignActorPanel,
  approvalKindNoun,
} from '../../components/assign-actor-panel';
import { StatusPill } from '../../components/status-pill';
import { InlineNotice } from '../../components/inline-notice';
import { DataState } from '../../components/data-state';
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
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import { SchedulingPanel } from '../../components/scheduling-panel';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
  PANEL_BOTTOM_STYLE,
} from '../../components/shared-classes-2';
import { useAuth } from '../../context/auth-context';
// import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  CorporateDriverRequest,
  DriverSummary,
  DriverRegistrationCorrectionCode,
  DriverVehicleRequest,
  Vehicle,
} from '../../types';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { hasAnyAdminTier, hasAdminTier } from '../../utils/admin-access';
import { getActionError } from '../../utils/answer-limit';
import {
  formatDate as formatAdminDate,
  formatMK,
  formatMoney,
  formatRegistrationOrigin,
} from '../../utils/formatters';
import {
  needsRefundAfterRejection,
  refundAfterRejection,
} from '../../utils/registration-refund';
import { EcorideSuccessIcon } from '@/icons-barrel';
import {
  VehicleSharingQueue,
  usePendingShareCount,
  canReviewVehicleShares,
} from './vehicle-sharing-queue';
import { DriverPanelTitle } from './driver-profile-name-link';
import { batchRefusal } from './driver-detail/driver-detail-model';

type AssignmentTab = 'drivers' | 'documents' | 'corporate' | 'vehicles';
type TabType = AssignmentTab | 'sharing';

const ASSIGNMENT_KIND_BY_TAB: Record<AssignmentTab, ApprovalAssignmentKind> = {
  drivers: 'driver_registration',
  documents: 'compliance_document',
  corporate: 'corporate_enrolment',
  vehicles: 'vehicle_request',
};

const TAB_HEADER_CONFIG: Record<
  AssignmentTab,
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
    'approvalStatus' | 'approvedAt' | 'registrationRejectedAt' | 'rejectedAt'
  >,
): string | undefined {
  if (driver.approvalStatus === 'approved')
    return driver.approvedAt || undefined;
  if (driver.approvalStatus === 'rejected') {
    return driver.registrationRejectedAt || driver.rejectedAt || undefined;
  }
  return undefined;
}

function DriverReviewMetadata({ driver }: { driver: DriverSummary }) {
  const summaryReviewedAt = getDriverReviewedAt(driver);
  const review = useQuery({
    queryKey: adminQueryKeys.drivers.byId(driver.id),
    queryFn: () => getDriver(driver.id),
    enabled:
      !summaryReviewedAt &&
      ['approved', 'rejected'].includes(driver.approvalStatus),
    staleTime: adminPollingTiers.standard,
  });
  const reviewedAt =
    summaryReviewedAt || (review.data && getDriverReviewedAt(review.data));

  return (
    <div className="mt-3 text-xs text-foreground">
      <span className="font-medium text-foreground">Reviewed:</span>{' '}
      <span className="font-mono text-xs">
        {reviewedAt
          ? formatAdminDate(reviewedAt)
          : review.isLoading
            ? 'Loading…'
            : '—'}
      </span>
      {driver.approvedBy && ` by ${driver.approvedBy}`}
      {driver.rejectionReason && (
        <InlineNotice
          tone="error"
          role="status"
          className="mt-1"
        >
          <span className="font-medium">Reason:</span> {driver.rejectionReason}
        </InlineNotice>
      )}
    </div>
  );
}

// Inline document image preview component
function DocImagePreview({ src, alt }: { src?: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src)
    return (
      <p className="text-xs text-muted-foreground italic">No image uploaded</p>
    );
  if (failed)
    return (
      <p className="text-xs text-muted-foreground italic">
        Preview unavailable
      </p>
    );
  return (
    <div className="w-[256px] max-w-full overflow-hidden rounded-lg bg-card">
      <div className="aspect-square">
        <img
          src={src}
          alt={alt}
          className="h-full w-full object-cover object-center"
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
    isSuperAdmin || user?.approvalPrivileges?.canApproveDriverRequests === true;
  const canApproveDocumentRequests =
    isSuperAdmin ||
    user?.approvalPrivileges?.canApproveDocumentRequests === true;
  const canReviewCorporate = hasAnyAdminTier(user, ['super_admin', 'admin']);
  const canApproveVehicleRequests =
    isSuperAdmin ||
    hasAdminTier(user, 'fleet_manager') ||
    user?.approvalPrivileges?.canApproveVehicleRequests === true;

  const navigate = useNavigate();
  const location = useLocation();

  const canReviewShares = canReviewVehicleShares(user);
  const pendingShareCount = usePendingShareCount(user?.id, canReviewShares);
  const [selectedTab, setActiveTab] = useState<TabType>(() => {
    const stateTab = (location.state as { activeTab?: TabType } | null)
      ?.activeTab;
    const tab = stateTab ?? new URLSearchParams(location.search).get('tab');
    if (
      tab === 'sharing' ||
      tab === 'documents' ||
      tab === 'corporate' ||
      tab === 'vehicles'
    ) {
      return tab;
    }
    return 'drivers';
  });
  const activeTab =
    selectedTab === 'sharing' && !canReviewShares ? 'drivers' : selectedTab;
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>('pending');
  // const statusMenu = useDropdownMenu();

  const [rejectingDriverId, setRejectingDriverId] = useState<string | null>(
    null,
  );
  const [rejectReason, setRejectReason] = useState('');
  const [rejectionCorrectionCode, setRejectionCorrectionCode] =
    useState<DriverRegistrationCorrectionCode>('support');
  const [error, setError] = useState('');

  const [rejectingDocId, setRejectingDocId] = useState<string | null>(null);
  const [docRejectReason, setDocRejectReason] = useState('');
  const [docError, setDocError] = useState('');

  const [rejectingCorporateId, setRejectingCorporateId] = useState<
    string | null
  >(null);
  const [corporateRejectReason, setCorporateRejectReason] = useState('');
  const [corporateError, setCorporateError] = useState('');

  const [selectedVehicleRequest, setSelectedVehicleRequest] =
    useState<DriverVehicleRequest | null>(null);
  const [expandedVehicleRequestId, setExpandedVehicleRequestId] = useState<
    string | null
  >(null);
  const [showVehicleRejectModal, setShowVehicleRejectModal] = useState(false);
  const [vehicleRejectionReason, setVehicleRejectionReason] = useState('');
  const [selectedVehicleRequestIds, setSelectedVehicleRequestIds] = useState<
    Set<string>
  >(new Set());
  const [showBatchVehicleRejectModal, setShowBatchVehicleRejectModal] =
    useState(false);
  const [batchVehicleRejectionReason, setBatchVehicleRejectionReason] =
    useState('');
  const [batchVehicleSuccess, setBatchVehicleSuccess] = useState('');
  const [batchVehicleError, setBatchVehicleError] = useState('');
  const [inspectionTarget, setInspectionTarget] = useState<{
    driverId: string;
    driverName?: string | null;
  } | null>(null);
  const [contextDriverId, setContextDriverId] = useState<string | null>(null);

  // Batch selection
  const [selectedDriverIds, setSelectedDriverIds] = useState<Set<string>>(
    () => {
      const addToBatch = (location.state as { addToBatch?: string } | null)
        ?.addToBatch;
      return addToBatch ? new Set([addToBatch]) : new Set();
    },
  );
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectedCorporateIds, setSelectedCorporateIds] = useState<Set<string>>(
    new Set(),
  );
  const [showBatchRejectModal, setShowBatchRejectModal] = useState(false);
  const [showBatchDocRejectModal, setShowBatchDocRejectModal] = useState(false);
  const [showBatchCorporateRejectModal, setShowBatchCorporateRejectModal] =
    useState(false);
  const [batchRejectReason, setBatchRejectReason] = useState('');
  const [batchRejectionCorrectionCode, setBatchRejectionCorrectionCode] =
    useState<DriverRegistrationCorrectionCode>('support');
  const [batchDocRejectReason, setBatchDocRejectReason] = useState('');
  const [batchCorporateRejectReason, setBatchCorporateRejectReason] =
    useState('');
  const [batchError, setBatchError] = useState('');
  const [batchDocError, setBatchDocError] = useState('');
  const [batchCorporateError, setBatchCorporateError] = useState('');
  const [batchSuccess, setBatchSuccess] = useState('');
  const [batchDocSuccess, setBatchDocSuccess] = useState('');
  const [batchCorporateSuccess, setBatchCorporateSuccess] = useState('');
  const [showSchedulingPanel, setShowSchedulingPanel] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Clear navigation state after reading
  useEffect(() => {
    if ((location.state as { addToBatch?: string } | null)?.addToBatch) {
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
    drivers: activeTab === 'drivers' ? adminPollingTiers.queue : false,
    documents: activeTab === 'documents' ? adminPollingTiers.queue : false,
    corporate: activeTab === 'corporate' ? adminPollingTiers.queue : false,
    vehicles: activeTab === 'vehicles' ? adminPollingTiers.queue : false,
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
    enabled: activeTab === 'drivers' && reviewStatus === 'pending',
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
    enabled: activeTab === 'drivers' && reviewStatus === 'reviewed',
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
    enabled: activeTab === 'drivers' && reviewStatus === 'reviewed',
  });

  const isDriversLoading = isLoading || approvedLoading || rejectedLoading;
  const driversLoadError = loadError || approvedError || rejectedError;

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
    queryKey: adminQueryKeys.corporate.requestsByStatus('pending'),
    queryFn: () =>
      getCorporateDriverRequests({
        status: 'pending',
        pageSize: 50,
      }),
    refetchInterval: activeTabRefetchInterval.corporate,
    enabled: activeTab === 'corporate' && reviewStatus === 'pending',
  });

  const {
    data: approvedCorporateData,
    isLoading: approvedCorpLoading,
    error: approvedCorpError,
  } = useQuery({
    queryKey: adminQueryKeys.corporate.requestsByStatus('approved'),
    queryFn: () =>
      getCorporateDriverRequests({
        status: 'approved',
        pageSize: 50,
      }),
    enabled: activeTab === 'corporate' && reviewStatus === 'reviewed',
  });

  const {
    data: rejectedCorporateData,
    isLoading: rejectedCorpLoading,
    error: rejectedCorpError,
  } = useQuery({
    queryKey: adminQueryKeys.corporate.requestsByStatus('rejected'),
    queryFn: () =>
      getCorporateDriverRequests({
        status: 'rejected',
        pageSize: 50,
      }),
    enabled: activeTab === 'corporate' && reviewStatus === 'reviewed',
  });

  const isCorporateLoading =
    corporateLoading || approvedCorpLoading || rejectedCorpLoading;
  const corporateLoadErrorCombined =
    corporateLoadError || approvedCorpError || rejectedCorpError;

  const { data: allVehicleRequests, isLoading: vehiclesLoading } = useQuery({
    queryKey: adminQueryKeys.vehicles.requestsByScope('all'),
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
    queryKey: adminQueryKeys.drivers.byId(contextDriverId ?? undefined),
    queryFn: () => getDriver(contextDriverId!),
    enabled: Boolean(contextDriverId),
  });

  // Advisory follow-up actors. Any admin can still approve or reject an assigned item.
  const canAssignActors = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const activeAssignmentKind =
    activeTab === 'sharing' ? undefined : ASSIGNMENT_KIND_BY_TAB[activeTab];
  // Documents has no Pending/Reviewed toggle; its list is always pending.
  const showAssignments =
    canAssignActors &&
    activeAssignmentKind !== undefined &&
    (reviewStatus === 'pending' || activeTab === 'documents');
  const { data: assignmentRows } = useQuery({
    queryKey: adminQueryKeys.approvalAssignments.list(
      activeAssignmentKind ?? 'none',
    ),
    queryFn: () =>
      activeAssignmentKind
        ? getPendingApprovalAssignments(activeAssignmentKind)
        : [],
    enabled: showAssignments,
    refetchInterval: adminPollingTiers.standard,
  });
  const assignmentByItem = useMemo(
    () =>
      new Map<string, PendingApprovalAssignment>(
        (assignmentRows ?? []).map((row) => [row.itemId, row]),
      ),
    [assignmentRows],
  );
  const [assignTarget, setAssignTarget] = useState<{
    kind: ApprovalAssignmentKind;
    itemIds: string[];
  } | null>(null);

  const clearSelectionForKind = (kind: ApprovalAssignmentKind) => {
    if (kind === 'driver_registration') setSelectedDriverIds(new Set());
    else if (kind === 'compliance_document') setSelectedDocumentIds(new Set());
    else if (kind === 'corporate_enrolment') setSelectedCorporateIds(new Set());
    else setSelectedVehicleRequestIds(new Set());
  };

  const unassignMutation = useMutation({
    mutationFn: (target: { kind: ApprovalAssignmentKind; itemId: string }) =>
      assignPendingApprovals({
        kind: target.kind,
        itemIds: [target.itemId],
        assigneeUserId: null,
      }),
    onSuccess: (_result, target) => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.approvalAssignments.list(target.kind),
      });
    },
    onError: (error) => {
      void dialog.alert(
        getUserFacingError(
          error,
          'The assignment could not be removed. Try again.',
        ),
      );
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
        onSelect: () => setAssignTarget({ kind, itemIds: [itemId] }),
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
              if (confirmed) unassignMutation.mutate({ kind, itemId });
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
    onError: (error) => {
      void dialog.alert(
        getUserFacingError(
          error,
          'The reminder could not be queued. Try again.',
        ),
      );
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
    onError: (err) =>
      setError(
        getUserFacingError(err, 'The driver could not be approved. Try again.'),
      ),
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
    onError: (error) =>
      setError(
        getUserFacingError(
          error,
          'The rejection could not be reversed. Try again.',
        ),
      ),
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
        `${response.driver.fullName} was approved. ${formatMoney(response.amountMwk, response.currency)} was posted to the driver ledger as an owing balance.`,
      );
    },
    onError: (err) =>
      setError(
        getUserFacingError(err, 'The driver could not be approved. Try again.'),
      ),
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
        updatedDriver.registrationFeeSettlementMode === 'ledger_deferred'
          ? 'Driver rejected. The existing ledger owing remains; no refund was created.'
          : `Driver rejected. Registration fee refund status: ${(updatedDriver.registrationFeeRefundStatus ?? 'not required').replace(/_/g, ' ')}.`,
      );
    },
    onError: (err) =>
      setError(
        getUserFacingError(err, 'The driver could not be rejected. Try again.'),
      ),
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
        queryKey: adminQueryKeys.compliance.pendingDocuments,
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
    onError: (err) =>
      setDocError(
        getUserFacingError(
          err,
          'The document decision could not be saved. Try again.',
        ),
      ),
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
    onError: (err) =>
      setCorporateError(
        getUserFacingError(
          err,
          'The corporate enrolment decision could not be saved. Try again.',
        ),
      ),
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

  const handleApproveDocument = async (docId: string) => {
    if (await dialog.confirm('Approve this document?')) {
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
      setCorporateError('Please provide a reason for rejection');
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
    },
    onError: (error) => {
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.vehicles.requests,
      });
      void dialog.alert(
        getActionError(
          error,
          'The vehicle request could not be approved. Try again.',
        ),
      );
    },
  });

  const rejectVehicleMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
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
    onError: () =>
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.vehicles.requests,
      }),
  });

  const batchReviewVehicleMutation = useMutation({
    mutationFn: (variables: { approved: boolean; rejectionReason?: string }) =>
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
      const action = variables.approved ? 'approved' : 'rejected';
      setBatchVehicleSuccess(
        `${result.totalSucceeded} vehicle request${result.totalSucceeded === 1 ? '' : 's'} ${action}.${result.totalFailed ? ` ${result.totalFailed} failed.` : ''}`,
      );
    },
    onError: (error) => {
      setBatchVehicleError(
        getUserFacingError(
          error,
          'Failed to review selected vehicle requests.',
        ),
      );
    },
  });

  const handleApproveVehicle = async (request: DriverVehicleRequest) => {
    if (
      await dialog.confirm(
        `Approve this ${request.requestType} request from ${request.driverName || 'driver'}?`,
      )
    ) {
      approveVehicleMutation.mutate(request);
    }
  };

  const handleRejectVehicle = () => {
    if (selectedVehicleRequest && vehicleRejectionReason.trim()) {
      rejectVehicleMutation.mutate({
        id: selectedVehicleRequest.id,
        reason: vehicleRejectionReason,
      });
    }
  };

  const openVehicleRejectModal = (request: DriverVehicleRequest) => {
    rejectVehicleMutation.reset();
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
      setBatchVehicleError('Please provide a rejection reason.');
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
      // Our server says for each driver what is missing.
      setBatchError(
        result.failed
          .map((failure) => {
            const name = data?.drivers.find(
              (item) => item.id === failure.driverId,
            )?.fullName;
            return `${name ?? 'One driver'}: ${batchRefusal(failure)}`;
          })
          .join('\n'),
      );
    },
    onError: (err) =>
      setBatchError(
        getUserFacingError(
          err,
          'The selected drivers could not be approved. Try again.',
        ),
      ),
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
      const refundsNeedingAttention = (result.financialOutcomes ?? []).filter(
        (item) =>
          ['action_pending', 'failed', 'unknown'].includes(item.refundStatus),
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
    onError: (err) =>
      setBatchError(
        getUserFacingError(
          err,
          'The selected drivers could not be rejected. Try again.',
        ),
      ),
  });

  const batchApproveDocumentsMutation = useMutation({
    mutationFn: async () => {
      const selectedIds = Array.from(selectedDocumentIds);
      const results = await Promise.allSettled(
        selectedIds.map((id) => approveDocument(id, { approved: true })),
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
        queryKey: adminQueryKeys.compliance.pendingDocuments,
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
    onError: (err) =>
      setBatchDocError(
        getUserFacingError(
          err,
          'The selected documents could not be approved. Try again.',
        ),
      ),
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
        queryKey: adminQueryKeys.compliance.pendingDocuments,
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
    onError: (err) =>
      setBatchDocError(
        getUserFacingError(
          err,
          'The selected documents could not be rejected. Try again.',
        ),
      ),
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
    onError: (err) =>
      setBatchCorporateError(
        getUserFacingError(
          err,
          'The selected corporate enrolments could not be approved. Try again.',
        ),
      ),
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
    onError: (err) =>
      setBatchCorporateError(
        getUserFacingError(
          err,
          'The selected corporate enrolments could not be rejected. Try again.',
        ),
      ),
  });

  const handleBatchPrintReports = async () => {
    try {
      await downloadDriverBatchReportZip(Array.from(selectedDriverIds));
    } catch (err) {
      setBatchError(
        getUserFacingError(
          err,
          'The reports could not be downloaded. Try again.',
        ),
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
    const allIds = filteredDrivers.map((driver) => driver.id);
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
    const allIds = filteredCorporateRequests.map((request) => request.id);
    if (allIds.every((id) => selectedCorporateIds.has(id))) {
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
        filteredVehicleRequests.every((request) => previous.has(request.id))
      ) {
        return new Set();
      }
      return new Set(filteredVehicleRequests.map((request) => request.id));
    });
  };

  const formatDateTime = (value: string) => formatAdminDate(value);

  const fromBoundary = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
  const toBoundary = toDate ? new Date(`${toDate}T23:59:59.999`) : null;
  const normalizedSearch = searchTerm.trim().toLowerCase();

  const isDateInRange = (dateValue: string | null | undefined) => {
    if (!dateValue) return true;
    const parsedDate = new Date(dateValue);
    if (Number.isNaN(parsedDate.getTime())) return false;
    if (fromBoundary && parsedDate < fromBoundary) return false;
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
      const cleanSearch = normalizedSearch.replace(/[^a-z0-9]/g, '');
      const cleanDriverId = driverId.replace(/[^a-z0-9]/g, '');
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

      return searchableText.includes(normalizedSearch) || matchesId;
    });
  }, [driversList, normalizedSearch, fromBoundary, toBoundary]);

  const selectedDrivers = useMemo(
    () => filteredDrivers.filter((driver) => selectedDriverIds.has(driver.id)),
    [filteredDrivers, selectedDriverIds],
  );

  const hasSelectedDriversWithUnpaidFee = selectedDrivers.some(
    (driver) => driver.registrationFeeStatus !== 'paid',
  );

  const buildDriverReviewActions = (driver: DriverSummary): RowActionItem[] => {
    if (reviewStatus !== 'pending') {
      const actions: RowActionItem[] = [
        {
          label: 'View details',
          onSelect: () => navigate(`/drivers/${driver.id}`),
        },
      ];
      if (driver.approvalStatus === 'rejected' && canApproveDriverRequests) {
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
        onSelect: async () => {
          if (driver.registrationFeeStatus !== 'paid') {
            setError(
              'Registration fee must be paid before approval. A super admin can use Force Approval.',
            );
            return;
          }

          if (
            await dialog.confirm(
              `Approve ${driver.fullName}? They will be able to log in and accept rides.`,
            )
          ) {
            approveMutation.mutate(driver.id);
          }
        },
      },
    ];

    if (isSuperAdmin && driver.registrationFeeStatus !== 'paid') {
      actions.push({
        label: 'Force Approval',
        tone: 'danger',
        disabled: approveMutation.isPending || forceApproveMutation.isPending,
        onSelect: async () => {
          const confirmed = await dialog.confirm(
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
      if (!isDateInRange((doc as { createdAt?: string }).createdAt))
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
  }, [docsData, normalizedSearch, fromBoundary, toBoundary]);

  const corporateList = useMemo(() => {
    if (reviewStatus === 'pending') {
      return corporateData?.requests ?? [];
    } else {
      const approved = approvedCorporateData?.requests ?? [];
      const rejected = rejectedCorporateData?.requests ?? [];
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
  }, [corporateList, normalizedSearch, fromBoundary, toBoundary]);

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
            request.status === 'approved' || request.status === 'rejected',
        )
        .sort(
          (a, b) =>
            new Date(b.reviewedAt || b.createdAt).getTime() -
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
  }, [currentVehicleRequests, normalizedSearch, fromBoundary, toBoundary]);

  const driverContextVehicleRequests = useMemo(() => {
    if (!contextDriverId) return [];
    return (allVehicleRequests ?? [])
      .filter((request) => request.driverId === contextDriverId)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
  }, [allVehicleRequests, contextDriverId]);

  const getVehicleRideCount = (vehicle: Vehicle): number | null => {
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
  const pendingDriverCount = data?.totalCount ?? shellDriverCount?.count ?? 0;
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

  if (canReviewShares) {
    tabs.push({
      value: 'sharing',
      label: 'Vehicle Sharing',
      count: pendingShareCount,
    });
  }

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
      doc.cofPictureUrl || doc.cofNumber || doc.cofExpiryDate,
    );
    const hasInsuranceEvidence = Boolean(
      doc.insurancePictureUrl ||
      doc.insuranceNumber ||
      doc.insuranceProvider ||
      doc.insuranceExpiryDate,
    );

    if (hasCofEvidence && !hasInsuranceEvidence) return 'cof';
    if (hasInsuranceEvidence && !hasCofEvidence) return 'insurance';
    return doc.documentType;
  };

  const renderDocumentPill = (label: string, href?: string | null) => {
    const isEnabled = Boolean(href);

    return isEnabled ? (
      <a
        href={href!}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-full border border-primary-200 bg-primary-50 px-2 py-0.5 max-sm:min-h-11 max-sm:px-3 text-xs font-medium text-primary-700 transition-colors hover:border-primary-300 hover:bg-primary-100 dark:border-[var(--admin-dark-border)] dark:bg-transparent dark:text-white dark:hover:bg-white/5"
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

  const renderDocumentViewLink = (
    doc: NonNullable<typeof docsData>[number],
    documentType: 'cof' | 'insurance',
  ) => {
    const href =
      documentType === 'cof' ? doc.cofPictureUrl : doc.insurancePictureUrl;
    return href ? (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="max-sm:min-h-11 text-primary-600 text-xs underline font-medium hover:text-primary-700 inline-flex items-center gap-1"
      >
        {documentType === 'cof'
          ? 'View COF Document'
          : 'View Insurance Document'}
      </a>
    ) : (
      <span className="text-muted-foreground text-xs">No image available</span>
    );
  };

  const buildDocumentActions = (
    doc: NonNullable<typeof docsData>[number],
  ): RowActionItem[] => [
    {
      label: 'Approve',
      disabled: approveDocMutation.isPending,
      onSelect: () => handleApproveDocument(doc.id),
    },
    {
      label: 'Reject',
      tone: 'danger',
      disabled: approveDocMutation.isPending,
      onSelect: () => setRejectingDocId(doc.id),
    },
    ...assignmentActions('compliance_document', doc.id, true),
  ];

  const buildCorporateReviewActions = (
    request: CorporateDriverRequest,
  ): RowActionItem[] =>
    reviewStatus === 'pending'
      ? [
          {
            label: 'View Driver',
            onSelect: () => navigate(`/drivers/${request.driverId}`),
          },
          {
            label: 'Approve',
            disabled: reviewCorporateMutation.isPending,
            onSelect: async () => {
              if (
                await dialog.confirm(
                  `Approve corporate driver enrolment for ${request.driverName}? This will enable corporate trips on the driver's profile.`,
                )
              ) {
                reviewCorporateMutation.mutate({
                  id: request.id,
                  approved: true,
                });
              }
            },
          },
          {
            label: 'Reject',
            tone: 'danger',
            onSelect: () => setRejectingCorporateId(request.id),
          },
          ...assignmentActions('corporate_enrolment', request.id, true),
        ]
      : [
          {
            label: 'View Driver',
            onSelect: () => navigate(`/drivers/${request.driverId}`),
          },
        ];

  // Inline reject forms: one markup for phone rows and the desktop detail row. On phones
  // the form sits under a divider inside the record; from `sm` up the table row supplies it.
  const renderDriverRejectForm = (driver: DriverSummary) => (
    <div className="mt-3 border-t border-border pt-3 sm:mt-0 sm:max-w-xl sm:border-t-0 sm:pt-0">
      <h4 className="mb-2 font-medium text-foreground">
        Reject {driver.fullName}
      </h4>
      <p className="mb-3 text-xs text-muted-foreground">
        Please provide a reason for rejecting this registration. This will be
        sent to the driver.
      </p>
      <label className={`${FORM_LABEL_CLASS} mb-1`}>Correction required</label>
      <DataSelector
        ariaLabel="Registration correction required"
        className="mb-3 w-full"
        value={rejectionCorrectionCode}
        onChange={(value) =>
          setRejectionCorrectionCode(value as DriverRegistrationCorrectionCode)
        }
        options={registrationCorrectionOptions}
      />
      <p className="mb-3 text-xs text-foreground">
        {driver.registrationFeeStatus !== 'paid'
          ? 'No registration fee was paid; no refund will be created.'
          : driver.registrationFeeSettlementMode === 'ledger_deferred'
            ? 'The single owing ledger balance remains; no refund or second fee is required.'
            : refundAfterRejection(driver.registrationFeeAmountMwk)}
      </p>
      <TextAreaControl
        value={rejectReason}
        onChange={(e) => setRejectReason(e.target.value)}
        className="input mb-3 h-24 w-full resize-none"
        placeholder="Enter rejection reason..."
      />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <button
          onClick={() => {
            setRejectingDriverId(null);
            setRejectReason('');
            setRejectionCorrectionCode('support');
          }}
          className="btn-secondary text-xs"
        >
          Cancel
        </button>
        <button
          onClick={() => handleRejectDriver(driver.id)}
          className="btn-danger text-xs"
          disabled={rejectMutation.isPending || !rejectReason.trim()}
        >
          {rejectMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
        </button>
      </div>
    </div>
  );

  const renderDocumentRejectForm = (docId: string) => (
    <div className="mt-2 sm:mt-0 sm:max-w-sm">
      <p className="text-xs text-muted-foreground mb-2">
        Provide a reason for rejection:
      </p>
      <TextAreaControl
        value={docRejectReason}
        onChange={(e) => setDocRejectReason(e.target.value)}
        className="input w-full h-20 resize-none text-xs mb-2"
        placeholder="Enter rejection reason..."
      />
      <div className="flex gap-2">
        <button
          onClick={() => {
            setRejectingDocId(null);
            setDocRejectReason('');
          }}
          className="flex-1 btn-secondary text-xs"
        >
          Cancel
        </button>
        <button
          onClick={() => handleRejectDocument(docId)}
          disabled={approveDocMutation.isPending || !docRejectReason.trim()}
          className="flex-1 btn-danger text-xs"
        >
          {approveDocMutation.isPending ? 'Rejecting...' : 'Confirm'}
        </button>
      </div>
    </div>
  );

  const renderCorporateRejectForm = (request: CorporateDriverRequest) => (
    <div className="mt-3 border-t border-border pt-3 sm:mt-0 sm:max-w-xl sm:border-t-0 sm:pt-0">
      <h4 className="mb-2 font-medium text-foreground">
        Reject {request.driverName}
      </h4>
      <p className="mb-3 text-xs text-muted-foreground">
        Provide a reason. The driver must wait 7 days before resubmitting after
        rejection.
      </p>
      <TextAreaControl
        value={corporateRejectReason}
        onChange={(e) => setCorporateRejectReason(e.target.value)}
        className="input mb-3 h-24 w-full resize-none"
        placeholder="Enter rejection reason..."
      />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <button
          onClick={() => {
            setRejectingCorporateId(null);
            setCorporateRejectReason('');
          }}
          className="btn-secondary text-xs"
        >
          Cancel
        </button>
        <button
          onClick={() => handleRejectCorporate(request.id)}
          className="btn-danger text-xs"
          disabled={
            reviewCorporateMutation.isPending || !corporateRejectReason.trim()
          }
        >
          {reviewCorporateMutation.isPending
            ? 'Rejecting...'
            : 'Confirm Rejection'}
        </button>
      </div>
    </div>
  );

  // Checkbox cell of a desktop table row (the three record tables share it).
  const selectCell = (
    label: string,
    checked: boolean,
    onChange: () => void,
  ) => (
    <td className="w-12 px-4 py-2 align-top">
      <InputControl
        type="checkbox"
        className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
        checked={checked}
        onChange={onChange}
        aria-label={label}
      />
    </td>
  );

  if (driversLoadError && activeTab === 'drivers') {
    return (
      <DataState
        kind="error"
        message="Failed to load drivers"
      />
    );
  }

  if (docsLoadError && activeTab === 'documents') {
    return (
      <DataState
        kind="error"
        message="Failed to load pending documents"
      />
    );
  }

  if (corporateLoadErrorCombined && activeTab === 'corporate') {
    return (
      <DataState
        kind="error"
        message="Failed to load corporate driver requests"
      />
    );
  }

  return (
    <div className="space-y-2">
      {/* Scrollable Tabs */}
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
          items={tabs}
          activeValue={activeTab}
          onChange={setActiveTab}
        />
      </div>

      {activeTab !== 'documents' && (
        <div className="pt-2">
          <ClickableSelectorTab<ReviewStatus>
            ariaLabel="Review status"
            items={[
              { value: 'pending', label: 'Pending' },
              { value: 'reviewed', label: 'Reviewed' },
              // { value: 'system', label: 'System' },
            ]}
            activeValue={reviewStatus}
            onChange={(value) => setReviewStatus(value as ReviewStatus)}
          />
        </div>
      )}

      {activeTab === 'sharing' ? (
        user && (
          <VehicleSharingQueue
            key={reviewStatus}
            actorId={user.id}
            status={reviewStatus}
          />
        )
      ) : (
        <>
          <PageHeader
            title={TAB_HEADER_CONFIG[activeTab].title}
            subtitle={TAB_HEADER_CONFIG[activeTab].subtitle}
            right={
              hasAnyAdminTier(user, ['admin', 'super_admin']) ? (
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
                <SearchInputControl
                  aria-label="Search pending approvals"
                  placeholder="Search by name, email, phone, document, or license..."
                  value={searchTerm}
                  onValueChange={setSearchTerm}
                />
              </form>

              <div className="grid w-full gap-2 max-sm:grid-cols-2 md:w-auto md:grid-cols-2">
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
                className={`btn-tertiary text-xs max-sm:w-full ${
                  !searchTerm && !fromDate && !toDate ? 'max-sm:hidden' : ''
                }`}
              >
                Clear filters
              </button>
            </div>
          </div>
        </>
      )}

      {activeTab === 'drivers' && (
        <div>
          {error && (
            <InlineNotice
              tone="error"
              className="mb-2"
            >
              {error}
            </InlineNotice>
          )}

          {batchError && (
            <InlineNotice
              tone="error"
              className="mb-2 whitespace-pre-line"
            >
              {batchError}
            </InlineNotice>
          )}

          {batchSuccess && (
            <InlineNotice
              tone="success"
              className="mb-2"
              onDismiss={() => setBatchSuccess('')}
            >
              {batchSuccess}
            </InlineNotice>
          )}

          {isDriversLoading ? (
            <DataState kind="loading" />
          ) : filteredDrivers.length === 0 ? (
            <DataState
              kind="empty"
              icon={
                <EcorideSuccessIcon
                  sx={{ fontSize: 16 }}
                  className="text-[color:var(--status-success-fg)]"
                />
              }
              title={
                reviewStatus === 'pending'
                  ? 'All caught up!'
                  : 'No reviewed drivers'
              }
              description={
                reviewStatus === 'pending'
                  ? 'No pending driver approvals at this time.'
                  : 'No reviewed driver approvals found.'
              }
              action={
                reviewStatus === 'pending' ? (
                  <Link
                    to="/drivers"
                    className="btn-secondary"
                  >
                    View All Drivers
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* Select-all bar for admins with driver approval access */}
              {canApproveDriverRequests &&
                reviewStatus === 'pending' &&
                filteredDrivers.length > 0 && (
                  <div className="mb-5 max-sm:mb-2 flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <InputControl
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                        checked={
                          filteredDrivers.length > 0 &&
                          filteredDrivers.every((driver) =>
                            selectedDriverIds.has(driver.id),
                          )
                        }
                        onChange={toggleSelectAll}
                      />
                      Select all {filteredDrivers.length} drivers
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
                  <div className="mb-5 max-sm:mb-3 relative left-0 right-0 z-30 border-y border-border py-2">
                    <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {selectedDriverIds.size} driver
                        {selectedDriverIds.size !== 1 ? 's' : ''} selected
                      </span>
                      {hasSelectedDriversWithUnpaidFee && (
                        <span className="text-xs text-amber-700 dark:text-amber-300">
                          Registration fee must be paid before batch approval.
                        </span>
                      )}
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <button
                          onClick={async () => {
                            if (hasSelectedDriversWithUnpaidFee) {
                              setBatchError(
                                'Registration fee must be paid for every selected driver before approval.',
                              );
                              return;
                            }

                            if (
                              await dialog.confirm(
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
                          onClick={() => setShowSchedulingPanel(true)}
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
                          onClick={() => setShowBatchRejectModal(true)}
                          className="btn-danger text-xs"
                        >
                          Reject All
                        </button>
                      </div>
                      <button
                        onClick={() => setSelectedDriverIds(new Set())}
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
                className="max-sm:!rounded-none max-sm:-mx-gutter max-sm:border-t max-sm:border-border max-sm:bg-transparent max-sm:px-gutter"
                mobileClassName="space-y-0"
                desktopClassName="space-y-0"
                mobile={filteredDrivers.map((driver) => (
                  <div
                    key={driver.id}
                    className={`admin-mobile-data-card text-xs ${selectedDriverIds.has(driver.id) ? 'border-l-4 border-blue-500 pl-2' : ''}`}
                  >
                    <div className="flex items-center gap-2">
                      {canApproveDriverRequests &&
                        reviewStatus === 'pending' && (
                          <label className="flex h-11 w-11 shrink-0 items-center">
                            <InputControl
                              type="checkbox"
                              className="h-4 w-4 shrink-0 rounded border-gray-300"
                              checked={selectedDriverIds.has(driver.id)}
                              onChange={() => toggleDriverSelection(driver.id)}
                              aria-label={`Select ${driver.fullName}`}
                            />
                          </label>
                        )}
                      <Link
                        to={`/drivers/${driver.id}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-100"
                        aria-label={`View ${driver.fullName}`}
                      >
                        {driver.profilePictureUrl ? (
                          <img
                            src={driver.profilePictureUrl}
                            alt=""
                            className="h-11 w-11 rounded-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-medium text-primary-700">
                            {getDriverInitials(driver.fullName)}
                          </span>
                        )}
                      </Link>

                      <div className="min-w-0 flex flex-1 flex-col justify-center">
                        <Link
                          to={`/drivers/${driver.id}`}
                          state={{
                            driverIds: filteredDrivers.map((item) => item.id),
                          }}
                          className="inline-flex min-h-11 items-center text-xs font-medium text-foreground [overflow-wrap:anywhere] hover:text-primary-600"
                        >
                          {driver.fullName}
                        </Link>
                        {driver.approvalStatus === 'pending_approval' ? (
                          <p className="-mt-2 text-xs text-muted-foreground">
                            Pending account review
                          </p>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 pb-1">
                            <StatusPill status={driver.approvalStatus}>
                              {driver.approvalStatus === 'approved'
                                ? 'Approved'
                                : 'Rejected'}
                            </StatusPill>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                      <div className="col-span-2 min-w-0">
                        <p className="admin-mobile-stat-label">Email Address</p>
                        <p className="admin-mobile-stat-value break-all font-mono">
                          <ContactEmail email={driver.email} />
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Phone No.</p>
                        <p className="admin-mobile-stat-value break-all font-mono">
                          <ContactPhone phone={driver.phone} />
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">
                          National ID/Passport
                        </p>
                        <p className="admin-mobile-stat-value break-all font-mono">
                          {driver.nationalId || 'Not provided'}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">
                          Driver&apos;s License
                        </p>
                        <p className="admin-mobile-stat-value break-all font-mono">
                          {driver.licenseNumber}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Registered</p>
                        <p className="admin-mobile-stat-value font-mono">
                          {formatDateTime(driver.createdAt)}
                        </p>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <p className="admin-mobile-stat-label">
                          Registration origin
                        </p>
                        <p className="admin-mobile-stat-value break-all">
                          {formatRegistrationOrigin(driver)}
                        </p>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <p className="admin-mobile-stat-label">
                          Registration Fee
                        </p>
                        <div className="mt-1 flex items-center gap-2 flex-wrap">
                          <StatusPill
                            tone={
                              driver.registrationFeeStatus === 'paid'
                                ? 'success'
                                : 'warning'
                            }
                          >
                            {driver.registrationFeeStatus === 'paid'
                              ? 'Fee Paid'
                              : 'Fee Unpaid'}
                          </StatusPill>
                          {driver.registrationFeeAmountMwk != null && (
                            <span className="text-xs font-mono text-foreground">
                              {formatMK(driver.registrationFeeAmountMwk)}
                            </span>
                          )}
                          {driver.registrationFeePaidAt && (
                            <span className="text-xs font-mono text-muted-foreground">
                              {formatDateTime(driver.registrationFeePaidAt)}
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

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {renderDocumentPill(
                        "Driver's License",
                        driver.licenseUrl,
                      )}
                      {renderDocumentPill(
                        'Insurance Badge',
                        driver.insurancePictureUrl,
                      )}
                      {renderDocumentPill('COF Badge', driver.cofPictureUrl)}
                    </div>

                    {driver.approvalStatus !== 'pending_approval' && (
                      <DriverReviewMetadata driver={driver} />
                    )}

                    <div className="mt-2 flex flex-wrap items-center justify-end gap-y-1">
                      {canApproveDriverRequests ? (
                        <>
                          {renderAssignedPill(driver.id)}
                          <RowActionsMenu
                            items={[
                              ...buildDriverReviewActions(driver),
                              ...assignmentActions(
                                'driver_registration',
                                driver.id,
                                driver.approvalStatus === 'pending_approval',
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

                    {rejectingDriverId === driver.id &&
                      renderDriverRejectForm(driver)}
                  </div>
                ))}
                desktop={
                  <TableSurface>
                    <StandardTable
                      id="pending-driver-approvals"
                      sortMode="none"
                      className="min-w-[1150px]"
                    >
                      <StandardTableHead>
                        <tr>
                          {canApproveDriverRequests &&
                            reviewStatus === 'pending' && (
                              <StandardHeadCell className="w-12">
                                <span className="sr-only">Select</span>
                              </StandardHeadCell>
                            )}
                          <StandardHeadCell className="w-[230px] text-left">
                            Driver
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[220px] text-left">
                            Contact
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[150px] text-left">
                            ID and licence
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[120px] text-left">
                            Registered
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[150px] text-left">
                            Registration fee
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[150px] text-left">
                            Documents
                          </StandardHeadCell>
                          <StandardActionsHead />
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border">
                        {filteredDrivers.flatMap((driver) => {
                          const rows = [
                            <tr
                              key={driver.id}
                              className={`text-xs hover:bg-muted/40 ${selectedDriverIds.has(driver.id) ? 'bg-muted/40' : ''}`}
                            >
                              {canApproveDriverRequests &&
                                reviewStatus === 'pending' &&
                                selectCell(
                                  `Select ${driver.fullName}`,
                                  selectedDriverIds.has(driver.id),
                                  () => toggleDriverSelection(driver.id),
                                )}
                              <td className="px-4 py-2 align-top">
                                <div className="flex items-start gap-2">
                                  <Link
                                    to={`/drivers/${driver.id}`}
                                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-100"
                                    aria-label={`View ${driver.fullName}`}
                                  >
                                    {driver.profilePictureUrl ? (
                                      <img
                                        src={driver.profilePictureUrl}
                                        alt=""
                                        className="h-10 w-10 rounded-full object-cover"
                                      />
                                    ) : (
                                      <span className="text-xs font-medium text-primary-700">
                                        {getDriverInitials(driver.fullName)}
                                      </span>
                                    )}
                                  </Link>
                                  <div className="min-w-0">
                                    <Link
                                      to={`/drivers/${driver.id}`}
                                      className="font-medium text-foreground hover:text-primary-600"
                                    >
                                      {driver.fullName}
                                    </Link>
                                    {driver.approvalStatus !==
                                      'pending_approval' && (
                                      <div className="mt-1">
                                        <StatusPill
                                          status={driver.approvalStatus}
                                        >
                                          {driver.approvalStatus === 'approved'
                                            ? 'Approved'
                                            : 'Rejected'}
                                        </StatusPill>
                                      </div>
                                    )}
                                    <p className="mt-1 text-muted-foreground">
                                      {formatRegistrationOrigin(driver)}
                                    </p>
                                    {canApproveDriverRequests && (
                                      <div className="mt-1">
                                        {renderAssignedPill(driver.id)}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-2 align-top">
                                <p className="break-all font-mono text-foreground">
                                  <ContactEmail email={driver.email} />
                                </p>
                                <p className="mt-1 break-all font-mono text-foreground">
                                  <ContactPhone phone={driver.phone} />
                                </p>
                              </td>
                              <td className="px-4 py-2 align-top">
                                <p className="break-all font-mono text-foreground">
                                  {driver.nationalId || 'Not provided'}
                                </p>
                                <p className="mt-1 break-all font-mono text-foreground">
                                  {driver.licenseNumber}
                                </p>
                              </td>
                              <td className="px-4 py-2 align-top font-mono text-foreground">
                                {formatDateTime(driver.createdAt)}
                              </td>
                              <td className="px-4 py-2 align-top">
                                <div className="flex flex-wrap items-center gap-2">
                                  <StatusPill
                                    tone={
                                      driver.registrationFeeStatus === 'paid'
                                        ? 'success'
                                        : 'warning'
                                    }
                                  >
                                    {driver.registrationFeeStatus === 'paid'
                                      ? 'Fee Paid'
                                      : 'Fee Unpaid'}
                                  </StatusPill>
                                  {driver.registrationFeeAmountMwk != null && (
                                    <span className="font-mono text-foreground">
                                      {formatMK(
                                        driver.registrationFeeAmountMwk,
                                      )}
                                    </span>
                                  )}
                                </div>
                                {driver.registrationFeePaidAt && (
                                  <p className="mt-1 font-mono text-muted-foreground">
                                    {formatDateTime(
                                      driver.registrationFeePaidAt,
                                    )}
                                  </p>
                                )}
                                {driver.registrationFeeNotes && (
                                  <p className="mt-1 text-muted-foreground">
                                    {driver.registrationFeeNotes}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-2 align-top">
                                <div className="flex flex-col items-start gap-1">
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
                              </td>
                              <StandardActionsCell>
                                {canApproveDriverRequests ? (
                                  <div className="flex items-center justify-end">
                                    <RowActionsMenu
                                      ariaLabel={`Actions for ${driver.fullName}`}
                                      items={[
                                        ...buildDriverReviewActions(driver),
                                        ...assignmentActions(
                                          'driver_registration',
                                          driver.id,
                                          driver.approvalStatus ===
                                            'pending_approval',
                                        ),
                                      ]}
                                    />
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">
                                    Approval privilege required
                                  </span>
                                )}
                              </StandardActionsCell>
                            </tr>,
                          ];
                          if (driver.approvalStatus !== 'pending_approval') {
                            rows.push(
                              <tr
                                key={`${driver.id}-review`}
                                className="!border-t-0"
                              >
                                <td
                                  colSpan={
                                    canApproveDriverRequests &&
                                    reviewStatus === 'pending'
                                      ? 8
                                      : 7
                                  }
                                  className="px-4 pb-2 pt-0"
                                >
                                  <DriverReviewMetadata driver={driver} />
                                </td>
                              </tr>,
                            );
                          }
                          if (rejectingDriverId === driver.id) {
                            rows.push(
                              <tr key={`${driver.id}-reject`}>
                                <td
                                  colSpan={
                                    canApproveDriverRequests &&
                                    reviewStatus === 'pending'
                                      ? 8
                                      : 7
                                  }
                                  className="px-4 py-3"
                                >
                                  {renderDriverRejectForm(driver)}
                                </td>
                              </tr>,
                            );
                          }
                          return rows;
                        })}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                }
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
            <InlineNotice
              tone="error"
              className="mb-4"
            >
              {docError}
            </InlineNotice>
          )}

          {batchDocError && (
            <InlineNotice
              tone="error"
              className="mb-4"
            >
              {batchDocError}
            </InlineNotice>
          )}

          {batchDocSuccess && (
            <InlineNotice
              tone="success"
              className="mb-4"
              onDismiss={() => setBatchDocSuccess('')}
            >
              {batchDocSuccess}
            </InlineNotice>
          )}

          {/* Loading Overlay */}
          {docsLoading ? (
            <DataState kind="loading" />
          ) : filteredDocuments.length === 0 ? (
            <DataState
              kind="empty"
              icon={
                <EcorideSuccessIcon
                  sx={{ fontSize: 16 }}
                  className="text-[color:var(--status-success-fg)]"
                />
              }
              title="All caught up!"
              description="No pending compliance documents at this time."
            />
          ) : (
            <>
              {canApproveDocumentRequests && filteredDocuments.length > 0 && (
                <div className="mb-5 max-sm:mb-2 flex items-center gap-2">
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
                    Select all {filteredDocuments.length} documents
                  </label>
                  {selectedDocumentIds.size > 0 && (
                    <span className="text-xs text-blue-600 dark:text-blue-400">
                      {selectedDocumentIds.size} selected
                    </span>
                  )}
                </div>
              )}

              {canApproveDocumentRequests && selectedDocumentIds.size > 0 && (
                <div className="mb-5 max-sm:mb-3 relative left-0 right-0 z-30 border-y border-border py-2">
                  <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-foreground">
                      {selectedDocumentIds.size} document
                      {selectedDocumentIds.size !== 1 ? 's' : ''} selected
                    </span>
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <button
                        onClick={async () => {
                          if (
                            await dialog.confirm(
                              `Approve all ${selectedDocumentIds.size} selected documents?`,
                            )
                          ) {
                            batchApproveDocumentsMutation.mutate();
                          }
                        }}
                        disabled={batchApproveDocumentsMutation.isPending}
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
                        onClick={() => setShowBatchDocRejectModal(true)}
                        className="btn-danger text-xs"
                      >
                        Reject All
                      </button>
                    </div>
                    <button
                      onClick={() => setSelectedDocumentIds(new Set())}
                      className="ml-auto text-xs text-muted-foreground hover:text-foreground dark:hover:text-gray-200 text-right"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              <ResponsiveDataSurface
                id="table-pending-document-approvals"
                className="max-sm:!rounded-none max-sm:-mx-gutter max-sm:border-t max-sm:border-border max-sm:bg-transparent max-sm:px-gutter"
                mobileClassName="space-y-0"
                desktopClassName="space-y-0"
                mobile={filteredDocuments.map((doc) => {
                  const effectiveDocumentType = resolveDocumentType(doc);

                  return (
                    <div
                      key={doc.id}
                      className={`admin-mobile-data-card text-xs ${selectedDocumentIds.has(doc.id) ? 'border-l-4 border-blue-500 pl-2' : ''}`}
                    >
                      <div className="flex items-center gap-2">
                        {canApproveDocumentRequests && (
                          <label className="flex h-11 w-11 shrink-0 items-center">
                            <InputControl
                              type="checkbox"
                              className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                              checked={selectedDocumentIds.has(doc.id)}
                              onChange={() => toggleDocumentSelection(doc.id)}
                              aria-label={`Select document for ${doc.driverName}`}
                            />
                          </label>
                        )}
                        <StatusPill
                          tone={
                            effectiveDocumentType === 'cof' ? 'info' : 'success'
                          }
                        >
                          {effectiveDocumentType === 'cof'
                            ? 'Certificate of Fitness'
                            : 'Insurance'}
                        </StatusPill>
                      </div>

                      <div>
                        {renderDocumentViewLink(doc, effectiveDocumentType)}
                      </div>

                      <Link
                        to={`/drivers/${doc.driverId}`}
                        className="inline-flex min-h-11 items-center text-xs font-medium text-foreground [overflow-wrap:anywhere] hover:text-primary-600"
                      >
                        {doc.driverName}
                      </Link>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                        <div className="col-span-2 min-w-0">
                          <p className="admin-mobile-stat-label">Vehicle</p>
                          <p className="admin-mobile-stat-value font-mono">
                            {doc.vehicleMakeModel}
                            {doc.vehiclePlateNumber && (
                              <span> • {doc.vehiclePlateNumber}</span>
                            )}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="admin-mobile-stat-label">Submitted</p>
                          <p className="admin-mobile-stat-value font-mono">
                            {formatAdminDate(
                              doc.createdAt || new Date().toISOString(),
                            )}
                          </p>
                        </div>
                        {(doc.cofExpiryDate || doc.insuranceExpiryDate) && (
                          <div className="min-w-0">
                            <p className="admin-mobile-stat-label">Expires</p>
                            <p className="admin-mobile-stat-value font-mono">
                              {formatAdminDate(
                                (doc.cofExpiryDate ||
                                  doc.insuranceExpiryDate) as string,
                                { mode: 'date' },
                              )}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-end gap-y-1">
                        {canApproveDocumentRequests ? (
                          <>
                            {renderAssignedPill(doc.id)}
                            <RowActionsMenu items={buildDocumentActions(doc)} />
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Approval privilege required
                          </span>
                        )}
                      </div>

                      {canApproveDocumentRequests &&
                        rejectingDocId === doc.id &&
                        renderDocumentRejectForm(doc.id)}
                    </div>
                  );
                })}
                desktop={
                  <TableSurface>
                    <StandardTable
                      id="pending-document-approvals"
                      sortMode="none"
                      className="min-w-[1000px]"
                    >
                      <StandardTableHead>
                        <tr>
                          {canApproveDocumentRequests && (
                            <StandardHeadCell className="w-12">
                              <span className="sr-only">Select</span>
                            </StandardHeadCell>
                          )}
                          <StandardHeadCell className="w-[180px] text-left">
                            Document
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[200px] text-left">
                            Driver
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[200px] text-left">
                            Vehicle
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[180px] text-left">
                            File
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[150px] text-left">
                            Submitted
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[110px] text-left">
                            Expires
                          </StandardHeadCell>
                          <StandardActionsHead />
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border">
                        {filteredDocuments.flatMap((doc) => {
                          const effectiveDocumentType =
                            resolveDocumentType(doc);
                          const rows = [
                            <tr
                              key={doc.id}
                              className={`text-xs hover:bg-muted/40 ${selectedDocumentIds.has(doc.id) ? 'bg-muted/40' : ''}`}
                            >
                              {canApproveDocumentRequests &&
                                selectCell(
                                  `Select document for ${doc.driverName}`,
                                  selectedDocumentIds.has(doc.id),
                                  () => toggleDocumentSelection(doc.id),
                                )}
                              <td className="px-4 py-2 align-top">
                                <StatusPill
                                  tone={
                                    effectiveDocumentType === 'cof'
                                      ? 'info'
                                      : 'success'
                                  }
                                >
                                  {effectiveDocumentType === 'cof'
                                    ? 'Certificate of Fitness'
                                    : 'Insurance'}
                                </StatusPill>
                              </td>
                              <td className="px-4 py-2 align-top">
                                <Link
                                  to={`/drivers/${doc.driverId}`}
                                  className="font-medium text-foreground hover:text-primary-600"
                                >
                                  {doc.driverName}
                                </Link>
                                {canApproveDocumentRequests && (
                                  <div className="mt-1">
                                    {renderAssignedPill(doc.id)}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-2 align-top font-mono text-foreground">
                                {doc.vehicleMakeModel}
                                {doc.vehiclePlateNumber && (
                                  <span> • {doc.vehiclePlateNumber}</span>
                                )}
                              </td>
                              <td className="px-4 py-2 align-top">
                                {renderDocumentViewLink(
                                  doc,
                                  effectiveDocumentType,
                                )}
                              </td>
                              <td className="px-4 py-2 align-top font-mono text-foreground">
                                {formatAdminDate(
                                  doc.createdAt || new Date().toISOString(),
                                )}
                              </td>
                              <td className="px-4 py-2 align-top font-mono text-foreground">
                                {doc.cofExpiryDate || doc.insuranceExpiryDate
                                  ? formatAdminDate(
                                      (doc.cofExpiryDate ||
                                        doc.insuranceExpiryDate) as string,
                                      { mode: 'date' },
                                    )
                                  : '—'}
                              </td>
                              <StandardActionsCell>
                                {canApproveDocumentRequests ? (
                                  <div className="flex items-center justify-end">
                                    <RowActionsMenu
                                      ariaLabel={`Actions for document of ${doc.driverName}`}
                                      items={buildDocumentActions(doc)}
                                    />
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">
                                    Approval privilege required
                                  </span>
                                )}
                              </StandardActionsCell>
                            </tr>,
                          ];
                          if (
                            canApproveDocumentRequests &&
                            rejectingDocId === doc.id
                          ) {
                            rows.push(
                              <tr key={`${doc.id}-reject`}>
                                <td
                                  colSpan={8}
                                  className="px-4 py-3"
                                >
                                  {renderDocumentRejectForm(doc.id)}
                                </td>
                              </tr>,
                            );
                          }
                          return rows;
                        })}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                }
              />
            </>
          )}
        </div>
      )}

      {activeTab === 'corporate' && (
        <div>
          {corporateError && (
            <InlineNotice
              tone="error"
              className="mb-4"
            >
              {corporateError}
            </InlineNotice>
          )}

          {batchCorporateError && (
            <InlineNotice
              tone="error"
              className="mb-4"
            >
              {batchCorporateError}
            </InlineNotice>
          )}

          {batchCorporateSuccess && (
            <InlineNotice
              tone="success"
              className="mb-4"
              onDismiss={() => setBatchCorporateSuccess('')}
            >
              {batchCorporateSuccess}
            </InlineNotice>
          )}

          {isCorporateLoading ? (
            <DataState kind="loading" />
          ) : filteredCorporateRequests.length === 0 ? (
            <DataState
              kind="empty"
              icon={
                <EcorideSuccessIcon
                  sx={{ fontSize: 16 }}
                  className="text-[color:var(--status-success-fg)]"
                />
              }
              title={
                reviewStatus === 'pending'
                  ? 'All caught up!'
                  : 'No reviewed requests'
              }
              description={
                reviewStatus === 'pending'
                  ? 'No pending corporate driver enrolment requests at this time'
                  : 'No reviewed corporate driver enrolment requests found.'
              }
            />
          ) : (
            <>
              {canReviewCorporate &&
                reviewStatus === 'pending' &&
                filteredCorporateRequests.length > 0 && (
                  <div className="mb-5 max-sm:mb-2 flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <InputControl
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                        checked={
                          filteredCorporateRequests.length > 0 &&
                          filteredCorporateRequests.every((request) =>
                            selectedCorporateIds.has(request.id),
                          )
                        }
                        onChange={toggleSelectAllCorporate}
                      />
                      Select all {filteredCorporateRequests.length} requests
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
                  <div className="mb-5 max-sm:mb-3 relative left-0 right-0 z-30 border-y border-border py-2">
                    <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {selectedCorporateIds.size} request
                        {selectedCorporateIds.size !== 1 ? 's' : ''} selected
                      </span>
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <button
                          onClick={async () => {
                            if (
                              await dialog.confirm(
                                `Approve all ${selectedCorporateIds.size} selected corporate enrolment requests?`,
                              )
                            ) {
                              batchApproveCorporateMutation.mutate();
                            }
                          }}
                          disabled={batchApproveCorporateMutation.isPending}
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
                          onClick={() => setShowBatchCorporateRejectModal(true)}
                          className="btn-danger text-xs"
                        >
                          Reject All
                        </button>
                      </div>
                      <button
                        onClick={() => setSelectedCorporateIds(new Set())}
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
                className="max-sm:!rounded-none max-sm:-mx-gutter max-sm:border-t max-sm:border-border max-sm:bg-transparent max-sm:px-gutter"
                mobileClassName="space-y-0"
                desktopClassName="space-y-0"
                mobile={filteredCorporateRequests.map(
                  (request: CorporateDriverRequest) => (
                    <div
                      key={request.id}
                      className={`admin-mobile-data-card text-xs ${selectedCorporateIds.has(request.id) ? 'border-l-4 border-blue-500 pl-2' : ''}`}
                    >
                      {canReviewCorporate && reviewStatus === 'pending' && (
                        <label className="flex h-11 items-center">
                          <InputControl
                            type="checkbox"
                            className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                            checked={selectedCorporateIds.has(request.id)}
                            onChange={() =>
                              toggleCorporateSelection(request.id)
                            }
                            aria-label={`Select corporate request for ${request.driverName}`}
                          />
                        </label>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone="info">
                          Corporate Driver Enrolment Request
                        </StatusPill>
                        <StatusPill status={request.status} />
                      </div>

                      <div className="mt-2">
                        <Link
                          to={`/drivers/${request.driverId}`}
                          className="inline-flex min-h-11 items-center text-xs font-medium text-foreground [overflow-wrap:anywhere] hover:text-primary-600"
                        >
                          {request.driverName}
                        </Link>
                        <div className="grid gap-2">
                          {request.driverEmail ? (
                            <div>
                              <p className="admin-mobile-stat-label">
                                Email Address
                              </p>
                              <p className="admin-mobile-stat-value break-all">
                                <ContactEmail email={request.driverEmail} />
                              </p>
                            </div>
                          ) : null}
                          {request.driverPhone ? (
                            <div>
                              <p className="admin-mobile-stat-label">
                                Phone No.
                              </p>
                              <p className="admin-mobile-stat-value break-all">
                                <ContactPhone phone={request.driverPhone} />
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
                                {formatDateTime(request.createdAt)}
                              </p>
                            </div>
                            <div>
                              <p className="admin-mobile-stat-label">Terms</p>
                              <p className="admin-mobile-stat-value font-medium">
                                {request.termsAccepted ? 'Accepted' : 'Missing'}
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
                        <div className="mt-3 text-xs text-foreground">
                          <span className="font-medium text-foreground">
                            Driver note:
                          </span>{' '}
                          {request.notes}
                        </div>
                      )}

                      {request.status !== 'pending' && (
                        <div className="mt-3 text-xs text-foreground">
                          <span className="font-medium text-foreground">
                            Reviewed:
                          </span>{' '}
                          {formatDateTime(
                            request.reviewedAt || request.updatedAt,
                          )}
                          {request.reviewedByName &&
                            ` by ${request.reviewedByName}`}
                          {request.rejectionReason && (
                            <InlineNotice
                              tone="error"
                              role="status"
                              className="mt-1"
                            >
                              <span className="font-medium">Reason:</span>{' '}
                              {request.rejectionReason}
                            </InlineNotice>
                          )}
                        </div>
                      )}

                      <div className="mt-2 flex flex-wrap items-center justify-end gap-y-1">
                        {canReviewCorporate ? (
                          <>
                            {renderAssignedPill(request.id)}
                            <RowActionsMenu
                              items={buildCorporateReviewActions(request)}
                            />
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Admin approval required
                          </span>
                        )}
                      </div>

                      {rejectingCorporateId === request.id &&
                        renderCorporateRejectForm(request)}
                    </div>
                  ),
                )}
                desktop={
                  <TableSurface>
                    <StandardTable
                      id="pending-corporate-approvals"
                      sortMode="none"
                      className="min-w-[1100px]"
                    >
                      <StandardTableHead>
                        <tr>
                          {canReviewCorporate && reviewStatus === 'pending' && (
                            <StandardHeadCell className="w-12">
                              <span className="sr-only">Select</span>
                            </StandardHeadCell>
                          )}
                          <StandardHeadCell className="w-[170px] text-left">
                            Driver
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[210px] text-left">
                            Contact
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[120px] text-left">
                            Driver&apos;s license
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[130px] text-left">
                            Submitted
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[90px] text-left">
                            Terms
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[90px] text-left">
                            Current flag
                          </StandardHeadCell>
                          <StandardHeadCell className="text-left">
                            Notes and review
                          </StandardHeadCell>
                          <StandardActionsHead />
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border">
                        {filteredCorporateRequests.flatMap(
                          (request: CorporateDriverRequest) => {
                            const rows = [
                              <tr
                                key={request.id}
                                className={`text-xs hover:bg-muted/40 ${selectedCorporateIds.has(request.id) ? 'bg-muted/40' : ''}`}
                              >
                                {canReviewCorporate &&
                                  reviewStatus === 'pending' &&
                                  selectCell(
                                    `Select corporate request for ${request.driverName}`,
                                    selectedCorporateIds.has(request.id),
                                    () => toggleCorporateSelection(request.id),
                                  )}
                                <td className="px-4 py-2 align-top">
                                  <Link
                                    to={`/drivers/${request.driverId}`}
                                    className="font-medium text-foreground hover:text-primary-600"
                                  >
                                    {request.driverName}
                                  </Link>
                                  <div className="mt-1">
                                    <StatusPill status={request.status} />
                                  </div>
                                  {canReviewCorporate && (
                                    <div className="mt-1">
                                      {renderAssignedPill(request.id)}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-2 align-top">
                                  <p className="break-all font-mono text-foreground">
                                    <ContactPhone phone={request.driverPhone} fallbackText="—" />
                                  </p>
                                  <p className="mt-1 break-all font-mono text-foreground">
                                    <ContactEmail email={request.driverEmail} fallbackText="—" />
                                  </p>
                                </td>
                                <td className="px-4 py-2 align-top break-all font-mono text-foreground">
                                  {request.licenseNumber}
                                </td>
                                <td className="px-4 py-2 align-top font-mono text-foreground">
                                  {formatDateTime(request.createdAt)}
                                </td>
                                <td className="px-4 py-2 align-top text-foreground">
                                  {request.termsAccepted
                                    ? 'Accepted'
                                    : 'Missing'}
                                </td>
                                <td className="px-4 py-2 align-top text-foreground">
                                  {request.isCorporateDriver
                                    ? 'Enabled'
                                    : 'Disabled'}
                                </td>
                                <td className="px-4 py-2 align-top text-foreground">
                                  {request.notes && (
                                    <p>
                                      <span className="font-medium">
                                        Driver note:
                                      </span>{' '}
                                      {request.notes}
                                    </p>
                                  )}
                                  {request.status !== 'pending' && (
                                    <div
                                      className={request.notes ? 'mt-2' : ''}
                                    >
                                      <span className="font-medium">
                                        Reviewed:
                                      </span>{' '}
                                      {formatDateTime(
                                        request.reviewedAt || request.updatedAt,
                                      )}
                                      {request.reviewedByName &&
                                        ` by ${request.reviewedByName}`}
                                      {request.rejectionReason && (
                                        <InlineNotice
                                          tone="error"
                                          role="status"
                                          className="mt-1"
                                        >
                                          <span className="font-medium">
                                            Reason:
                                          </span>{' '}
                                          {request.rejectionReason}
                                        </InlineNotice>
                                      )}
                                    </div>
                                  )}
                                  {!request.notes &&
                                    request.status === 'pending' &&
                                    '—'}
                                </td>
                                <StandardActionsCell>
                                  {canReviewCorporate ? (
                                    <div className="flex items-center justify-end">
                                      <RowActionsMenu
                                        ariaLabel={`Actions for ${request.driverName}`}
                                        items={buildCorporateReviewActions(
                                          request,
                                        )}
                                      />
                                    </div>
                                  ) : (
                                    <span className="text-muted-foreground">
                                      Admin approval required
                                    </span>
                                  )}
                                </StandardActionsCell>
                              </tr>,
                            ];
                            if (rejectingCorporateId === request.id) {
                              rows.push(
                                <tr key={`${request.id}-reject`}>
                                  <td
                                    colSpan={
                                      canReviewCorporate &&
                                      reviewStatus === 'pending'
                                        ? 9
                                        : 8
                                    }
                                    className="px-4 py-3"
                                  >
                                    {renderCorporateRejectForm(request)}
                                  </td>
                                </tr>,
                              );
                            }
                            return rows;
                          },
                        )}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                }
              />
            </>
          )}
        </div>
      )}

      {activeTab === 'vehicles' && (
        <div className="mb-4">
          {batchVehicleError && (
            <InlineNotice
              tone="error"
              className="mb-4"
            >
              {batchVehicleError}
            </InlineNotice>
          )}

          {batchVehicleSuccess && (
            <InlineNotice
              tone="success"
              className="mb-4"
              onDismiss={() => setBatchVehicleSuccess('')}
            >
              {batchVehicleSuccess}
            </InlineNotice>
          )}

          {vehiclesLoading ? (
            <DataState kind="loading" />
          ) : filteredVehicleRequests.length === 0 ? (
            <DataState
              kind="empty"
              icon={
                <EcorideSuccessIcon
                  sx={{ fontSize: 16 }}
                  className="text-[color:var(--status-success-fg)]"
                />
              }
              title={
                reviewStatus === 'pending'
                  ? 'All caught up!'
                  : 'No reviewed requests'
              }
              description={
                reviewStatus === 'pending'
                  ? 'No pending vehicle requests at this time.'
                  : 'No reviewed vehicle requests found.'
              }
            />
          ) : (
            <>
              {/* Select-all bar */}
              {canApproveVehicleRequests &&
                reviewStatus === 'pending' &&
                filteredVehicleRequests.length > 0 && (
                  <div className="mb-5 max-sm:mb-2 flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <InputControl
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                        checked={
                          filteredVehicleRequests.length > 0 &&
                          filteredVehicleRequests.every((request) =>
                            selectedVehicleRequestIds.has(request.id),
                          )
                        }
                        onChange={toggleAllSelectableVehicleRequests}
                      />
                      Select all {filteredVehicleRequests.length} requests
                    </label>
                    {selectedVehicleRequestIds.size > 0 && (
                      <span className="text-xs text-blue-600 dark:text-blue-400">
                        {selectedVehicleRequestIds.size} selected
                      </span>
                    )}
                  </div>
                )}

              {/* Batch actions bar */}
              {canApproveVehicleRequests &&
                reviewStatus === 'pending' &&
                selectedVehicleRequestIds.size > 0 && (
                  <div className="mb-2 relative left-0 right-0 z-30 border-y border-border py-2">
                    <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-foreground">
                        {selectedVehicleRequestIds.size} request
                        {selectedVehicleRequestIds.size !== 1 ? 's' : ''}{' '}
                        selected
                      </span>
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <button
                          onClick={handleBatchApproveVehicle}
                          disabled={batchReviewVehicleMutation.isPending}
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
                            setShowBatchVehicleRejectModal(true);
                          }}
                          disabled={batchReviewVehicleMutation.isPending}
                          className="btn-danger text-xs"
                        >
                          Reject Selected
                        </button>
                      </div>
                      <button
                        onClick={() => setSelectedVehicleRequestIds(new Set())}
                        className="ml-auto text-xs text-muted-foreground hover:text-foreground dark:hover:text-gray-200 text-right"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

              <div className="grid grid-cols-2 max-sm:grid-cols-1 -mx-gutter mt-2 border-t border-border">
                {filteredVehicleRequests.map((request) => (
                  <div
                    key={request.id}
                    className="bg-card border-r border-b p-5 max-sm:border-r-0 max-sm:p-4 border-border hover:bg-muted/40 transition-all"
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
                                toggleVehicleRequestSelection(request.id)
                              }
                              className="h-4 w-4 shrink-0 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                              aria-label={`Select vehicle request from ${request.driverName || 'driver'}`}
                            />
                          )}

                        <div className="flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Request Type Badge */}
                            <StatusPill
                              tone={
                                request.requestType === 'add'
                                  ? 'info'
                                  : request.requestType === 'update'
                                    ? 'brand'
                                    : 'neutral'
                              }
                            >
                              {request.requestType === 'add'
                                ? 'Add Vehicle'
                                : request.requestType === 'update'
                                  ? 'Update Vehicle'
                                  : request.requestType === 'remove'
                                    ? 'Remove Vehicle'
                                    : request.requestType}
                            </StatusPill>

                            {/* Status Badge */}
                            <StatusPill status={request.status} />

                            {request.isFleetVehicle && (
                              <StatusPill tone="info">Fleet Vehicle</StatusPill>
                            )}
                            {request.isDriverActive !== undefined && (
                              <StatusPill
                                tone={
                                  request.isDriverActive ? 'success' : 'danger'
                                }
                              >
                                {request.isDriverActive
                                  ? 'Active Driver'
                                  : 'Inactive Driver'}
                              </StatusPill>
                            )}
                          </div>

                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setContextDriverId(request.driverId)
                              }
                              className="text-left text-sm max-sm:text-xs max-sm:min-h-11 font-medium text-foreground underline decoration-transparent transition hover:text-red-500"
                            >
                              {request.driverName || 'Unknown Driver'}
                            </button>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Submitted {formatDateTime(request.createdAt)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            <LicensePlateDisplay
                              compact
                              licensePlate={request.licensePlate}
                              licensePlateColor={request.licensePlateColor}
                            />
                            <div className="min-w-0 break-words">
                              <div className="font-medium">
                                {[request.year, request.make, request.model].filter(Boolean).join(' ')}
                              </div>
                              <p className="text-muted-foreground mt-1">
                                {[request.color, request.capacity != null && `${request.capacity} passengers`].filter(Boolean).join(' · ')}
                              </p>
                            </div>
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
                              <InlineNotice
                                tone="error"
                                role="status"
                              >
                                <strong>Rejection reason:</strong>{' '}
                                {request.rejectionReason}
                              </InlineNotice>
                            )}

                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedVehicleRequestId((curr) =>
                                  curr === request.id ? null : request.id,
                                )
                              }
                              className="btn-secondary"
                            >
                              {expandedVehicleRequestId === request.id
                                ? 'Hide details'
                                : 'View details'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/drivers/${request.driverId}`)
                              }
                              className="btn-secondary"
                            >
                              Open Driver Record
                            </button>
                          </div>

                          {expandedVehicleRequestId === request.id && (
                            <div className="space-y-3 pt-2">
                              {(request.make ||
                                request.vehicleCode ||
                                request.licensePlate) && (
                                <div className="py-2">
                                  <p className="text-xs font-medium text-foreground mb-1">
                                    Vehicle Details
                                  </p>
                                  <div className="grid grid-cols-2 gap-1 text-xs text-foreground">
                                    {request.vehicleCode && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Code:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {request.vehicleCode}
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
                                          License plate:
                                        </span>{' '}
                                        <LicensePlateDisplay
                                          compact
                                          licensePlate={request.licensePlate}
                                          licensePlateColor={request.licensePlateColor}
                                        />
                                      </div>
                                    )}
                                    {request.vehicleType && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Type:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {request.vehicleType}
                                        </span>
                                      </div>
                                    )}
                                    {request.capacity && (
                                      <div>
                                        <span className="text-muted-foreground">
                                          Capacity:
                                        </span>{' '}
                                        <span className="font-medium text-foreground">
                                          {request.capacity} passengers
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
                                  <div className="py-2">
                                    <p className="text-xs font-medium text-foreground mb-1">
                                      Certificate of Fitness
                                    </p>
                                    {request.cofNumber ||
                                    request.cofExpiryDate ? (
                                      <div className="text-xs text-muted-foreground space-y-1 mb-2">
                                        {request.cofNumber && (
                                          <p>
                                            Number:{' '}
                                            <span className="font-medium text-foreground">
                                              {request.cofNumber}
                                            </span>
                                          </p>
                                        )}
                                        {request.cofExpiryDate && (
                                          <p>
                                            Expires:{' '}
                                            <span
                                              className={`font-medium ${new Date(request.cofExpiryDate) < new Date() ? 'text-[color:var(--status-danger-fg)]' : 'text-foreground'}`}
                                            >
                                              {formatAdminDate(
                                                request.cofExpiryDate,
                                                { mode: 'date' },
                                              )}
                                            </span>
                                          </p>
                                        )}
                                      </div>
                                    ) : null}
                                    <DocImagePreview
                                      src={request.cofPictureUrl}
                                      alt="Certificate of Fitness"
                                    />
                                    {request.cofPictureUrl && (
                                      <a
                                        href={request.cofPictureUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-1 inline-block text-xs text-primary-600 underline hover:text-primary-700"
                                      >
                                        View full document
                                      </a>
                                    )}
                                  </div>

                                  {/* Insurance */}
                                  <div className="py-2">
                                    <p className="text-xs font-medium text-foreground mb-1">
                                      Insurance Badge{' '}
                                      {request.insuranceProvider && (
                                        <span>
                                          Provider:{' '}
                                          <span className="font-medium">
                                            {request.insuranceProvider}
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
                                              {request.insuranceNumber}
                                            </span>
                                          </p>
                                        )}
                                        {request.insuranceDocumentExpiryDate && (
                                          <p>
                                            Expires:{' '}
                                            <span
                                              className={`font-medium ${new Date(request.insuranceDocumentExpiryDate) < new Date() ? 'text-[color:var(--status-danger-fg)]' : 'text-foreground'}`}
                                            >
                                              {formatAdminDate(
                                                request.insuranceDocumentExpiryDate,
                                                { mode: 'date' },
                                              )}
                                            </span>
                                          </p>
                                        )}
                                      </div>
                                    ) : null}
                                    <DocImagePreview
                                      src={request.insurancePictureUrl}
                                      alt="Insurance Badge"
                                    />
                                    {request.insurancePictureUrl && (
                                      <a
                                        href={request.insurancePictureUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-1 inline-block text-xs text-primary-600 underline hover:text-primary-700"
                                      >
                                        View full document
                                      </a>
                                    )}
                                  </div>
                                </div>
                              )}

                              {request.reviewedAt && (
                                <div className="py-2 text-xs text-muted-foreground">
                                  Reviewed {formatDateTime(request.reviewedAt)}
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
                                          handleApproveVehicle(request),
                                      },
                                      {
                                        label: 'Reject',
                                        tone: 'danger' as const,
                                        disabled:
                                          rejectVehicleMutation.isPending,
                                        onSelect: () =>
                                          openVehicleRejectModal(request),
                                      },
                                    ]
                                  : []),
                                {
                                  label: 'Schedule Inspection',
                                  onSelect: () =>
                                    setInspectionTarget({
                                      driverId: request.driverId,
                                      driverName: request.driverName,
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
                                label: 'Schedule Inspection',
                                onSelect: () =>
                                  setInspectionTarget({
                                    driverId: request.driverId,
                                    driverName: request.driverName,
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
            if (target.itemIds.length > 1) clearSelectionForKind(target.kind);
            const noun = approvalKindNoun(target.kind, result.assignedCount);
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
          closeDisabled={batchRejectMutation.isPending}
          onClose={() => {
            setShowBatchRejectModal(false);
            setBatchRejectReason('');
            setBatchRejectionCorrectionCode('support');
            setBatchError('');
          }}
          size="md"
        >
          <div className="w-full space-y-4 border border-border bg-card p-4 text-card-foreground min-h-full max-sm:border-0">
            <h3
              id={panelTitleId + '-1'}
              className="mb-2 text-base font-medium text-foreground"
            >
              Reject {selectedDriverIds.size} Driver
              {selectedDriverIds.size !== 1 ? 's' : ''}
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              This rejection reason will be sent to all selected drivers.
            </p>
            <label className={`${FORM_LABEL_CLASS} mb-1`}>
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
            <p className="mb-3 text-xs text-muted-foreground">
              {needsRefundAfterRejection(selectedDriverIds, driversList) &&
                'Afterwards, open the Criticality Centre and refund each paid fee that has not gone back yet. '}
              Ledger-deferred fees remain owing and are not refunded.
            </p>
            <TextAreaControl
              value={batchRejectReason}
              onChange={(e) => setBatchRejectReason(e.target.value)}
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason…"
            />
            {batchError && (
              <InlineNotice
                tone="error"
                className="mb-2"
              >
                {batchError}
              </InlineNotice>
            )}
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                disabled={batchRejectMutation.isPending}
                onClick={() => {
                  setShowBatchRejectModal(false);
                  setBatchRejectReason('');
                  setBatchRejectionCorrectionCode('support');
                  setBatchError('');
                }}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => batchRejectMutation.mutate()}
                disabled={
                  batchRejectMutation.isPending || !batchRejectReason.trim()
                }
                className="btn-danger text-xs"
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
          closeDisabled={batchRejectDocumentsMutation.isPending}
          onClose={() => {
            setShowBatchDocRejectModal(false);
            setBatchDocRejectReason('');
            setBatchDocError('');
          }}
          size="sm"
        >
          <div className="w-full border border-border bg-card p-4 min-h-full max-sm:border-0">
            <h3
              id={panelTitleId + '-2'}
              className="mb-2 text-base font-medium text-foreground"
            >
              Reject {selectedDocumentIds.size} Document
              {selectedDocumentIds.size !== 1 ? 's' : ''}
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              This rejection reason will be sent to all selected documents.
            </p>
            <TextAreaControl
              value={batchDocRejectReason}
              onChange={(e) => setBatchDocRejectReason(e.target.value)}
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason..."
            />
            {batchDocError && (
              <InlineNotice
                tone="error"
                className="mb-2"
              >
                {batchDocError}
              </InlineNotice>
            )}
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                disabled={batchRejectDocumentsMutation.isPending}
                onClick={() => {
                  setShowBatchDocRejectModal(false);
                  setBatchDocRejectReason('');
                  setBatchDocError('');
                }}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => batchRejectDocumentsMutation.mutate()}
                disabled={
                  batchRejectDocumentsMutation.isPending ||
                  !batchDocRejectReason.trim()
                }
                className="btn-danger text-xs"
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
          closeDisabled={batchRejectCorporateMutation.isPending}
          onClose={() => {
            setShowBatchCorporateRejectModal(false);
            setBatchCorporateRejectReason('');
            setBatchCorporateError('');
          }}
          size="sm"
        >
          <div className="w-full border border-border bg-card p-4 min-h-full max-sm:border-0">
            <h3
              id={panelTitleId + '-3'}
              className="mb-2 text-base font-medium text-foreground"
            >
              Reject {selectedCorporateIds.size} Request
              {selectedCorporateIds.size !== 1 ? 's' : ''}
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              This rejection reason will be sent to all selected corporate
              requests.
            </p>
            <TextAreaControl
              value={batchCorporateRejectReason}
              onChange={(e) => setBatchCorporateRejectReason(e.target.value)}
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason..."
            />
            {batchCorporateError && (
              <InlineNotice
                tone="error"
                className="mb-2"
              >
                {batchCorporateError}
              </InlineNotice>
            )}
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                disabled={batchRejectCorporateMutation.isPending}
                onClick={() => {
                  setShowBatchCorporateRejectModal(false);
                  setBatchCorporateRejectReason('');
                  setBatchCorporateError('');
                }}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => batchRejectCorporateMutation.mutate()}
                disabled={
                  batchRejectCorporateMutation.isPending ||
                  !batchCorporateRejectReason.trim()
                }
                className="btn-danger text-xs"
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
          closeDisabled={batchReviewVehicleMutation.isPending}
          onClose={() => {
            setShowBatchVehicleRejectModal(false);
            setBatchVehicleRejectionReason('');
            setBatchVehicleError('');
          }}
          size="sm"
        >
          <div className="w-full border border-border bg-card p-4 min-h-full max-sm:border-0">
            <h3
              id={panelTitleId + '-4'}
              className="mb-2 text-base font-medium text-foreground"
            >
              Reject Selected Vehicle Requests
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              This reason will be sent by SMS to each selected driver.
            </p>
            <TextAreaControl
              value={batchVehicleRejectionReason}
              onChange={(e) => setBatchVehicleRejectionReason(e.target.value)}
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason…"
            />
            {batchVehicleError && (
              <InlineNotice
                tone="error"
                className="mb-2"
              >
                {batchVehicleError}
              </InlineNotice>
            )}
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                disabled={batchReviewVehicleMutation.isPending}
                onClick={() => {
                  setShowBatchVehicleRejectModal(false);
                  setBatchVehicleRejectionReason('');
                  setBatchVehicleError('');
                }}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleBatchRejectVehicle}
                disabled={
                  batchReviewVehicleMutation.isPending ||
                  !batchVehicleRejectionReason.trim()
                }
                className="btn-danger text-xs"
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
          closeDisabled={rejectVehicleMutation.isPending}
          onClose={() => {
            setShowVehicleRejectModal(false);
            setVehicleRejectionReason('');
            setSelectedVehicleRequest(null);
          }}
          size="sm"
        >
          <div className="w-full border border-border bg-card p-4 min-h-full max-sm:border-0">
            <h3
              id={panelTitleId + '-5'}
              className="mb-2 text-base font-medium text-foreground"
            >
              Reject Vehicle Request
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              Please provide a reason for rejecting this{' '}
              {selectedVehicleRequest.requestType} request.
            </p>
            <TextAreaControl
              value={vehicleRejectionReason}
              onChange={(e) => setVehicleRejectionReason(e.target.value)}
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason…"
            />
            {rejectVehicleMutation.isError ? (
              <InlineNotice
                tone="error"
                className="mb-3"
              >
                {getActionError(
                  rejectVehicleMutation.error,
                  'The vehicle request could not be rejected. Try again.',
                )}
              </InlineNotice>
            ) : null}
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                disabled={rejectVehicleMutation.isPending}
                onClick={() => {
                  setShowVehicleRejectModal(false);
                  setVehicleRejectionReason('');
                  setSelectedVehicleRequest(null);
                }}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleRejectVehicle}
                disabled={
                  rejectVehicleMutation.isPending ||
                  !vehicleRejectionReason.trim()
                }
                className="btn-danger text-xs"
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

      {contextDriverId && typeof document !== 'undefined' && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-6'}
          onClose={() => setContextDriverId(null)}
          size="lg"
        >
          <div
            className="w-full overflow-y-auto bg-card p-5 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="min-w-0 max-sm:flex-1 max-sm:[overflow-wrap:anywhere]">
                <PageHeader
                  title={
                    <span id={panelTitleId + '-6'}>
                      <DriverPanelTitle
                        driver={contextDriver}
                        requestedDriverId={contextDriverId}
                      />
                    </span>
                  }
                  subtitle={
                    contextDriver && (
                      <p className="">
                        <ContactEmail email={contextDriver.email} /> •{' '}
                        <ContactPhone phone={contextDriver.phone} fallbackText="No phone" />
                      </p>
                    )
                  }
                />
              </div>
              <button
                type="button"
                onClick={() => setContextDriverId(null)}
                className="btn-secondary shrink-0"
              >
                Close
              </button>
            </div>

            {contextDriverLoading && (
              <DataState
                kind="loading"
                label="Loading driver context..."
              />
            )}

            {contextDriverError && (
              <InlineNotice tone="error">
                Failed to load driver context.{' '}
                {getUserFacingError(contextDriverError, 'Try again.')}
              </InlineNotice>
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
                    value={formatMK(contextDriver.totalEarnings)}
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
                  <h4 className="mb-2 text-xs font-medium text-foreground">
                    Owned/Driven Cars
                  </h4>
                  {contextDriver.vehicles.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No registered vehicles found for this driver.
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {contextDriver.vehicles.map((vehicle) => {
                        const rideCount = getVehicleRideCount(vehicle);
                        return (
                          <div
                            key={vehicle.id}
                            className="py-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-medium text-foreground">
                                {vehicle.year} {vehicle.make} {vehicle.model} •{' '}
                                {vehicle.licensePlate}
                              </p>
                              <StatusPill
                                tone={vehicle.isActive ? 'success' : 'neutral'}
                              >
                                {vehicle.isActive ? 'Active' : 'Inactive'}
                              </StatusPill>
                            </div>
                            <p className="mt-1 text-xs text-foreground">
                              Type: {vehicle.vehicleType} • Capacity:{' '}
                              {vehicle.capacity}
                              {rideCount !== null
                                ? ` • Rides on this car: ${rideCount}`
                                : ' • Rides on this car: unavailable in current API payload'}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-lg">
                  <h4 className="mb-2 text-xs font-medium text-foreground">
                    Vehicle Request History
                  </h4>
                  {driverContextVehicleRequests.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No vehicle requests found for this driver.
                    </p>
                  ) : (
                    <div className="divide-y divide-border">
                      {driverContextVehicleRequests.slice(0, 8).map((req) => (
                        <div
                          key={req.id}
                          className="py-3"
                        >
                          <p className="text-xs font-medium text-foreground">
                            {req.requestType.toUpperCase()} request • Plate:{' '}
                            {req.licensePlate || 'N/A'} • Status:{' '}
                            <StatusPill status={req.status} />
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Submitted {formatDateTime(req.createdAt)}
                            {req.reviewedAt &&
                              ` • Reviewed ${formatDateTime(req.reviewedAt)}`}
                          </p>
                          {req.rejectionReason && (
                            <InlineNotice
                              tone="error"
                              role="status"
                              className="mt-1"
                            >
                              Rejection reason: {req.rejectionReason}
                            </InlineNotice>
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
              .filter((driver) => selectedDriverIds.has(driver.id))
              .map((driver) => driver.fullName)}
            onClose={() => setShowSchedulingPanel(false)}
            onScheduled={() => setShowSchedulingPanel(false)}
          />,
          document.body,
        )}
    </div>
  );
}
