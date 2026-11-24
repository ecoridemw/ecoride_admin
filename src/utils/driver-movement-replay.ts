import type {
  AdminDriverRideMovementItem,
  AdminRoutePointOfInterest,
  AdminRouteTrailSample,
} from '../api';
import { formatDate } from './formatters';
import {
  decodePhasePoints,
  toValidLatLng,
  type LatLngTuple,
} from './ride-route-snapshot';

export type ReplayPhase = 'approach' | 'in_progress';

export interface ReplayFrame {
  index: number;
  phase: ReplayPhase;
  latitude: number;
  longitude: number;
  recordedAt: string | null;
  speedKmh: number | null;
  heading: number | null;
  isSynthetic: boolean;
}

export interface RideReplayTimeline {
  rideId: string;
  frames: ReplayFrame[];
  approachPoints: LatLngTuple[];
  inProgressPoints: LatLngTuple[];
  hasTimestampedSamples: boolean;
  isPolylineOnly: boolean;
  approachFrameEndIndex: number;
}

export const REPLAY_PLAYBACK_SPEEDS = [1, 2, 5, 10] as const;
export type ReplayPlaybackSpeed = (typeof REPLAY_PLAYBACK_SPEEDS)[number];

export const REPLAY_LIMIT_OPTIONS = [3, 5, 10, 20] as const;

