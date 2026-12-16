import { describe, expect, it } from 'vitest';
import { getRidePassengerDisplay } from './ride-passenger-display';

describe('getRidePassengerDisplay', () => {
  it.each([
    [true, 1, null, false, null],
    [true, 2, null, true, 'and 1 other'],
    [true, 3, null, true, 'and 2 others'],
    [false, 1, 'Zione Mbewe', false, 'for Zione Mbewe'],
    [false, 1, ' ', false, 'for 1 passenger'],
    [false, 2, null, true, 'for others'],
  ] as const)(
    'formats bookingRiderTravels=%s with %i active',
    (
      bookingRiderTravels,
      activePassengerCount,
      solePassengerName,
      isGroup,
      rosterLabel,
    ) => {
      expect(
        getRidePassengerDisplay({
          bookingRiderTravels,
          activePassengerCount,
          solePassengerName,
        }),
      ).toEqual({
        isGroup,
        bookedForOthers: !bookingRiderTravels,
        rosterLabel,
      });
    },
  );

  it.each([0, -1, 1.5])(
    'hides controls for %i active passengers',
    (activePassengerCount) => {
      expect(
        getRidePassengerDisplay({
          bookingRiderTravels: false,
          activePassengerCount,
          solePassengerName: null,
        }),
      ).toEqual({ isGroup: false, bookedForOthers: false, rosterLabel: null });
    },
  );

  it('keeps the booking rider display on older or empty summary payloads', () => {
    const fallback = {
      isGroup: false,
      bookedForOthers: false,
      rosterLabel: null,
    };
    expect(getRidePassengerDisplay()).toEqual(fallback);
    expect(getRidePassengerDisplay(null)).toEqual(fallback);
  });
});
