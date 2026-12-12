import type {
  CreateUpdatePricingRuleDto,
  PendingPricingRuleChange,
  PricingRule,
} from '../api';

export type LocalPendingPricingChange = PendingPricingRuleChange & {
  localKey: string;
};

export function stagePricingRuleDraft(
  target: Pick<PricingRule, 'id' | 'updatedAt'> | { localKey: string },
  values: CreateUpdatePricingRuleDto,
  drafts: readonly LocalPendingPricingChange[],
): LocalPendingPricingChange {
  if ('localKey' in target) {
    return { ...values, localKey: target.localKey, operation: 'create' };
  }

  // A staged create uses its local key as the display row's ID.
  const pending = drafts.find((draft) => draft.localKey === target.id);
  if (pending?.operation === 'create') {
    return { ...values, localKey: pending.localKey, operation: 'create' };
  }

  return {
    ...values,
    localKey: target.id,
    operation: 'update',
    id: target.id,
    expectedUpdatedAt: target.updatedAt,
  };
}
