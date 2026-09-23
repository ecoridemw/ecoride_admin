import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  activateSpecialReward,
  approveSpecialReward,
  createSpecialReward,
  drawSpecialReward,
  getSpecialRewards,
  matchSpecialRewardRiders,
  pauseSpecialReward,
  requestSpecialRewardOtp,
} from '../api';
import type {
  MatchedSpecialRewardRiderDto,
  SpecialRewardCampaign,
  SpecialRewardRequest,
  UnmatchedSpecialRewardRiderDto,
  WalletAllocationOtp,
  WalletAudienceFilter,
} from '../types';
import { useAuth } from '../context/auth-context';
import { hasAdminTier } from '../utils/admin-access';
import { formatDate, formatLocalDateTimeForInput, formatMoney } from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import { SplitDateTimeField } from './date-controls';
import { InputControl, TextInputField } from './form-controls';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import { createRequestId } from '../utils/request-id';
import { WalletAllocationPanel } from './wallet-allocation-panel';
import {
  WalletAudienceRanges,
  walletAudienceRangeFields,
  type WalletAudienceRangesValue,
} from './wallet-audience-ranges';
import { parseRiderSpreadsheet } from '../utils/rider-phone-normalizer';

function rewardError(error: unknown) {
  const response = (error as { response?: { status?: number; data?: { error?: string } } })?.response;
  return response?.status && [400, 403, 409, 429].includes(response.status)
    ? (response.data?.error ?? 'Check the campaign terms and try again.')
    : 'Special rewards are unavailable. Refresh campaign status before retrying the same request.';
}

