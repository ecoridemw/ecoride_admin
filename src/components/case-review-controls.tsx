import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  claimCriticalityCase,
  getAdminPaymentInvestigation,
  getCasePlaybook,
  refundCriticalityCaseToSource,
  refundCriticalityCaseToWallet,
  startCasePlaybook,
  transitionCriticalityCase,
  updateCasePlaybook,
} from '../api';
import type {
  CriticalityCase,
  RefundNotificationMethod,
  RefundToWalletResult,
} from '../types';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import {
  useMoneyRecord,
  useRefundSettlement,
} from '../hooks/use-open-money-request';
import { useLateRefusal } from '../hooks/use-late-refusal';
import { mayHaveWorked, withAnswerLimit } from '../utils/answer-limit';
import { UserFacingError } from '../utils/user-facing-error';
import { checkCaseBeforePayment } from '../utils/case-payment-check';
import {
  getMoneyActionError,
  isNotSent,
  isNamedBy,
  moneyRecord,
  refusalOf,
  sendMoneyRequest,
  showsRefundOf,
  startMoneyPress,
} from '../utils/money-request';
import { isFinalStatus, refundProof } from '../utils/wallet-withdrawal';
import { createRequestId } from '../utils/request-id';
import { formatDate, formatMoney, formatStatus } from '../utils/formatters';
import { adminQueryKeys } from '../utils/admin-query';
import {
  FORM_LABEL_CLASS,
  FORM_LABEL_TEXT_CLASS,
  NumberInputField,
  TextAreaField,
} from './form-controls';
import { DateInputField } from './date-controls';
import { SelectorMenu } from './selector-menu';
import { DetailItem } from './detail-item';
import { ActionSnackbar, type ActionSnackbarMessage } from './action-snackbar';
import { FieldHelpButton } from './field-help-button';
import { DataState } from './data-state';
import { InlineNotice } from './inline-notice';
import { getStatusPillTone } from './status-pill';
import { StepSelector } from './step-selector';
import { CheckboxField, InputControl } from './form-controls';
import { useAdminDialog } from '../context/admin-dialog-context';
import type { CasePlaybookStep } from '../api';

/** What each guided-review step means, shown behind its info button. */
const STEP_HELP: Record<string, string> = {
  identity:
    'Checked automatically: the case is linked to the rider and to the ride or payment. Nothing to record here.',
  payment:
    'Checked automatically from the payment record: how it was collected, what was applied to the fare, and any earlier returns.',
  evidence_review:
    'Compare the booked fare with what was charged and collected, then record what you checked. Required before resolving. Recording does not move money.',
  customer_explanation:
    'Record whether you explained the outcome to the rider. If the rider cannot be reached, skip this step with a reason.',
  remedy:
    'Refund or correct any overcharge, then record the resolution to close the case. Choose “Explained — no adjustment” when nothing is owed.',
};

const STATUS_LABELS: Record<CasePlaybookStep['status'], string> = {
  verified: 'Verified',
  recorded: 'Recorded',
  skipped: 'Skipped',
  pending: 'Needs review',
  blocked: 'Blocked',
};

const OUTCOME_LABELS: Record<string, string> = {
  reviewed: 'Reviewed',
  contacted: 'Rider contacted',
  not_contacted: 'Explanation prepared, rider not contacted',
  skipped: 'Skipped',
};

function isDone(step: CasePlaybookStep) {
  return ['verified', 'recorded', 'skipped'].includes(step.status);
}

/**
 * Older APIs return steps without order/status. Derive them from the step's
 * position, kind and verified flag so the stepper still works mid-deploy.
 */
function normalizeSteps(
  steps: CasePlaybookStep[] | undefined,
): CasePlaybookStep[] {
  return (steps ?? []).map((step, index) => ({
    ...step,
    order: step.order ?? index + 1,
    status:
      step.status ??
      (step.kind === 'automatic'
        ? step.verified
          ? 'verified'
          : 'blocked'
        : step.kind === 'manual'
          ? step.verified
            ? step.outcome === 'skipped'
              ? 'skipped'
              : 'recorded'
            : 'pending'
          : step.verified
            ? 'verified'
            : 'pending'),
    skippable: step.skippable ?? step.key === 'customer_explanation',
    allowedOutcomes:
      step.allowedOutcomes ??
      (step.key === 'evidence_review'
        ? ['reviewed']
        : step.key === 'customer_explanation'
          ? ['contacted', 'not_contacted', 'skipped']
          : null),
  }));
}

