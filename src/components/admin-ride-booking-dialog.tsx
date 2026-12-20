import { ContactPhone } from './active-contact-details';
import { AdminSidePanel } from './admin-side-panel';
import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckboxField, TextAreaField, TextInputField } from './form-controls';
import { CoordinateLink } from './coordinate-link';
import { RouteSnapshotImage } from './route-snapshot-image';
import { DataSelector } from './data-selector';
import { DateInputField } from './date-controls';
import { PageHeader } from './data-page-primitives';
import { StatusPill } from './status-pill';
import { DetailItem } from './detail-item';
import { getPaymentTypeLabel } from './ride-fare-evidence';
import {
  formatDate,
  formatMK,
  formatMKDecimal,
  formatMoney,
} from '../utils/formatters';
import { getRideFare } from '../utils/ride-fare';
import { useAuth } from '../context/auth-context';
import { hasAdminTier } from '../utils/admin-access';
import { getSystemConfiguration, type SystemConfiguration } from '../api';
import {
  BOOKING_REWARD_MAX_CONFIG_KEY,
  createAdminBooking,
  estimateAdminBooking,
  getAdminBooking,
  getBookingPlace,
  getBookingQuoteRouteImage,
  resendBookingInvitation,
  revokeBookingReward,
  searchBookingDrivers,
  searchBookingPlaces,
  searchBookingRiders,
  type BookingLocation,
  type BookingPassenger,
  type BookingQuotePricing,
  type BookingRequest,
  type BookingResult,
  type BookingRewardStatus,
  type BookingRoutePlaces,
} from '../admin-bookings-api';
import { 
  PANEL_BOTTOM_STYLE,
  CARDS_2,
  CARDS_1,
  CARD_TITLE_1
} from './shared-classes-2';

// Phones: grouping boxes become plain sections with a divider heading, and the three
// columns stack into one. From `sm` up these resolve to the shared classes unchanged.
const BOOKING_CARD = `${CARDS_1} max-sm:space-y-3 max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0`;
const BOOKING_CARD_TITLE = `${CARD_TITLE_1} max-sm:mx-0 max-sm:mt-0 max-sm:mb-0 max-sm:!rounded-none max-sm:border-b max-sm:border-border max-sm:bg-transparent max-sm:px-0 max-sm:pt-0 max-sm:pb-2`;
const BOOKING_COLUMN = `${CARDS_2} max-sm:my-0 max-sm:py-0 max-sm:pl-0`;


