import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DriverPromotionCampaign } from '../api';
import { getAdminPeriodBounds } from './admin-periods';
import { getSearchItems } from './search-registry';
import {
  changeDriverPromotionKind,
  driverPromotionForm,
  driverPromotionIcon,
  driverPromotionListState,
  driverPromotionMetrics,
  validateDriverPromotion,
  driverPromotionSettlementDates,
  driverPromotionStatuses,
  filterDriverPromotions,
  finishDriverPromotionAttempt,
  hasDriverPromotionAttempt,
  readDriverPromotionDraft,
  rememberDriverPromotionAttempt,
  writeDriverPromotionDraft,
  isDriverPromotionRevisionStale,
} from './driver-promotions';

const scheduled: DriverPromotionCampaign = {
  campaignId: 'SHORT-DEC',
  kind: 'shortRidesChampion',
  status: 'scheduled',
  title: 'Short Rides Champion',
  description: 'Reward for short trips',
  icon: 'trophy',
  startsOn: '2026-12-16',
  endsOn: '2026-12-18',
  cutoffLocalTime: '22:00',
  paymentLocalTime: '00:30',
  exclusiveDistanceLimitMeters: 4000,
  minimumCompletedRides: 3,
  rewardAmount: 25000,
  budgetAmount: 75000,
  postedAwards: 3,
  creditedAmount: 75000,
  periodPostedAwards: 1,
  periodCreditedAmount: 25000,
  revisionId: 'synthetic-revision',
  editable: true,
  enabled: true,
  pauseSettlement: false,
};
const draft: DriverPromotionCampaign = {
  ...scheduled,
  campaignId: 'MOST-DEC',
  status: 'draft',
  kind: 'mostRides',
  title: 'Most rides',
  description: 'Reward for most rides',
  startsOn: null,
  exclusiveDistanceLimitMeters: null,
  budgetAmount: null,
  postedAwards: 0,
  creditedAmount: 0,
  periodPostedAwards: 0,
  periodCreditedAmount: 0,
};
const filters = { search: '', status: 'all', from: '', through: '' };

describe('Driver Promotions list', () => {
  it('labels all campaign states using the campaign status', () => {
    expect(driverPromotionStatuses).toEqual({
      active: 'Active',
      draft: 'Draft',
      ended: 'Ended',
      paused: 'Paused',
      scheduled: 'Scheduled',
    });
  });

  it('uses approved campaign glyphs for identifiers and missing icons', () => {
    expect(driverPromotionIcon({ ...scheduled, icon: 'trophy' })).toBe('🏆');
    expect(driverPromotionIcon({ ...draft, icon: 'route' })).toBe('🚕');
    expect(driverPromotionIcon({ ...scheduled, icon: 'unknown' })).toBe('🏆');
    expect(driverPromotionIcon({ ...draft, icon: null })).toBe('🚕');
  });

  it('distinguishes invalid settlement ranges from query loading', () => {
    const bounds = getAdminPeriodBounds({
      preset: 'custom',
      from: '2026-12-19',
      to: '2026-12-18',
    });
    expect(driverPromotionListState(bounds, 'pending')).toBe('invalidPeriod');
    expect(driverPromotionListState(bounds, 'success')).toBe('invalidPeriod');
    expect(driverPromotionListState({}, 'pending')).toBe('pending');
    expect(driverPromotionListState({}, 'success')).toBe('success');
  });

  it('combines case-insensitive search, status and inclusive start-date bounds', () => {
    const campaigns = [scheduled, draft];
    expect(filterDriverPromotions(campaigns, filters)).toEqual(campaigns);
    expect(
      filterDriverPromotions(campaigns, {
        search: ' TRIPS ',
        from: '2026-12-16',
        through: '2026-12-16',
        status: 'scheduled',
      }),
    ).toEqual([scheduled]);
    expect(
      filterDriverPromotions(campaigns, {
        ...filters,
        search: 'short-dec',
        status: 'draft',
      }),
    ).toEqual([]);
    expect(
      filterDriverPromotions(campaigns, { ...filters, through: '2026-12-15' }),
    ).toEqual([]);
  });

  it('uses inclusive Blantyre dates and keeps period credits separate from total budget usage', () => {
    expect(
      driverPromotionSettlementDates(
        getAdminPeriodBounds({
          preset: 'custom',
          from: '2026-12-18',
          to: '2026-12-18',
        }),
      ),
    ).toEqual({ settledFrom: '2026-12-18', settledThrough: '2026-12-18' });
    expect(driverPromotionMetrics([scheduled, draft])).toEqual({
      active: 0,
      ended: 0,
      scheduled: 1,
      posted: 1,
      credited: 25000,
      budget: 75000,
      unspent: 0,
    });
  });

  it('exposes search only in the Super Admin operations portal', () => {
    const route = (
      corporate: boolean,
      user?: Parameters<typeof getSearchItems>[1],
    ) =>
      getSearchItems(corporate, user).some(
        ({ path }) => path === '/driver-promotions',
      );
    expect(route(false, { adminRole: 'super_admin' })).toBe(true);
    expect(route(false, { adminRole: 'admin' })).toBe(false);
    expect(route(false)).toBe(false);
    expect(route(true, { adminRole: 'super_admin' })).toBe(false);
  });
});

