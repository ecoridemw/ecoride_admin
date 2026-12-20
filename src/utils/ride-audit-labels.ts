import type { AdminRideAuditEntry } from '../api.ts';
import type { RideStatus } from './ride-status.ts';

const rideAuditStatuses = new Map<string, RideStatus>([
  ['ride_requested', 'requested'],
  ['ride_scheduled', 'scheduled'],
  ['ride_accepted', 'accepted'],
  ['driver_arriving', 'driver_arriving'],
  ['driver_en_route', 'driver_en_route'],
  ['driver_arrived', 'driver_arrived'],
  ['trip_started', 'in_progress'],
  ['awaiting_payment', 'awaiting_payment'],
  ['awaiting_additional_payment', 'awaiting_additional_payment'],
  ['trip_completed', 'completed'],
  ['ride_completed', 'completed'],
  ['ride_cancelled', 'cancelled'],
]);

export function getRideAuditStatus(eventType: string): RideStatus | undefined {
  return rideAuditStatuses.get(eventType);
}

export const AUTOMATIC_TRIP_ATTEMPT_EVENT = 'automatic_trip_attempt';

/** Details of an `automatic_trip_attempt` ride event (contract C5). */
export type AutomaticTripAttemptDetails = {
  kind: string | null;
  phase: string | null;
  attemptId: string | null;
  reason: string | null;
  occurredAtUtc: string | null;
};

function readText(
  source: Record<string, unknown>,
  ...keys: string[]
): string | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

/**
 * Reads C5 details from an untrusted payload. Accepts camelCase and PascalCase
 * keys; anything that is not a non-empty string is treated as absent.
 */
export function parseAutomaticTripAttemptDetails(
  details: unknown,
): AutomaticTripAttemptDetails | null {
  if (!details || typeof details !== 'object' || Array.isArray(details)) {
    return null;
  }
  const source = details as Record<string, unknown>;
  return {
    kind: readText(source, 'kind', 'Kind'),
    phase: readText(source, 'phase', 'Phase'),
    attemptId: readText(source, 'attemptId', 'AttemptId'),
    reason: readText(source, 'reason', 'Reason'),
    occurredAtUtc: readText(source, 'occurredAtUtc', 'OccurredAtUtc'),
  };
}

const KIND_LABELS: Record<string, string> = {
  auto_pickup: 'Automatic pickup',
  auto_dropoff: 'Automatic drop-off',
};

const PHASE_LABELS: Record<string, string> = {
  armed: 'armed',
  prepared: 'prepared',
  committed: 'committed',
  cancelled: 'cancelled',
  rejected: 'rejected',
};

function ownLabel(
  labels: Record<string, string>,
  key: string,
): string | undefined {
  // Own keys only, so `constructor` or `__proto__` fall back to readable text.
  // (Object.hasOwn needs the ES2022 lib; tsconfig targets ES2020.)
  return Object.prototype.hasOwnProperty.call(labels, key)
    ? labels[key]
    : undefined;
}

/** e.g. "Automatic pickup armed", "Automatic drop-off rejected". */
export function formatAutomaticTripAttemptLabel(
  details: Pick<AutomaticTripAttemptDetails, 'kind' | 'phase'> | null,
): string {
  const kind = details?.kind?.trim().toLowerCase() ?? '';
  const phase = details?.phase?.trim().toLowerCase() ?? '';
  const subject = ownLabel(KIND_LABELS, kind) ?? 'Automatic trip';
  const action =
    ownLabel(PHASE_LABELS, phase) ??
    (phase.replace(/[_-]+/g, ' ').trim() || 'attempt');
  return `${subject} ${action}`;
}

/** The entry's recorded location, when it holds a valid coordinate pair. */
export function getRideAuditEntryLocation(
  entry: Pick<AdminRideAuditEntry, 'latitude' | 'longitude'>,
): { latitude: number; longitude: number } | null {
  const { latitude, longitude } = entry;
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }
  return { latitude, longitude };
}

