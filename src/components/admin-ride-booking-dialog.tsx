import { AdminSidePanel } from './admin-side-panel';
import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  CheckboxField,
  TextInputField,
} from './form-controls';
import { DataSelector } from './data-selector';
import { DateInputField } from './date-controls';
import { StatusPill } from './status-pill';
import { DetailItem } from './detail-item';
import { getPaymentTypeLabel } from './ride-fare-evidence';
import { formatMK, formatMoney } from '../utils/formatters';
import { getRideFare } from '../utils/ride-fare';
import {
  createAdminBooking,
  estimateAdminBooking,
  getAdminBooking,
  getBookingPlace,
  resendBookingInvitation,
  searchBookingDrivers,
  searchBookingPlaces,
  searchBookingRiders,
  type BookingLocation,
  type BookingPassenger,
  type BookingQuotePricing,
  type BookingRequest,
  type BookingResult,
} from '../admin-bookings-api';

function useDebounced(value: string) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(
      () => setDebounced(value),
      300,
    );
    return () => clearTimeout(timer);
  }, [value]);
  return debounced;
}
// Shared interaction boundary for a search input and its existing DataSelector.
// Opening results never moves focus; only an explicit ArrowDown enters the list.
function useSearchResults() {
  const [isOpen, setIsOpen] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  return {
    isOpen,
    setIsOpen,
    areaRef,
    boundaryProps: {
      ref: areaRef,
      onBlur: (event: FocusEvent<HTMLDivElement>) => {
        if (
          !event.currentTarget.contains(event.relatedTarget)
        )
          setIsOpen(false);
      },
      onKeyDown: (
        event: ReactKeyboardEvent<HTMLDivElement>,
      ) => {
        if (event.key === 'Escape' && isOpen) {
          event.preventDefault();
          event.stopPropagation();
          setIsOpen(false);
        }
        if (
          event.key === 'ArrowDown' &&
          event.target instanceof HTMLInputElement &&
          isOpen
        ) {
          const option =
            areaRef.current?.querySelector<HTMLButtonElement>(
              '[role="option"]:not(:disabled)',
            );
          if (option) {
            event.preventDefault();
            option.focus();
          }
        }
      },
    },
  };
}

function operationError(error: unknown) {
  const failure = error as {
    response?: {
      status?: number;
      data?: { error?: string };
    };
  };
  const status = failure.response?.status;
  return status &&
    [400, 403, 404, 409, 410, 429].includes(status)
    ? (failure.response?.data?.error ??
        'Check the booking details and try again.')
    : 'The booking service is temporarily unavailable. Retry to check this request safely.';
}

function createClientUuid() {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === 'function')
    return cryptoApi.randomUUID();

  if (typeof cryptoApi?.getRandomValues === 'function') {
    const bytes = cryptoApi.getRandomValues(
      new Uint8Array(16),
    );
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(
    /[xy]/g,
    (character) => {
      const random = Math.floor(Math.random() * 16);
      const value =
        character === 'x' ? random : (random & 0x3) | 0x8;
      return value.toString(16);
    },
  );
}

/**
 * Full cost and payment composition, formatted as the rides activity page shows a ride: the fare
 * before wallet and promotion funding, the same payment-type pill (Cash + Wallet, Wallet, …) and
 * the wallet, promotion and remaining amounts.
 */
export function BookingFareSummary({
  label,
  paymentType,
  corporateUserId,
  fullFare,
  walletApplied,
  promoDiscount,
  payable,
}: {
  label: string;
  paymentType: string;
  corporateUserId?: string | null;
  fullFare: number | undefined;
  walletApplied: number;
  promoDiscount: number;
  payable: number;
}) {
  const paymentLabel = getPaymentTypeLabel({
    paymentType,
    corporateUserId: corporateUserId ?? null,
    referralBalanceUsed: walletApplied,
    actualFare: payable,
    fare: payable,
  });
  const funded = walletApplied > 0 || promoDiscount > 0;
  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-2">
        {label}: <strong>{formatMK(fullFare)}</strong>
        <StatusPill status="pending">{paymentLabel}</StatusPill>
      </p>
      {funded ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {walletApplied > 0 ? (
            <DetailItem
              label="Wallet Balance Used"
              value={formatMoney(walletApplied)}
            />
          ) : null}
          {promoDiscount > 0 ? (
            <DetailItem
              label="Promo Discount"
              value={formatMoney(promoDiscount)}
            />
          ) : null}
          <DetailItem
            label={
              paymentType === 'mobile_money'
                ? 'Mobile Money to Pay'
                : 'Remaining to Pay'
            }
            value={formatMoney(payable)}
          />
        </div>
      ) : null}
    </div>
  );
}