export type CaseReviewGuard = {
  caseId: string;
  busy: boolean;
  dirty: boolean;
  active: boolean;
};
const resolutions = [
  {
    value: 'explained_no_adjustment',
    label: 'Explained — no adjustment required',
  },
  {
    value: 'cash_corrected',
    label: 'Cash correction completed',
  },
  {
    value: 'refunded_to_wallet',
    label: 'Refund completed to wallet',
  },
  {
    value: 'refunded_to_source',
    label: 'Refund completed to original source',
  },
];

export function CaseReviewControls({
  item,
  isSuperAdmin,
  actorId,
  onGuardChange,
}: {
  item: CriticalityCase;
  isSuperAdmin: boolean;
  actorId?: string;
  onGuardChange: (guard: CaseReviewGuard) => void;
}) {
  const client = useQueryClient();
  const [note, setNote] = useState('');
  const [followUpAt, setFollowUpAt] = useState('');
  const [evidenceId, setEvidenceId] = useState('');
  // undefined follows the playbook's current step; a click pins a step.
  const [selectedKey, setSelectedKey] = useState<string>();
  const [replacing, setReplacing] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [outcome, setOutcome] = useState('reviewed');
  const dialog = useAdminDialog();
  const [resolution, setResolution] = useState('explained_no_adjustment');
  const [amount, setAmount] = useState<number>();
  const [refundNote, setRefundNote] = useState('');
  const [destination, setDestination] = useState('wallet');
  const [method, setMethod] = useState<RefundNotificationMethod>('push');
  // The refund that we do not know the result of, also after a reload. Only exactly the same one can go out again.
  const refundScope = `refund-fare:${item.id}`;
  const refundRecord = useMoneyRecord(refundScope);
  // Once the case names our refund, the case itself shows it and blocks the next one. The record waits for its result.
  const openRefund =
    refundRecord &&
    !refundRecord.end &&
    !isNamedBy(refundRecord, refundProof(item))
      ? refundRecord
      : null;
  const refundAttempt = openRefund && {
    amount: openRefund.amount ?? 0,
    note: openRefund.instruction.note,
    destination: openRefund.instruction.destination,
    method: openRefund.instruction.method as RefundNotificationMethod,
  };
  const [progressAttempt, setProgressAttempt] = useState<{
    id: string;
    revision: number;
    stepKey: string;
    outcome: string;
    note: string;
    followUpAt?: string;
    evidenceId?: string;
    replace?: boolean;
  }>();
  const [feedback, setFeedback] = useState<ActionSnackbarMessage>();
  const working = useRef(false);
  const resolutionMenu = useDropdownMenu();
  const destinationMenu = useDropdownMenu();
  const notificationMenu = useDropdownMenu();
  const evidenceMenu = useDropdownMenu();
  const evidenceOptions = [
    {
      value: '',
      label: 'No additional evidence reference',
    },
    ...(item.rideId
      ? [
          {
            value: item.rideId,
            label: 'Linked ride record',
          },
        ]
      : []),
    ...(item.paymentId
      ? [
          {
            value: item.paymentId,
            label: 'Linked payment record',
          },
        ]
      : []),
    ...(item.refundId
      ? [
          {
            value: item.refundId,
            label: 'Linked refund record',
          },
        ]
      : []),
  ];
  const playbook = useQuery({
    queryKey: ['criticality', 'playbook', item.id],
    queryFn: ({ signal }) => getCasePlaybook(item.id, signal),
  });
  const steps = normalizeSteps(playbook.data?.steps);
  const currentStepKey =
    playbook.data?.currentStepKey ?? steps.find((step) => !isDone(step))?.key;
  const selectedStep =
    steps.find((step) => step.key === selectedKey) ??
    steps.find((step) => step.key === currentStepKey) ??
    steps[steps.length - 1];
  const selectedIndex = selectedStep ? steps.indexOf(selectedStep) : -1;
  const payment = useQuery({
    queryKey: ['adminPaymentInvestigation', item.paymentId],
    queryFn: ({ signal }) =>
      getAdminPaymentInvestigation(item.paymentId!, signal),
    enabled: item.category === 'fare_dispute' && !!item.paymentId,
  });
  const evidence = payment.data?.attempts.find(
    (p) => p.paymentId === item.paymentId,
  );
  const active = playbook.data?.revision != null;
  const closed = ['resolved', 'dismissed'].includes(item.status);
  const owner = item.assignedTo === actorId;
  const dirty = !!(
    note ||
    // The browser keeps an open refund, so leaving the page loses nothing of it.
    (!openRefund && (refundNote || amount != null)) ||
    followUpAt ||
    progressAttempt
  );
  const validNote = note.trim().length >= 3 && note.trim().length <= 2000;
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({
        queryKey: ['criticality'],
      }),
      client.invalidateQueries({
        queryKey: ['adminPaymentInvestigation'],
      }),
      client.invalidateQueries({
        queryKey: ['adminWalletAudit'],
      }),
      client.invalidateQueries({
        queryKey: adminQueryKeys.rideActivity.all,
      }),
    ]);
  };
  const reportLate = useLateRefusal(`CR-${item.caseNumber}`);
  const refundError = (error: unknown) =>
    getMoneyActionError(
      error,
      'Review the current case evidence before retrying.',
    );
  const mutation = useMutation({
    mutationFn: async (
      action:
        | 'claim'
        | 'start'
        | 'progress'
        | 'refund'
        | 'resolve'
        | 'reopen'
        | 'waiting',
    ) => {
      if (action === 'claim')
        return {
          action,
          result: await claimCriticalityCase(item.id),
        };
      if (action === 'start')
        return {
          action,
          result: await startCasePlaybook(item.id),
        };
      if (action === 'progress') {
        // The request always targets the selected step, never a default.
        const request = progressAttempt ?? {
          id: createRequestId(),
          revision: playbook.data!.revision!,
          stepKey: selectedStep!.key,
          outcome: skipping ? 'skipped' : effectiveOutcome,
          note: note.trim(),
          evidenceId: evidenceId || undefined,
          followUpAt: followUpAt
            ? new Date(followUpAt).toISOString()
            : undefined,
          replace: replacing || undefined,
        };
        setProgressAttempt(request);
        return {
          action,
          result: await updateCasePlaybook(item.id, request, request.id),
        };
      }
      if (action === 'refund') {
        const press = startMoneyPress([`case:${item.id}`], [refundScope]);
        const request = refundAttempt ?? {
          amount: amount!,
          note: refundNote.trim(),
          destination,
          method,
        };
        // The open page can be old: another refund can be on record since, also from another tab.
        const { item: fresh } = await checkCaseBeforePayment(
          item.id,
          () => false,
        );
        if (
          // A repeat continues the refund only while the case shows no other one.
          (openRefund
            ? isNamedBy(openRefund, refundProof(fresh))
            : (fresh.refundId ?? null) !== (item.refundId ?? null)) ||
          (fresh.refundId && !isFinalStatus(fresh.refundStatus))
        )
          throw new UserFacingError(
            `We did not send this. The case now has a refund (${formatStatus(fresh.refundStatus ?? 'unknown')}). Check it first.`,
          );
        const operation =
          request.destination === 'wallet'
            ? refundCriticalityCaseToWallet
            : refundCriticalityCaseToSource;
        const { result } = await withAnswerLimit(
          sendMoneyRequest(
            {
              press,
              scope: refundScope,
              amount: request.amount,
              instruction: {
                note: request.note,
                destination: request.destination,
                method: request.method,
              },
              before: fresh.refundId ?? undefined,
              expectedKey: openRefund?.key,
              idOf: ({ refundId }: RefundToWalletResult) => refundId,
              isFinal: ({ status }) => isFinalStatus(status),
              mustBeNamed: true,
            },
            (key, login) =>
              operation(
                item.id,
                request.amount,
                request.note,
                request.method,
                'fare_dispute_adjustment',
                key,
                login,
              ),
          ),
          (error) => {
            if (error && refusalOf(moneyRecord(refundScope)) === error) {
              setFeedback({
                tone: 'error',
                title: 'Case action could not be completed',
                description: refundError(error),
              });
              reportLate('Payment of case', refundError(error));
            }
            void refresh();
          },
        );
        return { action, result };
      }
      return {
        action,
        result: await transitionCriticalityCase(
          item.id,
          action === 'resolve'
            ? 'resolved'
            : action === 'waiting'
              ? 'waiting_external'
              : 'reopened',
          note.trim(),
          action === 'resolve' ? resolution : undefined,
          playbook.data?.revision ?? undefined,
          followUpAt ? new Date(followUpAt).toISOString() : undefined,
        ),
      };
    },
    onSuccess: async ({ action, result }) => {
      if (action === 'refund' && 'communicationStatus' in result) {
        setFeedback({
          tone: 'info',
          title: `Refund ${result.status}`,
          description: `Communication status: ${result.communicationStatus}${result.notificationMethod ? ` (${result.notificationMethod})` : ''}. A submitted refund must complete before resolving.`,
        });
        setAmount(undefined);
        setRefundNote('');
      } else {
        setFeedback({
          tone: 'info',
          title:
            action === 'progress'
              ? skipping
                ? 'Step skipped'
                : 'Step recorded'
              : action === 'claim'
                ? 'Case claimed'
                : 'Case updated',
          description:
            action === 'progress'
              ? 'This is a manual record. Notification delivery and money movements are verified separately.'
              : 'The case history has been updated.',
        });
        if (action !== 'start' && action !== 'claim') {
          setNote('');
          setFollowUpAt('');
          setEvidenceId('');
          setProgressAttempt(undefined);
        }
        if (action === 'progress') {
          // Move on to the next step that needs attention.
          setSelectedKey(undefined);
          setReplacing(false);
          setSkipping(false);
        }
      }
      await refresh();
    },
    onError: (error, action) => {
      if (action === 'refund') {
        reportLate('Payment of case', refundError(error));
        void refresh();
      }
      const validationRejected =
        action === 'progress' &&
        (error as { response?: { status?: number } })?.response?.status === 400;
      // The API rejects invalid progress before writing it. Keep editable values,
      // but a corrected submission must receive a new request identity.
      // Missing responses and server failures retain the frozen retry payload.
      if (validationRejected) setProgressAttempt(undefined);
      setFeedback({
        tone: 'error',
        title: 'Case action could not be completed',
        description: validationRejected
          ? 'Your notes have been retained. Correct the rejected review details and submit again.'
          : 'Your notes have been retained. Review the current case evidence before retrying.',
      });
    },
    onSettled: () => {
      working.current = false;
    },
  });
  /** The refund is answered, so another press must not find its amount, its reason or its old error. */
  const clearRefund = () => {
    setAmount(undefined);
    setRefundNote('');
    if (mutation.isError && mutation.variables === 'refund') {
      mutation.reset();
      setFeedback(undefined);
    }
  };
  // After a refusal the fields must hold what we sent, also when the page was opened again in between.
  const openRefundKey = openRefund?.key;
  /** The payment that the fields belong to. Without one, somebody is writing a new refund. */
  const [draft, setDraft] = useState<{ key: string; startedAt: number }>();
  /** This payment is done, maybe seen by another tab. We say it once the case here shows the refund. */
  const [doneKey, setDoneKey] = useState<string>();
  useEffect(() => {
    if (!openRefund || !refundAttempt) return;
    setAmount(refundAttempt.amount);
    setRefundNote(refundAttempt.note);
    setDraft(openRefund);
    setDestination(refundAttempt.destination);
    setMethod(refundAttempt.method);
    // Only once for each request: `refundAttempt` is a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRefundKey]);
  const showRecorded = () => {
    // The answer itself said more already.
    if (mutation.isSuccess && mutation.variables === 'refund') return;
    setFeedback({
      tone: 'info',
      title: 'The case now has a refund',
      description: `Status: ${formatStatus(item.refundStatus ?? 'unknown')}. Check it before you send another one.`,
    });
  };
  // Once the payment is done, or another one has taken its place, the fields must not offer it again. After a refusal
  // they stay, because it can be corrected.
  useEffect(() => {
    if (
      mutation.isPending ||
      !draft ||
      openRefund ||
      // It never left, so nothing has happened to it.
      !refundRecord ||
      refundRecord.startedAt < draft.startedAt ||
      (refundRecord.key === draft.key && refundRecord.end === 'refused')
    )
      return;
    setDraft(undefined);
    clearRefund();
    setDoneKey(draft.key);
    if (!showsRefundOf(refundRecord, item.refundId)) void refresh();
  });
  useEffect(() => {
    if (
      !doneKey ||
      refundRecord?.key !== doneKey ||
      !showsRefundOf(refundRecord, item.refundId)
    )
      return;
    setDoneKey(undefined);
    showRecorded();
  });
  useRefundSettlement({
    scope: refundScope,
    request: refundRecord,
    item,
    isSending: mutation.isPending,
    onRecorded: showRecorded,
  });
  useEffect(() => {
    onGuardChange({
      caseId: item.id,
      busy: mutation.isPending,
      dirty,
      active,
    });
  }, [item.id, mutation.isPending, dirty, active, onGuardChange]);
  const run = (action: Parameters<typeof mutation.mutate>[0]) => {
    if (working.current) return;
    working.current = true;
    onGuardChange({
      caseId: item.id,
      busy: true,
      dirty,
      active,
    });
    mutation.mutate(action);
  };
  const ownError = mutation.error;
  const conflict =
    (ownError as { response?: { status?: number } } | null)?.response
      ?.status === 409;
  const isRefundError = mutation.variables === 'refund';
  /** The record knows the refusal of a refund. Its press adds that it sent nothing, or that we do not know the result. */
  const errors = [
    refusalOf(refundRecord),
    !isRefundError ||
    isNotSent(ownError) ||
    (openRefund && !openRefund.answerId && mayHaveWorked(ownError))
      ? ownError
      : null,
  ].filter((error, index, all) => error && all.indexOf(error) === index);
  const errorText = (error: unknown) => {
    const response = (
      error as { response?: { status?: number; data?: { error?: string } } }
    ).response;
    if (response?.status === 400 || response?.status === 409)
      return (
        response.data?.error ??
        'Review the current case evidence before retrying.'
      );
    return !mayHaveWorked(error) &&
      (error instanceof UserFacingError || error !== ownError || isRefundError)
      ? refundError(error)
      : 'The operation could not be confirmed. Your notes are retained; retry uses the same request identity.';
  };
  const notificationAvailable =
    method === 'push'
      ? !!item.userId
      : method === 'sms'
        ? item.phoneVerified
        : !!item.userEmail;
  const canRefund =
    active &&
    owner &&
    isSuperAdmin &&
    !closed &&
    evidence?.paymentType === 'mobile_money' &&
    evidence?.appliedToFare != null &&
    evidence.pendingRefund === 0 &&
    amount != null &&
    amount > 0 &&
    amount <= evidence.appliedToFare &&
    refundNote.trim().length >= 3 &&
    refundNote.trim().length <= 2000 &&
    notificationAvailable;
  const missingSteps = steps.filter(
    (step) => step.kind === 'manual' && !isDone(step),
  );
  const selectStep = (key: string) => {
    if (progressAttempt) return;
    setSelectedKey(key);
    setReplacing(false);
    setSkipping(false);
    const target = steps.find((step) => step.key === key);
    const first = target?.allowedOutcomes?.find((value) => value !== 'skipped');
    if (first) setOutcome(first);
  };
  const confirmReplace = async () => {
    if (!selectedStep) return;
    if (
      (await dialog.confirm(
        `Replace the recorded “${selectedStep.label}”? The current record stays in the audit timeline.`,
      )) === true
    ) {
      setReplacing(true);
      setSkipping(false);
      const first = selectedStep.allowedOutcomes?.find(
        (value) => value !== 'skipped',
      );
      if (first) setOutcome(first);
    }
  };
  const manualFormOpen =
    !!selectedStep &&
    selectedStep.kind === 'manual' &&
    (!isDone(selectedStep) || replacing);
  const contactOutcomes = (selectedStep?.allowedOutcomes ?? []).filter(
    (value) => value !== 'skipped',
  );
  // The recorded outcome always belongs to the selected step.
  const effectiveOutcome = contactOutcomes.includes(outcome)
    ? outcome
    : (contactOutcomes[0] ?? outcome);

  return (
    <section
      className="space-y-4"
      aria-label="Guided case review"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 max-sm:border-b max-sm:border-border max-sm:pb-2">
        <h3 className="admin-text-section">Guided review</h3>
        <p className="text-xs text-muted-foreground">
          {playbook.data?.templateVersion}
          {active ? ` · Revision ${playbook.data?.revision}` : ' · Not started'}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <DetailItem
          label="Next follow-up"
          value={
            item.followUpAt ? formatDate(item.followUpAt) : 'Not scheduled'
          }
        />
        {item.refundId && (
          <>
            <DetailItem
              label="Recorded refund status"
              value={item.refundStatus ?? 'Unknown'}
            />
            <DetailItem
              label="Refund notification delivery"
              value={
                item.refundNotificationStatus
                  ? `${item.refundNotificationStatus}${item.refundNotificationMethod ? ` (${item.refundNotificationMethod})` : ''}`
                  : 'Unknown'
              }
            />
          </>
        )}
      </div>
      {!owner && !closed && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">
            Only the case owner can record steps. Claim this case to work on it.
          </span>
          <button
            type="button"
            className="btn-secondary text-xs"
            disabled={mutation.isPending}
            onClick={() => run('claim')}
          >
            Claim case
          </button>
        </div>
      )}
      {playbook.isPending ? (
        <DataState
          kind="loading"
          label="Loading playbook…"
        />
      ) : playbook.isError ? (
        <InlineNotice
          tone="error"
          action={{
            label: 'Retry playbook',
            onClick: () => void playbook.refetch(),
          }}
        >
          Playbook evidence is unavailable.
        </InlineNotice>
      ) : !active ? (
        !closed && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              Start the guided review to work through each step in order.
            </p>
            <button
              className="btn-secondary"
              disabled={!owner || mutation.isPending}
              onClick={() => run('start')}
            >
              Start guided review
            </button>
          </div>
        )
      ) : (
        <>
          <StepSelector
            ariaLabel="Review steps"
            dataTour="case-review-steps"
            selectedKey={selectedStep?.key}
            onSelect={selectStep}
            disabled={!!progressAttempt}
            items={steps.map((step) => ({
              key: step.key,
              title: `Step ${step.order}`,
              description: step.label,
              badge: {
                label: STATUS_LABELS[step.status],
                className: `status-pill status-pill-${getStatusPillTone(step.status)}`,
              },
              meta:
                step.recordedAt && step.kind === 'manual'
                  ? `${step.actorName ?? 'Admin'} · ${formatDate(step.recordedAt)}`
                  : undefined,
            }))}
          />

          {selectedStep && (
            <div
              data-tour="case-review-workspace"
              className="space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
                    Step {selectedStep.order} of {steps.length}
                  </p>
                  <h4 className="admin-text-section">{selectedStep.label}</h4>
                </div>
                <FieldHelpButton
                  title={selectedStep.label}
                  description={
                    STEP_HELP[selectedStep.key] ??
                    'Review this step before moving on.'
                  }
                />
              </div>

              {selectedStep.kind === 'automatic' && (
                <div className="space-y-1 text-xs">
                  {selectedStep.status === 'blocked' ? (
                    <InlineNotice
                      tone="error"
                      role="status"
                    >
                      This automatic check did not pass. Review the linked
                      records below before continuing.
                      {selectedStep.outcome
                        ? ` (${selectedStep.outcome.replace(/_/g, ' ')})`
                        : ''}
                    </InlineNotice>
                  ) : (
                    <p className="text-muted-foreground">
                      Verified automatically from current records. Nothing to
                      record.
                      {selectedStep.outcome
                        ? ` (${selectedStep.outcome.replace(/_/g, ' ')})`
                        : ''}
                    </p>
                  )}
                  {selectedStep.evidence && (
                    <p className="break-all font-mono text-muted-foreground">
                      Evidence: {selectedStep.evidence}
                    </p>
                  )}
                </div>
              )}

              {selectedStep.kind === 'manual' &&
                isDone(selectedStep) &&
                !replacing && (
                  <div className="space-y-2 text-xs">
                    <p>
                      <span className="font-medium">
                        {OUTCOME_LABELS[selectedStep.outcome ?? ''] ??
                          selectedStep.outcome}
                      </span>{' '}
                      <span className="text-muted-foreground">
                        by {selectedStep.actorName ?? 'Admin'}
                        {selectedStep.recordedAt
                          ? `, ${formatDate(selectedStep.recordedAt)}`
                          : ''}
                      </span>
                    </p>
                    {selectedStep.note && (
                      <p className="whitespace-pre-wrap break-words">
                        {selectedStep.note}
                      </p>
                    )}
                    {selectedStep.evidence && (
                      <p className="break-all font-mono text-muted-foreground">
                        Evidence: {selectedStep.evidence}
                      </p>
                    )}
                    {!closed && (
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        disabled={!owner || mutation.isPending}
                        onClick={() => void confirmReplace()}
                      >
                        Replace this record
                      </button>
                    )}
                  </div>
                )}

              {manualFormOpen && !closed && (
                <div className="space-y-3">
                  {replacing && (
                    <InlineNotice tone="warning">
                      You are replacing the recorded step. The current record
                      stays in the audit timeline.
                    </InlineNotice>
                  )}
                  <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
                    {!skipping && contactOutcomes.length > 1 && (
                      <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <legend className="sr-only">Outcome</legend>
                        <span
                          aria-hidden="true"
                          className={FORM_LABEL_TEXT_CLASS}
                        >
                          Outcome
                        </span>
                        {contactOutcomes.map((value) => (
                          <label
                            key={value}
                            className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                          >
                            <InputControl
                              type="radio"
                              name={`outcome-${item.id}`}
                              checked={effectiveOutcome === value}
                              disabled={mutation.isPending || !!progressAttempt}
                              onChange={() => setOutcome(value)}
                              className="h-4 w-4 border-border text-primary focus:ring-primary/30"
                            />
                            <span>{OUTCOME_LABELS[value] ?? value}</span>
                          </label>
                        ))}
                      </fieldset>
                    )}
                    {selectedStep.skippable && (
                      <CheckboxField
                        label="Skip this step"
                        checked={skipping}
                        onChange={setSkipping}
                        disabled={mutation.isPending || !!progressAttempt}
                      />
                    )}
                  </div>
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                    <TextAreaField
                      label={
                        skipping
                          ? 'Reason for skipping (required)'
                          : selectedStep.key === 'evidence_review'
                            ? 'What you checked (required)'
                            : 'What you told the rider (required)'
                      }
                      rows={5}
                      inputClassName="min-h-28 py-2"
                      value={note}
                      onChange={setNote}
                      disabled={mutation.isPending || !!progressAttempt}
                      maxLength={2000}
                    />
                    <div className="space-y-3">
                      {!skipping && (
                        <div>
                          <p className={`mb-1 ${FORM_LABEL_CLASS}`}>
                            Evidence reference (optional)
                          </p>
                          <SelectorMenu
                            {...evidenceMenu}
                            disabled={mutation.isPending || !!progressAttempt}
                            onToggle={evidenceMenu.toggleMenu}
                            ariaLabel="Review evidence reference"
                            selectedLabel={
                              evidenceOptions.find(
                                (x) => x.value === evidenceId,
                              )?.label ?? 'Choose linked evidence'
                            }
                            options={evidenceOptions}
                            onSelect={(value) => {
                              setEvidenceId(value);
                              evidenceMenu.closeMenu();
                            }}
                          />
                        </div>
                      )}
                      <DateInputField
                        type="datetime-local"
                        label="Next follow-up (optional, local time)"
                        value={followUpAt}
                        onChange={setFollowUpAt}
                        disabled={mutation.isPending || !!progressAttempt}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="btn-primary"
                      disabled={!owner || !validNote || mutation.isPending}
                      onClick={() => run('progress')}
                    >
                      {progressAttempt
                        ? 'Retry the same submission'
                        : skipping
                          ? 'Skip step'
                          : replacing
                            ? 'Save replacement'
                            : selectedStep.key === 'evidence_review'
                              ? 'Record evidence review'
                              : 'Record contact outcome'}
                    </button>
                    {replacing && !progressAttempt && (
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={mutation.isPending}
                        onClick={() => {
                          setReplacing(false);
                          setSkipping(false);
                        }}
                      >
                        Cancel replacement
                      </button>
                    )}
                    {progressAttempt && conflict && (
                      <button
                        className="btn-secondary"
                        disabled={mutation.isPending}
                        onClick={async () => {
                          await playbook.refetch();
                          setProgressAttempt(undefined);
                        }}
                      >
                        Refresh progress and keep my note
                      </button>
                    )}
                  </div>
                </div>
              )}

              {selectedStep.kind === 'authorized_action' && (
                <div className="space-y-3">
                  {item.category === 'fare_dispute' &&
                    item.paymentId &&
                    !closed && (
                      <div className="space-y-3 border-t border-border pt-4">
                        <h4 className="admin-text-section">
                          Existing payment refund
                        </h4>
                        <p className="text-xs text-muted-foreground">
                          Established remaining fare:{' '}
                          {evidence?.appliedToFare == null
                            ? 'Unknown — review payment evidence'
                            : formatMoney(
                                evidence.appliedToFare,
                                item.currency,
                              )}
                          . Customer-reported amounts do not authorize a credit.
                        </p>
                        {payment.isError && (
                          <InlineNotice
                            tone="error"
                            action={{
                              label: 'Retry payment evidence',
                              onClick: () => void payment.refetch(),
                            }}
                          >
                            Payment evidence is unavailable.
                          </InlineNotice>
                        )}
                        {isSuperAdmin &&
                        evidence?.paymentType === 'mobile_money' ? (
                          <>
                            <NumberInputField
                              label="Refund amount (MWK)"
                              value={refundAttempt?.amount ?? amount}
                              onChange={setAmount}
                              min={0}
                              max={evidence?.appliedToFare ?? undefined}
                              disabled={mutation.isPending || !!refundAttempt}
                            />
                            <TextAreaField
                              label="Refund reason (required)"
                              value={refundAttempt?.note ?? refundNote}
                              onChange={setRefundNote}
                              rows={3}
                              maxLength={2000}
                              disabled={mutation.isPending || !!refundAttempt}
                            />
                            {!refundAttempt && (
                              <>
                                <SelectorMenu
                                  {...destinationMenu}
                                  disabled={mutation.isPending}
                                  onToggle={destinationMenu.toggleMenu}
                                  ariaLabel="Refund destination"
                                  selectedLabel={
                                    destination === 'wallet'
                                      ? 'Ecoride wallet'
                                      : 'Original mobile money source'
                                  }
                                  options={[
                                    {
                                      value: 'wallet',
                                      label: 'Ecoride wallet',
                                    },
                                    {
                                      value: 'original_source',
                                      label: 'Original mobile money source',
                                    },
                                  ]}
                                  onSelect={(value) => {
                                    setDestination(value);
                                    destinationMenu.closeMenu();
                                  }}
                                />
                                <SelectorMenu
                                  {...notificationMenu}
                                  disabled={mutation.isPending}
                                  onToggle={notificationMenu.toggleMenu}
                                  ariaLabel="Refund notification"
                                  selectedLabel={method.toUpperCase()}
                                  options={[
                                    {
                                      value: 'push',
                                      label: 'PUSH',
                                    },
                                    {
                                      value: 'sms',
                                      label: 'SMS',
                                    },
                                    {
                                      value: 'email',
                                      label: 'EMAIL',
                                    },
                                  ]}
                                  onSelect={(value) => {
                                    setMethod(
                                      value as RefundNotificationMethod,
                                    );
                                    notificationMenu.closeMenu();
                                  }}
                                />
                              </>
                            )}
                            {refundAttempt && !mutation.isPending && (
                              <p className="text-xs text-muted-foreground">
                                This request is fixed to{' '}
                                {formatMoney(
                                  refundAttempt.amount,
                                  item.currency,
                                )}{' '}
                                to{' '}
                                {refundAttempt.destination.replace(/_/g, ' ')}.{' '}
                                {openRefund.answerId
                                  ? 'Our server has recorded it, but the case does not show it yet.'
                                  : "We don't know its result yet."}{' '}
                                We can only send exactly the same one again: our
                                server does not make a second one of it.
                              </p>
                            )}
                            <button
                              className="btn-secondary"
                              disabled={
                                mutation.isPending ||
                                (!refundAttempt && !canRefund)
                              }
                              onClick={() => run('refund')}
                            >
                              {refundAttempt
                                ? 'Retry same refund request'
                                : 'Submit reviewed refund'}
                            </button>
                          </>
                        ) : isSuperAdmin ? (
                          <p className="text-xs text-muted-foreground">
                            {evidence?.paymentType === 'cash'
                              ? 'Review the cash collection and correction evidence below.'
                              : 'Payment method evidence is unavailable. Review the payment investigation before submitting a refund.'}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Refund actions require a super administrator.
                          </p>
                        )}
                      </div>
                    )}
                  {!closed && missingSteps.length > 0 && (
                    <InlineNotice tone="warning">
                      <p>Complete these steps before resolving:</p>
                      <ul className="mt-1 flex flex-wrap gap-2">
                        {missingSteps.map((step) => (
                          <li key={step.key}>
                            <button
                              type="button"
                              className="font-medium underline"
                              onClick={() => selectStep(step.key)}
                            >
                              Step {step.order}: {step.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </InlineNotice>
                  )}
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                    <TextAreaField
                      label={
                        closed
                          ? 'Reason for reopening (required)'
                          : 'Resolution explanation (required)'
                      }
                      rows={5}
                      inputClassName="min-h-28 py-2"
                      value={note}
                      onChange={setNote}
                      disabled={mutation.isPending || !!progressAttempt}
                      maxLength={2000}
                    />
                    <div className="space-y-3">
                      {!closed ? (
                        <>
                          <p className={`mb-1 ${FORM_LABEL_CLASS}`}>
                            Resolution
                          </p>
                          <SelectorMenu
                            {...resolutionMenu}
                            disabled={mutation.isPending}
                            onToggle={resolutionMenu.toggleMenu}
                            ariaLabel="Case resolution"
                            selectedLabel={
                              resolutions.find((x) => x.value === resolution)!
                                .label
                            }
                            options={resolutions}
                            onSelect={(value) => {
                              setResolution(value);
                              resolutionMenu.closeMenu();
                            }}
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              className="btn-primary"
                              disabled={
                                !owner ||
                                !validNote ||
                                mutation.isPending ||
                                missingSteps.length > 0 ||
                                !!progressAttempt ||
                                !!refundAttempt
                              }
                              onClick={() => run('resolve')}
                            >
                              Record resolution and close
                            </button>
                            <button
                              className="btn-secondary"
                              disabled={
                                !owner || !validNote || mutation.isPending
                              }
                              onClick={() => run('waiting')}
                            >
                              Record awaiting provider
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          className="btn-secondary"
                          disabled={!owner || !validNote || mutation.isPending}
                          onClick={() => run('reopen')}
                        >
                          Reopen for further review
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-between gap-2 border-t border-border pt-3">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  disabled={selectedIndex <= 0 || !!progressAttempt}
                  onClick={() => selectStep(steps[selectedIndex - 1].key)}
                >
                  ← Previous step
                </button>
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  disabled={
                    selectedIndex < 0 ||
                    selectedIndex >= steps.length - 1 ||
                    !!progressAttempt
                  }
                  onClick={() => selectStep(steps[selectedIndex + 1].key)}
                >
                  Next step →
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {errors.length > 0 && (
        <InlineNotice
          tone="error"
          action={{
            label: 'Refresh case evidence',
            onClick: () => void refresh(),
            disabled: mutation.isPending,
          }}
        >
          {errors.map(errorText).map((message) => (
            <p key={message}>{message}</p>
          ))}
        </InlineNotice>
      )}
      {feedback && (
        <ActionSnackbar
          {...feedback}
          onDismiss={() => setFeedback(undefined)}
        />
      )}
    </section>
  );
}
