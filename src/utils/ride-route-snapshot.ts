import type {
  AdminLiveRide,
  AdminRideDriverAssignment,
  AdminRideDriverRouteSegment,
  AdminRideRouteSnapshot,
  AdminRideStop,
  AdminRouteBounds,
  AdminRoutePointOfInterest,
  AdminRouteStopPointOfInterest,
  AdminRouteTrailSample,
} from '../api';
import type { CorporateRideHistoryItem } from '../types';
import { decodeGooglePolyline, isValidCoordinate } from './admin-driver-tracking';
import { normalizeDriverAssignments } from './multi-driver-ride-details';

export const PHASE_ROUTE_COLORS = {
  approach: '#16a34a',
  inProgress: '#dc2626',
} as const;

export type LatLngTuple = [number, number];
export type LatLngBoundsTuple = [LatLngTuple, LatLngTuple];

const MIN_BOUNDS_HALF_SPAN = 0.004;
const BOUNDS_PADDING_RATIO = 0.15;

export function toValidLatLng(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): LatLngTuple | null {
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !isValidCoordinate(latitude, longitude)
  ) {
    return null;
  }
  return [latitude, longitude];
}

export function decodePhasePoints(
  encodedPolyline: string | null | undefined,
  samples?: readonly AdminRouteTrailSample[] | null,
): LatLngTuple[] {
  const decoded = decodeGooglePolyline(encodedPolyline);
  if (decoded.length > 0) {
    return decoded;
  }

  if (!samples?.length) {
    return [];
  }

  const points: LatLngTuple[] = [];
  for (const sample of samples) {
    const point = toValidLatLng(sample.latitude, sample.longitude);
    if (point) {
      points.push(point);
    }
  }
  return points;
}

export function computeRouteBounds(
  points: readonly LatLngTuple[],
  paddingRatio = BOUNDS_PADDING_RATIO,
  minHalfSpan = MIN_BOUNDS_HALF_SPAN,
): LatLngBoundsTuple | null {
  if (points.length === 0) {
    return null;
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const [lat, lng] of points) {
    if (!isValidCoordinate(lat, lng)) continue;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  if (!Number.isFinite(minLat)) {
    return null;
  }

  const latPad = Math.max((maxLat - minLat) * paddingRatio, minHalfSpan);
  const lngPad = Math.max((maxLng - minLng) * paddingRatio, minHalfSpan);

  return [
    [Math.max(-85, minLat - latPad), Math.max(-180, minLng - lngPad)],
    [Math.min(85, maxLat + latPad), Math.min(180, maxLng + lngPad)],
  ];
}

function toBoundsTuple(
  bounds: AdminRouteBounds | null | undefined,
): LatLngBoundsTuple | null {
  if (!bounds) return null;
  const sw = toValidLatLng(bounds.southWest?.latitude, bounds.southWest?.longitude);
  const ne = toValidLatLng(bounds.northEast?.latitude, bounds.northEast?.longitude);
  if (!sw || !ne) return null;
  return [
    [Math.min(sw[0], ne[0]), Math.min(sw[1], ne[1])],
    [Math.max(sw[0], ne[0]), Math.max(sw[1], ne[1])],
  ];
}

function collectPoiPoints(
  pois: AdminRideRouteSnapshot['pointsOfInterest'],
): LatLngTuple[] {
  const candidates = [
    pois.accepted,
    pois.pickup,
    pois.destination,
    pois.actualDropoff,
    pois.cancelled,
  ];
  const points: LatLngTuple[] = [];
  for (const poi of candidates) {
    const coords = poi ? toValidLatLng(poi.latitude, poi.longitude) : null;
    if (coords) points.push(coords);
  }
  if (Array.isArray(pois.stops)) {
    for (const stop of pois.stops) {
      const coords = stop ? toValidLatLng(stop.latitude, stop.longitude) : null;
      if (coords) points.push(coords);
    }
  }
  return points;
}

export function normalizeRouteDriverSegments(
  snapshot: Pick<AdminRideRouteSnapshot, 'driverSegments'> | null | undefined,
): AdminRideDriverRouteSegment[] {
  const raw = snapshot?.driverSegments;
  if (!Array.isArray(raw) || raw.length === 0) return [];

  return raw
    .map((segment, index) => ({ segment, index }))
    .sort((a, b) => {
      const seqDiff =
        (a.segment.sequence ?? a.index + 1) -
        (b.segment.sequence ?? b.index + 1);
      if (seqDiff !== 0) return seqDiff;
      const aTime = a.segment.acceptedAt
        ? Date.parse(a.segment.acceptedAt)
        : Number.NaN;
      const bTime = b.segment.acceptedAt
        ? Date.parse(b.segment.acceptedAt)
        : Number.NaN;
      if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
        return aTime - bTime;
      }
      return a.index - b.index;
    })
    .map(({ segment }) => segment);
}

