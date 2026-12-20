import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  DriverPromotionCampaign,
  DriverPromotionDefinition,
} from '../api';
import { getAdminPeriodBounds } from './admin-periods';
import { getSearchItems } from './search-registry';
import {
  awardScheduleLabel,
  awardSettlementLabel,
  changeDriverPromotionKind,
  canCreateDriverPromotion,
  driverPromotionEditorFields,
  driverPromotionDefinitionForRow,
  driverPromotionDraftRows,
  driverPromotionRecoveryKey,
  driverPromotionSetupRows,
  driverPromotionForm,
  driverPromotionFormSafetyAction,
  driverPromotionIcon,
  driverPromotionPublicationCopy,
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
  isEditableDriverPromotionDefinition,
  resolveDriverPromotionEditorLink,
  restoreDriverPromotionDraft,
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
describe('daily winner count', () => {
  it.each([1, 3, 5])('includes %i winners in the daily liability', (count) => {
    const form = {
      ...driverPromotionForm(scheduled),
      winnerCount: String(count),
      budgetAmount: String(75000 * count),
    };
    const options = { multipleEnabled: true };
    expect(validateDriverPromotion(form, undefined, options).draft?.winnerCount).toBe(count);
    expect(validateDriverPromotion(
      { ...form, budgetAmount: String(75000 * count - 1) }, undefined, options,
    ).errors.budgetAmount).toBeDefined();
  });

  it.each(['', '0', '1.5', '2147483648'])('rejects invalid count %s', (winnerCount) => {
    const form = { ...driverPromotionForm(scheduled), winnerCount };
    expect(validateDriverPromotion(form, undefined, { multipleEnabled: true }).errors.winnerCount)
      .toBeDefined();
  });

  it('supports older APIs and permits saving multiple places before rollout', () => {
    const form = { ...driverPromotionForm(scheduled), winnerCount: '3', budgetAmount: '225000' };
    expect(driverPromotionForm(scheduled).winnerCount).toBe('1');
    expect(validateDriverPromotion(form).draft?.winnerCount).toBeUndefined();
    const gated = { multipleEnabled: false };
    expect(validateDriverPromotion(form, undefined, gated).errors.winnerCount).toBeDefined();
    expect(validateDriverPromotion({ ...form, enabled: false }, undefined, gated).draft?.winnerCount)
      .toBe(3);
  });
});

describe('Driver Promotion launch push preview', () => {
  it.each([
    ['weekly', 'week', 'Weekly · Friday'],
    ['monthly', 'month', 'Monthly · Day 5'],
    ['yearly', 'year', 'Yearly · 5 February'],
  ] as const)('uses %s in the launch copy and confirmation', (awardCadence, period, label) => {
    const campaign = { ...scheduled, awardCadence, awardDay: 5, awardMonth: awardCadence === 'yearly' ? 2 : null };
    expect(driverPromotionPublicationCopy(driverPromotionForm(campaign))?.body).toContain(`each ${period}.`);
    expect(awardScheduleLabel(campaign)).toBe(label);
    expect(awardSettlementLabel('2028-02-29T19:00:00+02:00')).toBe('29-02-2028, 19:00');
  });

  it('matches the proposed short-trip push copy', () => {
    const form = { ...driverPromotionForm(scheduled), rewardAmount: '15000' };
    expect(driverPromotionPublicationCopy(form, new Date('2026-12-16T12:00:00Z')))
      .toEqual({
        title: 'Short Rides Champion',
        body: 'Compete for MWK 15,000 each day. Complete at least 3 rides under 4 km to qualify.',
      });
  });

  it('uses Malawi dates and omits the distance for unrestricted rides', () => {
    const form = {
      ...driverPromotionForm(scheduled), kind: 'mostRides' as const,
      startsOn: '2026-12-18', minimumCompletedRides: '1',
    };
    expect(driverPromotionPublicationCopy(form, new Date('2026-12-16T22:30:00Z'))?.body)
      .toBe('Compete for MWK 25,000 each day. Complete at least 1 ride to qualify. Starts 18 Dec 2026.');
    expect(driverPromotionPublicationCopy({ ...form, rewardAmount: '' })).toBeUndefined();
  });
});

const shortDefinition = {
  kind: 'shortRidesChampion' as const,
  displayName: 'Short Rides Champion',
  keyPrefix: 'ShortRidesChampion:',
  fields: [
    {
      name: 'announceEnabled',
      key: 'ShortRidesChampion:AnnounceEnabled',
      dataType: 'bool',
    },
    {
      name: 'notifyWinnerEnabled',
      key: 'ShortRidesChampion:NotifyWinnerEnabled',
      dataType: 'bool',
    },
    {
      name: 'reportFareThresholdMwk',
      key: 'ShortRidesChampion:ReportFareThresholdMwk',
      dataType: 'decimal',
    },
    {
      name: 'reportAcceptanceMinutes',
      key: 'ShortRidesChampion:ReportAcceptanceMinutes',
      dataType: 'int',
    },
  ],
  setupStatus: 'configured',
  managementAvailable: true,
  managementUnavailableReason: null,
  admissionStatus: 'enabled',
  settlementStatus: 'available',
  currentRevisionId: scheduled.revisionId,
  currentCampaignId: scheduled.campaignId,
  currentCampaignTitle: scheduled.title,
  hasPastRevisions: true,
  actions: ['manage', 'stop', 'hold'],
} satisfies DriverPromotionDefinition;

const mostDefinition = {
  ...shortDefinition,
  kind: 'mostRides' as const,
  displayName: 'Most rides',
  keyPrefix: 'MostRidesCampaign:',
  fields: [],
  setupStatus: 'unconfigured',
  currentRevisionId: null,
  currentCampaignId: null,
  currentCampaignTitle: null,
  actions: ['setup'],
} satisfies DriverPromotionDefinition;

describe('campaign award terms', () => {
  const definition = {
    ...shortDefinition,
    awardCadenceEnabled: true,
    fields: [
      { name: 'awardCadence', key: 'AwardCadence', dataType: 'string' },
      { name: 'awardDay', key: 'AwardDay', dataType: 'int' },
      { name: 'awardMonth', key: 'AwardMonth', dataType: 'int' },
    ],
  };
  const fields = driverPromotionEditorFields(definition);
  const weekly = {
    ...driverPromotionForm(scheduled),
    awardCadence: 'weekly' as const,
    awardDay: '5',
    startsOn: '2026-12-04',
    endsOn: '2026-12-16',
    paymentLocalTime: '23:00',
    winnerCount: '3',
    budgetAmount: '225000',
  };

  it.each(['mostRides', 'shortRidesChampion'] as const)('budgets three Friday payouts for %s', (kind) => {
    const winners = { multipleEnabled: true };
    const form = { ...weekly, kind };
    const result = validateDriverPromotion(form, fields, winners);
    expect(result.draft).toMatchObject({ awardCadence: 'weekly', awardDay: 5, winnerCount: 3 });
    expect(result.draft).not.toHaveProperty('awardMonth');
    expect(validateDriverPromotion({ ...form, budgetAmount: '224999' }, fields, winners)
      .errors.budgetAmount).toContain('225,000');
  });

  it('requires the gate and a complete catalogue while preserving old daily writes', () => {
    for (const unavailable of [
      shortDefinition,
      { ...definition, awardCadenceEnabled: false },
      { ...definition, fields: definition.fields.slice(0, 2) },
    ]) {
      const legacy = driverPromotionEditorFields(unavailable);
      expect(validateDriverPromotion(weekly, legacy).errors.awardCadence).toBeTruthy();
      expect(validateDriverPromotion(driverPromotionForm(scheduled), legacy).draft)
        .not.toHaveProperty('awardCadence');
    }
    const daily = validateDriverPromotion(driverPromotionForm(scheduled), fields).draft;
    expect(daily?.awardCadence).toBe('daily');
    expect(daily).not.toHaveProperty('awardDay');
    expect(daily).not.toHaveProperty('awardMonth');
  });

  it('round trips yearly terms and keeps a safety action separate', () => {
    const form = driverPromotionForm({
      ...scheduled, awardCadence: 'yearly', awardDay: 29, awardMonth: 2, paymentLocalTime: '23:00',
    });
    expect(validateDriverPromotion(form, fields).draft).toMatchObject({
      awardCadence: 'yearly', awardDay: 29, awardMonth: 2,
    });
    expect(driverPromotionFormSafetyAction(form, { ...form, pauseSettlement: true })).toBe('hold');
    expect(validateDriverPromotion({ ...form, awardDay: '30' }, fields).errors.awardDay).toBeTruthy();
  });
});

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
    expect(filterDriverPromotions(campaigns, { ...filters, status: [] })).toEqual(campaigns);
    expect(
      filterDriverPromotions(campaigns, { ...filters, status: ['scheduled', 'draft'] }),
    ).toEqual(campaigns);
    expect(
      filterDriverPromotions(campaigns, { ...filters, status: ['scheduled', 'active'] }),
    ).toEqual([scheduled]);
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
  it('binds manage to the approved campaign and preselects a genuinely unconfigured kind', () => {
    const definitions = [shortDefinition, mostDefinition];
    expect(
      resolveDriverPromotionEditorLink(
        'shortRidesChampion',
        'manage',
        definitions,
        [scheduled],
      ),
    ).toEqual({ mode: 'edit', campaign: scheduled });
    expect(
      resolveDriverPromotionEditorLink(
        'shortRidesChampion',
        'manage',
        definitions,
        [
          { ...scheduled, revisionId: 'stale' },
          { ...scheduled, campaignId: 'other-campaign' },
        ],
      ),
    ).toBeUndefined();
    expect(
      resolveDriverPromotionEditorLink('mostRides', 'setup', definitions, []),
    ).toEqual({ mode: 'create', kind: 'mostRides' });
    expect(
      resolveDriverPromotionEditorLink(
        'shortRidesChampion',
        'setup',
        definitions,
        [scheduled],
      ),
    ).toBeUndefined();
    expect(
      canCreateDriverPromotion(shortDefinition, [
        { ...scheduled, enabled: false },
      ]),
    ).toBe(true);
    expect(canCreateDriverPromotion(shortDefinition, [scheduled])).toBe(false);
    expect(
      isEditableDriverPromotionDefinition({
        ...mostDefinition,
        managementAvailable: false,
      }),
    ).toBe(false);
    expect(
      isEditableDriverPromotionDefinition({
        ...mostDefinition,
        kind: 'anotherCampaign',
      }),
    ).toBe(false);
  });

  it('routes safety actions for damaged settings with no editable campaign or revision', () => {
    const invalid = {
      ...shortDefinition,
      setupStatus: 'invalid',
      currentCampaignId: null,
      currentRevisionId: null,
      actions: ['manage', 'stop', 'hold'],
    } satisfies DriverPromotionDefinition;
    const kind = invalid.kind;
    expect(
      resolveDriverPromotionEditorLink(kind, 'stop', [invalid], []),
    ).toEqual({
      mode: 'safety',
      kind,
      action: 'stop',
      expectedRevisionId: null,
    });
    expect(
      resolveDriverPromotionEditorLink(kind, 'hold', [invalid], []),
    ).toEqual({
      mode: 'safety',
      kind,
      action: 'hold',
      expectedRevisionId: null,
    });
    expect(
      resolveDriverPromotionEditorLink(kind, 'hold', [shortDefinition], []),
    ).toEqual({
      mode: 'safety',
      kind,
      action: 'hold',
      expectedRevisionId: scheduled.revisionId,
    });
    expect(
      resolveDriverPromotionEditorLink(kind, 'manage', [invalid], []),
    ).toBeUndefined();
    expect(
      resolveDriverPromotionEditorLink(kind, 'setup', [invalid], []),
    ).toBeUndefined();
    expect(
      resolveDriverPromotionEditorLink(
        kind,
        'stop',
        [{ ...invalid, actions: [] }],
        [],
      ),
    ).toBeUndefined();
  });

  it('keeps save-only safety changes scoped to one setting', () => {
    const approved = driverPromotionForm(scheduled);
    expect(
      driverPromotionFormSafetyAction(approved, {
        ...approved,
        enabled: false,
      }),
    ).toBe('stop');
    expect(
      driverPromotionFormSafetyAction(approved, {
        ...approved,
        pauseSettlement: true,
      }),
    ).toBe('hold');
    expect(
      driverPromotionFormSafetyAction(approved, {
        ...approved,
        enabled: false,
        pauseSettlement: true,
      }),
    ).toBeUndefined();
    expect(
      driverPromotionFormSafetyAction(approved, {
        ...approved,
        enabled: false,
        announceEnabled: true,
      }),
    ).toBeUndefined();
  });

  it('retains a recovered edit revision and rejects a different campaign in the local draft', () => {
    const stored = {
      form: driverPromotionForm(scheduled),
      expectedRevisionId: 'older-revision',
    };
    expect(
      restoreDriverPromotionDraft(stored, scheduled, [scheduled.kind]),
    ).toBe(stored);
    expect(
      restoreDriverPromotionDraft(
        stored,
        { ...scheduled, campaignId: 'different' },
        [scheduled.kind],
      ),
    ).toBeUndefined();
    expect(
      restoreDriverPromotionDraft(stored, undefined, ['mostRides']),
    ).toBeUndefined();
  });

  it('serializes supported optional settings and omits undeclared and unset options', () => {
    const fields = driverPromotionEditorFields(shortDefinition);
    const form = driverPromotionForm({
      ...scheduled,
      announceEnabled: false,
      notifyWinnerEnabled: true,
      reportFareThresholdMwk: 15000.25,
      reportAcceptanceMinutes: 12,
    });
    expect(validateDriverPromotion(form, fields).draft).toMatchObject({
      announceEnabled: false,
      notifyWinnerEnabled: true,
      reportFareThresholdMwk: 15000.25,
      reportAcceptanceMinutes: 12,
    });
    expect(
      validateDriverPromotion(form, driverPromotionEditorFields(mostDefinition))
        .draft,
    ).not.toHaveProperty('announceEnabled');
    expect(
      validateDriverPromotion(driverPromotionForm(scheduled), fields).draft,
    ).not.toHaveProperty('reportFareThresholdMwk');
    expect(
      validateDriverPromotion({ ...form, reportFareThresholdMwk: '' }, fields)
        .errors.reportFareThresholdMwk,
    ).toBeTruthy();
    expect(
      validateDriverPromotion(
        { ...form, reportAcceptanceMinutes: '10.5' },
        fields,
      ).errors.reportAcceptanceMinutes,
    ).toBeTruthy();
  });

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
  it('recovers older browser edits with one winner and the same revision and token', () => {
    const { winnerCount, awardCadence, awardDay, awardMonth, ...oldForm } = driverPromotionForm(scheduled);
    expect([awardCadence, awardDay, awardMonth]).toEqual(['daily', '', '']);
    expect(winnerCount).toBe('1');
    const payload = {
      form: { ...oldForm, title: 'Unsynced campaign title' },
      expectedRevisionId: 'existing-revision',
      token: 'existing-recovery-token',
    };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(payload) });
    expect(readDriverPromotionDraft('legacy-draft')).toEqual({
      ...payload,
      form: { ...payload.form, winnerCount: '1', awardCadence: 'daily', awardDay: '', awardMonth: '' },
    });
  });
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

