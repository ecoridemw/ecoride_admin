import { describe, expect, it } from 'vitest';
import {
  awardScheduleErrors,
  changeAwardCadence,
  driverPromotionSchedule,
} from './driver-promotion-schedule';

const friday = {
  startsOn: '2026-12-04',
  endsOn: '2026-12-16',
  awardCadence: 'weekly' as const,
  awardDay: '5',
  awardMonth: '',
  cutoffLocalTime: '18:00',
  paymentLocalTime: '19:00',
};

// Calendar fixtures shared with the API's DriverCampaignCalendarTests.
describe('Blantyre award dates', () => {
  it('pays the final Wednesday interval on Friday', () => {
    expect(driverPromotionSchedule(friday)).toEqual({
      awardCount: 3,
      firstSettlementLocal: '2026-12-04 19:00',
      lastSettlementLocal: '2026-12-18 19:00',
    });
    expect(
      driverPromotionSchedule({
        ...friday,
        endsOn: '2026-12-11',
        paymentLocalTime: '18:00',
      }),
    ).toMatchObject({ awardCount: 2, lastSettlementLocal: '2026-12-11 18:00' });
  });

  it('skips a midnight opening but pays the nonempty same-day interval', () => {
    expect(
      driverPromotionSchedule({
        ...friday,
        endsOn: friday.startsOn,
        cutoffLocalTime: '00:00',
      }),
    ).toEqual({
      awardCount: 1,
      firstSettlementLocal: '2026-12-11 19:00',
      lastSettlementLocal: '2026-12-11 19:00',
    });
  });

  it.each([
    ['1', '2026-12-07'],
    ['7', '2026-12-06'],
  ])('uses ISO weekday %s', (awardDay, date) => {
    expect(
      driverPromotionSchedule({ ...friday, awardDay, endsOn: '2026-12-05' }),
    ).toMatchObject({ awardCount: 1, firstSettlementLocal: date + ' 19:00' });
  });

  it('restores the 31st after a short month', () => {
    const monthly = {
      ...friday,
      awardCadence: 'monthly' as const,
      awardDay: '31',
      startsOn: '2028-01-01',
      endsOn: '2028-04-30',
    };
    expect(driverPromotionSchedule(monthly)).toEqual({
      awardCount: 4,
      firstSettlementLocal: '2028-01-31 19:00',
      lastSettlementLocal: '2028-04-30 19:00',
    });
    expect(
      driverPromotionSchedule({
        ...monthly,
        startsOn: '2028-02-01',
        endsOn: '2028-03-31',
      }),
    ).toEqual({
      awardCount: 2,
      firstSettlementLocal: '2028-02-29 19:00',
      lastSettlementLocal: '2028-03-31 19:00',
    });
  });

  it('clamps leap day without losing it and pays the partial final year', () => {
    const yearly = {
      ...friday,
      startsOn: '2026-03-01',
      endsOn: '2028-10-14',
      awardCadence: 'yearly' as const,
      awardDay: '29',
      awardMonth: '2',
    };
    expect(driverPromotionSchedule(yearly)).toEqual({
      awardCount: 3,
      firstSettlementLocal: '2027-02-28 19:00',
      lastSettlementLocal: '2029-02-28 19:00',
    });
    expect(
      driverPromotionSchedule({ ...yearly, endsOn: '2028-02-29' })
        ?.lastSettlementLocal,
    ).toBe('2028-02-29 19:00');
    expect(changeAwardCadence(yearly, 'daily')).toMatchObject({
      awardDay: '',
      awardMonth: '',
    });
  });

  it('preserves daily rollover at midnight and after a late cutoff', () => {
    const daily = {
      ...changeAwardCadence(friday, 'daily'),
      endsOn: '2026-12-05',
      paymentLocalTime: '12:00',
    };
    for (const cutoffLocalTime of ['18:00', '00:00']) {
      expect(driverPromotionSchedule({ ...daily, cutoffLocalTime })).toEqual({
        awardCount: 2,
        firstSettlementLocal: '2026-12-05 12:00',
        lastSettlementLocal: '2026-12-06 12:00',
      });
    }
  });

  it.each([
    { awardDay: '' },
    { awardDay: '8' },
    { awardDay: '2.5' },
    { awardDay: '0' },
    { awardMonth: '1' },
    { paymentLocalTime: '17:59' },
    { awardCadence: 'daily' as const },
    { awardCadence: 'monthly' as const, awardDay: '32' },
    { awardCadence: 'yearly' as const, awardMonth: '4', awardDay: '31' },
    { awardCadence: 'yearly' as const, awardMonth: '2', awardDay: '30' },
    { awardCadence: 'yearly' as const, awardMonth: '13' },
  ])('rejects incompatible terms %j', (fields) => {
    const form = { ...friday, ...fields };
    expect(awardScheduleErrors(form)).not.toEqual({});
    expect(driverPromotionSchedule(form)).toBeNull();
  });

  it('rejects a payout past the last representable date', () => {
    expect(
      driverPromotionSchedule({
        ...friday,
        startsOn: '9999-12-31',
        endsOn: '9999-12-31',
        awardCadence: 'yearly',
        awardDay: '1',
        awardMonth: '1',
      }),
    ).toBeNull();
  });
});