function collectSegmentPoints(segment: AdminRideDriverRouteSegment): LatLngTuple[] {
  return [
    ...(segment.pointsOfInterest
      ? collectPoiPoints(segment.pointsOfInterest)
      : []),
    ...decodePhasePoints(segment.approachPolyline, segment.approachPoints),
    ...decodePhasePoints(segment.inProgressPolyline, segment.inProgressPoints),
  ];
}

export function resolveSegmentRouteBounds(
  segment: AdminRideDriverRouteSegment,
  sharedPois?: AdminRideRouteSnapshot['pointsOfInterest'],
): LatLngBoundsTuple | null {
  const points: LatLngTuple[] = [
    ...collectSegmentPoints(segment),
    ...(sharedPois ? collectPoiPoints(sharedPois) : []),
  ];
  return computeRouteBounds(points, BOUNDS_PADDING_RATIO, MIN_BOUNDS_HALF_SPAN);
}

export function resolveSharedRidePoi(
  snapshot: AdminRideRouteSnapshot,
  kind: 'pickup' | 'destination' | 'actualDropoff',
): AdminRoutePointOfInterest | null {
  const top = snapshot.pointsOfInterest?.[kind];
  if (top) return top;
  for (const segment of normalizeRouteDriverSegments(snapshot)) {
    const candidate = segment.pointsOfInterest?.[kind];
    if (candidate) return candidate;
  }
  return null;
}

export function resolveSharedRideStops(
  snapshot: AdminRideRouteSnapshot,
): AdminRouteStopPointOfInterest[] {
  const topStops = snapshot.pointsOfInterest?.stops;
  const rawStops =
    Array.isArray(topStops) && topStops.length > 0
      ? topStops
      : normalizeRouteDriverSegments(snapshot).find(
          (segment) =>
            Array.isArray(segment.pointsOfInterest?.stops) &&
            segment.pointsOfInterest.stops.length > 0,
        )?.pointsOfInterest?.stops;

  if (!Array.isArray(rawStops) || rawStops.length === 0) {
    return [];
  }

  return rawStops
    .map((stop, index) => ({ stop, index }))
    .filter(
      ({ stop }) =>
        stop != null && toValidLatLng(stop.latitude, stop.longitude) !== null,
    )
    .sort((a, b) => {
      const aOrder =
        typeof a.stop.order === 'number' && Number.isFinite(a.stop.order)
          ? a.stop.order
          : a.index + 1;
      const bOrder =
        typeof b.stop.order === 'number' && Number.isFinite(b.stop.order)
          ? b.stop.order
          : b.index + 1;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.index - b.index;
    })
    .map(({ stop, index }) => ({
      ...stop,
      order:
        typeof stop.order === 'number' &&
        Number.isFinite(stop.order) &&
        stop.order > 0
          ? stop.order
          : index + 1,
    }));
}

function appendUniquePoint(points: LatLngTuple[], point: LatLngTuple | null) {
  if (!point) return;
  if (!points.some((p) => p[0] === point[0] && p[1] === point[1])) {
    points.push(point);
  }
}

