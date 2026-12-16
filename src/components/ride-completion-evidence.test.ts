import { describe, expect, it } from 'vitest';
import type {
  AdminAdditionalPaymentAttemptStatus,
  AdminCompletionPreview,
} from '../api';
import {
  additionalAttemptLabels,
  completionQuote,
  reviewCompletionEvidence,
  sameCompletionEvidence,
  validKilometres,
} from './ride-completion-evidence';

const booking = {
  bookedTotal: 32460,
  walletApplied: 32460,
  netPayable: 0,
  balanceDue: 0,
};
const settlement = {
  assessedAmount: 45620,
  walletApplied: 0,
  externalApplied: 0,
  cashApplied: 0,
  balanceDue: 45620,
  settlementState: 'unpaid',
};
const eligible: AdminCompletionPreview = {
  rideId: 'test-ride',
  status: 'awaiting_additional_payment',
  paymentType: 'mobile_money',
  bookedFare: 0,
  bookedServiceFare: 32100,
  measuredDistanceMeters: 29870,
  liveEstimatedFare: 45620,
  overdriveAlreadyPaid: false,
  originalFare: booking,
  additionalFare: settlement,
  additionalPaymentAttemptStatus: 'none',
  additionalPaymentAttemptDisposition: null,
  completionEligibility: { allowed: true, blockers: [] },
};

