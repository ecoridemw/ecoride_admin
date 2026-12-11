import type {
  AdminLiveRide,
  AdminRideDispatchOffer,
  AdminRideDriverAssignment,
} from '../api.ts';
import type { StatusPillTone } from '../components/status-pill.tsx';
import { normalizeDriverAssignments } from './multi-driver-ride-details.ts';

export type DispatchLifecyclePill = {
  key: string;
  label: string;
  tone: StatusPillTone;
};

export type DispatchLifecycleEvent = {
  key: 'accept' | 'pickup' | 'end';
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

/**
 * Pairs each accepted dispatch offer with the driver assignment it produced.
 * Offers carry no dispatch generation, so a driver's accepted offers and
 * assignments are matched in time order: each offer takes that driver's
 * earliest unused assignment accepted at or after the offer. An assignment
 * without an acceptance time is taken only when no timed one fits.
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
    });

  for (const { offer } of acceptedOffers) {
    const offeredAt = parseTime(offer.offeredAt);
    const candidates = assignments.filter(
      (assignment) => !used.has(assignment) && sameDriver(offer, assignment),
    );
    const timed = candidates.find((assignment) => {
      const acceptedAt = parseTime(assignment.acceptedAt);
      return (
        Number.isFinite(acceptedAt) &&
        (!Number.isFinite(offeredAt) || acceptedAt >= offeredAt)
      );
    });
    const match =
      timed ??
      candidates.find(
        (assignment) => !Number.isFinite(parseTime(assignment.acceptedAt)),
      );
    if (match) {
      used.add(match);
      matches.set(offer.offerId, match);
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

/**
 * The Outcome cell content of an accepted offer: `Accepted` then how the
 * assignment ended (nothing while it is active), and the accept, pickup and
 * end events with their time and place. Pickup and end appear only once the
 * assignment reached them; missing C3 fields render as `—`.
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

  if (assignment.pickupAt || status === 'completed') {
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
