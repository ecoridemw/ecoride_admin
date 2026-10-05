import { AdminSidePanel } from './admin-side-panel';
import { useEffect, useRef, useState } from 'react';
import {
  useMutation,
  useQuery,
} from '@tanstack/react-query';
import {
  adminReassignRide,
  adminRedispatchRide,
  requestRideRedispatchOtp,
  getRideReassignmentDrivers,
  requestRideReassignmentOtp,
  type AdminLiveRide,
  type AdminRideReassignmentOtp,
} from '../api';
import { DataSelector } from './data-selector';
import {
  TextAreaField,
  TextInputField,
} from './form-controls';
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

function publicError(error: unknown) {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: { error?: string };
      };
    }
  ).response;
  return response?.status &&
    [400, 403, 404, 409, 429].includes(response.status)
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
  const [challenge, setChallenge] =
    useState<AdminRideReassignmentOtp>();
  const [digits, setDigits] = useState<string[]>(
    Array(OTP_LENGTH).fill(''),
  );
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
    queryFn: ({ signal }) =>
      getRideReassignmentDrivers(ride.id, term, signal),
    enabled: !challenge && !redispatch,
  });
  const requestOtp = useMutation({
    mutationFn: () =>
      redispatch
        ? requestRideRedispatchOtp(ride.id, reason.trim())
        : requestRideReassignmentOtp(
            ride.id,
            driverId,
            reason.trim(),
          ),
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

  const selected = drivers.data?.find(
    (driver) => driver.driverId === driverId,
  );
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
        className="w-full space-y-4 overflow-y-auto border border-border bg-card p-6 text-card-foreground min-h-full"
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
          className="text-base font-semibold"
        >
          {redispatch
            ? 'Re-Dispatch Ride'
            : 'Reassign ride'}
        </h2>
        <p className="text-sm text-muted-foreground">
          {redispatch
            ? 'Start a fresh search for an eligible driver. Previous dispatch history will be retained.'
            : 'Offer this ride to the selected driver first. If they decline or the offer expires, other eligible drivers will be offered the ride.'}{' '}
          Confirm with a single-use code sent to your admin
          email. The current driver will be notified that
          the ride has been removed from their assignments.
        </p>
        <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-4 text-xs sm:grid-cols-2">
          <p>
            <span className="font-semibold">Ride:</span>{' '}
            <span className="font-mono">{ride.id}</span>
          </p>
          <p>
            <span className="font-semibold">
              Current driver:
            </span>{' '}
            {ride.driverName || 'Unassigned'}
          </p>
          <p>
            <span className="font-semibold">Rider:</span>{' '}
            {ride.riderName || '—'}
          </p>
          <p>
            <span className="font-semibold">Status:</span>{' '}
            {ride.status.replace(/_/g, ' ')}
          </p>
        </div>
        {!redispatch && (
          <div
            ref={searchArea}
            className="space-y-3"
            onBlur={(event) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget,
                )
              )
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
                  ?.querySelector<HTMLButtonElement>(
                    '[role="option"]',
                  )
                  ?.focus();
              }
            }}
          >
            <TextInputField
              label="Search drivers by name or phone"
              value={search}
              disabled={busy || !!challenge}
              onChange={(value) => {
                setSearch(value);
                setDriverId('');
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
            />
            <DataSelector
              label="New driver"
              value={driverId}
              onChange={setDriverId}
              disabled={
                busy ||
                !!challenge ||
                drivers.isFetching ||
                term !== search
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
                drivers.isFetching
                  ? 'Searching…'
                  : 'Select a driver'
              }
              options={(drivers.data ?? []).map(
                (driver) => ({
                  value: driver.driverId,
                  label: `${driver.name} · ${driver.vehicle} · ${driver.status}`,
                }),
              )}
            />
            {!drivers.isFetching &&
              !drivers.isError &&
              drivers.data?.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No eligible drivers match this search.
                </p>
              )}
            {drivers.isError && (
              <p
                className="text-xs text-red-700"
                role="alert"
              >
                Driver search is unavailable.{' '}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void drivers.refetch()}
                >
                  Retry search
                </button>
              </p>
            )}
          </div>
        )}
        <TextAreaField
          label={
            redispatch
              ? 'Reason for re-dispatch'
              : 'Reason for reassignment'
          }
          value={reason}
          onChange={setReason}
          disabled={busy || !!challenge}
        />
        {selected?.status === 'offline' && (
          <p className="text-sm text-muted-foreground">
            This driver is offline. They must receive and
            accept the offer; otherwise dispatch continues
            to other eligible drivers.
          </p>
        )}
        {challenge && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Enter the 6-digit code sent to{' '}
              <span className="font-semibold text-foreground">
                {challenge.emailHint}
              </span>
              .
            </p>
            <OtpCodeInput
              digits={digits}
              onDigitsChange={setDigits}
              autoFocusKey={challenge.challengeId}
              disabled={busy}
              extraClasses="otp-code-input-alt"
            />
          </div>
        )}
        {error && (
          <p
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
            role="alert"
          >
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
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
              {redispatch
                ? 'Change reason'
                : 'Change driver or reason'}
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
              disabled={
                busy ||
                digits.join('').length !== OTP_LENGTH
              }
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