export function resolveDefaultRouteBounds(snapshot: AdminRideRouteSnapshot): {
  bounds: LatLngBoundsTuple | null;
  singlePoint: LatLngTuple | null;
} {
  const pickup = resolveSharedRidePoi(snapshot, 'pickup');
  const actualDropoff = resolveSharedRidePoi(snapshot, 'actualDropoff');
  const destination = resolveSharedRidePoi(snapshot, 'destination');
  const stops = resolveSharedRideStops(snapshot);
  const { accepted, cancelled } = snapshot.pointsOfInterest;

  const pickupPoint = pickup
    ? toValidLatLng(pickup.latitude, pickup.longitude)
    : null;
  const dropoffSource = actualDropoff ?? destination;
  const dropoffPoint = dropoffSource
    ? toValidLatLng(dropoffSource.latitude, dropoffSource.longitude)
    : null;

  const primaryPoints: LatLngTuple[] = [];
  appendUniquePoint(primaryPoints, pickupPoint);
  for (const stop of stops) {
    appendUniquePoint(primaryPoints, toValidLatLng(stop.latitude, stop.longitude));
  }
  appendUniquePoint(primaryPoints, dropoffPoint);

  if (primaryPoints.length >= 2) {
    return {
      bounds: computeRouteBounds(primaryPoints, 0.12, 0.002),
      singlePoint: null,
    };
  }

  const serverBounds = toBoundsTuple(snapshot.defaultBounds);
  if (serverBounds) {
    const [sw, ne] = serverBounds;
    if (sw[0] !== ne[0] || sw[1] !== ne[1]) {
      return { bounds: serverBounds, singlePoint: null };
    }
    return { bounds: null, singlePoint: sw };
  }

  if (primaryPoints.length === 1) {
    return { bounds: null, singlePoint: primaryPoints[0] };
  }

  const segmentPoints = normalizeRouteDriverSegments(snapshot).flatMap(
    collectSegmentPoints,
  );
  const fallbackPoints = [
    ...collectPoiPoints(snapshot.pointsOfInterest),
    ...decodePhasePoints(snapshot.approachPolyline, snapshot.approachPoints),
    ...decodePhasePoints(
      snapshot.inProgressPolyline,
      snapshot.inProgressPoints,
    ),
    ...segmentPoints,
  ];

  if (fallbackPoints.length >= 2) {
    return {
      bounds: computeRouteBounds(fallbackPoints, 0.12, 0.002),
      singlePoint: null,
    };
  }

  const onlyPoint =
    fallbackPoints[0] ??
    (accepted ? toValidLatLng(accepted.latitude, accepted.longitude) : null) ??
    (cancelled ? toValidLatLng(cancelled.latitude, cancelled.longitude) : null);

  return { bounds: null, singlePoint: onlyPoint };
}

export function resolveMaxRouteBounds(
  snapshot: AdminRideRouteSnapshot,
): LatLngBoundsTuple | null {
  const segmentPoints = normalizeRouteDriverSegments(snapshot).flatMap(
    collectSegmentPoints,
  );
  const allPoints: LatLngTuple[] = [
    ...collectPoiPoints(snapshot.pointsOfInterest),
    ...decodePhasePoints(snapshot.approachPolyline, snapshot.approachPoints),
    ...decodePhasePoints(
      snapshot.inProgressPolyline,
      snapshot.inProgressPoints,
    ),
    ...segmentPoints,
  ];

  const computed = computeRouteBounds(
    allPoints,
    BOUNDS_PADDING_RATIO,
    MIN_BOUNDS_HALF_SPAN,
  );
  const serverMax = toBoundsTuple(snapshot.maxBounds);

  if (computed && serverMax) {
    return [
      [
        Math.min(computed[0][0], serverMax[0][0]),
        Math.min(computed[0][1], serverMax[0][1]),
      ],
      [
        Math.max(computed[1][0], serverMax[1][0]),
        Math.max(computed[1][1], serverMax[1][1]),
      ],
    ];
  }

  return computed ?? serverMax;
}

