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
  OpenWithdrawal,
} from '../../components/open-money-requests';
import {
  CaseReviewControls,
  type CaseReviewGuard,
} from '../../components/case-review-controls';
import {
  CaseActionPanel,
  CaseClosingNotice,
  LinkedCasesSection,
  LinkedCount,
  ReopenCasePanel,
} from '../../components/linked-cases';
import { RowActionsMenu } from '../../components/row-actions-menu';
import { useOfferedFeature } from '../../hooks/use-offered-feature';
import { creditTopUp, resolveWithLinkedCases } from '../../linked-cases-api';
import {
  CASE_TEXTS,
  isCaseClosed,
  sentStep,
  stepInstruction,
  type CaseAction,
  type CaseStep,
} from '../../utils/linked-cases';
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
  getCriticalityCase,
  getStoredAdminLoginSessionId,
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
  useMoneyRecord,
  useRefundSettlement,
} from '../../hooks/use-open-money-request';
import { useLateRefusal } from '../../hooks/use-late-refusal';
import { hasAdminTier } from '../../utils/admin-access';
import { createRequestId } from '../../utils/request-id';
import { getActionError, withAnswerLimit } from '../../utils/answer-limit';
import { adminPollingTiers } from '../../utils/admin-query';
import {
  checkCaseBeforePayment,
  checkSeenPhone,
  getCaseWithdrawals,
} from '../../utils/case-payment-check';
import { formatDate, formatMoney, formatStatus } from '../../utils/formatters';
import {
  ANOTHER_IS_OPEN,
  ANSWERED_MEANWHILE,
  endOf,
  isNamedBy,
  getMoneyActionError,
  isNotSent,
  moneyRecord,
  openMoneyRequest,
  refusalOf,
  sendMoneyRequest,
  settleMoneyRequest,
  showsRefundOf,
  startMoneyPress,
  type MoneyPress,
  type MoneyRecord,
} from '../../utils/money-request';
import { UserFacingError } from '../../utils/user-facing-error';
import {
  caseMoneyRules,
  caseWithdrawalText,
  isFinalStatus,
  isPayoutOpen,
  refundProof,
  withdrawalInstruction,
  withdrawalProof,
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
  const leaveCase = async (next: Record<string, string> = {}) => {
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
    setParams(next);
  };
  const closeCase = () => leaveCase();
  /** Our server offers linked cases. Without them this page stays as it was. */
  const hasLinkedCases = useOfferedFeature('linked_cases');
  /** The last step before an action. It belongs to one case. */
  const [openStep, setOpenStep] = useState<{
    caseId: string;
    action: CaseAction | 'reopen';
  } | null>(null);
  const closeStepOf = (id: string) =>
    setOpenStep((now) => (now?.caseId === id ? null : now));
  const openCase = (id: string) => {
    setOpenStep(null);
    void leaveCase({ case: id });
  };
  const [status, setStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState(['p0', 'p1']);
  const [sortBy, setSortBy] = useState('newest_audit');
  const [notificationMethod, setNotificationMethod] =
    useState<RefundNotificationMethod>('sms');
  const [actionMessage, setActionMessage] = useState<{
    text: string;
    /** It says that this payment has no final result yet, so it goes when the payment ends. */
    openKey?: string;
  } | null>(null);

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
    setActionMessage({
      text: `Refund ${result.status}. ${isRepeat ? 'Our server has one refund for all our tries. ' : ''}${delivery}`,
    });
  };

  // A withdrawal belongs to the rider, so an open one holds back the next one in every case of this rider.
  const withdrawalScope = `withdrawal:${detail.data?.userId ?? ''}`;
  const walletRefundScope = `refund-wallet:${selectedId ?? ''}`;
  const sourceRefundScope = `refund-source:${selectedId ?? ''}`;
  const canHaveWithdrawal = (item: CriticalityCase) =>
    isSuperAdmin &&
    !!item.userId &&
    ![
      'driver_safety_ping',
      'driver_registration_fee_refund_required',
      'fare_dispute',
    ].includes(item.category);
  /** Reads the case again and applies our rules to that, whatever this page still shows. */
  const checkPayment = async (
    caseId: string,
    kind: 'refund' | 'withdrawal',
    expectedKey?: string,
    /** The number that the person saw, when the money goes to it. */
    phone?: { seen?: string | null },
  ) => {
    const { item, withdrawals } = await checkCaseBeforePayment(
      caseId,
      canHaveWithdrawal,
    );
    client.setQueryData(['criticality', 'case', caseId], item);
    const rules = caseMoneyRules({
      item,
      withdrawals,
      canHaveWithdrawal: canHaveWithdrawal(item),
      openWithdrawal: openMoneyRequest(withdrawalScope),
      hasOpenRefund: Boolean(
        openMoneyRequest(walletRefundScope) ||
          openMoneyRequest(sourceRefundScope),
      ),
    });
    const repeated = [walletRefundScope, sourceRefundScope]
      .map(openMoneyRequest)
      .find((record) => record && record.key === expectedKey);
    // A repeat of a refund continues it only while the case shows no other one.
    const hasNewRefund = repeated
      ? isNamedBy(repeated, refundProof(item))
      : !expectedKey &&
        (item.refundId ?? null) !== (detail.data?.refundId ?? null);
    if (hasNewRefund || rules.hasUnclearRefund)
      throw new UserFacingError(
        `We did not send this. The case now has a refund (${formatStatus(item.refundStatus ?? 'unknown')}). Check it first.`,
      );
    if (withdrawals?.length && (kind === 'withdrawal' || !rules.canRefund))
      throw new UserFacingError(
        `We did not send this. ${caseWithdrawalText(withdrawals)}`,
      );
    if (
      !(kind === 'refund'
        ? rules.canRefund
        : rules.canWithdraw || rules.canRepeatWithdrawal)
    )
      throw new UserFacingError(ANOTHER_IS_OPEN);
    if (phone) checkSeenPhone(phone.seen, item.maskedPhone);
    return item;
  };
  // Opening the rider's details builds this page again, and then the answer finds no page to stand on.
  const reportLate = useLateRefusal(`CR-${detail.data?.caseNumber ?? ''}`);
  const reportRefusal = (error: unknown) =>
    reportLate(
      'Payment of case',
      getMoneyActionError(error, 'It was not accepted.'),
    );
  /**
   * Checks the case and then sends. A late answer still changes the record, and we report a refusal when it is the one
   * to show.
   */
  const payAfterCheck = async <T,>(
    scope: string,
    id: string,
    names: string[],
    check: () => Promise<CriticalityCase>,
    send: (item: CriticalityCase, press: MoneyPress) => Promise<T>,
  ) => {
    try {
      const press = startMoneyPress(
        [`case:${id}`, ...names],
        [walletRefundScope, sourceRefundScope, withdrawalScope],
      );
      const item = await check();
      return await withAnswerLimit(send(item, press), (error) => {
        if (error && refusalOf(moneyRecord(scope)) === error)
          reportRefusal(error);
        void refresh();
      });
    } catch (error) {
      reportRefusal(error);
      throw error;
    }
  };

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
      step,
    }: {
      id: string;
      method: RefundNotificationMethod;
      expectedKey?: string;
      step?: CaseStep;
    }) => {
      return payAfterCheck(
        walletRefundScope,
        id,
        [],
        () => checkPayment(id, 'refund', expectedKey),
        (item, press) =>
          sendMoneyRequest(
            {
              press,
              scope: walletRefundScope,
              amount: null,
              instruction: { method, ...stepInstruction(step) },
              before: item.refundId ?? undefined,
              expectedKey,
              blockedBy: [sourceRefundScope, withdrawalScope],
              caseId: id,
              idOf: ({ refundId }: RefundToWalletResult) => refundId,
              isFinal: ({ status }) => isFinalStatus(status),
              mustBeNamed: true,
            },
            (key, login) =>
              refundCriticalityCaseToWallet(
                id,
                undefined,
                'Service was not honoured',
                method,
                undefined,
                key,
                login,
                step,
              ),
          ),
      );
    },
    onMutate: () => setActionMessage(null),
    onSuccess: (answer, { id }) => {
      showRefundOutcome(answer);
      // Without an answer for each case there is nothing to show in the last step.
      if (!answer.result.cases) closeStepOf(id);
    },
    onSettled: refreshAfterMoney,
  });

  const sourceRefund = useMutation({
    mutationFn: ({
      id,
      method,
      expectedKey,
      step,
    }: {
      id: string;
      method: RefundNotificationMethod;
      expectedKey?: string;
      step?: CaseStep;
    }) => {
      return payAfterCheck(
        sourceRefundScope,
        id,
        [],
        () => checkPayment(id, 'refund', expectedKey),
        (item, press) =>
          sendMoneyRequest(
            {
              press,
              scope: sourceRefundScope,
              amount: null,
              instruction: { method, ...stepInstruction(step) },
              before: item.refundId ?? undefined,
              expectedKey,
              blockedBy: [walletRefundScope, withdrawalScope],
              caseId: id,
              idOf: ({ refundId }: RefundToWalletResult) => refundId,
              isFinal: ({ status }) => isFinalStatus(status),
              mustBeNamed: true,
            },
            (key, login) =>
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
                login,
                step,
              ),
          ),
      );
    },
    onMutate: () => setActionMessage(null),
    onSuccess: (answer, { id }) => {
      showRefundOutcome(answer);
      // Without an answer for each case there is nothing to show in the last step.
      if (!answer.result.cases) closeStepOf(id);
    },
    onSettled: refreshAfterMoney,
  });

  const withdrawal = useMutation({
    mutationFn: ({
      id,
      amount,
      provider,
      expectedKey,
      seenPhone,
    }: {
      id: string;
      amount: number;
      provider: string;
      expectedKey?: string;
      seenPhone?: string | null;
    }) => {
      return payAfterCheck(
        withdrawalScope,
        id,
        // The wallet belongs to the rider, so a withdrawal for another case counts too.
        [withdrawalScope],
        // The same withdrawal goes out again only to the same number, and `sendMoneyRequest` checks that.
        () =>
          checkPayment(
            id,
            'withdrawal',
            expectedKey,
            expectedKey ? undefined : { seen: seenPhone },
          ),
        (item, press) => {
          const instruction = withdrawalInstruction(item, provider);
          return sendMoneyRequest(
            {
              press,
              scope: withdrawalScope,
              amount,
              instruction,
              before: item.withdrawalId ?? undefined,
              expectedKey,
              blockedBy: [walletRefundScope, sourceRefundScope],
              idOf: ({ id }: WalletWithdrawal) => id,
              isFinal: (result: WalletWithdrawal) => !isPayoutOpen(result),
            },
            (key, login) =>
              withdrawCriticalityWallet(
                item.id,
                amount,
                instruction.provider,
                key,
                login,
              ),
          );
        },
      );
    },
    onMutate: () => setActionMessage(null),
    onSuccess: ({ result, key, isRepeat }) =>
      setActionMessage({
        text: withdrawalOutcome(result, isRepeat),
        openKey: isPayoutOpen(result) ? key : undefined,
      }),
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

  /** The same press again says the same to our server. A new last step gets a new key. */
  const stepKey = useRef<{ name: string; key: string } | null>(null);
  const sendStep = <T,>(
    id: string,
    action: CaseAction,
    step: CaseStep,
    send: (key: string, login: string | null) => Promise<T>,
  ) => {
    const name = JSON.stringify([id, action, step]);
    if (stepKey.current?.name !== name)
      stepKey.current = { name, key: createRequestId() };
    return withAnswerLimit(
      send(stepKey.current.key, getStoredAdminLoginSessionId()),
      () => void refresh(),
    );
  };
  const credit = useMutation({
    mutationFn: ({ id, step }: { id: string; step: CaseStep }) =>
      sendStep(id, 'credit_topup', step, (key, login) =>
        creditTopUp(id, step, key, login),
      ),
    onSettled: () => void refresh(),
  });
  const resolveTogether = useMutation({
    mutationFn: ({ id, step }: { id: string; step: CaseStep }) =>
      sendStep(id, 'resolve', step, (key, login) =>
        resolveWithLinkedCases(id, step, key, login),
      ),
    onSuccess: ({ cases }, { id }) => {
      if (!cases) closeStepOf(id);
    },
    onSettled: () => void refresh(),
  });

  const openOf = (record: MoneyRecord | null) => (record?.end ? null : record);
  const withdrawalRecord = useMoneyRecord(withdrawalScope);
  const openWithdrawal = withdrawal.isPending ? null : openOf(withdrawalRecord);
  const hasWithdrawalAction = !!detail.data && canHaveWithdrawal(detail.data);
  const withdrawalCheck = useQuery({
    queryKey: [
      'criticality',
      'withdrawals',
      detail.data?.id,
      detail.data?.withdrawalId,
      withdrawal.isPending ? undefined : withdrawalRecord?.changedAt,
    ],
    queryFn: ({ signal }) => getCaseWithdrawals(detail.data!, signal),
    enabled: hasWithdrawalAction,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: ({ state }) =>
      // Also while a withdrawal of this browser has no result: the list can be empty until then.
      openWithdrawal || state.data?.some(isPayoutOpen)
        ? adminPollingTiers.realtime
        : false,
  });
  // After a failed check, an earlier empty answer proves nothing.
  const caseWithdrawals =
    withdrawalCheck.data?.length || !withdrawalCheck.isError
      ? (withdrawalCheck.data ?? null)
      : null;
  const walletRefundRecord = useMoneyRecord(walletRefundScope);
  const sourceRefundRecord = useMoneyRecord(sourceRefundScope);
  // Once the case names our refund, the case itself shows it and blocks the next one. The record waits for its result.
  const notNamed = (record: MoneyRecord | null) =>
    record &&
    detail.data?.id === selectedId &&
    isNamedBy(record, refundProof(detail.data))
      ? null
      : record;
  const openWalletRefund = notNamed(openOf(walletRefundRecord));
  const openSourceRefund = notNamed(openOf(sourceRefundRecord));
  const money =
    detail.data &&
    caseMoneyRules({
      item: detail.data,
      withdrawals: caseWithdrawals,
      canHaveWithdrawal: hasWithdrawalAction,
      openWithdrawal,
      hasOpenRefund: Boolean(openWalletRefund || openSourceRefund),
    });
  const openProof =
    openWithdrawal && money?.isOpenHere && detail.data && caseWithdrawals
      ? withdrawalProof(openWithdrawal, detail.data, caseWithdrawals)
      : null;
  useEffect(() => {
    if (!openWithdrawal || !openProof || !endOf(openWithdrawal, openProof))
      return;
    void settleMoneyRequest(withdrawalScope, openWithdrawal, openProof).then(
      (end) => (end ? refresh() : undefined),
    );
  });

  const isRefunding = refund.isPending || sourceRefund.isPending;
  /** We asked for the case after the last press or answer, and it shows the refund that has ended the payment. */
  const isCaseNewerThan = (record: MoneyRecord | null) =>
    !record ||
    record.end === 'refused' ||
    (detail.data?.id === selectedId &&
      (detail.data.readAt ?? 0) >= record.changedAt &&
      (!record.end || showsRefundOf(record, detail.data.refundId)));
  const isCaseChecked =
    isCaseNewerThan(walletRefundRecord) && isCaseNewerThan(sourceRefundRecord);
  const canRefund = !isRefunding && isCaseChecked;
  const { refetch: reloadCase } = detail;
  useEffect(() => {
    if (!isRefunding && !isCaseChecked) void reloadCase();
  }, [isCaseChecked, isRefunding, reloadCase]);
  const settlement = {
    item: detail.data?.id === selectedId ? detail.data : undefined,
    isSending: isRefunding,
    onRecorded: () => {
      // The answer itself said more already.
      if (
        [refund, sourceRefund].some(
          ({ isSuccess, variables }) =>
            isSuccess && variables?.id === selectedId,
        )
      )
        return;
      setActionMessage({
        text: `The case now has a refund. Status: ${formatStatus(detail.data?.refundStatus ?? 'unknown')}.`,
      });
    },
  };
  useRefundSettlement({
    ...settlement,
    scope: walletRefundScope,
    request: walletRefundRecord,
  });
  useRefundSettlement({
    ...settlement,
    scope: sourceRefundScope,
    request: sourceRefundRecord,
  });

  // Closing the case would hide the answer of an action under way.
  const isCaseBusy =
    (reviewGuard?.caseId === selectedId && !!reviewGuard?.busy) ||
    [refund, sourceRefund, withdrawal, claim, resolve].some(
      ({ isPending, variables }) => isPending && variables?.id === selectedId,
    );

  const isShownMessage =
    !!actionMessage &&
    (!actionMessage.openKey ||
      actionMessage.openKey === openOf(withdrawalRecord)?.key);
  // Every action on the open case keeps its own error, so a slow refusal does not hide behind a later action.
  const actionErrors = [
    {
      ...refund,
      name: 'Refund to wallet',
      record: walletRefundRecord,
      text: 'The refund could not be submitted. Try again.',
    },
    {
      ...sourceRefund,
      name: 'Refund to source',
      record: sourceRefundRecord,
      text: 'The refund could not be submitted. Try again.',
    },
    {
      ...withdrawal,
      name: 'Manual wallet withdrawal',
      // It can belong to another case of this rider.
      record:
        withdrawalRecord?.instruction.caseId === detail.data?.id
          ? withdrawalRecord
          : null,
      text: 'The withdrawal was not accepted. Try again.',
    },
    {
      ...claim,
      name: 'Claim',
      text: 'The case could not be claimed. Try again.',
    },
    {
      ...resolve,
      name: 'Resolve',
      text: 'The case could not be resolved. Try again.',
    },
    {
      ...credit,
      name: 'Credit top-up',
      text: CASE_TEXTS.topUpNotCredited,
    },
    {
      ...resolveTogether,
      name: 'Resolve',
      text: 'The case could not be resolved. Try again.',
    },
  ].flatMap(({ name, text, error, variables, ...action }) => {
    const own = error && variables?.id === detail.data?.id ? error : null;
    if (!('record' in action))
      return own ? [{ name, messages: [getActionError(own, text)] }] : [];
    // The record knows the refusal. The press adds only that it sent nothing. An unknown result has its own notice.
    const messages = [refusalOf(action.record), isNotSent(own) ? own : null]
      .filter(Boolean)
      .map((shown) => getMoneyActionError(shown, text));
    return messages.length ? [{ name, messages }] : [];
  });

  /** A repeat tells the person in the same way as the first try. */
  const sentMethod = (openSourceRefund ?? openWalletRefund)?.instruction
    .method as RefundNotificationMethod | undefined;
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
  // Our server refunds a payment, so a case without one has nothing to refund.
  const canRetrySourceRefund =
    (isRegistrationRefund || !!detail.data?.paymentId) &&
    (!detail.data?.refundId ||
      detail.data.refundStatus === 'failed' ||
      detail.data.status === 'action_pending');
  /** The same refund can go out again. A new one waits until no other payment of this case is open. */
  const canStartRefund = (own: MoneyRecord | null, other: MoneyRecord | null) =>
    canRefund &&
    !withdrawal.isPending &&
    !!money?.canRefund &&
    (own !== null || other === null);
  const canRefundNow = (own: MoneyRecord | null, other: MoneyRecord | null) =>
    canStartRefund(own, other) && (own !== null || notificationMethodAvailable);
  /** The last step has the field for the notification, so the button that opens it does not wait for that. */
  const canPressRefund = hasLinkedCases ? canStartRefund : canRefundNow;
  const caseId = detail.data?.id;
  const activeStep =
    hasLinkedCases && openStep && openStep.caseId === caseId
      ? openStep.action
      : null;
  const startStep = (action: CaseAction | 'reopen') => {
    stepKey.current = null;
    [refund, sourceRefund, credit, resolveTogether].forEach(
      (mutation) => !mutation.isPending && mutation.reset(),
    );
    if (caseId) setOpenStep({ caseId, action });
  };
  const sendRefund = (
    mutation: typeof refund | typeof sourceRefund,
    open: MoneyRecord | null,
    step?: CaseStep,
  ) =>
    caseId &&
    mutation.mutate({
      id: caseId,
      method: sentMethod ?? notificationMethod,
      expectedKey: open?.key,
      step,
    });
  const pressRefund = (
    action: 'refund_to_source' | 'refund_to_wallet',
    open: MoneyRecord | null,
  ) =>
    // A refund that went out without this step is repeated exactly as it was.
    hasLinkedCases && (!open || sentStep(open))
      ? startStep(action)
      : sendRefund(action === 'refund_to_source' ? sourceRefund : refund, open);
  const startWithdrawal = async (item: CriticalityCase) => {
    const raw = await dialog.prompt(
      'Gross wallet amount to withdraw (5% fee applies). Only one of us handles the withdrawal of a case.',
    );
    if (raw === null) return;
    const provider = await dialog.prompt(
      'Provider code: airtel or tnm',
      'airtel',
    );
    // Our server works with two decimals, so the same money is the same withdrawal.
    const amount = Math.round(Number(raw) * 100) / 100;
    if (amount > 0 && provider?.trim())
      withdrawal.mutate({
        id: item.id,
        amount,
        provider,
        seenPhone: item.maskedPhone,
      });
  };
  const repeatWithdrawal = async (
    item: CriticalityCase,
    { amount, instruction, key }: MoneyRecord,
  ) => {
    if (
      await dialog.confirm(
        `Send exactly the same withdrawal of ${formatMoney(amount)} to ${instruction.provider} again? Our server does not make a second one of it.`,
        { confirmLabel: 'Send it again' },
      )
    )
      withdrawal.mutate({
        id: item.id,
        amount: amount ?? 0,
        provider: instruction.provider,
        expectedKey: key,
      });
  };
  /** Why this case offers no new payment. An open request of this browser has its own notice. */
  const moneyNotice =
    !detail.data || !money || !isSuperAdmin || isSafetyPing || isFareDispute
      ? null
      : money.hasUnclearRefund
        ? `This case has a refund without a final result (${formatStatus(detail.data.refundStatus ?? 'unknown')}). We offer no other payment here until it has one.`
        : !hasWithdrawalAction || withdrawal.isPending
          ? null
          : openWithdrawal && !money.isOpenHere
            ? `We don't know the final result of a withdrawal for another case of this rider: case ${openWithdrawal.instruction.caseNumber}. We can withdraw here after that.`
            : money.hasWithdrawal && !money.isOpenHere
              ? `${caseWithdrawals?.length ? caseWithdrawalText(caseWithdrawals) : 'This case has a withdrawal already.'} We offer no second one here.`
              : null;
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

  const isMissingTopUp =
    hasLinkedCases && detail.data?.category === 'wallet_topup_not_accredited';
  const hasOpenPayment = Boolean(
    openSourceRefund ||
    openWalletRefund ||
    (openWithdrawal && money?.isOpenHere),
  );
  /** A guided review reopens its case itself, and so does the page of a fare dispute. */
  const canReopen =
    hasLinkedCases &&
    !!detail.data &&
    isCaseClosed(detail.data.status) &&
    !isFareDispute &&
    !hasOpenPayment &&
    !(reviewGuard?.caseId === selectedId && reviewGuard.active);
  const canCredit =
    canRefund && !hasOpenPayment && !withdrawal.isPending && !!money?.canRefund;
  const refundActions =
    canRefundToSource && canRetrySourceRefund
      ? [
          {
            label: sourceRefund.isPending
              ? 'Submitting…'
              : detail.data?.refundStatus === 'failed'
                ? 'Retry registration fee refund'
                : isRegistrationRefund
                  ? 'Refund to mobile money'
                  : 'Refund to source',
            onSelect: () => pressRefund('refund_to_source', openSourceRefund),
            disabled: !canPressRefund(openSourceRefund, openWalletRefund),
            isMain: true,
          },
          ...(isRegistrationRefund
            ? []
            : [
                {
                  label: refund.isPending ? 'Refunding…' : 'Refund to wallet',
                  onSelect: () =>
                    pressRefund('refund_to_wallet', openWalletRefund),
                  disabled: !canPressRefund(openWalletRefund, openSourceRefund),
                  isMain: false,
                },
              ]),
        ]
      : [];
  const paymentActions = [
    ...refundActions,
    ...(hasWithdrawalAction &&
    (withdrawal.isPending || money?.canWithdraw || money?.canRepeatWithdrawal)
      ? [
          {
            label: withdrawal.isPending
              ? 'Withdrawing…'
              : openWithdrawal
                ? 'Send the same withdrawal again'
                : 'Manual wallet withdrawal',
            onSelect: () =>
              void (openWithdrawal
                ? repeatWithdrawal(detail.data!, openWithdrawal)
                : startWithdrawal(detail.data!)),
            disabled: withdrawal.isPending || withdrawalCheck.isFetching,
            isMain: false,
          },
        ]
      : []),
  ];
  const notifyField = detail.data ? (
    <div className="mt-4 border-t border-border pt-3">
      <div className="block text-xs font-medium">
        Notify {isRegistrationRefund ? 'driver' : 'rider'} by
      </div>
      <DataSelector
        ariaLabel={`Notify ${isRegistrationRefund ? 'driver' : 'rider'} by`}
        className="mt-1 w-full"
        value={sentMethod ?? notificationMethod}
        disabled={!!sentMethod}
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
            label: detail.data.userEmail ? 'Email' : 'Email (no email address)',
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
  ) : null;
  /** Another case can be open by the time the answer comes. */
  const isForThisCase = ({ variables }: { variables?: { id: string } }) =>
    variables?.id === caseId;
  const refundStep = (
    mutation: typeof refund | typeof sourceRefund,
    open: MoneyRecord | null,
    other: MoneyRecord | null,
  ) => {
    const answer =
      mutation.isSuccess && isForThisCase(mutation)
        ? mutation.data.result
        : undefined;
    return {
      sent: sentStep(open),
      isSending: mutation.isPending && isForThisCase(mutation),
      isBlocked: !canRefundNow(open, other),
      result: answer?.cases ? { ...answer, cases: answer.cases } : undefined,
      notify: open ? null : notifyField,
      onSend: (step: CaseStep) => void sendRefund(mutation, open, step),
    };
  };
  const stepOf = {
    refund_to_source: refundStep(
      sourceRefund,
      openSourceRefund,
      openWalletRefund,
    ),
    refund_to_wallet: refundStep(refund, openWalletRefund, openSourceRefund),
    credit_topup: {
      isSending: credit.isPending && isForThisCase(credit),
      isBlocked: !canCredit,
      result: isForThisCase(credit) ? credit.data : undefined,
      onSend: (step: CaseStep) =>
        void (caseId && credit.mutate({ id: caseId, step })),
    },
    resolve: {
      isSending: resolveTogether.isPending && isForThisCase(resolveTogether),
      isBlocked: !canResolveCase,
      result:
        isForThisCase(resolveTogether) && resolveTogether.data?.cases
          ? { cases: resolveTogether.data.cases }
          : undefined,
      onSend: (step: CaseStep) =>
        void (caseId && resolveTogether.mutate({ id: caseId, step })),
    },
  };
  const paymentNotices = detail.data ? (
    <>
      {!isSafetyPing
        ? actionErrors.map(({ name, messages }) => (
            <InlineNotice
              key={name}
              tone="error"
              className="mt-3"
              title={name}
            >
              {messages.map((message) => (
                <p key={message}>{message}</p>
              ))}
            </InlineNotice>
          ))
        : null}
      {openSourceRefund && !isRefunding ? (
        <OpenRefund
          request={openSourceRefund}
          destination={isRegistrationRefund ? 'mobile money' : 'the source'}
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
    </>
  ) : null;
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
                      {hasLinkedCases && (
                        <LinkedCount count={item.linkedCaseCount} />
                      )}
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
                      <td
                        className={`px-4 py-2 font-medium ${hasLinkedCases ? 'whitespace-nowrap' : ''}`}
                      >
                        CR-{item.caseNumber}
                        {hasLinkedCases && (
                          <LinkedCount count={item.linkedCaseCount} />
                        )}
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
          closeDisabled={isCaseBusy}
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
                    disabled={isCaseBusy}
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

            {hasLinkedCases && !isSafetyPing ? (
              <>
                <CaseClosingNotice
                  item={detail.data}
                  onOpen={openCase}
                />
                <div className="border-t border-border pt-4">
                  <LinkedCasesSection
                    key={detail.data.id}
                    item={detail.data}
                    onOpen={openCase}
                  />
                </div>
              </>
            ) : null}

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

            {canRefundToSource && canRetrySourceRefund && !hasLinkedCases
              ? notifyField
              : null}

            {!isSafetyPing && isShownMessage ? (
              <InlineNotice
                tone="info"
                className="mt-3"
              >
                {actionMessage.text}
              </InlineNotice>
            ) : null}
            {activeStep ? null : paymentNotices}
            {openWithdrawal && money?.isOpenHere ? (
              <OpenWithdrawal
                request={openWithdrawal}
                isRecorded={money.hasWithdrawal}
                isLoaded={!!caseWithdrawals && !withdrawalCheck.isFetching}
                canRepeat={money.canRepeatWithdrawal}
                hasOtherPhone={
                  openWithdrawal.instruction.destination !==
                  (detail.data.maskedPhone ?? '')
                }
              />
            ) : null}
            {moneyNotice ? (
              <InlineNotice
                tone="info"
                className="mt-3"
              >
                {moneyNotice}
              </InlineNotice>
            ) : null}
            {withdrawalCheck.isError && !withdrawalCheck.isFetching ? (
              <InlineNotice
                tone="error"
                className="mt-3"
                action={{
                  label: 'Try again',
                  onClick: () => void withdrawalCheck.refetch(),
                }}
              >
                The withdrawals of this case could not be loaded. We can refund
                or withdraw after that.
              </InlineNotice>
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
              ) : canReopen ? (
                <button
                  className="btn-secondary"
                  onClick={() => startStep('reopen')}
                >
                  Reopen case
                </button>
              ) : (
                <>
                  {isMissingTopUp && paymentActions.length > 0 ? (
                    <RowActionsMenu items={paymentActions} />
                  ) : null}
                  <button
                    className="btn-secondary"
                    onClick={() => claim.mutate({ id: detail.data.id })}
                    disabled={claim.isPending}
                  >
                    Claim
                  </button>
                  {isMissingTopUp
                    ? null
                    : paymentActions.map(
                        ({ label, onSelect, disabled, isMain }) => (
                          <button
                            key={label}
                            className={isMain ? 'btn-primary' : 'btn-secondary'}
                            onClick={onSelect}
                            disabled={disabled}
                          >
                            {label}
                          </button>
                        ),
                      )}
                  <button
                    className="btn-secondary"
                    onClick={() =>
                      hasLinkedCases
                        ? startStep('resolve')
                        : resolve.mutate({ id: detail.data.id })
                    }
                    disabled={!canResolveCase || resolve.isPending}
                  >
                    Resolve
                  </button>
                  {isMissingTopUp &&
                  isSuperAdmin &&
                  detail.data.canCreditTopup ? (
                    <button
                      className="btn-primary"
                      onClick={() => startStep('credit_topup')}
                      disabled={!canCredit}
                    >
                      Credit top-up
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </section>
        </AdminSidePanel>
      ) : null}
      {detail.data && activeStep === 'reopen' ? (
        <ReopenCasePanel
          item={detail.data}
          onClose={() => setOpenStep(null)}
        />
      ) : detail.data && activeStep && activeStep !== 'reopen' ? (
        <CaseActionPanel
          key={activeStep}
          item={detail.data}
          action={activeStep}
          title={
            isRegistrationRefund && activeStep === 'refund_to_source'
              ? 'Refund to mobile money'
              : undefined
          }
          name={
            detail.data.userName ||
            (isRegistrationRefund ? 'the driver' : 'the rider')
          }
          notices={paymentNotices}
          onClose={() => setOpenStep(null)}
          onOpen={openCase}
          {...stepOf[activeStep]}
        />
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
