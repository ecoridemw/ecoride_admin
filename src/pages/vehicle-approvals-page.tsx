import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { getDriver, getVehicleRequests, reviewVehicleRequest } from '../api';
import { DateInputField, ScrollableTabNav, type ScrollableTabNavItem } from '../components';
import { SchedulingPanel } from '../components/scheduling-panel';
import type { DriverVehicleRequest, Vehicle, VehicleRequestStatus } from '../types';
import { formatDate as formatAdminDate } from '../utils/formatters';
import { adminQueryKeys } from '../utils/admin-query';

type TabStatus = 'pending' | 'reviewed';

// Inline document image preview component
function DocImagePreview({ src, alt }: { src?: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src) return <p className="text-xs text-gray-400 italic">No image uploaded</p>;
  if (failed) return <p className="text-xs text-gray-500 italic">Preview unavailable</p>;
  return (
    <div className="overflow-hidden rounded-lg border-[3px] border-gray-200 bg-white w-[300px]">
      <div className="aspect-square">
        <img src={src} alt={alt} className="h-[300px] w-[300px] object-cover object-center" onError={() => setFailed(true)} />
      </div>
    </div>
  );
}

export default function VehicleApprovalsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabStatus>('pending');
  const [selectedRequest, setSelectedRequest] = useState<DriverVehicleRequest | null>(null);
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [inspectionTarget, setInspectionTarget] = useState<{ driverId: string; driverName?: string | null } | null>(null);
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
    () => (allVehicleRequests ?? []).filter((request) => request.status === 'pending'),
    [allVehicleRequests]
  );

  const reviewedRequests = useMemo(
    () =>
      (allVehicleRequests ?? [])
        .filter((request) => request.status === 'approved' || request.status === 'rejected')
        .sort((a, b) => new Date(b.reviewedAt || b.createdAt).getTime() - new Date(a.reviewedAt || a.createdAt).getTime()),
    [allVehicleRequests]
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
    mutationFn: (request: DriverVehicleRequest) => reviewVehicleRequest(request.id, { approved: true }),
    onSuccess: (_, request) => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.vehicles.requests });
      setSelectedRequest(null);
      // Auto-open inspection scheduler after approval
      setInspectionTarget({ driverId: request.driverId, driverName: request.driverName });
    },
  });

  // Reject mutation
  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      reviewVehicleRequest(id, { approved: false, rejectionReason: reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.vehicles.requests });
      setSelectedRequest(null);
      setShowRejectModal(false);
      setRejectionReason('');
    },
  });

  const handleApprove = (request: DriverVehicleRequest) => {
    if (window.confirm(`Approve this ${request.requestType} request from ${request.driverName || 'driver'}?`)) {
      approveMutation.mutate(request);
    }
  };

  const handleReject = () => {
    if (selectedRequest && rejectionReason.trim()) {
      rejectMutation.mutate({ id: selectedRequest.id, reason: rejectionReason });
    }
  };

  const openRejectModal = (request: DriverVehicleRequest) => {
    setSelectedRequest(request);
    setShowRejectModal(true);
  };

  const formatDate = (dateStr: string) => {
    return formatAdminDate(dateStr, { locale: 'en-US', mode: 'dateTimeWithYear' });
  };

  const getStatusBadge = (status: VehicleRequestStatus) => {
    const classes = {
      pending: 'bg-yellow-100 text-yellow-800',
      approved: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800',
    };
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${classes[status]}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  const getRequestTypeBadge = (type: string) => {
    const labels: Record<string, { label: string; color: string }> = {
      add: { label: 'Add Vehicle', color: 'bg-blue-100 text-blue-800' },
      update: { label: 'Update Vehicle', color: 'bg-purple-100 text-purple-800' },
      remove: { label: 'Remove Vehicle', color: 'bg-gray-100 text-gray-800' },
      link_fleet: { label: 'Link Fleet', color: 'bg-indigo-100 text-indigo-800' },
    };
    const config = labels[type] || { label: type, color: 'bg-gray-100 text-gray-800' };
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${config.color}`}>
        {config.label}
      </span>
    );
  };

  const currentRequests = activeTab === 'pending' ? pendingRequests : reviewedRequests;

  const navigate = useNavigate();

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

  const driverContextVehicleRequests = useMemo(() => {
    if (!contextDriverId) return [];
    return (allVehicleRequests ?? [])
      .filter((request) => request.driverId === contextDriverId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [allVehicleRequests, contextDriverId]);

  const getVehicleRideCount = (vehicle: Vehicle): number | null => {
    const maybeVehicle = vehicle as Vehicle & { rideCount?: number; totalTrips?: number };
    if (typeof maybeVehicle.rideCount === 'number') return maybeVehicle.rideCount;
    if (typeof maybeVehicle.totalTrips === 'number') return maybeVehicle.totalTrips;
    return null;
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h1 className="ecoride-header">
          Vehicle Requests
        </h1>
        <p className="text-xs text-gray-600">
          Review and approve driver vehicle additions, updates, and removals
        </p>
      </div>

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
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search by driver, make, plate, notes..."
              className="input rounded-full"
              style={{ paddingLeft: '2.6rem' }}
            />
            <svg className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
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

        <p className="text-xs text-gray-500">
          Showing {filteredRequests.length} request{filteredRequests.length === 1 ? '' : 's'}
        </p>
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
            className="mx-auto h-12 w-12 text-gray-400"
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
          <h3 className="mt-2 text-xs font-medium text-gray-900">
            {activeTab === 'pending' ? 'No pending requests' : 'No reviewed requests'}
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            {activeTab === 'pending'
              ? 'All vehicle requests have been processed.'
              : 'Vehicle requests you review will appear here.'}
          </p>
        </div>
      )}

      {/* Request cards */}
      {filteredRequests.length > 0 && (
        <div className="grid gap-4">
          {filteredRequests.map((request) => (
            <div
              key={request.id}
              className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-md transition-shadow"
            >
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                {/* Request info */}
                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {getRequestTypeBadge(request.requestType)}
                    {getStatusBadge(request.status)}
                    {request.isFleetVehicle && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                        Fleet Vehicle
                      </span>
                    )}
                    {/* Driver active status pill */}
                    {request.isDriverActive !== undefined && (
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${request.isDriverActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>
                        {request.isDriverActive ? 'Active Driver' : 'Inactive Driver'}
                      </span>
                    )}
                  </div>

                  {/* Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      {/* Name */}
                      <button
                        type="button"
                        onClick={() => setContextDriverId(request.driverId)}
                        className="text-left mt-1 text-sm font-semibold text-gray-900 underline decoration-transparent transition hover:text-accent-700 hover:decoration-accent-400"
                      >
                        {request.driverName || 'Unknown Driver'}
                      </button>
                      <p className="text-xs mt-1 text-gray-600">
                        Submitted {formatDate(request.createdAt)}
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
                      <span className="text-gray-500">Notes:</span>{' '}
                      <span className="text-gray-700">{request.notes}</span>
                    </div>
                  )}

                  {/* Rejection reason */}
                  {request.status === 'rejected' && request.rejectionReason && (
                    <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center">
                      <p className="text-xs text-red-800">
                        <strong>Rejection reason:</strong> {request.rejectionReason}
                      </p>
                    </div>
                  )}

                  {/* View details toggle */}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setExpandedRequestId((current) => (current === request.id ? null : request.id))}
                      className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      {expandedRequestId === request.id ? 'Hide details' : 'View details'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/drivers/${request.driverId}`)}
                      className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Open Driver Record
                    </button>
                  </div>

                  {/* Expandable details */}
                  {expandedRequestId === request.id && (
                    <div className="space-y-2 pt-1">
                      {/* Vehicle Details */}
                      {(request.make || request.vehicleCode || request.licensePlate) && (
                        <div className="bg-gray-50 rounded-lg p-4">
                          <p className="text-sm font-bold text-gray-700 mb-1">Vehicle Details</p>
                          <div className="grid grid-cols-2 gap-1 text-xs">
                            {request.vehicleCode && (
                              <div>
                                <span className="text-gray-500">Code:</span>{' '}
                                <span className="font-medium">{request.vehicleCode}</span>
                              </div>
                            )}
                            {request.make && (
                              <div>
                                <span className="text-gray-500">Make:</span>{' '}
                                <span className="font-medium">{request.make}</span>
                              </div>
                            )}
                            {request.model && (
                              <div>
                                <span className="text-gray-500">Model:</span>{' '}
                                <span className="font-medium">{request.model}</span>
                              </div>
                            )}
                            {request.year && (
                              <div>
                                <span className="text-gray-500">Year:</span>{' '}
                                <span className="font-medium">{request.year}</span>
                              </div>
                            )}
                            {request.color && (
                              <div>
                                <span className="text-gray-500">Color:</span>{' '}
                                <span className="font-medium">{request.color}</span>
                              </div>
                            )}
                            {request.licensePlate && (
                              <div>
                                <span className="text-gray-500">License:</span>{' '}
                                <span className="font-medium">{request.licensePlate}</span>
                              </div>
                            )}
                            {request.vehicleType && (
                              <div>
                                <span className="text-gray-500">Type:</span>{' '}
                                <span className="font-medium">{request.vehicleType}</span>
                              </div>
                            )}
                            {request.capacity && (
                              <div>
                                <span className="text-gray-500">Capacity:</span>{' '}
                                <span className="font-medium">{request.capacity} passengers</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Compliance Documents — COF + Insurance badges */}
                      {(request.cofPictureUrl || request.cofNumber || request.cofExpiryDate ||
                        request.insurancePictureUrl || request.insuranceNumber || request.insuranceDocumentExpiryDate) && (
                        <div>
                          {/* <h4 className="text-xs font-semibold text-gray-900 mb-2">Compliance Documents</h4> */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {/* COF */}
                            <div className="bg-gray-50 rounded-lg px-4 pt-3 pb-4">
                              <p className="text-sm font-bold text-gray-700 mb-1">Certificate of Fitness</p>
                              {request.cofNumber || request.cofExpiryDate ? (
                                <div className="text-xs text-gray-500 space-y-1 mb-2">
                                  {request.cofNumber && <p>Number: <span className="font-medium text-gray-700">{request.cofNumber}</span></p>}
                                  {request.cofExpiryDate && (
                                    <p>
                                      Expires:{' '}
                                      <span className={`font-medium ${new Date(request.cofExpiryDate) < new Date() ? 'text-red-600' : new Date(request.cofExpiryDate) < new Date(Date.now() + 60 * 86400_000) ? 'text-amber-600' : 'text-gray-700'}`}>
                                        {new Date(request.cofExpiryDate).toLocaleDateString()}
                                      </span>
                                    </p>
                                  )}
                                </div>
                              ) : null}
                              <DocImagePreview src={request.cofPictureUrl} alt="Certificate of Fitness" />
                              {request.cofPictureUrl && (
                                <a href={request.cofPictureUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs text-blue-600 underline hover:text-blue-800">
                                  View full document
                                </a>
                              )}
                            </div>

                            {/* Insurance */}
                            <div className="bg-gray-50 rounded-lg p-3">
                              <p className="text-sm font-bold text-gray-700 mb-1">Insurance Badge {request.insuranceProvider && <span>Provider: <span className="font-bold text-gray-700">{request.insuranceProvider}</span></span>}</p>
                              {(request.insuranceNumber || request.insuranceDocumentExpiryDate) ? (
                                <div className="text-xs text-gray-500 space-y-1 mb-2">
                                  {request.insuranceNumber && 
                                    <p>
                                      Number: <span className="font-medium text-gray-700">{request.insuranceNumber}</span>
                                    </p>}
                                  {request.insuranceDocumentExpiryDate && (
                                    <p>
                                      Expires:{' '}
                                      <span className={`font-medium ${new Date(request.insuranceDocumentExpiryDate) < new Date() ? 'text-red-600' : new Date(request.insuranceDocumentExpiryDate) < new Date(Date.now() + 60 * 86400_000) ? 'text-amber-600' : 'text-gray-700'}`}>
                                        {new Date(request.insuranceDocumentExpiryDate).toLocaleDateString()}
                                      </span>
                                    </p>
                                  )}
                                </div>
                              ) : null}
                              <DocImagePreview src={request.insurancePictureUrl} alt="Insurance Badge" />
                              {request.insurancePictureUrl && (
                                <a href={request.insurancePictureUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs text-blue-600 underline hover:text-blue-800">
                                  View full document
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Reviewed info */}
                      {request.reviewedAt && (
                        <p className="text-xs text-gray-500">
                          Reviewed {formatDate(request.reviewedAt)}
                          {request.reviewedByName && ` by ${request.reviewedByName}`}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions */}
                {request.status === 'pending' && (
                  <div className="flex gap-2 lg:flex-col">
                    <button
                      onClick={() => handleApprove(request)}
                      disabled={approveMutation.isPending}
                      className="flex-1 lg:flex-none px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium text-xs"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => openRejectModal(request)}
                      disabled={rejectMutation.isPending}
                      className="flex-1 lg:flex-none px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 font-medium text-xs"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => setInspectionTarget({ driverId: request.driverId, driverName: request.driverName })}
                      className="flex-1 lg:flex-none rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      Schedule Inspection
                    </button>
                  </div>
                )}

                {request.status === 'approved' && (
                  <div className="flex gap-2 lg:flex-col">
                    <button
                      onClick={() => setInspectionTarget({ driverId: request.driverId, driverName: request.driverName })}
                      className="flex-1 lg:flex-none rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      Schedule Inspection
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reject Modal */}
      {showRejectModal && selectedRequest && createPortal(
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => {
            setShowRejectModal(false);
            setRejectionReason('');
            setSelectedRequest(null);
          }}
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-4 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Reject Request</h3>
            <p className="text-xs text-gray-600 mb-4">
              Please provide a reason for rejecting this {selectedRequest.requestType} request from{' '}
              {selectedRequest.driverName || 'the driver'}.
            </p>
            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Enter rejection reason..."
              rows={4}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-accent-500 focus:border-accent-500"
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectionReason('');
                  setSelectedRequest(null);
                }}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={!rejectionReason.trim() || rejectMutation.isPending}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 font-medium text-xs"
              >
                {rejectMutation.isPending ? 'Rejecting...' : 'Reject'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/*  Scheduling panel */}
      {inspectionTarget && createPortal(
        <SchedulingPanel
          driverIds={[inspectionTarget.driverId]}
          driverNames={inspectionTarget.driverName ? [inspectionTarget.driverName] : undefined}
          onClose={() => setInspectionTarget(null)}
          onScheduled={() => setInspectionTarget(null)}
        />,
        document.body
      )}

      {/*  The actual modal */}
      {contextDriverId && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[210] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setContextDriverId(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Driver Context</p>
                <h3 className="text-xl font-semibold text-gray-900">{contextDriver?.fullName || 'Loading driver...'}</h3>
                {contextDriver && (
                  <p className="text-xs text-gray-600">
                    {contextDriver.email} • {contextDriver.phone || 'No phone'}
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

            {contextDriverLoading && <p className="text-xs text-gray-600">Loading driver context...</p>}

            {contextDriverError && (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                Failed to load driver context: {(contextDriverError as Error).message || 'Unknown error'}
              </p>
            )}

            {/* Returned JSX */}
            {contextDriver && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">Driver Status</p>
                    <p className="text-sm font-semibold text-gray-900">{contextDriver.status}</p>
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">Total Rides (Driver)</p>
                    <p className="text-sm font-semibold text-gray-900">{contextDriver.totalTrips.toLocaleString()}</p>
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">Cars Owned/Driven</p>
                    <p className="text-sm font-semibold text-gray-900">{contextDriver.vehicles.length}</p>
                  </div>
                </div>

                {/* Owned/Driven Cars */}
                <div className="rounded-lg">
                  <h4 className="mb-2 text-sm font-semibold text-gray-900">Owned/Driven Cars</h4>
                  {contextDriver.vehicles.length === 0 ? (
                    <p className="text-xs text-gray-500">No registered vehicles found for this driver.</p>
                  ) : (
                    <div className="space-y-2">
                      {contextDriver.vehicles.map((vehicle) => {
                        const rideCount = getVehicleRideCount(vehicle);
                        return (
                          <div key={vehicle.id} className="rounded-md border border-gray-200 bg-gray-50 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-medium text-gray-900">
                                {vehicle.year} {vehicle.make} {vehicle.model} • {vehicle.licensePlate}
                              </p>
                              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${vehicle.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'}`}>
                                {vehicle.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-gray-600">
                              Type: {vehicle.vehicleType} • Capacity: {vehicle.capacity}
                              {rideCount !== null ? ` • Rides on this car: ${rideCount}` : ' • Rides on this car: unavailable in current API payload'}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                    
                {/* Vehicle request history */}
                <div className="rounded-lg">
                  <h4 className="mb-2 text-sm font-semibold text-gray-900">Vehicle Request History</h4>
                  {driverContextVehicleRequests.length === 0 ? (
                    <p className="text-xs text-gray-500">No vehicle requests found for this driver.</p>
                  ) : (
                    <div className="space-y-2">
                      {driverContextVehicleRequests.slice(0, 8).map((request) => (
                        <div key={request.id} className="rounded-md border border-gray-200 bg-gray-50 p-3">
                          <p className="text-xs font-medium text-gray-900">
                            {request.requestType.toUpperCase()} • {request.status.toUpperCase()} • {formatDate(request.createdAt)}
                          </p>
                          <p className="mt-1 text-xs text-gray-600">
                            {request.make || 'Unknown make'} {request.model || ''} {request.licensePlate ? `• ${request.licensePlate}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
