import type {
  AdminDriverActiveRide,
  AdminDriverCoordinate,
  AdminDriverLocationUpdated,
  AdminDriverMapLocation,
  AdminDriverMapLocationsResponse,
  AdminDriverOperationalState,
  AdminDriverTrackingLocation,
  AdminDriverTrackingSnapshot,
  AdminDriverTrackingSource,
  AdminDriverTrackingStateChanged,
  AdminTrackedDriver,
} from '../types';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OPERATIONAL_STATES = new Set<AdminDriverOperationalState>([
  'available',
  'engaged',
  'busy',
  'offline',
  'unknown',
]);
const SNAPSHOT_SOURCES = new Set<AdminDriverTrackingSource>([
  'ride_signalr',
  'driver_rest',
  'ride_snapshot',
  'driver_persisted',
]);
const EVENT_SOURCES = new Set<AdminDriverLocationUpdated['source']>([
  'ride_signalr',
  'driver_rest',
]);

function toRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function read(
  record: Record<string, unknown>,
  camelCase: string,
  pascalCase: string,
): unknown {
  return record[camelCase] ?? record[pascalCase];
}

function toString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function toNullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : toString(value);
}

function toFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toNullableFiniteNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : toFiniteNumber(value);
}

function toNullableInteger(value: unknown): number | null {
  const number = toNullableFiniteNumber(value);
  return number === null || !Number.isInteger(number) ? null : number;
}

function isValidTimestamp(value: string | null): value is string {
  return value !== null && Number.isFinite(Date.parse(value));
}

function parseOperationalState(value: unknown): AdminDriverOperationalState {
  const state = toString(value)?.toLowerCase() as
    AdminDriverOperationalState | undefined;
  return state && OPERATIONAL_STATES.has(state) ? state : 'unknown';
}

function parseTrackingSource(value: unknown): AdminDriverTrackingSource | null {
  const source = toString(value)?.toLowerCase() as
    AdminDriverTrackingSource | undefined;
  return source && SNAPSHOT_SOURCES.has(source) ? source : null;
}

function parseCoordinate(value: unknown): AdminDriverCoordinate | null {
  const record = toRecord(value);
  if (!record) return null;

  const latitude = toFiniteNumber(read(record, 'latitude', 'Latitude'));
  const longitude = toFiniteNumber(read(record, 'longitude', 'Longitude'));
  const heading = toNullableFiniteNumber(read(record, 'heading', 'Heading'));
  const speed = toNullableFiniteNumber(read(record, 'speed', 'Speed'));

  if (
    latitude === null ||
    longitude === null ||
    !isValidCoordinate(latitude, longitude) ||
    (heading !== null && (heading < 0 || heading > 360)) ||
    (speed !== null && speed < 0)
  ) {
    return null;
  }

  return { latitude, longitude, heading, speed };
}

function parseTrackedDriver(value: unknown): AdminTrackedDriver | null {
  const record = toRecord(value);
  if (!record) return null;

  const driverId = toString(read(record, 'driverId', 'DriverId'));
  const displayName = toString(read(record, 'displayName', 'DisplayName'));
  const status = toString(read(record, 'status', 'Status'));
  if (!driverId || !isValidUuid(driverId) || !displayName || !status)
    return null;

  return {
    driverId,
    displayName,
    status,
    operationalState: parseOperationalState(
      read(record, 'operationalState', 'OperationalState'),
    ),
  };
}