function useDebounced(value: string) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), 300);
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
        if (!event.currentTarget.contains(event.relatedTarget))
          setIsOpen(false);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => {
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
          const option = areaRef.current?.querySelector<HTMLButtonElement>(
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

export function operationError(error: unknown) {
  const failure = error as {
    response?: {
      status?: number;
      data?: { error?: string };
    };
  };
  const status = failure.response?.status;
  return status && [400, 403, 404, 409, 410, 429].includes(status)
    ? (failure.response?.data?.error ??
        'Check the booking details and try again.')
    : 'The booking service is temporarily unavailable. Retry to check this request safely.';
}

function createClientUuid() {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === 'function')
    return cryptoApi.randomUUID();

  if (typeof cryptoApi?.getRandomValues === 'function') {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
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
      const value = character === 'x' ? random : (random & 0x3) | 0x8;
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

export function formatRewardAmount(amount: number) {
  return Number.isInteger(amount) ? formatMK(amount) : formatMKDecimal(amount);
}

/** The configured per-booking reward maximum, when the portal can read it. */
function rewardCapFromConfig(config?: SystemConfiguration): number | undefined {
  const raw = config?.effectiveValue ?? (config?.isActive ? config.value : '');
  const cap = Number(raw);
  return raw?.trim() && Number.isFinite(cap) ? cap : undefined;
}

/** Field message for a reward amount, or an empty string when it is valid. */
export function rewardAmountError(input: string, cap?: number) {
  const text = input.trim();
  if (!text) return 'Enter the reward amount in MWK.';
  if (!/^\d+(\.\d+)?$/.test(text))
    return 'Enter a valid amount in MWK, for example 5000 or 5000.50.';
  if (/\.\d{3,}$/.test(text)) return 'Use at most two decimal places.';
  const amount = Number(text);
  if (!(amount > 0)) return 'The reward must be more than zero.';
  if (cap !== undefined && cap <= 0) return 'Special rewards are turned off.';
  if (cap !== undefined && amount > cap)
    return `The reward cannot be more than ${formatMK(cap)}.`;
  return '';
}

/**
 * Fetches an authenticated route image as a blob and exposes it as an object URL, the way the
 * admin document portal loads its private PDFs. The panel works without it.
 */
export function useBookingRouteImage(
  queryKey: readonly unknown[],
  load: (signal: AbortSignal) => Promise<Blob>,
  enabled: boolean,
) {
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => load(signal),
    enabled,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  });
  const blob = query.data ?? null;
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const url = window.URL.createObjectURL(blob);
    setObjectUrl(url);
    return () => {
      window.URL.revokeObjectURL(url);
      setObjectUrl(null);
    };
  }, [blob]);
  const failureStatus = (
    query.error as { response?: { status?: number } } | null
  )?.response?.status;
  return {
    status: query.isError
      ? ('unavailable' as const)
      : objectUrl
        ? ('loaded' as const)
        : ('loading' as const),
    objectUrl,
    notAvailable: failureStatus === 503,
    retry: () => void query.refetch(),
    retrying: query.isFetching,
  };
}

function BookingRouteImage({
  image,
}: {
  image: ReturnType<typeof useBookingRouteImage>;
}) {
  if (image.status === 'loaded' && image.objectUrl)
    return (
      <RouteSnapshotImage
        src={image.objectUrl}
        className="max-h-72 w-full bg-muted object-contain"
      />
    );
  if (image.status === 'unavailable')
    return (
      <p
        className="text-xs text-muted-foreground"
        role="status"
      >
        {image.notAvailable
          ? 'The route image is not available right now.'
          : 'The route image could not be loaded.'}{' '}
        The booking can still be reviewed without it.{' '}
        <button
          type="button"
          className="btn-secondary"
          disabled={image.retrying}
          onClick={image.retry}
        >
          {image.retrying ? 'Retrying…' : 'Retry route image'}
        </button>
      </p>
    );
  return (
    <p
      className="flex h-40 w-full items-center justify-center bg-muted text-xs text-muted-foreground"
      role="status"
    >
      Loading route image…
    </p>
  );
}

/**
 * Review content shared by the booking form's review step and the approval dialog: route image,
 * places with coordinates, the reward line and the fare. Sections are separated by dividers.
 */
export function BookingReviewDetails({
  image,
  places,
  summary,
  reward,
  children,
}: {
  image: ReturnType<typeof useBookingRouteImage>;
  places: BookingRoutePlaces;
  summary: ReactNode;
  reward?: { amountMwk: number; removeIfNotHonored: boolean; note: string };
  children?: ReactNode;
}) {
  const rows = [
    { key: 'pickup', label: 'Pickup', point: places.pickup },
    ...places.stops.map((point, index) => ({
      key: `stop-${index}`,
      label: `Stop ${index + 1}`,
      point,
    })),
    { key: 'dropoff', label: 'Drop-off', point: places.dropoff },
  ];
  return (
    <div className="divide-y divide-border text-sm max-sm:text-xs">
      <div className="pb-4">
        <BookingRouteImage image={image} />
      </div>
      <div className="space-y-1 py-4">{summary}</div>
      <div className="space-y-2 py-4">
        <p className="text-sm max-sm:text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">Route</p>
        {rows.map(({ key, label, point }) => (
          <DetailItem
            key={key}
            label={label}
            value={
              <>
                {point.label || 'Unnamed place'} (
                <CoordinateLink
                  latitude={point.latitude}
                  longitude={point.longitude}
                />
                )
              </>
            }
          />
        ))}
      </div>
      {reward && (
        <div className="space-y-1 py-4">
          <p className="text-sm max-sm:text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">Special reward</p>
          <p>
            <strong>{formatRewardAmount(reward.amountMwk)}</strong> for the
            lead rider
          </p>
          <p className="text-xs text-muted-foreground">{reward.note}</p>
          <p className="text-xs text-muted-foreground">
            {reward.removeIfNotHonored
              ? 'If the ride is cancelled, the unused part of this reward is removed.'
              : 'If the ride is cancelled, the reward stays with the rider. A super administrator can still remove it later.'}
          </p>
        </div>
      )}
      {children && <div className="space-y-3 pt-4">{children}</div>}
    </div>
  );
}

