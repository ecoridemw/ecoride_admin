import { AdminSidePanel } from './admin-side-panel';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  adminReassignRide,
  adminRedispatchRide,
  requestRideRedispatchOtp,
  getRideRedispatchOptions,
  getRideReassignmentDrivers,
  requestRideReassignmentOtp,
  type AdminLiveRide,
  type AdminRideReassignmentOtp,
} from '../api';
import { DataSelector } from './data-selector';
import { DataState } from './data-state';
import {
  FORM_LABEL_CLASS,
  SearchInputControl,
  TextAreaField,
} from './form-controls';
import { InlineNotice } from './inline-notice';
import { StatusPill } from './status-pill';
import { formatMoney } from '../utils/formatters';
import type { RedispatchSettlement } from '../types';
import OtpCodeInput, { OTP_LENGTH } from './otp-code-input';

export function canReassignRide(
  status: string,
  pickupTime?: string | null,
  dropoffTime?: string | null,
) {
  return (
    !pickupTime &&
    !dropoffTime &&
    [
      'requested',
      'queued',
      'accepted',
      'driver_arriving',
      'driver_en_route',
      'driver_arrived',
      'awaiting_rider_payment',
    ].includes(status.toLowerCase())
  );
}

const SETTLEMENT_TEXT: Record<RedispatchSettlement, string> = {
  none: 'No payment adjustment.',
  refund_wallet: 'refunded to the rider wallet.',
  refund_mobile_money: 'refunded to the rider mobile money account.',
  additional_fare: 'additional fare to collect from the rider.',
};

function publicError(error: unknown) {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: { error?: string };
      };
    }
  ).response;
  return response?.status && [400, 403, 404, 409, 429].includes(response.status)
    ? (response.data?.error ??
        'Check the ride and verification code, then try again.')
    : 'Reassignment is temporarily unavailable. Refresh the ride before retrying.';
}

