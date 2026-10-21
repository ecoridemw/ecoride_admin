import { useCallback, useRef, useState } from 'react';
import {
  ActionSnackbar,
  type ActionSnackbarMessage,
} from './action-snackbar';
import { useQueryErrorNotice } from '../hooks/use-query-error-notice';
import { FieldHelpButton } from './field-help-button';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useAuth } from '../context/auth-context';
import { hasAdminTier } from '../utils/admin-access';
import { createRequestId } from '../utils/request-id';
import {
  formatDate,
  formatMoney,
} from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import {
  TextAreaField,
  TextInputField,
} from './form-controls';
import { DataPagination } from './data-page-primitives';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import { EcorideCloseIcon } from '@/icons-barrel';
import type { WalletAllocationOtp } from '../types';
import {
  approveWalletDeallocation,
  getWalletDeallocation,
  listWalletDeallocations,
  listWalletGrants,
  previewWalletDeallocation,
  previewAllocationRevocation,
  reconcileWalletGrants,
  requestWalletDeallocationOtp,
  submitWalletDeallocation,
  type WalletDeallocation,
} from '../wallet-deallocations-api';

function operationError(error: unknown) {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: { error?: string };
      };
    }
  )?.response;
  return response?.status &&
    [400, 403, 409, 429].includes(response.status)
    ? (response.data?.error ??
        'Check the review and try again.')
    : 'The request could not be completed. Retry the same review to check its status.';
}

