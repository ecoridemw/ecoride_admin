import type {
  AdminLiveRide,
  AdminRideRouteSnapshot,
  AdminRouteBounds,
  AdminRoutePointOfInterest,
  AdminRouteTrailSample,
} from '../api';
import type { CorporateRideHistoryItem } from '../types';
import { decodeGooglePolyline, isValidCoordinate } from './admin-driver-tracking';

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
  return points;
}

export function resolveDefaultRouteBounds(snapshot: AdminRideRouteSnapshot): {
  bounds: LatLngBoundsTuple | null;
  singlePoint: LatLngTuple | null;
} {
  const { pickup, destination, actualDropoff, accepted, cancelled } =
    snapshot.pointsOfInterest;

  const pickupPoint = pickup
    ? toValidLatLng(pickup.latitude, pickup.longitude)
    : null;
  const dropoffSource = actualDropoff ?? destination;
  const dropoffPoint = dropoffSource
    ? toValidLatLng(dropoffSource.latitude, dropoffSource.longitude)
    : null;

  const primaryPoints: LatLngTuple[] = [];
  if (pickupPoint) primaryPoints.push(pickupPoint);
  if (
    dropoffPoint &&
    (!pickupPoint ||
      dropoffPoint[0] !== pickupPoint[0] ||
      dropoffPoint[1] !== pickupPoint[1])
  ) {
    primaryPoints.push(dropoffPoint);
  }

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

  const fallbackPoints = [
    ...collectPoiPoints(snapshot.pointsOfInterest),
    ...decodePhasePoints(snapshot.approachPolyline, snapshot.approachPoints),
    ...decodePhasePoints(
      snapshot.inProgressPolyline,
      snapshot.inProgressPoints,
    ),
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
  const allPoints: LatLngTuple[] = [
    ...collectPoiPoints(snapshot.pointsOfInterest),
    ...decodePhasePoints(snapshot.approachPolyline, snapshot.approachPoints),
    ...decodePhasePoints(
      snapshot.inProgressPolyline,
      snapshot.inProgressPoints,
    ),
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

export function buildFallbackRouteSnapshotFromLiveRide(
  ride: AdminLiveRide,
): AdminRideRouteSnapshot {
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
  };

  const base: AdminRideRouteSnapshot = {
    rideId: ride.id,
    status: ride.status,
    cancelledBy: ride.cancelledBy ?? null,
    cancellationReason: ride.cancellationReason ?? null,
    approachPolyline: null,
    inProgressPolyline: null,
    approachDistanceMeters: ride.approachDistanceMeters ?? null,
    inProgressDistanceMeters: ride.actualDistanceMeters ?? null,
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
    },
    approachPoints: primary.approachPoints ?? [],
    inProgressPoints: primary.inProgressPoints ?? [],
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
  return false;
}

export function formatRoutePhaseDistance(
  meters: number | null | undefined,
): string {
  if (meters == null || !Number.isFinite(meters) || meters < 0) return '—';
  if (meters >= 1_000) return `${(meters / 1_000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}