function makePoi(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
  label: string,
  address: string | null | undefined,
  recordedAt: string | null | undefined,
): AdminRoutePointOfInterest | null {
  const point = toValidLatLng(latitude, longitude);
  if (!point) return null;
  return {
    latitude: point[0],
    longitude: point[1],
    label,
    address: address?.trim() || null,
    recordedAt: recordedAt ?? null,
  };
}

function makeStopPoi(
  stop: AdminRideStop,
  fallbackOrder: number,
): AdminRouteStopPointOfInterest | null {
  const point = toValidLatLng(stop.latitude, stop.longitude);
  if (!point) return null;
  const label =
    stop.name?.trim() ||
    stop.poiNameCity?.trim() ||
    stop.address?.trim() ||
    null;
  return {
    order:
      typeof stop.order === 'number' &&
      Number.isFinite(stop.order) &&
      stop.order > 0
        ? stop.order
        : fallbackOrder,
    latitude: point[0],
    longitude: point[1],
    label,
    address: stop.address?.trim() || null,
    isCompleted: Boolean(stop.isCompleted),
    recordedAt: null,
  };
}

// Activity can substitute the quote for a missing actual distance. Only a
// started trip can contribute a distance to the passenger leg.
export function cancelledBeforePickup(
  ride: Pick<AdminLiveRide, 'status' | 'pickupTime' | 'driverAssignments'>,
): boolean {
  return (
    ride.status.toLowerCase() === 'cancelled' &&
    !ride.pickupTime &&
    !ride.driverAssignments?.some((assignment) => assignment.pickupAt)
  );
}

export function approachLabel(
  status: string,
  pickupAt?: string | null,
): string {
  switch (status.toLowerCase()) {
    case 'withdrawn':
      return 'Acceptance → withdrawal';
    case 'reassigned':
      return pickupAt ? 'Acceptance → pickup' : 'Acceptance → reassignment';
    case 'cancelled':
      return pickupAt ? 'Acceptance → pickup' : 'Approach before cancellation';
    default:
      return 'Acceptance → pickup';
  }
}

function sameAssignment(
  segment: AdminRideDriverRouteSegment,
  assignment: AdminRideDriverAssignment,
): boolean {
  return (
    segment.driverId === assignment.driverId &&
    segment.sequence === assignment.sequence &&
    (segment.dispatchGeneration == null ||
      assignment.dispatchGeneration == null ||
      segment.dispatchGeneration === assignment.dispatchGeneration)
  );
}

export function selectWithdrawalSegment(
  snapshot: AdminRideRouteSnapshot,
  previous: AdminRideDriverAssignment | null,
): AdminRideDriverRouteSegment | null {
  if (
    previous?.status.toLowerCase() !== 'withdrawn' ||
    snapshot.driverSegments?.length !== 1
  ) {
    return null;
  }
  const [segment] = snapshot.driverSegments;
  return segment.status.toLowerCase() === 'withdrawn' &&
    sameAssignment(segment, previous)
    ? segment
    : null;
}