function parseActiveRide(value: unknown): AdminDriverActiveRide | null {
  const record = toRecord(value);
  if (!record) return null;

  const rideId = toString(read(record, 'rideId', 'RideId'));
  const status = toString(read(record, 'status', 'Status'));
  const rideType = toString(read(record, 'rideType', 'RideType'));
  const pickup = parseCoordinate(read(record, 'pickup', 'Pickup'));
  const destination = parseCoordinate(
    read(record, 'destination', 'Destination'),
  );
  if (
    !rideId ||
    !isValidUuid(rideId) ||
    !status ||
    !rideType ||
    !pickup ||
    !destination
  )
    return null;

  return {
    rideId,
    status,
    rideType,
    routePhase: toNullableString(read(record, 'routePhase', 'RoutePhase')),
    pickup,
    destination,
    pickupLabel:
      toString(read(record, 'pickupLabel', 'PickupLabel')) ?? 'Pickup',
    destinationLabel:
      toString(read(record, 'destinationLabel', 'DestinationLabel')) ??
      'Destination',
    routePolyline: toNullableString(
      read(record, 'routePolyline', 'RoutePolyline'),
    ),
    routeSource: parseRouteSource(read(record, 'routeSource', 'RouteSource')),
    routeUpdatedAt: toNullableString(
      read(record, 'routeUpdatedAt', 'RouteUpdatedAt'),
    ),
    etaSource: parseRouteSource(read(record, 'etaSource', 'EtaSource')),
    etaSeconds: toNullableInteger(read(record, 'etaSeconds', 'EtaSeconds')),
    distanceMeters: toNullableInteger(
      read(record, 'distanceMeters', 'DistanceMeters'),
    ),
  };
}

function parseMapDriver(value: unknown): AdminDriverMapLocation | null {
  const record = toRecord(value);
  if (!record) return null;

  const driverId = toString(read(record, 'driverId', 'DriverId'));
  const displayName = toString(read(record, 'displayName', 'DisplayName'));
  const status = toString(read(record, 'status', 'Status'));
  const location = parseCoordinate(read(record, 'location', 'Location'));
  const activeRideId = toNullableString(
    read(record, 'activeRideId', 'ActiveRideId'),
  );
  const locationUpdatedAtUtc = toNullableString(
    read(record, 'locationUpdatedAtUtc', 'LocationUpdatedAtUtc'),
  );

  if (
    !driverId ||
    !isValidUuid(driverId) ||
    !displayName ||
    !status ||
    !location ||
    (activeRideId !== null && !isValidUuid(activeRideId)) ||
    (locationUpdatedAtUtc !== null && !isValidTimestamp(locationUpdatedAtUtc))
  ) {
    return null;
  }

  return {
    driverId,
    displayName,
    status,
    operationalState: parseOperationalState(
      read(record, 'operationalState', 'OperationalState'),
    ),
    activeRideId,
    rideStatus: toNullableString(read(record, 'rideStatus', 'RideStatus')),
    location,
    locationUpdatedAtUtc,
  };
}

export function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function isValidCoordinate(
  latitude: number,
  longitude: number,
): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function parseAdminDriverMapLocationsResponse(
  value: unknown,
): AdminDriverMapLocationsResponse {
  const record = toRecord(value);
  const generatedAtUtc = record
    ? toString(read(record, 'generatedAtUtc', 'GeneratedAtUtc'))
    : null;
  const rawDrivers = record ? read(record, 'drivers', 'Drivers') : null;
  if (
    !record ||
    !isValidTimestamp(generatedAtUtc) ||
    !Array.isArray(rawDrivers)
  ) {
    throw new Error('The driver map response was invalid.');
  }

  const drivers = rawDrivers
    .map(parseMapDriver)
    .filter((driver): driver is AdminDriverMapLocation => driver !== null);
  const total = toFiniteNumber(read(record, 'total', 'Total'));
  const limit = toFiniteNumber(read(record, 'limit', 'Limit'));
  const truncated = read(record, 'truncated', 'Truncated');
  if (
    total === null ||
    limit === null ||
    !Number.isInteger(total) ||
    !Number.isInteger(limit) ||
    total < 0 ||
    limit < 1 ||
    typeof truncated !== 'boolean'
  ) {
    throw new Error('The driver map response metadata was invalid.');
  }

  return {
    generatedAtUtc,
    total,
    limit,
    truncated,
    drivers,
  };
}

