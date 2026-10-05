import { useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { useEffect, useMemo, useState } from 'react';
import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  batchReviewVehicleRequests,
  getDriver,
  getVehicleRequests,
  reviewVehicleRequest,
} from '../../api';
import {
  DateInputField,
  PageHeader,
  RowActionsMenu,
  ScrollableTabNav,
  type ScrollableTabNavItem,
} from '../../components';
import { SchedulingPanel } from '../../components/scheduling-panel';
import { useAuth } from '../../context/auth-context';
import type {
  DriverVehicleRequest,
  Vehicle,
  VehicleRequestStatus,
} from '../../types';
import { hasAdminTier } from '../../utils/admin-access';
import { formatDate as formatAdminDate } from '../../utils/formatters';
import { adminQueryKeys } from '../../utils/admin-query';

type TabStatus = 'pending' | 'reviewed';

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
    <div className="overflow-hidden rounded-lg border-[3px] border-border bg-white w-[300px]">
      <div className="aspect-square">
        <img
          src={src}
          alt={alt}
          className="h-[300px] w-[300px] object-cover object-center"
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
    user?.approvalPrivileges?.canApproveVehicleRequests ===
      true;
  const [activeTab, setActiveTab] =
    useState<TabStatus>('pending');
  const [selectedRequest, setSelectedRequest] =
    useState<DriverVehicleRequest | null>(null);
  const [expandedRequestId, setExpandedRequestId] =
    useState<string | null>(null);
  const [showRejectModal, setShowRejectModal] =
    useState(false);
  const [rejectionReason, setRejectionReason] =
    useState('');
  const [selectedRequestIds, setSelectedRequestIds] =
    useState<Set<string>>(new Set());
  const [showBatchRejectModal, setShowBatchRejectModal] =
    useState(false);
  const [batchRejectionReason, setBatchRejectionReason] =
    useState('');
  const [batchMessage, setBatchMessage] = useState('');
  const [batchError, setBatchError] = useState('');
  const [inspectionTarget, setInspectionTarget] = useState<{
    driverId: string;
    driverName?: string | null;
  } | null>(null);
  const [contextDriverId, setContextDriverId] = useState<
    string | null
  >(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const {
    data: allVehicleRequests,
    isLoading: pendingLoading,
  } = useQuery({
    queryKey:
      adminQueryKeys.vehicles.requestsByScope('all'),
    queryFn: () => getVehicleRequests(),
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
      setSelectedRequest(null);
      setShowRejectModal(false);
      setRejectionReason('');
    },
  });

  const batchReviewMutation = useMutation({
    mutationFn: (variables: {
      approved: boolean;
      rejectionReason?: string;
    }) =>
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
      const action = variables.approved
        ? 'approved'
        : 'rejected';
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

  const handleApprove = async (
    request: DriverVehicleRequest,
  ) => {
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

  const openRejectModal = (
    request: DriverVehicleRequest,
  ) => {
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

  const formatDate = (dateStr: string) => {
    return formatAdminDate(dateStr);
  };

  const getStatusBadge = (status: VehicleRequestStatus) => {
    const classes = {
      pending: 'bg-yellow-100 text-yellow-800',
      approved: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800',
    };
    return (
      <span
        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${classes[status]}`}
      >
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  const getRequestTypeBadge = (type: string) => {
    const labels: Record<
      string,
      { label: string; color: string }
    > = {
      add: {
        label: 'Add Vehicle',
        color: 'bg-blue-100 text-blue-800',
      },
      update: {
        label: 'Update Vehicle',
        color: 'bg-purple-100 text-purple-800',
      },
      remove: {
        label: 'Remove Vehicle',
        color: 'bg-gray-100 text-foreground',
      },
      link_fleet: {
        label: 'Link Fleet',
        color: 'bg-indigo-100 text-indigo-800',
      },
    };
    const config = labels[type] || {
      label: type,
      color: 'bg-gray-100 text-foreground',
    };
    return (
      <span
        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${config.color}`}
      >
        {config.label}
      </span>
    );
  };

  const currentRequests =
    activeTab === 'pending'
      ? pendingRequests
      : reviewedRequests;

  const navigate = useNavigate();

  useEffect(() => {
    if (activeTab !== 'pending') {
      setSelectedRequestIds(new Set());
    }
  }, [activeTab]);

  const filteredRequests = useMemo(() => {
    const source = currentRequests ?? [];
    const term = searchTerm.trim().toLowerCase();

    const fromBoundary = fromDate
      ? new Date(`${fromDate}T00:00:00`)
      : null;
    const toBoundary = toDate
      ? new Date(`${toDate}T23:59:59.999`)
      : null;

    return source.filter((request) => {
      const createdAt = new Date(request.createdAt);
      if (Number.isNaN(createdAt.getTime())) return false;
      if (fromBoundary && createdAt < fromBoundary)
        return false;
      if (toBoundary && createdAt > toBoundary)
        return false;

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
        ? filteredRequests.filter(
            (request) => request.status === 'pending',
          )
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
    selectableRequests.every((request) =>
      selectedRequestIds.has(request.id),
    );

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
        selectableRequests.every((request) =>
          previous.has(request.id),
        )
      ) {
        return new Set();
      }
      return new Set(
        selectableRequests.map((request) => request.id),
      );
    });
  };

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

  return (
    <div className="space-y-4">
      {/* Header */}
      <PageHeader
        title="Vehicle Requests"
        subtitle="Review and approve driver vehicle additions, updates, and removals."
      />

      {/* Tabs */}
      <ScrollableTabNav
        className="mb-2 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between"
        items={tabs}
        activeValue={activeTab}
        onChange={setActiveTab}
      />

      {/* Filters */}
      <div className="mb-1 flex w-full flex-col gap-4">
        <div className="flex flex-col gap-2 md:flex-row md:items-end">
          <div className="relative w-full md:flex-1">
            <InputControl
              value={searchTerm}
              onChange={(event) =>
                setSearchTerm(event.target.value)
              }
              placeholder="Search by driver, make, plate, notes..."
              className="input rounded-full"
              style={{ paddingLeft: '2.6rem' }}
            />
            <svg
              className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>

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

        <p className="text-xs text-muted-foreground">
          Showing {filteredRequests.length} request
          {filteredRequests.length === 1 ? '' : 's'}
        </p>

        {batchError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2">
            <p className="text-xs text-red-700">
              {batchError}
            </p>
          </div>
        )}

        {batchMessage && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
            <p className="text-xs text-emerald-700">
              {batchMessage}
            </p>
          </div>
        )}

        {activeTab === 'pending' &&
          selectableRequests.length > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
                <InputControl
                  type="checkbox"
                  checked={allSelectableRequestsSelected}
                  onChange={toggleAllSelectableRequests}
                  className="h-4 w-4 rounded border-gray-300 text-accent-600 focus:ring-accent-500"
                />
                Select all {selectableRequests.length}{' '}
                pending request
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
                    className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Reject Selected
                  </button>
                </div>
              )}
            </div>
          )}
      </div>

      {/* Loading */}
      {pendingLoading && (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent-600"></div>
        </div>
      )}

      {/* Empty state */}
      {!pendingLoading && filteredRequests.length === 0 && (
        <div className="text-center py-12">
          <svg
            className="mx-auto h-12 w-12 text-muted-foreground"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <h3 className="mt-2 text-xs font-medium text-foreground">
            {activeTab === 'pending'
              ? 'No pending requests'
              : 'No reviewed requests'}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {activeTab === 'pending'
              ? 'All vehicle requests have been processed.'
              : 'Vehicle requests you review will appear here.'}
          </p>
        </div>
      )}

      {/* Request cards */}
      {filteredRequests.length > 0 && (
        <div
          id="table-vehicle-approvals"
          className="grid gap-4"
        >
          {filteredRequests.map((request) => (
            <div
              key={request.id}
              className="bg-white border border-border rounded-xl p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                {request.status === 'pending' &&
                  canApproveVehicleRequests && (
                    <div className="pt-1">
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
                    </div>
                  )}
                {/* Request info */}
                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {getRequestTypeBadge(
                      request.requestType,
                    )}
                    {getStatusBadge(request.status)}
                    {request.isFleetVehicle && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                        Fleet Vehicle
                      </span>
                    )}
                    {/* Driver active status pill */}
                    {request.isDriverActive !==
                      undefined && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${request.isDriverActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}
                      >
                        {request.isDriverActive
                          ? 'Active Driver'
                          : 'Inactive Driver'}
                      </span>
                    )}
                  </div>

                  {/* Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      {/* Name */}
                      <button
                        type="button"
                        onClick={() =>
                          setContextDriverId(
                            request.driverId,
                          )
                        }
                        className="text-left mt-1 text-sm font-semibold text-foreground underline decoration-transparent transition hover:text-accent-700 hover:decoration-accent-400"
                      >
                        {request.driverName ||
                          'Unknown Driver'}
                      </button>
                      <p className="text-xs mt-1 text-muted-foreground">
                        Submitted{' '}
                        <span className="font-mono">
                          {formatDate(request.createdAt)}
                        </span>
                      </p>
                    </div>
                    {/* <Link
                      to={`/drivers/${request.driverId}`}
                      className="text-xs font-medium text-accent-700 hover:text-accent-900"
                    >
                      Open driver record
                    </Link> */}
                  </div>

                  {/* Notes — always visible */}
                  {request.notes && (
                    <div className="text-xs">
                      <span className="text-muted-foreground">
                        Notes:
                      </span>{' '}
                      <span className="text-gray-700">
                        {request.notes}
                      </span>
                    </div>
                  )}

                  {/* Rejection reason */}
                  {request.status === 'rejected' &&
                    request.rejectionReason && (
                      <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center">
                        <p className="text-xs text-red-800">
                          <strong>Rejection reason:</strong>{' '}
                          {request.rejectionReason}
                        </p>
                      </div>
                    )}

                  {/* View details toggle */}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedRequestId((current) =>
                          current === request.id
                            ? null
                            : request.id,
                        )
                      }
                      className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      {expandedRequestId === request.id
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
                      className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Open Driver Record
                    </button>
                  </div>

                  {/* Expandable details */}
                  {expandedRequestId === request.id && (
                    <div className="space-y-2 pt-1">
                      {/* Vehicle Details */}
                      {(request.make ||
                        request.vehicleCode ||
                        request.licensePlate) && (
                        <div className="bg-gray-50 rounded-lg p-4">
                          <p className="text-sm font-semibold text-gray-700 mb-1">
                            Vehicle Details
                          </p>
                          <div className="grid grid-cols-2 gap-1 text-xs">
                            {request.vehicleCode && (
                              <div>
                                <span className="text-muted-foreground">
                                  Code:
                                </span>{' '}
                                <span className="font-medium">
                                  {request.vehicleCode}
                                </span>
                              </div>
                            )}
                            {request.make && (
                              <div>
                                <span className="text-muted-foreground">
                                  Make:
                                </span>{' '}
                                <span className="font-medium">
                                  {request.make}
                                </span>
                              </div>
                            )}
                            {request.model && (
                              <div>
                                <span className="text-muted-foreground">
                                  Model:
                                </span>{' '}
                                <span className="font-medium">
                                  {request.model}
                                </span>
                              </div>
                            )}
                            {request.year && (
                              <div>
                                <span className="text-muted-foreground">
                                  Year:
                                </span>{' '}
                                <span className="font-medium">
                                  {request.year}
                                </span>
                              </div>
                            )}
                            {request.color && (
                              <div>
                                <span className="text-muted-foreground">
                                  Color:
                                </span>{' '}
                                <span className="font-medium">
                                  {request.color}
                                </span>
                              </div>
                            )}
                            {request.licensePlate && (
                              <div>
                                <span className="text-muted-foreground">
                                  License:
                                </span>{' '}
                                <span className="font-medium">
                                  {request.licensePlate}
                                </span>
                              </div>
                            )}
                            {request.vehicleType && (
                              <div>
                                <span className="text-muted-foreground">
                                  Type:
                                </span>{' '}
                                <span className="font-medium">
                                  {request.vehicleType}
                                </span>
                              </div>
                            )}
                            {request.capacity && (
                              <div>
                                <span className="text-muted-foreground">
                                  Capacity:
                                </span>{' '}
                                <span className="font-medium">
                                  {request.capacity}{' '}
                                  passengers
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
                        <div>
                          {/* <h4 className="text-xs font-semibold text-foreground mb-2">Compliance Documents</h4> */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {/* COF */}
                            <div className="bg-gray-50 rounded-lg px-4 pt-3 pb-4">
                              <p className="text-sm font-semibold text-gray-700 mb-1">
                                Certificate of Fitness
                              </p>
                              {request.cofNumber ||
                              request.cofExpiryDate ? (
                                <div className="text-xs text-muted-foreground space-y-1 mb-2">
                                  {request.cofNumber && (
                                    <p>
                                      Number:{' '}
                                      <span className="font-medium text-gray-700">
                                        {request.cofNumber}
                                      </span>
                                    </p>
                                  )}
                                  {request.cofExpiryDate && (
                                    <p>
                                      Expires:{' '}
                                      <span
                                        className={`font-medium ${new Date(request.cofExpiryDate) < new Date() ? 'text-red-600' : new Date(request.cofExpiryDate) < new Date(Date.now() + 60 * 86400_000) ? 'text-amber-600' : 'text-gray-700'}`}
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
                                src={request.cofPictureUrl}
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
                            <div className="bg-gray-50 rounded-lg p-3">
                              <p className="text-sm font-semibold text-gray-700 mb-1">
                                Insurance Badge{' '}
                                {request.insuranceProvider && (
                                  <span>
                                    Provider:{' '}
                                    <span className="font-semibold text-gray-700">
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
                                      <span className="font-medium text-gray-700">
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
                                        className={`font-medium ${new Date(request.insuranceDocumentExpiryDate) < new Date() ? 'text-red-600' : new Date(request.insuranceDocumentExpiryDate) < new Date(Date.now() + 60 * 86400_000) ? 'text-amber-600' : 'text-gray-700'}`}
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
                        </div>
                      )}

                      {/* Reviewed info */}
                      {request.reviewedAt && (
                        <p className="text-xs text-muted-foreground">
                          Reviewed{' '}
                          <span className="font-mono">
                            {formatDate(request.reviewedAt)}
                          </span>
                          {request.reviewedByName &&
                            ` by ${request.reviewedByName}`}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions */}
                {request.status === 'pending' && (
                  <div className="flex justify-end">
                    <RowActionsMenu
                      items={[
                        ...(canApproveVehicleRequests
                          ? [
                              {
                                label: 'Approve',
                                disabled:
                                  approveMutation.isPending,
                                onSelect: () =>
                                  handleApprove(request),
                              },
                              {
                                label: 'Reject',
                                tone: 'danger' as const,
                                disabled:
                                  rejectMutation.isPending,
                                onSelect: () =>
                                  openRejectModal(request),
                              },
                            ]
                          : []),
                        {
                          label: 'Schedule Inspection',
                          onSelect: () =>
                            setInspectionTarget({
                              driverId: request.driverId,
                              driverName:
                                request.driverName,
                            }),
                        },
                      ]}
                    />
                  </div>
                )}

                {request.status === 'approved' && (
                  <div className="flex justify-end">
                    <RowActionsMenu
                      items={[
                        {
                          label: 'Schedule Inspection',
                          onSelect: () =>
                            setInspectionTarget({
                              driverId: request.driverId,
                              driverName:
                                request.driverName,
                            }),
                        },
                      ]}
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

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
            className="w-full overflow-y-auto border border-border bg-card p-6 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id={panelTitleId + '-1'}
              className="text-base font-semibold text-foreground mb-2"
            >
              Reject Selected Requests
            </h3>
            <p className="text-xs text-muted-foreground mb-3">
              This reason will be sent by SMS to each
              selected driver so they can update the request
              in the driver app.
            </p>
            <TextAreaControl
              value={batchRejectionReason}
              onChange={(e) =>
                setBatchRejectionReason(e.target.value)
              }
              placeholder="Enter rejection reason..."
              rows={4}
              className="input mb-3 h-24 w-full resize-none"
            />
            {batchError && (
              <p className="mt-2 text-xs text-red-600">
                {batchError}
              </p>
            )}
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setShowBatchRejectModal(false);
                  setBatchRejectionReason('');
                }}
                className="btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleBatchReject}
                disabled={
                  !batchRejectionReason.trim() ||
                  batchReviewMutation.isPending
                }
                className="btn-danger flex-1 text-xs"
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
            className="w-full overflow-y-auto border border-border bg-card p-6 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id={panelTitleId + '-2'}
              className="text-base font-semibold text-foreground mb-2"
            >
              Reject Request
            </h3>
            <p className="text-xs text-muted-foreground mb-3">
              Please provide a reason for rejecting this{' '}
              {selectedRequest.requestType} request.
            </p>
            <TextAreaControl
              value={rejectionReason}
              onChange={(e) =>
                setRejectionReason(e.target.value)
              }
              placeholder="Enter rejection reason..."
              rows={4}
              className="input mb-3 h-24 w-full resize-none"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectionReason('');
                  setSelectedRequest(null);
                }}
                className="btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={
                  !rejectionReason.trim() ||
                  rejectMutation.isPending
                }
                className="btn-danger flex-1 text-xs"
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
      {contextDriverId &&
        typeof document !== 'undefined' && (
          <AdminSidePanel
            labelledBy={panelTitleId + '-3'}
            onClose={() => setContextDriverId(null)}
            size="xl"
          >
            <div
              className="w-full overflow-y-auto bg-white p-5 min-h-full"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Driver Context
                  </p>
                  <h3
                    id={panelTitleId + '-3'}
                    className="text-xl font-semibold text-foreground"
                  >
                    {contextDriver?.fullName ||
                      'Loading driver...'}
                  </h3>
                  {contextDriver && (
                    <p className="text-xs text-muted-foreground">
                      {contextDriver.email} •{' '}
                      {contextDriver.phone || 'No phone'}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setContextDriverId(null)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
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
                <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  Failed to load driver context:{' '}
                  {(contextDriverError as Error).message ||
                    'Unknown error'}
                </p>
              )}

              {/* Returned JSX */}
              {contextDriver && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-border bg-gray-50 p-3">
                      <p className="text-xs text-muted-foreground">
                        Driver Status
                      </p>
                      <p className="text-sm font-semibold text-foreground">
                        {contextDriver.status}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-gray-50 p-3">
                      <p className="text-xs text-muted-foreground">
                        Total Rides (Driver)
                      </p>
                      <p className="text-sm font-semibold text-foreground">
                        {contextDriver.totalTrips.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-gray-50 p-3">
                      <p className="text-xs text-muted-foreground">
                        Cars Owned/Driven
                      </p>
                      <p className="text-sm font-semibold text-foreground">
                        {contextDriver.vehicles.length}
                      </p>
                    </div>
                  </div>

                  {/* Owned/Driven Cars */}
                  <div className="rounded-lg">
                    <h4 className="mb-2 text-sm font-semibold text-foreground">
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
                                className="rounded-md border border-border bg-gray-50 p-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-sm font-medium text-foreground">
                                    {vehicle.year}{' '}
                                    {vehicle.make}{' '}
                                    {vehicle.model} •{' '}
                                    {vehicle.licensePlate}
                                  </p>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${vehicle.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}
                                  >
                                    {vehicle.isActive
                                      ? 'Active'
                                      : 'Inactive'}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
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

                  {/* Vehicle request history */}
                  <div className="rounded-lg">
                    <h4 className="mb-2 text-sm font-semibold text-foreground">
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
                          .map((request) => (
                            <div
                              key={request.id}
                              className="rounded-md border border-border bg-gray-50 p-3"
                            >
                              <p className="text-xs font-medium text-foreground">
                                {request.requestType.toUpperCase()}{' '}
                                •{' '}
                                {request.status.toUpperCase()}{' '}
                                •{' '}
                                <span className="font-mono">
                                  {formatDate(
                                    request.createdAt,
                                  )}
                                </span>
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {request.make ||
                                  'Unknown make'}{' '}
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
