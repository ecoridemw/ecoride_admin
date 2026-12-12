import { describe, expect, it } from 'vitest';
import { stagePricingRuleDraft } from './pricing-rule-draft';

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
});
