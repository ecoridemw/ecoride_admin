import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  getDrivers,
  approveDriver,
  rejectDriver,
  getPendingDocuments,
  approveDocument,
  getCorporateDriverRequests,
  reviewCorporateDriverRequest,
} from '../api';
import { useAuth } from '../context/auth-context';
import type { CorporateDriverRequest } from '../types';
import { formatDate as formatAdminDate } from '../utils/formatters';

type TabType = 'drivers' | 'documents' | 'corporate';

export default function PendingDriversPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = user?.adminRole === 'super_admin';
  const canReviewCorporate = user?.adminRole === 'super_admin' || user?.adminRole === 'admin';
  const [activeTab, setActiveTab] = useState<TabType>('drivers');

  const [rejectingDriverId, setRejectingDriverId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [error, setError] = useState('');

  const [rejectingDocId, setRejectingDocId] = useState<string | null>(null);
  const [docRejectReason, setDocRejectReason] = useState('');
  const [docError, setDocError] = useState('');

  const [rejectingCorporateId, setRejectingCorporateId] = useState<string | null>(null);
  const [corporateRejectReason, setCorporateRejectReason] = useState('');
  const [corporateError, setCorporateError] = useState('');

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ['pendingDrivers'],
    queryFn: () => getDrivers({ approvalStatus: 'pending_approval', pageSize: 50 }),
    refetchInterval: 30000,
  });

  const { data: docsData, isLoading: docsLoading, error: docsLoadError } = useQuery({
    queryKey: ['pendingDocuments'],
    queryFn: () => getPendingDocuments(),
    refetchInterval: 30000,
  });

  const {
    data: corporateData,
    isLoading: corporateLoading,
    error: corporateLoadError,
  } = useQuery({
    queryKey: ['corporateDriverRequests', 'pending'],
    queryFn: () => getCorporateDriverRequests({ status: 'pending', pageSize: 50 }),
    refetchInterval: 30000,
  });

  const approveMutation = useMutation({
    mutationFn: approveDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pendingDrivers'] });
      queryClient.invalidateQueries({ queryKey: ['adminStats'] });
      setError('');
    },
    onError: (err: Error) => setError(err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectDriver(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pendingDrivers'] });
      queryClient.invalidateQueries({ queryKey: ['adminStats'] });
      setRejectingDriverId(null);
      setRejectReason('');
      setError('');
    },
    onError: (err: Error) => setError(err.message),
  });

  const approveDocMutation = useMutation({
    mutationFn: (variables: { id: string; approved: boolean; rejectionReason?: string }) =>
      approveDocument(variables.id, { approved: variables.approved, rejectionReason: variables.rejectionReason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pendingDocuments'] });
      queryClient.invalidateQueries({ queryKey: ['adminStats'] });
      setRejectingDocId(null);
      setDocRejectReason('');
      setDocError('');
    },
    onError: (err: Error) => setDocError(err.message),
  });

  const reviewCorporateMutation = useMutation({
    mutationFn: ({ id, approved, rejectionReason }: { id: string; approved: boolean; rejectionReason?: string }) =>
      reviewCorporateDriverRequest(id, { approved, rejectionReason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['corporateDriverRequests'] });
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      queryClient.invalidateQueries({ queryKey: ['adminStats'] });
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
    rejectMutation.mutate({ id: driverId, reason: rejectReason });
  };

  const handleApproveDocument = (docId: string) => {
    if (confirm('Approve this document?')) {
      approveDocMutation.mutate({ id: docId, approved: true });
    }
  };

  const handleRejectDocument = (docId: string) => {
    if (!docRejectReason.trim()) {
      setDocError('Please provide a reason for rejection');
      return;
    }
    approveDocMutation.mutate({ id: docId, approved: false, rejectionReason: docRejectReason });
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

  const formatDateTime = (value: string) =>
    formatAdminDate(value, { locale: 'en-US', mode: 'dateTimeWithYear' });

  if (loadError && activeTab === 'drivers') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-600">Failed to load pending drivers</p>
      </div>
    );
  }

  if (docsLoadError && activeTab === 'documents') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-600">Failed to load pending documents</p>
      </div>
    );
  }

  if (corporateLoadError && activeTab === 'corporate') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-600">Failed to load pending corporate driver requests</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-base md:text-xl font-bold text-gray-900">Pending Driver Approvals</h1>
        <p className="text-xs text-gray-600">Review driver registrations, compliance documents, and corporate driver enrolment requests</p>
      </div>

      <div className="mb-6 border-none border-gray-200">
        <div className="flex gap-3 pb-3">
          <button
            onClick={() => setActiveTab('drivers')}
            className={`inline-flex items-center rounded-full border px-4 py-3 font-medium text-xs transition-colors ${
              activeTab === 'drivers'
                ? 'border-primary-600 bg-primary-50 text-primary-700'
                : 'border-transparent text-gray-600 hover:border-gray-200 hover:bg-white hover:text-gray-900'
            }`}
          >
            Driver Accounts
            {(data?.totalCount || 0) > 0 && (
              <span className="ml-2 inline-flex items-center justify-center w-6 h-6 text-xs font-semibold leading-none text-white bg-green-500 rounded-full">
                {data?.totalCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('documents')}
            className={`inline-flex items-center rounded-full border px-4 py-3 font-medium text-xs transition-colors ${
              activeTab === 'documents'
                ? 'border-primary-600 bg-primary-50 text-primary-700'
                : 'border-transparent text-gray-600 hover:border-gray-200 hover:bg-white hover:text-gray-900'
            }`}
          >
            Compliance Documents
            {(docsData?.length || 0) > 0 && (
              <span className="ml-2 inline-flex items-center justify-center w-6 h-6 text-xs font-semibold leading-none text-white bg-green-500 rounded-full">
                {docsData?.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('corporate')}
            className={`inline-flex items-center rounded-full border px-4 py-3 font-medium text-xs transition-colors ${
              activeTab === 'corporate'
                ? 'border-primary-600 bg-primary-50 text-primary-700'
                : 'border-transparent text-gray-600 hover:border-gray-200 hover:bg-white hover:text-gray-900'
            }`}
          >
            Corporate Driver Enrolment
            {(corporateData?.total || 0) > 0 && (
              <span className="ml-2 inline-flex items-center justify-center w-6 h-6 text-xs font-semibold leading-none text-white bg-green-500 rounded-full">
                {corporateData?.total}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'drivers' && (
        <div>
          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">{error}</p>
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : data?.drivers.length === 0 ? (
            <div className="card text-center py-12">
              <svg
                className="mx-auto h-12 w-12 text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <h3 className="mt-2 text-base font-medium text-gray-900">All caught up!</h3>
              <p className="mt-1 text-gray-500">No pending driver approvals at this time.</p>
              <div className="mt-6">
                <Link to="/drivers" className="btn-secondary">
                  View All Drivers
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {data?.drivers.map((driver) => (
                <div key={driver.id} className="card">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-4">
                      <div className="w-14 h-14 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0">
                        {driver.profilePictureUrl ? (
                          <img
                            src={driver.profilePictureUrl}
                            alt=""
                            className="w-14 h-14 rounded-full object-cover"
                          />
                        ) : (
                          <span className="text-primary-700 font-medium text-base">
                            {driver.fullName
                              .split(' ')
                              .map((n) => n[0])
                              .join('')}
                          </span>
                        )}
                      </div>
                      <div>
                        <Link
                          to={`/drivers/${driver.id}`}
                          className="text-base font-semibold text-gray-900 hover:text-primary-600"
                        >
                          {driver.fullName}
                        </Link>
                        <div className="text-xs text-gray-500 mt-1">
                          <span>{driver.email}</span>
                          {driver.phone && <span className="ml-3">{driver.phone}</span>}
                        </div>
                        <div className="flex flex-wrap items-center gap-4 mt-3 text-xs">
                          <div>
                            <span className="text-gray-500">National ID:</span>{' '}
                            <span className="font-mono text-gray-900">{driver.nationalId || 'Not provided'}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">License:</span>{' '}
                            <span className="font-mono text-gray-900">{driver.licenseNumber}</span>
                          </div>
                          <div>
                            <span className="text-gray-500">Registered:</span>{' '}
                            <span className="text-gray-900 font-medium">{driver.registeredAtSast}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Link to={`/drivers/${driver.id}`} className="btn-blue text-xs">
                        View Details
                      </Link>
                      {isSuperAdmin ? (
                        <>
                          <button
                            onClick={() => {
                              if (
                                confirm(
                                  `Approve ${driver.fullName}? They will be able to log in and accept rides.`
                                )
                              ) {
                                approveMutation.mutate(driver.id);
                              }
                            }}
                            className="btn-green text-xs"
                            disabled={approveMutation.isPending}
                          >
                            {approveMutation.isPending ? 'Approving...' : 'Approve'}
                          </button>
                          <button
                            onClick={() => setRejectingDriverId(driver.id)}
                            className="btn-danger text-xs"
                          >
                            Reject
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-gray-500">Super admin approval required</span>
                      )}
                    </div>
                  </div>

                  {rejectingDriverId === driver.id && (
                    <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                      <h4 className="font-medium text-red-800 mb-2">Reject {driver.fullName}</h4>
                      <p className="text-xs text-red-600 mb-3">
                        Please provide a reason for rejecting this registration. This will be sent to the driver.
                      </p>
                      <textarea
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        className="input w-full h-24 resize-none mb-3"
                        placeholder="Enter rejection reason..."
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => {
                            setRejectingDriverId(null);
                            setRejectReason('');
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
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'documents' && (
        <div>
          {docError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">{docError}</p>
            </div>
          )}

          {docsLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : docsData?.length === 0 ? (
            <div className="card text-center py-12">
              <svg
                className="mx-auto h-12 w-12 text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <h3 className="mt-2 text-base font-medium text-gray-900">All caught up!</h3>
              <p className="mt-1 text-gray-500">No pending compliance documents at this time.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {docsData?.map((doc) => (
                <div key={doc.id} className="card flex flex-col">
                  <div className="mb-4">
                    {doc.documentType === 'cof' && doc.cofPictureUrl ? (
                      <div className="relative">
                        <img
                          src={doc.cofPictureUrl}
                          alt="COF Document"
                          className="w-full h-40 object-cover rounded-lg bg-gray-100"
                        />
                        <a
                          href={doc.cofPictureUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 text-primary-600 text-xs font-medium hover:text-primary-700 inline-flex items-center gap-1"
                        >
                          View COF Document
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4m-4-4l-8 8m0 0l8-8"
                            />
                          </svg>
                        </a>
                      </div>
                    ) : doc.documentType === 'insurance' && doc.insurancePictureUrl ? (
                      <div className="relative">
                        <img
                          src={doc.insurancePictureUrl}
                          alt="Insurance Document"
                          className="w-full h-40 object-cover rounded-lg bg-gray-100"
                        />
                        <a
                          href={doc.insurancePictureUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 text-primary-600 text-xs font-medium hover:text-primary-700 inline-flex items-center gap-1"
                        >
                          View Insurance Document
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4m-4-4l-8 8m0 0l8-8"
                            />
                          </svg>
                        </a>
                      </div>
                    ) : (
                      <div className="w-full h-40 bg-gray-100 rounded-lg flex items-center justify-center">
                        <span className="text-gray-400 text-xs">No image available</span>
                      </div>
                    )}
                  </div>

                  <div className="flex-grow">
                    <div className="mb-3">
                      <span
                        className={`inline-block px-2 py-1 rounded text-xs font-semibold text-white ${
                          doc.documentType === 'cof' ? 'bg-blue-500' : 'bg-green-500'
                        }`}
                      >
                        {doc.documentType === 'cof' ? 'Certificate of Fitness' : 'Insurance'}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div>
                        <p className="text-gray-500 text-xs uppercase tracking-wide">Driver Name</p>
                        <p className="font-medium text-gray-900">{doc.driverName}</p>
                      </div>

                      <div>
                        <p className="text-gray-500 text-xs uppercase tracking-wide">Vehicle</p>
                        <p className="font-medium text-gray-900">
                          {doc.vehicleMakeModel}
                          {doc.vehiclePlateNumber && <span className="text-xs text-gray-600"> • {doc.vehiclePlateNumber}</span>}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div>
                          <p className="text-gray-500 text-xs uppercase tracking-wide">Submitted</p>
                          <p className="text-gray-900">
                            {new Date((doc as any).createdAt || new Date()).toLocaleDateString()}
                          </p>
                        </div>
                        {(doc.cofExpiryDate || doc.insuranceExpiryDate) && (
                          <div>
                            <p className="text-gray-500 text-xs uppercase tracking-wide">Expires</p>
                            <p className="text-gray-900">
                              {new Date((doc.cofExpiryDate || doc.insuranceExpiryDate) as string).toLocaleDateString()}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-gray-200">
                    {isSuperAdmin ? (
                      <>
                        <div className="flex gap-2 mb-3">
                          <button
                            onClick={() => handleApproveDocument(doc.id)}
                            disabled={approveDocMutation.isPending}
                            className="flex-1 btn-primary text-xs"
                          >
                            {approveDocMutation.isPending ? 'Approving...' : 'Approve'}
                          </button>
                          <button
                            onClick={() => setRejectingDocId(doc.id)}
                            disabled={approveDocMutation.isPending}
                            className="flex-1 btn-danger text-xs"
                          >
                            Reject
                          </button>
                        </div>

                        {rejectingDocId === doc.id && (
                          <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                            <p className="text-xs text-red-600 mb-2">Provide a reason for rejection:</p>
                            <textarea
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
                                onClick={() => handleRejectDocument(doc.id)}
                                disabled={approveDocMutation.isPending || !docRejectReason.trim()}
                                className="flex-1 btn-danger text-xs"
                              >
                                {approveDocMutation.isPending ? 'Rejecting...' : 'Confirm'}
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-gray-500 text-center">Super admin approval required</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'corporate' && (
        <div>
          {corporateError && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">{corporateError}</p>
            </div>
          )}

          {corporateLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : corporateData?.requests.length === 0 ? (
            <div className="card text-center py-12">
              <svg
                className="mx-auto h-12 w-12 text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <h3 className="mt-2 text-base font-medium text-gray-900">All caught up!</h3>
              <p className="mt-1 text-gray-500">No pending corporate driver enrolment requests at this time.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {corporateData?.requests.map((request: CorporateDriverRequest) => (
                <div key={request.id} className="card">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                          Corporate driver enrolment request
                        </span>
                        <span className="inline-flex items-center rounded-full bg-yellow-100 px-2 py-1 text-xs font-medium text-yellow-800">
                          Pending
                        </span>
                      </div>

                      <div className="mt-3">
                        <Link
                          to={`/drivers/${request.driverId}`}
                          className="text-base font-semibold text-gray-900 hover:text-primary-600"
                        >
                          {request.driverName}
                        </Link>
                        <div className="mt-1 text-xs text-gray-500">
                          {request.driverEmail && <span>{request.driverEmail}</span>}
                          {request.driverPhone && <span className="ml-3">{request.driverPhone}</span>}
                        </div>
                      </div>

                      <div className="mt-3 grid gap-2 text-xs text-gray-700 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <span className="text-gray-500">License:</span>{' '}
                          <span className="font-mono">{request.licenseNumber}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Submitted:</span>{' '}
                          <span className="font-medium">{formatDateTime(request.createdAt)}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Terms:</span>{' '}
                          <span className="font-medium">{request.termsAccepted ? 'Accepted' : 'Missing'}</span>
                        </div>
                        <div>
                          <span className="text-gray-500">Current flag:</span>{' '}
                          <span className="font-medium">{request.isCorporateDriver ? 'Enabled' : 'Disabled'}</span>
                        </div>
                      </div>

                      {request.notes && (
                        <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                          <span className="font-medium text-gray-900">Driver note:</span> {request.notes}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Link to={`/drivers/${request.driverId}`} className="btn-secondary text-xs">
                        View Driver
                      </Link>
                      {canReviewCorporate ? (
                        <>
                          <button
                            onClick={() => {
                              if (
                                confirm(
                                  `Approve corporate driver enrolment for ${request.driverName}? This will enable corporate trips on the driver's profile.`
                                )
                              ) {
                                reviewCorporateMutation.mutate({ id: request.id, approved: true });
                              }
                            }}
                            className="btn-primary text-xs"
                            disabled={reviewCorporateMutation.isPending}
                          >
                            {reviewCorporateMutation.isPending ? 'Approving...' : 'Approve'}
                          </button>
                          <button
                            onClick={() => setRejectingCorporateId(request.id)}
                            className="btn-danger text-xs"
                          >
                            Reject
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-gray-500">Admin approval required</span>
                      )}
                    </div>
                  </div>

                  {rejectingCorporateId === request.id && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                      <h4 className="mb-2 font-medium text-red-800">Reject {request.driverName}</h4>
                      <p className="mb-3 text-xs text-red-600">
                        Provide a reason. The driver must wait 7 days before resubmitting after rejection.
                      </p>
                      <textarea
                        value={corporateRejectReason}
                        onChange={(e) => setCorporateRejectReason(e.target.value)}
                        className="input mb-3 h-24 w-full resize-none"
                        placeholder="Enter rejection reason..."
                      />
                      <div className="flex justify-end gap-2">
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
                          disabled={reviewCorporateMutation.isPending || !corporateRejectReason.trim()}
                        >
                          {reviewCorporateMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

