import { RiderImportPreview } from './rider-import-preview';
import type { RiderImportSelection } from '../rider-imports-api';
import { WalletRecipientSelector } from './wallet-recipient-selector';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  activateSpecialReward,
  approveSpecialReward,
  createSpecialReward,
  drawSpecialReward,
  getSpecialRewards,
  pauseSpecialReward,
  resumeSpecialReward,
  stopSpecialReward,
  requestSpecialRewardOtp,
} from '../api';
import type {
  SpecialRewardCampaign,
  SpecialRewardRequest,
  WalletAllocationOtp,
  WalletAudienceFilter,
  WalletAudienceMember,
} from '../types';
import { useAuth } from '../context/auth-context';
import { hasAdminTier } from '../utils/admin-access';
import { formatDate, formatLocalDateTimeForInput, formatMoney } from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import { SplitDateTimeField } from './date-controls';
import { TextInputField } from './form-controls';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';
import { createRequestId } from '../utils/request-id';
import { WalletAllocationPanel } from './wallet-allocation-panel';
import {
  WalletAudienceRanges,
  walletAudienceRangeFields,
  type WalletAudienceRangesValue,
} from './wallet-audience-ranges';

function rewardError(error: unknown) {
  const response = (error as { response?: { status?: number; data?: { error?: string } } })?.response;
  return response?.status && [400, 403, 409, 429].includes(response.status)
    ? (response.data?.error ?? 'Check the campaign terms and try again.')
    : 'Special rewards are unavailable. Refresh campaign status before retrying the same request.';
}

