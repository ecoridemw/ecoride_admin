import type {
  AdminLiveRide,
  AdminRideDispatchOffer,
  AdminRideDriverAssignment,
} from '../api.ts';
import type { StatusPillTone } from '../components/status-pill.tsx';
import { formatDate } from './formatters.ts';
import { normalizeDriverAssignments } from './multi-driver-ride-details.ts';

export type DispatchLifecyclePill = {
  key: string;
  label: string;
  tone: StatusPillTone;
};

export type DispatchLifecycleEvent = {
  key: 'accept' | 'arrived' | 'pickup' | 'admin-start' | 'driver-position' | 'end';
  label: string;
  at: string | null;
  latitude: number | null;
  longitude: number | null;
  automatic: boolean;
};

export type DispatchOfferLifecycle = {
  pills: DispatchLifecyclePill[];
  events: DispatchLifecycleEvent[];
};

function isAcceptedOffer(offer: Pick<AdminRideDispatchOffer, 'outcome'>) {
  return offer.outcome.trim().toLowerCase() === 'accepted';
}

function parseTime(value: string | null | undefined): number {
  return value ? Date.parse(value) : Number.NaN;
}

function sameDriver(
  offer: Pick<AdminRideDispatchOffer, 'driverId' | 'driverUserId'>,
  assignment: Pick<AdminRideDriverAssignment, 'driverId' | 'driverUserId'>,
): boolean {
  if (offer.driverId && assignment.driverId === offer.driverId) return true;
  return Boolean(
    offer.driverUserId &&
    assignment.driverUserId &&
    assignment.driverUserId === offer.driverUserId,
  );
}

function sameOfferDriver(
  offer: Pick<AdminRideDispatchOffer, 'driverId' | 'driverUserId'>,
  other: Pick<AdminRideDispatchOffer, 'driverId' | 'driverUserId'>,
): boolean {
  if (offer.driverId && other.driverId)
    return offer.driverId === other.driverId;
  return Boolean(
    offer.driverUserId && other.driverUserId === offer.driverUserId,
  );
}

function hasGeneration(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Pairs each accepted dispatch offer with the driver assignment it produced.
 * An offer and an assignment that both carry a dispatch generation match on
 * driver and generation. Otherwise each offer takes that driver's earliest
 * unused assignment accepted at or after the offer and before the driver's
 * next accepted offer. An untimed assignment is taken only when the driver
 * had a single accepted offer and a single candidate that did not end before
 * the offer; anything more is ambiguous and stays unmatched.
 */
export function matchDispatchOfferAssignments(
  ride: Pick<AdminLiveRide, 'dispatchOffers' | 'driverAssignments'>,
): Map<string, AdminRideDriverAssignment> {
  const matches = new Map<string, AdminRideDriverAssignment>();
  const assignments = normalizeDriverAssignments(ride);
  if (assignments.length === 0) return matches;

  const used = new Set<AdminRideDriverAssignment>();
  const acceptedOffers = (ride.dispatchOffers ?? [])
    .map((offer, index) => ({ offer, index }))
    .filter(({ offer }) => isAcceptedOffer(offer))
    .sort((a, b) => {
      const aTime = parseTime(a.offer.offeredAt);
      const bTime = parseTime(b.offer.offeredAt);
      if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) {
        return aTime - bTime;
      }
      return a.index - b.index;
    })
    .map(({ offer }) => offer);

  const take = (
    offer: AdminRideDispatchOffer,
    assignment: AdminRideDriverAssignment,
  ) => {
    used.add(assignment);
    matches.set(offer.offerId, assignment);
  };

  // Keyed pass first, so generation matches reserve their assignments.
  for (const offer of acceptedOffers) {
    if (!hasGeneration(offer.dispatchGeneration)) continue;
    const keyed = assignments.find(
      (assignment) =>
        !used.has(assignment) &&
        sameDriver(offer, assignment) &&
        assignment.dispatchGeneration === offer.dispatchGeneration,
    );
    if (keyed) take(offer, keyed);
  }

  for (const [position, offer] of acceptedOffers.entries()) {
    if (matches.has(offer.offerId)) continue;
    const offeredAt = parseTime(offer.offeredAt);
    const driverOffers = acceptedOffers.filter((other) =>
      sameOfferDriver(offer, other),
    );
    // The driver's next accepted offer bounds which acceptance belongs here.
    const nextOffer = acceptedOffers
      .slice(position + 1)
      .find((other) => sameOfferDriver(offer, other));
    const nextOfferedAt = parseTime(nextOffer?.offeredAt);
    const candidates = assignments
      .filter(
        (assignment) =>
          !used.has(assignment) &&
          sameDriver(offer, assignment) &&
          // A keyed offer never takes an assignment of another generation.
          !(
            hasGeneration(offer.dispatchGeneration) &&
            hasGeneration(assignment.dispatchGeneration)
          ),
      )
      .sort((x, y) => {
        const xTime = parseTime(x.acceptedAt);
        const yTime = parseTime(y.acceptedAt);
        if (Number.isFinite(xTime) && Number.isFinite(yTime)) {
          return xTime - yTime;
        }
        return Number.isFinite(xTime) ? -1 : Number.isFinite(yTime) ? 1 : 0;
      });
    const timed = candidates.find((assignment) => {
      const acceptedAt = parseTime(assignment.acceptedAt);
      return (
        Number.isFinite(acceptedAt) &&
        (!Number.isFinite(offeredAt) || acceptedAt >= offeredAt) &&
        (!Number.isFinite(nextOfferedAt) || acceptedAt < nextOfferedAt)
      );
    });
    if (timed) {
      take(offer, timed);
      continue;
    }
    // A lone untimed assignment is safe only when the driver had one offer.
    if (driverOffers.length !== 1 || candidates.length !== 1) continue;
    const [lone] = candidates;
    const endedAt = parseTime(lone.endedAt);
    if (
      !Number.isFinite(parseTime(lone.acceptedAt)) &&
      !(
        Number.isFinite(endedAt) &&
        Number.isFinite(offeredAt) &&
        endedAt < offeredAt
      )
    ) {
      take(offer, lone);
    }
  }
  return matches;
}