function CampaignForm({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  const [dateError, setDateError] = useState('');
  const [kind, setKind] = useState<'signup' | 'raffle' | 'upload'>('signup');
  const [prize, setPrize] = useState('5000');
  const [budget, setBudget] = useState('');
  const [awards, setAwards] = useState('');
  const [start, setStart] = useState(() => formatLocalDateTimeForInput(new Date()));
  const [end, setEnd] = useState('');
  const [ranges, setRanges] = useState<WalletAudienceRangesValue>({});
  const [matching, setMatching] = useState(false);
  const [fileName, setFileName] = useState('');
  const [matchedRiders, setMatchedRiders] = useState<MatchedSpecialRewardRiderDto[]>([]);
  const [unmatchedRiders, setUnmatchedRiders] = useState<UnmatchedSpecialRewardRiderDto[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [requestId, setRequestId] = useState(createRequestId);
  const create = useMutation({ mutationFn: createSpecialReward, onSuccess: (value) => onCreated(value.id) });
  const edited = () => {
    setRequestId(createRequestId());
    create.reset();
  };

  const handleFileUpload = async (file: File) => {
    setUploadError('');
    setMatching(true);
    setFileName(file.name);
    try {
      const rows = await parseRiderSpreadsheet(file);
      if (rows.length === 0) {
        setUploadError('No rider records found in the spreadsheet. Check columns for Rider name and Phone number.');
        setMatching(false);
        return;
      }
      const response = await matchSpecialRewardRiders({
        items: rows.map((r) => ({ phone: r.normalizedPhone || r.phone, name: r.name })),
      });
      setMatchedRiders(response.matched);
      setUnmatchedRiders(response.unmatched);
      if (response.matched.length > 0) {
        setAwards(String(response.matched.length));
        const prizeNum = Number(prize) || 5000;
        setBudget(String(response.matched.length * prizeNum));
      }
      edited();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse and match riders from the uploaded file.');
    } finally {
      setMatching(false);
    }
  };
  const dateField = (label: string, value: string, setter: (value: string) => void) => (
    <SplitDateTimeField
      label={label}
      dateId={`special-reward-${label.startsWith('Starts') ? 'start' : 'end'}-date`}
      timeId={`special-reward-${label.startsWith('Starts') ? 'start' : 'end'}-time`}
      dateValue={value.split('T')[0] ?? ''}
      timeValue={value.split('T')[1] ?? ''}
      onDateChange={(date) => {
        setter(`${date}T${value.split('T')[1] || '00:00'}`);
        edited();
      }}
      onTimeChange={(time) => {
        setter(`${value.split('T')[0] || ''}T${time}`);
        edited();
      }}
      helperText="Your local time; saved with a UTC offset."
      dateInputProps={{ required: true }}
      timeInputProps={{ required: true, 'aria-label': `${label} time` }}
    />
  );
  return (
    <AdminSidePanel
      labelledBy="special-reward-create-title"
      onClose={onClose}
      closeDisabled={create.isPending}
      size="lg"
    >
      <header className="flex items-center justify-between border-b border-border p-5">
        <h2 id="special-reward-create-title" className="text-base font-semibold">
          Create Special reward
        </h2>
        <button type="button" className="btn-secondary" disabled={create.isPending} onClick={onClose}>
          Close
        </button>
      </header>
      <form
        className="space-y-4 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (kind === 'upload' && matchedRiders.length === 0) {
            setDateError('Please upload a spreadsheet and match at least one rider.');
            return;
          }
          const audience: WalletAudienceFilter = { balanceBasis: 'total' };
          for (const [, min, max] of walletAudienceRangeFields) {
            if (ranges[min]?.trim()) audience[min] = Number(ranges[min]);
            if (ranges[max]?.trim()) audience[max] = Number(ranges[max]);
          }
          const from = new Date(start);
          const to = new Date(end);
          if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from >= to) {
            setDateError('Enter a valid start and end, with the end after the start.');
            return;
          }
          setDateError('');
          const request: SpecialRewardRequest = {
            requestId,
            name,
            rewardType: kind,
            prize: Number(prize),
            budget: Number(budget),
            maxAwards: Number(awards),
            startsAt: from.toISOString(),
            endsAt: to.toISOString(),
            audience: kind === 'upload' ? undefined : audience,
            userIds: kind === 'upload' ? matchedRiders.map((r) => r.userId) : undefined,
          };
          create.mutate(request);
        }}
      >
        <fieldset disabled={create.isPending} className="space-y-4">
          <ClickableSelectorTab
            items={[
              { value: 'signup', label: 'New-signup reward' },
              { value: 'raffle', label: 'Random raffle' },
              { value: 'upload', label: 'Uploaded list (CSV / XLSX)' },
            ]}
            activeValue={kind}
            onChange={(value) => {
              setKind(value as 'signup' | 'raffle' | 'upload');
              edited();
            }}
            ariaLabel="Special reward type"
          />
          <TextInputField
            label="Campaign name"
            value={name}
            required
            minLength={3}
            maxLength={120}
            onChange={(value) => {
              setName(value);
              edited();
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextInputField
              label="Fixed prize per rider (MWK 5,000–10,000)"
              type="number"
              min="5000"
              max="10000"
              step="0.01"
              required
              value={prize}
              onChange={(value) => {
                setPrize(value);
                if (kind === 'upload' && matchedRiders.length > 0) {
                  setBudget(String(matchedRiders.length * (Number(value) || 0)));
                }
                edited();
              }}
            />
            <TextInputField
              label={
                kind === 'raffle'
                  ? 'Number of winners'
                  : kind === 'upload'
                    ? 'Matched award recipients'
                    : 'Maximum signup awards'
              }
              type="number"
              min="1"
              step="1"
              required
              value={awards}
              onChange={(value) => {
                setAwards(value);
                edited();
              }}
            />
            <TextInputField
              label="Total campaign budget (MWK)"
              type="number"
              min="5000"
              step="0.01"
              required
              value={budget}
              onChange={(value) => {
                setBudget(value);
                edited();
              }}
            />
          </div>
          {dateField('Starts at', start, setStart)}
          {dateField('Ends at', end, setEnd)}

          {kind === 'upload' ? (
            <section className="space-y-3 rounded-lg border border-border p-4 bg-muted/20">
              <div>
                <h3 className="text-sm font-semibold">Upload Rider List (.csv or .xlsx)</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Select or drop an Excel spreadsheet or CSV containing rider names and phone numbers.
                  Phone numbers with a 0 prefix are parsed with the Malawi country code (+265).
                </p>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <label className="btn-secondary cursor-pointer inline-flex items-center gap-2 text-xs">
                  <span>{fileName ? 'Change File' : 'Choose Spreadsheet'}</span>
                  <InputControl
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="sr-only"
                    disabled={matching || create.isPending}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleFileUpload(file);
                      e.target.value = '';
                    }}
                  />
                </label>
                {fileName && (
                  <span className="text-xs text-muted-foreground font-mono truncate max-w-[240px]" title={fileName}>
                    {fileName}
                  </span>
                )}
                {matching && (
                  <span className="text-xs text-primary animate-pulse font-medium">
                    Matching riders against platform database…
                  </span>
                )}
              </div>

              {uploadError && (
                <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                  {uploadError}
                </div>
              )}

              {matchedRiders.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      ✓ {matchedRiders.length} rider{matchedRiders.length === 1 ? '' : 's'} successfully matched
                    </span>
                    {unmatchedRiders.length > 0 && (
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        ⚠ {unmatchedRiders.length} unmatched
                      </span>
                    )}
                  </div>

                  <div className="max-h-60 overflow-y-auto rounded-md border border-border text-xs divide-y divide-border" role="region" aria-label="Matched riders preview">
                    <div className="sticky top-0 grid grid-cols-5 bg-muted px-3 py-2 font-medium text-muted-foreground">
                      <div className="col-span-1">Rider</div>
                      <div className="col-span-1">Phone</div>
                      <div className="col-span-1">Balance</div>
                      <div className="col-span-1">Trips</div>
                      <div className="col-span-1">Status</div>
                    </div>
                    {matchedRiders.map((rider) => (
                      <div key={rider.userId} className="grid grid-cols-5 items-center px-3 py-2 hover:bg-muted/30">
                        <div className="truncate font-medium">{rider.name}</div>
                        <div className="font-mono text-muted-foreground truncate">{rider.normalizedPhone}</div>
                        <div>{formatMoney(rider.walletBalance)}</div>
                        <div>{rider.completedTrips}</div>
                        <div>
                          <span
                            className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                              rider.isActive
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'bg-red-500/10 text-red-600'
                            }`}
                          >
                            {rider.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {unmatchedRiders.length > 0 && (
                    <div className="space-y-1.5 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
                      <h4 className="font-semibold text-amber-600 dark:text-amber-400">Unmatched Entries:</h4>
                      <ul className="list-disc pl-4 space-y-1 text-muted-foreground text-[11px]">
                        {unmatchedRiders.map((unmatched, idx) => (
                          <li key={idx}>
                            <span className="font-mono">{unmatched.phone}</span>
                            {unmatched.name ? ` (${unmatched.name})` : ''}: {unmatched.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          ) : (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">Eligible rider segment</h3>
              <WalletAudienceRanges
                value={ranges}
                onChange={(value) => {
                  setRanges(value);
                  edited();
                }}
              />
              <p className="text-xs text-muted-foreground">
                All ranges combine. Blank bounds have no limit. Balance includes all wallet funds and reservations. Spend
                uses completed-ride effective fares; rating includes the default rating.
              </p>
            </section>
          )}

          <p className="text-xs text-muted-foreground">
            {kind === 'signup'
              ? 'Only new, verified rider identities registered after activation qualify. Recovery checks missed signups automatically; existing profiles and repeat logins do not receive another award.'
              : kind === 'upload'
                ? 'Allocates ride credit to the matched riders from your uploaded list. Reviewing and freezing the allocation stages their awards for OTP verification.'
                : 'Randomness selects the winners only. The server freezes eligible candidates and winners when you review the draw; retries keep those winners.'}{' '}
            Every award is non-withdrawable, non-transferable ride credit with a mandatory rider push and SMS.
          </p>
          <button type="submit" className="btn-primary">
            {create.isPending ? 'Saving review…' : 'Save immutable campaign review'}
          </button>
          <p className="text-xs text-muted-foreground">
            Saving does not issue credit. Campaign terms cannot be edited after this step. Signup activation or raffle
            issuance requires admin OTP verification.
          </p>
        </fieldset>
        {dateError && (
          <p role="alert" className="text-xs text-destructive">
            {dateError}
          </p>
        )}
        {create.error && (
          <p role="alert" className="text-xs text-destructive">
            {rewardError(create.error)}
          </p>
        )}
      </form>
    </AdminSidePanel>
  );
}

function CampaignReview({
  campaign,
  onClose,
  onChanged,
  onDraw,
}: {
  campaign: SpecialRewardCampaign;
  onClose: () => void;
  onChanged: () => void;
  onDraw: (id: string) => void;
}) {
  const { user } = useAuth();
  const canManage = hasAdminTier(user, 'super_admin');
  const owner = user?.id === campaign.actorId;
  const [otp, setOtp] = useState<WalletAllocationOtp>();
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [confirmPause, setConfirmPause] = useState(false);
  const send = useMutation({
    mutationFn: () => requestSpecialRewardOtp(campaign.id),
    onSuccess: (value) => {
      setOtp(value);
      setDigits(Array(OTP_LENGTH).fill(''));
    },
  });
  const activate = useMutation({
    mutationFn: () => {
      if (!otp) throw new Error('OTP required');
      return activateSpecialReward(campaign.id, otp.otpId, digits.join(''), campaign.termsHash);
    },
    onSuccess: onChanged,
  });
  const approve = useMutation({ mutationFn: () => approveSpecialReward(campaign.id), onSuccess: onChanged });
  const pause = useMutation({
    mutationFn: () => pauseSpecialReward(campaign.id),
    onSuccess: () => {
      setConfirmPause(false);
      onChanged();
    },
  });
  const draw = useMutation({
    mutationFn: () => drawSpecialReward(campaign.id),
    onSuccess: (value) => {
      onChanged();
      onDraw(value.id);
    },
  });
  const busy = send.isPending || activate.isPending || approve.isPending || pause.isPending || draw.isPending;
  const error = send.error || activate.error || approve.error || pause.error || draw.error;
  const expired = new Date(campaign.endsAt).getTime() <= Date.now();
  return (
    <AdminSidePanel labelledBy="special-reward-review-title" onClose={onClose} closeDisabled={busy} size="md">
      <header className="flex items-center justify-between border-b border-border p-5">
        <h2 id="special-reward-review-title" className="text-base font-semibold">
          {campaign.name}
        </h2>
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>
          Close
        </button>
      </header>
      <div className="space-y-4 p-5 text-sm">
        <section className="space-y-2 rounded-md border border-border p-4">
          <p>
            {campaign.rewardType === 'signup'
              ? 'New-signup reward'
              : campaign.rewardType === 'upload'
                ? 'Uploaded list reward'
                : 'Random raffle'}{' '}
            · {expired ? 'Expired' : campaign.status.replace(/_/g, ' ')}
          </p>
          <p>
            <strong>{formatMoney(campaign.prize)}</strong> fixed prize × up to {campaign.maxAwards} riders
          </p>
          <p>
            Budget: {formatMoney(campaign.budget)} · Reserved: {formatMoney(campaign.reservedAmount)}
          </p>
          <p>
            Awards reserved: {campaign.reservedAwards} · Credited: {campaign.creditedCount}
          </p>
          <p className="text-xs">
            {formatDate(campaign.startsAt)} through {formatDate(campaign.endsAt)}
          </p>
          <p className="text-xs text-muted-foreground">
            Non-withdrawable ride credit. Mandatory rider push and SMS.{' '}
            {campaign.requiresApproval &&
              'A different super administrator must approve issuance after the initiating administrator’s OTP.'}
          </p>
        </section>
        {campaign.rewardType === 'signup' && campaign.status === 'draft' && canManage && owner && !expired && (
          <div className="space-y-3">
            <p className="text-xs">
              Activation authorizes automatic awards to eligible new verified signups during this window, within the
              fixed prize, budget and award cap above.
            </p>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => send.mutate()}>
              {otp ? 'Resend verification code' : 'Send admin verification code'}
            </button>
            {otp && (
              <>
                <p className="text-xs">Enter the code sent to {otp.destinationMasked}.</p>
                <OtpCodeInput digits={digits} onDigitsChange={setDigits} disabled={busy} autoFocusKey={otp.otpId} />
                <button
                  type="button"
                  className="btn-primary"
                  disabled={busy || digits.join('').length !== OTP_LENGTH}
                  onClick={() => activate.mutate()}
                >
                  {campaign.requiresApproval ? 'Verify and request campaign approval' : 'Verify and activate campaign'}
                </button>
              </>
            )}
          </div>
        )}
        {campaign.status === 'awaiting_approval' && canManage && !owner && !expired && (
          <button type="button" className="btn-primary" disabled={busy} onClick={() => approve.mutate()}>
            Approve and activate this campaign
          </button>
        )}
        {(campaign.rewardType === 'raffle' || campaign.rewardType === 'upload') &&
          !campaign.drawBatchId &&
          campaign.status === 'draft' &&
          canManage &&
          owner &&
          !expired && (
            <>
              <p className="text-xs">
                {campaign.rewardType === 'upload'
                  ? 'Reviewing the allocation permanently freezes the matched recipients. No credit is issued until you verify that allocation by OTP.'
                  : 'Reviewing the draw permanently freezes the candidates and winners. No credit is issued until you verify that allocation by OTP.'}
              </p>
              <button
                type="button"
                className="btn-primary"
                disabled={busy || new Date(campaign.startsAt).getTime() > Date.now()}
                onClick={() => draw.mutate()}
              >
                {draw.isPending
                  ? 'Freezing allocation…'
                  : campaign.rewardType === 'upload'
                    ? 'Review & freeze recipient allocation'
                    : 'Select and review raffle winners'}
              </button>
            </>
          )}
        {campaign.drawBatchId && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              if (campaign.drawBatchId) onDraw(campaign.drawBatchId);
            }}
          >
            View winners, verify or inspect allocation
          </button>
        )}
        {canManage &&
          campaign.status !== 'paused' &&
          !expired &&
          (confirmPause ? (
            <div className="space-y-2 rounded-md border border-border p-3">
              <p className="text-xs">
                Stop all further awards from this campaign? This campaign cannot be restarted. Already credited funds
                and their notification retries are retained.
              </p>
              <button type="button" className="btn-red" disabled={busy} onClick={() => pause.mutate()}>
                Confirm stop
              </button>{' '}
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirmPause(false)}>
                Keep campaign
              </button>
            </div>
          ) : (
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirmPause(true)}>
              Stop further awards
            </button>
          ))}
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {rewardError(error)}
          </p>
        )}
      </div>
    </AdminSidePanel>
  );
}

export function SpecialRewards() {
  const { user } = useAuth();
  const cache = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const [drawId, setDrawId] = useState<string>();
  const campaigns = useQuery({
    queryKey: ['adminSpecialRewards'],
    queryFn: ({ signal }) => getSpecialRewards(signal),
    refetchInterval: 10000,
  });
  const selected = campaigns.data?.find((item) => item.id === selectedId);
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: ['adminSpecialRewards'] });
  };
  return (
    <section className="space-y-4" aria-label="Special wallet rewards">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Signup rewards, uploaded lists, and random raffles issue fixed, non-withdrawable wallet credit with push and SMS notifications.
        </p>
        {hasAdminTier(user, 'super_admin') && (
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            Create Special reward
          </button>
        )}
      </div>
      {campaigns.isPending ? (
        <p role="status">Loading Special rewards…</p>
      ) : campaigns.isError ? (
        <p role="alert">{rewardError(campaigns.error)}</p>
      ) : campaigns.data.length === 0 ? (
        <p className="admin-panel p-6 text-sm text-muted-foreground">No Special reward campaigns yet.</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {campaigns.data.map((item) => (
            <button
              key={item.id}
              type="button"
              className="admin-panel space-y-2 p-4 text-left hover:bg-muted/30"
              onClick={() => setSelectedId(item.id)}
            >
              <h3 className="text-sm font-semibold">{item.name}</h3>
              <p className="text-xs">
                {item.rewardType === 'signup'
                  ? 'New-signup reward'
                  : item.rewardType === 'upload'
                    ? 'Uploaded list reward'
                    : 'Random raffle'}{' '}
                · {formatMoney(item.prize)} per rider
              </p>
              <p className="text-xs text-muted-foreground">
                {new Date(item.endsAt).getTime() <= Date.now() ? 'Expired' : item.status.replace(/_/g, ' ')} ·{' '}
                {item.creditedCount} credited · {item.reservedAwards}/{item.maxAwards} awards reserved · Budget{' '}
                {formatMoney(item.budget)}
              </p>
            </button>
          ))}
        </div>
      )}
      {creating && (
        <CampaignForm
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setSelectedId(id);
            refresh();
          }}
        />
      )}
      {selected && (
        <CampaignReview
          key={selected.id}
          campaign={selected}
          onClose={() => setSelectedId(undefined)}
          onChanged={refresh}
          onDraw={setDrawId}
        />
      )}
      {drawId && (
        <WalletAllocationPanel
          key={drawId}
          initialBatchId={drawId}
          onClose={() => {
            setDrawId(undefined);
            refresh();
          }}
        />
      )}
    </section>
  );
}