/** Reward state on a booked ride, with the super-administrator removal action when it applies. */
function BookingRewardResult({
  reward,
  canRevoke,
  revoking,
  reason,
  busy,
  onReasonChange,
  onStartRevoke,
  onCancelRevoke,
  onConfirmRevoke,
}: {
  reward: BookingRewardStatus;
  canRevoke: boolean;
  revoking: boolean;
  reason: string;
  busy: boolean;
  onReasonChange: (reason: string) => void;
  onStartRevoke: () => void;
  onCancelRevoke: () => void;
  onConfirmRevoke: () => void;
}) {
  const reasonInvalid = reason.trim().length < 3;
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <p className="text-sm max-sm:text-xs font-medium text-foreground max-sm:border-b max-sm:border-border max-sm:pb-2">Special reward</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <DetailItem
          label="Amount"
          value={formatRewardAmount(reward.amountMwk)}
        />
        <DetailItem
          label="Status"
          value={<StatusPill status={reward.state} />}
        />
        {reward.appliedToRideMwk != null && reward.appliedToRideMwk > 0 && (
          <DetailItem
            label="Applied to this ride"
            value={formatRewardAmount(reward.appliedToRideMwk)}
          />
        )}
        {reward.revokedMwk != null && reward.revokedMwk > 0 && (
          <DetailItem
            label="Removed"
            value={formatRewardAmount(reward.revokedMwk)}
          />
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {reward.removeIfNotHonored
          ? 'Removed automatically if the ride is cancelled.'
          : 'Stays with the rider if the ride is cancelled.'}
      </p>
      {canRevoke &&
        (revoking ? (
          <div className="space-y-2">
            <TextAreaField
              label="Reason for removing the reward (required)"
              value={reason}
              onChange={onReasonChange}
              rows={3}
              maxLength={500}
              required
              disabled={busy}
              placeholder="Why the unused reward credit is being removed"
            />
            {reasonInvalid && reason.length > 0 && (
              <p
                className="text-xs text-red-700"
                role="alert"
              >
                Give a reason of 3 to 500 characters.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={onCancelRevoke}
              >
                Keep reward
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={busy || reasonInvalid}
                onClick={onConfirmRevoke}
              >
                {busy ? 'Removing reward…' : 'Confirm removal'}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={onStartRevoke}
          >
            Remove special reward
          </button>
        ))}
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
    queryFn: ({ signal }) => searchBookingRiders(term, signal),
    enabled: term.length >= 2,
  });
  const options = (riders.data ?? []).filter(
    (rider) => !corporateOnly || rider.isCorporate,
  );
  return (
    <div className={BOOKING_CARD}>
      <h3 className={BOOKING_CARD_TITLE}>
        {label}
      </h3>
      <div
        {...results.boundaryProps}
        className="space-y-2"
      >
        <TextInputField
          label="Search riders by name or phone"
          value={search}
          onChange={(text) => {
            setSearch(text);
            results.setIsOpen(text.trim().length >= 2);
          }}
          onFocus={() => results.setIsOpen(search.trim().length >= 2)}
        />
        {search.trim().length >= 2 && term === search && (
          <>
            <DataSelector
              label="Matching riders"
              isOpen={
                results.isOpen && !riders.isFetching && options.length > 0
              }
              onOpenChange={results.setIsOpen}
              outsideRef={results.areaRef}
              value={value.userId ?? ''}
              placeholder={riders.isFetching ? 'Searching…' : 'Select a rider'}
              options={options.map((rider) => ({
                value: rider.userId,
                label: `${rider.name} · ${rider.phone}`,
              }))}
              onChange={(id) => {
                const rider = options.find((item) => item.userId === id);
                if (rider)
                  onChange({
                    userId: id,
                    name: rider.name,
                    phone: rider.phone,
                  });
              }}
            />
            {!riders.isFetching && !riders.isError && options.length === 0 && (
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
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm max-sm:text-xs">
          <span>
            {value.name}
            {value.phone && <> · <ContactPhone phone={value.phone} /></>}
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
              onChange={(name) => onChange({ ...value, name })}
              maxLength={100}
            />
            <TextInputField
              label="Phone number"
              type="tel"
              value={value.phone ?? ''}
              onChange={(phone) => onChange({ ...value, phone })}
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
              An SMS opens the ride in Ecoride. A new rider confirms their
              details through a single-use setup link.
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
  const [search, setSearch] = useState(value?.address ?? '');
  const results = useSearchResults();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const selection = useRef(0);
  const term = useDebounced(search);
  const places = useQuery({
    queryKey: ['bookingPlaces', term],
    queryFn: ({ signal }) => searchBookingPlaces(term, signal),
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
        onFocus={() => results.setIsOpen(!value && search.trim().length >= 3)}
        required
      />
      {!value && search.trim().length >= 3 && term === search && (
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
                  setError('Could not load this location. Select it again.');
              })
              .finally(() => {
                if (version === selection.current) setLoading(false);
              });
          }}
        />
      )}
      {showValidation && !value && (
        <p
          className="text-xs text-red-700"
          role="alert"
        >
          Choose the exact {label.toLowerCase()} from the search results.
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
            No locations found. Try a nearby landmark or fuller address.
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
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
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
  const [destination, setDestination] = useState<BookingLocation>();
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
  const [rewardOn, setRewardOn] = useState(false);
  const [rewardAmount, setRewardAmount] = useState('');
  const [rewardRemove, setRewardRemove] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');
  const [error, setError] = useState('');
  const [validating, setValidating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<BookingRequest>();
  // The reviewed quote's pricing, kept apart from the request that is submitted.
  const [quote, setQuote] = useState<BookingQuotePricing>();
  // Places as the quote returned them; the review falls back to the request's own places.
  const [quotedPlaces, setQuotedPlaces] = useState<BookingRoutePlaces>();
  const [result, setResult] = useState<BookingResult>();
  // Once submitted, retain the exact payload/key across ambiguous network failures.
  const [submitted, setSubmitted] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const driverTerm = useDebounced(driverSearch);
  const corporatePayer =
    kind === 'corporate' ? (payer.userId ?? lead.userId) : undefined;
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
      !result && !bookingId && (kind !== 'corporate' || !!corporatePayer),
    refetchInterval: 15000,
  });
  const booking = useQuery({
    queryKey: ['adminBooking', result?.bookingId ?? bookingId],
    queryFn: () => getAdminBooking((result?.bookingId ?? bookingId)!),
    enabled: !!result || !!bookingId,
    refetchInterval: 5000,
  });
  const current = booking.data ?? result;
  // Not offered on corporate bookings. The cap is read only while a reward is being prepared.
  const rewardActive = kind !== 'corporate' && rewardOn;
  const rewardCap = useQuery({
    queryKey: ['systemConfig', BOOKING_REWARD_MAX_CONFIG_KEY],
    queryFn: () => getSystemConfiguration(BOOKING_REWARD_MAX_CONFIG_KEY),
    enabled: rewardActive,
  });
  const rewardError = rewardActive
    ? rewardAmountError(rewardAmount, rewardCapFromConfig(rewardCap.data))
    : '';
  const showRewardError =
    rewardActive &&
    !!rewardError &&
    (validating || rewardAmount.trim() !== '');
  // A rider with an account has the reward credited at booking, and it funds this ride from their wallet.
  const walletForced = rewardActive && !!lead.userId;
  const awaitingApproval = !!review?.preparedReward && !isSuperAdmin;
  const routeImage = useBookingRouteImage(
    ['adminBookingQuoteRouteImage', review?.idempotencyKey],
    (signal) => getBookingQuoteRouteImage(review!, signal),
    !!review && !current,
  );
  const reviewPlaces: BookingRoutePlaces | undefined = (review &&
    quotedPlaces) ?? (review && {
    pickup: {
      label: review.ride.origin.name ?? review.ride.origin.address,
      latitude: review.ride.origin.latitude,
      longitude: review.ride.origin.longitude,
    },
    stops: review.ride.stops.map((stop) => ({
      label: stop.name ?? stop.address,
      latitude: stop.latitude,
      longitude: stop.longitude,
    })),
    dropoff: {
      label: review.ride.destination.name ?? review.ride.destination.address,
      latitude: review.ride.destination.latitude,
      longitude: review.ride.destination.longitude,
    },
  });

  const estimate = async () => {
    setValidating(true);
    if (!origin || !destination || stops.some((stop) => !stop.value)) {
      setError('');
      return;
    }
    if (
      (!lead.userId && !lead.phone?.trim()) ||
      passengers.some(({ value }) => !value.userId && !value.phone?.trim())
    ) {
      setError('');
      return;
    }
    if (
      schedule &&
      (Number.isNaN(Date.parse(schedule)) || Date.parse(schedule) <= Date.now())
    ) {
      setError('');
      return;
    }
    if (rewardActive && rewardError) {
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
        rideType: kind === 'corporate' ? 'ecoride_corporate' : rideType,
        paymentType: kind === 'corporate' ? 'corporate' : payment,
        driverSelectionMode: driver ? 'manual' : 'auto',
        selectedDriverId: driver || undefined,
        scheduledAt: schedule ? new Date(schedule).toISOString() : undefined,
        corporateRidePurpose: purpose || undefined,
        corporateCostCentreCode: costCentre || undefined,
        autoApplyRideHubBalance: applyWallet || walletForced,
      },
      ...(rewardActive
        ? {
            preparedReward: {
              amountMwk: Number(rewardAmount.trim()),
              removeIfNotHonored: rewardRemove,
            },
          }
        : {}),
    };
    setBusy(true);
    setError('');
    try {
      const quote = await estimateAdminBooking(request);
      const pricing = quote.options.find(
        (option) => option.rideType === request.ride.rideType,
      )?.pricing;
      const fare = pricing?.totalFare;
      if (fare === undefined || !Number.isFinite(fare))
        throw new Error('Quote unavailable');
      setQuote(pricing);
      setQuotedPlaces(quote.places ?? undefined);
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
      const status = (failure as { response?: { status?: number } }).response
        ?.status;
      if (status && [400, 403, 404, 409].includes(status)) setSubmitted(false);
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
      queryClient.setQueryData(['adminBooking', current.bookingId], updated);
    } catch (failure) {
      setError(operationError(failure));
    } finally {
      setBusy(false);
    }
  };
  const revoke = async () => {
    if (!current || busy || revokeReason.trim().length < 3) return;
    setBusy(true);
    setError('');
    try {
      const updated = await revokeBookingReward(
        current.bookingId,
        revokeReason.trim(),
      );
      queryClient.setQueryData(['adminBooking', current.bookingId], updated);
      setRevoking(false);
      setRevokeReason('');
      void queryClient.invalidateQueries({
        queryKey: ['adminRidesActivity'],
      });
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
      size="xl"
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
          ].filter((element) => element.offsetParent !== null);
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (
            event.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === dialog.current)
          ) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        tabIndex={-1}
        className="w-full space-y-4 border border-border bg-card p-4 text-card-foreground min-h-full"
      >
        <div className="pb-2 border-b border-border px-4 -mx-4">
          <PageHeader
            title={current || bookingId
              ? 'Booking details'
              : review
                ? 'Review booking'
                : 'Book a ride'}
            subtitle="One ride with a lead rider. Drivers receive an offer and confirm availability."
          />
          {/* <h2
            id="book-ride-title"
            className="text-base font-medium"
          >
            {current || bookingId
              ? 'Booking details'
              : review
                ? 'Review booking'
                : 'Book a ride'}
          </h2>
          <p className="mt-1 text-sm max-sm:text-xs text-muted-foreground">
            One ride with a lead rider. Drivers receive an offer and confirm
            availability.
          </p> */}
        </div>
        {current ? (
          current.status === 'pending_approval' ||
          current.status === 'rejected' ? (
            <>
              <p
                className="text-sm max-sm:text-xs"
                role="status"
              >
                {current.status === 'rejected'
                  ? 'Booking rejected'
                  : 'Booking sent for approval'}{' '}
                · <StatusPill status={current.status} />
              </p>
              <p className="text-sm max-sm:text-xs text-muted-foreground">
                {current.status === 'rejected'
                  ? 'A super administrator rejected this booking. No ride was created and no SMS was sent.'
                  : 'This booking is pending a super administrator’s approval. No ride is created and no SMS is sent until it is approved.'}
              </p>
              {current.preparedReward && (
                <DetailItem
                  label="Special reward"
                  value={formatRewardAmount(current.preparedReward.amountMwk)}
                />
              )}
              <p className="text-xs text-muted-foreground">
                Booking reference: {current.bookingId}
              </p>
              {booking.isError && (
                <p className="text-xs text-muted-foreground">
                  Updates are delayed. Last received booking details are shown.
                </p>
              )}
            </>
          ) : (
            <>
              <p
                className="text-sm max-sm:text-xs"
                role="status"
              >
                Ride booked · <StatusPill status={current.status} />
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
              {current.preparedReward && (
                <BookingRewardResult
                  reward={current.preparedReward}
                  canRevoke={
                    isSuperAdmin &&
                    current.status === 'cancelled' &&
                    current.preparedReward.state === 'credited'
                  }
                  revoking={revoking}
                  reason={revokeReason}
                  busy={busy}
                  onReasonChange={setRevokeReason}
                  onStartRevoke={() => setRevoking(true)}
                  onCancelRevoke={() => {
                    setRevoking(false);
                    setRevokeReason('');
                  }}
                  onConfirmRevoke={() => void revoke()}
                />
              )}
              <p className="text-xs text-muted-foreground">
                Ride reference: {current.rideId}
              </p>
              {current.paymentType === 'mobile_money' && (
                <p className="text-sm max-sm:text-xs text-muted-foreground">
                  The lead rider completes the existing mobile money payment flow
                  in the app.
                </p>
              )}
              {current.invitations.map((invitation) => (
                <div
                  key={invitation.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 p-4 max-sm:!rounded-none max-sm:border-x-0 max-sm:bg-transparent max-sm:px-0"
                >
                  <div className="space-y-1 text-sm max-sm:text-xs">
                    <p>
                      {invitation.name}
                      {invitation.isLead ? ' · Lead rider' : ''} ·{' '}
                      {invitation.maskedPhone}
                    </p>
                    <StatusPill status={invitation.deliveryStatus} />
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={
                      busy ||
                      ['completed', 'cancelled'].includes(current.status) ||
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
                  Updates are delayed. Last received booking details are shown.
                </p>
              )}
            </>
          )
        ) : bookingId ? (
          <p role="status">
            {booking.isError
              ? 'Could not load this booking.'
              : 'Loading booking…'}
          </p>
        ) : review && reviewPlaces ? (
          <BookingReviewDetails
            image={routeImage}
            places={reviewPlaces}
            summary={
              <>
                <p>
                  {review.kind} · {review.passengers.length + 1} passenger(s) ·
                  Lead: {review.leadPassenger.name || <ContactPhone phone={review.leadPassenger.phone} />}
                </p>
                <p>
                  Pickup time:{' '}
                  {review.ride.scheduledAt
                    ? formatDate(review.ride.scheduledAt)
                    : 'Now'}
                </p>
              </>
            }
            reward={
              review.preparedReward
                ? {
                    amountMwk: review.preparedReward.amountMwk,
                    removeIfNotHonored: review.preparedReward.removeIfNotHonored,
                    note: review.leadPassenger.userId
                      ? review.ride.paymentType === 'cash'
                        ? 'Credited to the lead rider now and applied to this ride. The estimated fare below is before the reward.'
                        : 'Credited to the lead rider’s wallet now. It is applied only to cash rides, so it stays in the wallet for later rides.'
                      : 'Credited to the lead rider’s wallet when they open the booking link and confirm the booking, then applied to this ride’s fare. The estimated fare below is before the reward.',
                  }
                : undefined
            }
          >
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
              {kind === 'corporate' ? (payer.name ?? lead.name) : lead.name}.{' '}
              {driver
                ? 'Selected driver receives the first offer; matching can fall back to another eligible driver.'
                : 'Ecoride finds an eligible driver.'}
            </p>
            {awaitingApproval && (
              <p
                className="text-xs text-foreground"
                role="status"
              >
                A super administrator must approve this booking before the ride
                is created. No SMS is sent until then.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Every passenger receives an SMS link. New accounts require the
              recipient to confirm setup. Additional trip charges follow the
              existing fare rules.
            </p>
          </BookingReviewDetails>
        ) : (
          <fieldset
            disabled={busy}
            className="grid grid-cols-1 gap-4 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0 max-sm:[&>*+*]:pt-4"
          >
            <div className="space-y-4 py-4 -my-4">
              <DataSelector
                label="Booking type"
                value={kind}
                disabled={corporateOnly}
                options={['individual', 'group', 'corporate'].map((value) => ({
                  value,
                  label: value[0].toUpperCase() + value.slice(1),
                }))}
                onChange={(value) => {
                  setKind(value as BookingRequest['kind']);
                  if (value === 'individual') setPassengers([]);
                  setDriver('');
                }}
              />
              <PassengerField
                showValidation={validating}
                label="Rider details"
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
                          item.key === passenger.key ? { ...item, value } : item,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setPassengers((items) =>
                        items.filter((item) => item.key !== passenger.key),
                      );
                      setDriver('');
                    }}
                  >
                    Remove passenger {i + 2}
                  </button>
                </div>
              ))}
              {kind !== 'individual' && passengers.length < 9 && (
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
            </div>
            <div className={BOOKING_COLUMN}>
              <div className={BOOKING_CARD}>
                <h3 className={BOOKING_CARD_TITLE}>
                  Location
                </h3>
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
                            item.key === stop.key ? { ...item, value } : item,
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() =>
                        setStops((items) =>
                          items.filter((item) => item.key !== stop.key),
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
                      setStops((items) => [...items, { key: createClientUuid() }])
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
              </div>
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
            </div>
            <div className={BOOKING_COLUMN}>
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
              <DataSelector
                label="Payment method"
                value={kind === 'corporate' ? 'corporate' : payment}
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
              {kind !== 'corporate' && (
                <div className="space-y-3 border-t border-border pt-4">
                  <CheckboxField
                    label="Prepare special reward"
                    checked={rewardOn}
                    onChange={setRewardOn}
                  />
                  {rewardOn && (
                    <>
                      <TextInputField
                        label="Reward amount (MWK)"
                        value={rewardAmount}
                        onChange={setRewardAmount}
                        inputMode="decimal"
                        placeholder="e.g. 5000"
                        maxLength={12}
                        required
                      />
                      {showRewardError && (
                        <p
                          className="text-xs text-red-700"
                          role="alert"
                        >
                          {rewardError}
                        </p>
                      )}
                      <CheckboxField
                        label="Remove special reward if not honored"
                        checked={rewardRemove}
                        onChange={setRewardRemove}
                      />
                      <p className="text-xs text-muted-foreground">
                        {rewardRemove
                          ? 'If the ride is cancelled, the unused part of the reward is taken back.'
                          : 'The reward stays with the rider if the ride is cancelled. A super administrator can still remove it later.'}
                      </p>
                      {!lead.userId && (
                        <p className="text-xs text-muted-foreground">
                          If this phone number has no Ecoride account, the
                          reward is credited when the rider opens the booking
                          link and confirms their details.
                        </p>
                      )}
                      {!isSuperAdmin && (
                        <p className="text-xs text-muted-foreground">
                          A super administrator approves bookings with a reward
                          before the ride is created.
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
              <div
                {...driverResults.boundaryProps}
                className={BOOKING_CARD}
              >
                <h3 className={BOOKING_CARD_TITLE}>
                  Driver selection
                </h3>
                <TextInputField
                  label="Search available drivers (optional)"
                  value={driverSearch}
                  onChange={(text) => {
                    setDriverSearch(text);
                    driverResults.setIsOpen(text.trim().length > 0);
                  }}
                  onFocus={() =>
                    driverResults.setIsOpen(driverSearch.trim().length > 0)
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
                  disabled={drivers.isFetching || driverTerm !== driverSearch}
                  placeholder={
                    drivers.isFetching ? 'Searching drivers…' : undefined
                  }
                  options={[
                    {
                      value: '',
                      label: 'Find a driver automatically',
                    },
                    ...(!drivers.isError && driverTerm === driverSearch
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
                      No matching available drivers. Automatic matching remains
                      available.
                    </p>
                  )}
                {drivers.isError && (
                  <p className="text-xs text-muted-foreground">
                    Driver search is temporarily unavailable. Automatic matching
                    remains available.
                  </p>
                )}
              </div>
              {kind !== 'corporate' && payment === 'mobile_money' && (
                <p className="text-xs text-muted-foreground">
                  The lead rider selects their mobile money provider and completes
                  payment in the app.
                </p>
              )}
              {kind !== 'corporate' && lead.userId && (
                <>
                  <CheckboxField
                    label="Apply the lead rider’s available RideHub balance"
                    checked={applyWallet || walletForced}
                    disabled={walletForced}
                    onChange={setApplyWallet}
                  />
                  {walletForced && (
                    <p className="text-xs text-muted-foreground">
                      {payment === 'cash'
                        ? 'The special reward is applied to this ride.'
                        : 'The special reward is credited to the rider’s wallet. It is applied only to cash rides.'}
                    </p>
                  )}
                </>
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
            </div>
          </fieldset>
        )}
        {error && (
          <p
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 max-sm:!rounded-none max-sm:bg-transparent max-sm:px-0 max-sm:text-xs"
            role="alert"
          >
            {error}
          </p>
        )}
        <div className={`${PANEL_BOTTOM_STYLE} max-sm:flex-wrap`}>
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
                setQuotedPlaces(undefined);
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
              onClick={() => void (review ? submit() : estimate())}
            >
              {busy
                ? 'Please wait…'
                : review
                  ? submitted
                    ? 'Retry booking safely'
                    : awaitingApproval
                      ? 'Send for approval'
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