export function RideReassignmentDialog({
  ride,
  onClose,
  onReassigned,
  mode = 'reassign',
}: {
  mode?: 'reassign' | 'redispatch';
  ride: AdminLiveRide;
  onClose: () => void;
  onReassigned: () => void;
}) {
  const redispatch = mode === 'redispatch';
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [driverId, setDriverId] = useState('');
  const [reason, setReason] = useState('');
  const [challenge, setChallenge] = useState<AdminRideReassignmentOtp>();
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const searchArea = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const drivers = useQuery({
    queryKey: ['rideReassignmentDrivers', ride.id, term],
    queryFn: ({ signal }) => getRideReassignmentDrivers(ride.id, term, signal),
    enabled: !challenge && !redispatch,
  });
  const options = useQuery({
    queryKey: ['rideRedispatchOptions', ride.id],
    queryFn: ({ signal }) => getRideRedispatchOptions(ride.id, signal),
    enabled: redispatch,
  });
  const [tier, setTier] = useState('');
  const currentType = options.data?.currentType ?? '';
  const chosenType = tier || currentType;
  const tierChanged = !!currentType && chosenType !== currentType;
  const chosen = options.data?.options.find(
    (option) => option.rideType === chosenType,
  );
  const currency = options.data?.currency ?? 'MWK';
  const chosenFare =
    chosen?.fare == null ? '—' : formatMoney(chosen.fare, currency);
  const requestOtp = useMutation({
    mutationFn: () =>
      redispatch
        ? requestRideRedispatchOtp(
            ride.id,
            reason.trim(),
            tierChanged ? chosenType : undefined,
          )
        : requestRideReassignmentOtp(ride.id, driverId, reason.trim()),
    onSuccess: (value) => {
      setChallenge(value);
      setDigits(Array(OTP_LENGTH).fill(''));
      setError('');
      setOpen(false);
    },
    onError: (value) => setError(publicError(value)),
  });
  const reassign = useMutation({
    mutationFn: async () => {
      if (redispatch)
        await adminRedispatchRide(
          ride.id,
          challenge!.challengeId,
          digits.join(''),
        );
      else
        await adminReassignRide(
          ride.id,
          challenge!.challengeId,
          digits.join(''),
        );
    },
    onSuccess: onReassigned,
    onError: (value) => setError(publicError(value)),
  });
  const busy = requestOtp.isPending || reassign.isPending;
  const searchId = useId();

  const selected = drivers.data?.find((driver) => driver.driverId === driverId);
  return (
    <AdminSidePanel
      labelledBy="reassign-ride-title"
      onClose={onClose}
      size="md"
      closeDisabled={busy}
    >
      <div
        ref={dialog}
        tabIndex={-1}
        className="w-full space-y-4 bg-card p-4 text-card-foreground min-h-full"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          }
        }}
      >
        <h2
          id="reassign-ride-title"
          className="text-base font-medium"
        >
          {redispatch ? 'Re-Dispatch Ride' : 'Reassign ride'}
        </h2>
        <p className="text-sm max-sm:text-xs text-muted-foreground">
          {redispatch
            ? 'Start a fresh search for an eligible driver. Previous dispatch history will be retained.'
            : 'Offer this ride to the selected driver first. If they decline or the offer expires, other eligible drivers will be offered the ride.'}{' '}
          Confirm with a single-use code sent to your admin email. The current
          driver will be notified that the ride has been removed from their
          assignments.
        </p>
        <div className="grid items-center gap-2 border-y border-border py-4 text-xs sm:grid-cols-2">
          <p>
            <span className="font-medium">Ride:</span>{' '}
            <span className="font-mono">{ride.id}</span>
          </p>
          <p>
            <span className="font-medium">Current driver:</span>{' '}
            {ride.driverName || 'Unassigned'}
          </p>
          <p>
            <span className="font-medium">Rider:</span> {ride.riderName || '—'}
          </p>
          <p>
            <span className="font-medium">Status:</span>{' '}
            <StatusPill status={ride.status} />
          </p>
        </div>
        {!redispatch && (
          <div
            ref={searchArea}
            className="space-y-3"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setOpen(false);
            }}
            onKeyDown={(event) => {
              if (
                event.key === 'ArrowDown' &&
                event.target instanceof HTMLInputElement &&
                open
              ) {
                event.preventDefault();
                searchArea.current
                  ?.querySelector<HTMLButtonElement>('[role="option"]')
                  ?.focus();
              }
            }}
          >
            <div className="min-w-0">
              <label
                htmlFor={searchId}
                className={`mb-1 ${FORM_LABEL_CLASS}`}
              >
                Search drivers by name or phone
              </label>
              <SearchInputControl
                id={searchId}
                value={search}
                disabled={busy || !!challenge}
                onValueChange={(value) => {
                  if (busy || challenge) return;
                  setSearch(value);
                  setDriverId('');
                  setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                placeholder="Name or phone"
              />
            </div>
            <DataSelector
              label="New driver"
              value={driverId}
              onChange={setDriverId}
              disabled={
                busy || !!challenge || drivers.isFetching || term !== search
              }
              isOpen={
                open &&
                !challenge &&
                !drivers.isFetching &&
                !drivers.isError &&
                term === search &&
                !!drivers.data?.length
              }
              onOpenChange={setOpen}
              outsideRef={searchArea}
              placeholder={
                drivers.isFetching ? 'Searching…' : 'Select a driver'
              }
              options={(drivers.data ?? []).map((driver) => ({
                value: driver.driverId,
                label: `${driver.name} · ${driver.vehicle} · ${driver.status}`,
              }))}
            />
            {!drivers.isFetching &&
              !drivers.isError &&
              drivers.data?.length === 0 && (
                <DataState
                  kind="empty"
                  title="No eligible drivers match this search."
                  className="!py-3"
                />
              )}
            {drivers.isError && (
              <InlineNotice
                tone="error"
                action={{
                  label: 'Retry search',
                  onClick: () => void drivers.refetch(),
                }}
              >
                Driver search is unavailable.
              </InlineNotice>
            )}
          </div>
        )}
        {redispatch && options.data && (
          <div className="space-y-3">
            <DataSelector
              label="Ride tier"
              value={chosenType}
              onChange={setTier}
              disabled={busy || !!challenge}
              options={options.data.options.map((option) => ({
                value: option.rideType,
                label: `${option.label}${
                  option.rideType === currentType ? ' (current)' : ''
                }${
                  option.available
                    ? ''
                    : ` · Unavailable: ${option.unavailableReason ?? 'not offered'}`
                }`,
                disabled: !option.available,
              }))}
            />
            {chosen && (
              <div className="space-y-1 text-xs">
                <p>
                  <span className="font-medium">Fare:</span>{' '}
                  {tierChanged
                    ? `${formatMoney(options.data.currentFare, currency)} to ${chosenFare}`
                    : chosenFare}
                </p>
                {tierChanged && (
                  <>
                    <p>
                      <span className="font-medium">Promo:</span>{' '}
                      {chosen.promoDiscount > 0 || chosen.promoKept
                        ? chosen.promoKept
                          ? `kept (${formatMoney(chosen.promoDiscount, currency)} off)`
                          : 'dropped'
                        : 'none applied'}
                    </p>
                    <p>
                      <span className="font-medium">Wallet reserved:</span>{' '}
                      {formatMoney(chosen.walletReservedBefore, currency)} to{' '}
                      {formatMoney(chosen.walletReservedAfter, currency)}
                    </p>
                    <p>
                      <span className="font-medium">Settlement:</span>{' '}
                      {chosen.settlement === 'none'
                        ? SETTLEMENT_TEXT.none
                        : `${formatMoney(chosen.settlementAmount, currency)} ${SETTLEMENT_TEXT[chosen.settlement]}`}
                    </p>
                  </>
                )}
              </div>
            )}
            {tierChanged && chosen && (
              <InlineNotice tone="warning">
                This changes the ride tier from{' '}
                {options.data.options.find((o) => o.rideType === currentType)
                  ?.label ?? currentType}{' '}
                to {chosen.label}. The fare is repriced when you confirm.
              </InlineNotice>
            )}
          </div>
        )}
        {redispatch && options.isError && (
          <InlineNotice
            tone="error"
            action={{
              label: 'Retry',
              onClick: () => void options.refetch(),
            }}
          >
            Tier options are unavailable. Re-dispatch on the current tier is
            still possible.
          </InlineNotice>
        )}
        <TextAreaField
          label={
            redispatch ? 'Reason for re-dispatch' : 'Reason for reassignment'
          }
          value={reason}
          onChange={setReason}
          disabled={busy || !!challenge}
        />
        {selected?.status === 'offline' && (
          <InlineNotice tone="info">
            This driver is offline. They must receive and accept the offer;
            otherwise dispatch continues to other eligible drivers.
          </InlineNotice>
        )}
        {challenge && (
          <div className="space-y-3">
            <InlineNotice tone="info">
              Enter the 6-digit code sent to{' '}
              <span className="font-medium">{challenge.emailHint}</span>.
            </InlineNotice>
            <OtpCodeInput
              digits={digits}
              onDigitsChange={setDigits}
              autoFocusKey={challenge.challengeId}
              disabled={busy}
              extraClasses="otp-code-input-alt"
            />
          </div>
        )}
        {error && <InlineNotice tone="error">{error}</InlineNotice>}
        <div className={`${PANEL_BOTTOM_STYLE} max-sm:flex-wrap`}>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          {challenge && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => {
                setChallenge(undefined);
                setDigits(Array(OTP_LENGTH).fill(''));
                setError('');
              }}
            >
              {redispatch ? 'Change reason' : 'Change driver or reason'}
            </button>
          )}
          <button
            type="button"
            className="btn-secondary"
            disabled={
              busy ||
              (!redispatch && !driverId) ||
              reason.trim().length < 3 ||
              reason.trim().length > 500
            }
            onClick={() => requestOtp.mutate()}
          >
            {requestOtp.isPending
              ? 'Sending code…'
              : challenge
                ? 'Resend code'
                : 'Send verification code'}
          </button>
          {challenge && (
            <button
              type="button"
              className="btn-primary"
              disabled={busy || digits.join('').length !== OTP_LENGTH}
              onClick={() => reassign.mutate()}
            >
              {reassign.isPending
                ? 'Starting dispatch…'
                : redispatch
                  ? 'Confirm re-dispatch'
                  : 'Confirm reassignment'}
            </button>
          )}
        </div>
      </div>
    </AdminSidePanel>
  );
}
