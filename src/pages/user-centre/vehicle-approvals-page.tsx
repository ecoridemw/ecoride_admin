import { Fragment, useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { InputControl, TextAreaControl } from '../../components/form-controls';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  batchReviewVehicleRequests,
  getDriver,
  getVehicleRequests,
  reviewVehicleRequest,
} from '../../api';
import {
  DataCard,
  DataCardHeader,
  DataState,
  DateInputField,
  InlineNotice,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  ScrollableTabNav,
  SearchInputControl,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
  type RowActionItem,
  type ScrollableTabNavItem,
  type StatusPillTone,
} from '../../components';
import { SchedulingPanel } from '../../components/scheduling-panel';
import {
  LINK_STYLE_1,
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
  PANEL_BOTTOM_STYLE,
} from '../../components/shared-classes-2';
import { EcorideExpandLessIcon, EcorideExpandMoreIcon } from '@/icons-barrel';
import { useAuth } from '../../context/auth-context';
import type { DriverVehicleRequest, Vehicle } from '../../types';
import { hasAdminTier } from '../../utils/admin-access';
import { formatDate } from '../../utils/formatters';
import { adminQueryKeys } from '../../utils/admin-query';

type TabStatus = 'pending' | 'reviewed';

const REQUEST_TYPE_PILLS: Record<
  string,
  { label: string; tone: StatusPillTone }
> = {
  add: { label: 'Add Vehicle', tone: 'info' },
  update: { label: 'Update Vehicle', tone: 'brand' },
  remove: { label: 'Remove Vehicle', tone: 'neutral' },
  link_fleet: { label: 'Link Fleet', tone: 'neutral' },
};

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
    <div className="w-[300px] max-w-full overflow-hidden rounded-lg border-[3px] border-border bg-card">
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

