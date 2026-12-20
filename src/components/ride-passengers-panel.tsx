import { ActiveContactDetails } from './active-contact-details';
import { useEffect, useId, useRef, useState } from 'react';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { useQuery } from '@tanstack/react-query';
import { getAdminRidePassengers, type AdminRidePassenger } from '../api';
import { adminQueryKeys, shouldRetryAdminQuery } from '../utils/admin-query';
import { AdminSidePanel } from './admin-side-panel';
import { DataState } from './data-state';
import { LINK_STYLE_1, TITLE_STYLE_1 } from './shared-classes-2';

function PassengerContact({
  email,
  phone,
}: Pick<AdminRidePassenger, 'email' | 'phone'>) {
  return (
    <ActiveContactDetails
      email={email}
      phone={phone}
      showEmail={Boolean(email?.trim())}
      showPhone={Boolean(phone?.trim())}
      primaryClassName="text-xs text-muted-foreground [overflow-wrap:anywhere]"
      secondaryClassName="text-xs text-muted-foreground [overflow-wrap:anywhere]"
    />
  );
}

export function PassengerRow({
  passenger,
  onOpen,
  className = 'py-3',
  opensDialog = true,
}: {
  passenger: Pick<AdminRidePassenger, 'displayName' | 'profilePictureUrl' | 'phone' | 'email'>;
  onOpen: (trigger: HTMLButtonElement) => void;
  className?: string;
  opensDialog?: boolean;
}) {
  const { displayName, profilePictureUrl, phone, email } = passenger;
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <li className={`relative flex items-center gap-3 ${className}`}>
      {profilePictureUrl && profilePictureUrl !== failedPhoto ? (
        <img
          src={profilePictureUrl}
          alt=""
          className="h-11 w-11 shrink-0 rounded-full object-cover"
          onError={() => setFailedPhoto(profilePictureUrl)}
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
        >
          {initials}
        </span>
      )}
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">
          <button
            type="button"
            aria-haspopup={opensDialog ? 'dialog' : undefined}
            className={`text-left after:absolute after:inset-0 ${LINK_STYLE_1}`}
            onClick={(event) => onOpen(event.currentTarget)}
          >
            {displayName}
          </button>
        </h3>
        {(email?.trim() || phone?.trim()) && (
          <PassengerContact
            email={email}
            phone={phone}
          />
        )}
      </div>
    </li>
  );
}

function GuestPassengerPanel({
  passenger,
  onClose,
}: {
  passenger: AdminRidePassenger;
  onClose: () => void;
}) {
  const titleId = useId();
  const { displayName, phone, email } = passenger;
  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      size="sm"
    >
      <header className="flex min-w-0 items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-6 sm:py-5">
        <div className="min-w-0">
          <h2
            id={titleId}
            className={TITLE_STYLE_1}
          >
            {displayName}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Guest passenger
          </p>
        </div>
        <button
          type="button"
          className="admin-icon-button max-sm:h-11 max-sm:w-11"
          onClick={onClose}
          aria-label="Close guest passenger"
        >
          <CloseOutlinedIcon sx={{ fontSize: 16 }} />
        </button>
      </header>
      {email?.trim() || phone?.trim() ? (
        <div className="px-4 py-4 sm:px-6">
          <PassengerContact
            email={email}
            phone={phone}
          />
        </div>
      ) : (
        <DataState
          kind="empty"
          title="No contact details available."
        />
      )}
    </AdminSidePanel>
  );
}

export function RidePassengersPanel({
  rideId,
  bookingRiderName,
  riderDetailsOpen,
  onSelectRider,
  onClose,
}: {
  rideId: string;
  bookingRiderName?: string;
  riderDetailsOpen: boolean;
  onSelectRider: (riderId: string) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const [selectedGuest, setSelectedGuest] = useState<AdminRidePassenger | null>(
    null,
  );
  const closeButton = useRef<HTMLButtonElement>(null);
  const detailTrigger = useRef<HTMLButtonElement | null>(null);
  const query = useQuery({
    queryKey: adminQueryKeys.rideActivity.passengers(rideId),
    queryFn: ({ signal }) => getAdminRidePassengers(rideId, signal),
    retry: shouldRetryAdminQuery,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });
  const { data, fetchStatus, isError, isFetchedAfterMount, isPending } = query;
  const loading = isPending || (!isFetchedAfterMount && fetchStatus !== 'idle');
  const passengers = loading || isError ? [] : (data?.passengers ?? []);

  // An unsuccessful refresh can revoke access to the previously loaded contacts.
  if (isError && selectedGuest) setSelectedGuest(null);
  const count = passengers.length;

  useEffect(() => {
    const trigger = detailTrigger.current;
    if (riderDetailsOpen || selectedGuest || !trigger || trigger.isConnected) {
      return;
    }

    // The nested drawer usually restores focus. Its trigger may have been
    // removed by a refresh while the drawer was open.
    const frame = requestAnimationFrame(() => {
      const button = closeButton.current;
      const active = document.activeElement;
      if (
        active === document.body ||
        active === button?.closest('[role="dialog"]')
      ) {
        button?.focus({ preventScroll: true });
      }
      detailTrigger.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [data, isError, riderDetailsOpen, selectedGuest]);

  return (
    <>
      <AdminSidePanel
        labelledBy={titleId}
        onClose={onClose}
        size="sm"
      >
        <div className="flex min-h-full flex-col bg-card text-card-foreground">
          <header className="flex min-w-0 items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
              <h2
                id={titleId}
                className={TITLE_STYLE_1}
              >
                Ride passengers
              </h2>
              {count > 0 && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {count} {count === 1 ? 'passenger' : 'passengers'}
                  {bookingRiderName && ` · Booked by ${bookingRiderName}`}
                </p>
              )}
            </div>
            <button
              type="button"
              className="admin-icon-button max-sm:h-11 max-sm:w-11"
              onClick={onClose}
              aria-label="Close ride passengers"
              ref={closeButton}
            >
              <CloseOutlinedIcon sx={{ fontSize: 16 }} />
            </button>
          </header>
          {loading && (
            <DataState
              kind="loading"
              label="Loading ride passengers…"
            />
          )}
          {!loading && isError && (
            <DataState
              kind="error"
              message="Could not load ride passengers."
              onRetry={() => void query.refetch()}
            />
          )}
          {!loading && count === 0 && !isError && (
            <DataState
              kind="empty"
              title="No active passengers on this ride."
            />
          )}
          {count > 0 && (
            <ul
              aria-label="Passengers"
              className="divide-y divide-border overflow-y-auto px-4 sm:px-6"
            >
              {passengers.map((passenger) => (
                <PassengerRow
                  key={passenger.key}
                  passenger={passenger}
                  onOpen={(trigger) => {
                    detailTrigger.current = trigger;
                    if (passenger.riderId) onSelectRider(passenger.riderId);
                    else setSelectedGuest(passenger);
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </AdminSidePanel>
      {selectedGuest && (
        <GuestPassengerPanel
          passenger={selectedGuest}
          onClose={() => setSelectedGuest(null)}
        />
      )}
    </>
  );
}
