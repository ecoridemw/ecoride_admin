import { describe, expect, it } from 'vitest';
import {
  getAdminCustomPresetRange,
  getAdminPeriodBounds,
} from './admin-periods';
import { dateInBusinessTimezone } from './corporate-reporting';

describe('Admin custom periods', () => {
  it.each([
    [3, '2026-12-08'],
    [7, '2026-12-04'],
    [30, '2026-11-11'],
    [90, '2026-09-12'],
    [180, '2026-06-14'],
  ] as const)('includes today in a %i-day preset', (days, from) => {
    expect(getAdminCustomPresetRange(days, '2026-12-10')).toEqual({
      preset: 'custom',
      from,
      to: '2026-12-10',
    });
  });

  it('rolls at midnight in Malawi', () => {
    expect(dateInBusinessTimezone(new Date('2025-12-31T21:59:59.999Z'))).toBe(
      '2025-12-31',
    );
    const today = dateInBusinessTimezone(new Date('2025-12-31T22:00:00.000Z'));
    expect(getAdminCustomPresetRange(3, today)).toMatchObject({
      from: '2025-12-30',
      to: '2026-01-01',
    });
  });

  it('includes leap day across a month boundary', () => {
    expect(getAdminCustomPresetRange(3, '2024-03-01').from).toBe('2024-02-28');
  });

  it('uses the following midnight as the exclusive upper bound for a same-day range', () => {
    expect(
      getAdminPeriodBounds({
        preset: 'custom',
        from: '2026-12-10',
        to: '2026-12-10',
      }),
    ).toEqual({
      fromUtc: '2026-12-09T22:00:00.000Z',
      toUtc: '2026-12-10T22:00:00.000Z',
    });
  });

  it('preserves existing one-sided bounds', () => {
    expect(
      getAdminPeriodBounds({ preset: 'custom', from: '', to: '2026-12-10' }),
    ).toEqual({
      fromUtc: undefined,
      toUtc: '2026-12-10T22:00:00.000Z',
    });
    expect(
      getAdminPeriodBounds({ preset: 'custom', from: '2026-12-10', to: '' }),
    ).toEqual({
      fromUtc: '2026-12-09T22:00:00.000Z',
      toUtc: undefined,
    });
  });
});
