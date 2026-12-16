import type { AdminRidePassengerSummary } from '../api';

type RidePassengerDisplay = {
  isGroup: boolean;
  bookedForOthers: boolean;
  rosterLabel: string | null;
};

export function getRidePassengerDisplay(
  summary?: AdminRidePassengerSummary | null,
): RidePassengerDisplay {
  const count = summary?.activePassengerCount ?? 0;
  if (!summary || !Number.isInteger(count) || count < 1) {
    return { isGroup: false, bookedForOthers: false, rosterLabel: null };
  }

  const isGroup = count > 1;
  if (summary.bookingRiderTravels) {
    const additional = count - 1;
    return {
      isGroup,
      bookedForOthers: false,
      rosterLabel: isGroup
        ? `and ${additional} ${additional === 1 ? 'other' : 'others'}`
        : null,
    };
  }

  return {
    isGroup,
    bookedForOthers: true,
    rosterLabel: isGroup
      ? 'for others'
      : `for ${summary.solePassengerName?.trim() || '1 passenger'}`,
  };
}
