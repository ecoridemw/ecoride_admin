import { describe, expect, it } from 'vitest';
import {
  formatHotspotPeriodChange,
  getHotspotComparisonValues,
  getPreviousHotspotRequest,
} from './hotspot-period-comparison';

describe('hotspot period comparison', () => {
  it('uses an adjacent inclusive period of equal length with identical filters', () => {
    const selected = {
      startDate: '2024-03-01',
      endDate: '2024-03-08',
      metric: 'avg_earnings',
      demandType: 'combined',
      resolution: 9,
      city: 'lilongwe',
    } as const;
    expect(getPreviousHotspotRequest(selected)).toEqual({
      ...selected,
      startDate: '2024-02-22',
      endDate: '2024-02-29',
    });
  });

  it('supports a one-day period across the year boundary', () => {
    expect(
      getPreviousHotspotRequest({
        startDate: '2026-01-01',
        endDate: '2026-01-01',
      }),
    ).toEqual({ startDate: '2025-12-31', endDate: '2025-12-31' });
  });

  it('skips incomplete, reversed and invalid calendar dates', () => {
    expect(getPreviousHotspotRequest({ endDate: '2026-03-03' })).toBeNull();
    expect(
      getPreviousHotspotRequest({
        startDate: '2026-03-03',
        endDate: '2026-03-02',
      }),
    ).toBeNull();
    expect(
      getPreviousHotspotRequest({
        startDate: '2026-02-29',
        endDate: '2026-03-02',
      }),
    ).toBeNull();
  });

  it('matches raw values by H3 and preserves missing and zero baselines', () => {
    const previous = getHotspotComparisonValues([
      { h3Index: 'another-zone', rawValue: 10 },
      { h3Index: 'matching-zone', rawValue: 80 },
      { h3Index: 'empty-zone', rawValue: 0 },
    ]);
    expect(
      formatHotspotPeriodChange(100, previous.get('matching-zone')),
    ).toEqual({ text: '+25%', tone: 'positive' });
    expect(
      formatHotspotPeriodChange(60, previous.get('matching-zone')),
    ).toEqual({ text: '-25%', tone: 'negative' });
    expect(
      formatHotspotPeriodChange(80, previous.get('matching-zone')).text,
    ).toBe('0%');
    expect(
      formatHotspotPeriodChange(0, previous.get('matching-zone')).text,
    ).toBe('-100%');
    expect(
      formatHotspotPeriodChange(4, previous.get('missing-zone')).text,
    ).toBe('No baseline');
    expect(formatHotspotPeriodChange(4, previous.get('empty-zone')).text).toBe(
      'From zero',
    );
    expect(formatHotspotPeriodChange(0, previous.get('empty-zone')).text).toBe(
      'No change',
    );
  });
});