export function parseAdminDriverTrackingSnapshot(
  value: unknown,
): AdminDriverTrackingSnapshot {
  const record = toRecord(value);
  const generatedAtUtc = record
    ? toString(read(record, 'generatedAtUtc', 'GeneratedAtUtc'))
    : null;
  const driver = record
    ? parseTrackedDriver(read(record, 'driver', 'Driver'))
    : null;
  if (!record || !isValidTimestamp(generatedAtUtc) || !driver) {
    throw new Error('The driver tracking response was invalid.');
  }

  const rawLocation = read(record, 'location', 'Location');
  const locationRecord = toRecord(rawLocation);
  let location: AdminDriverTrackingSnapshot['location'] = null;
  if (rawLocation !== null && rawLocation !== undefined) {
    const coordinate = parseCoordinate(rawLocation);
    const timestamp = locationRecord
      ? toNullableString(read(locationRecord, 'timestamp', 'Timestamp'))
      : null;
    const source = locationRecord
      ? parseTrackingSource(read(locationRecord, 'source', 'Source'))
      : null;
    if (
      !coordinate ||
      !source ||
      (timestamp !== null && !isValidTimestamp(timestamp))
    ) {
      throw new Error('The driver tracking location was invalid.');
    }
    const isRecordedSample =
      locationRecord &&
      read(locationRecord, 'isRecordedSample', 'IsRecordedSample') === true;
    location = {
      ...coordinate,
      timestamp,
      source,
      isRecordedSample: !!isRecordedSample,
    };
  }

  const rawActiveRide = read(record, 'activeRide', 'ActiveRide');
  const activeRide =
    rawActiveRide === null || rawActiveRide === undefined
      ? null
      : parseActiveRide(rawActiveRide);
  if (rawActiveRide !== null && rawActiveRide !== undefined && !activeRide) {
    throw new Error('The active ride tracking response was invalid.');
  }

  return { generatedAtUtc, driver, location, activeRide };
}

export function parseAdminDriverLocationUpdated(
  value: unknown,
): AdminDriverLocationUpdated | null {
  const record = toRecord(value);
  if (!record) return null;

  const driverId = toString(read(record, 'driverId', 'DriverId'));
  const rideId = toNullableString(read(record, 'rideId', 'RideId'));
  const driverStatus = toString(read(record, 'driverStatus', 'DriverStatus'));
  const location = parseCoordinate(read(record, 'location', 'Location'));
  const timestamp = toString(read(record, 'timestamp', 'Timestamp'));
  const source = toString(read(record, 'source', 'Source'))?.toLowerCase() as
    AdminDriverLocationUpdated['source'] | undefined;

  if (
    !driverId ||
    !isValidUuid(driverId) ||
    (rideId !== null && !isValidUuid(rideId)) ||
    !driverStatus ||
    !location ||
    !isValidTimestamp(timestamp) ||
    !source ||
    !EVENT_SOURCES.has(source)
  ) {
    return null;
  }

  return {
    driverId,
    rideId,
    driverStatus,
    rideStatus: toNullableString(read(record, 'rideStatus', 'RideStatus')),
    operationalState: parseOperationalState(
      read(record, 'operationalState', 'OperationalState'),
    ),
    location,
    routePolyline: toNullableString(
      read(record, 'routePolyline', 'RoutePolyline'),
    ),
    routePhase: toNullableString(read(record, 'routePhase', 'RoutePhase')),
    etaSeconds: toNullableInteger(read(record, 'etaSeconds', 'EtaSeconds')),
    distanceMeters: toNullableInteger(
      read(record, 'distanceMeters', 'DistanceMeters'),
    ),
    source,
    timestamp,
  };
}

export function parseAdminDriverTrackingStateChanged(
  value: unknown,
): AdminDriverTrackingStateChanged | null {
  const record = toRecord(value);
  if (!record) return null;

  const driverId = toString(read(record, 'driverId', 'DriverId'));
  const activeRideId = toNullableString(
    read(record, 'activeRideId', 'ActiveRideId'),
  );
  const driverStatus = toString(read(record, 'driverStatus', 'DriverStatus'));
  const rideStatus = toString(read(record, 'rideStatus', 'RideStatus'));
  const timestamp = toString(read(record, 'timestamp', 'Timestamp'));
  if (
    !driverId ||
    !isValidUuid(driverId) ||
    (activeRideId !== null && !isValidUuid(activeRideId)) ||
    !driverStatus ||
    !rideStatus ||
    !isValidTimestamp(timestamp)
  ) {
    return null;
  }

  return {
    driverId,
    activeRideId,
    driverStatus,
    rideStatus,
    timestamp,
  };
}

