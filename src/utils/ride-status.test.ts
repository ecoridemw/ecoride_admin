import { describe, expect, it } from 'vitest';
import { getRideStatusPresentation, rideStatusFilterOptions } from './ride-status';

const persistedStatuses = [
  ['pending_payment', 'Pending Payment', 'warning'],
  ['requested', 'Requested', 'neutral'],
  ['scheduled', 'Scheduled', 'brand'],
  ['awaiting_driver_selection', 'Awaiting Driver Selection', 'warning'],
  ['awaiting_rider_payment', 'Awaiting Rider Payment', 'warning'],
  ['queued', 'Queued', 'info'],
  ['accepted', 'Accepted', 'info'],
  ['driver_arriving', 'Driver En Route', 'brand'],
  ['driver_en_route', 'Driver En Route', 'brand'],
  ['driver_arrived', 'Driver Arrived', 'success'],
  ['in_progress', 'In Progress', 'active-ride'],
  ['awaiting_payment', 'Awaiting Payment', 'warning'],
  ['awaiting_additional_payment', 'Awaiting Additional Payment', 'danger'],
  ['completed', 'Completed', 'success'],
  ['cancelled', 'Cancelled', 'danger'],
  ['no_drivers_available', 'No Drivers Available', 'danger'],
  ['expired', 'Expired', 'danger'],
  ['expired_no_driver', 'Expired Without Driver', 'danger'],
] as const;

describe('ride status presentation', () => {
  it.each(persistedStatuses)('renders %s as %s with the %s tone', (status, label, tone) => {
    expect(getRideStatusPresentation(status)).toEqual({ label, tone });
  });

  it('normalizes case and reads unknown statuses without assigning a known tone', () => {
    expect(getRideStatusPresentation(' IN_PROGRESS ')).toEqual({
      label: 'In Progress',
      tone: 'active-ride',
    });
    expect(getRideStatusPresentation('future-ride_stage')).toEqual({
      label: 'Future Ride Stage',
      tone: 'neutral',
    });
    expect(getRideStatusPresentation('constructor').label).toBe('Constructor');
  });
});

describe('ride status filter options', () => {
  it('covers every persisted status, groups en-route aliases and offers Estimated', () => {
    const values = rideStatusFilterOptions.map((option) => option.value);
    expect(values.flatMap((value) => value.split(',')).sort()).toEqual(
      ['all', 'estimated', ...persistedStatuses.map(([status]) => status)].sort(),
    );
    expect(rideStatusFilterOptions.filter(({ label }) => label === 'Driver En Route')).toEqual([
      { value: 'driver_arriving,driver_en_route', label: 'Driver En Route' },
    ]);
  });
});
