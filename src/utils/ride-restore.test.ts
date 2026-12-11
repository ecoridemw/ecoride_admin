import { describe, expect, it } from 'vitest';
import type {
  AdminLiveRide,
  AdminRestoreCancelledRideResponse,
  AdminRideRestorePreview,
  AdminRideRestoreWalletCreditPreview,
} from '../api';
import {
  EMPTY_EXTERNAL_DRIVER_PAYOUT,
  buildRideRestoreRequest,
  canRestoreCancelledRide,
  canSendRideRestoreCode,
  describeRestoreCashConfirmation,
  describeRestorePromo,
  describeRestoreWalletCredit,
  describeRestoreWalletCreditConfirmation,
  describeRestoreWalletCreditOption,
  describeRideRestore,
  formatRestoreWalletCreditBuckets,
  getReclaimUnavailableReason,
  getRestorePromo,
  getRestoreWalletCredit,
  getRideRestoreGate,
  isMissingRestorePreviewEndpoint,
  isRestoreWalletCreditChoiceValid,
  parseRideRestorePreview,
  toLocalDateTimeInputValue,
  validateExternalDriverPayout,
  type ExternalDriverPayoutForm,
} from './ride-restore';

const ride = (overrides: Partial<AdminLiveRide> = {}): AdminLiveRide =>
  ({
    id: 'ride-1',
    status: 'cancelled',
    paymentType: 'cash',
    driverId: 'driver-1',
    driverName: 'Chikondi',
    dispatchOffers: [],
    ...overrides,
  }) as AdminLiveRide;

const now = new Date(2026, 10, 30, 15, 0);

const payout = (
  overrides: Partial<ExternalDriverPayoutForm> = {},
): ExternalDriverPayoutForm => ({
  amountMwk: 28000,
  paidAtLocal: '2026-11-30T13:00',
  bankName: ' National Bank ',
  bankTransactionReference: ' FT2633401 ',
  note: '',
  ...overrides,
});

const response = (
  overrides: Partial<AdminRestoreCancelledRideResponse> = {},
): AdminRestoreCancelledRideResponse => ({
  ride: { id: 'ride-1', status: 'completed', completionOutcome: 'restored' },
  waivedAdditionalFare: 0,
  cashReceived: 0,
  changeReturned: 0,
  resultingDebt: 0,
  bookedFare: 27088,
  chargedFare: 27088,
  ...overrides,
});

describe('canRestoreCancelledRide', () => {
  it('allows cancelled cash and mobile-money rides with an accepted driver', () => {
    expect(canRestoreCancelledRide(ride())).toBe(true);
    expect(canRestoreCancelledRide(ride({ paymentType: 'mobile_money' }))).toBe(
      true,
    );
    expect(canRestoreCancelledRide(ride({ paymentType: 'MOBILE_MONEY' }))).toBe(
      true,
    );
  });

  it('refuses other payment types, live rides and rides with no driver', () => {
    expect(canRestoreCancelledRide(ride({ paymentType: 'wallet' }))).toBe(
      false,
    );
    expect(canRestoreCancelledRide(ride({ status: 'completed' }))).toBe(false);
    expect(
      canRestoreCancelledRide(ride({ driverId: null, dispatchOffers: [] })),
    ).toBe(false);
  });
});

describe('validateExternalDriverPayout', () => {
  it('accepts a complete payout', () => {
    expect(validateExternalDriverPayout(payout(), now)).toEqual({});
  });

  it('reports every missing required field beside its field', () => {
    expect(
      validateExternalDriverPayout(EMPTY_EXTERNAL_DRIVER_PAYOUT, now),
    ).toEqual({
      amountMwk: expect.any(String),
      paidAtLocal: expect.any(String),
      bankName: expect.any(String),
      bankTransactionReference: expect.any(String),
    });
  });

  it('refuses a zero amount, extra decimals and a future payment time', () => {
    const errors = validateExternalDriverPayout(
      payout({ amountMwk: 0, paidAtLocal: '2026-11-30T15:01' }),
      now,
    );
    expect(Object.keys(errors).sort()).toEqual(['amountMwk', 'paidAtLocal']);
    expect(
      validateExternalDriverPayout(payout({ amountMwk: 10.005 }), now)
        .amountMwk,
    ).toBeDefined();
    expect(
      validateExternalDriverPayout(payout({ amountMwk: 0.29 }), now),
    ).toEqual({});
  });

  it('refuses a blank or over-long bank name and reference', () => {
    const errors = validateExternalDriverPayout(
      payout({ bankName: '   ', bankTransactionReference: 'x'.repeat(181) }),
      now,
    );
    expect(Object.keys(errors).sort()).toEqual([
      'bankName',
      'bankTransactionReference',
    ]);
  });
});