export function decodeGooglePolyline(
  encoded: string | null | undefined,
): Array<[number, number]> {
  if (!encoded) return [];

  const points: Array<[number, number]> = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;

  const decodeValue = (): number | null => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      if (index >= encoded.length || shift > 30) return null;
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) return null;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    return result & 1 ? ~(result >> 1) : result >> 1;
  };

  while (index < encoded.length) {
    const latitudeDelta = decodeValue();
    const longitudeDelta = decodeValue();
    if (latitudeDelta === null || longitudeDelta === null) return [];

    latitude += latitudeDelta;
    longitude += longitudeDelta;
    const point: [number, number] = [latitude / 100_000, longitude / 100_000];
    if (!isValidCoordinate(point[0], point[1])) return [];
    points.push(point);
  }

  return points;
}

const LOCATION_FRESH_MS = 60_000;

export function validTrackingTime(
  timestamp: string | null | undefined,
  now: number,
): number | null {
  const time = Date.parse(timestamp ?? '');
  return Number.isFinite(time) && time <= now + 5_000 ? time : null;
}

export function trackingFixState(
  location: AdminDriverTrackingLocation | null,
  now: number,
): 'missing' | 'unknown' | 'stale' | 'recorded' | 'recent' {
  if (!location) return 'missing';
  const timestamp = validTrackingTime(location.timestamp, now);
  if (timestamp === null) return 'unknown';
  if (now - timestamp >= LOCATION_FRESH_MS) return 'stale';
  return location.isRecordedSample ? 'recorded' : 'recent';
}

export function trackingSourceLabel(
  location: AdminDriverTrackingLocation,
): string {
  if (location.isRecordedSample) return 'Recorded ride sample';
  return {
    ride_signalr: 'Ride stream',
    driver_rest: 'Driver update',
    ride_snapshot: 'Ride snapshot',
    driver_persisted: 'Saved driver location',
  }[location.source];
}

// State notifications can precede the first GPS fix. A failed request or
// a response generated before the transition cannot settle that notification.
export function trackingTransitionPending(
  snapshot: AdminDriverTrackingSnapshot | undefined,
  transition: Pick<
    AdminDriverTrackingStateChanged,
    'driverId' | 'activeRideId' | 'timestamp'
  >,
  now: number,
): boolean {
  const changed = validTrackingTime(transition.timestamp, now);
  if (changed === null) return false;
  if (!snapshot || snapshot.driver.driverId !== transition.driverId)
    return true;
  if ((snapshot.activeRide?.rideId ?? null) === transition.activeRideId)
    return false;
  const generated = validTrackingTime(snapshot.generatedAtUtc, now);
  return generated === null || generated < changed;
}

export function trackingRecoveryInterval(
  snapshot: AdminDriverTrackingSnapshot | undefined,
  now: number,
  awaitingAssignment = false,
): number | false {
  if (awaitingAssignment) return 30_000;
  if (!snapshot?.activeRide) return false;
  const state = trackingFixState(snapshot.location, now);
  if (state !== 'recent') return 30_000;
  const age = now - Date.parse(snapshot.location?.timestamp ?? '');
  return Math.max(30_000, LOCATION_FRESH_MS - age);
}

// A response owns lifecycle/route state. Keep only the newer fix within the
// same driver and ride, including an event received while the request ran.
export function reconcileTrackingSnapshot(
  current: AdminDriverTrackingSnapshot | undefined,
  incoming: AdminDriverTrackingSnapshot,
  now = Date.now(),
): AdminDriverTrackingSnapshot {
  if (
    !current ||
    current.driver.driverId !== incoming.driver.driverId ||
    current.activeRide?.rideId !== incoming.activeRide?.rideId
  )
    return incoming;
  const priorTime = validTrackingTime(current.location?.timestamp, now);
  const nextTime = validTrackingTime(incoming.location?.timestamp, now);
  const priorState = validTrackingTime(current.generatedAtUtc, now);
  const nextState = validTrackingTime(incoming.generatedAtUtc, now);
  if (priorState !== null && nextState !== null && priorState > nextState) {
    if (nextTime !== null && (priorTime === null || nextTime > priorTime))
      return { ...current, location: incoming.location };
    return current;
  }
  if (priorTime === null || (nextTime !== null && nextTime >= priorTime))
    return incoming;
  return { ...incoming, location: current.location };
}

