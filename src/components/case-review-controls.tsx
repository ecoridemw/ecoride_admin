import { useEffect, useRef, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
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
} from '../types';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { createRequestId } from '../utils/request-id';
import {
  formatDate,
  formatMoney,
} from '../utils/formatters';
import { adminQueryKeys } from '../utils/admin-query';
import {
  NumberInputField,
  TextAreaField,
} from './form-controls';
import { DateInputField } from './date-controls';
import { SelectorMenu } from './selector-menu';
import { DetailItem } from './detail-item';
import {
  ActionSnackbar,
  type ActionSnackbarMessage,
} from './action-snackbar';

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
  const [stepKey, setStepKey] = useState('evidence_review');
  const [outcome, setOutcome] = useState('reviewed');
  const [resolution, setResolution] = useState(
    'explained_no_adjustment',
  );
  const [amount, setAmount] = useState<number>();
  const [refundNote, setRefundNote] = useState('');
  const [destination, setDestination] = useState('wallet');
  const [method, setMethod] =
    useState<RefundNotificationMethod>('push');
  const [refundAttempt, setRefundAttempt] = useState<{
    id: string;
    amount: number;
    note: string;
    destination: string;
    method: RefundNotificationMethod;
  }>();
  const [progressAttempt, setProgressAttempt] = useState<{
    id: string;
    revision: number;
    stepKey: string;
    outcome: string;
    note: string;
    followUpAt?: string;
    evidenceId?: string;
  }>();
  const [feedback, setFeedback] =
    useState<ActionSnackbarMessage>();
  const working = useRef(false);
  const stepMenu = useDropdownMenu();
  const outcomeMenu = useDropdownMenu();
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
    queryFn: ({ signal }) =>
      getCasePlaybook(item.id, signal),
  });
  const payment = useQuery({
    queryKey: ['adminPaymentInvestigation', item.paymentId],
    queryFn: ({ signal }) =>
      getAdminPaymentInvestigation(item.paymentId!, signal),
    enabled:
      item.category === 'fare_dispute' && !!item.paymentId,
  });
  const evidence = payment.data?.attempts.find(
    (p) => p.paymentId === item.paymentId,
  );
  const active = playbook.data?.revision != null;
  const closed = ['resolved', 'dismissed'].includes(
    item.status,
  );
  const owner = item.assignedTo === actorId;
  const dirty = !!(
    note ||
    refundNote ||
    amount != null ||
    followUpAt ||
    refundAttempt ||
    progressAttempt
  );
  const validNote =
    note.trim().length >= 3 && note.trim().length <= 2000;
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
  const mutation = useMutation({
    mutationFn: async (
      action:
        | 'start'
        | 'progress'
        | 'refund'
        | 'resolve'
        | 'reopen'
        | 'waiting',
    ) => {
      if (action === 'start')
        return {
          action,
          result: await startCasePlaybook(item.id),
        };
      if (action === 'progress') {
        const request = progressAttempt ?? {
          id: createRequestId(),
          revision: playbook.data!.revision!,
          stepKey,
          outcome,
          note: note.trim(),
          evidenceId: evidenceId || undefined,
          followUpAt: followUpAt
            ? new Date(followUpAt).toISOString()
            : undefined,
        };
        setProgressAttempt(request);
        return {
          action,
          result: await updateCasePlaybook(
            item.id,
            request,
            request.id,
          ),
        };
      }
      if (action === 'refund') {
        const request = refundAttempt ?? {
          id: createRequestId(),
          amount: amount!,
          note: refundNote.trim(),
          destination,
          method,
        };
        setRefundAttempt(request);
        const operation =
          request.destination === 'wallet'
            ? refundCriticalityCaseToWallet
            : refundCriticalityCaseToSource;
        return {
          action,
          result: await operation(
            item.id,
            request.amount,
            request.note,
            request.method,
            'fare_dispute_adjustment',
            request.id,
          ),
        };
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
          followUpAt
            ? new Date(followUpAt).toISOString()
            : undefined,
        ),
      };
    },
    onSuccess: async ({ action, result }) => {
      if (
        action === 'refund' &&
        'communicationStatus' in result
      ) {
        setFeedback({
          tone: 'info',
          title: `Refund ${result.status}`,
          description: `Communication status: ${result.communicationStatus}${result.notificationMethod ? ` (${result.notificationMethod})` : ''}. A submitted refund must complete before resolving.`,
        });
        setRefundAttempt(undefined);
        setAmount(undefined);
        setRefundNote('');
      } else {
        setFeedback({
          tone: 'info',
          title:
            action === 'progress'
              ? 'Review evidence recorded'
              : 'Case updated',
          description:
            action === 'progress'
              ? 'This is a manual record. Notification delivery and money movements are verified separately.'
              : 'The case history has been updated.',
        });
        if (action !== 'start') {
          setNote('');
          setFollowUpAt('');
          setProgressAttempt(undefined);
        }
      }
      await refresh();
    },
    onError: (error, action) => {
      const validationRejected =
        action === 'progress' &&
        (error as { response?: { status?: number } })
          ?.response?.status === 400;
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
  useEffect(() => {
    onGuardChange({
      caseId: item.id,
      busy: mutation.isPending,
      dirty,
      active,
    });
  }, [
    item.id,
    mutation.isPending,
    dirty,
    active,
    onGuardChange,
  ]);
  const run = (
    action: Parameters<typeof mutation.mutate>[0],
  ) => {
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
  const errorData = (
    mutation.error as {
      response?: {
        status?: number;
        data?: { error?: string };
      };
    } | null
  )?.response;
  const conflict = errorData?.status === 409;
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
  return (
    <section
      className="space-y-4 border-t border-border pt-4"
      aria-label="Case review and playbook"
    >
      <h3 className="font-semibold">
        Case review and playbook
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <DetailItem
          label="Next follow-up"
          value={
            item.followUpAt
              ? formatDate(item.followUpAt)
              : 'Not scheduled'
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
      {playbook.isPending ? (
        <p
          role="status"
          className="text-xs text-muted-foreground"
        >
          Loading playbook…
        </p>
      ) : playbook.isError ? (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          Playbook evidence is unavailable.{' '}
          <button
            className="btn-secondary text-xs"
            onClick={() => void playbook.refetch()}
          >
            Retry playbook
          </button>
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {playbook.data?.templateVersion} ·{' '}
            {active
              ? `Revision ${playbook.data?.revision}`
              : 'Not started'}
            . Automatic evidence is read from current
            records; manual notes do not confirm payment or
            delivery.
          </p>
          {!active && !closed && (
            <button
              className="btn-secondary"
              disabled={!owner || mutation.isPending}
              onClick={() => run('start')}
            >
              Start guided review
            </button>
          )}
          {active && (
            <p className="text-xs text-muted-foreground">
              Next step:{' '}
              {playbook.data?.steps.find(
                (step) => !step.verified,
              )?.label ??
                'Review the recorded outcome before closing.'}
            </p>
          )}
          {active && (
            <ol className="space-y-3">
              {playbook.data?.steps.map((step) => (
                <li
                  key={step.key}
                  className="rounded border border-border p-3 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="font-semibold">
                      {step.label}
                    </span>
                    <span
                      className={
                        step.verified
                          ? 'badge badge-green'
                          : 'badge badge-gray'
                      }
                    >
                      {step.verified
                        ? step.kind === 'manual'
                          ? 'Recorded'
                          : 'Verified'
                        : 'Review required'}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {step.kind.replace(/_/g, ' ')}
                    {step.outcome
                      ? ` · ${step.outcome.replace(/_/g, ' ')}`
                      : ''}
                  </p>
                  {step.note && (
                    <p className="mt-1 whitespace-pre-wrap break-words">
                      {step.note}
                    </p>
                  )}
                  {step.recordedAt && (
                    <p className="mt-1 text-muted-foreground">
                      {formatDate(step.recordedAt)}
                      {step.actorId
                        ? ` · ${step.actorId}`
                        : ''}
                    </p>
                  )}
                  {step.evidence && (
                    <p className="mt-1 break-all font-mono text-muted-foreground">
                      Evidence: {step.evidence}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      {!owner && (
        <p className="text-xs text-muted-foreground">
          Claim this case to record a review or resolution.
        </p>
      )}
      {active && !closed && (
        <>
          <SelectorMenu
            {...stepMenu}
            disabled={
              mutation.isPending || !!progressAttempt
            }
            onToggle={stepMenu.toggleMenu}
            ariaLabel="Review step"
            selectedLabel={
              stepKey === 'evidence_review'
                ? 'Evidence review'
                : 'Customer explanation'
            }
            options={[
              {
                value: 'evidence_review',
                label: 'Evidence review',
              },
              {
                value: 'customer_explanation',
                label: 'Customer explanation',
              },
            ]}
            onSelect={(value) => {
              setStepKey(value);
              stepMenu.closeMenu();
            }}
          />
          <SelectorMenu
            {...outcomeMenu}
            disabled={
              mutation.isPending || !!progressAttempt
            }
            onToggle={outcomeMenu.toggleMenu}
            ariaLabel="Recorded contact outcome"
            selectedLabel={
              outcome === 'reviewed'
                ? 'Reviewed'
                : outcome === 'contacted'
                  ? 'Contact recorded'
                  : 'Not contacted'
            }
            options={[
              { value: 'reviewed', label: 'Reviewed' },
              {
                value: 'contacted',
                label: 'Contact recorded',
              },
              {
                value: 'not_contacted',
                label: 'Not contacted',
              },
            ]}
            onSelect={(value) => {
              setOutcome(value);
              outcomeMenu.closeMenu();
            }}
          />
        </>
      )}
      {(active || item.category === 'fare_dispute') && (
        <>
          <TextAreaField
            label="Review or resolution explanation (required)"
            rows={3}
            value={note}
            onChange={setNote}
            disabled={
              mutation.isPending || !!progressAttempt
            }
            maxLength={2000}
          />
          {!closed && active && (
            <>
              <SelectorMenu
                {...evidenceMenu}
                disabled={
                  mutation.isPending || !!progressAttempt
                }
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
              <DateInputField
                type="datetime-local"
                label="Next follow-up (optional, local time)"
                value={followUpAt}
                onChange={setFollowUpAt}
                disabled={
                  mutation.isPending || !!progressAttempt
                }
              />
              <button
                className="btn-secondary"
                disabled={
                  !owner || !validNote || mutation.isPending
                }
                onClick={() => run('progress')}
              >
                {progressAttempt
                  ? 'Retry recording the same review'
                  : 'Record review step'}
              </button>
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
            </>
          )}
          {!closed ? (
            <>
              <SelectorMenu
                {...resolutionMenu}
                disabled={mutation.isPending}
                onToggle={resolutionMenu.toggleMenu}
                ariaLabel="Case resolution"
                selectedLabel={
                  resolutions.find(
                    (x) => x.value === resolution,
                  )!.label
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
                    playbook.isError ||
                    playbook.isPending ||
                    !!progressAttempt ||
                    !!refundAttempt ||
                    !active
                  }
                  onClick={() => run('resolve')}
                >
                  Record resolution and close
                </button>
                <button
                  className="btn-secondary"
                  disabled={
                    !owner ||
                    !validNote ||
                    mutation.isPending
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
              disabled={
                !owner ||
                !validNote ||
                mutation.isPending ||
                playbook.isError ||
                playbook.isPending
              }
              onClick={() => run('reopen')}
            >
              Reopen for further review
            </button>
          )}
        </>
      )}
      {item.category === 'fare_dispute' &&
        item.paymentId &&
        !closed && (
          <div className="space-y-3 border-t border-border pt-4">
            <h4 className="text-sm font-semibold">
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
              . Customer-reported amounts do not authorize a
              credit.
            </p>
            {payment.isError && (
              <p
                role="alert"
                className="text-xs text-destructive"
              >
                Payment evidence is unavailable.{' '}
                <button
                  className="btn-secondary"
                  onClick={() => void payment.refetch()}
                >
                  Retry payment evidence
                </button>
              </p>
            )}
            {isSuperAdmin &&
            evidence?.paymentType === 'mobile_money' ? (
              <>
                <NumberInputField
                  label="Refund amount (MWK)"
                  value={amount}
                  onChange={setAmount}
                  min={0}
                  max={evidence?.appliedToFare ?? undefined}
                  disabled={
                    mutation.isPending || !!refundAttempt
                  }
                />
                <TextAreaField
                  label="Refund reason (required)"
                  value={refundNote}
                  onChange={setRefundNote}
                  rows={3}
                  maxLength={2000}
                  disabled={
                    mutation.isPending || !!refundAttempt
                  }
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
                          label:
                            'Original mobile money source',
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
                        { value: 'push', label: 'PUSH' },
                        { value: 'sms', label: 'SMS' },
                        { value: 'email', label: 'EMAIL' },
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
                {refundAttempt && (
                  <p className="text-xs text-muted-foreground">
                    This request is fixed to{' '}
                    {formatMoney(
                      refundAttempt.amount,
                      item.currency,
                    )}{' '}
                    to{' '}
                    {refundAttempt.destination.replace(
                      /_/g,
                      ' ',
                    )}
                    . Retry uses the same request identity;
                    investigate uncertain results before
                    starting another adjustment.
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
                Refund actions require a super
                administrator.
              </p>
            )}
          </div>
        )}
      {mutation.isError && (
        <div
          role="alert"
          className="space-y-2 text-xs text-destructive"
        >
          <p>
            {errorData?.status === 400 || conflict
              ? (errorData.data?.error ??
                'Review the current case evidence before retrying.')
              : 'The operation could not be confirmed. Your notes are retained; retry uses the same request identity.'}
          </p>
          <button
            className="btn-secondary"
            disabled={mutation.isPending}
            onClick={() => void refresh()}
          >
            Refresh case evidence
          </button>
        </div>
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
