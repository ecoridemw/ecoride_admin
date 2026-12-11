import type { AdminRideAuditEntry } from '../api.ts';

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

/** e.g. "Automatic pickup armed", "Automatic drop-off rejected". */
export function formatAutomaticTripAttemptLabel(
  details: Pick<AutomaticTripAttemptDetails, 'kind' | 'phase'> | null,
): string {
  const kind = details?.kind?.trim().toLowerCase() ?? '';
  const phase = details?.phase?.trim().toLowerCase() ?? '';
  const subject = KIND_LABELS[kind] ?? 'Automatic trip';
  const action =
    PHASE_LABELS[phase] ?? (phase ? phase.replace(/[_-]+/g, ' ') : 'attempt');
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

/**
 * Reason to show beside an automatic-trip attempt, or null when there is none
 * or the description already states it.
 */
export function getAutomaticTripAttemptReason(
  entry: Pick<AdminRideAuditEntry, 'description'>,
  details: Pick<AutomaticTripAttemptDetails, 'reason'> | null,
): string | null {
  const reason = details?.reason ?? null;
  if (!reason) return null;
  return entry.description.toLowerCase().includes(reason.toLowerCase())
    ? null
    : reason;
}