export function mergeAdminDriverTrackingEvent(
  snapshot: AdminDriverTrackingSnapshot | undefined,
  event: AdminDriverLocationUpdated | null,
  now = Date.now(),
): AdminDriverTrackingSnapshot | undefined {
  if (!snapshot || !event || snapshot.driver.driverId !== event.driverId)
    return snapshot;
  if ((snapshot.activeRide?.rideId ?? null) !== event.rideId) return snapshot;
  const eventTime = validTrackingTime(event.timestamp, now);
  const snapshotTime = validTrackingTime(snapshot.location?.timestamp, now);
  if (
    eventTime === null ||
    (snapshotTime !== null && snapshotTime >= eventTime)
  )
    return snapshot;

  const location = {
    ...event.location,
    timestamp: event.timestamp,
    source: event.source,
  };
  // A buffered event may advance the fix without advancing the ride phase.
  const generatedTime = validTrackingTime(snapshot.generatedAtUtc, now);
  if (generatedTime !== null && eventTime <= generatedTime)
    return { ...snapshot, location };

  const phaseFromStatus =
    event.rideStatus === 'in_progress'
      ? 'dropoff'
      : [
            'accepted',
            'awaiting_rider_payment',
            'driver_arriving',
            'driver_en_route',
            'driver_arrived',
          ].includes(event.rideStatus ?? '')
        ? 'pickup'
        : null;
  const nextPhase =
    event.routePhase ??
    phaseFromStatus ??
    snapshot.activeRide?.routePhase ??
    null;
  const phaseChanged = nextPhase !== snapshot.activeRide?.routePhase;
  const activeRide =
    event.rideId && snapshot.activeRide?.rideId === event.rideId
      ? {
          ...snapshot.activeRide,
          status: event.rideStatus ?? snapshot.activeRide.status,
          routePhase: nextPhase,
          routeSource: event.routePolyline
            ? ('live' as const)
            : phaseChanged
              ? null
              : snapshot.activeRide.routeSource,
          routeUpdatedAt: event.routePolyline
            ? event.timestamp
            : phaseChanged
              ? null
              : snapshot.activeRide.routeUpdatedAt,
          etaSource:
            event.etaSeconds !== null
              ? ('live' as const)
              : phaseChanged
                ? null
                : snapshot.activeRide.etaSource,
          routePolyline:
            event.routePolyline ??
            (phaseChanged ? null : snapshot.activeRide.routePolyline),
          etaSeconds:
            event.etaSeconds ??
            (phaseChanged ? null : snapshot.activeRide.etaSeconds),
          distanceMeters:
            event.distanceMeters ??
            (phaseChanged ? null : snapshot.activeRide.distanceMeters),
        }
      : null;

  return {
    ...snapshot,
    generatedAtUtc: event.timestamp,
    driver: {
      ...snapshot.driver,
      status: event.driverStatus,
      operationalState: event.operationalState,
    },
    location,
    activeRide,
  };
}

function parseRouteSource(value: unknown): 'live' | 'booked' | null {
  return value === 'live' || value === 'booked' ? value : null;
}

export function formatLocationAge(
  timestamp: string | null | undefined,
  now: number,
): string {
  if (!timestamp) return 'Timestamp unavailable';
  const ageSeconds = Math.max(
    0,
    Math.floor((now - Date.parse(timestamp)) / 1_000),
  );
  if (!Number.isFinite(ageSeconds)) return 'Timestamp unavailable';
  if (ageSeconds < 60) return `${ageSeconds}s ago`;
  const ageMinutes = Math.floor(ageSeconds / 60);
  if (ageMinutes < 60) return `${ageMinutes}m ago`;
  return `${Math.floor(ageMinutes / 60)}h ${ageMinutes % 60}m ago`;
}