describe('buildRideRestoreRequest', () => {
  it('omits externalDriverPayout when the section is off', () => {
    const request = buildRideRestoreRequest({
      reason: '  Rider confirmed the trip  ',
      otpCode: '123456',
      driverId: 'driver-1',
      externalDriverPayout: null,
    });
    expect(request).toEqual({
      reason: 'Rider confirmed the trip',
      otpCode: '123456',
      driverId: 'driver-1',
    });
    expect(JSON.parse(JSON.stringify(request))).not.toHaveProperty(
      'externalDriverPayout',
    );
  });

  it('sends the payout with the local paid-at time as UTC and trimmed text', () => {
    const request = buildRideRestoreRequest({
      reason: 'Rider confirmed the trip',
      otpCode: '123456',
      driverId: 'driver-1',
      externalDriverPayout: payout({ note: ' Paid by finance ' }),
    });
    expect(request.externalDriverPayout).toEqual({
      amountMwk: 28000,
      paidAtUtc: new Date(2026, 10, 30, 13, 0).toISOString(),
      bankName: 'National Bank',
      bankTransactionReference: 'FT2633401',
      note: 'Paid by finance',
    });
    expect(request.externalDriverPayout?.paidAtUtc).toMatch(/Z$/);
  });

  it('leaves out a blank note', () => {
    const request = buildRideRestoreRequest({
      reason: 'Rider confirmed the trip',
      otpCode: '123456',
      externalDriverPayout: payout({ note: '   ' }),
    });
    expect(request.externalDriverPayout).not.toHaveProperty('note');
  });
});

describe('toLocalDateTimeInputValue', () => {
  it('formats a local minute for a datetime-local input', () => {
    expect(toLocalDateTimeInputValue(new Date(2026, 0, 5, 7, 9))).toBe(
      '2026-01-05T07:09',
    );
  });
});

describe('describeRideRestore', () => {
  it('keeps the cash wording', () => {
    expect(
      describeRideRestore({ paymentType: 'cash' }, response(), 'Chikondi'),
    ).toBe(
      'Ride restored as completed and credited to Chikondi. Recorded MWK 27,088 cash.',
    );
  });

  it('says the mobile-money payment pays the fare', () => {
    expect(
      describeRideRestore(
        { paymentType: 'mobile_money' },
        response(),
        'Chikondi',
      ),
    ).toBe(
      "Ride restored as completed and credited to Chikondi. The rider's mobile-money payment of MWK 27,088 pays the fare.",
    );
  });

  it('mentions an external payout and any absorbed excess', () => {
    const notice = describeRideRestore(
      { paymentType: 'mobile_money' },
      response({
        externalDriverPayout: {
          disbursementId: 'd-1',
          amountMwk: 28000,
          entitlementMwk: 24000,
          absorbedAdjustmentMwk: 4000,
        },
      }),
      'Chikondi',
    );
    expect(notice).toContain(
      'Recorded an external driver payout of MWK 28,000.',
    );
    expect(notice).toContain(
      "Ecoride absorbed MWK 4,000 above the driver's MWK 24,000 entitlement.",
    );
  });

  it('mentions the remainder still payable for a partial payout', () => {
    const notice = describeRideRestore(
      { paymentType: 'cash' },
      response({
        externalDriverPayout: {
          disbursementId: 'd-1',
          amountMwk: 20000,
          entitlementMwk: 24000,
          absorbedAdjustmentMwk: 0,
        },
      }),
      'Chikondi',
    );
    expect(notice).toContain(
      "MWK 4,000 of the driver's entitlement stays payable.",
    );
  });
});

const walletCredit = (
  overrides: Partial<AdminRideRestoreWalletCreditPreview> = {},
): AdminRideRestoreWalletCreditPreview => ({
  amount: 10000,
  referral: 0,
  restricted: 10000,
  rideHub: 0,
  refundedAtCancellation: true,
  riderAvailable: 10000,
  canReclaim: true,
  cashFareIfDriverCollected: 26350,
  ...overrides,
});

