import { describe, expect, it } from 'vitest';
import { deactivatedDriverCount, otherViewHint } from './driver-directory';

const driver = (changes = {}) => ({
  isActive: true,
  approvalStatus: 'approved',
  isAccessRestricted: false,
  ...changes,
});

describe('deactivatedDriverCount', () => {
  it('uses the number of the API', () => {
    // The 17 drivers that are missing are rejected and have an active account.
    expect(
      deactivatedDriverCount({
        totalDrivers: 150,
        activeDrivers: 113,
        deactivatedDriversCount: 20,
      }),
    ).toBe(20);
  });

  it('shows 0 when the API says 0', () => {
    expect(
      deactivatedDriverCount({
        totalDrivers: 130,
        activeDrivers: 113,
        deactivatedDriversCount: 0,
      }),
    ).toBe(0);
  });

  it('calculates the number for an API that does not send it', () => {
    expect(
      deactivatedDriverCount({ totalDrivers: 150, activeDrivers: 130 }),
    ).toBe(20);
    expect(
      deactivatedDriverCount({ totalDrivers: 130, activeDrivers: 130 }),
    ).toBe(0);
    expect(
      deactivatedDriverCount({ totalDrivers: 129, activeDrivers: 130 }),
    ).toBe(0);
  });
});

describe('otherViewHint', () => {
  it('names the tab of a rejected driver with an active account', () => {
    expect(
      otherViewHint([driver({ approvalStatus: 'rejected' })], 'active'),
    ).toBe('Not in Active Drivers. Look in Unrestricted Access.');
  });

  it('names the tab of a closed or restricted driver', () => {
    expect(otherViewHint([driver({ isActive: false })], 'active')).toBe(
      'Not in Active Drivers. Look in Deactivated/Removed.',
    );
    expect(
      otherViewHint([driver({ isAccessRestricted: true })], 'deactivated'),
    ).toBe('Not in Deactivated/Removed. Look in Restricted Access.');
  });

  it('names an active driver in Active Drivers', () => {
    expect(otherViewHint([driver()], 'flagged')).toBe(
      'Not in Flagged Drivers. Look in Active Drivers.',
    );
  });

  it('names every tab once when the search finds several drivers', () => {
    expect(
      otherViewHint(
        [
          driver({ approvalStatus: 'rejected' }),
          driver({ approvalStatus: 'pending_approval' }),
          driver({ isActive: false }),
        ],
        'active',
      ),
    ).toBe(
      'Not in Active Drivers. Look in Unrestricted Access or Deactivated/Removed.',
    );
  });

  it('says nothing when the search finds nobody', () => {
    expect(otherViewHint([], 'active')).toBeUndefined();
  });

  it('never sends you to the tab that is open', () => {
    expect(otherViewHint([driver()], 'active')).toBeUndefined();
    expect(
      otherViewHint([driver({ isActive: false })], 'deactivated'),
    ).toBeUndefined();
  });
});