export function computeHeadingDegrees(
  from: LatLngTuple,
  to: LatLngTuple,
): number {
  const lat1 = (from[0] * Math.PI) / 180;
  const lat2 = (to[0] * Math.PI) / 180;
  const dLng = ((to[1] - from[1]) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  if (x === 0 && y === 0) return 0;
  const degrees = (Math.atan2(y, x) * 180) / Math.PI;
  return ((degrees % 360) + 360) % 360;
}

function buildFramesFromSamples(
  samples: readonly AdminRouteTrailSample[],
  phase: ReplayPhase,
  startIndex: number,
): ReplayFrame[] {
  const valid: Array<{ sample: AdminRouteTrailSample; point: LatLngTuple }> =
    [];
  for (const sample of samples) {
    const point = toValidLatLng(sample.latitude, sample.longitude);
    if (point) valid.push({ sample, point });
  }

  return valid.map(({ sample, point }, idx) => {
    let heading =
      sample.heading !== null && Number.isFinite(sample.heading)
        ? sample.heading
        : null;
    if (heading === null) {
      const next = valid[idx + 1]?.point;
      const prev = valid[idx - 1]?.point;
      if (next) heading = computeHeadingDegrees(point, next);
      else if (prev) heading = computeHeadingDegrees(prev, point);
      else heading = 0;
    }

    return {
      index: startIndex + idx,
      phase,
      latitude: point[0],
      longitude: point[1],
      recordedAt: sample.recordedAt || null,
      speedKmh:
        sample.speedKmh !== null && Number.isFinite(sample.speedKmh)
          ? sample.speedKmh
          : null,
      heading,
      isSynthetic: false,
    };
  });
}

function synthesizePolylineFrames(
  points: readonly LatLngTuple[],
  phase: ReplayPhase,
  startIso: string | null,
  endIso: string | null,
  startIndex: number,
): ReplayFrame[] {
  if (points.length === 0) return [];

  const startMs = startIso ? Date.parse(startIso) : Number.NaN;
  const endMs = endIso ? Date.parse(endIso) : Number.NaN;
  const hasRange =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs;
  const denom = Math.max(1, points.length - 1);

  return points.map((point, idx) => {
    const next = points[idx + 1];
    const prev = points[idx - 1];
    const heading = next
      ? computeHeadingDegrees(point, next)
      : prev
        ? computeHeadingDegrees(prev, point)
        : 0;
    const recordedAt = hasRange
      ? new Date(startMs + ((endMs - startMs) * idx) / denom).toISOString()
      : null;

    return {
      index: startIndex + idx,
      phase,
      latitude: point[0],
      longitude: point[1],
      recordedAt,
      speedKmh: null,
      heading,
      isSynthetic: true,
    };
  });
}

export function buildRideReplayTimeline(
  ride: AdminDriverRideMovementItem,
): RideReplayTimeline {
  const approachPoints = decodePhasePoints(
    ride.approachPolyline,
    ride.approachPoints,
  );
  const inProgressPoints = decodePhasePoints(
    ride.inProgressPolyline,
    ride.inProgressPoints,
  );

  const approachFrames =
    ride.approachPoints?.length > 0
      ? buildFramesFromSamples(ride.approachPoints, 'approach', 0)
      : synthesizePolylineFrames(
          approachPoints,
          'approach',
          ride.acceptedAt,
          ride.pickupAt ?? ride.endedAt,
          0,
        );

  const approachFrameEndIndex = approachFrames.length - 1;
  const inProgressStartIndex = approachFrames.length;

  const inProgressFrames =
    ride.inProgressPoints?.length > 0
      ? buildFramesFromSamples(
          ride.inProgressPoints,
          'in_progress',
          inProgressStartIndex,
        )
      : synthesizePolylineFrames(
          inProgressPoints,
          'in_progress',
          ride.pickupAt,
          ride.endedAt,
          inProgressStartIndex,
        );

  const frames = [...approachFrames, ...inProgressFrames];
  const hasRealSamples = frames.some((frame) => !frame.isSynthetic);
  const isPolylineOnly =
    frames.length > 0 && !ride.hasTimestampedSamples && !hasRealSamples;

  return {
    rideId: ride.rideId,
    frames,
    approachPoints,
    inProgressPoints,
    hasTimestampedSamples: ride.hasTimestampedSamples || hasRealSamples,
    isPolylineOnly,
    approachFrameEndIndex,
  };
}

export function splitTravelledFrames(
  frames: readonly ReplayFrame[],
  currentFrameIndex: number,
): {
  approachTravelled: LatLngTuple[];
  inProgressTravelled: LatLngTuple[];
  activeFrame: ReplayFrame | null;
} {
  if (frames.length === 0) {
    return {
      approachTravelled: [],
      inProgressTravelled: [],
      activeFrame: null,
    };
  }

  const clamped = Math.min(Math.max(0, currentFrameIndex), frames.length - 1);
  const approachTravelled: LatLngTuple[] = [];
  const inProgressTravelled: LatLngTuple[] = [];

  for (let i = 0; i <= clamped; i += 1) {
    const frame = frames[i];
    const point: LatLngTuple = [frame.latitude, frame.longitude];
    if (frame.phase === 'approach') {
      approachTravelled.push(point);
    } else {
      inProgressTravelled.push(point);
    }
  }

  return {
    approachTravelled,
    inProgressTravelled,
    activeFrame: frames[clamped] ?? null,
  };
}

function collectPoiPoints(
  pois: AdminDriverRideMovementItem['pointsOfInterest'],
): LatLngTuple[] {
  const candidates: Array<AdminRoutePointOfInterest | null | undefined> = [
    pois.accepted,
    pois.pickup,
    pois.destination,
    pois.actualDropoff,
    pois.cancelled,
  ];
  const out: LatLngTuple[] = [];
  for (const poi of candidates) {
    const point = poi ? toValidLatLng(poi.latitude, poi.longitude) : null;
    if (point) out.push(point);
  }
  return out;
}

export function collectReplayFitPoints(
  rides: readonly AdminDriverRideMovementItem[],
  selectedRideId: string | null,
): LatLngTuple[] {
  const targetRides = selectedRideId
    ? rides.filter((ride) => ride.rideId === selectedRideId)
    : rides;
  const sourceRides = targetRides.length > 0 ? targetRides : rides;

  const points: LatLngTuple[] = [];
  for (const ride of sourceRides) {
    points.push(...collectPoiPoints(ride.pointsOfInterest));
    points.push(...decodePhasePoints(ride.approachPolyline, ride.approachPoints));
    points.push(
      ...decodePhasePoints(ride.inProgressPolyline, ride.inProgressPoints),
    );
  }
  return points;
}

export function formatReplaySpeed(speedKmh: number | null | undefined): string {
  if (speedKmh == null || !Number.isFinite(speedKmh)) return '—';
  return `${speedKmh.toFixed(1)} km/h`;
}

export function formatReplayTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Timestamp unavailable';
  return formatDate(iso, { emptyText: 'Timestamp unavailable' });
}