const preview = (
  overrides: Partial<AdminRideRestorePreview> = {},
): AdminRideRestorePreview => ({
  eligible: true,
  blockReason: null,
  bookedFare: 16350,
  walletCredit: walletCredit(),
  promo: {
    code: 'WEEKEND15',
    discount: 4650,
    releasedAtCancellation: true,
    canReconsume: true,
  },
  ...overrides,
});

describe('buildRideRestoreRequest wallet credit resolution', () => {
  it('sends the chosen resolution', () => {
    for (const resolution of [
      'reclaim_from_wallet',
      'driver_collected_cash',
    ] as const) {
      expect(
        buildRideRestoreRequest({
          reason: 'Rider confirmed the trip',
          otpCode: '123456',
          walletCreditResolution: resolution,
        }).walletCreditResolution,
      ).toBe(resolution);
    }
  });

  it('omits the resolution when none applies', () => {
    const request = buildRideRestoreRequest({
      reason: 'Rider confirmed the trip',
      otpCode: '123456',
      walletCreditResolution: null,
    });
    expect(request).not.toHaveProperty('walletCreditResolution');
  });
});

describe('getRideRestoreGate', () => {
  it('waits for the check before a code can be sent', () => {
    const gate = getRideRestoreGate({
      isPending: true,
      isError: false,
      preview: undefined,
    });
    expect(gate.kind).toBe('checking');
    expect(canSendRideRestoreCode(gate)).toBe(false);
  });

  it('blocks with the API reason and keeps the wallet and promo details', () => {
    const blockedPreview = preview({
      eligible: false,
      blockReason: 'The rider no longer has the wallet credit.',
    });
    const gate = getRideRestoreGate({
      isPending: false,
      isError: false,
      preview: blockedPreview,
    });
    expect(gate).toEqual({
      kind: 'blocked',
      reason: 'The rider no longer has the wallet credit.',
      preview: blockedPreview,
    });
    expect(canSendRideRestoreCode(gate)).toBe(false);
    expect(getRestoreWalletCredit(gate)?.amount).toBe(10000);
    expect(getRestorePromo(gate)?.code).toBe('WEEKEND15');
  });

  it('uses a generic reason when an ineligible preview has none', () => {
    expect(
      getRideRestoreGate({
        isPending: false,
        isError: false,
        preview: preview({ eligible: false, blockReason: ' ' }),
      }),
    ).toMatchObject({
      kind: 'blocked',
      reason: 'This ride cannot be restored.',
    });
  });

  it('keeps the earlier flow when the API has no preview (404)', () => {
    const gate = getRideRestoreGate({
      isPending: false,
      isError: false,
      preview: null,
    });
    expect(gate.kind).toBe('unavailable');
    expect(canSendRideRestoreCode(gate)).toBe(true);
    expect(getRestoreWalletCredit(gate)).toBeNull();
  });

  it('disables the code after a failed check', () => {
    const gate = getRideRestoreGate({
      isPending: false,
      isError: true,
      preview: undefined,
    });
    expect(gate.kind).toBe('failed');
    expect(canSendRideRestoreCode(gate)).toBe(false);
  });

  it('allows the code and exposes the wallet credit when eligible', () => {
    const gate = getRideRestoreGate({
      isPending: false,
      isError: false,
      preview: preview(),
    });
    expect(canSendRideRestoreCode(gate)).toBe(true);
    expect(getRestoreWalletCredit(gate)?.amount).toBe(10000);
  });
});

