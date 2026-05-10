import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  getDrivers,
  approveDriver,
  rejectDriver,
  getPendingDocuments,
  approveDocument,
  getCorporateDriverRequests,
  reviewCorporateDriverRequest,
  batchApproveDrivers,
  downloadDriverBatchReportZip,
} from '../api';
import { DateInputField, ResponsiveDataSurface, ScrollableTabNav, type ScrollableTabNavItem } from '../components';
import { SchedulingPanel } from '../components/scheduling-panel';
import { useAuth } from '../context/auth-context';
import type { CorporateDriverRequest } from '../types';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';
import { hasAnyAdminTier, hasAdminTier } from '../utils/admin-access';
import { formatDate as formatAdminDate } from '../utils/formatters';

type TabType = 'drivers' | 'documents' | 'corporate';

export default function PendingDriversPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const canReviewCorporate = hasAnyAdminTier(user, ['super_admin', 'admin']);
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

  // Batch selection
  const location = useLocation();
  const [selectedDriverIds, setSelectedDriverIds] = useState<Set<string>>(() => {
    const addToBatch = (location.state as { addToBatch?: string } | null)?.addToBatch;
    return addToBatch ? new Set([addToBatch]) : new Set();
  });
  const [showBatchRejectModal, setShowBatchRejectModal] = useState(false);
  const [batchRejectReason, setBatchRejectReason] = useState('');
  const [batchError, setBatchError] = useState('');
  const [batchSuccess, setBatchSuccess] = useState('');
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

  const activeTabRefetchInterval = {
    drivers: activeTab === 'drivers' ? adminPollingTiers.queue : false,
    documents: activeTab === 'documents' ? adminPollingTiers.queue : false,
    corporate: activeTab === 'corporate' ? adminPollingTiers.queue : false,
  } as const;

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: adminQueryKeys.drivers.pending,
    queryFn: () => getDrivers({ approvalStatus: 'pending_approval', pageSize: 50 }),
    refetchInterval: activeTabRefetchInterval.drivers,
  });

  const { data: docsData, isLoading: docsLoading, error: docsLoadError } = useQuery({
    queryKey: adminQueryKeys.compliance.pendingDocuments,
    queryFn: () => getPendingDocuments(),
    refetchInterval: activeTabRefetchInterval.documents,
  });

  const {
    data: corporateData,
    isLoading: corporateLoading,
    error: corporateLoadError,
  } = useQuery({
    queryKey: adminQueryKeys.corporate.requestsByStatus('pending'),
    queryFn: () => getCorporateDriverRequests({ status: 'pending', pageSize: 50 }),
    refetchInterval: activeTabRefetchInterval.corporate,
  });

  const approveMutation = useMutation({
    mutationFn: approveDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.pending });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
      setError('');
    },
    onError: (err: Error) => setError(err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectDriver(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.pending });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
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
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.compliance.pendingDocuments });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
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
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporate.requests });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.all });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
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

  const batchApproveMutation = useMutation({
    mutationFn: () => batchApproveDrivers({ driverIds: Array.from(selectedDriverIds), approved: true }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.pending });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
      setBatchSuccess(`Approved ${result.totalSucceeded} driver${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`);
      setSelectedDriverIds(new Set());
      setBatchError('');
    },
    onError: (err: Error) => setBatchError(err.message),
  });

  const batchRejectMutation = useMutation({
    mutationFn: () => batchApproveDrivers({ driverIds: Array.from(selectedDriverIds), approved: false, rejectionReason: batchRejectReason }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.pending });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
      setBatchSuccess(`Rejected ${result.totalSucceeded} driver${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`);
      setSelectedDriverIds(new Set());
      setBatchRejectReason('');
      setShowBatchRejectModal(false);
      setBatchError('');
    },
    onError: (err: Error) => setBatchError(err.message),
  });

  const handleBatchPrintReports = async () => {
    try {
      await downloadDriverBatchReportZip(Array.from(selectedDriverIds));
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : 'Failed to download reports.');
    }
  };

  const toggleDriverSelection = (id: string) => {
    setSelectedDriverIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const allIds = filteredDrivers.map((driver) => driver.id);
    if (allIds.every(id => selectedDriverIds.has(id))) {
      setSelectedDriverIds(new Set());
    } else {
      setSelectedDriverIds(new Set(allIds));
    }
  };

  const formatDateTime = (value: string) =>
    formatAdminDate(value, { locale: 'en-US', mode: 'dateTimeWithYear' });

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

  const filteredDrivers = useMemo(() => {
    const drivers = data?.drivers ?? [];
    return drivers.filter((driver) => {
      if (!isDateInRange(driver.createdAt)) return false;
      if (!normalizedSearch) return true;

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

      return searchableText.includes(normalizedSearch);
    });
  }, [data?.drivers, normalizedSearch, fromBoundary, toBoundary]);

  const filteredDocuments = useMemo(() => {
    const documents = docsData ?? [];
    return documents.filter((doc) => {
      if (!isDateInRange((doc as { createdAt?: string }).createdAt)) return false;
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

  const filteredCorporateRequests = useMemo(() => {
    const requests = corporateData?.requests ?? [];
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
  }, [corporateData?.requests, normalizedSearch, fromBoundary, toBoundary]);

  const pendingDriverCount = data?.totalCount ?? 0;
  const pendingDocumentCount = docsData?.length ?? 0;
  const pendingCorporateCount = corporateData?.total ?? 0;
  // Scrollable Tabs
  const tabs: ScrollableTabNavItem<TabType>[] = [
    {
      value: 'drivers',
      label: 'Driver Accounts',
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
  ];

  const getDriverInitials = (fullName: string) =>
    fullName
      .split(' ')
      .map((name) => name[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

  const renderDocumentPill = (label: string, href?: string | null) => {
    const isEnabled = Boolean(href);

    return isEnabled ? (
      <a
        href={href!}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-xs font-medium text-primary-700 transition-colors hover:border-primary-300 hover:bg-primary-100 dark:border-[var(--admin-dark-border)] dark:bg-transparent dark:text-white dark:hover:bg-white/5"
      >
        {label}
      </a>
    ) : (
      <span
        className="inline-flex cursor-not-allowed items-center rounded-full border border-gray-200 bg-gray-100 px-3 py-1 text-xs font-medium text-gray-400 dark:border-[var(--admin-dark-border)] dark:bg-transparent dark:text-white/60"
        aria-disabled="true"
      >
        {label}
      </span>
    );
  };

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
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h1 className="ecoride-header">Pending Driver Approvals</h1>
        <p className="text-xs text-gray-600">Review driver registrations, compliance documents, and corporate driver enrolment requests</p>
      </div>

      {/* Scrollable Tabs */}
      <div className="mb-2 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <ScrollableTabNav
          className="flex-1"
          items={tabs}
          activeValue={activeTab}
          onChange={setActiveTab}
        />
      </div>

      <div className="mb-4 flex w-full flex-col gap-2">
        <div className="flex flex-col gap-2 md:flex-row md:items-end">
          <form
            onSubmit={(event) => event.preventDefault()}
            className="w-full md:flex-1"
          >
            <div className="relative w-full">
              <input
                type="text"
                placeholder="Search by name, email, phone, document, or license..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="input rounded-full"
                style={{ paddingLeft: '2.6rem' }}
              />
              <svg className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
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
              <p className="text-xs text-red-600">{error}</p>
            </div>
          )}

          {batchError && (
            <div className="mb-2 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">{batchError}</p>
            </div>
          )}

          {batchSuccess && (
            <div className="mb-2 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between">
              <p className="text-xs text-green-700">{batchSuccess}</p>
              <button onClick={() => setBatchSuccess('')} className="text-green-600 hover:text-green-800 text-xs ml-4">Dismiss</button>
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredDrivers.length === 0 ? (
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
              <div className="my-4">
                <Link to="/drivers" className="btn-secondary">
                  View All Drivers
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Select-all bar (only for super admins when drivers exist) */}
              {isSuperAdmin && filteredDrivers.length > 0 && (
                <div className="mb-3 flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300"
                      checked={filteredDrivers.length > 0 && filteredDrivers.every((driver) => selectedDriverIds.has(driver.id))}
                      onChange={toggleSelectAll}
                    />
                    Select all {filteredDrivers.length} drivers
                  </label>
                  {selectedDriverIds.size > 0 && (
                    <span className="text-xs text-blue-600 dark:text-blue-400">{selectedDriverIds.size} selected</span>
                  )}
                </div>
              )}

              {/* Batch action bar */}
              {isSuperAdmin && selectedDriverIds.size > 0 && (
                <div className="mb-2 relative left-0 right-0 z-30 border border-gray-200 bg-white px-4 py-3 shadow-lg dark:border-gray-700 dark:bg-gray-900">
                  <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-3">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      {selectedDriverIds.size} driver{selectedDriverIds.size !== 1 ? 's' : ''} selected
                    </span>
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <button
                        onClick={() => {
                          if (confirm(`Approve all ${selectedDriverIds.size} selected drivers?`)) {
                            batchApproveMutation.mutate();
                          }
                        }}
                        disabled={batchApproveMutation.isPending}
                        className="btn-green text-xs"
                      >
                        {batchApproveMutation.isPending ? 'Approving…' : 'Approve All'}
                      </button>
                      <button
                        onClick={() => setShowSchedulingPanel(true)}
                        className="btn-blue text-xs"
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
                      className="ml-auto text-xs text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 text-right"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}


            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobileClassName="space-y-4"
              desktopClassName="space-y-4"
              mobile={filteredDrivers.map((driver) => (
                <div key={driver.id} className={`card ${selectedDriverIds.has(driver.id) ? 'ring-2 ring-blue-500' : ''}`}>
                  <div className="flex items-center gap-3">
                    {isSuperAdmin && (
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 rounded border-gray-300"
                        checked={selectedDriverIds.has(driver.id)}
                        onChange={() => toggleDriverSelection(driver.id)}
                        aria-label={`Select ${driver.fullName}`}
                      />
                    )}
                    <Link
                      to={`/drivers/${driver.id}`}
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary-100"
                      aria-label={`View ${driver.fullName}`}
                    >
                      {driver.profilePictureUrl ? (
                        <img src={driver.profilePictureUrl} alt="" className="h-16 w-16 rounded-full object-cover" />
                      ) : (
                        <span className="text-sm font-medium text-primary-700">{getDriverInitials(driver.fullName)}</span>
                      )}
                    </Link>

                    <div className="min-w-0 flex flex-1 flex-col justify-center">
                      <Link to={`/drivers/${driver.id}`} state={{ driverIds: filteredDrivers.map((item) => item.id) }} className="block text-sm font-semibold text-gray-900 hover:text-primary-600">
                        {driver.fullName}
                      </Link>
                      <p className="mt-1 text-xs text-gray-500">Pending account review</p>
                      <Link to={`/drivers/${driver.id}`} state={{ driverIds: filteredDrivers.map((item) => item.id) }} className="btn-secondary inline-flex items-center justify-center self-start text-xs">
                        View Details
                      </Link>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-2">
                    <div>
                      <p className="admin-mobile-stat-label">Email</p>
                      <p className="admin-mobile-stat-value break-all font-mono">{driver.email}</p>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">Phone Number</p>
                      <p className="admin-mobile-stat-value break-all font-mono">{driver.phone}</p>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <p className="admin-mobile-stat-label">National ID/Passport</p>
                        <p className="admin-mobile-stat-value break-all font-mono">{driver.nationalId || 'Not provided'}</p>
                      </div>
                      <div>
                        <p className="admin-mobile-stat-label">Driver's License</p>
                        <p className="admin-mobile-stat-value break-all font-mono">{driver.licenseNumber}</p>
                      </div>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">Registered</p>
                      <p className="admin-mobile-stat-value font-medium">{driver.registeredAtSast || formatDateTime(driver.createdAt)}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {renderDocumentPill("Driver's License", driver.licenseUrl)}
                    {renderDocumentPill('Insurance Badge', driver.insurancePictureUrl)}
                    {renderDocumentPill('COF Badge', driver.cofPictureUrl)}
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2 border-t border-gray-100 pt-3">
                    {isSuperAdmin ? (
                      <div className="grid grid-cols-2 gap-2">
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
                      </div>
                    ) : (
                      <span className="text-xs text-gray-500">Super admin approval required</span>
                    )}
                  </div>

                  {rejectingDriverId === driver.id && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                      <h4 className="mb-2 font-medium text-red-800">Reject {driver.fullName}</h4>
                      <p className="mb-3 text-xs text-red-600">
                        Please provide a reason for rejecting this registration. This will be sent to the driver.
                      </p>
                      <textarea
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        className="input mb-3 h-24 w-full resize-none"
                        placeholder="Enter rejection reason..."
                      />
                      <div className="grid grid-cols-2 gap-2">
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
              desktop={filteredDrivers.map((driver) => (
                <div key={driver.id} className={`card ${selectedDriverIds.has(driver.id) ? 'ring-2 ring-blue-500' : ''}`}>
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                        {isSuperAdmin && (
                          <input
                            type="checkbox"
                            className="mt-1 h-4 w-4 shrink-0 rounded border-gray-300"
                            checked={selectedDriverIds.has(driver.id)}
                            onChange={() => toggleDriverSelection(driver.id)}
                            aria-label={`Select ${driver.fullName}`}
                          />
                        )}
                        <Link
                          to={`/drivers/${driver.id}`}
                          className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-full bg-primary-100"
                          aria-label={`View ${driver.fullName}`}
                        >
                          {driver.profilePictureUrl ? (
                            <img src={driver.profilePictureUrl} alt="" className="h-20 w-20 rounded-full object-cover" />
                          ) : (
                            <span className="text-base font-medium text-primary-700">{getDriverInitials(driver.fullName)}</span>
                          )}
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/drivers/${driver.id}`}
                            className="text-base font-semibold text-gray-900 hover:text-primary-600"
                          >
                            {driver.fullName}
                          </Link>
                          <div className="mt-2 grid gap-2 text-xs text-gray-700 lg:grid-cols-2">
                            <div>
                              <span className="text-gray-500">Email:</span>{' '}
                              <span className="break-all font-mono text-gray-900">{driver.email}</span>
                            </div>
                            <div>
                              <span className="text-gray-500">Phone Number:</span>{' '}
                              <span className="break-all font-mono text-gray-900">{driver.phone}</span>
                            </div>
                            <div>
                              <span className="text-gray-500">National ID/Passport No.:</span>{' '}
                              <span className="break-all font-mono text-gray-900">{driver.nationalId || 'Not provided'}</span>
                            </div>
                            <div>
                              <span className="text-gray-500">Driver's License:</span>{' '}
                              <span className="break-all font-mono text-gray-900">{driver.licenseNumber}</span>
                            </div>
                            <div className="lg:col-span-2">
                              <span className="text-gray-500">Registered:</span>{' '}
                              <span className="font-medium text-gray-900">{driver.registeredAtSast || formatDateTime(driver.createdAt)}</span>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {renderDocumentPill("Driver's License", driver.licenseUrl)}
                            {renderDocumentPill('Insurance Badge', driver.insurancePictureUrl)}
                            {renderDocumentPill('COF Badge', driver.cofPictureUrl)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 xl:justify-end">
                      <Link to={`/drivers/${driver.id}`} state={{ driverIds: filteredDrivers.map((item) => item.id) }} className="btn-secondary inline-flex items-center justify-center self-start text-xs">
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
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                      <h4 className="mb-2 font-medium text-red-800">Reject {driver.fullName}</h4>
                      <p className="mb-3 text-xs text-red-600">
                        Please provide a reason for rejecting this registration. This will be sent to the driver.
                      </p>
                      <textarea
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        className="input mb-3 h-24 w-full resize-none"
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
              <p className="text-xs text-red-600">{docError}</p>
            </div>
          )}

          {/* Loading Overlay */}
          {docsLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredDocuments.length === 0 ? (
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
              {filteredDocuments.map((doc) => (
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
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">{corporateError}</p>
            </div>
          )}

          {corporateLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredCorporateRequests.length === 0 ? (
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
              <p className="mt-1 text-gray-500">No pending corporate driver enrolment requests at this time</p>
            </div>
          ) : (
            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobileClassName="space-y-4"
              desktopClassName="space-y-4"
              mobile={filteredCorporateRequests.map((request: CorporateDriverRequest) => (
                <div key={request.id} className="card">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                      Corporate driver enrolment request
                    </span>
                    <span className="inline-flex items-center rounded-full bg-yellow-100 px-2 py-1 text-xs font-medium text-yellow-800">
                      Pending
                    </span>
                  </div>

                  <div className="mt-3">
                    <Link to={`/drivers/${request.driverId}`} className="text-sm font-semibold text-gray-900 hover:text-primary-600">
                      {request.driverName}
                    </Link>
                    <div className="mt-2 grid gap-3">
                      {request.driverEmail ? (
                        <div>
                          <p className="admin-mobile-stat-label">Email</p>
                          <p className="admin-mobile-stat-value break-all">{request.driverEmail}</p>
                        </div>
                      ) : null}
                      {request.driverPhone ? (
                        <div>
                          <p className="admin-mobile-stat-label">Phone</p>
                          <p className="admin-mobile-stat-value break-all">{request.driverPhone}</p>
                        </div>
                      ) : null}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="admin-mobile-stat-label">License</p>
                          <p className="admin-mobile-stat-value break-all font-mono">{request.licenseNumber}</p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Submitted</p>
                          <p className="admin-mobile-stat-value font-medium">{formatDateTime(request.createdAt)}</p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Terms</p>
                          <p className="admin-mobile-stat-value font-medium">{request.termsAccepted ? 'Accepted' : 'Missing'}</p>
                        </div>
                        <div>
                          <p className="admin-mobile-stat-label">Current Flag</p>
                          <p className="admin-mobile-stat-value font-medium">{request.isCorporateDriver ? 'Enabled' : 'Disabled'}</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {request.notes && (
                    <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                      <span className="font-medium text-gray-900">Driver note:</span> {request.notes}
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-1 gap-2 border-t border-gray-100 pt-3">
                    <Link to={`/drivers/${request.driverId}`} className="btn-secondary text-center text-xs">
                      View Driver
                    </Link>
                    {canReviewCorporate ? (
                      <div className="grid grid-cols-2 gap-2">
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
                      </div>
                    ) : (
                      <span className="text-xs text-gray-500">Admin approval required</span>
                    )}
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
                      <div className="grid grid-cols-2 gap-2">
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
              desktop={filteredCorporateRequests.map((request: CorporateDriverRequest) => (
                <div key={request.id} className="card">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0 flex-1">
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
                        <div className="mt-2 grid gap-2 text-xs text-gray-700 lg:grid-cols-2">
                          {request.driverEmail ? <span className="break-all">{request.driverEmail}</span> : null}
                          {request.driverPhone ? <span className="break-all">{request.driverPhone}</span> : null}
                        </div>
                      </div>

                      <div className="mt-3 grid gap-2 text-xs text-gray-700 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <span className="text-gray-500">License:</span>{' '}
                          <span className="break-all font-mono">{request.licenseNumber}</span>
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

                    <div className="flex shrink-0 flex-wrap items-center gap-2 xl:justify-end">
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
            />
          )}
        </div>
      )}

      {/* Batch reject modal */}
      {showBatchRejectModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-gray-900">
            <h3 className="mb-2 text-base font-semibold text-gray-900 dark:text-gray-100">
              Reject {selectedDriverIds.size} Driver{selectedDriverIds.size !== 1 ? 's' : ''}
            </h3>
            <p className="mb-3 text-xs text-gray-500">This rejection reason will be sent to all selected drivers.</p>
            <textarea
              value={batchRejectReason}
              onChange={e => setBatchRejectReason(e.target.value)}
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason…"
            />
            {batchError && <p className="mb-2 text-xs text-red-600">{batchError}</p>}
            <div className="flex gap-2">
              <button
                onClick={() => { setShowBatchRejectModal(false); setBatchRejectReason(''); setBatchError(''); }}
                className="btn-secondary flex-1 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => batchRejectMutation.mutate()}
                disabled={batchRejectMutation.isPending || !batchRejectReason.trim()}
                className="btn-danger flex-1 text-xs"
              >
                {batchRejectMutation.isPending ? 'Rejecting…' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Scheduling panel */}
      {showSchedulingPanel && typeof window !== 'undefined' && createPortal(
        <SchedulingPanel
          driverIds={Array.from(selectedDriverIds)}
          driverNames={data?.drivers.filter((driver) => selectedDriverIds.has(driver.id)).map((driver) => driver.fullName)}
          onClose={() => setShowSchedulingPanel(false)}
          onScheduled={() => setShowSchedulingPanel(false)}
        />,
        document.body
      )}
    </div>
  );
}

