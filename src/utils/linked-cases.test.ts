import { describe, expect, it } from 'vitest';
import {
  casesForAction,
  caseStep,
  isChosenCase,
  sentStep,
  stepInstruction,
  type RelatedCase,
} from './linked-cases';

const other = (id: string, more: Partial<RelatedCase> = {}): RelatedCase => ({
  id,
  caseNumber: 1,
  category: 'payment_details_mismatch',
  severity: 'p1',
  status: 'new',
  amountAtRisk: null,
  currency: 'MWK',
  inCommon: 'payment',
  canClose: true,
  ...more,
});

describe('linked cases', () => {
  it('offers open linked cases, and suggested ones only about the same money', () => {
    const related = {
      linked: [
        other('a', { inCommon: 'person' }),
        other('b', { status: 'resolved' }),
      ],
      suggested: [
        other('c'),
        other('d', { inCommon: 'ride' }),
        other('e', { inCommon: 'refund' }),
      ],
    };
    expect(casesForAction(related).map(({ id }) => id)).toEqual([
      'a',
      'c',
      'e',
    ]);
    expect(casesForAction(undefined)).toEqual([]);
  });

  it('chooses only cases about the same money for us', () => {
    expect(isChosenCase(other('a'), {})).toBe(true);
    expect(isChosenCase(other('a'), { a: false })).toBe(false);
    expect(isChosenCase(other('a', { inCommon: 'ride' }), {})).toBe(false);
    expect(isChosenCase(other('a', { inCommon: null }), { a: true })).toBe(
      true,
    );
  });

  it('never chooses a case that our server cannot close', () => {
    expect(isChosenCase(other('a', { canClose: false }), { a: true })).toBe(
      false,
    );
    expect(isChosenCase(other('a', { canClose: undefined }), {})).toBe(false);
  });

  it('says the same whatever the order of the choices was', () => {
    const money = {
      amount: 6500,
      currency: 'MWK',
      maskedDestination: '+265 ••• ••• 001',
    };
    const step = caseStep(
      [other('b', { playbookRevision: 2 }), other('a')],
      money,
    );
    expect(step).toEqual({
      closeCases: [{ caseId: 'a' }, { caseId: 'b', playbookRevision: 2 }],
      expectedAmount: 6500,
      expectedDestination: '+265 ••• ••• 001',
    });
    expect(
      stepInstruction(
        caseStep([other('a'), other('b', { playbookRevision: 2 })], money),
      ),
    ).toEqual(stepInstruction(step));
  });

  it('repeats exactly what an open payment said', () => {
    const step = caseStep([other('a')]);
    const sent = sentStep({ instruction: stepInstruction(step) });
    expect(sent).toEqual(step);
    expect(isChosenCase(other('c'), { c: true }, sent)).toBe(false);
    expect(isChosenCase(other('a', { canClose: false }), {}, sent)).toBe(true);
  });

  it('leaves an earlier payment without this step as it was', () => {
    expect(stepInstruction(undefined)).toEqual({});
    expect(sentStep({ instruction: { method: 'sms' } })).toBeUndefined();
    expect(sentStep({ instruction: { step: '{' } })).toBeUndefined();
    expect(sentStep(null)).toBeUndefined();
  });
});