type AuditDescriptionCoordinates = {
  start: number;
  end: number;
  latitude: number;
  longitude: number;
};

const coordinateNumber = String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?`;
const coordinatePair = new RegExp(
  String.raw`(?<![\p{L}\p{N}\p{Pd}_.,+/−])(${coordinateNumber}),[ \t]*(${coordinateNumber})(?![\p{L}\p{N}\p{Pd}_+/−]|\.[\p{L}\p{N}])`,
  'giu',
);
const numericListBefore = /\d\s*,\s*$/;
const numericListAfter = /^\s*,\s*[+-]?(?:\d|\.\d)/;
const currencyOrReferenceBefore =
  /(?:[$€£#]|\b(?:MWK|MK|USD|EUR|GBP|ZAR|amount|fare|price|fees?|IDs?|refs?|references?)\s*[:=#]?)\s*[(\[]?\s*$/i;
const currencyOrUnitAfter =
  /^\s*(?:[$€£%]|\b(?:MWK|MK|USD|EUR|GBP|ZAR|km|m|minutes?|seconds?)\b)/i;
const locationCue =
  /\b(?:at|from|to|coordinates?|GPS|location|position|pin|point|destination|pickup|drop-?off)(?:\s*(?:is|was|of|at|from|to)\b)?\s*[:=(\[]?\s*$/i;

/** Finds map links while retaining the offsets of the surrounding audit prose. */
export function findRideAuditDescriptionCoordinates(
  description: string,
  recordedLocation: ReturnType<typeof getRideAuditEntryLocation> = null,
): AuditDescriptionCoordinates[] {
  const coordinates: AuditDescriptionCoordinates[] = [];
  for (const match of description.matchAll(coordinatePair)) {
    const start = match.index;
    const end = start + match[0].length;
    const latitudeText = match[1];
    const longitudeText = match[2];
    const location = getRideAuditEntryLocation({
      latitude: Number(latitudeText),
      longitude: Number(longitudeText),
    });
    if (!location) continue;

    const before = description.slice(0, start);
    const after = description.slice(end);
    if (
      currencyOrReferenceBefore.test(before) ||
      currencyOrUnitAfter.test(after) ||
      numericListBefore.test(before) ||
      numericListAfter.test(after)
    ) {
      continue;
    }

    // Bare whole numbers in prose can be a count or an ID list. Use a
    // location cue or the entry's recorded point to disambiguate them.
    const hasDecimalPrecision =
      /[.e]/i.test(latitudeText) && /[.e]/i.test(longitudeText);
    const matchesRecordedLocation =
      location.latitude === recordedLocation?.latitude &&
      location.longitude === recordedLocation?.longitude;
    if (
      !hasDecimalPrecision &&
      !matchesRecordedLocation &&
      !locationCue.test(before) &&
      (before.trim() !== '' || !/^[.!?\s]*$/.test(after))
    ) {
      continue;
    }

    coordinates.push({ start, end, ...location });
  }
  return coordinates;
}

/**
 * Reason to show beside an automatic-trip attempt, without trailing periods
 * (the timeline adds one), or null when there is none.
 */
export function getAutomaticTripAttemptReason(
  details: Pick<AutomaticTripAttemptDetails, 'reason'> | null,
): string | null {
  const reason = details?.reason?.replace(/[.\s]+$/, '').trim();
  return reason || null;
}

/** Older history responses used the literal status as the description. */
export function formatRideAuditDescription(
  entry: Pick<AdminRideAuditEntry, 'eventType' | 'description'>,
): string {
  if (
    entry.eventType === 'awaiting_additional_payment' &&
    /^awaiting additional payment\.?$/i.test(entry.description.trim())
  ) {
    return 'The ride reached drop-off and is awaiting payment of the additional fare.';
  }
  return entry.description;
}