function CampaignForm({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  const [dateError, setDateError] = useState('');
  const [kind, setKind] = useState<'signup' | 'raffle' | 'upload' | 'targeted'>('signup');
  const [selectedRiders, setSelectedRiders] = useState<WalletAudienceMember[]>([]);
  const [prize, setPrize] = useState('5000');
  const [budget, setBudget] = useState('');
  const [awards, setAwards] = useState('');
  const [start, setStart] = useState(() => formatLocalDateTimeForInput(new Date()));
  const [end, setEnd] = useState('');
  const [ranges, setRanges] = useState<WalletAudienceRangesValue>({});
  const [matching, setMatching] = useState(false);
  const [importSelection, setImportSelection] = useState<RiderImportSelection>();
  const [requestId, setRequestId] = useState(createRequestId);
  const create = useMutation({ mutationFn: createSpecialReward, onSuccess: (value) => onCreated(value.id) });
  const edited = () => {
    setRequestId(createRequestId());
    create.reset();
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
      closeDisabled={create.isPending || matching}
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
          if (kind === 'upload' && !importSelection) {
            setDateError('Please upload a spreadsheet and match at least one rider.');
            return;
          }
          if (kind === 'targeted' && selectedRiders.length === 0) { setDateError('Select at least one rider.'); return; }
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
            maxAwards: kind === 'targeted' ? selectedRiders.length : kind === 'upload' ? (importSelection?.recipientCount ?? 0) : Number(awards),
            startsAt: from.toISOString(),
            endsAt: to.toISOString(),
            audience: kind === 'upload' || kind === 'targeted' ? undefined : audience,
            userIds: kind === 'targeted' ? selectedRiders.map(r => r.userId) : undefined,
            ...(kind === 'upload' && importSelection ? { importReviewId: importSelection.importReviewId, importSnapshotHash: importSelection.importSnapshotHash, importRowIds: importSelection.importRowIds } : {}),
          };
          create.mutate(request);
        }}
      >
        <fieldset disabled={create.isPending || matching} className="space-y-4">
          <ClickableSelectorTab
            items={[
              { value: 'signup', label: 'New-signup reward' },
              { value: 'raffle', label: 'Random raffle' },
              { value: 'targeted', label: 'Selected riders' },
              { value: 'upload', label: 'Uploaded list (CSV / XLSX)' },
            ]}
            activeValue={kind}
            onChange={(value) => {
              setKind(value as 'signup' | 'raffle' | 'upload' | 'targeted');
              setSelectedRiders([]); setImportSelection(undefined);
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
              label="Fixed prize per rider (MWK 500–unlimited)"
              type="number"
              min="500"
              step="1"
              required
              value={prize}
              onChange={(value) => {
                setPrize(value);
                if (kind === 'targeted') setBudget(String(selectedRiders.length * (Number(value) || 0)));
                if (kind === 'upload' && importSelection) {
                  setBudget(String(importSelection.recipientCount * (Number(value) || 0)));
                }
                edited();
              }}
            />
            <TextInputField
              label={
                kind === 'raffle'
                  ? 'Number of winners'
                  : kind === 'upload' || kind === 'targeted'
                    ? 'Selected award recipients'
                    : 'Maximum signup awards'
              }
              type="number"
              min="1"
              step="1"
              required
              readOnly={kind === 'targeted' || kind === 'upload'}
              value={kind === 'targeted' ? String(selectedRiders.length) : kind === 'upload' ? String(importSelection?.recipientCount ?? 0) : awards}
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

          {kind === 'targeted' ? (
            <WalletRecipientSelector value={selectedRiders} onChange={value => { setSelectedRiders(value); setBudget(String(value.length * Number(prize))); edited(); }} />
          ) : kind === 'upload' ? (
            <>
              <RiderImportPreview onBusyChange={setMatching} onChange={value => { setImportSelection(value); setBudget(String((value?.recipientCount ?? 0) * Number(prize))); edited(); }} />
              {importSelection && <p className="text-xs text-muted-foreground">{importSelection.recipientCount - importSelection.preparedCount} riders eligible for immediate credit; {importSelection.preparedCount} awards await verified claim before the campaign ends.</p>}
            </>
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
              : kind === 'targeted' ? 'Awards every selected eligible rider once. The reviewed recipient list is immutable.'
              : kind === 'upload'
                ? 'Allocates ride credit to the matched riders from your uploaded list. Reviewing and freezing the allocation stages their awards for OTP verification.'
                : 'Randomness selects the winners only. The server freezes eligible candidates and winners when you review the draw; retries keep those winners.'}{' '}
            Every award is non-withdrawable, non-transferable ride credit. Notifications use available rider channels; prepared profiles must complete verified setup before credit is issued.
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
  const [confirmAction, setConfirmAction] = useState<'pause' | 'stop' | null>(null);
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
      setConfirmAction(null);
      onChanged();
    },
  });
  const resume = useMutation({ mutationFn: () => resumeSpecialReward(campaign.id), onSuccess: onChanged });
  const stop = useMutation({
    mutationFn: () => stopSpecialReward(campaign.id),
    onSuccess: () => { setConfirmAction(null); onChanged(); },
  });
  const draw = useMutation({
    mutationFn: () => drawSpecialReward(campaign.id),
    onSuccess: (value) => {
      onChanged();
      onDraw(value.id);
    },
  });
  const busy = send.isPending || activate.isPending || approve.isPending || pause.isPending || resume.isPending || stop.isPending || draw.isPending;
  const error = send.error || activate.error || approve.error || pause.error || resume.error || stop.error || draw.error;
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
              : campaign.rewardType === 'targeted' ? 'Selected riders reward'
              : campaign.rewardType === 'upload'
                ? 'Uploaded list reward'
                : 'Random raffle'}{' '}
            · {['paused', 'stopped'].includes(campaign.status) ? campaign.status : expired ? 'Expired' : campaign.status.replace(/_/g, ' ')}
          </p>
          <p>
            <strong>{formatMoney(campaign.prize)}</strong> fixed prize × up to {campaign.maxAwards} riders
          </p>
          <p>
            Original budget: {formatMoney(campaign.budget)} · Allocated: {formatMoney(campaign.reservedAmount)}
          </p>
          <p>
            Unallocated budget: {formatMoney(campaign.status === 'stopped' ? 0 : Math.max(0, campaign.budget - campaign.reservedAmount))}
          </p>
          <p>
            Awards reserved: {campaign.reservedAwards} · Credited: {campaign.creditedCount}
          </p>
          <p>
            Available credit: {formatMoney(campaign.availableCredit ?? 0)} · Frozen: {formatMoney(campaign.frozenCredit ?? 0)}
          </p>
          <p>
            Removed: {formatMoney(campaign.removedCredit ?? 0)} · Held for rides: {formatMoney(campaign.rideReservedCredit ?? 0)}
          </p>
          <p className="text-xs text-muted-foreground">
            Existing ride reservations settle normally. Any unused released credit follows the reward’s pause or stop state.
            Pausing preserves credit without extending the campaign dates.
          </p>
          <p className="text-xs">
            {formatDate(campaign.startsAt)} through {formatDate(campaign.endsAt)}
          </p>
          <p className="text-xs text-muted-foreground">
            Non-withdrawable ride credit. Inbox, push and SMS/email delivery are tracked separately.{' '}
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
        {(campaign.rewardType === 'raffle' || campaign.rewardType === 'upload' || campaign.rewardType === 'targeted') &&
          !campaign.drawBatchId &&
          campaign.status === 'draft' &&
          canManage &&
          owner &&
          !expired && (
            <>
              <p className="text-xs">
                {campaign.rewardType !== 'raffle'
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
                  : campaign.rewardType !== 'raffle'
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
        {canManage && campaign.status !== 'stopped' && (
          confirmAction ? (
            <div className="space-y-2 rounded-md border border-border p-3">
              <p className="text-xs">
                {confirmAction === 'pause'
                  ? 'Pause this reward? Further awards and unused credited balances will be frozen until resumed.'
                  : 'Stop this reward permanently? Further awards will end and all unused reward credit, including frozen credit, will be removed. This cannot be undone.'}
              </p>
              <button type="button" className={confirmAction === 'stop' ? 'btn-red' : 'btn-primary'} disabled={busy}
                onClick={() => confirmAction === 'stop' ? stop.mutate() : pause.mutate()}>
                {busy ? 'Applying…' : `Confirm ${confirmAction}`}
              </button>{' '}
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirmAction(null)}>
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {campaign.status === 'paused' ? campaign.canResume && (
                <button type="button" className="btn-primary" disabled={busy} onClick={() => resume.mutate()}>
                  {resume.isPending ? 'Resuming…' : 'Resume reward'}
                </button>
              ) : (
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirmAction('pause')}>
                  Pause reward
                </button>
              )}
              <button type="button" className="btn-red" disabled={busy} onClick={() => setConfirmAction('stop')}>
                Stop reward
              </button>
            </div>
          )
        )}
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
    void cache.invalidateQueries({ queryKey: ['adminWallets'] });
  };
  return (
    <section className="space-y-4" aria-label="Special wallet rewards">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Signup rewards, selected riders, uploaded lists, and random raffles issue fixed, non-withdrawable wallet credit with separately tracked inbox, push and SMS/email delivery.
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
                  : item.rewardType === 'targeted' ? 'Selected riders reward'
                  : item.rewardType === 'upload'
                    ? 'Uploaded list reward'
                    : 'Random raffle'}{' '}
                · {formatMoney(item.prize)} per rider
              </p>
              <p className="text-xs text-muted-foreground">
                {['paused', 'stopped'].includes(item.status) ? item.status : new Date(item.endsAt).getTime() <= Date.now() ? 'Expired' : item.status.replace(/_/g, ' ')} ·{' '}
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