function PassengerField({
  label,
  value,
  onChange,
  corporateOnly = false,
  showValidation = false,
}: {
  label: string;
  value: BookingPassenger;
  onChange: (value: BookingPassenger) => void;
  corporateOnly?: boolean;
  showValidation?: boolean;
}) {
  const [search, setSearch] = useState('');
  const results = useSearchResults();
  const term = useDebounced(search);
  const riders = useQuery({
    queryKey: ['bookingRiders', term],
    queryFn: ({ signal }) =>
      searchBookingRiders(term, signal),
    enabled: term.length >= 2,
  });
  const options = (riders.data ?? []).filter(
    (rider) => !corporateOnly || rider.isCorporate,
  );
  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4">
      <h3 className="text-sm font-semibold">{label}</h3>
      <div
        {...results.boundaryProps}
        className="space-y-3"
      >
        <TextInputField
          label="Search riders by name or phone"
          value={search}
          onChange={(text) => {
            setSearch(text);
            results.setIsOpen(text.trim().length >= 2);
          }}
          onFocus={() =>
            results.setIsOpen(search.trim().length >= 2)
          }
        />
        {search.trim().length >= 2 && term === search && (
          <>
            <DataSelector
              label="Matching riders"
              isOpen={
                results.isOpen &&
                !riders.isFetching &&
                options.length > 0
              }
              onOpenChange={results.setIsOpen}
              outsideRef={results.areaRef}
              value={value.userId ?? ''}
              placeholder={
                riders.isFetching
                  ? 'Searching…'
                  : 'Select a rider'
              }
              options={options.map((rider) => ({
                value: rider.userId,
                label: `${rider.name} · ${rider.phone}`,
              }))}
              onChange={(id) => {
                const rider = options.find(
                  (item) => item.userId === id,
                );
                if (rider)
                  onChange({
                    userId: id,
                    name: rider.name,
                    phone: rider.phone,
                  });
              }}
            />
            {!riders.isFetching &&
              !riders.isError &&
              options.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No matching riders.
                </p>
              )}
            {riders.isError && (
              <p
                className="text-xs text-red-700"
                role="alert"
              >
                Rider search is unavailable.{' '}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => void riders.refetch()}
                >
                  Retry search
                </button>
              </p>
            )}
          </>
        )}
      </div>
      {value.userId ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            {value.name}
            {value.phone ? ` · ${value.phone}` : ''}
          </span>
          <button
            className="btn-secondary"
            type="button"
            onClick={() => onChange({})}
          >
            Change rider
          </button>
        </div>
      ) : (
        !corporateOnly && (
          <>
            <TextInputField
              label="Passenger name (optional)"
              value={value.name ?? ''}
              onChange={(name) =>
                onChange({ ...value, name })
              }
              maxLength={100}
            />
            <TextInputField
              label="Phone number"
              type="tel"
              value={value.phone ?? ''}
              onChange={(phone) =>
                onChange({ ...value, phone })
              }
              placeholder="+265…"
              maxLength={32}
              required
            />
            {showValidation && !value.phone?.trim() && (
              <p
                className="text-xs text-red-700"
                role="alert"
              >
                Enter the passenger’s phone number.
              </p>
            )}
            <CheckboxField
              label="Prepare a new account if this phone is not registered"
              checked={value.createAccount ?? false}
              onChange={(createAccount) =>
                onChange({ ...value, createAccount })
              }
            />
            <p className="text-xs text-muted-foreground">
              An SMS opens the ride in Ecoride. A new rider
              confirms their details through a single-use
              setup link.
            </p>
          </>
        )
      )}
    </div>
  );
}

