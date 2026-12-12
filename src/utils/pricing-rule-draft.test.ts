import { describe, expect, it } from 'vitest';
import {
  discardPricingRuleUpdate,
  pricingRuleEditorDates,
  pricingUpdatesWithoutRule,
  stagePricingRuleDraft,
} from './pricing-rule-draft';

const values = {
  rideType: 'ecoride_fast',
  baseFare: 2000,
  perKmRate: 750,
  perMinuteRate: 150,
  minimumFare: 3500,
  surgeMultiplier: 1,
  luxuryMarkupPercent: 0,
  stopSurchargePercent: 10,
  isActive: true,
  effectiveFrom: null,
  effectiveUntil: null,
};
const updatedAt = '2026-12-12T10:00:00Z';

describe('pricingRuleEditorDates', () => {
  it('keeps a blank start when editing and restaging a new rule', () => {
    const first = stagePricingRuleDraft({ localKey: 'create:1' }, values, []);
    const displayed = {
      id: first.localKey,
      updatedAt,
      effectiveFrom: updatedAt,
      effectiveUntil: null,
    };
    const edited = stagePricingRuleDraft(
      displayed,
      {
        ...values,
        ...pricingRuleEditorDates(displayed, [first]),
        baseFare: 2500,
      },
      [first],
    );

    expect(edited.effectiveFrom).toBeNull();
    expect(edited.effectiveUntil).toBeNull();
  });

  it('prefills the saved date range when there is no draft', () => {
    const rule = {
      id: 'saved-rule',
      effectiveFrom: updatedAt,
      effectiveUntil: '2027-01-01T00:00:00Z',
    };
    expect(pricingRuleEditorDates(rule, [])).toEqual({
      effectiveFrom: '2026-12-12',
      effectiveUntil: '2027-01-01',
    });
  });
});

describe('stagePricingRuleDraft', () => {
  it('edits a staged create under the same key without a server ID or revision', () => {
    const first = stagePricingRuleDraft({ localKey: 'create:1' }, values, []);
    const other = stagePricingRuleDraft({ localKey: 'create:2' }, values, [first]);
    const edited = stagePricingRuleDraft(
      { id: first.localKey, updatedAt },
      { ...values, baseFare: 2500, stopSurchargePercent: 0 },
      [other, first],
    );

    expect(edited).toStrictEqual({
      ...values,
      localKey: 'create:1',
      operation: 'create',
      baseFare: 2500,
      stopSurchargePercent: 0,
    });
  });

  it('stages a saved rule with its server ID and revision', () => {
    const rule = { id: 'saved-rule', updatedAt };
    expect(stagePricingRuleDraft(rule, values, [])).toStrictEqual({
      ...values,
      localKey: rule.id,
      operation: 'update',
      id: rule.id,
      expectedUpdatedAt: updatedAt,
    });
  });

  it('retains the first revision when reopening staged fares after reloads', () => {
    const rule = { id: 'saved-rule', updatedAt };
    const first = stagePricingRuleDraft(rule, values, []);
    const refreshed = { ...rule, updatedAt: '2026-12-12T11:00:00Z' };
    const restaged = stagePricingRuleDraft(
      refreshed,
      { ...values, baseFare: 2500 },
      [first],
    );

    expect(restaged).toStrictEqual({ ...first, baseFare: 2500 });
    const reopened = stagePricingRuleDraft(
      { ...rule, updatedAt: '2026-12-12T12:00:00Z' },
      { ...values, baseFare: 3000 },
      [restaged],
    );
    expect(reopened.expectedUpdatedAt).toBe(updatedAt);
  });

  it('uses the latest revision after discarding the matching draft', () => {
    const other = stagePricingRuleDraft({ id: 'other', updatedAt }, values, []);
    const refreshed = { id: 'saved-rule', updatedAt: '2026-12-12T11:00:00Z' };
    const stale = stagePricingRuleDraft({ id: refreshed.id, updatedAt }, values, []);
    const created = stagePricingRuleDraft({ localKey: 'create:1' }, values, []);
    const remaining = discardPricingRuleUpdate([other, stale, created], stale);

    expect(remaining).toEqual([other, created]);
    const fresh = stagePricingRuleDraft(refreshed, values, remaining);
    expect(fresh.expectedUpdatedAt).toBe(refreshed.updatedAt);
  });

  it('keeps a replacement update and never discards a create or delete', () => {
    const selected = stagePricingRuleDraft({ id: 'saved', updatedAt }, values, []);
    const replacement = { ...selected, baseFare: 3000 };
    const created = stagePricingRuleDraft({ localKey: 'create:1' }, values, []);
    const deleted = { ...selected, operation: 'delete' as const };

    expect(discardPricingRuleUpdate([replacement], selected)).toEqual([replacement]);
    expect(discardPricingRuleUpdate([created], created)).toEqual([created]);
    expect(discardPricingRuleUpdate([deleted], deleted)).toEqual([deleted]);
  });
});

describe('pricingUpdatesWithoutRule', () => {
  it('waits for loaded rules before identifying missing updates', () => {
    const draft = stagePricingRuleDraft({ id: 'gone', updatedAt }, values, []);
    expect(pricingUpdatesWithoutRule([draft], undefined)).toEqual([]);
    expect(pricingUpdatesWithoutRule([draft], [])).toEqual([draft]);
  });

  it('offers only missing updates for discard and keeps unrelated edits', () => {
    const gone = stagePricingRuleDraft({ id: 'gone', updatedAt }, values, []);
    const saved = stagePricingRuleDraft({ id: 'saved', updatedAt }, values, []);
    const created = stagePricingRuleDraft({ localKey: 'create:1' }, values, []);
    const deleted = {
      ...saved,
      id: 'old',
      localKey: 'old',
      operation: 'delete' as const,
    };
    const drafts = [saved, gone, created, deleted];
    const missing = pricingUpdatesWithoutRule(drafts, [{ id: 'saved' }]);

    expect(missing).toEqual([gone]);
    expect(discardPricingRuleUpdate(drafts, missing[0])).toEqual([
      saved,
      created,
      deleted,
    ]);
  });
});