describe('Driver promotion tabs', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pairs only the current revision and keeps setup outside campaign totals', () => {
    const definitions = [shortDefinition, mostDefinition];
    expect(driverPromotionSetupRows(definitions, [scheduled])).toEqual([
      mostDefinition,
    ]);
    expect(driverPromotionDefinitionForRow(definitions, scheduled)).toBe(
      shortDefinition,
    );
    expect(
      driverPromotionDefinitionForRow(definitions, {
        ...scheduled,
        revisionId: 'past',
      }),
    ).toBeUndefined();
    const invalid = { ...shortDefinition, setupStatus: 'invalid' as const };
    expect(driverPromotionSetupRows([invalid], [scheduled])).toEqual([]);
    expect(driverPromotionSetupRows([invalid], [])).toEqual([invalid]);
  });

  it('merges local edits into a saved campaign and isolates create and setup by administrator', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    const campaign = { ...scheduled, status: 'draft' as const };
    const local = {
      form: driverPromotionForm(campaign),
      expectedRevisionId: 'previous',
    };
    const key = driverPromotionRecoveryKey('one', campaign.kind, campaign);
    writeDriverPromotionDraft(key, local);
    writeDriverPromotionDraft('ecoride_driver_promotion_draft:one:create', {
      ...local,
      form: driverPromotionForm(),
    });
    writeDriverPromotionDraft(
      'ecoride_driver_promotion_draft:one:create:mostRides',
      {
        ...local,
        form: { ...driverPromotionForm(), kind: 'mostRides' },
      },
    );
    const rows = driverPromotionDraftRows('one', [campaign]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ campaign, browser: true });
    expect(rows[2]).toMatchObject({ kind: 'mostRides', preselected: true });
    expect(driverPromotionDraftRows('two', [campaign])).toMatchObject([
      { browser: false },
    ]);
    expect(driverPromotionDraftRows('one', [scheduled])[0].browser).toBe(true);
    writeDriverPromotionDraft(key, null);
    expect(driverPromotionDraftRows('one', [scheduled])).toHaveLength(2);
  });
});
