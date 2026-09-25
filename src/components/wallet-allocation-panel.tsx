import { WalletDeallocationPanel } from './wallet-deallocation-panel';
import { RiderImportPreview } from './rider-import-preview';
import type { RiderImportSelection } from '../rider-imports-api';
import { SplitDateTimeField } from './date-controls';
import {
  WalletAudienceRanges,
  walletAudienceRangeFields as rangeFields,
  type WalletAudienceRangeKey as RangeKey,
} from './wallet-audience-ranges';
import { useDeferredValue, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  approveWalletAllocation,
  getWalletAllocation,
  getWalletAllocationRecipients,
  listWalletAllocations,
  previewWalletAllocation,
  requestWalletAllocationOtp,
  resumeWalletAllocation,
  searchWalletAllocationAudience,
  submitWalletAllocation,
} from '../api';
import type {
  WalletAllocationOtp,
  WalletAllocationPreviewRequest,
  WalletAudienceFilter,
  WalletAudienceMember,
} from '../types';
import { useAuth } from '../context/auth-context';
import { hasAdminTier } from '../utils/admin-access';
import { formatDate, formatMoney, formatLocalDateTimeForInput } from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import { AdminPeriodSelector, useAdminPeriod } from './admin-period-selector';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import { DataSelector } from './data-selector';
import { DataPagination } from './data-page-primitives';
import { InputControl, TextAreaField, TextInputField } from './form-controls';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import { EcorideCloseIcon } from '@/icons-barrel';
import { createRequestId } from '../utils/request-id';

type SelectionMode = 'single' | 'multiple' | 'segment' | 'upload';

function allocationError(error: unknown) {
  const response = (error as { response?: { status?: number; data?: { error?: string } } })?.response;
  return response?.status && [400, 403, 409, 429].includes(response.status)
    ? (response.data?.error ?? 'Check the allocation details and try again.')
    : response?.status === 404
      ? 'Wallet allocation is unavailable. The API may need updating.'
      : 'The allocation request could not be completed. Retry the same review to check its status.';
}

function AllocationPagination({
  page,
  count,
  onChange,
}: {
  page: number;
  count: number;
  onChange: (page: number) => void;
}) {
  return (
    <DataPagination
      page={page}
      pageSize={20}
      totalCount={count}
      totalPages={Math.max(1, Math.ceil(count / 20))}
      canPrev={page > 1}
      canNext={page * 20 < count}
      onPrev={() => onChange(page - 1)}
      onNext={() => onChange(page + 1)}
      summary={count === 0 ? 'No entries' : undefined}
    />
  );
}