describe('wallet credit statements', () => {
  it('states the amount used and refunded at cancellation', () => {
    expect(describeRestoreWalletCredit(walletCredit())).toBe(
      'MWK\u00a010,000 of wallet credit was used and refunded to the rider at cancellation.',
    );
    expect(
      describeRestoreWalletCredit(
        walletCredit({ refundedAtCancellation: false }),
      ),
    ).toBe(
      'MWK\u00a010,000 of wallet credit was used and was not refunded at cancellation.',
    );
  });

  it('lists only the buckets that held credit', () => {
    expect(formatRestoreWalletCreditBuckets(walletCredit())).toBe(
      'Restricted MWK\u00a010,000',
    );
    expect(
      formatRestoreWalletCreditBuckets(
        walletCredit({ referral: 2000, restricted: 8000 }),
      ),
    ).toBe('Referral MWK\u00a02,000 · Restricted MWK\u00a08,000');
  });

  it('explains why the credit cannot be reclaimed', () => {
    expect(getReclaimUnavailableReason(walletCredit())).toBeNull();
    const short = walletCredit({ canReclaim: false, riderAvailable: 4000 });
    expect(getReclaimUnavailableReason(short)).toBe(
      "The rider's wallet holds only MWK\u00a04,000 of the MWK\u00a010,000 in the same buckets now.",
    );
    expect(
      describeRestoreWalletCreditOption('reclaim_from_wallet', short),
    ).toBe(getReclaimUnavailableReason(short));
  });

  it('says the fare cannot take the credit back when the balance is there', () => {
    const fareRefusal = walletCredit({
      canReclaim: false,
      riderAvailable: 10000,
    });
    expect(getReclaimUnavailableReason(fareRefusal)).toBe(
      'The fare cannot take the credit back.',
    );
    expect(
      getReclaimUnavailableReason(
        walletCredit({ canReclaim: false, riderAvailable: 12000 }),
      ),
    ).toBe('The fare cannot take the credit back.');
  });

  it('words the cash option by whether the credit was refunded', () => {
    expect(
      describeRestoreWalletCreditOption(
        'driver_collected_cash',
        walletCredit({ refundedAtCancellation: false }),
      ),
    ).toBe(
      'The rider keeps the wallet credit. The driver is recorded as holding MWK\u00a026,350 cash.',
    );
  });

  it('shows the resulting cash fare for the cash option', () => {
    expect(
      describeRestoreWalletCreditOption(
        'driver_collected_cash',
        walletCredit(),
      ),
    ).toBe(
      'The rider keeps the refund. The driver is recorded as holding MWK\u00a026,350 cash.',
    );
  });
});

describe('isRestoreWalletCreditChoiceValid', () => {
  it('needs no choice without wallet credit', () => {
    expect(isRestoreWalletCreditChoiceValid(null, null)).toBe(true);
  });

  it('requires a choice when the ride used wallet credit', () => {
    expect(isRestoreWalletCreditChoiceValid(walletCredit(), null)).toBe(false);
    expect(
      isRestoreWalletCreditChoiceValid(walletCredit(), 'reclaim_from_wallet'),
    ).toBe(true);
    expect(
      isRestoreWalletCreditChoiceValid(walletCredit(), 'driver_collected_cash'),
    ).toBe(true);
  });

  it('refuses reclaim when the rider no longer has the credit', () => {
    const short = walletCredit({ canReclaim: false });
    expect(isRestoreWalletCreditChoiceValid(short, 'reclaim_from_wallet')).toBe(
      false,
    );
    expect(
      isRestoreWalletCreditChoiceValid(short, 'driver_collected_cash'),
    ).toBe(true);
  });
});

describe('describeRestorePromo', () => {
  it('states the promotion outcome', () => {
    expect(describeRestorePromo(null)).toBeNull();
    expect(describeRestorePromo(preview().promo)).toBe(
      'Promotion WEEKEND15 (MWK\u00a04,650 discount) was released at cancellation and is used again by the restore.',
    );
    expect(
      describeRestorePromo({
        code: 'WEEKEND15',
        discount: 4650,
        releasedAtCancellation: true,
        canReconsume: false,
      }),
    ).toBe(
      'Promotion WEEKEND15 (MWK\u00a04,650 discount) was released at cancellation and can no longer be used by this rider.',
    );
    expect(
      describeRestorePromo({
        code: null,
        discount: 1000,
        releasedAtCancellation: false,
        canReconsume: false,
      }),
    ).toBe('The promotion (MWK\u00a01,000 discount) stays applied.');
  });
});

describe('isMissingRestorePreviewEndpoint', () => {
  it('falls back only for a 404 without an API error', () => {
    expect(isMissingRestorePreviewEndpoint(404, undefined)).toBe(true);
    expect(isMissingRestorePreviewEndpoint(404, '')).toBe(true);
    expect(isMissingRestorePreviewEndpoint(404, {})).toBe(true);
    expect(isMissingRestorePreviewEndpoint(404, { error: ' ' })).toBe(true);
  });

  it('shows a ride-not-found error and other statuses', () => {
    expect(
      isMissingRestorePreviewEndpoint(404, { error: 'Ride not found.' }),
    ).toBe(false);
    expect(isMissingRestorePreviewEndpoint(500, undefined)).toBe(false);
    expect(isMissingRestorePreviewEndpoint(undefined, undefined)).toBe(false);
  });
});