function LocationField({
  label,
  value,
  onChange,
  showValidation = false,
}: {
  label: string;
  value?: BookingLocation;
  showValidation?: boolean;
  onChange: (value?: BookingLocation) => void;
}) {
  const [search, setSearch] = useState(
    value?.address ?? '',
  );
  const results = useSearchResults();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const selection = useRef(0);
  const term = useDebounced(search);
  const places = useQuery({
    queryKey: ['bookingPlaces', term],
    queryFn: ({ signal }) =>
      searchBookingPlaces(term, signal),
    enabled: term.length >= 3 && !value,
  });
  useEffect(
    () => () => {
      selection.current++;
    },
    [],
  );
  return (
    <div
      {...results.boundaryProps}
      className="space-y-2"
    >
      <TextInputField
        label={label}
        value={search}
        onChange={(text) => {
          selection.current++;
          setSearch(text);
          results.setIsOpen(text.trim().length >= 3);
          onChange(undefined);
          setError('');
          setLoading(false);
        }}
        onFocus={() =>
          results.setIsOpen(
            !value && search.trim().length >= 3,
          )
        }
        required
      />
      {!value &&
        search.trim().length >= 3 &&
        term === search && (
          <DataSelector
            label={`${label} search results`}
            isOpen={
              results.isOpen &&
              !loading &&
              !places.isFetching &&
              !places.isError &&
              (places.data?.length ?? 0) > 0
            }
            onOpenChange={results.setIsOpen}
            outsideRef={results.areaRef}
            value=""
            placeholder={
              loading || places.isFetching
                ? 'Loading locations…'
                : 'Choose the exact location'
            }
            disabled={loading || places.isFetching}
            options={(places.data ?? []).map((place) => ({
              value: place.placeId,
              label: place.description,
            }))}
            onChange={(id) => {
              const version = ++selection.current;
              setLoading(true);
              void getBookingPlace(id)
                .then((place) => {
                  if (version !== selection.current) return;
                  onChange(place);
                  setSearch(place.address);
                })
                .catch(() => {
                  if (version === selection.current)
                    setError(
                      'Could not load this location. Select it again.',
                    );
                })
                .finally(() => {
                  if (version === selection.current)
                    setLoading(false);
                });
            }}
          />
        )}
      {showValidation && !value && (
        <p
          className="text-xs text-red-700"
          role="alert"
        >
          Choose the exact {label.toLowerCase()} from the
          search results.
        </p>
      )}
      {value && (
        <p className="text-xs text-muted-foreground">
          Selected: {value.address}
        </p>
      )}
      {!value &&
        term === search &&
        search.trim().length >= 3 &&
        !places.isFetching &&
        !places.isError &&
        places.data?.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No locations found. Try a nearby landmark or
            fuller address.
          </p>
        )}
      {(error || places.isError) && (
        <p
          className="text-xs text-red-700"
          role="alert"
        >
          {error || 'Location search is unavailable.'}{' '}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void places.refetch()}
          >
            Retry search
          </button>
        </p>
      )}
    </div>
  );
}