export default function VehicleApprovalsPage() {
  const panelTitleId = useId();
  const dialog = useAdminDialog();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canApproveVehicleRequests =
    hasAdminTier(user, 'super_admin') ||
    hasAdminTier(user, 'fleet_manager') ||
    user?.approvalPrivileges?.canApproveVehicleRequests === true;
  const [activeTab, setActiveTab] = useState<TabStatus>('pending');
  const [selectedRequest, setSelectedRequest] =
    useState<DriverVehicleRequest | null>(null);
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(
    null,
  );
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [selectedRequestIds, setSelectedRequestIds] = useState<Set<string>>(
    new Set(),
  );
  const [showBatchRejectModal, setShowBatchRejectModal] = useState(false);
  const [batchRejectionReason, setBatchRejectionReason] = useState('');
  const [batchMessage, setBatchMessage] = useState('');
  const [batchError, setBatchError] = useState('');
  const [inspectionTarget, setInspectionTarget] = useState<{
    driverId: string;
    driverName?: string | null;
  } | null>(null);
  const [contextDriverId, setContextDriverId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data: allVehicleRequests, isLoading: pendingLoading } = useQuery({
    queryKey: adminQueryKeys.vehicles.requestsByScope('all'),
    queryFn: () => getVehicleRequests(),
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

  const pendingRequests = useMemo(
    () =>
      (allVehicleRequests ?? []).filter(
        (request) => request.status === 'pending',
      ),
    [allVehicleRequests],
  );

  const reviewedRequests = useMemo(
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

  const tabs: ScrollableTabNavItem<TabStatus>[] = [
    {
      value: 'pending',
      label: 'Pending',
      count: pendingRequests?.length ?? 0,
    },
    {
      value: 'reviewed',
      label: 'Reviewed',
    },
  ];

  // Approve mutation
  const approveMutation = useMutation({
    mutationFn: (request: DriverVehicleRequest) =>
      reviewVehicleRequest(request.id, { approved: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.vehicles.requests,
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.all,
      });
      setSelectedRequest(null);
    },
  });

  // Reject mutation
  const rejectMutation = useMutation({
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
      setSelectedRequest(null);
      setShowRejectModal(false);
      setRejectionReason('');
    },
  });

  const batchReviewMutation = useMutation({
    mutationFn: (variables: { approved: boolean; rejectionReason?: string }) =>
      batchReviewVehicleRequests({
        requestIds: Array.from(selectedRequestIds),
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
      setSelectedRequestIds(new Set());
      setShowBatchRejectModal(false);
      setBatchRejectionReason('');
      setBatchError('');
      const action = variables.approved ? 'approved' : 'rejected';
      setBatchMessage(
        `${result.totalSucceeded} vehicle request${result.totalSucceeded === 1 ? '' : 's'} ${action}.${result.totalFailed ? ` ${result.totalFailed} failed.` : ''}`,
      );
    },
    onError: (error) => {
      setBatchError(
        (error as Error).message ||
          'Failed to review selected vehicle requests.',
      );
    },
  });

  const handleApprove = async (request: DriverVehicleRequest) => {
    if (
      await dialog.confirm(
        `Approve this ${request.requestType} request from ${request.driverName || 'driver'}?`,
      )
    ) {
      approveMutation.mutate(request);
    }
  };

  const handleReject = () => {
    if (selectedRequest && rejectionReason.trim()) {
      rejectMutation.mutate({
        id: selectedRequest.id,
        reason: rejectionReason,
      });
    }
  };

  const openRejectModal = (request: DriverVehicleRequest) => {
    setSelectedRequest(request);
    setShowRejectModal(true);
  };

  const handleBatchApprove = async () => {
    if (selectedRequestIds.size === 0) return;
    if (
      await dialog.confirm(
        `Approve ${selectedRequestIds.size} selected vehicle request${selectedRequestIds.size === 1 ? '' : 's'}?`,
      )
    ) {
      batchReviewMutation.mutate({ approved: true });
    }
  };

  const handleBatchReject = () => {
    if (!batchRejectionReason.trim()) {
      setBatchError('Please provide a rejection reason.');
      return;
    }

    batchReviewMutation.mutate({
      approved: false,
      rejectionReason: batchRejectionReason.trim(),
    });
  };

  const currentRequests =
    activeTab === 'pending' ? pendingRequests : reviewedRequests;

  const navigate = useNavigate();

  useEffect(() => {
    if (activeTab !== 'pending') {
      setSelectedRequestIds(new Set());
    }
  }, [activeTab]);

  const filteredRequests = useMemo(() => {
    const source = currentRequests ?? [];
    const term = searchTerm.trim().toLowerCase();

    const fromBoundary = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
    const toBoundary = toDate ? new Date(`${toDate}T23:59:59.999`) : null;

    return source.filter((request) => {
      const createdAt = new Date(request.createdAt);
      if (Number.isNaN(createdAt.getTime())) return false;
      if (fromBoundary && createdAt < fromBoundary) return false;
      if (toBoundary && createdAt > toBoundary) return false;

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
  }, [currentRequests, fromDate, searchTerm, toDate]);

  const selectableRequests = useMemo(
    () =>
      canApproveVehicleRequests
        ? filteredRequests.filter((request) => request.status === 'pending')
        : [],
    [canApproveVehicleRequests, filteredRequests],
  );

  const selectedRequests = useMemo(
    () =>
      selectableRequests.filter((request) =>
        selectedRequestIds.has(request.id),
      ),
    [selectableRequests, selectedRequestIds],
  );

  const allSelectableRequestsSelected =
    selectableRequests.length > 0 &&
    selectableRequests.every((request) => selectedRequestIds.has(request.id));

  const toggleRequestSelection = (requestId: string) => {
    setBatchMessage('');
    setBatchError('');
    setSelectedRequestIds((previous) => {
      const next = new Set(previous);
      if (next.has(requestId)) {
        next.delete(requestId);
      } else {
        next.add(requestId);
      }
      return next;
    });
  };

  const toggleAllSelectableRequests = () => {
    setBatchMessage('');
    setBatchError('');
    setSelectedRequestIds((previous) => {
      if (
        selectableRequests.length > 0 &&
        selectableRequests.every((request) => previous.has(request.id))
      ) {
        return new Set();
      }
      return new Set(selectableRequests.map((request) => request.id));
    });
  };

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

  const expiryTextClass = (expiry: string) =>
    new Date(expiry) < new Date()
      ? 'text-destructive'
      : new Date(expiry) < new Date(Date.now() + 60 * 86400_000)
        ? 'text-[color:var(--status-warning-fg)]'
        : 'text-foreground';

  const rowActionItems = (
    request: DriverVehicleRequest,
    withOpenRecord: boolean,
  ): RowActionItem[] => [
    ...(withOpenRecord
      ? [
          {
            label: 'Open Driver Record',
            onSelect: () => navigate(`/drivers/${request.driverId}`),
          },
        ]
      : []),
    ...(request.status === 'pending' && canApproveVehicleRequests
      ? [
          {
            label: 'Approve',
            disabled: approveMutation.isPending,
            onSelect: () => handleApprove(request),
          },
          {
            label: 'Reject',
            tone: 'danger' as const,
            disabled: rejectMutation.isPending,
            onSelect: () => openRejectModal(request),
          },
        ]
      : []),
    ...(request.status === 'pending' || request.status === 'approved'
      ? [
          {
            label: 'Schedule Inspection',
            onSelect: () =>
              setInspectionTarget({
                driverId: request.driverId,
                driverName: request.driverName,
              }),
          },
        ]
      : []),
  ];

  const toggleExpanded = (requestId: string) =>
    setExpandedRequestId((current) =>
      current === requestId ? null : requestId,
    );

  const requestTypePill = (type: string) => {
    const config = REQUEST_TYPE_PILLS[type] ?? {
      label: type,
      tone: 'neutral' as const,
    };
    return <StatusPill tone={config.tone}>{config.label}</StatusPill>;
  };

  const driverActivePill = (request: DriverVehicleRequest) =>
    request.isDriverActive !== undefined ? (
      <StatusPill status={request.isDriverActive ? 'active' : 'inactive'}>
        {request.isDriverActive ? 'Active Driver' : 'Inactive Driver'}
      </StatusPill>
    ) : null;

  // Expanded details, shared by the phone row and the desktop table row.
  const renderRequestDetails = (request: DriverVehicleRequest) => (
    <div className="space-y-3 pt-1">
      {/* Vehicle Details */}
      {(request.make || request.vehicleCode || request.licensePlate) && (
        <div className="border-t border-border pt-3">
          <p className="admin-text-section mb-1">Vehicle Details</p>
          <div className="grid grid-cols-2 gap-1 text-xs">
            {request.vehicleCode && (
              <div>
                <span className="text-muted-foreground">Code:</span>{' '}
                <span className="font-medium">{request.vehicleCode}</span>
              </div>
            )}
            {request.make && (
              <div>
                <span className="text-muted-foreground">Make:</span>{' '}
                <span className="font-medium">{request.make}</span>
              </div>
            )}
            {request.model && (
              <div>
                <span className="text-muted-foreground">Model:</span>{' '}
                <span className="font-medium">{request.model}</span>
              </div>
            )}
            {request.year && (
              <div>
                <span className="text-muted-foreground">Year:</span>{' '}
                <span className="font-medium">{request.year}</span>
              </div>
            )}
            {request.color && (
              <div>
                <span className="text-muted-foreground">Color:</span>{' '}
                <span className="font-medium">{request.color}</span>
              </div>
            )}
            {request.licensePlate && (
              <div>
                <span className="text-muted-foreground">License:</span>{' '}
                <span className="font-medium">{request.licensePlate}</span>
              </div>
            )}
            {request.vehicleType && (
              <div>
                <span className="text-muted-foreground">Type:</span>{' '}
                <span className="font-medium">{request.vehicleType}</span>
              </div>
            )}
            {request.capacity && (
              <div>
                <span className="text-muted-foreground">Capacity:</span>{' '}
                <span className="font-medium">
                  {request.capacity} passengers
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compliance Documents — COF + Insurance badges */}
      {(request.cofPictureUrl ||
        request.cofNumber ||
        request.cofExpiryDate ||
        request.insurancePictureUrl ||
        request.insuranceNumber ||
        request.insuranceDocumentExpiryDate) && (
        <div className="grid grid-cols-1 gap-4 border-t border-border pt-3 sm:grid-cols-2">
          {/* COF */}
          <div>
            <p className="admin-text-section mb-1">Certificate of Fitness</p>
            {request.cofNumber || request.cofExpiryDate ? (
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
                      className={`font-medium ${expiryTextClass(request.cofExpiryDate)}`}
                    >
                      {formatDate(request.cofExpiryDate)}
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
                className={`mt-1 inline-block ${LINK_STYLE_1}`}
              >
                View full document
              </a>
            )}
          </div>

          {/* Insurance */}
          <div>
            <p className="admin-text-section mb-1">
              Insurance Badge{' '}
              {request.insuranceProvider && (
                <span>
                  Provider:{' '}
                  <span className="font-medium text-foreground">
                    {request.insuranceProvider}
                  </span>
                </span>
              )}
            </p>
            {request.insuranceNumber || request.insuranceDocumentExpiryDate ? (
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
                      className={`font-medium ${expiryTextClass(request.insuranceDocumentExpiryDate)}`}
                    >
                      {formatDate(request.insuranceDocumentExpiryDate)}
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
                className={`mt-1 inline-block ${LINK_STYLE_1}`}
              >
                View full document
              </a>
            )}
          </div>
        </div>
      )}

      {/* Reviewed info */}
      {request.reviewedAt && (
        <p className="text-xs text-muted-foreground">
          Reviewed{' '}
          <span className="font-mono">{formatDate(request.reviewedAt)}</span>
          {request.reviewedByName && ` by ${request.reviewedByName}`}
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
          items={tabs}
          activeValue={activeTab}
          onChange={setActiveTab}
        />
      </div>

      {/* Header */}
      <PageHeader
        title="Vehicle Requests"
        subtitle="Review and approve driver vehicle additions, updates, and removals."
      />

      <DataCard>
        {/* Filters */}
        <DataCardHeader>
          <div className="flex flex-col gap-2 md:flex-row md:items-end">
            <SearchInputControl
              value={searchTerm}
              onValueChange={setSearchTerm}
              placeholder="Search by driver, make, plate, notes..."
              wrapperClassName="md:flex-1"
            />

            <div className="grid grid-cols-2 gap-2 sm:contents">
              <DateInputField
                id="vehicle-requests-from-date"
                label="From"
                value={fromDate}
                onChange={setFromDate}
                inputClassName="input h-10"
                containerClassName="w-full md:w-44"
              />
              <DateInputField
                id="vehicle-requests-to-date"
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
              className={`btn-tertiary text-xs ${
                !searchTerm && !fromDate && !toDate ? 'max-sm:hidden' : ''
              }`}
            >
              Clear filters
            </button>
          </div>

          <p className="text-xs text-muted-foreground">
            Showing {filteredRequests.length} request
            {filteredRequests.length === 1 ? '' : 's'}
          </p>

          {batchError && <InlineNotice tone="error">{batchError}</InlineNotice>}

          {batchMessage && (
            <InlineNotice tone="success">{batchMessage}</InlineNotice>
          )}

          {activeTab === 'pending' && selectableRequests.length > 0 && (
            <div className="flex flex-col gap-2 border-y border-border py-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                <InputControl
                  type="checkbox"
                  checked={allSelectableRequestsSelected}
                  onChange={toggleAllSelectableRequests}
                  className="h-4 w-4 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                />
                Select all {selectableRequests.length} pending request
                {selectableRequests.length === 1 ? '' : 's'}
              </label>

              {selectedRequests.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {selectedRequests.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={handleBatchApprove}
                    disabled={batchReviewMutation.isPending}
                    className="btn-green text-xs disabled:opacity-50"
                  >
                    {batchReviewMutation.isPending
                      ? 'Approving...'
                      : 'Approve Selected'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchError('');
                      setShowBatchRejectModal(true);
                    }}
                    disabled={batchReviewMutation.isPending}
                    className="btn-danger text-xs disabled:opacity-50"
                  >
                    Reject Selected
                  </button>
                </div>
              )}
            </div>
          )}
        </DataCardHeader>

        {/* Loading */}
        {pendingLoading && <DataState kind="loading" />}

        {/* Empty state */}
        {!pendingLoading && filteredRequests.length === 0 && (
          <DataState
            kind="empty"
            title={
              activeTab === 'pending'
                ? 'No pending requests'
                : 'No reviewed requests'
            }
            description={
              activeTab === 'pending'
                ? 'All vehicle requests have been processed.'
                : 'Vehicle requests you review will appear here.'
            }
          />
        )}

        {/* Requests: phone rows below sm, standard table from sm */}
        {filteredRequests.length > 0 && (
          <ResponsiveDataSurface
            id="table-vehicle-approvals"
            mobile={filteredRequests.map((request) => (
              <div
                key={request.id}
                className="admin-mobile-data-card text-xs"
              >
                <div className="flex flex-col gap-4">
                  {request.status === 'pending' &&
                    canApproveVehicleRequests && (
                      <div className="pt-1">
                        <InputControl
                          type="checkbox"
                          checked={selectedRequestIds.has(request.id)}
                          onChange={() => toggleRequestSelection(request.id)}
                          onClick={(event) => event.stopPropagation()}
                          className="h-4 w-4 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                          aria-label={`Select vehicle request from ${request.driverName || 'driver'}`}
                        />
                      </div>
                    )}
                  {/* Request info */}
                  <div className="flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {requestTypePill(request.requestType)}
                      <StatusPill status={request.status} />
                      {request.isFleetVehicle && (
                        <StatusPill tone="info">Fleet Vehicle</StatusPill>
                      )}
                      {driverActivePill(request)}
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setContextDriverId(request.driverId)}
                        className="text-left mt-1 text-xs max-sm:min-h-11 font-medium text-foreground underline decoration-transparent transition hover:text-accent-700 hover:decoration-accent-400"
                      >
                        {request.driverName || 'Unknown Driver'}
                      </button>
                      <p className="text-xs mt-1 text-muted-foreground">
                        Submitted{' '}
                        <span className="font-mono">
                          {formatDate(request.createdAt)}
                        </span>
                      </p>
                    </div>

                    {/* Notes — always visible */}
                    {request.notes && (
                      <div className="text-xs">
                        <span className="text-muted-foreground">Notes:</span>{' '}
                        <span className="text-foreground">{request.notes}</span>
                      </div>
                    )}

                    {/* Rejection reason */}
                    {request.status === 'rejected' &&
                      request.rejectionReason && (
                        <InlineNotice tone="error">
                          <strong>Rejection reason:</strong>{' '}
                          {request.rejectionReason}
                        </InlineNotice>
                      )}

                    {/* View details toggle */}
                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(request.id)}
                        className="btn-secondary text-xs max-sm:min-h-11"
                      >
                        {expandedRequestId === request.id
                          ? 'Hide details'
                          : 'View details'}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/drivers/${request.driverId}`)}
                        className="btn-secondary text-xs max-sm:min-h-11"
                      >
                        Open Driver Record
                      </button>
                    </div>

                    {expandedRequestId === request.id &&
                      renderRequestDetails(request)}
                  </div>

                  {/* Actions */}
                  {rowActionItems(request, false).length > 0 && (
                    <div className="flex justify-end">
                      <RowActionsMenu items={rowActionItems(request, false)} />
                    </div>
                  )}
                </div>
              </div>
            ))}
            desktop={
              <TableSurface>
                <StandardTable id="vehicle-approvals-table">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell
                        className="w-24"
                        sortable={false}
                      >
                        <span className="sr-only">Select and expand</span>
                      </StandardHeadCell>
                      <StandardHeadCell>Request</StandardHeadCell>
                      <StandardHeadCell>Driver</StandardHeadCell>
                      <StandardHeadCell>Vehicle</StandardHeadCell>
                      <StandardHeadCell>Submitted</StandardHeadCell>
                      <StandardHeadCell>Status</StandardHeadCell>
                      <StandardHeadCell>Notes</StandardHeadCell>
                      <StandardActionsHead />
                    </tr>
                  </StandardTableHead>
                  <tbody>
                    {filteredRequests.map((request) => {
                      const isExpanded = expandedRequestId === request.id;
                      const vehicleSummary = [
                        [request.make, request.model].filter(Boolean).join(' '),
                        request.licensePlate,
                      ]
                        .filter(Boolean)
                        .join(' • ');
                      return (
                        <Fragment key={request.id}>
                          <tr className="border-t border-border align-top text-xs">
                            <td className="px-4 py-2">
                              <div className="flex items-center gap-1">
                                {request.status === 'pending' &&
                                  canApproveVehicleRequests && (
                                    <InputControl
                                      type="checkbox"
                                      checked={selectedRequestIds.has(
                                        request.id,
                                      )}
                                      onChange={() =>
                                        toggleRequestSelection(request.id)
                                      }
                                      onClick={(event) =>
                                        event.stopPropagation()
                                      }
                                      className="h-4 w-4 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                                      aria-label={`Select vehicle request from ${request.driverName || 'driver'}`}
                                    />
                                  )}
                                <button
                                  type="button"
                                  onClick={() => toggleExpanded(request.id)}
                                  className="admin-icon-button p-1"
                                  aria-expanded={isExpanded}
                                  aria-label={
                                    isExpanded ? 'Hide details' : 'View details'
                                  }
                                  title={
                                    isExpanded ? 'Hide details' : 'View details'
                                  }
                                >
                                  {isExpanded ? (
                                    <EcorideExpandLessIcon
                                      sx={{ fontSize: 16 }}
                                    />
                                  ) : (
                                    <EcorideExpandMoreIcon
                                      sx={{ fontSize: 16 }}
                                    />
                                  )}
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-2">
                              <div className="flex flex-wrap items-center gap-1">
                                {requestTypePill(request.requestType)}
                                {request.isFleetVehicle && (
                                  <StatusPill tone="info">
                                    Fleet Vehicle
                                  </StatusPill>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setContextDriverId(request.driverId)
                                }
                                className="text-left font-medium text-foreground underline decoration-transparent transition hover:text-accent-700 hover:decoration-accent-400"
                              >
                                {request.driverName || 'Unknown Driver'}
                              </button>
                              {request.isDriverActive !== undefined && (
                                <div className="mt-1">
                                  {driverActivePill(request)}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2 break-words">
                              {vehicleSummary || '—'}
                            </td>
                            <td
                              className="px-4 py-2 font-mono"
                              data-sort-value={request.createdAt}
                              data-sort-type="date"
                            >
                              {formatDate(request.createdAt)}
                            </td>
                            <td className="px-4 py-2">
                              <StatusPill status={request.status} />
                            </td>
                            <td className="px-4 py-2 break-words">
                              {request.notes && (
                                <p className="text-foreground">
                                  {request.notes}
                                </p>
                              )}
                              {request.status === 'rejected' &&
                                request.rejectionReason && (
                                  <p className="text-destructive">
                                    <strong>Rejection reason:</strong>{' '}
                                    {request.rejectionReason}
                                  </p>
                                )}
                            </td>
                            <StandardActionsCell>
                              <RowActionsMenu
                                items={rowActionItems(request, true)}
                                ariaLabel={`Actions for ${request.driverName || 'driver'}`}
                              />
                            </StandardActionsCell>
                          </tr>
                          {isExpanded && (
                            <tr className="text-xs">
                              <td
                                colSpan={8}
                                className="px-4 pb-3"
                              >
                                {renderRequestDetails(request)}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
      </DataCard>

      {/* Batch Reject Modal */}
      {showBatchRejectModal && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={() => {
            setShowBatchRejectModal(false);
            setBatchRejectionReason('');
          }}
          size="sm"
        >
          <div
            className="w-full bg-card p-4 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id={panelTitleId + '-1'}
              className="text-base font-medium text-foreground mb-2"
            >
              Reject Selected Requests
            </h3>
            <p className="text-xs text-muted-foreground mb-3">
              This reason will be sent by SMS to each selected driver so they
              can update the request in the driver app.
            </p>
            <TextAreaControl
              value={batchRejectionReason}
              onChange={(e) => setBatchRejectionReason(e.target.value)}
              placeholder="Enter rejection reason..."
              rows={4}
              className="input mb-3 h-24 w-full resize-none"
            />
            {batchError && (
              <InlineNotice
                tone="error"
                className="mt-2"
              >
                {batchError}
              </InlineNotice>
            )}
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                onClick={() => {
                  setShowBatchRejectModal(false);
                  setBatchRejectionReason('');
                }}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleBatchReject}
                disabled={
                  !batchRejectionReason.trim() || batchReviewMutation.isPending
                }
                className="btn-danger text-xs"
              >
                {batchReviewMutation.isPending
                  ? 'Rejecting...'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}

      {/* Reject Modal */}
      {showRejectModal && selectedRequest && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-2'}
          onClose={() => {
            setShowRejectModal(false);
            setRejectionReason('');
            setSelectedRequest(null);
          }}
          size="sm"
        >
          <div
            className="w-full bg-card p-4 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id={panelTitleId + '-2'}
              className="text-base font-medium text-foreground mb-2"
            >
              Reject Request
            </h3>
            <p className="text-xs text-muted-foreground mb-3">
              Please provide a reason for rejecting this{' '}
              {selectedRequest.requestType} request.
            </p>
            <TextAreaControl
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Enter rejection reason..."
              rows={4}
              className="input mb-3 h-24 w-full resize-none"
            />
            <div className={PANEL_BOTTOM_STYLE}>
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectionReason('');
                  setSelectedRequest(null);
                }}
                className="btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={!rejectionReason.trim() || rejectMutation.isPending}
                className="btn-danger text-xs"
              >
                {rejectMutation.isPending
                  ? 'Rejecting...'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}

      {/*  Scheduling panel */}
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

      {/*  The actual modal */}
      {contextDriverId && typeof document !== 'undefined' && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-3'}
          onClose={() => setContextDriverId(null)}
          size="xl"
        >
          <div
            className="w-full overflow-y-auto bg-card p-5 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="min-w-0 max-sm:[overflow-wrap:anywhere]">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Driver Context
                </p>
                <h3
                  id={panelTitleId + '-3'}
                  className="text-xl max-sm:text-base font-medium text-foreground"
                >
                  {contextDriver?.fullName || 'Loading driver...'}
                </h3>
                {contextDriver && (
                  <p className="text-xs text-muted-foreground">
                    {contextDriver.email} • {contextDriver.phone || 'No phone'}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setContextDriverId(null)}
                className="btn-secondary shrink-0 text-xs max-sm:min-h-11"
              >
                Close
              </button>
            </div>

            {contextDriverLoading && (
              <p className="text-xs text-muted-foreground">
                Loading driver context...
              </p>
            )}

            {contextDriverError && (
              <InlineNotice tone="error">
                Failed to load driver context:{' '}
                {(contextDriverError as Error).message || 'Unknown error'}
              </InlineNotice>
            )}

            {/* Returned JSX */}
            {contextDriver && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:border-y sm:border-border sm:py-3">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Driver Status
                    </p>
                    <p className="text-sm max-sm:text-xs font-medium text-foreground">
                      {contextDriver.status}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Total Rides (Driver)
                    </p>
                    <p className="text-sm max-sm:text-xs font-medium text-foreground">
                      {contextDriver.totalTrips.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Cars Owned/Driven
                    </p>
                    <p className="text-sm max-sm:text-xs font-medium text-foreground">
                      {contextDriver.vehicles.length}
                    </p>
                  </div>
                </div>

                {/* Owned/Driven Cars */}
                <div>
                  <h4 className="mb-2 text-sm max-sm:text-xs font-medium text-foreground">
                    Owned/Driven Cars
                  </h4>
                  {contextDriver.vehicles.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No registered vehicles found for this driver.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {contextDriver.vehicles.map((vehicle) => {
                        const rideCount = getVehicleRideCount(vehicle);
                        return (
                          <div
                            key={vehicle.id}
                            className="border-t border-border pt-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm max-sm:text-xs font-medium text-foreground">
                                {vehicle.year} {vehicle.make} {vehicle.model} •{' '}
                                {vehicle.licensePlate}
                              </p>
                              <StatusPill
                                tone={vehicle.isActive ? 'success' : 'neutral'}
                              >
                                {vehicle.isActive ? 'Active' : 'Inactive'}
                              </StatusPill>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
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

                {/* Vehicle request history */}
                <div>
                  <h4 className="mb-2 text-sm max-sm:text-xs font-medium text-foreground">
                    Vehicle Request History
                  </h4>
                  {driverContextVehicleRequests.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No vehicle requests found for this driver.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {driverContextVehicleRequests
                        .slice(0, 8)
                        .map((request) => (
                          <div
                            key={request.id}
                            className="border-t border-border pt-2"
                          >
                            <p className="text-xs font-medium text-foreground">
                              {request.requestType.toUpperCase()} •{' '}
                              {request.status.toUpperCase()} •{' '}
                              <span className="font-mono">
                                {formatDate(request.createdAt)}
                              </span>
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {request.make || 'Unknown make'}{' '}
                              {request.model || ''}{' '}
                              {request.licensePlate
                                ? `• ${request.licensePlate}`
                                : ''}
                            </p>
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
    </div>
  );
}