export function WalletAllocationPanel({ onClose, initialBatchId, initialRecipient }: {
  onClose: () => void;
  initialBatchId?: string;
  initialRecipient?: Pick<WalletAudienceMember, 'userId' | 'name'>;
}) {
  const { user } = useAuth();
  const canIssue = hasAdminTier(user, 'super_admin');
  const cache = useQueryClient();
  const [deallocation, setDeallocation] = useState<{ userId?: string; recipientId?: string }>();
  const [section, setSection] = useState<'new' | 'history'>('new');
  const [mode, setMode] = useState<SelectionMode>('single');
  const [search, setSearch] = useState(initialRecipient?.userId ?? '');
  const term = useDeferredValue(search);
  const [ranges, setRanges] = useState<Partial<Record<RangeKey, string>>>({});
  const [basis, setBasis] = useState<WalletAudienceFilter['balanceBasis']>('total');
  const [selected, setSelected] = useState<Pick<WalletAudienceMember, 'userId' | 'name'>[]>(
    () => initialRecipient ? [initialRecipient] : [],
  );
  const [page, setPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const [recipientPage, setRecipientPage] = useState(1);
  const [amount, setAmount] = useState('');
  const [budget, setBudget] = useState('');
  const [reason, setReason] = useState('');
  const [requestId, setRequestId] = useState(createRequestId);
  const [batchId, setBatchId] = useState<string | undefined>(initialBatchId);
  const [otp, setOtp] = useState<WalletAllocationOtp>();
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const joined = useAdminPeriod();
  const activity = useAdminPeriod();
  const observation = useAdminPeriod();
  const dateError = joined.bounds.error || activity.bounds.error || observation.bounds.error;
  const filter = useMemo<WalletAudienceFilter>(() => {
    const result: WalletAudienceFilter = { search: term.trim() || undefined };
    if (mode === 'segment') {
      result.balanceBasis = basis;
      for (const [, min, max] of rangeFields) {
        if (ranges[min]?.trim()) result[min] = Number(ranges[min]);
        if (ranges[max]?.trim()) result[max] = Number(ranges[max]);
      }
      result.joinedFromUtc = joined.bounds.fromUtc;
      result.joinedToUtc = joined.bounds.toUtc;
      result.activityFromUtc = activity.bounds.fromUtc;
      result.activityToUtc = activity.bounds.toUtc;
      result.observationFromUtc = observation.bounds.fromUtc;
      result.observationToUtc = observation.bounds.toUtc;
    }
    return result;
  }, [
    term,
    mode,
    basis,
    ranges,
    joined.bounds.fromUtc,
    joined.bounds.toUtc,
    activity.bounds.fromUtc,
    activity.bounds.toUtc,
    observation.bounds.fromUtc,
    observation.bounds.toUtc,
  ]);
  const [matching, setMatching] = useState(false);
  const [importSelection, setImportSelection] = useState<RiderImportSelection>();
  const [claimDeadline, setClaimDeadline] = useState('');
  const selectedCount = mode === 'upload' ? (importSelection?.recipientCount ?? 0) : selected.length;

  const audience = useQuery({
    queryKey: ['adminWallets', 'allocationAudience', filter, page],
    queryFn: ({ signal }) => searchWalletAllocationAudience(filter, page, signal),
    enabled: section === 'new' && !batchId && mode !== 'upload' && !(mode === 'segment' && dateError),
  });
  const batchQuery = useQuery({
    queryKey: ['adminWallets', 'allocation', batchId],
    queryFn: ({ signal }) => {
      if (!batchId) throw new Error('No allocation selected');
      return getWalletAllocation(batchId, signal);
    },
    enabled: !!batchId,
    refetchInterval: 5000,
  });
  const recipients = useQuery({
    queryKey: ['adminWallets', 'allocationRecipients', batchId, recipientPage],
    queryFn: ({ signal }) => {
      if (!batchId) throw new Error('No allocation selected');
      return getWalletAllocationRecipients(batchId, recipientPage, signal);
    },
    enabled: !!batchId,
    refetchInterval: 5000,
  });
  const history = useQuery({
    queryKey: ['adminWallets', 'allocations', historyPage],
    queryFn: ({ signal }) => listWalletAllocations(historyPage, signal),
    enabled: section === 'history' && !batchId,
    refetchInterval: 10000,
  });
  const batch = batchQuery.data;
  const preview = useMutation({
    mutationFn: (request: WalletAllocationPreviewRequest) => previewWalletAllocation(request),
    onSuccess: (value) => {
      cache.setQueryData(['adminWallets', 'allocation', value.id], value);
      setBatchId(value.id);
      setRecipientPage(1);
    },
  });
  const sendOtp = useMutation({
    mutationFn: requestWalletAllocationOtp,
    onSuccess: (value) => {
      setOtp(value);
      setDigits(Array(OTP_LENGTH).fill(''));
    },
  });
  const submit = useMutation({
    mutationFn: async () => {
      if (!batch || !otp) throw new Error('Review and verification are required');
      return submitWalletAllocation(batch.id, otp.otpId, digits.join(''), batch.snapshotHash);
    },
    onSuccess: (value) => {
      cache.setQueryData(['adminWallets', 'allocation', value.id], value);
      setDigits(Array(OTP_LENGTH).fill(''));
    },
  });
  const approve = useMutation({
    mutationFn: approveWalletAllocation,
    onSuccess: (value) => cache.setQueryData(['adminWallets', 'allocation', value.id], value),
  });
  const resume = useMutation({
    mutationFn: resumeWalletAllocation,
    onSuccess: (value) => cache.setQueryData(['adminWallets', 'allocation', value.id], value),
  });
  const busy = matching || preview.isPending || sendOtp.isPending || submit.isPending || approve.isPending || resume.isPending;
  const failure = preview.error || sendOtp.error || submit.error || approve.error || resume.error;
  const resetErrors = () => {
    preview.reset();
    sendOtp.reset();
    submit.reset();
    approve.reset();
    resume.reset();
  };
  const editTerms = () => {
    setRequestId(createRequestId());
    preview.reset();
  };
  const leaveReview = () => {
    setBatchId(undefined);
    setOtp(undefined);
    setDigits(Array(OTP_LENGTH).fill(''));
    resetErrors();
    setRequestId(createRequestId());
  };
  const openReview = (id: string) => {
    setBatchId(id);
    setRecipientPage(1);
    setOtp(undefined);
    resetErrors();
  };
  const isOwner = user?.id === batch?.actorId;
  const expired = !!batch && new Date(batch.expiresAt).getTime() <= Date.now();

  if (deallocation) return <WalletDeallocationPanel {...deallocation} onClose={() => setDeallocation(undefined)} />;

  return (
    <AdminSidePanel labelledBy="allocate-wallet-title" onClose={onClose} size="lg" closeDisabled={busy}>
      <header className="flex items-start justify-between gap-3 border-b border-border p-5">
        <div>
          <h2 id="allocate-wallet-title" className="text-base font-semibold">
            Allocate User Wallet Funds
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Ride credit cannot be withdrawn or transferred. Credited riders receive an inbox notice; push and contact delivery are tracked separately.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="admin-icon-button shrink-0"
          aria-label="Close wallet allocation panel"
        >
          <EcorideCloseIcon sx={{ fontSize: 18 }} />
        </button>
      </header>
      <div className="space-y-5 p-5">
        {!batchId && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setDeallocation({})}>Deallocate unused credit / history</button>}
        {!batchId && (
          <ClickableSelectorTab
            items={[
              { value: 'new', label: 'New allocation' },
              { value: 'history', label: 'Reviews and progress' },
            ]}
            activeValue={section}
            onChange={(value) => {
              setSection(value);
              resetErrors();
            }}
            ariaLabel="Wallet allocation sections"
          />
        )}
        {failure && (
          <p className="rounded-md border border-destructive p-3 text-xs text-destructive" role="alert">
            {allocationError(failure)}
          </p>
        )}
        {!batchId && section === 'new' && (
          <form
            className="space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              preview.mutate({
                requestId,
                amountPerUser: Number(amount),
                budget: Number(budget),
                reason: reason.trim(),
                ...(mode === 'segment' ? { filter } : mode === 'upload' && importSelection
                  ? { importReviewId: importSelection.importReviewId, importSnapshotHash: importSelection.importSnapshotHash, importRowIds: importSelection.importRowIds, claimExpiresAt: importSelection.preparedCount ? new Date(claimDeadline).toISOString() : undefined }
                  : { userIds: selected.map((member) => member.userId) }),
              });
            }}
          >
            <fieldset disabled={busy} className="space-y-4">
              <legend className="mb-2 text-sm font-semibold">Recipients</legend>
              <ClickableSelectorTab
                items={[
                  { value: 'single', label: 'Single rider' },
                  { value: 'multiple', label: 'Multiple riders' },
                  { value: 'segment', label: 'Rider segment' },
                  { value: 'upload', label: 'Upload CSV / XLSX' },
                ]}
                activeValue={mode}
                onChange={(value) => {
                  setMode(value as SelectionMode);
                  setSelected([]);
                  setPage(1);
                  setImportSelection(undefined);
                  editTerms();
                }}
                ariaLabel="Recipient selection"
              />
              {mode === 'upload' ? (
                <>
                  <RiderImportPreview onBusyChange={setMatching} onChange={value => {
                    setImportSelection(value); setBudget(String((value?.recipientCount ?? 0) * Number(amount)));
                    if (value?.preparedCount && !claimDeadline) setClaimDeadline(formatLocalDateTimeForInput(new Date(Date.now() + value.defaultClaimDays * 86_400_000)));
                    editTerms();
                  }} />
                  {!!importSelection?.preparedCount && <>
                    <p className="text-xs text-muted-foreground">{importSelection.recipientCount - importSelection.preparedCount} riders eligible for immediate credit; {importSelection.preparedCount} awards await verified claim. Unclaimed awards expire at this deadline.</p>
                    <SplitDateTimeField label="Claim deadline" dateId="allocation-claim-date" timeId="allocation-claim-time"
                      dateValue={claimDeadline.split('T')[0] ?? ''} timeValue={claimDeadline.split('T')[1] ?? ''}
                      onDateChange={date => { setClaimDeadline(`${date}T${claimDeadline.split('T')[1] || '00:00'}`); editTerms(); }}
                      onTimeChange={time => { setClaimDeadline(`${claimDeadline.split('T')[0] || ''}T${time}`); editTerms(); }}
                      helperText="Your local time; included in the immutable review." dateInputProps={{ required: true }} timeInputProps={{ required: true }} />
                  </>}
                </>
              ) : (
                <TextInputField
                  label="Search name, wallet handle, phone, email or user ID"
                  value={search}
                  onChange={(value) => {
                    setSearch(value);
                    setPage(1);
                    editTerms();
                  }}
                />
              )}
              {mode === 'segment' && (
                <>
                  <DataSelector
                    label="Balance basis"
                    value={basis ?? 'total'}
                    onChange={(value) => {
                      setBasis(value as WalletAudienceFilter['balanceBasis']);
                      setPage(1);
                      editTerms();
                    }}
                    options={[
                      { value: 'total', label: 'Total wallet balance (including reservations)' },
                      { value: 'cash_available', label: 'Cash available to transfer or withdraw' },
                      { value: 'restricted', label: 'Non-withdrawable ride credit' },
                    ]}
                  />
                  <WalletAudienceRanges
                    value={ranges}
                    onChange={(value) => {
                      setRanges(value);
                      setPage(1);
                      editTerms();
                    }}
                  />
                  <p className="text-xs text-muted-foreground">
                    Ranges are inclusive and combine together. Blank bounds have no limit. Rating includes the default
                    rating. Spend uses the effective fare of completed rides.
                  </p>
                  <AdminPeriodSelector
                    label="Registration"
                    value={joined.period}
                    onChange={(value) => {
                      joined.setPeriod(value);
                      setPage(1);
                      editTerms();
                    }}
                  />
                  <AdminPeriodSelector
                    label="Last wallet transaction"
                    value={activity.period}
                    onChange={(value) => {
                      activity.setPeriod(value);
                      setPage(1);
                      editTerms();
                    }}
                  />
                  <AdminPeriodSelector
                    label="Completed trips and spend observation period"
                    value={observation.period}
                    onChange={(value) => {
                      observation.setPeriod(value);
                      setPage(1);
                      editTerms();
                    }}
                  />
                </>
              )}
              {mode !== 'segment' && selectedCount > 0 && (
                <div className="flex flex-wrap gap-2" aria-label="Selected riders">
                  {selected.map((member) => (
                    <button
                      key={member.userId}
                      type="button"
                      className="btn-secondary"
                      aria-label={`Remove ${member.name}`}
                      onClick={() => {
                        setSelected((current) => current.filter((item) => item.userId !== member.userId));
                        editTerms();
                      }}
                    >
                      {member.name} ×
                    </button>
                  ))}
                </div>
              )}
              {mode !== 'upload' &&
                (audience.isFetching ? (
                  <p role="status" className="text-xs">
                    Searching riders…
                  </p>
                ) : audience.isError ? (
                  <p role="alert" className="text-xs text-destructive">
                    {allocationError(audience.error)}
                  </p>
                ) : (
                  audience.data && (
                    <>
                      <p className="text-xs text-muted-foreground">
                        {audience.data.totalCount.toLocaleString()} eligible active riders.{' '}
                        {mode === 'segment'
                          ? 'Review includes all matching riders across every page.'
                          : `${selected.length} selected across pages.`}
                      </p>
                      <div className="divide-y divide-border rounded-md border border-border">
                        {audience.data.items.map((member) => (
                          <label key={member.userId} className="flex items-start gap-3 p-3 text-xs">
                            {mode !== 'segment' && (
                              <InputControl
                                type={mode === 'single' ? 'radio' : 'checkbox'}
                                name="allocation-recipient"
                                checked={selected.some((item) => item.userId === member.userId)}
                                onChange={(event) => {
                                  setSelected((current) =>
                                    mode === 'single'
                                      ? [member]
                                      : event.target.checked
                                        ? [...current, member]
                                        : current.filter((item) => item.userId !== member.userId),
                                  );
                                  editTerms();
                                }}
                              />
                            )}
                            <span className="min-w-0">
                              <span className="font-medium">{member.name}</span>{' '}
                              <span className="text-muted-foreground">@{member.walletHandle}</span>
                              <span className="mt-1 block text-muted-foreground">
                                Balance {formatMoney(member.balance)} · Rating {member.rating} · {member.trips} trips ·
                                Spend {formatMoney(member.spend)}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                      <AllocationPagination page={page} count={audience.data.totalCount} onChange={setPage} />
                    </>
                  )
                ))}
            </fieldset>
            <fieldset disabled={busy} className="space-y-3">
              <legend className="mb-2 text-sm font-semibold">Amount and purpose</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextInputField
                  label="Credit per rider (MWK)"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(value) => {
                    setAmount(value);
                    if (mode !== 'segment' && selectedCount > 0) {
                      setBudget(String(selectedCount * (Number(value) || 0)));
                    }
                    editTerms();
                  }}
                />
                <TextInputField
                  label="Maximum batch budget (MWK)"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={budget}
                  onChange={(value) => {
                    setBudget(value);
                    editTerms();
                  }}
                />
              </div>
              <TextAreaField
                label="Reason (shown in the wallet ledger)"
                value={reason}
                required
                minLength={3}
                maxLength={500}
                onChange={(value) => {
                  setReason(value);
                  editTerms();
                }}
              />
              <p className="text-xs text-muted-foreground">
                Funded by Ecoride as non-withdrawable ride credit. Contact delivery uses SMS, or email for email-only riders. Reviewing does not issue funds. Only a super administrator can authorize issuance by OTP.
              </p>
              <button
                type="submit"
                className="btn-primary"
                disabled={
                  busy ||
                  (mode !== 'upload' && (audience.isFetching || audience.isError || search !== term)) ||
                  (mode === 'segment' ? !!dateError || !audience.data?.totalCount : selectedCount === 0)
                }
              >
                {preview.isPending ? 'Freezing review…' : 'Review allocation'}
              </button>
            </fieldset>
          </form>
        )}
        {!batchId && section === 'history' && (
          <>
            {history.isPending ? (
              <p role="status">Loading allocations…</p>
            ) : history.isError ? (
              <p role="alert">{allocationError(history.error)}</p>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">
                  Newest reviews first. Open a review to verify, approve or inspect credit and push progress.
                </p>
                <div className="divide-y divide-border">
                  {history.data.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openReview(item.id)}
                      className="block w-full p-3 text-left text-xs hover:bg-muted"
                    >
                      <span className="font-medium">{item.reason}</span>
                      <span className="mt-1 block">
                        {formatMoney(item.totalAmount)} · {item.recipientCount} riders ·{' '}
                        {item.status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-muted-foreground">{formatDate(item.createdAt)}</span>
                    </button>
                  ))}
                </div>
                <AllocationPagination page={historyPage} count={history.data.totalCount} onChange={setHistoryPage} />
              </>
            )}
          </>
        )}
        {batchId && (
          <>
            <button type="button" className="btn-secondary" disabled={busy} onClick={leaveReview}>
              Back to allocations
            </button>
            {batchQuery.isPending ? (
              <p role="status">Loading reviewed allocation…</p>
            ) : batchQuery.isError ? (
              <p role="alert">{allocationError(batchQuery.error)}</p>
            ) : (
              batch && (
                <>
                  <section
                    className="space-y-2 rounded-md border border-border bg-muted/30 p-4 text-sm"
                    aria-label="Immutable allocation review"
                  >
                    <h3 className="font-semibold">
                      {batch.status === 'preview' ? 'Review before authorization' : 'Allocation progress'}
                    </h3>
                    <p>{batch.reason}</p>
                    <p className="text-xs">
                      {batch.recipientCount.toLocaleString()} riders × {formatMoney(batch.amountPerUser)} ={' '}
                      <strong>{formatMoney(batch.totalAmount)}</strong>
                    </p>
                    <p className="text-xs">
                      Budget: {formatMoney(batch.budget)} · Source: Ecoride ride credit · Non-withdrawable and
                      non-transferable
                    </p>
                    <p className="text-xs">
                      Status: {batch.status.replace(/_/g, ' ')} · Review expires: {formatDate(batch.expiresAt)}
                    </p>
                    {!!batch.awaitingClaimCount && <p className="text-xs">Awaiting verified claim: {batch.awaitingClaimCount} · Claim deadline: {formatDate(batch.claimExpiresAt)}</p>}
                    {batch.requiresApproval && (
                      <p className="text-xs">
                        A different super administrator must approve this batch after the initiating administrator
                        verifies by OTP.
                      </p>
                    )}
                    {batch.status !== 'preview' && (
                      <p role="status" className="text-xs">
                        Credited: {batch.creditedCount} · Ineligible: {batch.failedCount} · Push accepted:{' '}
                        {batch.pushAcceptedCount} · Push awaiting delivery attempt: {batch.pushPendingCount}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Push accepted means queued for delivery; it does not confirm display on a handset. Missing-device
                      and failed pushes retry without issuing more credit.
                    </p>
                  </section>
                  {recipients.isError ? (
                    <p role="alert">{allocationError(recipients.error)}</p>
                  ) : (
                    recipients.data && (
                      <>
                        <div className="divide-y divide-border">
                          {recipients.data.items.map((item) => (
                            <div key={item.id} className="py-3 text-xs">
                              <p className="font-medium">
                                {item.name} · @{item.walletHandle} · {formatMoney(item.amount)}
                              </p>
                              <p>
                                Credit: {item.status} · Push: {item.pushStatus.replace(/_/g, ' ')}
                                {item.failureCode ? ` · ${item.failureCode.replace(/_/g, ' ')}` : ''}
                              </p>
                              {item.contactStatus && <p>Contact: {item.contactChannel ?? 'not selected'} · {item.contactStatus}</p>}
                              {item.claimExpiresAt && <p>Claim deadline: {formatDate(item.claimExpiresAt)}</p>}
                              {item.status === 'credited' && <button type="button" className="btn-secondary mt-2" disabled={busy} onClick={() => setDeallocation({ userId: item.userId, recipientId: item.id })}>Inspect / deallocate unused credit</button>}
                              {item.ledgerId && (
                                <p className="break-all font-mono text-muted-foreground">Ledger {item.ledgerId}</p>
                              )}
                            </div>
                          ))}
                        </div>
                        <AllocationPagination
                          page={recipientPage}
                          count={recipients.data.totalCount}
                          onChange={setRecipientPage}
                        />
                      </>
                    )
                  )}
                  {batch.status === 'preview' && (
                    <div className="space-y-3">
                      {expired ? (
                        <p role="alert" className="text-xs">
                          This review expired. Go back and review a new allocation.
                        </p>
                      ) : !isOwner ? (
                        <p className="text-xs">The administrator who created this review must authorize it.</p>
                      ) : !canIssue ? (
                        <p className="text-xs">
                          Issuing wallet credit requires a super administrator to create and verify their own review.
                        </p>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={busy}
                            onClick={() => sendOtp.mutate(batch.id)}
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
                                Code sent to {otp.destinationMasked}. Expires {formatDate(otp.expiresAt)}.
                              </p>
                              <OtpCodeInput
                                digits={digits}
                                onDigitsChange={setDigits}
                                autoFocusKey={otp.otpId}
                                disabled={busy}
                              />
                              <button
                                type="button"
                                className="btn-primary"
                                disabled={busy || digits.join('').length !== OTP_LENGTH}
                                onClick={() => submit.mutate()}
                              >
                                {submit.isPending
                                  ? 'Authorizing…'
                                  : batch.requiresApproval
                                    ? 'Verify and request approval'
                                    : `Verify and allocate ${formatMoney(batch.totalAmount)}`}
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {batch.status === 'awaiting_approval' && canIssue && !isOwner && (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busy || expired}
                      onClick={() => approve.mutate(batch.id)}
                    >
                      {expired ? 'Review expired' : `Approve and allocate ${formatMoney(batch.totalAmount)}`}
                    </button>
                  )}
                  {batch.status === 'paused' && canIssue && (isOwner || batch.approverId === user?.id) && (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busy}
                      onClick={() => resume.mutate(batch.id)}
                    >
                      Resume authorized allocation
                    </button>
                  )}
                  {batch.status === 'queued' && (
                    <p className="text-xs" role="status">
                      The allocation worker will process this batch automatically. You can close this panel and return
                      to Reviews and progress.
                    </p>
                  )}
                </>
              )
            )}
          </>
        )}
      </div>
    </AdminSidePanel>
  );
}
