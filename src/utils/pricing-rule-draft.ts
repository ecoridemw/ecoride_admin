import type {
  CreateUpdatePricingRuleDto,
  PendingPricingRuleChange,
  PricingRule,
} from '../api';

export type LocalPendingPricingChange = PendingPricingRuleChange & {
  localKey: string;
};

export function pricingRuleEditorDates(
  rule: Pick<PricingRule, 'id' | 'effectiveFrom' | 'effectiveUntil'>,
  drafts: readonly LocalPendingPricingChange[],
): Pick<CreateUpdatePricingRuleDto, 'effectiveFrom' | 'effectiveUntil'> {
  // A blank start means immediate effect. The display row may substitute today.
  const source = drafts.find((draft) => draft.localKey === rule.id) ?? rule;
  return {
    effectiveFrom: source.effectiveFrom?.split('T')[0] || null,
    effectiveUntil: source.effectiveUntil?.split('T')[0] || null,
  };
}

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
    // The displayed row can have a newer revision than the staged fares.
    expectedUpdatedAt: pending?.expectedUpdatedAt ?? target.updatedAt,
  };
}

export function pricingUpdatesWithoutRule(
  drafts: readonly LocalPendingPricingChange[],
  rules: readonly Pick<PricingRule, 'id'>[] | undefined,
): LocalPendingPricingChange[] {
  if (!rules) return [];
  const savedIds = new Set(rules.map((rule) => rule.id));
  return drafts.filter(
    (draft) => draft.operation === 'update' && !savedIds.has(draft.localKey),
  );
}

export function discardPricingRuleUpdate(
  drafts: LocalPendingPricingChange[],
  selected: LocalPendingPricingChange,
): LocalPendingPricingChange[] {
  // A replacement staged while the dialog was open is a different edit.
  return selected.operation === 'update'
    ? drafts.filter((draft) => draft !== selected)
    : drafts;
}