describe('restore confirmation text', () => {
  it('keeps the booked cash fare wording without the cash resolution', () => {
    const booked =
      'The ride is marked Completed at its booked cash fare and credited to the driver you choose, who is recorded as holding that cash.';
    expect(describeRestoreCashConfirmation(null, null)).toBe(booked);
    expect(
      describeRestoreCashConfirmation(walletCredit(), 'reclaim_from_wallet'),
    ).toBe(booked);
    expect(describeRestoreCashConfirmation(walletCredit(), null)).toBe(booked);
  });

  it('states the resulting cash fare when the driver collected the credit', () => {
    expect(
      describeRestoreCashConfirmation(walletCredit(), 'driver_collected_cash'),
    ).toBe(
      'The ride is marked Completed and credited to the driver you choose, who is recorded as holding MWK\u00a026,350 cash, including the MWK\u00a010,000 of wallet credit the rider keeps.',
    );
  });

  it('states what the resolution does to the rider wallet', () => {
    expect(describeRestoreWalletCreditConfirmation(null, null)).toBeNull();
    expect(
      describeRestoreWalletCreditConfirmation(walletCredit(), null),
    ).toBeNull();
    expect(
      describeRestoreWalletCreditConfirmation(
        walletCredit(),
        'reclaim_from_wallet',
      ),
    ).toBe(
      "MWK\u00a010,000 of wallet credit is taken back from the rider's wallet as this ride's wallet spend.",
    );
    expect(
      describeRestoreWalletCreditConfirmation(
        walletCredit(),
        'driver_collected_cash',
      ),
    ).toBe('The rider keeps the MWK\u00a010,000 wallet credit refund.');
    expect(
      describeRestoreWalletCreditConfirmation(
        walletCredit({ refundedAtCancellation: false }),
        'driver_collected_cash',
      ),
    ).toBe('The rider keeps the MWK\u00a010,000 of wallet credit.');
  });
});

describe('getRideRestoreGate with cached results', () => {
  it('keeps a cached eligible preview checking while it refetches or is paused', () => {
    for (const fetchStatus of ['fetching', 'paused'] as const) {
      const gate = getRideRestoreGate({
        isPending: false,
        isError: false,
        fetchStatus,
        preview: preview(),
      });
      expect(gate.kind).toBe('checking');
      expect(canSendRideRestoreCode(gate)).toBe(false);
    }
    expect(
      getRideRestoreGate({
        isPending: false,
        isError: false,
        fetchStatus: 'idle',
        preview: preview(),
      }).kind,
    ).toBe('eligible');
  });

  it('keeps a cached legacy 404 checking until the new check settles', () => {
    const gate = getRideRestoreGate({
      isPending: false,
      isError: false,
      fetchStatus: 'paused',
      preview: null,
    });
    expect(gate.kind).toBe('checking');
    expect(canSendRideRestoreCode(gate)).toBe(false);
    expect(
      getRideRestoreGate({
        isPending: false,
        isError: false,
        fetchStatus: 'idle',
        preview: null,
      }).kind,
    ).toBe('unavailable');
  });
});

describe('parseRideRestorePreview', () => {
  it('accepts a C1 body', () => {
    expect(parseRideRestorePreview(preview())).toEqual(preview());
    expect(
      parseRideRestorePreview({
        eligible: true,
        bookedFare: 16350,
        walletCredit: null,
        promo: null,
      }),
    ).toEqual({
      eligible: true,
      blockReason: null,
      bookedFare: 16350,
      walletCredit: null,
      promo: null,
    });
  });

  it('rejects a null or malformed body instead of falling back', () => {
    expect(parseRideRestorePreview(null)).toBeNull();
    expect(parseRideRestorePreview('')).toBeNull();
    expect(parseRideRestorePreview([])).toBeNull();
    expect(
      parseRideRestorePreview({ ...preview(), eligible: 'yes' }),
    ).toBeNull();
    expect(
      parseRideRestorePreview({ ...preview(), bookedFare: Number.NaN }),
    ).toBeNull();
    expect(
      parseRideRestorePreview({
        ...preview(),
        walletCredit: { ...walletCredit(), canReclaim: 'true' },
      }),
    ).toBeNull();
  });

  it('rejects a non-string promo code', () => {
    expect(
      parseRideRestorePreview({
        ...preview(),
        promo: {
          code: 15,
          discount: 4650,
          releasedAtCancellation: true,
          canReconsume: true,
        },
      }),
    ).toBeNull();
  });
});