describe('ride completion evidence', () => {
  it('keeps a wallet-funded booking and an unpaid additional fare separate', () => {
    const review = reviewCompletionEvidence(eligible, eligible.rideId);

    expect(review).toMatchObject({
      allowed: true,
      originalFare: booking,
      additionalFare: settlement,
      paymentType: 'mobile_money',
      attemptStatus: 'none',
    });
    expect(additionalAttemptLabels.none).toBe('No charge created');
    expect(completionQuote(eligible, undefined)).toBe(0);
  });

  it.each([0, 500.25])(
    'keeps the remaining balance %s separate from the booked post-wallet obligation',
    (balanceDue) => {
      const originalFare = {
        bookedTotal: 2000.25,
        walletApplied: 1000,
        netPayable: 1000.25,
        balanceDue,
      };
      const preview = { ...eligible, bookedFare: 1001, originalFare };

      expect(reviewCompletionEvidence(preview, preview.rideId)).toMatchObject({
        allowed: true,
        originalFare,
      });
    },
  );

  it.each([1000.25, 1001])(
    'accepts the booking charge %s at persisted precision or rounded up to whole MWK',
    (bookedFare) => {
      const preview = {
        ...eligible,
        bookedFare,
        originalFare: {
          bookedTotal: 2000.25,
          walletApplied: 1000,
          netPayable: 1000.25,
          balanceDue: 1000.25,
        },
      };

      expect(reviewCompletionEvidence(preview, preview.rideId).allowed).toBe(
        true,
      );
      expect(completionQuote(preview, undefined)).toBe(bookedFare);
      expect(
        reviewCompletionEvidence(
          { ...preview, bookedFare: 1000 },
          preview.rideId,
        ).allowed,
      ).toBe(false);
    },
  );

  it.each(['walletApplied', 'externalApplied', 'cashApplied'] as const)(
    'blocks completion when additional fare has %s',
    (fundingChannel) => {
      const preview: AdminCompletionPreview = {
        ...eligible,
        additionalFare: {
          ...settlement,
          [fundingChannel]: 17840,
          balanceDue: 27780,
        },
        completionEligibility: {
          allowed: false,
          blockers: ['additional_fare_applied'],
        },
      };

      expect(reviewCompletionEvidence(preview, eligible.rideId)).toMatchObject({
        applied: true,
        processing: false,
        allowed: false,
        unavailable: false,
      });
    },
  );

  it.each([false, true])(
    'blocks a processing attempt with applied funding = %s',
    (applied) => {
      const preview: AdminCompletionPreview = {
        ...eligible,
        additionalFare: applied
          ? { ...settlement, walletApplied: 17840, balanceDue: 27780 }
          : settlement,
        additionalPaymentAttemptStatus: 'processing',
        completionEligibility: {
          allowed: false,
          blockers: applied
            ? ['additional_fare_applied', 'additional_payment_processing']
            : ['additional_payment_processing'],
        },
      };

      expect(reviewCompletionEvidence(preview, eligible.rideId)).toMatchObject({
        applied,
        processing: true,
        allowed: false,
        unavailable: false,
      });
    },
  );

  it('does not treat a credited attempt as additional funding', () => {
    expect(
      reviewCompletionEvidence(
        {
          ...eligible,
          additionalPaymentAttemptStatus: 'completed',
          additionalPaymentAttemptDisposition: 'credited',
        },
        eligible.rideId,
      ),
    ).toMatchObject({
      applied: false,
      processing: false,
      allowed: true,
    });
  });

  it('does not treat an unclaimed intent as a processing payment', () => {
    expect(
      reviewCompletionEvidence(
        {
          ...eligible,
          additionalPaymentAttemptStatus: 'pending',
        },
        eligible.rideId,
      ).allowed,
    ).toBe(true);
    expect(additionalAttemptLabels.pending).toBe('Queued · not sent');
  });

  it('keeps the selected additional method independent from the booking and provider attempt', () => {
    expect(
      reviewCompletionEvidence(
        {
          ...eligible,
          additionalFare: { ...settlement, settlementState: 'cash_due' },
          additionalPaymentMethod: 'cash',
        },
        eligible.rideId,
      ),
    ).toMatchObject({
      allowed: true,
      paymentType: 'mobile_money',
      additionalPaymentMethod: 'cash',
      attemptStatus: 'none',
    });
  });

  it.each([
    { originalFare: undefined },
    { originalFare: { ...booking, balanceDue: NaN } },
    { originalFare: { ...booking, balanceDue: -1 } },
    { originalFare: { ...booking, balanceDue: 1 } },
    { additionalFare: null },
    { additionalFare: { ...settlement, balanceDue: NaN } },
    { additionalFare: { ...settlement, settlementState: 'unknown' } },
    { additionalFare: { ...settlement, settlementState: 'payment_pending' } },
    { bookedFare: 32460 },
    { additionalPaymentAttemptStatus: null },
    { additionalPaymentAttemptStatus: 'completed' as const },
    {
      additionalPaymentAttemptStatus:
        'constructor' as AdminAdditionalPaymentAttemptStatus,
    },
    { completionEligibility: undefined },
    { completionEligibility: { allowed: false, blockers: [] } },
    { rideId: 'another-ride' },
  ])('fails closed with missing or invalid evidence (%j)', (changes) => {
    expect(
      reviewCompletionEvidence({ ...eligible, ...changes }, eligible.rideId),
    ).toMatchObject({
      allowed: false,
      unavailable: true,
    });
  });

  it('blocks on recorded additional funding and processing even if eligibility disagrees', () => {
    expect(
      reviewCompletionEvidence(
        {
          ...eligible,
          additionalFare: {
            ...settlement,
            externalApplied: 1,
            balanceDue: 45619,
          },
          additionalPaymentAttemptStatus: 'processing',
        },
        eligible.rideId,
      ),
    ).toMatchObject({
      applied: true,
      processing: true,
      allowed: false,
    });
  });

  it('does not retry a completed ride after a lost response', () => {
    expect(
      reviewCompletionEvidence(
        {
          ...eligible,
          status: 'completed',
          completionEligibility: {
            allowed: false,
            blockers: ['ride_not_completable'],
          },
        },
        eligible.rideId,
      ),
    ).toMatchObject({
      allowed: false,
      rideNotCompletable: true,
    });
  });

  it('blocks a completed ride even if the eligibility flag is stale', () => {
    expect(
      reviewCompletionEvidence(
        { ...eligible, status: 'completed' },
        eligible.rideId,
      ),
    ).toMatchObject({ allowed: false, rideNotCompletable: true });
  });

  it('only gives a quote for the exact verified distance', () => {
    const quote = {
      ...eligible,
      overdrivenKilometres: 3.5,
      repricedFare: 10400,
    };

    expect(completionQuote(quote, 3.5)).toBe(10400);
    expect(completionQuote(quote, 3.6)).toBeUndefined();
    expect(completionQuote(quote, undefined)).toBeUndefined();
    expect(completionQuote(eligible, 3.5)).toBeUndefined();
    expect(
      completionQuote({ ...quote, repricedFare: null }, 3.5),
    ).toBeUndefined();
  });

  it('requires re-review of settlement changes and ignores new audit telemetry', () => {
    const cloned = {
      ...eligible,
      originalFare: { ...booking },
      additionalFare: { ...settlement },
      measuredDistanceMeters: 29900,
      liveEstimatedFare: 45700,
    };
    expect(sameCompletionEvidence(eligible, cloned)).toBe(true);
    expect(
      sameCompletionEvidence(eligible, {
        ...cloned,
        additionalFare: { ...settlement, balanceDue: 45500, cashApplied: 120 },
      }),
    ).toBe(false);
    expect(
      sameCompletionEvidence(eligible, {
        ...cloned,
        additionalPaymentMethod: 'cash',
      }),
    ).toBe(false);
    expect(
      sameCompletionEvidence(eligible, {
        ...cloned,
        additionalPaymentAttemptStatus: 'processing',
      }),
    ).toBe(false);
  });

  it('requires re-review when original fare collection changes', () => {
    const unpaid = {
      ...eligible,
      bookedFare: 1250,
      originalFare: {
        bookedTotal: 1250,
        walletApplied: 0,
        netPayable: 1250,
        balanceDue: 1250,
      },
    };

    expect(
      sameCompletionEvidence(unpaid, {
        ...unpaid,
        originalFare: { ...unpaid.originalFare, balanceDue: 0 },
      }),
    ).toBe(false);
  });

  it('accepts verified extra kilometres only within the API range and precision', () => {
    expect([0.1, 1.3, 500].every(validKilometres)).toBe(true);
    expect([undefined, NaN, 0, 2.22, 500.1].some(validKilometres)).toBe(false);
  });
});
