import { describe, expect, it } from 'vitest';
import {
  championSchedule,
  formatChampionLocalDateTime,
  reviewChampionRows,
  validateChampionValue,
} from './short-rides-champion';

const validRows = [
  ['Enabled', 'bool', 'true'],
  ['CampaignId', 'string', 'december-pilot'],
  ['StartDate', 'string', '2026-12-16'],
  ['EndDate', 'string', '2026-12-18'],
  ['TimeZone', 'string', 'Africa/Blantyre'],
  ['Currency', 'string', 'MWK'],
  ['DailyPrizeMwk', 'decimal', '25000'],
  ['BudgetMwk', 'decimal', '75000'],
  ['MinCompletedRides', 'int', '3'],
  ['MaxTripDistanceMetersExclusive', 'int', '4000'],
  ['DistanceBasis', 'string', 'accepted_offer_estimate'],
  ['Scope', 'string', 'national'],
  ['TiePolicy', 'string', 'first_to_final_count'],
  ['RideScope', 'string', 'immediate_consumer_normal'],
  ['CountingCutoffLocalTime', 'string', '22:00'],
  ['PaymentLocalTime', 'string', '00:30'],
  ['PauseSettlement', 'bool', 'false'],
  ['AnnounceEnabled', 'bool', 'false'],
  ['NotifyWinnerEnabled', 'bool', 'false'],
  ['ReportFareThresholdMwk', 'decimal', '10000'],
  ['ReportAcceptanceMinutes', 'int', '10'],
].map(([name, dataType, value]) => ({
  key: `ShortRidesChampion:${name}`,
  dataType,
  value,
  isActive: true,
}));

describe('Short Rides Champion schedule review', () => {
  it('closes counting on the labeled CAT date and pays overnight when the payment time is earlier', () => {
    expect(
      championSchedule('2026-12-16', '2026-12-18', '22:00', '00:30'),
    ).toEqual({
      first: {
        start: '2026-12-16 00:00',
        close: '2026-12-16 22:00',
        payment: '2026-12-17 00:30',
      },
      last: {
        start: '2026-12-18 00:00',
        close: '2026-12-18 22:00',
        payment: '2026-12-19 00:30',
      },
    });
    expect(formatChampionLocalDateTime('2026-12-19 00:30')).toBe(
      '19-12-2026, 00:30',
    );
  });

  it('pays the same day at a later time or immediately at an equal time', () => {
    expect(
      championSchedule('2026-12-31', '2026-12-31', '22:00', '23:00')?.first
        .payment,
    ).toBe('2026-12-31 23:00');
    expect(
      championSchedule('2026-12-31', '2026-12-31', '22:00', '22:00')?.first
        .payment,
    ).toBe('2026-12-31 22:00');
  });

  it('treats midnight cutoff as the end of a full labeled day across calendar years', () => {
    expect(
      championSchedule('2026-12-31', '2026-12-31', '00:00', '00:00')?.first,
    ).toEqual({
      start: '2026-12-31 00:00',
      close: '2027-01-01 00:00',
      payment: '2027-01-01 00:00',
    });
    expect(
      championSchedule('2026-12-31', '2026-12-31', '00:00', '00:30')?.first
        .payment,
    ).toBe('2027-01-01 00:30');
  });

  it.each([
    '',
    '7:30',
    '24:00',
    '23:60',
    ' 22:00',
    '22:00 ',
    '22:00\n',
    '22:00:00',
    '٢٢:٠٠',
  ])('rejects malformed CAT time %j for either setting', (time) => {
    for (const name of ['CountingCutoffLocalTime', 'PaymentLocalTime']) {
      expect(
        validateChampionValue(`ShortRidesChampion:${name}`, 'string', time),
      ).toMatch(/HH:mm/);
    }
  });

  it('rejects non-string times, invalid calendar dates, reversed dates and calendar overflow', () => {
    expect(
      validateChampionValue(
        'ShortRidesChampion:PaymentLocalTime',
        'int',
        '22:00',
      ),
    ).toMatch(/string data type/);
    expect(
      championSchedule('2026-02-30', '2026-03-01', '22:00', '00:30'),
    ).toBeNull();
    expect(
      championSchedule('2026-12-18', '2026-12-16', '22:00', '00:30'),
    ).toBeNull();
    expect(
      championSchedule('9999-12-31', '9999-12-31', '22:00', '00:30'),
    ).toBeNull();
  });
});

describe('Short Rides Champion database rules review', () => {
  it('shows capped exposure and derives advance notice from the reviewed terms', () => {
    const review = reviewChampionRows(validRows);
    expect(review.errors).toEqual([]);
    expect(review.dayCount).toBe(3);
    expect(review.liability).toBe(75000n);
    expect(review.notice).toContain('at least 3');
    expect(review.notice).toContain('below 4,000 metres');
    expect(review.notice).toContain('MWK 25,000');
    expect(review.notice).toContain('until 22:00 CAT, exclusive');
    expect(review.notice).toContain('00:30 CAT at or after counting closes');
  });

  it('caps the daily prize at the ledger limit without capping the campaign budget', () => {
    expect(
      validateChampionValue(
        'ShortRidesChampion:DailyPrizeMwk',
        'decimal',
        '9999999999',
      ),
    ).toBeNull();
    expect(
      validateChampionValue(
        'ShortRidesChampion:DailyPrizeMwk',
        'decimal',
        '10000000000',
      ),
    ).toContain('9,999,999,999');
    expect(
      validateChampionValue(
        'ShortRidesChampion:BudgetMwk',
        'decimal',
        '10000000000',
      ),
    ).toBeNull();

    const rows = validRows.map((row) =>
      row.key.endsWith(':DailyPrizeMwk')
        ? { ...row, value: '10000000000' }
        : row,
    );
    const review = reviewChampionRows(rows);
    expect(review.errors.join(' ')).toContain('9,999,999,999');
    expect(review.notice).toBeNull();
  });

  it('rejects over-budget exposure and withholds the notice', () => {
    const rows = validRows.map((row) =>
      row.key.endsWith(':BudgetMwk') ? { ...row, value: '74999' } : row,
    );
    const review = reviewChampionRows(rows);
    expect(review.liability).toBe(75000n);
    expect(review.errors.join(' ')).toContain('exceeds the configured budget');
    expect(review.notice).toBeNull();
  });

  it('uses neither an effective fallback nor the retired grace period for a missing active time', () => {
    const rows = validRows.map((row) =>
      row.key.endsWith(':PaymentLocalTime')
        ? { ...row, isActive: false, effectiveValue: '00:30' }
        : row,
    );
    const review = reviewChampionRows([
      ...rows,
      {
        key: 'ShortRidesChampion:CloseGraceMinutes',
        dataType: 'int',
        value: '30',
        isActive: true,
      },
    ]);
    expect(review.errors.join(' ')).toContain('payment time');
    expect(review.schedule).toBeNull();
    expect(review.notice).toBeNull();
  });

  it('rejects aliases and holds settlement when the active control is missing', () => {
    const rows = validRows.filter(
      (row) => !row.key.endsWith(':PauseSettlement'),
    );
    const review = reviewChampionRows([
      ...rows,
      { ...rows[0], key: 'shortrideschampion:Enabled' },
    ]);
    expect(review.errors.join(' ')).toContain('duplicate keys');
    expect(review.pauseSettlement).toBe(true);
    expect(review.notice).toBeNull();
  });
});