export function buildFallbackRouteSnapshotFromLiveRide(
  ride: AdminLiveRide,
): AdminRideRouteSnapshot {
  const mappedStops = Array.isArray(ride.stops)
    ? ride.stops
        .map((stop, index) => makeStopPoi(stop, index + 1))
        .filter((stop): stop is AdminRouteStopPointOfInterest => stop !== null)
        .sort((a, b) => a.order - b.order)
    : [];

  const pointsOfInterest: AdminRideRouteSnapshot['pointsOfInterest'] = {
    accepted: makePoi(
      ride.acceptedLatitude,
      ride.acceptedLongitude,
      'Accepted (S)',
      null,
      ride.acceptedAt,
    ),
    pickup: makePoi(
      ride.originLatitude,
      ride.originLongitude,
      ride.pickupLabel || 'Pickup (P)',
      ride.pickupAddress,
      ride.pickupTime,
    ),
    destination: makePoi(
      ride.destinationLatitude,
      ride.destinationLongitude,
      ride.destinationLabel || 'Destination (D)',
      ride.destinationAddress,
      null,
    ),
    actualDropoff: makePoi(
      ride.actualDropoffLatitude,
      ride.actualDropoffLongitude,
      'Actual Drop-off (D)',
      null,
      ride.dropoffTime,
    ),
    cancelled: makePoi(
      ride.cancelledLatitude,
      ride.cancelledLongitude,
      'Cancelled (X)',
      null,
      ride.cancelledAt,
    ),
    ...(mappedStops.length > 0 ? { stops: mappedStops } : {}),
  };

  const assignments = normalizeDriverAssignments(ride);
  const driverSegments: AdminRideDriverRouteSegment[] = assignments.map(
    (assignment, index) => {
      const sequence =
        typeof assignment.sequence === 'number' && assignment.sequence > 0
          ? assignment.sequence
          : index + 1;
      const isCurrentRideDriver =
        Boolean(ride.driverId) && ride.driverId === assignment.driverId;
      const isCompleted =
        assignment.status.toLowerCase() === 'completed' ||
        (isCurrentRideDriver && ride.status.toLowerCase() === 'completed');

      return {
        sequence,
        driverId: assignment.driverId,
        driverName: assignment.driverName ?? null,
        dispatchGeneration: assignment.dispatchGeneration ?? null,
        status: assignment.status,
        cancelledBy: assignment.cancelledBy ?? null,
        cancellationReason: assignment.cancellationReason ?? null,
        acceptedAt: assignment.acceptedAt ?? null,
        driverArrivedAt: assignment.driverArrivedAt ?? null,
        pickupAt:
          assignment.pickupAt ?? (isCurrentRideDriver ? ride.pickupTime : null),
        endedAt: assignment.endedAt ?? null,
        approachPolyline: null,
        inProgressPolyline: null,
        approachDistanceMeters: assignment.approachDistanceMeters ?? null,
        inProgressDistanceMeters: isCompleted
          ? (ride.actualDistanceMeters ?? null)
          : null,
        hasRecordedMovement: Boolean(assignment.hasApproachRoute),
        staticSnapshotUrl: isCurrentRideDriver
          ? ride.routeSnapshotUrl || ride.cancelledRouteSnapshotUrl || null
          : null,
        pointsOfInterest: {
          accepted: makePoi(
            assignment.acceptedLatitude,
            assignment.acceptedLongitude,
            `Accepted (S${sequence})`,
            null,
            assignment.acceptedAt,
          ),
          pickup: pointsOfInterest.pickup,
          destination: pointsOfInterest.destination,
          actualDropoff: isCompleted ? pointsOfInterest.actualDropoff : null,
          cancelled: makePoi(
            assignment.cancelledLatitude,
            assignment.cancelledLongitude,
            `Cancelled (X${sequence})`,
            null,
            assignment.endedAt,
          ),
        },
        approachPoints: [],
        inProgressPoints: [],
      };
    },
  );

  const base: AdminRideRouteSnapshot = {
    rideId: ride.id,
    status: ride.status,
    cancelledBy: ride.cancelledBy ?? null,
    cancellationReason: ride.cancellationReason ?? null,
    approachPolyline: null,
    inProgressPolyline: null,
    approachDistanceMeters: ride.approachDistanceMeters ?? null,
    inProgressDistanceMeters: cancelledBeforePickup(ride)
      ? null
      : (ride.actualDistanceMeters ?? null),
    hasRecordedMovement: Boolean(ride.hasApproachRoute),
    staticSnapshotUrl:
      ride.routeSnapshotUrl || ride.cancelledRouteSnapshotUrl || null,
    timestamps: {
      requestedAt: ride.requestedAt ?? null,
      acceptedAt: ride.acceptedAt ?? null,
      driverArrivedAt: ride.driverArrivedAt ?? null,
      pickupAt: ride.pickupTime ?? null,
      dropoffAt: ride.dropoffTime ?? null,
      cancelledAt: ride.cancelledAt ?? null,
    },
    pointsOfInterest,
    defaultBounds: null,
    maxBounds: null,
    approachPoints: [],
    inProgressPoints: [],
    driverSegments,
  };

  const defaultResolved = resolveDefaultRouteBounds(base);
  const maxResolved = resolveMaxRouteBounds(base);

  return {
    ...base,
    defaultBounds: defaultResolved.bounds
      ? {
          southWest: {
            latitude: defaultResolved.bounds[0][0],
            longitude: defaultResolved.bounds[0][1],
          },
          northEast: {
            latitude: defaultResolved.bounds[1][0],
            longitude: defaultResolved.bounds[1][1],
          },
        }
      : null,
    maxBounds: maxResolved
      ? {
          southWest: {
            latitude: maxResolved[0][0],
            longitude: maxResolved[0][1],
          },
          northEast: {
            latitude: maxResolved[1][0],
            longitude: maxResolved[1][1],
          },
        }
      : null,
  };
}

