import { describe, expect, it } from 'vitest';
import type { AdminLiveRide, AdminRestoreCancelledRideResponse } from '../api';
import {
  EMPTY_EXTERNAL_DRIVER_PAYOUT,
  buildRideRestoreRequest,
  canRestoreCancelledRide,
  describeRideRestore,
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
