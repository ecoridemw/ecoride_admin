import { ContactEmail, ContactPhone } from '../../components/active-contact-details';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { PassengerRow } from '../../components/ride-passengers-panel';
import { setSelectedRiderId } from '../../utils/common-functions';
import {
  PaymentInvestigationPanel,
  type PaymentInvestigationSelection,
} from '../../components/payment-investigation-panel';
import { FareDisputeEvidence } from '../../components/fare-dispute-evidence';
import { DetailItem } from '../../components/detail-item';
import {
  OpenRefund,
  OpenWithdrawals,
} from '../../components/open-money-requests';
import {
  CaseReviewControls,
  type CaseReviewGuard,
} from '../../components/case-review-controls';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { openExternalTrackingLink } from '../../utils/external-tracking-link';
import {
  claimCriticalityCase,
  createAdminRideTrackingLink,
  getDriver,
  detectCriticalityCases,
  getAdminWalletAudit,
  getCriticalityCase,
  getCriticalityCases,
  refundCriticalityCaseToSource,
  refundCriticalityCaseToWallet,
  transitionCriticalityCase,
  withdrawCriticalityWallet,
  getUserFacingError,
} from '../../api';
import {
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  DataSelector,
  PageHeader,
  ResponsiveDataSurface,
  RiderDetailsDialog,
  ScrollableTabNav,
  SearchInputControl,
  SelectorMenu,
  type ScrollableTabNavItem,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from '../../components';
import { useAuth } from '../../context/auth-context';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import {
  useAnsweredElsewhere,
  useOpenMoneyRequests,
} from '../../hooks/use-open-money-requests';
import { hasAdminTier } from '../../utils/admin-access';
import {
  getActionError,
  mayHaveWorked,
  withAnswerLimit,
} from '../../utils/answer-limit';
import { adminPollingTiers } from '../../utils/admin-query';
import { formatDate, formatMoney, formatStatus } from '../../utils/formatters';
import {
  ANSWERED_MEANWHILE,
  closeMoneyRequest,
  openMoneyRequests,
  sendMoneyRequest,
  type OpenMoneyRequest,
} from '../../utils/money-request';
import {
  isNotInHistory,
  isPayoutOpen,
  withdrawalIds,
  withdrawalOutcome,
} from '../../utils/wallet-withdrawal';
import type {
  CriticalityCase,
  CriticalityCaseListResponse,
  RefundNotificationMethod,
  RefundToWalletResult,
  WalletWithdrawal,
} from '../../types';
import { EcorideCloseIcon } from '@/icons-barrel';
import {
  PAGE_TAB_NAV,
  LINK_STYLE_1,
  PAGE_TAB_WRAPPER,
  PANEL_BOTTOM_STYLE,
} from '@/components/shared-classes-2';

const openWithdrawalText = ({ amount, recorded }: OpenMoneyRequest) =>
  recorded
    ? `The provider has not confirmed the withdrawal of ${formatMoney(amount)} yet.`
    : `We don't know whether the withdrawal of ${formatMoney(amount)} worked.`;

const NO_REQUESTS: OpenMoneyRequest[] = [];

function customerDriverId(item: CriticalityCase) {
  // Older APIs only identify the customer as the driver on registration refunds.
  return item.customerDriverId ??
    (item.category === 'driver_registration_fee_refund_required' ? item.driverId : null);
}

function pingLocation(item: CriticalityCase | undefined) {
  const event = item?.events.find(
    (event) => event.eventType === 'driver_safety_ping',
  );
  const note = event?.note;
  if (!note?.startsWith('Last location: ')) return null;
  try {
    const url = new URL(note.slice('Last location: '.length));
    const coordinates = url.searchParams.get('q')?.split(',');
    if (
      !coordinates ||
      coordinates.length !== 2 ||
      coordinates.some((part) => !part.trim())
    )
      return null;
    const [latitude, longitude] = coordinates.map(Number);
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    )
      return null;
    return {
      label: `${latitude}, ${longitude}`,
      href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${latitude},${longitude}`)}`,
    };
  } catch {
    return null;
  }
}

const severityFilterOptions = [
  { value: 'all', label: 'All Severities' },
  { value: 'p0', label: 'P0 (Safety)' },
  { value: 'p1', label: 'P1 (Critical)' },
  { value: 'p2', label: 'P2 (High)' },
  { value: 'p3', label: 'P3 (Medium)' },
  { value: 'p4', label: 'P4 (Low)' },
];

const criticalitySortOptions = [
  { value: 'newest_audit', label: 'Newest (Last Audit)' },
  { value: 'oldest_audit', label: 'Oldest (Last Audit)' },
  { value: 'severity', label: 'Highest Severity' },
  { value: 'amount_desc', label: 'Highest Amount at Risk' },
];

// The API orders by operational priority, not last audit. Collect every page
// before applying this page's search, sorting, status tabs and metric counts.
async function getAllCriticalityCases(
  signal: AbortSignal,
): Promise<CriticalityCase[]> {
  const cases = new Map<string, CriticalityCase>();
  let page = 1;
  let response: CriticalityCaseListResponse;
  do {
    response = await getCriticalityCases(
      { status: 'all', page, pageSize: 100 },
      signal,
    );
    for (const item of response.items) cases.set(item.id, item);
    page += 1;
  } while (
    response.items.length > 0 &&
    (page - 1) * response.pageSize < response.totalCount
  );
  return [...cases.values()];
}