export function buildFallbackRouteSnapshotFromCorporateRide(
  ride: CorporateRideHistoryItem,
): AdminRideRouteSnapshot {
  const pointsOfInterest: AdminRideRouteSnapshot['pointsOfInterest'] = {
    accepted: null,
    pickup: makePoi(
      ride.originLatitude,
      ride.originLongitude,
      ride.pickupLabel || 'Pickup (P)',
      ride.pickupAddress,
      null,
    ),
    destination: makePoi(
      ride.destinationLatitude,
      ride.destinationLongitude,
      ride.destinationLabel || 'Destination (D)',
      ride.dropoffAddress,
      null,
    ),
    actualDropoff: makePoi(
      ride.actualDropoffLatitude,
      ride.actualDropoffLongitude,
      'Actual Drop-off (D)',
      null,
      ride.completedAt ?? null,
    ),
    cancelled: null,
  };

  const base: AdminRideRouteSnapshot = {
    rideId: ride.rideId,
    status: ride.status,
    cancelledBy: ride.cancelledBy ?? null,
    cancellationReason: ride.cancellationReason ?? null,
    approachPolyline: null,
    inProgressPolyline: null,
    approachDistanceMeters: null,
    inProgressDistanceMeters: ride.actualDistanceMeters ?? null,
    hasRecordedMovement: false,
    staticSnapshotUrl: ride.routeSnapshotUrl ?? null,
    timestamps: {
      requestedAt: ride.requestedAt ?? null,
      acceptedAt: null,
      driverArrivedAt: null,
      pickupAt: null,
      dropoffAt: ride.completedAt ?? null,
      cancelledAt: null,
    },
    pointsOfInterest,
    defaultBounds: null,
    maxBounds: null,
    approachPoints: [],
    inProgressPoints: [],
    driverSegments: [],
  };

  const defaultResolved = resolveDefaultRouteBounds(base);
  const maxResolved = resolveMaxRouteBounds(base);

  return {
    ...base,
    defaultBounds: defaultResolved.bounds
      ? {
          southWest: {
            latitude: defaultResolved.bounds[0][0],
            longitude: defaultResolved.bounds[0][1],
          },
          northEast: {
            latitude: defaultResolved.bounds[1][0],
            longitude: defaultResolved.bounds[1][1],
          },
        }
      : null,
    maxBounds: maxResolved
      ? {
          southWest: {
            latitude: maxResolved[0][0],
            longitude: maxResolved[0][1],
          },
          northEast: {
            latitude: maxResolved[1][0],
            longitude: maxResolved[1][1],
          },
        }
      : null,
  };
}

