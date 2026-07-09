import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
import { DateInputField, PageHeader, ResponsiveDataSurface, RowActionsMenu, ScrollableTabNav, type ScrollableTabNavItem } from '../components';
import { SchedulingPanel } from '../components/scheduling-panel';
import { useAuth } from '../context/auth-context';
import type { CorporateDriverRequest } from '../types';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';
import { hasAnyAdminTier, hasAdminTier } from '../utils/admin-access';
import { formatDate as formatAdminDate } from '../utils/formatters';
import { EcorideArrowRightIcon, EcorideSearchIcon, EcorideSuccessIcon } from '@/icons-barrel';

type TabType = 'drivers' | 'documents' | 'corporate';

export default function PendingDriversPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const canApproveDriverRequests = isSuperAdmin || user?.approvalPrivileges?.canApproveDriverRequests === true;
  const canApproveDocumentRequests = isSuperAdmin || user?.approvalPrivileges?.canApproveDocumentRequests === true;
  const canReviewCorporate = hasAnyAdminTier(user, ['super_admin', 'admin']);
  const [activeTab, setActiveTab] = useState<TabType>('drivers');
  const [reviewStatus, setReviewStatus] = useState<'pending' | 'reviewed'>('pending');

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
  const navigate = useNavigate();
  const [selectedDriverIds, setSelectedDriverIds] = useState<Set<string>>(() => {
    const addToBatch = (location.state as { addToBatch?: string } | null)?.addToBatch;
    return addToBatch ? new Set([addToBatch]) : new Set();
  });
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<Set<string>>(new Set());
  const [selectedCorporateIds, setSelectedCorporateIds] = useState<Set<string>>(new Set());
  const [showBatchRejectModal, setShowBatchRejectModal] = useState(false);
  const [showBatchDocRejectModal, setShowBatchDocRejectModal] = useState(false);
  const [showBatchCorporateRejectModal, setShowBatchCorporateRejectModal] = useState(false);
  const [batchRejectReason, setBatchRejectReason] = useState('');
  const [batchDocRejectReason, setBatchDocRejectReason] = useState('');
  const [batchCorporateRejectReason, setBatchCorporateRejectReason] = useState('');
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
  }, [activeTab]);

  const activeTabRefetchInterval = {
    drivers: activeTab === 'drivers' ? adminPollingTiers.queue : false,
    documents: activeTab === 'documents' ? adminPollingTiers.queue : false,
    corporate: activeTab === 'corporate' ? adminPollingTiers.queue : false,
  } as const;

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: adminQueryKeys.drivers.pending,
    queryFn: () => getDrivers({ approvalStatus: 'pending_approval', pageSize: 50 }),
    refetchInterval: activeTabRefetchInterval.drivers,
    enabled: activeTab === 'drivers' && reviewStatus === 'pending',
  });

  const { data: approvedDriversData, isLoading: approvedLoading, error: approvedError } = useQuery({
    queryKey: ['drivers', { approvalStatus: 'approved' }],
    queryFn: () => getDrivers({ approvalStatus: 'approved', pageSize: 50 }),
    enabled: activeTab === 'drivers' && reviewStatus === 'reviewed',
  });

  const { data: rejectedDriversData, isLoading: rejectedLoading, error: rejectedError } = useQuery({
    queryKey: ['drivers', { approvalStatus: 'rejected' }],
    queryFn: () => getDrivers({ approvalStatus: 'rejected', pageSize: 50 }),
    enabled: activeTab === 'drivers' && reviewStatus === 'reviewed',
  });

  const isDriversLoading = isLoading || approvedLoading || rejectedLoading;
  const driversLoadError = loadError || approvedError || rejectedError;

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
    enabled: activeTab === 'corporate' && reviewStatus === 'pending',
  });

  const { data: approvedCorporateData, isLoading: approvedCorpLoading, error: approvedCorpError } = useQuery({
    queryKey: adminQueryKeys.corporate.requestsByStatus('approved'),
    queryFn: () => getCorporateDriverRequests({ status: 'approved', pageSize: 50 }),
    enabled: activeTab === 'corporate' && reviewStatus === 'reviewed',
  });

  const { data: rejectedCorporateData, isLoading: rejectedCorpLoading, error: rejectedCorpError } = useQuery({
    queryKey: adminQueryKeys.corporate.requestsByStatus('rejected'),
    queryFn: () => getCorporateDriverRequests({ status: 'rejected', pageSize: 50 }),
    enabled: activeTab === 'corporate' && reviewStatus === 'reviewed',
  });

  const isCorporateLoading = corporateLoading || approvedCorpLoading || rejectedCorpLoading;
  const corporateLoadErrorCombined = corporateLoadError || approvedCorpError || rejectedCorpError;

  const approveMutation = useMutation({
    mutationFn: approveDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.pending });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.shell.all });
      setError('');
    },
    onError: (err: Error) => setError(err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectDriver(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.pending });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.shell.all });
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
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.shell.all });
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
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.shell.all });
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

  const batchApproveDocumentsMutation = useMutation({
    mutationFn: async () => {
      const selectedIds = Array.from(selectedDocumentIds);
      const results = await Promise.allSettled(
        selectedIds.map((id) => approveDocument(id, { approved: true })),
      );
      const totalSucceeded = results.filter((result) => result.status === 'fulfilled').length;
      return {
        totalSucceeded,
        totalFailed: selectedIds.length - totalSucceeded,
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.compliance.pendingDocuments });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
      setBatchDocSuccess(`Approved ${result.totalSucceeded} document${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`);
      setSelectedDocumentIds(new Set());
      setBatchDocError('');
    },
    onError: (err: Error) => setBatchDocError(err.message),
  });

  const batchRejectDocumentsMutation = useMutation({
    mutationFn: async () => {
      const selectedIds = Array.from(selectedDocumentIds);
      const results = await Promise.allSettled(
        selectedIds.map((id) => approveDocument(id, { approved: false, rejectionReason: batchDocRejectReason })),
      );
      const totalSucceeded = results.filter((result) => result.status === 'fulfilled').length;
      return {
        totalSucceeded,
        totalFailed: selectedIds.length - totalSucceeded,
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.compliance.pendingDocuments });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
      setBatchDocSuccess(`Rejected ${result.totalSucceeded} document${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`);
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
        selectedIds.map((id) => reviewCorporateDriverRequest(id, { approved: true })),
      );
      const totalSucceeded = results.filter((result) => result.status === 'fulfilled').length;
      return {
        totalSucceeded,
        totalFailed: selectedIds.length - totalSucceeded,
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporate.requests });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.all });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
      setBatchCorporateSuccess(`Approved ${result.totalSucceeded} request${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`);
      setSelectedCorporateIds(new Set());
      setBatchCorporateError('');
    },
    onError: (err: Error) => setBatchCorporateError(err.message),
  });

  const batchRejectCorporateMutation = useMutation({
    mutationFn: async () => {
      const selectedIds = Array.from(selectedCorporateIds);
      const results = await Promise.allSettled(
        selectedIds.map((id) => reviewCorporateDriverRequest(id, { approved: false, rejectionReason: batchCorporateRejectReason })),
      );
      const totalSucceeded = results.filter((result) => result.status === 'fulfilled').length;
      return {
        totalSucceeded,
        totalFailed: selectedIds.length - totalSucceeded,
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporate.requests });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.all });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
      setBatchCorporateSuccess(`Rejected ${result.totalSucceeded} request${result.totalSucceeded !== 1 ? 's' : ''}.${result.totalFailed > 0 ? ` ${result.totalFailed} failed.` : ''}`);
      setSelectedCorporateIds(new Set());
      setBatchCorporateRejectReason('');
      setShowBatchCorporateRejectModal(false);
      setBatchCorporateError('');
    },
    onError: (err: Error) => setBatchCorporateError(err.message),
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

  const toggleDocumentSelection = (id: string) => {
    setSelectedDocumentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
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
      if (next.has(id)) next.delete(id); else next.add(id);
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

  const driversList = useMemo(() => {
    if (reviewStatus === 'pending') {
      return data?.drivers ?? [];
    } else {
      const approved = approvedDriversData?.drivers ?? [];
      const rejected = rejectedDriversData?.drivers ?? [];
      return [...approved, ...rejected].sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
    }
  }, [reviewStatus, data?.drivers, approvedDriversData?.drivers, rejectedDriversData?.drivers]);

  const filteredDrivers = useMemo(() => {
    const drivers = driversList;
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
  }, [driversList, normalizedSearch, fromBoundary, toBoundary]);

  const selectedDrivers = useMemo(
    () => filteredDrivers.filter((driver) => selectedDriverIds.has(driver.id)),
    [filteredDrivers, selectedDriverIds],
  );

  const hasSelectedDriversWithUnpaidFee = selectedDrivers.some(
    (driver) => driver.registrationFeeStatus !== 'paid',
  );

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

  const corporateList = useMemo(() => {
    if (reviewStatus === 'pending') {
      return corporateData?.requests ?? [];
    } else {
      const approved = approvedCorporateData?.requests ?? [];
      const rejected = rejectedCorporateData?.requests ?? [];
      return [...approved, ...rejected].sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
    }
  }, [reviewStatus, corporateData?.requests, approvedCorporateData?.requests, rejectedCorporateData?.requests]);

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
    const hasCofEvidence = Boolean(doc.cofPictureUrl || doc.cofNumber || doc.cofExpiryDate);
    const hasInsuranceEvidence = Boolean(
      doc.insurancePictureUrl || doc.insuranceNumber || doc.insuranceProvider || doc.insuranceExpiryDate,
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
        className="inline-flex items-center rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-xs font-medium text-primary-700 transition-colors hover:border-primary-300 hover:bg-primary-100 dark:border-[var(--admin-dark-border)] dark:bg-transparent dark:text-white dark:hover:bg-white/5"
      >
        {label}
      </a>
    ) : (
      <span
        className="inline-flex cursor-not-allowed items-center rounded-full border border-border bg-gray-100 px-3 py-1 text-xs font-medium text-gray-400 dark:border-[var(--admin-dark-border)] dark:bg-transparent dark:text-white/60"
        aria-disabled="true"
      >
        {label}
      </span>
    );
  };

  if (driversLoadError && activeTab === 'drivers') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-600">Failed to load drivers</p>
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

  if (corporateLoadErrorCombined && activeTab === 'corporate') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-600">Failed to load corporate driver requests</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <PageHeader
        title="Pending Driver Approvals"
        subtitle="Review driver registrations, compliance documents, and corporate driver enrolment requests."
      />

      {/* Scrollable Tabs */}
      <div className="mb-2 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <ScrollableTabNav
          className="flex-1"
          items={tabs}
          activeValue={activeTab}
          onChange={setActiveTab}
        />
        {activeTab !== 'documents' && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-gray-500">Status:</span>
            <div className="inline-flex rounded-lg border border-border p-1 bg-gray-50 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setReviewStatus('pending')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  reviewStatus === 'pending'
                    ? 'bg-white dark:bg-slate-800 shadow-sm text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Pending
              </button>
              <button
                type="button"
                onClick={() => setReviewStatus('reviewed')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                  reviewStatus === 'reviewed'
                    ? 'bg-white dark:bg-slate-800 shadow-sm text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Reviewed
              </button>
            </div>
          </div>
        )}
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
                className="input-corporate rounded-full"
                style={{ paddingLeft: '2.6rem' }}
              />
              <EcorideSearchIcon sx={{ fontSize: 16 }} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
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

          {isDriversLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredDrivers.length === 0 ? (
            <div className="card text-center py-12">
              <EcorideSuccessIcon sx={{ fontSize: 48 }} className="mx-auto text-green-400" />
              <h3 className="mt-2 text-base font-medium text-gray-900">
                {reviewStatus === 'pending' ? 'All caught up!' : 'No reviewed drivers'}
              </h3>
              <p className="mt-1 text-gray-500">
                {reviewStatus === 'pending' ? 'No pending driver approvals at this time.' : 'No reviewed driver approvals found.'}
              </p>
              {reviewStatus === 'pending' && (
                <div className="my-4">
                  <Link to="/drivers" className="btn-secondary">
                    View All Drivers
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Select-all bar for admins with driver approval access */}
              {canApproveDriverRequests && reviewStatus === 'pending' && filteredDrivers.length > 0 && (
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
              {canApproveDriverRequests && reviewStatus === 'pending' && selectedDriverIds.size > 0 && (
                <div className="admin-panel mb-2 relative left-0 right-0 z-30 px-4 py-3">
                  <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-3">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      {selectedDriverIds.size} driver{selectedDriverIds.size !== 1 ? 's' : ''} selected
                    </span>
                    {hasSelectedDriversWithUnpaidFee && (
                      <span className="text-xs text-amber-700 dark:text-amber-300">
                        Registration fee must be paid before batch approval.
                      </span>
                    )}
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <button
                        onClick={() => {
                          if (hasSelectedDriversWithUnpaidFee) {
                            setBatchError('Registration fee must be paid for every selected driver before approval.');
                            return;
                          }

                          if (confirm(`Approve all ${selectedDriverIds.size} selected drivers?`)) {
                            batchApproveMutation.mutate();
                          }
                        }}
                        disabled={batchApproveMutation.isPending || hasSelectedDriversWithUnpaidFee}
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
                    {canApproveDriverRequests && reviewStatus === 'pending' && (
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
                      {driver.approvalStatus === 'pending_approval' ? (
                        <>
                          <p className="mt-1 text-xs text-gray-500">Pending account review</p>
                          <span className="inline-flex items-center justify-center self-start text-xs text-gray-500">
                            Pending account review
                          </span>
                        </>
                      ) : (
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                            driver.approvalStatus === 'approved' ? 'badge-green' : 'badge-red'
                          }`}>
                            {driver.approvalStatus === 'approved' ? 'Approved' : 'Rejected'}
                          </span>
                        </div>
                      )}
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
                      <p className="admin-mobile-stat-value font-mono">{driver.registeredAtSast || formatDateTime(driver.createdAt)}</p>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">Registration Fee</p>
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        <span className={`badge ${driver.registrationFeeStatus === 'paid' ? 'badge-green' : 'badge-yellow'}`}>
                          {driver.registrationFeeStatus === 'paid' ? 'Fee Paid' : 'Fee Unpaid'}
                        </span>
                        {driver.registrationFeeAmountMwk != null && (
                          <span className="text-xs font-mono text-gray-900">
                            MWK {driver.registrationFeeAmountMwk.toLocaleString()}
                          </span>
                        )}
                        {driver.registrationFeePaidAt && (
                          <span className="text-xs text-gray-500">{formatDateTime(driver.registrationFeePaidAt)}</span>
                        )}
                        {driver.registrationFeeNotes && (
                          <span className="w-full text-xs text-gray-500">{driver.registrationFeeNotes}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {renderDocumentPill("Driver's License", driver.licenseUrl)}
                    {renderDocumentPill('Insurance Badge', driver.insurancePictureUrl)}
                    {renderDocumentPill('COF Badge', driver.cofPictureUrl)}
                  </div>

                  {driver.approvalStatus !== 'pending_approval' && (
                    <div className="mt-3 rounded-lg border border-border bg-gray-50 p-2 text-xs text-gray-700">
                      <span className="font-medium text-gray-900">Reviewed:</span>{' '}
                      {formatDateTime(driver.approvedAt || driver.rejectedAt || driver.updatedAt || driver.createdAt)}
                      {driver.approvedBy && ` by ${driver.approvedBy}`}
                      {driver.rejectionReason && (
                        <div className="mt-1 text-red-600">
                          <span className="font-medium text-red-700">Reason:</span> {driver.rejectionReason}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-end border-t border-gray-100 pt-3">
                    {canApproveDriverRequests ? (
                      <RowActionsMenu
                        items={reviewStatus === 'pending' ? [
                          {
                            label: 'View details',
                            onSelect: () => navigate(`/drivers/${driver.id}`),
                          },
                          {
                            label: 'Approve',
                            disabled: approveMutation.isPending || driver.registrationFeeStatus !== 'paid',
                            onSelect: () => {
                              if (driver.registrationFeeStatus !== 'paid') {
                                setError('Registration fee must be paid before approval.');
                                return;
                              }

                              if (confirm(`Approve ${driver.fullName}? They will be able to log in and accept rides.`)) {
                                approveMutation.mutate(driver.id);
                              }
                            },
                          },
                          {
                            label: 'Reject',
                            tone: 'danger',
                            onSelect: () => setRejectingDriverId(driver.id),
                          },
                        ] : [
                          {
                            label: 'View details',
                            onSelect: () => navigate(`/drivers/${driver.id}`),
                          },
                        ]}
                      />
                    ) : (
                      <span className="text-xs text-gray-500">Approval privilege required</span>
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
                        {canApproveDriverRequests && reviewStatus === 'pending' && (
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
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/drivers/${driver.id}`}
                              className="text-base font-semibold text-gray-900 hover:text-primary-600"
                            >
                              {driver.fullName}
                            </Link>
                            {driver.approvalStatus !== 'pending_approval' && (
                              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                                driver.approvalStatus === 'approved' ? 'badge-green' : 'badge-red'
                              }`}>
                                {driver.approvalStatus === 'approved' ? 'Approved' : 'Rejected'}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 grid gap-1  text-xs text-gray-700 lg:grid-cols-2">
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
                              <span className="font-mono text-gray-900">{driver.registeredAtSast || formatDateTime(driver.createdAt)}</span>
                            </div>
                            <div className="lg:col-span-2 flex flex-wrap items-center gap-2">
                              <span className="text-gray-500">Registration Fee:</span>
                              <span className={`badge ${driver.registrationFeeStatus === 'paid' ? 'badge-green' : 'badge-yellow'}`}>
                                {driver.registrationFeeStatus === 'paid' ? 'Fee Paid' : 'Fee Unpaid'}
                              </span>
                              {driver.registrationFeeAmountMwk != null && (
                                <span className="font-mono text-gray-900">
                                  MWK {driver.registrationFeeAmountMwk.toLocaleString()}
                                </span>
                              )}
                              {driver.registrationFeePaidAt && (
                                <span className="font-mono text-gray-900">{formatDateTime(driver.registrationFeePaidAt)}</span>
                              )}
                              {driver.registrationFeeNotes && (
                                <span className="w-full text-xs text-gray-500">{driver.registrationFeeNotes}</span>
                              )}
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
                      {canApproveDriverRequests ? (
                        <RowActionsMenu
                          items={reviewStatus === 'pending' ? [
                            {
                              label: 'View details',
                              onSelect: () => navigate(`/drivers/${driver.id}`),
                            },
                            {
                              label: 'Approve',
                              disabled: approveMutation.isPending || driver.registrationFeeStatus !== 'paid',
                              onSelect: () => {
                                if (driver.registrationFeeStatus !== 'paid') {
                                  setError('Registration fee must be paid before approval.');
                                  return;
                                }

                                if (confirm(`Approve ${driver.fullName}? They will be able to log in and accept rides.`)) {
                                  approveMutation.mutate(driver.id);
                                }
                              },
                            },
                            {
                              label: 'Reject',
                              tone: 'danger',
                              onSelect: () => setRejectingDriverId(driver.id),
                            },
                          ] : [
                            {
                              label: 'View details',
                              onSelect: () => navigate(`/drivers/${driver.id}`),
                            },
                          ]}
                        />
                      ) : (
                        <span className="text-xs text-gray-500">Approval privilege required</span>
                      )}
                    </div>
                  </div>

                  {driver.approvalStatus !== 'pending_approval' && (
                    <div className="mt-3 rounded-lg border border-border bg-gray-50 p-2 text-xs text-gray-700">
                      <span className="font-medium text-gray-900">Reviewed:</span>{' '}
                      {formatDateTime(driver.approvedAt || driver.rejectedAt || driver.updatedAt || driver.createdAt)}
                      {driver.approvedBy && ` by ${driver.approvedBy}`}
                      {driver.rejectionReason && (
                        <div className="mt-1 text-red-600">
                          <span className="font-medium text-red-700">Reason:</span> {driver.rejectionReason}
                        </div>
                      )}
                    </div>
                  )}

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

          {batchDocError && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">{batchDocError}</p>
            </div>
          )}

          {batchDocSuccess && (
            <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between">
              <p className="text-xs text-green-700">{batchDocSuccess}</p>
              <button onClick={() => setBatchDocSuccess('')} className="text-green-600 hover:text-green-800 text-xs ml-4">Dismiss</button>
            </div>
          )}

          {/* Loading Overlay */}
          {docsLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="card text-center py-12">
              <EcorideSuccessIcon sx={{ fontSize: 48 }} className="mx-auto text-green-400" />
              <h3 className="mt-2 text-base font-medium text-gray-900">All caught up!</h3>
              <p className="mt-1 text-gray-500">No pending compliance documents at this time.</p>
            </div>
          ) : (
            <>
              {canApproveDocumentRequests && filteredDocuments.length > 0 && (
                <div className="mb-3 flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300"
                      checked={filteredDocuments.length > 0 && filteredDocuments.every((doc) => selectedDocumentIds.has(doc.id))}
                      onChange={toggleSelectAllDocuments}
                    />
                    Select all {filteredDocuments.length} documents
                  </label>
                  {selectedDocumentIds.size > 0 && (
                    <span className="text-xs text-blue-600 dark:text-blue-400">{selectedDocumentIds.size} selected</span>
                  )}
                </div>
              )}

              {canApproveDocumentRequests && selectedDocumentIds.size > 0 && (
                <div className="admin-panel mb-2 relative left-0 right-0 z-30 px-4 py-3">
                  <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-3">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      {selectedDocumentIds.size} document{selectedDocumentIds.size !== 1 ? 's' : ''} selected
                    </span>
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <button
                        onClick={() => {
                          if (confirm(`Approve all ${selectedDocumentIds.size} selected documents?`)) {
                            batchApproveDocumentsMutation.mutate();
                          }
                        }}
                        disabled={batchApproveDocumentsMutation.isPending}
                        className="btn-green text-xs"
                      >
                        {batchApproveDocumentsMutation.isPending ? 'Approving…' : 'Approve All'}
                      </button>
                      <button
                        onClick={() => setShowBatchDocRejectModal(true)}
                        className="btn-danger text-xs"
                      >
                        Reject All
                      </button>
                    </div>
                    <button
                      onClick={() => setSelectedDocumentIds(new Set())}
                      className="ml-auto text-xs text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 text-right"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredDocuments.map((doc) => {
                const effectiveDocumentType = resolveDocumentType(doc);

                return (
                <div key={doc.id} className={`card flex flex-col hover:scale-[1.04] transition-transform ${selectedDocumentIds.has(doc.id) ? 'ring-2 ring-blue-500' : ''}`}>
                  {canApproveDocumentRequests && (
                    <div className="mb-2 flex justify-start">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-gray-300"
                        checked={selectedDocumentIds.has(doc.id)}
                        onChange={() => toggleDocumentSelection(doc.id)}
                        aria-label={`Select document for ${doc.driverName}`}
                      />
                    </div>
                  )}
                  <div className="mb-1">
                    <div className="mb-0">
                      <span
                        className={`inline-block px-2 py-1 rounded text-xs font-semibold text-white ${
                          effectiveDocumentType === 'cof' ? 'bg-blue-500' : 'bg-green-500'
                        }`}
                      >
                        {effectiveDocumentType === 'cof' ? 'Certificate of Fitness' : 'Insurance'}
                      </span>
                    </div>

                    {effectiveDocumentType === 'cof' && doc.cofPictureUrl ? (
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
                          className="mt-2 text-primary-600 text-sm font-medium hover:text-primary-700 inline-flex items-center gap-1"
                        >
                          View COF Document
                          <EcorideArrowRightIcon sx={{ fontSize: 16 }} />
                        </a>
                      </div>
                    ) : effectiveDocumentType === 'insurance' && doc.insurancePictureUrl ? (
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
                          className="mt-2 text-primary-600 text-sm font-medium hover:text-primary-700 inline-flex items-center gap-1"
                        >
                          View Insurance Document
                          <EcorideArrowRightIcon sx={{ fontSize: 16 }} />
                        </a>
                      </div>
                    ) : (
                      <div className="w-full aspect-square bg-gray-100 rounded-lg flex items-center justify-center">
                        <span className="text-gray-400 text-xs">No image available</span>
                      </div>
                    )}
                  </div>

                  <div className="flex-grow">

                    <div className="space-y-1 text-xs">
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

                      <div className="grid grid-cols-2 gap-3 pt-0">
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

                  <div className="mt-2 pt-2 border-t border-border">
                    {canApproveDocumentRequests ? (
                      <>
                        <div className="flex justify-end">
                          <RowActionsMenu
                            items={[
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
                            ]}
                          />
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
                      <p className="text-xs text-gray-500 text-center">Approval privilege required</p>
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
              <p className="text-xs text-red-600">{corporateError}</p>
            </div>
          )}

          {batchCorporateError && (
            <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs text-red-600">{batchCorporateError}</p>
            </div>
          )}

          {batchCorporateSuccess && (
            <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between">
              <p className="text-xs text-green-700">{batchCorporateSuccess}</p>
              <button onClick={() => setBatchCorporateSuccess('')} className="text-green-600 hover:text-green-800 text-xs ml-4">Dismiss</button>
            </div>
          )}

          {isCorporateLoading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          ) : filteredCorporateRequests.length === 0 ? (
            <div className="card text-center py-12">
              <EcorideSuccessIcon sx={{ fontSize: 48 }} className="mx-auto text-green-400" />
              <h3 className="mt-2 text-base font-medium text-gray-900">
                {reviewStatus === 'pending' ? 'All caught up!' : 'No reviewed requests'}
              </h3>
              <p className="mt-1 text-gray-500">
                {reviewStatus === 'pending' ? 'No pending corporate driver enrolment requests at this time' : 'No reviewed corporate driver enrolment requests found.'}
              </p>
            </div>
          ) : (
            <>
            {canReviewCorporate && reviewStatus === 'pending' && filteredCorporateRequests.length > 0 && (
              <div className="mb-3 flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-gray-300"
                    checked={filteredCorporateRequests.length > 0 && filteredCorporateRequests.every((request) => selectedCorporateIds.has(request.id))}
                    onChange={toggleSelectAllCorporate}
                  />
                  Select all {filteredCorporateRequests.length} requests
                </label>
                {selectedCorporateIds.size > 0 && (
                  <span className="text-xs text-blue-600 dark:text-blue-400">{selectedCorporateIds.size} selected</span>
                )}
              </div>
            )}

            {canReviewCorporate && reviewStatus === 'pending' && selectedCorporateIds.size > 0 && (
              <div className="admin-panel mb-2 relative left-0 right-0 z-30 px-4 py-3">
                <div className="mx-auto flex max-w-10xl flex-wrap items-center gap-3">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    {selectedCorporateIds.size} request{selectedCorporateIds.size !== 1 ? 's' : ''} selected
                  </span>
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <button
                      onClick={() => {
                        if (confirm(`Approve all ${selectedCorporateIds.size} selected corporate enrolment requests?`)) {
                          batchApproveCorporateMutation.mutate();
                        }
                      }}
                      disabled={batchApproveCorporateMutation.isPending}
                      className="btn-primary text-xs"
                    >
                      {batchApproveCorporateMutation.isPending ? 'Approving…' : 'Approve All'}
                    </button>
                    <button
                      onClick={() => setShowBatchCorporateRejectModal(true)}
                      className="btn-danger text-xs"
                    >
                      Reject All
                    </button>
                  </div>
                  <button
                    onClick={() => setSelectedCorporateIds(new Set())}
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
              mobile={filteredCorporateRequests.map((request: CorporateDriverRequest) => (
                <div key={request.id} className={`card ${selectedCorporateIds.has(request.id) ? 'ring-2 ring-blue-500' : ''}`}>
                  {canReviewCorporate && reviewStatus === 'pending' && (
                    <div className="mb-2 flex justify-start">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-gray-300"
                        checked={selectedCorporateIds.has(request.id)}
                        onChange={() => toggleCorporateSelection(request.id)}
                        aria-label={`Select corporate request for ${request.driverName}`}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                      Corporate driver enrolment request
                    </span>
                    {request.status === 'pending' ? (
                      <span className="inline-flex items-center rounded-full bg-yellow-100 px-2 py-1 text-xs font-medium text-yellow-800">
                        Pending
                      </span>
                    ) : request.status === 'approved' ? (
                      <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-800">
                        Approved
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-1 text-xs font-medium text-red-800">
                        Rejected
                      </span>
                    )}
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
                    <div className="mt-3 rounded-lg border border-border bg-gray-50 p-3 text-xs text-gray-700">
                      <span className="font-medium text-gray-900">Driver note:</span> {request.notes}
                    </div>
                  )}

                  {request.status !== 'pending' && (
                    <div className="mt-3 rounded-lg border border-border bg-gray-50 p-2 text-xs text-gray-700">
                      <span className="font-medium text-gray-900">Reviewed:</span>{' '}
                      {formatDateTime(request.reviewedAt || request.updatedAt)}
                      {request.reviewedByName && ` by ${request.reviewedByName}`}
                      {request.rejectionReason && (
                        <div className="mt-1 text-red-600">
                          <span className="font-medium text-red-700">Reason:</span> {request.rejectionReason}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-end border-t border-gray-100 pt-3">
                    {canReviewCorporate ? (
                      <RowActionsMenu
                        items={reviewStatus === 'pending' ? [
                          {
                            label: 'View Driver',
                            onSelect: () => navigate(`/drivers/${request.driverId}`),
                          },
                          {
                            label: 'Approve',
                            disabled: reviewCorporateMutation.isPending,
                            onSelect: () => {
                              if (confirm(`Approve corporate driver enrolment for ${request.driverName}? This will enable corporate trips on the driver's profile.`)) {
                                reviewCorporateMutation.mutate({ id: request.id, approved: true });
                              }
                            },
                          },
                          {
                            label: 'Reject',
                            tone: 'danger',
                            onSelect: () => setRejectingCorporateId(request.id),
                          },
                        ] : [
                          {
                            label: 'View Driver',
                            onSelect: () => navigate(`/drivers/${request.driverId}`),
                          },
                        ]}
                      />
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
                <div key={request.id} className={`card ${selectedCorporateIds.has(request.id) ? 'ring-2 ring-blue-500' : ''}`}>
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {canReviewCorporate && reviewStatus === 'pending' && (
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-gray-300"
                            checked={selectedCorporateIds.has(request.id)}
                            onChange={() => toggleCorporateSelection(request.id)}
                            aria-label={`Select corporate request for ${request.driverName}`}
                          />
                        )}
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-1 text-xs font-medium text-blue-800">
                          Corporate driver enrolment request
                        </span>
                        {request.status === 'pending' ? (
                          <span className="inline-flex items-center rounded-full bg-yellow-100 px-2 py-1 text-xs font-medium text-yellow-800">
                            Pending
                          </span>
                        ) : request.status === 'approved' ? (
                          <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-1 text-xs font-medium text-green-800">
                            Approved
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-1 text-xs font-medium text-red-800">
                            Rejected
                          </span>
                        )}
                      </div>

                      <div className="mt-1">
                        <Link
                          to={`/drivers/${request.driverId}`}
                          className="text-base font-semibold text-gray-900 hover:text-primary-600"
                        >
                          {request.driverName}
                        </Link>
                        <div className="mt-1 grid gap-1 text-xs text-gray-700 lg:grid-cols-2">
                          {request.driverEmail ? <span className="break-all">{request.driverEmail}</span> : null}
                          {request.driverPhone ? <span className="break-all">{request.driverPhone}</span> : null}
                        </div>
                      </div>

                      <div className="mt-1 grid gap-1 text-xs text-gray-700 sm:grid-cols-2 lg:grid-cols-4">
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
                        <div className="mt-3 rounded-lg border border-border bg-gray-50 p-2 text-xs text-gray-700">
                          <span className="font-medium text-gray-900">Driver note:</span> {request.notes}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 xl:justify-end">
                      {canReviewCorporate ? (
                        <RowActionsMenu
                          items={reviewStatus === 'pending' ? [
                            {
                              label: 'View Driver',
                              onSelect: () => navigate(`/drivers/${request.driverId}`),
                            },
                            {
                              label: 'Approve',
                              disabled: reviewCorporateMutation.isPending,
                              onSelect: () => {
                                if (confirm(`Approve corporate driver enrolment for ${request.driverName}? This will enable corporate trips on the driver's profile.`)) {
                                  reviewCorporateMutation.mutate({ id: request.id, approved: true });
                                }
                              },
                            },
                            {
                              label: 'Reject',
                              tone: 'danger',
                              onSelect: () => setRejectingCorporateId(request.id),
                            },
                          ] : [
                            {
                              label: 'View Driver',
                              onSelect: () => navigate(`/drivers/${request.driverId}`),
                            },
                          ]}
                        />
                      ) : (
                        <span className="text-xs text-gray-500">Admin approval required</span>
                      )}
                    </div>
                  </div>

                  {request.status !== 'pending' && (
                    <div className="mt-3 rounded-lg border border-border bg-gray-50 p-2 text-xs text-gray-700">
                      <span className="font-medium text-gray-900">Reviewed:</span>{' '}
                      {formatDateTime(request.reviewedAt || request.updatedAt)}
                      {request.reviewedByName && ` by ${request.reviewedByName}`}
                      {request.rejectionReason && (
                        <div className="mt-1 text-red-600">
                          <span className="font-medium text-red-700">Reason:</span> {request.rejectionReason}
                        </div>
                      )}
                    </div>
                  )}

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
            </>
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

      {showBatchDocRejectModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-gray-900">
            <h3 className="mb-2 text-base font-semibold text-gray-900 dark:text-gray-100">
              Reject {selectedDocumentIds.size} Document{selectedDocumentIds.size !== 1 ? 's' : ''}
            </h3>
            <p className="mb-3 text-xs text-gray-500">This rejection reason will be sent to all selected documents.</p>
            <textarea
              value={batchDocRejectReason}
              onChange={(e) => setBatchDocRejectReason(e.target.value)}
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason..."
            />
            {batchDocError && <p className="mb-2 text-xs text-red-600">{batchDocError}</p>}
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
                onClick={() => batchRejectDocumentsMutation.mutate()}
                disabled={batchRejectDocumentsMutation.isPending || !batchDocRejectReason.trim()}
                className="btn-danger flex-1 text-xs"
              >
                {batchRejectDocumentsMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showBatchCorporateRejectModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-gray-900">
            <h3 className="mb-2 text-base font-semibold text-gray-900 dark:text-gray-100">
              Reject {selectedCorporateIds.size} Request{selectedCorporateIds.size !== 1 ? 's' : ''}
            </h3>
            <p className="mb-3 text-xs text-gray-500">This rejection reason will be sent to all selected corporate requests.</p>
            <textarea
              value={batchCorporateRejectReason}
              onChange={(e) => setBatchCorporateRejectReason(e.target.value)}
              className="input mb-3 h-24 w-full resize-none"
              placeholder="Rejection reason..."
            />
            {batchCorporateError && <p className="mb-2 text-xs text-red-600">{batchCorporateError}</p>}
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
                onClick={() => batchRejectCorporateMutation.mutate()}
                disabled={batchRejectCorporateMutation.isPending || !batchCorporateRejectReason.trim()}
                className="btn-danger flex-1 text-xs"
              >
                {batchRejectCorporateMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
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