export default function CriticalityCentrePage() {
  const [paymentInvestigation, setPaymentInvestigation] =
    useState<PaymentInvestigationSelection | null>(null);
  const dialog = useAdminDialog();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const navigateToFareDispute = (id: string) =>
    navigate(`/fare-disputes/${encodeURIComponent(id)}`);
  const selectedId = params.get('case');
  const selectedRiderId = params.get('riderId');
  const selectRider = (riderId: string | null) =>
    setSelectedRiderId({ searchParams: params, setSearchParams: setParams, riderId });
  const customerName = (item: CriticalityCase) => {
    const driverId = customerDriverId(item);
    const label = item.userName || item.userEmail;
    if (!label || (!driverId && !item.userId)) {
      return item.userName || <ContactEmail email={item.userEmail} />;
    }
    return driverId ? (
      <Link
        to={`/drivers/${encodeURIComponent(driverId)}`}
        className={LINK_STYLE_1}
        onClick={(event) => event.stopPropagation()}
      >
        {label}
      </Link>
    ) : (
      <button
        type="button"
        aria-haspopup="dialog"
        className={`text-left ${LINK_STYLE_1}`}
        onClick={(event) => {
          event.stopPropagation();
          selectRider(item.userId!);
        }}
      >
        {label}
      </button>
    );
  };
  const [reviewGuard, setReviewGuard] = useState<CaseReviewGuard>();
  const reviewGuardRef = useRef<CaseReviewGuard>();
  const updateReviewGuard = useCallback((guard: CaseReviewGuard) => {
    reviewGuardRef.current = guard;
    setReviewGuard(guard);
  }, []);
  const closeCase = async () => {
    const guard = reviewGuardRef.current;
    if (guard?.caseId === selectedId) {
      if (guard.busy) return;
      if (
        guard.dirty &&
        (await dialog.confirm(
          'Discard the unsaved case review? Any submitted financial action remains recorded.',
        )) !== true
      )
        return;
    }
    setParams({});
  };
  const [status, setStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState(['p0', 'p1']);
  const [sortBy, setSortBy] = useState('newest_audit');
  const [notificationMethod, setNotificationMethod] =
    useState<RefundNotificationMethod>('sms');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const severityMenu = useDropdownMenu();
  const sortMenu = useDropdownMenu();

  const client = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const canApproveDriverRequests =
    isSuperAdmin || user?.approvalPrivileges?.canApproveDriverRequests === true;

  const allCasesQuery = useQuery({
    queryKey: ['criticality', 'all', 'complete'],
    queryFn: ({ signal }) => getAllCriticalityCases(signal),
    refetchInterval: adminPollingTiers.realtime,
  });

  const detail = useQuery({
    queryKey: ['criticality', 'case', selectedId],
    queryFn: () => getCriticalityCase(selectedId!),
    enabled: !!selectedId,
    refetchInterval: adminPollingTiers.realtime,
  });

  const isSafetyPing = detail.data?.category === 'driver_safety_ping';
  const pingDriverId = isSafetyPing ? detail.data?.driverId : null;
  const customer = detail.data;
  const profileId = customer && customerDriverId(customer);
  const pingDriver = useQuery({
    queryKey: ['driver', pingDriverId],
    queryFn: () => getDriver(pingDriverId!),
    enabled: !!pingDriverId,
  });
  const location = isSafetyPing ? pingLocation(detail.data) : null;
  const phone = pingDriver.data?.phone?.trim();
  const liveRide = useMutation({
    mutationFn: (rideId: string) =>
      openExternalTrackingLink(() => createAdminRideTrackingLink(rideId)),
  });

  const refresh = () => client.invalidateQueries({ queryKey: ['criticality'] });
  const detect = useMutation({
    mutationFn: detectCriticalityCases,
    onSettled: refresh,
  });
  const claim = useMutation({
    mutationFn: ({ id }: { id: string }) => claimCriticalityCase(id),
    onSettled: refresh,
  });

  const showRefundOutcome = ({
    result,
    isRepeat,
  }: {
    result: RefundToWalletResult;
    isRepeat: boolean;
  }) => {
    const delivery =
      result.communicationStatus === 'sent'
        ? `${result.notificationMethod} notification sent.`
        : result.communicationStatus === 'pending'
          ? `${result.notificationMethod} notification will be sent when the provider confirms the refund.`
          : `Notification status: ${result.communicationStatus}.`;
    setActionMessage(
      `Refund ${result.status}. ${isRepeat ? 'Our server has one refund for all our tries. ' : ''}${delivery}`,
    );
  };

  const refundRecord = `${detail.data?.refundId ?? ''}:${detail.data?.refundStatus ?? ''}`;
  /** The key stays when the limit ends the wait, and a late answer still closes it. */
  const waitForMoney = <T,>(request: Promise<T>) =>
    withAnswerLimit(request, () => void refresh());

  // After an error the notice must show at once, also when our server is silent for the reload too. When there is an
  // answer, here or in another tab, the buttons wait until the case shows it.
  const refreshAfterMoney = (_result: unknown, error: Error | null) => {
    const reload = refresh();
    return error && error.message !== ANSWERED_MEANWHILE ? undefined : reload;
  };

  const refund = useMutation({
    mutationFn: ({
      id,
      method,
      expectedKey,
    }: {
      id: string;
      method: RefundNotificationMethod;
      expectedKey?: string;
    }) =>
      waitForMoney(
        sendMoneyRequest(
          {
            scope: `refund-wallet:${id}`,
            amount: null,
            before: refundRecord,
            expectedKey,
          },
          (key) =>
            refundCriticalityCaseToWallet(
              id,
              undefined,
              'Service was not honoured',
              method,
              undefined,
              key,
            ),
        ),
      ),
    onMutate: () => setActionMessage(null),
    onSuccess: showRefundOutcome,
    onSettled: refreshAfterMoney,
  });

  const sourceRefund = useMutation({
    mutationFn: ({
      id,
      method,
      expectedKey,
    }: {
      id: string;
      method: RefundNotificationMethod;
      expectedKey?: string;
    }) =>
      waitForMoney(
        sendMoneyRequest(
          {
            scope: `refund-source:${id}`,
            amount: null,
            before: refundRecord,
            expectedKey,
          },
          (key) =>
            refundCriticalityCaseToSource(
              id,
              undefined,
              detail.data?.category ===
                'driver_registration_fee_refund_required'
                ? 'Driver registration was rejected after a non-ledger fee was paid.'
                : 'Service was not honoured',
              method,
              undefined,
              key,
            ),
        ),
      ),
    onMutate: () => setActionMessage(null),
    onSuccess: showRefundOutcome,
    onSettled: refreshAfterMoney,
  });

  const withdrawal = useMutation({
    mutationFn: ({
      id,
      userId,
      amount,
      provider,
      expectedKey,
    }: {
      id: string;
      userId: string;
      amount: number;
      provider: string;
      expectedKey?: string;
      knownIds: string[];
    }) =>
      waitForMoney(
        sendMoneyRequest(
          {
            scope: `withdrawal:${userId}`,
            amount,
            expectedKey,
            isFinal: (result: WalletWithdrawal) => !isPayoutOpen(result),
          },
          (key) => withdrawCriticalityWallet(id, amount, provider, key),
        ),
      ),
    onMutate: () => setActionMessage(null),
    onSuccess: ({ result, isRepeat }, { provider, knownIds }) =>
      setActionMessage(
        withdrawalOutcome(result, { provider, isRepeat, knownIds }),
      ),
    onSettled: refreshAfterMoney,
  });

  const resolve = useMutation({
    mutationFn: ({ id }: { id: string }) =>
      transitionCriticalityCase(
        id,
        'resolved',
        'Financial remedy verified.',
        'remedied',
      ),
    onSettled: refresh,
  });

  // Withdrawals belong to the rider, so another case of the same rider keeps the same key.
  const withdrawalScope = `withdrawal:${detail.data?.userId ?? ''}`;
  const allOpenWithdrawals = useOpenMoneyRequests(withdrawalScope);
  const openWithdrawals = withdrawal.isPending
    ? NO_REQUESTS
    : allOpenWithdrawals;
  const walletCheck = useQuery({
    queryKey: [
      'adminWalletAudit',
      detail.data?.userId,
      'open-withdrawals',
      Math.max(0, ...openWithdrawals.map((request) => request.triedAt)),
    ],
    queryFn: ({ signal }) =>
      getAdminWalletAudit(detail.data!.userId!, { pageSize: 200 }, signal),
    enabled:
      isSuperAdmin && !!detail.data?.userId && openWithdrawals.length > 0,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const isWalletChecked = walletCheck.isSuccess && !walletCheck.isFetching;
  const canWithdraw =
    !withdrawal.isPending && (!openWithdrawals.length || isWalletChecked);
  useEffect(() => {
    if (!isWalletChecked) return;
    for (const request of openWithdrawals)
      if (request.conflict && isNotInHistory(request, walletCheck.data))
        closeMoneyRequest(withdrawalScope, request);
  }, [isWalletChecked, openWithdrawals, walletCheck.data, withdrawalScope]);

  useAnsweredElsewhere(openWithdrawals, withdrawal.isPending, (request) => {
    setActionMessage(
      `The withdrawal of ${formatMoney(request.amount)} that we were waiting for got its answer. Check the wallet before you send another one.`,
    );
    void refresh();
  });

  const walletRefundScope = `refund-wallet:${selectedId ?? ''}`;
  const sourceRefundScope = `refund-source:${selectedId ?? ''}`;
  const openWalletRefunds = useOpenMoneyRequests(walletRefundScope);
  const openSourceRefunds = useOpenMoneyRequests(sourceRefundScope);
  const [openWalletRefund] = openWalletRefunds;
  const [openSourceRefund] = openSourceRefunds;
  const isRefunding = refund.isPending || sourceRefund.isPending;
  const [isLoadingAnswer, setLoadingAnswer] = useState(false);
  const loadAnswer = () => {
    setLoadingAnswer(true);
    void refresh().finally(() => setLoadingAnswer(false));
  };
  useAnsweredElsewhere(openWalletRefunds, isRefunding, loadAnswer);
  useAnsweredElsewhere(openSourceRefunds, isRefunding, loadAnswer);
  const isCaseNewerThan = (request?: OpenMoneyRequest) =>
    !request ||
    (detail.data?.id === selectedId && detail.dataUpdatedAt > request.triedAt);
  const isCaseChecked =
    isCaseNewerThan(openWalletRefund) && isCaseNewerThan(openSourceRefund);
  const canRefund = !isRefunding && !isLoadingAnswer && isCaseChecked;
  const { refetch: reloadCase } = detail;
  useEffect(() => {
    if (isRefunding || (!openWalletRefund && !openSourceRefund)) return;
    if (!isCaseChecked) {
      void reloadCase();
      return;
    }
    // The case is our server's answer: a refused refund left nothing, and a changed refund is on record.
    for (const [scope, request] of [
      [walletRefundScope, openWalletRefund],
      [sourceRefundScope, openSourceRefund],
    ] as const) {
      if (!request) continue;
      const isRecorded = request.before !== refundRecord;
      if (!isRecorded && !request.conflict) continue;
      closeMoneyRequest(scope, request);
      if (isRecorded)
        setActionMessage(
          `The case now has a refund. Status: ${formatStatus(detail.data?.refundStatus ?? 'unknown')}.`,
        );
    }
  }, [
    detail.data?.refundStatus,
    isCaseChecked,
    isRefunding,
    openSourceRefund,
    openWalletRefund,
    refundRecord,
    reloadCase,
    sourceRefundScope,
    walletRefundScope,
  ]);

  /** The other refund of this case can still arrive, and it has its own key. */
  const confirmOtherRefund = async (other?: OpenMoneyRequest) =>
    !other ||
    dialog.confirm(
      "We don't know whether the other refund of this case worked. This is a separate refund. Send it too?",
      { confirmLabel: 'Send refund' },
    );

  // Only the last action on the open case counts.
  const lastAction = [
    {
      ...refund,
      text: 'The refund could not be submitted. Try again.',
      isMoney: true,
    },
    {
      ...sourceRefund,
      text: 'The refund could not be submitted. Try again.',
      isMoney: true,
    },
    {
      ...withdrawal,
      text: 'The withdrawal was not accepted. Try again.',
      isMoney: true,
    },
    {
      ...claim,
      text: 'The case could not be claimed. Try again.',
      isMoney: false,
    },
    {
      ...resolve,
      text: 'The case could not be resolved. Try again.',
      isMoney: false,
    },
  ].reduce((last, next) => (next.submittedAt > last.submittedAt ? next : last));
  const actionErrorMessage =
    lastAction.isError &&
    lastAction.variables?.id === detail.data?.id &&
    // The notice of an open money request already says that we do not know the result.
    !(lastAction.isMoney && mayHaveWorked(lastAction.error))
      ? getActionError(lastAction.error, lastAction.text)
      : undefined;

  const notificationMethodAvailable =
    !detail.data ||
    (notificationMethod === 'sms' && detail.data.phoneVerified) ||
    (notificationMethod === 'push' && !!detail.data.userId) ||
    (notificationMethod === 'email' && !!detail.data.userEmail);
  const isRegistrationRefund =
    detail.data?.category === 'driver_registration_fee_refund_required';
  const isFareDispute = detail.data?.category === 'fare_dispute';
  const canRefundToSource =
    !isSafetyPing &&
    !isFareDispute &&
    (isRegistrationRefund ? canApproveDriverRequests : isSuperAdmin);
  const canRetrySourceRefund =
    !detail.data?.refundId ||
    detail.data.refundStatus === 'failed' ||
    detail.data.status === 'action_pending';
  const canResolveCase =
    !isFareDispute &&
    !(reviewGuard?.caseId === selectedId && reviewGuard.active) &&
    (!isRegistrationRefund || detail.data?.refundStatus === 'succeeded');

  const allCases = allCasesQuery.data ?? [];

  const counts = useMemo(
    () => ({
      open: allCases.filter(
        (x) => !['resolved', 'dismissed'].includes(x.status),
      ).length,
      p0: allCases.filter(
        (x) =>
          x.severity === 'p0' && !['resolved', 'dismissed'].includes(x.status),
      ).length,
      p1: allCases.filter((x) => x.severity === 'p1').length,
    }),
    [allCases],
  );

  const tabs: ScrollableTabNavItem<string>[] = useMemo(() => {
    const hasData = Boolean(allCasesQuery.data);

    const getCount = (targetStatus: string) => {
      if (!hasData) return undefined;
      return allCases.filter(
        (x) => (x.status ?? '').toLowerCase() === targetStatus,
      ).length;
    };

    return [
      {
        value: 'all',
        label: 'All Cases',
        count: hasData ? allCases.length : undefined,
      },
      {
        value: 'new',
        label: 'New',
        count: getCount('new'),
      },
      {
        value: 'assigned',
        label: 'Assigned',
        count: getCount('assigned'),
      },
      {
        value: 'investigating',
        label: 'Investigating',
        count: getCount('investigating'),
      },
      {
        value: 'action_pending',
        label: 'Action Pending',
        count: getCount('action_pending'),
      },
      {
        value: 'waiting_external',
        label: 'Waiting External',
        count: getCount('waiting_external'),
      },
      {
        value: 'verifying',
        label: 'Verifying',
        count: getCount('verifying'),
      },
      {
        value: 'resolved',
        label: 'Resolved',
        count: getCount('resolved'),
      },
    ];
  }, [allCases, allCasesQuery.data]);

  const displayedCases = useMemo(() => {
    let items =
      status === 'all'
        ? allCases
        : allCases.filter((item) => item.status.toLowerCase() === status);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      items = items.filter(
        (item) =>
          `cr-${item.caseNumber}`.toLowerCase().includes(q) ||
          (item.userName && item.userName.toLowerCase().includes(q)) ||
          (item.userEmail && item.userEmail.toLowerCase().includes(q)) ||
          (item.maskedPhone && item.maskedPhone.toLowerCase().includes(q)) ||
          (item.summary && item.summary.toLowerCase().includes(q)) ||
          (item.category && item.category.toLowerCase().includes(q)),
      );
    }

    if (severityFilter.length) {
      items = items.filter(
        (item) => severityFilter.includes(item.severity.toLowerCase()),
      );
    }

    const sorted = [...items].sort((a, b) => {
      if (sortBy === 'oldest_audit') {
        return (
          new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
        );
      }
      if (sortBy === 'severity') {
        const rank: Record<string, number> = {
          p0: 0,
          p1: 1,
          p2: 2,
          p3: 3,
          p4: 4,
        };
        return (
          (rank[a.severity.toLowerCase()] ?? 99) -
          (rank[b.severity.toLowerCase()] ?? 99)
        );
      }
      if (sortBy === 'amount_desc') {
        return (b.amountAtRisk ?? 0) - (a.amountAtRisk ?? 0);
      }
      // Default 'newest_audit': latest updatedAt (Last Audit) first
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return sorted;
  }, [allCases, status, searchQuery, severityFilter, sortBy]);

  return (
    <div className="space-y-4">
      {paymentInvestigation && (
        <PaymentInvestigationPanel
          key={paymentInvestigation.paymentId}
          {...paymentInvestigation}
          onClose={() => setPaymentInvestigation(null)}
        />
      )}
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
          items={tabs}
          activeValue={status}
          onChange={setStatus}
        />
      </div>

      <PageHeader
        title="Criticality Centre"
        subtitle="Triage, remedy, communicate, verify, and close high-impact operational cases."
        right={
          <button
            className="btn-secondary text-xs"
            onClick={() => detect.mutate()}
            disabled={detect.isPending}
          >
            {detect.isPending ? 'Scanning…' : 'Run detectors'}
          </button>
        }
      />

      <MetricsGrid gridSize={3}>
        <MetricCard
          label="Open cases"
          value={counts.open}
          note={
            <span className="max-sm:hidden">
              Crrently unresolved or open cases
            </span>
          }
        />
        <MetricCard
          label="Priority 0: Safety pings"
          value={counts.p0}
          note={
            <span className="max-sm:hidden">
              Open driver safety pings needing immediate contact
            </span>
          }
        />
        <MetricCard
          label="Priority 1: Money at risk"
          value={counts.p1}
          note={
            <span className="max-sm:hidden">
              Most risky cases for customer loss
            </span>
          }
        />
      </MetricsGrid>

      {detect.isError ? (
        <InlineNotice
          tone="error"
          >
          {getActionError(
            detect.error,
            'The detectors could not run. Try again.',
          )}
        </InlineNotice>
      ) : null}
      {/* Search and Filter Controls */}
      {allCasesQuery.isError && (
        <InlineNotice
          tone="error"
          action={{
            label: 'Try again',
            onClick: () => void allCasesQuery.refetch(),
          }}
        >
          Unable to refresh criticality cases.
          {allCasesQuery.data ? ' Showing the last loaded cases.' : ''}
        </InlineNotice>
      )}
      <div
        id="criticality-filters"
        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      >
        <SearchInputControl
          aria-label="Search criticality cases"
          placeholder="Search by CR#, customer name, email, phone, category, summary..."
          value={searchQuery}
          onValueChange={setSearchQuery}
          wrapperClassName="flex-1"
        />

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-row sm:items-center sm:w-auto">
          <SelectorMenu
            menuRef={severityMenu.menuRef}
            isOpen={severityMenu.isOpen}
            multiple
            selectedValue={severityFilter}
            selectedLabel={
              severityFilter.length > 1
                ? severityFilter.join(', ').toUpperCase()
                : undefined
            }
            options={severityFilterOptions}
            onToggle={severityMenu.toggleMenu}
            onSelect={setSeverityFilter}
            wrapperClassName="w-full sm:w-44"
          />

          <SelectorMenu
            menuRef={sortMenu.menuRef}
            isOpen={sortMenu.isOpen}
            selectedLabel={
              criticalitySortOptions.find((o) => o.value === sortBy)?.label ??
              'Newest (Last Audit)'
            }
            options={criticalitySortOptions}
            onToggle={sortMenu.toggleMenu}
            onSelect={(val) => {
              setSortBy(val);
              sortMenu.closeMenu();
            }}
            wrapperClassName="w-full sm:w-48"
          />
        </div>
      </div>

      <ResponsiveDataSurface
        mobile={
          allCasesQuery.isLoading ? (
            <DataState
              kind="loading"
              label="Loading criticality cases…"
            />
          ) : displayedCases.length === 0 ? (
            <DataState
              kind="empty"
              title="No criticality cases found matching filters."
            />
          ) : (
            displayedCases.map((item) => (
              <div
                key={item.id}
                role="group"
                tabIndex={0}
                aria-label={`Open case CR-${item.caseNumber}`}
                onClick={() =>
                  item.category === 'fare_dispute'
                    ? navigateToFareDispute(item.id)
                    : setParams({ case: item.id })
                }
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget || event.key !== 'Enter') return;
                  if (item.category === 'fare_dispute')
                    navigateToFareDispute(item.id);
                  else setParams({ case: item.id });
                }}
                className="admin-mobile-data-card cursor-pointer focus:bg-muted/40 focus:outline-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="admin-text-body font-medium">
                      CR-{item.caseNumber}
                      <span className="ml-2 uppercase text-red-600">
                        {item.severity}
                      </span>
                    </p>
                    <p className="admin-text-caption truncate capitalize">
                      {item.category.split('_').join(' ')}
                    </p>
                  </div>
                  <StatusPill
                    status={item.status}
                    className="whitespace-nowrap"
                  >
                    {formatStatus(item.status)}
                  </StatusPill>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
                  <div className="col-span-2 min-w-0">
                    <p className="admin-mobile-stat-label">Customer</p>
                    <p className="admin-mobile-stat-value truncate font-medium">
                      {customerName(item)}
                    </p>
                    <p className="admin-mobile-stat-label truncate">
                      {item.maskedPhone || 'No phone'} ·{' '}
                      {item.phoneVerified ? 'verified' : 'unverified'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Amount at risk</p>
                    <p className="admin-mobile-stat-value font-medium">
                      {item.amountAtRisk == null
                        ? '—'
                        : formatMoney(item.amountAtRisk, item.currency)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Last audit</p>
                    <p className="admin-mobile-stat-value font-mono">
                      {formatDate(item.updatedAt)}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )
        }
        desktop={
          <TableSurface id="table-criticality-cases">
            <StandardTable className="w-full min-w-[1080px] text-xs">
              <StandardTableHead>
                <tr>
                  <StandardHeadCell>Last Audit</StandardHeadCell>
                  <StandardHeadCell>Case</StandardHeadCell>
                  <StandardHeadCell>Severity</StandardHeadCell>
                  <StandardHeadCell>Category</StandardHeadCell>
                  <StandardHeadCell>Customer</StandardHeadCell>
                  <StandardHeadCell numeric>Amount at risk</StandardHeadCell>
                  <StandardHeadCell>Status</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody>
                {allCasesQuery.isLoading ? (
                  <tr>
                    <td colSpan={7}>
                      <DataState
                        kind="loading"
                        label="Loading criticality cases…"
                      />
                    </td>
                  </tr>
                ) : displayedCases.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <DataState
                        kind="empty"
                        title="No criticality cases found matching filters."
                      />
                    </td>
                  </tr>
                ) : (
                  displayedCases.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() =>
                        item.category === 'fare_dispute'
                          ? navigateToFareDispute(item.id)
                          : setParams({ case: item.id })
                      }
                      className="cursor-pointer border-t border-border hover:bg-muted/40"
                    >
                      <td
                        data-sort-type="date"
                        data-sort-value={item.updatedAt ?? ''}
                        className="px-4 py-2 text-xs font-mono"
                      >
                        {formatDate(item.updatedAt)}
                      </td>
                      <td className="px-4 py-2 font-medium">
                        CR-{item.caseNumber}
                      </td>
                      <td className="px-4 py-2 uppercase font-medium text-red-600">
                        {item.severity}
                      </td>
                      <td className="px-4 py-2 capitalize">
                        {item.category.split('_').join(' ')}
                      </td>
                      <td className="px-4 py-2">
                        <div className="font-medium text-foreground">
                          {customerName(item)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.maskedPhone || 'No phone'} ·{' '}
                          {item.phoneVerified ? 'verified' : 'unverified'}
                        </div>
                      </td>
                      <td
                        className={`px-4 py-2 font-medium text-foreground ${TABLE_NUMERIC_CELL}`}
                      >
                        {item.amountAtRisk == null
                          ? '—'
                          : formatMoney(item.amountAtRisk, item.currency)}
                      </td>
                      <td className="px-4 py-2 capitalize">
                        <StatusPill status={item.status}>
                          {formatStatus(item.status)}
                        </StatusPill>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />

      {selectedId && detail.data?.category === 'fare_dispute' ? (
        // Fare disputes have their own page.
        <Navigate
          to={`/fare-disputes/${encodeURIComponent(selectedId)}`}
          replace
        />
      ) : selectedId && detail.data ? (
        <AdminSidePanel
          labelledBy="criticality-case-title"
          onClose={() => void closeCase()}
          closeDisabled={reviewGuard?.caseId === selectedId && reviewGuard.busy}
          size="md"
        >
          <section
            className="flex w-full flex-col space-y-4 border border-border bg-card px-4 pt-4 text-card-foreground min-h-full sm:px-6 sm:pt-6"

            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative max-sm:[&_h1]:pr-12">
              <PageHeader
                title={
                  <span id="criticality-case-title">
                    CR-{detail.data.caseNumber}
                  </span>
                }
                subtitle={
                  <span className="break-words">{detail.data.summary}</span>
                }
                right={
                  <button
                    type="button"
                    className="btn-secondary-round transition max-sm:absolute max-sm:right-0 max-sm:top-0"
                    aria-label="Close case portal"
                    onClick={() => void closeCase()}
                    disabled={
                      reviewGuard?.caseId === selectedId && reviewGuard.busy
                    }
                  >
                    <EcorideCloseIcon sx={{ fontSize: 20 }} />
                  </button>
                }
              />
            </div>
            {customer && (customer.userId || profileId) && (
              <ul className="mt-4" aria-label="Case customer">
                <PassengerRow
                  className="rounded-lg border border-border p-[5px]"
                  passenger={{
                    displayName: customer.userName || customer.userEmail || (profileId ? 'Driver' : 'Rider'),
                    profilePictureUrl: customer.userProfilePictureUrl ?? null,
                    email: customer.userEmail ?? null,
                    phone: customer.maskedPhone ?? null,
                  }}
                  opensDialog={!profileId}
                  onOpen={() => profileId
                    ? navigate(`/drivers/${encodeURIComponent(profileId)}`)
                    : selectRider(customer.userId!)}
                />
              </ul>
            )}
            <div className="my-4 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-muted-foreground">Status</span>
                <div className="capitalize">
                  {detail.data.status.split('_').join(' ')}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Amount</span>
                <div>
                  {detail.data.amountAtRisk == null
                    ? '—'
                    : formatMoney(
                        detail.data.amountAtRisk,
                        detail.data.currency,
                      )}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Payment</span>
                <div className="break-all text-xs">
                  {detail.data.paymentId ? (
                    <button
                      type="button"
                      className="text-left text-primary underline"
                      onClick={() =>
                        setPaymentInvestigation({
                          paymentId: detail.data!.paymentId!,
                          rideId: detail.data!.rideId,
                          criticalityCaseId: detail.data!.id,
                        })
                      }
                    >
                      Investigate payment {detail.data.paymentId}
                    </button>
                  ) : (
                    '—'
                  )}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Ride</span>
                <div className="break-all text-xs">
                  {detail.data.rideId || '—'}
                </div>
              </div>
              {isRegistrationRefund ? (
                <>
                  <div>
                    <span className="text-muted-foreground">
                      Fee settlement
                    </span>
                    <div>
                      {formatStatus(detail.data.registrationFeeSettlementMode)}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Refund</span>
                    <div>
                      {formatStatus(
                        detail.data.refundStatus ?? detail.data.status,
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      Refund destination
                    </span>
                    <div>
                      {detail.data.refundMaskedDestination ||
                        'Awaiting destination selection'}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">
                      Correction portal
                    </span>
                    <div>
                      {formatStatus(detail.data.rejectionCorrectionCode)}
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            {isRegistrationRefund ? (
              <div className="border-t border-border pt-3 text-xs">
                <p className="font-medium text-foreground">
                  Driver registration fee rejection
                </p>
                <p className="mt-1 text-muted-foreground">
                  {detail.data.rejectionReason ||
                    'No rejection reason was recorded.'}
                </p>
                <p className="mt-2 text-muted-foreground">
                  {detail.data.registrationFeeSettlementMode ===
                  'ledger_deferred'
                    ? 'Ledger-deferred fee: audit only. Do not disburse or charge a second fee.'
                    : 'Refund to the original payer phone first, or the verified driver phone fallback. Approval and replacement payment stay blocked until this case is reconciled.'}
                </p>
              </div>
            ) : null}

            {isSafetyPing ? (
              <div className="mt-4 border-t border-border pt-3 text-xs">
                <p className="font-medium text-foreground">
                  Driver contact & ping location
                </p>
                {pingDriverId && pingDriver.data?.fullName && (
                  <Link className={LINK_STYLE_1} to={`/drivers/${encodeURIComponent(pingDriverId)}`}>
                    {pingDriver.data.fullName}
                  </Link>
                )}
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div>
                    <p className="text-muted-foreground">Driver phone</p>
                    {phone ? (
                      <ContactPhone phone={phone} />
                    ) : (
                      <p className="mt-1">
                        {pingDriver.isLoading && pingDriverId
                          ? 'Loading phone…'
                          : pingDriver.isError
                            ? 'Unable to load phone.'
                            : 'Phone unavailable'}
                      </p>
                    )}
                    {pingDriver.isError ? (
                      <button
                        className="btn-secondary mt-2"
                        onClick={() => void pingDriver.refetch()}
                      >
                        Retry phone lookup
                      </button>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-muted-foreground">Coordinates at ping</p>
                    {location ? (
                      <a
                        className="mt-1 inline-block underline underline-offset-2"
                        href={location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {location.label}
                      </a>
                    ) : (
                      <p className="mt-1">Location unavailable</p>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {canRefundToSource && canRetrySourceRefund ? (
              <div className="mt-4 border-t border-border pt-3">
                <div className="block text-xs font-medium">
                  Notify {isRegistrationRefund ? 'driver' : 'rider'} by
                </div>
                <DataSelector
                  ariaLabel={`Notify ${isRegistrationRefund ? 'driver' : 'rider'} by`}
                  className="mt-1 w-full"
                  value={notificationMethod}
                  onChange={(value) =>
                    setNotificationMethod(value as RefundNotificationMethod)
                  }
                  options={[
                    {
                      value: 'sms',
                      label: detail.data.phoneVerified
                        ? 'SMS'
                        : 'SMS (no verified phone)',
                      disabled: !detail.data.phoneVerified,
                    },
                    {
                      value: 'push',
                      label: 'Push notification',
                      disabled: !detail.data.userId,
                    },
                    {
                      value: 'email',
                      label: detail.data.userEmail
                        ? 'Email'
                        : 'Email (no email address)',
                      disabled: !detail.data.userEmail,
                    },
                  ]}
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  {isRegistrationRefund
                    ? 'The driver receives the refund status and opens the correction flow selected during rejection.'
                    : 'The rider receives a refund confirmation with the amount and a link to their activity.'}
                </p>
              </div>
            ) : null}

            {!isSafetyPing && actionMessage ? (
              <InlineNotice
                tone="info"
                className="mt-3"
              >
                {actionMessage}
              </InlineNotice>
            ) : null}
            {!isSafetyPing && actionErrorMessage ? (
              <InlineNotice
                tone="error"
                className="mt-3"
              >
                {actionErrorMessage}
              </InlineNotice>
            ) : null}
            {openSourceRefund && !isRefunding ? (
              <OpenRefund
                request={openSourceRefund}
                destination={
                  isRegistrationRefund ? 'mobile money' : 'the source'
                }
                isCaseLoaded={isCaseChecked}
              />
            ) : null}
            {openWalletRefund && !isRefunding ? (
              <OpenRefund
                request={openWalletRefund}
                destination="the wallet"
                isCaseLoaded={isCaseChecked}
              />
            ) : null}
            {isSuperAdmin && openWithdrawals.length ? (
              <OpenWithdrawals
                requests={openWithdrawals}
                wallet={walletCheck}
              />
            ) : null}
            {!isSafetyPing && !isFareDispute && !canRefundToSource ? (
              <InlineNotice
                tone="info"
                className="mt-3"
              >
                {isRegistrationRefund
                  ? 'Registration refund actions require driver-approval privileges.'
                  : 'Financial actions require a super administrator.'}
              </InlineNotice>
            ) : null}

            {[
              'fare_dispute',
              'paid_service_not_honoured',
              'wallet_topup_not_accredited',
            ].includes(detail.data.category) && (
              <CaseReviewControls
                key={detail.data.id}
                item={detail.data}
                isSuperAdmin={isSuperAdmin}
                actorId={user?.id}
                onGuardChange={updateReviewGuard}
              />
            )}
            {isFareDispute && detail.data.rideId && (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  <DetailItem
                    label="Complaint type"
                    value={formatStatus(detail.data.fareDispute?.complaintType)}
                  />
                  <DetailItem
                    label="Customer-reported amount"
                    value={
                      detail.data.fareDispute?.reportedAmount == null
                        ? '—'
                        : formatMoney(
                            detail.data.fareDispute.reportedAmount,
                            'MWK',
                          )
                    }
                  />
                  <DetailItem
                    label="Resolution"
                    value={detail.data.resolutionSummary ?? 'Not yet recorded'}
                  />
                </div>
                <FareDisputeEvidence
                  key={detail.data.rideId}
                  rideId={detail.data.rideId}
                />
              </>
            )}
            <h3 className="admin-section-heading mt-6">Audit timeline</h3>
            <div className="mt-2 divide-y divide-border">
              <div
                key="date-recorded"
                className="py-3 text-xs"
              >
                <div className="font-medium capitalize">date recorded</div>
                <div className="text-xs font-mono text-muted-foreground">
                  {formatDate(detail.data.createdAt)}
                </div>
              </div>
              {detail.data.events.map((event) => (
                <div
                  key={event.id}
                  className="py-3 text-xs"
                >
                  <div className="font-medium capitalize">
                    {event.eventType.split('_').join(' ')}
                  </div>
                  <div className="text-xs font-mono text-muted-foreground">
                    {formatDate(event.createdAt)}
                  </div>
                  {event.note ? <p className="mt-1">{event.note}</p> : null}
                </div>
              ))}
            </div>
            <div
              className={`${PANEL_BOTTOM_STYLE} !mt-auto flex-wrap sm:!-mx-6 sm:!px-6`}
            >
              {isSafetyPing ? (
                <>
                  {detail.data.rideId ? (
                    <Link
                      className="btn-secondary"
                      to={`/rides-activity?search=${encodeURIComponent(detail.data.rideId)}`}
                    >
                      View live activity
                    </Link>
                  ) : (
                    <button
                      className="btn-secondary"
                      disabled
                    >
                      View live activity
                    </button>
                  )}
                  <button
                    className="btn-primary"
                    disabled={!detail.data.rideId || liveRide.isPending}
                    onClick={() =>
                      detail.data.rideId && liveRide.mutate(detail.data.rideId)
                    }
                  >
                    {liveRide.isPending ? 'Opening live ride…' : 'View live ride'}
                  </button>
                  {liveRide.isError &&
                  liveRide.variables === detail.data.rideId ? (
                    <InlineNotice
                      tone="error"
                      className="w-full"
                    >
                      {getUserFacingError(
                        liveRide.error,
                        'The live ride could not be opened. Try again.',
                      )}
                    </InlineNotice>
                  ) : null}
                </>
              ) : (
                <>
                  <button
                    className="btn-secondary"
                    onClick={() => claim.mutate({ id: detail.data.id })}
                  >
                    Claim
                  </button>
                  {canRefundToSource && canRetrySourceRefund ? (
                    <>
                      <button
                        className="btn-primary"
                        onClick={async () => {
                          if (await confirmOtherRefund(openWalletRefund))
                            sourceRefund.mutate({
                              id: detail.data.id,
                              method: notificationMethod,
                              expectedKey: openSourceRefund?.key,
                            });
                        }}
                        disabled={!canRefund || !notificationMethodAvailable}
                      >
                        {sourceRefund.isPending
                          ? 'Submitting…'
                          : detail.data.refundStatus === 'failed'
                            ? 'Retry registration fee refund'
                            : isRegistrationRefund
                              ? 'Refund to mobile money'
                              : 'Refund to source'}
                      </button>
                      {!isRegistrationRefund ? (
                        <button
                          className="btn-secondary"
                          onClick={async () => {
                            if (await confirmOtherRefund(openSourceRefund))
                              refund.mutate({
                                id: detail.data.id,
                                method: notificationMethod,
                                expectedKey: openWalletRefund?.key,
                              });
                          }}
                          disabled={!canRefund || !notificationMethodAvailable}
                        >
                          {refund.isPending ? 'Refunding…' : 'Refund to wallet'}
                        </button>
                      ) : null}
                    </>
                  ) : null}
                  {isSuperAdmin &&
                  !isRegistrationRefund &&
                  !isFareDispute &&
                  detail.data.userId ? (
                    <button
                      className="btn-secondary"
                      onClick={async () => {
                        const raw = await dialog.prompt(
                          'Gross wallet amount to withdraw (5% fee applies)',
                        );
                        if (raw === null) return;
                        const provider = await dialog.prompt(
                          'Provider code: airtel or tnm',
                          'airtel',
                        );
                        if (provider === null) return;
                        // Our server works with two decimals, so the same money gets the same key.
                        const amount = Math.round(Number(raw) * 100) / 100;
                        if (!(amount > 0 && provider)) return;
                        const same = openWithdrawals.find(
                          (request) => request.amount === amount,
                        );
                        // Another tab can have sent one while we typed.
                        const openNow = openMoneyRequests(withdrawalScope);
                        const isContinued =
                          same ||
                          openNow.some((request) => request.amount === amount);
                        const other = openNow[0];
                        if (
                          other &&
                          !isContinued &&
                          !(await dialog.confirm(
                            `${openWithdrawalText(other)} ${formatMoney(amount)} is a separate withdrawal. Send it too?`,
                            { confirmLabel: 'Send withdrawal' },
                          ))
                        )
                          return;
                        withdrawal.mutate({
                          id: detail.data!.id,
                          userId: detail.data!.userId!,
                          amount,
                          provider,
                          expectedKey: same?.key,
                          knownIds: withdrawalIds(walletCheck.data),
                        });
                      }}
                      disabled={!canWithdraw}
                    >
                      {withdrawal.isPending
                        ? 'Withdrawing…'
                        : 'Manual wallet withdrawal'}
                    </button>
                  ) : null}
                  <button
                    className="btn-secondary"
                    onClick={() => resolve.mutate({ id: detail.data.id })}
                    disabled={!canResolveCase || resolve.isPending}
                  >
                    Resolve
                  </button>
                </>
              )}
            </div>
          </section>
        </AdminSidePanel>
      ) : null}
      {selectedRiderId && (
        <RiderDetailsDialog
          riderId={selectedRiderId}
          onClose={() => selectRider(null)}
        />
      )}
    </div>
  );
}