export function mergeRouteSnapshotWithFallback(
  primary: AdminRideRouteSnapshot | undefined,
  fallback: AdminRideRouteSnapshot,
): AdminRideRouteSnapshot {
  if (!primary) return fallback;

  const fallbackSegments = normalizeRouteDriverSegments(fallback);
  const primarySegments = normalizeRouteDriverSegments(primary);
  const mergedSegments =
    primarySegments.length > 0
      ? primarySegments.map((segment) => {
          const fallbackMatch = fallbackSegments.find((candidate) =>
            sameAssignment(segment, candidate),
          );
          return {
            ...segment,
            approachDistanceMeters:
              segment.approachDistanceMeters ??
              fallbackMatch?.approachDistanceMeters ??
              null,
            inProgressDistanceMeters:
              segment.inProgressDistanceMeters ??
              fallbackMatch?.inProgressDistanceMeters ??
              null,
            staticSnapshotUrl:
              segment.staticSnapshotUrl ??
              fallbackMatch?.staticSnapshotUrl ??
              null,
            pointsOfInterest: {
              accepted:
                segment.pointsOfInterest?.accepted ??
                fallbackMatch?.pointsOfInterest?.accepted ??
                null,
              pickup:
                segment.pointsOfInterest?.pickup ??
                fallbackMatch?.pointsOfInterest?.pickup ??
                null,
              destination:
                segment.pointsOfInterest?.destination ??
                fallbackMatch?.pointsOfInterest?.destination ??
                null,
              actualDropoff:
                segment.pointsOfInterest?.actualDropoff ??
                fallbackMatch?.pointsOfInterest?.actualDropoff ??
                null,
              cancelled:
                segment.pointsOfInterest?.cancelled ??
                fallbackMatch?.pointsOfInterest?.cancelled ??
                null,
              ...(segment.pointsOfInterest?.stops?.length
                ? { stops: segment.pointsOfInterest.stops }
                : fallbackMatch?.pointsOfInterest?.stops?.length
                  ? { stops: fallbackMatch.pointsOfInterest.stops }
                  : {}),
            },
            approachPoints: segment.approachPoints ?? [],
            inProgressPoints: segment.inProgressPoints ?? [],
          };
        })
      : fallbackSegments;

  const mergedStops =
    Array.isArray(primary.pointsOfInterest?.stops) &&
    primary.pointsOfInterest.stops.length > 0
      ? primary.pointsOfInterest.stops
      : fallback.pointsOfInterest.stops;

  return {
    ...fallback,
    ...primary,
    staticSnapshotUrl: primary.staticSnapshotUrl ?? fallback.staticSnapshotUrl,
    approachDistanceMeters:
      primary.approachDistanceMeters ?? fallback.approachDistanceMeters,
    inProgressDistanceMeters:
      primary.inProgressDistanceMeters ?? fallback.inProgressDistanceMeters,
    timestamps: {
      requestedAt:
        primary.timestamps?.requestedAt ?? fallback.timestamps.requestedAt,
      acceptedAt:
        primary.timestamps?.acceptedAt ?? fallback.timestamps.acceptedAt,
      driverArrivedAt:
        primary.timestamps?.driverArrivedAt ??
        fallback.timestamps.driverArrivedAt,
      pickupAt: primary.timestamps?.pickupAt ?? fallback.timestamps.pickupAt,
      dropoffAt: primary.timestamps?.dropoffAt ?? fallback.timestamps.dropoffAt,
      cancelledAt:
        primary.timestamps?.cancelledAt ?? fallback.timestamps.cancelledAt,
    },
    pointsOfInterest: {
      accepted:
        primary.pointsOfInterest?.accepted ??
        fallback.pointsOfInterest.accepted,
      pickup:
        primary.pointsOfInterest?.pickup ?? fallback.pointsOfInterest.pickup,
      destination:
        primary.pointsOfInterest?.destination ??
        fallback.pointsOfInterest.destination,
      actualDropoff:
        primary.pointsOfInterest?.actualDropoff ??
        fallback.pointsOfInterest.actualDropoff,
      cancelled:
        primary.pointsOfInterest?.cancelled ??
        fallback.pointsOfInterest.cancelled,
      ...(mergedStops && mergedStops.length > 0 ? { stops: mergedStops } : {}),
    },
    approachPoints: primary.approachPoints ?? [],
    inProgressPoints: primary.inProgressPoints ?? [],
    driverSegments: mergedSegments,
  };
}