describe('Driver Promotions editor', () => {
  it('serializes the exclusive cap in whole metres and drops it when the kind changes', () => {
    const form = { ...driverPromotionForm(scheduled), distanceKm: '4.003' };
    expect(
      validateDriverPromotion(form).draft?.exclusiveDistanceLimitMeters,
    ).toBe(4003);
    expect(validateDriverPromotion(form).draft?.icon).toBe('trophy');
    const mostRides = changeDriverPromotionKind(form, 'mostRides');
    expect(validateDriverPromotion(mostRides).draft?.icon).toBe('route');
    expect(validateDriverPromotion(mostRides).draft).not.toHaveProperty(
      'exclusiveDistanceLimitMeters',
    );
    expect(
      changeDriverPromotionKind(mostRides, 'shortRidesChampion').distanceKm,
    ).toBe('');
    expect(
      validateDriverPromotion({ ...form, distanceKm: '4.0001' }).errors
        .distanceKm,
    ).toBeTruthy();
  });

  it('treats a replaced or concurrently created revision as stale', () => {
    expect(isDriverPromotionRevisionStale('reviewed', 'current')).toBe(true);
    expect(isDriverPromotionRevisionStale(null, 'current')).toBe(true);
    expect(isDriverPromotionRevisionStale('reviewed', null)).toBe(true);
    expect(isDriverPromotionRevisionStale('current', 'current')).toBe(false);
    expect(isDriverPromotionRevisionStale(null, null)).toBe(false);
  });

  it('allows overnight same-date campaigns and enforces calendar and budget boundaries', () => {
    const form = { ...driverPromotionForm(scheduled), endsOn: '2026-12-16' };
    expect(
      validateDriverPromotion({ ...form, budgetAmount: '25000' }).draft
        ?.startsOn,
    ).toBe('2026-12-16');
    expect(
      validateDriverPromotion({ ...form, endsOn: '2026-12-15' }).errors.endsOn,
    ).toBeTruthy();
    expect(
      validateDriverPromotion({ ...form, budgetAmount: '24999' }).errors
        .budgetAmount,
    ).toBeTruthy();
    expect(
      validateDriverPromotion({ ...form, rewardAmount: '25.5' }).errors
        .rewardAmount,
    ).toBeTruthy();
    expect(
      validateDriverPromotion({ ...form, minimumCompletedRides: '0' }).errors
        .minimumCompletedRides,
    ).toBeTruthy();
  });
});

describe('Driver Promotions confirmation recovery', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('clears only the exact submitted draft after a committed attempt', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    const key = 'ecoride_driver_promotion_draft:admin-one:create';
    const draft = {
      form: driverPromotionForm(scheduled),
      expectedRevisionId: 'original',
      token: 'submitted',
    };
    writeDriverPromotionDraft(key, draft);
    rememberDriverPromotionAttempt('admin-one', 'initial', {
      key,
      token: 'submitted',
    });
    expect(hasDriverPromotionAttempt('admin-one', 'initial')).toBe(true);
    expect(hasDriverPromotionAttempt('admin-two', 'initial')).toBe(false);
    expect(finishDriverPromotionAttempt('admin-one', 'initial', false)).toBe(
      'submitted',
    );
    expect(hasDriverPromotionAttempt('admin-one', 'initial')).toBe(false);
    expect(readDriverPromotionDraft(key)).toEqual(draft);

    rememberDriverPromotionAttempt('admin-one', 'attempt', {
      key,
      token: 'submitted',
    });
    expect(
      finishDriverPromotionAttempt('admin-two', 'attempt', true),
    ).toBeUndefined();
    expect(readDriverPromotionDraft(key)).toEqual(draft);
    expect(finishDriverPromotionAttempt('admin-one', 'attempt', true)).toBe(
      'submitted',
    );
    expect(readDriverPromotionDraft(key)).toBeUndefined();

    writeDriverPromotionDraft(key, draft);
    rememberDriverPromotionAttempt('admin-one', 'older', {
      key,
      token: 'submitted',
    });
    writeDriverPromotionDraft(key, { ...draft, token: 'newer' });
    expect(finishDriverPromotionAttempt('admin-one', 'older', true)).toBe(
      'submitted',
    );
    expect(readDriverPromotionDraft(key)?.token).toBe('newer');
  });
});