export function WalletDeallocationPanel({
  onClose,
  userId,
  recipientId,
  revocation,
}: {
  onClose: () => void;
  userId?: string;
  recipientId?: string;
  revocation?: {
    allocationId: string;
    recipientIds?: string[];
  };
}) {
  const noticeSequence = useRef(0);
  const [notice, setNotice] = useState<
    (ActionSnackbarMessage & { id: number }) | null
  >(null);
  const notify = useCallback(
    (value: ActionSnackbarMessage | null) =>
      setNotice(
        value
          ? { ...value, id: ++noticeSequence.current }
          : null,
      ),
    [],
  );
  const dismissNotice = useCallback(
    () => setNotice(null),
    [],
  );
  const { user } = useAuth();
  const canAuthorize = hasAdminTier(user, 'super_admin');
  const cache = useQueryClient();
  const [section, setSection] = useState<'new' | 'history'>(
    'new',
  );
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [amounts, setAmounts] = useState<
    Record<string, string>
  >({});
  const [reason, setReason] = useState('');
  const [requestId, setRequestId] =
    useState(createRequestId);
  const [operationId, setOperationId] = useState<string>();
  const [otp, setOtp] = useState<WalletAllocationOtp>();
  const [digits, setDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill(''),
  );
  const grants = useQuery({
    queryKey: [
      'adminWallets',
      'grants',
      userId,
      recipientId,
    ],
    queryFn: ({ signal }) =>
      listWalletGrants(userId, recipientId, signal),
    enabled:
      !revocation && !operationId && section === 'new',
  });
  const history = useQuery({
    queryKey: ['adminWallets', 'deallocations'],
    queryFn: ({ signal }) =>
      listWalletDeallocations(signal),
    enabled:
      !revocation && !operationId && section === 'history',
  });
  const review = useQuery({
    queryKey: ['adminWallets', 'deallocation', operationId],
    queryFn: ({ signal }) =>
      getWalletDeallocation(operationId!, signal),
    enabled: !!operationId,
  });
  const refresh = async (operation: WalletDeallocation) => {
    cache.setQueryData(
      ['adminWallets', 'deallocation', operation.id],
      operation,
    );
    setOperationId(operation.id);
    await Promise.all(
      [
        ['adminWallets'],
        ['riders'],
        ['rider'],
        ['adminSpecialRewards'],
      ].map((queryKey) =>
        cache.invalidateQueries({ queryKey }),
      ),
    );
  };
  const preview = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Credit action failed',
        description: operationError(error),
      }),
    mutationFn: () =>
      revocation
        ? previewAllocationRevocation({
            requestId,
            reason,
            ...revocation,
          })
        : previewWalletDeallocation({
            requestId,
            reason,
            items: Object.entries(amounts)
              .filter(([, value]) => value !== '')
              .map(([grantId, value]) => ({
                grantId,
                amount: Number(value),
              })),
          }),
    onSuccess: refresh,
  });
  const sendOtp = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Credit action failed',
        description: operationError(error),
      }),
    mutationFn: () =>
      requestWalletDeallocationOtp(operationId!),
    onSuccess: (value) => {
      setOtp(value);
      setDigits(Array(OTP_LENGTH).fill(''));
    },
  });
  const submit = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Credit action failed',
        description: operationError(error),
      }),
    mutationFn: () =>
      submitWalletDeallocation(operationId!, {
        otpId: otp!.otpId,
        otpCode: digits.join(''),
        snapshotHash: review.data!.snapshotHash,
      }),
    onSuccess: refresh,
  });
  const approve = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Credit action failed',
        description: operationError(error),
      }),
    mutationFn: () =>
      approveWalletDeallocation(operationId!),
    onSuccess: refresh,
  });
  const reconcile = useMutation({
    onMutate: () => notify(null),
    onError: (error) =>
      notify({
        tone: 'error',
        title: 'Credit action failed',
        description: operationError(error),
      }),
    mutationFn: (apply: boolean) =>
      reconcileWalletGrants(userId!, apply),
    onSuccess: () =>
      cache.invalidateQueries({
        queryKey: ['adminWallets'],
      }),
  });
  const busy =
    preview.isPending ||
    sendOtp.isPending ||
    submit.isPending ||
    approve.isPending ||
    reconcile.isPending;
  useQueryErrorNotice(
    grants.error,
    'Could not load credit grants',
    operationError,
    notify,
  );
  useQueryErrorNotice(
    history.error,
    'Could not load credit reviews',
    operationError,
    notify,
  );
  useQueryErrorNotice(
    review.error,
    'Could not load credit review',
    operationError,
    notify,
  );
  const edit = () => {
    setRequestId(createRequestId());
    preview.reset();
  };
  const back = () => {
    setOperationId(undefined);
    setOtp(undefined);
    setDigits(Array(OTP_LENGTH).fill(''));
    setAmounts({});
    setRequestId(createRequestId());
    preview.reset();
    sendOtp.reset();
    submit.reset();
    approve.reset();
  };
  const filtered = (grants.data ?? []).filter((g) =>
    `${g.name} ${g.id} ${g.userId}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const rows = filtered.slice((page - 1) * 20, page * 20);
  const selected = Object.entries(amounts).filter(
    ([, amount]) => amount !== '',
  );
  const invalidAmounts = selected.some(
    ([id, amount]) =>
      !Number.isFinite(Number(amount)) ||
      Number(amount) <= 0 ||
      Number(amount) >
        (grants.data?.find((g) => g.id === id)?.available ??
          0),
  );
  const operation = review.data;
  const total =
    operation?.items.reduce(
      (sum, item) => sum + item.amount,
      0,
    ) ?? 0;
  const expired = operation
    ? new Date(operation.expiresAt).getTime() <= Date.now()
    : false;
  return (
    <>
      <AdminSidePanel
        size="lg"
        labelledBy="wallet-deallocation-title"
        onClose={onClose}
        closeDisabled={busy}
      >
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <h2
              id="wallet-deallocation-title"
              className="text-lg font-semibold"
            >
              {revocation || operation?.allocationId
                ? 'Revoke reward awards'
                : 'Deallocate unused ride credit'}
            </h2>
            <FieldHelpButton
              title="Revocation and unused credit"
              description="Unissued awards are cancelled without a wallet debit. Only unused, unreserved credited amounts can be reclaimed. Spent credit and ride reservations stay protected."
            />
          </div>
          <button
            type="button"
            className="admin-icon-button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close deallocation panel"
          >
            <EcorideCloseIcon sx={{ fontSize: 18 }} />
          </button>
        </header>
        <div className="space-y-2 p-5">
          {!operationId && !revocation && (
            <ClickableSelectorTab
              items={[
                { value: 'new', label: 'Select grants' },
                {
                  value: 'history',
                  label: 'Reviews and history',
                },
              ]}
              activeValue={section}
              onChange={setSection}
              ariaLabel="Deallocation sections"
            />
          )}
          {!operationId && section === 'new' && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                preview.mutate();
              }}
            >
              <fieldset
                disabled={busy || !canAuthorize}
                className="space-y-4"
              >
                {!revocation && (
                  <>
                    <TextInputField
                      label="Search loaded grants by rider or ID"
                      value={search}
                      onChange={(value) => {
                        setSearch(value);
                        setPage(1);
                      }}
                    />
                    <p className="text-xs text-muted-foreground">
                      Newest 500 grants. Open a rider’s
                      wallet audit to inspect their complete
                      selection. Historical grants require a
                      reconciliation report before
                      deallocation.
                    </p>
                    {userId && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() =>
                          reconcile.mutate(false)
                        }
                      >
                        Preview reconciliation report
                      </button>
                    )}
                    {reconcile.data && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() =>
                          reconcile.mutate(true)
                        }
                      >
                        Save reconciliation report
                      </button>
                    )}
                    {reconcile.data && (
                      <p
                        role="status"
                        className="text-xs"
                      >
                        Reconciliation:{' '}
                        {reconcile.data.status}.{' '}
                        {reconcile.data.detail}
                      </p>
                    )}
                    {grants.isPending ? (
                      <p role="status">
                        Loading credit grants…
                      </p>
                    ) : grants.isError ? (
                      <p role="alert">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() =>
                            void grants.refetch()
                          }
                        >
                          Retry loading grants
                        </button>
                      </p>
                    ) : (
                      <>
                        {filtered.length === 0 && (
                          <p className="text-xs">
                            No attributed grants found. Open
                            the rider’s wallet audit to
                            reconcile historical credit.
                          </p>
                        )}
                        <div className="px-5 -mx-5 border-t border-border">
                          {rows.map((grant) => (
                            <div
                              key={grant.id}
                              className="space-y-2 py-4 px-5 -mx-5 text-xs border-b border-border"
                            >
                              <p className="font-medium">
                                {grant.name} ·{' '}
                                {grant.campaignId
                                  ? 'Campaign credit'
                                  : 'Admin allocation'}{' '}
                                ·{' '}
                                {formatDate(grant.issuedAt)}
                              </p>
                              <p>
                                Issued{' '}
                                {formatMoney(grant.issued)}{' '}
                                · Spent{' '}
                                {formatMoney(
                                  grant.consumed,
                                )}{' '}
                                · Reserved{' '}
                                {formatMoney(
                                  grant.reserved,
                                )}{' '}
                                · Deallocated{' '}
                                {formatMoney(
                                  grant.deallocated,
                                )}
                              </p>
                              <p>
                                Net credit{' '}
                                {formatMoney(
                                  grant.issued -
                                    grant.deallocated,
                                )}{' '}
                                · Available to deallocate{' '}
                                <strong>
                                  {formatMoney(
                                    grant.available,
                                  )}
                                </strong>
                              </p>
                              <p className="break-all font-mono text-muted-foreground">
                                Grant {grant.id}
                                {grant.campaignId &&
                                  ` · Campaign ${grant.campaignId}`}
                              </p>
                              {!grant.canDeallocate ? (
                                <p className="text-muted-foreground">
                                  Unavailable: credit is
                                  reserved/spent or
                                  deallocation has not been
                                  enabled for this grant.
                                </p>
                              ) : (
                                <div className="flex items-end gap-2">
                                  <TextInputField
                                    label={`Amount to remove from ${grant.name}`}
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    max={grant.available}
                                    value={
                                      amounts[grant.id] ??
                                      ''
                                    }
                                    onChange={(value) => {
                                      setAmounts((old) => ({
                                        ...old,
                                        [grant.id]: value,
                                      }));
                                      edit();
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    onClick={() => {
                                      setAmounts((old) => ({
                                        ...old,
                                        [grant.id]: String(
                                          grant.available,
                                        ),
                                      }));
                                      edit();
                                    }}
                                  >
                                    Use available
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                        <DataPagination
                          page={page}
                          pageSize={20}
                          totalCount={filtered.length}
                          totalPages={Math.max(
                            1,
                            Math.ceil(filtered.length / 20),
                          )}
                          canPrev={page > 1}
                          canNext={
                            page * 20 < filtered.length
                          }
                          onPrev={() =>
                            setPage((value) => value - 1)
                          }
                          onNext={() =>
                            setPage((value) => value + 1)
                          }
                        />
                      </>
                    )}
                  </>
                )}
                {revocation && (
                  <p className="text-xs">
                    {revocation.recipientIds
                      ? `${revocation.recipientIds.length} selected riders`
                      : 'All non-revoked riders in this allocation'}
                  </p>
                )}
                <TextAreaField
                  label="Reason (recorded in the audit)"
                  required
                  minLength={3}
                  maxLength={500}
                  value={reason}
                  onChange={(value) => {
                    setReason(value);
                    edit();
                  }}
                />
                {!revocation && (
                  <p className="text-xs">
                    {selected.length} grants selected ·{' '}
                    {formatMoney(
                      selected.reduce(
                        (sum, [, value]) =>
                          sum + (Number(value) || 0),
                        0,
                      ),
                    )}
                  </p>
                )}
                {invalidAmounts && !revocation && (
                  <p
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    Each amount must be positive and no
                    greater than its grant’s available
                    credit.
                  </p>
                )}
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    busy ||
                    (!revocation &&
                      (grants.isFetching ||
                        grants.isError ||
                        selected.length === 0 ||
                        invalidAmounts))
                  }
                >
                  {preview.isPending
                    ? 'Freezing review…'
                    : revocation
                      ? 'Review revocation'
                      : 'Review deallocation'}
                </button>
              </fieldset>
              {!canAuthorize && (
                <p className="text-xs">
                  A super administrator must create and
                  authorize a deallocation.
                </p>
              )}
            </form>
          )}
          {!operationId && section === 'history' && (
            <>
              {history.isPending ? (
                <p role="status">Loading deallocations…</p>
              ) : history.isError ? (
                <p role="alert">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void history.refetch()}
                  >
                    Retry loading reviews
                  </button>
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {history.data.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      className="block w-full p-3 text-left text-xs hover:bg-muted"
                      onClick={() => {
                        setOperationId(item.id);
                        setOtp(undefined);
                      }}
                    >
                      <span className="font-medium">
                        {item.reason}
                      </span>
                      <span className="mt-1 block">
                        {formatMoney(
                          item.items.reduce(
                            (sum, i) => sum + i.amount,
                            0,
                          ),
                        )}{' '}
                        · {item.status.replace(/_/g, ' ')} ·{' '}
                        {formatDate(item.createdAt)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {operationId && (
            <>
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={back}
              >
                {revocation
                  ? 'Change revocation reason'
                  : 'Back to grants'}
              </button>
              {review.isPending ? (
                <p role="status">
                  Loading immutable review…
                </p>
              ) : review.isError ? (
                <p role="alert">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void review.refetch()}
                  >
                    Retry loading review
                  </button>
                </p>
              ) : (
                operation && (
                  <>
                    <section
                      className="space-y-2 rounded-md border border-border bg-muted/30 p-4 text-sm"
                      aria-label="Immutable deallocation review"
                    >
                      <h3 className="font-semibold">
                        {operation.status === 'completed'
                          ? operation.allocationId
                            ? 'Awards revoked'
                            : 'Credit deallocated'
                          : 'Review before authorization'}
                      </h3>
                      <p>{operation.reason}</p>
                      <p>
                        {operation.recipients
                          ? `${operation.recipients.length} awards · unused credit to reclaim`
                          : `${operation.items.length} grants`}{' '}
                        ·{' '}
                        <strong>
                          {formatMoney(total)}
                        </strong>
                      </p>
                      <p className="text-xs">
                        Status:{' '}
                        {operation.status.replace(
                          /_/g,
                          ' ',
                        )}{' '}
                        · Expires{' '}
                        {formatDate(operation.expiresAt)}
                      </p>
                      <FieldHelpButton
                        title="Review verification"
                        description="Award status and available credit are checked again on confirmation. If either changes, create a fresh review."
                      />
                      {operation.recipients && (
                        <div className="space-y-1 text-xs">
                          {operation.recipients.map(
                            (recipient) => (
                              <p key={recipient.id}>
                                {recipient.name}:{' '}
                                {recipient.status ===
                                'credited'
                                  ? 'reclaim reviewed unused credit'
                                  : 'cancel award; no wallet debit'}
                              </p>
                            ),
                          )}
                        </div>
                      )}
                      {operation.requiresApproval && (
                        <p className="text-xs">
                          A different super administrator
                          must approve after OTP
                          verification.
                        </p>
                      )}
                    </section>
                    <div className="divide-y divide-border">
                      {operation.items.map((item) => (
                        <div
                          className="space-y-1 py-3 text-xs"
                          key={item.grantId}
                        >
                          <p className="break-all font-mono">
                            Rider {item.userId} · Grant{' '}
                            {item.grantId}
                          </p>
                          <p>
                            Remove{' '}
                            {formatMoney(item.amount)} ·
                            Reviewed available{' '}
                            {formatMoney(item.available)}
                          </p>
                          <p>
                            Issued{' '}
                            {formatMoney(item.issued)} ·
                            Spent{' '}
                            {formatMoney(item.consumed)} ·
                            Reserved{' '}
                            {formatMoney(item.reserved)} ·
                            Previously deallocated{' '}
                            {formatMoney(item.deallocated)}
                          </p>
                          {item.ledgerId && (
                            <p className="break-all font-mono text-muted-foreground">
                              Debit ledger {item.ledgerId}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    {operation.status !== 'completed' &&
                      expired && (
                        <p
                          role="alert"
                          className="text-xs"
                        >
                          This review expired. Create a new
                          review.
                        </p>
                      )}
                    {operation.status === 'preview' &&
                      !expired &&
                      canAuthorize &&
                      operation.actorId === user?.id && (
                        <div className="space-y-3">
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={busy}
                            onClick={() => sendOtp.mutate()}
                          >
                            {sendOtp.isPending
                              ? 'Sending code…'
                              : otp
                                ? 'Resend verification code'
                                : 'Send admin verification code'}
                          </button>
                          {otp && (
                            <>
                              <p className="text-xs">
                                Code sent to{' '}
                                {otp.destinationMasked}.
                                Expires{' '}
                                {formatDate(otp.expiresAt)}.
                              </p>
                              <OtpCodeInput
                                digits={digits}
                                onDigitsChange={setDigits}
                                autoFocusKey={otp.otpId}
                                disabled={busy}
                                extraClasses="otp-code-input-alt"
                              />
                              <button
                                type="button"
                                className="btn-primary"
                                disabled={
                                  busy ||
                                  digits.join('').length !==
                                    OTP_LENGTH
                                }
                                onClick={() =>
                                  submit.mutate()
                                }
                              >
                                {operation.requiresApproval
                                  ? 'Verify and request approval'
                                  : operation.allocationId
                                    ? `Verify and revoke (${operation.recipients?.length ?? 0})`
                                    : `Verify and deallocate ${formatMoney(total)}`}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    {operation.status ===
                      'awaiting_approval' &&
                      !expired &&
                      canAuthorize &&
                      operation.actorId !== user?.id && (
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={busy}
                          onClick={() => approve.mutate()}
                        >
                          {operation.allocationId
                            ? 'Approve revocation'
                            : `Approve and deallocate ${formatMoney(total)}`}
                        </button>
                      )}
                    {operation.status === 'completed' && (
                      <p
                        role="status"
                        className="text-xs"
                      >
                        {operation.allocationId
                          ? 'Revocation saved.'
                          : 'The debit and audit record are saved.'}
                      </p>
                    )}
                  </>
                )
              )}
            </>
          )}
        </div>
      </AdminSidePanel>
      {notice && (
        <ActionSnackbar
          key={notice.id}
          {...notice}
          onDismiss={dismissNotice}
        />
      )}
    </>
  );
}