/**
 * A ride with one earlier driver who withdrew, was re-assigned or cancelled
 * has its acceptance leg only on that driver's segment: the ride row's own
 * acceptance fields are cleared. The single-driver map reads the top-level
 * fields, so fill the empty ones from that segment. Rides with an active or
 * completed driver, with several drivers, or whose live row has a current
 * driver are returned unchanged.
 */
export function withSolePreviousDriverAcceptanceLeg(
  snapshot: AdminRideRouteSnapshot,
  /** The live ride's current driver. A cached snapshot can predate a new one. */
  currentDriverId: string | null | undefined,
): AdminRideRouteSnapshot {
  if (currentDriverId) return snapshot;
  const segments = normalizeRouteDriverSegments(snapshot);
  if (segments.length !== 1) return snapshot;
  const [segment] = segments;
  const status = (segment.status ?? '').trim().toLowerCase();
  if (status === 'active' || status === 'completed') return snapshot;

  // Prefer the assignment trail when the ride-level one cannot draw a line.
  const fillApproach =
    decodePhasePoints(snapshot.approachPolyline, snapshot.approachPoints)
      .length < 2 &&
    decodePhasePoints(segment.approachPolyline, segment.approachPoints)
      .length >= 2;
  // Historical assignments can carry a distance without any geometry.
  const fillDistance =
    snapshot.approachDistanceMeters == null &&
    segment.approachDistanceMeters != null;
  const segmentAccepted = segment.pointsOfInterest?.accepted ?? null;
  const fillAccepted = !snapshot.pointsOfInterest.accepted && segmentAccepted;
  const fillAcceptedAt = !snapshot.timestamps?.acceptedAt && segment.acceptedAt;
  if (!fillAccepted && !fillApproach && !fillDistance && !fillAcceptedAt) {
    return snapshot;
  }

  return {
    ...snapshot,
    ...(fillApproach
      ? {
          approachPolyline: segment.approachPolyline ?? null,
          approachPoints: segment.approachPoints ?? [],
        }
      : {}),
    approachDistanceMeters:
      snapshot.approachDistanceMeters ?? segment.approachDistanceMeters ?? null,
    timestamps: {
      ...snapshot.timestamps,
      acceptedAt: snapshot.timestamps?.acceptedAt ?? segment.acceptedAt ?? null,
    },
    pointsOfInterest: {
      ...snapshot.pointsOfInterest,
      accepted:
        snapshot.pointsOfInterest.accepted ??
        (segmentAccepted
          ? { ...segmentAccepted, label: 'Accepted (S)' }
          : null),
    },
  };
}

export function hasRenderableRouteSnapshotData(
  snapshot: AdminRideRouteSnapshot,
): boolean {
  if (collectPoiPoints(snapshot.pointsOfInterest).length > 0) {
    return true;
  }
  if (
    decodePhasePoints(snapshot.approachPolyline, snapshot.approachPoints)
      .length > 0
  ) {
    return true;
  }
  if (
    decodePhasePoints(snapshot.inProgressPolyline, snapshot.inProgressPoints)
      .length > 0
  ) {
    return true;
  }
  for (const segment of normalizeRouteDriverSegments(snapshot)) {
    if (collectSegmentPoints(segment).length > 0) {
      return true;
    }
  }
  return false;
}

export function formatRoutePhaseDistance(
  meters: number | null | undefined,
): string {
  if (meters == null || !Number.isFinite(meters) || meters < 0) return '—';
  if (meters >= 1_000) return `${(meters / 1_000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}