export function AdminRideBookingDialog({
  onClose,
  corporateOnly = false,
  bookingId,
  initialLeadPassenger,
}: {
  onClose: () => void;
  corporateOnly?: boolean;
  bookingId?: string;
  initialLeadPassenger?: BookingPassenger;
}) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<BookingRequest['kind']>(
    corporateOnly ? 'corporate' : 'individual',
  );
  const [lead, setLead] = useState<BookingPassenger>(
    () => initialLeadPassenger ?? {},
  );
  const [passengers, setPassengers] = useState<
    { key: string; value: BookingPassenger }[]
  >([]);
  const [payer, setPayer] = useState<BookingPassenger>({});
  const [origin, setOrigin] = useState<BookingLocation>();
  const [destination, setDestination] =
    useState<BookingLocation>();
  const [stops, setStops] = useState<
    { key: string; value?: BookingLocation }[]
  >([]);
  const [rideType, setRideType] = useState('ecoride_fast');
  const [payment, setPayment] = useState('cash');
  const [schedule, setSchedule] = useState('');
  const [driver, setDriver] = useState('');
  const [driverSearch, setDriverSearch] = useState('');
  const driverResults = useSearchResults();
  const [purpose, setPurpose] = useState('');
  const [costCentre, setCostCentre] = useState('');
  const [applyWallet, setApplyWallet] = useState(false);
  const [error, setError] = useState('');
  const [validating, setValidating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<BookingRequest>();
  // The reviewed quote's pricing, kept apart from the request that is submitted.
  const [quote, setQuote] = useState<BookingQuotePricing>();
  const [result, setResult] = useState<BookingResult>();
  // Once submitted, retain the exact payload/key across ambiguous network failures.
  const [submitted, setSubmitted] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const driverTerm = useDebounced(driverSearch);
  const corporatePayer =
    kind === 'corporate'
      ? (payer.userId ?? lead.userId)
      : undefined;
  const drivers = useQuery({
    queryKey: [
      'bookingDrivers',
      driverTerm,
      passengers.length + 1,
      corporatePayer,
      rideType,
    ],
    queryFn: ({ signal }) =>
      searchBookingDrivers(
        driverTerm,
        passengers.length + 1,
        corporatePayer,
        signal,
        rideType,
      ),
    enabled:
      !result &&
      !bookingId &&
      (kind !== 'corporate' || !!corporatePayer),
    refetchInterval: 15000,
  });
  const booking = useQuery({
    queryKey: [
      'adminBooking',
      result?.bookingId ?? bookingId,
    ],
    queryFn: () =>
      getAdminBooking((result?.bookingId ?? bookingId)!),
    enabled: !!result || !!bookingId,
    refetchInterval: 5000,
  });
  const current = booking.data ?? result;

  const estimate = async () => {
    setValidating(true);
    if (
      !origin ||
      !destination ||
      stops.some((stop) => !stop.value)
    ) {
      setError('');
      return;
    }
    if (
      (!lead.userId && !lead.phone?.trim()) ||
      passengers.some(
        ({ value }) =>
          !value.userId && !value.phone?.trim(),
      )
    ) {
      setError('');
      return;
    }
    if (
      schedule &&
      (Number.isNaN(Date.parse(schedule)) ||
        Date.parse(schedule) <= Date.now())
    ) {
      setError('');
      return;
    }
    const request: BookingRequest = {
      idempotencyKey: createClientUuid(),
      kind,
      leadPassenger: lead,
      passengers: passengers.map((item) => item.value),
      corporatePayerUserId: corporatePayer,
      ride: {
        origin,
        destination,
        stops: stops.map((stop) => stop.value!),
        rideType:
          kind === 'corporate'
            ? 'ecoride_corporate'
            : rideType,
        paymentType:
          kind === 'corporate' ? 'corporate' : payment,
        driverSelectionMode: driver ? 'manual' : 'auto',
        selectedDriverId: driver || undefined,
        scheduledAt: schedule
          ? new Date(schedule).toISOString()
          : undefined,
        corporateRidePurpose: purpose || undefined,
        corporateCostCentreCode: costCentre || undefined,
        autoApplyRideHubBalance: applyWallet,
      },
    };
    setBusy(true);
    setError('');
    try {
      const quote = await estimateAdminBooking(request);
      const pricing = quote.options.find(
        (option) =>
          option.rideType === request.ride.rideType,
      )?.pricing;
      const fare = pricing?.totalFare;
      if (fare === undefined || !Number.isFinite(fare))
        throw new Error('Quote unavailable');
      setQuote(pricing);
      setReview({ ...request, maximumFare: fare });
    } catch (failure) {
      setError(operationError(failure));
    } finally {
      setBusy(false);
    }
  };
  const submit = async () => {
    if (!review || busy) return;
    setBusy(true);
    setSubmitted(true);
    setError('');
    try {
      const created = await createAdminBooking(review);
      setResult(created);
      void queryClient.invalidateQueries({
        queryKey: ['adminRidesActivity'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['corporateAdmin'],
      });
    } catch (failure) {
      setError(operationError(failure));
      const status = (
        failure as { response?: { status?: number } }
      ).response?.status;
      if (status && [400, 403, 404, 409].includes(status))
        setSubmitted(false);
    } finally {
      setBusy(false);
    }
  };
  const resend = async (invitationId: string) => {
    if (!current) return;
    setBusy(true);
    setError('');
    try {
      const updated = await resendBookingInvitation(
        current.bookingId,
        invitationId,
      );
      queryClient.setQueryData(
        ['adminBooking', current.bookingId],
        updated,
      );
    } catch (failure) {
      setError(operationError(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AdminSidePanel
      labelledBy="book-ride-title"
      onClose={onClose}
      size="md"
      closeDisabled={busy}
    >
      <div
        ref={dialog}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const controls = [
            ...event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not(:disabled), [tabindex="0"]',
            ),
          ].filter(
            (element) => element.offsetParent !== null,
          );
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (
            event.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === dialog.current)
          ) {
            event.preventDefault();
            last?.focus();
          } else if (
            !event.shiftKey &&
            document.activeElement === last
          ) {
            event.preventDefault();
            first?.focus();
          }
        }}
        tabIndex={-1}
        className="w-full space-y-4 overflow-y-auto border border-border bg-card p-6 text-card-foreground min-h-full"
      >
        <div>
          <h2
            id="book-ride-title"
            className="text-base font-semibold"
          >
            {current || bookingId
              ? 'Booking details'
              : review
                ? 'Review booking'
                : 'Book a ride'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            One ride with a lead rider. Drivers receive an
            offer and confirm availability.
          </p>
        </div>
        {current ? (
          <>
            <p
              className="text-sm"
              role="status"
            >
              Ride booked ·{' '}
              <StatusPill status={current.status} />
            </p>
            <BookingFareSummary
              label="Fare"
              paymentType={current.paymentType}
              corporateUserId={current.corporateUserId}
              fullFare={getRideFare(current)}
              walletApplied={current.walletApplied ?? 0}
              promoDiscount={current.promoDiscount ?? 0}
              payable={current.fare}
            />
            <p className="text-xs text-muted-foreground">
              Ride reference: {current.rideId}
            </p>
            {current.paymentType === 'mobile_money' && (
              <p className="text-sm text-muted-foreground">
                The lead rider completes the existing mobile
                money payment flow in the app.
              </p>
            )}
            {current.invitations.map((invitation) => (
              <div
                key={invitation.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 p-4"
              >
                <div className="space-y-1 text-sm">
                  <p>
                    {invitation.name}
                    {invitation.isLead
                      ? ' · Lead rider'
                      : ''}{' '}
                    · {invitation.maskedPhone}
                  </p>
                  <StatusPill
                    status={invitation.deliveryStatus}
                  />
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={
                    busy ||
                    ['completed', 'cancelled'].includes(
                      current.status,
                    ) ||
                    invitation.deliveryStatus === 'claimed'
                  }
                  onClick={() => void resend(invitation.id)}
                >
                  Resend SMS link
                </button>
              </div>
            ))}
            {booking.isError && (
              <p className="text-xs text-muted-foreground">
                Updates are delayed. Last received booking
                details are shown.
              </p>
            )}
          </>
        ) : bookingId ? (
          <p role="status">
            {booking.isError
              ? 'Could not load this booking.'
              : 'Loading booking…'}
          </p>
        ) : review ? (
          <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4 text-sm">
            <p>
              {review.kind} · {review.passengers.length + 1}{' '}
              passenger(s) · Lead:{' '}
              {review.leadPassenger.name ||
                review.leadPassenger.phone}
            </p>
            <p>
              {review.ride.origin.address} →{' '}
              {review.ride.destination.address}
            </p>
            {review.ride.stops.map((stop, i) => (
              <p key={i}>
                Stop {i + 1}: {stop.address}
              </p>
            ))}
            <p>
              Pickup:{' '}
              {review.ride.scheduledAt
                ? new Date(
                    review.ride.scheduledAt,
                  ).toLocaleString()
                : 'Now'}
            </p>
            <BookingFareSummary
              label="Estimated fare"
              paymentType={review.ride.paymentType}
              fullFare={getRideFare({
                originalFare: quote?.originalFare,
                fare: quote?.totalFare ?? review.maximumFare,
              })}
              walletApplied={quote?.referralBalanceUsed ?? 0}
              promoDiscount={quote?.promoDiscount ?? 0}
              payable={quote?.totalFare ?? review.maximumFare ?? 0}
            />
            <p>
              Payer:{' '}
              {kind === 'corporate'
                ? (payer.name ?? lead.name)
                : lead.name}
              .{' '}
              {driver
                ? 'Selected driver receives the first offer; matching can fall back to another eligible driver.'
                : 'Ecoride finds an eligible driver.'}
            </p>
            <p className="text-xs text-muted-foreground">
              Every passenger receives an SMS link. New
              accounts require the recipient to confirm
              setup. Additional trip charges follow the
              existing fare rules.
            </p>
          </div>
        ) : (
          <fieldset
            disabled={busy}
            className="space-y-4"
          >
            <DataSelector
              label="Booking type"
              value={kind}
              disabled={corporateOnly}
              options={[
                'individual',
                'group',
                'corporate',
              ].map((value) => ({
                value,
                label:
                  value[0].toUpperCase() + value.slice(1),
              }))}
              onChange={(value) => {
                setKind(value as BookingRequest['kind']);
                if (value === 'individual')
                  setPassengers([]);
                setDriver('');
              }}
            />
            <PassengerField
              showValidation={validating}
              label="Lead rider"
              value={lead}
              onChange={(value) => {
                setLead(value);
                setDriver('');
              }}
            />
            {kind === 'corporate' && (
              <PassengerField
                label="Company payer (select the employee sponsoring this ride)"
                value={payer}
                corporateOnly
                onChange={(value) => {
                  setPayer(value);
                  setDriver('');
                }}
              />
            )}
            {passengers.map((passenger, i) => (
              <div
                key={passenger.key}
                className="space-y-2"
              >
                <PassengerField
                  showValidation={validating}
                  label={`Passenger ${i + 2}`}
                  value={passenger.value}
                  onChange={(value) =>
                    setPassengers((items) =>
                      items.map((item) =>
                        item.key === passenger.key
                          ? { ...item, value }
                          : item,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setPassengers((items) =>
                      items.filter(
                        (item) =>
                          item.key !== passenger.key,
                      ),
                    );
                    setDriver('');
                  }}
                >
                  Remove passenger {i + 2}
                </button>
              </div>
            ))}
            {kind !== 'individual' &&
              passengers.length < 9 && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setPassengers((items) => [
                      ...items,
                      {
                        key: createClientUuid(),
                        value: {},
                      },
                    ]);
                    setDriver('');
                  }}
                >
                  Add passenger
                </button>
              )}
            <LocationField
              showValidation={validating}
              label="Pickup"
              value={origin}
              onChange={setOrigin}
            />
            {stops.map((stop, i) => (
              <div
                key={stop.key}
                className="space-y-2"
              >
                <LocationField
                  showValidation={validating}
                  label={`Stop ${i + 1}`}
                  value={stop.value}
                  onChange={(value) =>
                    setStops((items) =>
                      items.map((item) =>
                        item.key === stop.key
                          ? { ...item, value }
                          : item,
                      ),
                    )
                  }
                />
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() =>
                    setStops((items) =>
                      items.filter(
                        (item) => item.key !== stop.key,
                      ),
                    )
                  }
                >
                  Remove stop {i + 1}
                </button>
              </div>
            ))}
            {stops.length < 3 && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  setStops((items) => [
                    ...items,
                    { key: createClientUuid() },
                  ])
                }
              >
                Add stop
              </button>
            )}
            <LocationField
              showValidation={validating}
              label="Destination"
              value={destination}
              onChange={setDestination}
            />
            <DateInputField
              type="datetime-local"
              label="Scheduled pickup (optional)"
              value={schedule}
              onChange={setSchedule}
              helperText={`Leave blank for now. Times use ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`}
            />
            {validating &&
              schedule &&
              (Number.isNaN(Date.parse(schedule)) ||
                Date.parse(schedule) <= Date.now()) && (
                <p
                  className="text-xs text-red-700"
                  role="alert"
                >
                  Choose a future pickup time.
                </p>
              )}
            {kind !== 'corporate' && (
              <DataSelector
                label="Ride type"
                value={rideType}
                onChange={(value) => {
                  setRideType(value);
                  setDriver('');
                }}
                options={[
                  { value: 'ecoride_fast', label: 'Fast' },
                  {
                    value: 'ecoride_luxury',
                    label: 'Luxury',
                  },
                ]}
              />
            )}
            <div
              {...driverResults.boundaryProps}
              className="space-y-4"
            >
              <TextInputField
                label="Search available drivers (optional)"
                value={driverSearch}
                onChange={(text) => {
                  setDriverSearch(text);
                  driverResults.setIsOpen(
                    text.trim().length > 0,
                  );
                }}
                onFocus={() =>
                  driverResults.setIsOpen(
                    driverSearch.trim().length > 0,
                  )
                }
              />
              <DataSelector
                label="Driver preference"
                value={driver}
                onChange={setDriver}
                isOpen={
                  driverResults.isOpen &&
                  driverTerm === driverSearch &&
                  !drivers.isFetching
                }
                onOpenChange={driverResults.setIsOpen}
                outsideRef={driverResults.areaRef}
                disabled={
                  drivers.isFetching ||
                  driverTerm !== driverSearch
                }
                placeholder={
                  drivers.isFetching
                    ? 'Searching drivers…'
                    : undefined
                }
                options={[
                  {
                    value: '',
                    label: 'Find a driver automatically',
                  },
                  ...(!drivers.isError &&
                  driverTerm === driverSearch
                    ? (drivers.data ?? [])
                    : []
                  ).map((item) => ({
                    value: item.driverId,
                    label: `${item.name} · ${item.vehicle} · ${item.capacity} seats`,
                  })),
                ]}
              />
              {!drivers.isFetching &&
                !drivers.isError &&
                driverTerm === driverSearch &&
                drivers.data?.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No matching available drivers. Automatic
                    matching remains available.
                  </p>
                )}
              {drivers.isError && (
                <p className="text-xs text-muted-foreground">
                  Driver search is temporarily unavailable.
                  Automatic matching remains available.
                </p>
              )}
            </div>
            <DataSelector
              label="Payment method"
              value={
                kind === 'corporate' ? 'corporate' : payment
              }
              disabled={kind === 'corporate'}
              onChange={setPayment}
              options={
                kind === 'corporate'
                  ? [
                      {
                        value: 'corporate',
                        label: 'Company account',
                      },
                    ]
                  : [
                      { value: 'cash', label: 'Cash' },
                      {
                        value: 'mobile_money',
                        label: 'Mobile money',
                      },
                    ]
              }
            />
            {kind !== 'corporate' &&
              payment === 'mobile_money' && (
                <p className="text-xs text-muted-foreground">
                  The lead rider selects their mobile money
                  provider and completes payment in the app.
                </p>
              )}
            {kind !== 'corporate' && lead.userId && (
              <CheckboxField
                label="Apply the lead rider’s available RideHub balance"
                checked={applyWallet}
                onChange={setApplyWallet}
              />
            )}
            {kind === 'corporate' && (
              <>
                <TextInputField
                  label="Ride purpose"
                  value={purpose}
                  onChange={setPurpose}
                  maxLength={500}
                />
                <TextInputField
                  label="Cost centre (if required by company policy)"
                  value={costCentre}
                  onChange={setCostCentre}
                  maxLength={100}
                />
              </>
            )}
          </fieldset>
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
            {current || bookingId ? 'Close' : 'Cancel'}
          </button>
          {review && !current && !submitted && (
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => {
                setReview(undefined);
                setQuote(undefined);
                setError('');
              }}
            >
              Edit details
            </button>
          )}
          {!current && !bookingId && (
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() =>
                void (review ? submit() : estimate())
              }
            >
              {busy
                ? 'Please wait…'
                : review
                  ? submitted
                    ? 'Retry booking safely'
                    : 'Confirm booking'
                  : 'Review fare and booking'}
            </button>
          )}
          {bookingId && !current && booking.isError && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => void booking.refetch()}
            >
              Retry
            </button>
          )}
        </div>
      </div>
    </AdminSidePanel>
  );
}