const END_PILLS: Record<string, { label: string; tone: StatusPillTone }> = {
  cancelled: { label: 'Cancelled', tone: 'danger' },
  withdrawn: { label: 'Withdrawn', tone: 'warning' },
  reassigned: { label: 'Reassigned', tone: 'warning' },
  completed: { label: 'Completed', tone: 'success' },
};

const END_EVENT_LABELS: Record<string, string> = {
  cancelled: 'Cancelled',
  withdrawn: 'Withdrew',
  reassigned: 'Reassigned',
  completed: 'Dropped off',
};

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** The API filters inferred arrivals and keeps observed ones, even at start time. */
export function observedWaitSeconds(
  assignment: AdminRideDriverAssignment | undefined,
  waitSeconds = assignment?.driverWaitSeconds,
): number | null {
  if (assignment?.startedByAdmin && !assignment.driverArrivedAt) return null;
  return waitSeconds ?? null;
}

function driverPositionAtStart(
  assignment: AdminRideDriverAssignment,
): DispatchLifecycleEvent | null {
  const latitude = finiteOrNull(assignment.driverAtStartLatitude);
  const longitude = finiteOrNull(assignment.driverAtStartLongitude);
  const at = assignment.driverAtStartCapturedAt;
  const captured = parseTime(at);
  if (
    latitude === null || Math.abs(latitude) > 90 ||
    longitude === null || Math.abs(longitude) > 180 ||
    (latitude === 0 && longitude === 0) ||
    !at || !Number.isFinite(captured) ||
    captured < parseTime(assignment.acceptedAt) ||
    captured > parseTime(assignment.pickupAt)
  ) return null;

  const source = assignment.driverAtStartSource?.trim();
  return {
    key: 'driver-position',
    label: source ? `Driver position (${source === 'rest' ? 'REST' : source})` : 'Driver position',
    at,
    latitude,
    longitude,
    automatic: false,
  };
}

/**
 * The Outcome cell content of an accepted offer: `Accepted` then how the
 * assignment ended (nothing while it is active), with the assignment's
 * recorded milestones. A completed legacy assignment can still show a
 * pickup row with missing time and place.
 */
export function buildDispatchOfferLifecycle(
  assignment: AdminRideDriverAssignment,
): DispatchOfferLifecycle {
  const status = (assignment.status ?? '').trim().toLowerCase();
  const end = END_PILLS[status];
  const pills: DispatchLifecyclePill[] = [
    { key: 'accepted', label: 'Accepted', tone: 'info' },
    ...(end ? [{ key: status, ...end }] : []),
  ];

  const events: DispatchLifecycleEvent[] = [
    {
      key: 'accept',
      label: 'Accepted',
      at: assignment.acceptedAt ?? null,
      latitude: finiteOrNull(assignment.acceptedLatitude),
      longitude: finiteOrNull(assignment.acceptedLongitude),
      automatic: false,
    },
  ];

  if (assignment.driverArrivedAt) {
    events.push({
      key: 'arrived',
      label: 'Driver arrived',
      at: assignment.driverArrivedAt,
      latitude: null,
      longitude: null,
      automatic: false,
    });
  }

  const hasPickupEvidence =
    Boolean(assignment.pickupAt) ||
    finiteOrNull(assignment.pickupLatitude) !== null ||
    finiteOrNull(assignment.pickupLongitude) !== null ||
    Boolean(assignment.automaticPickup);
  if (assignment.startedByAdmin) {
    events.push({
      key: 'admin-start',
      label: 'Started by admin',
      at: assignment.pickupAt ?? null,
      latitude: null,
      longitude: null,
      automatic: false,
    });
    const position = driverPositionAtStart(assignment);
    if (position) events.push(position);
  } else if (hasPickupEvidence || status === 'completed') {
    events.push({
      key: 'pickup',
      label: 'Picked up',
      at: assignment.pickupAt ?? null,
      latitude: finiteOrNull(assignment.pickupLatitude),
      longitude: finiteOrNull(assignment.pickupLongitude),
      automatic: Boolean(assignment.automaticPickup),
    });
  }

  if (end) {
    const completed = status === 'completed';
    events.push({
      key: 'end',
      label: END_EVENT_LABELS[status] ?? end.label,
      at: assignment.endedAt ?? null,
      latitude: finiteOrNull(
        completed ? assignment.completedLatitude : assignment.cancelledLatitude,
      ),
      longitude: finiteOrNull(
        completed
          ? assignment.completedLongitude
          : assignment.cancelledLongitude,
      ),
      automatic: completed && Boolean(assignment.automaticDropoff),
    });
  }

  return { pills, events };
}

/** Event time as `DD-MM-YYYY, HH:mm:ss`, or `—` when it is unknown. */
export function formatDispatchLifecycleEventTime(
  at: string | null | undefined,
): string {
  return formatDate(at);
}
