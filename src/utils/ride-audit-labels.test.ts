import { describe, expect, it } from 'vitest';
import {
  findRideAuditDescriptionCoordinates,
  formatAutomaticTripAttemptLabel,
  formatRideAuditDescription,
  getAutomaticTripAttemptReason,
  getRideAuditEntryLocation,
  getRideAuditStatus,
  parseAutomaticTripAttemptDetails,
} from './ride-audit-labels';

describe('findRideAuditDescriptionCoordinates', () => {
  it('finds both points in order while keeping punctuation and driver name outside their spans', () => {
    const description =
      'Mwayi Banda changed the destination from (-13.961231, 33.801472) to -13.957574, 33.793461.';
    const [before, after] = findRideAuditDescriptionCoordinates(description);
    expect(before).toMatchObject({ latitude: -13.961231, longitude: 33.801472 });
    expect(after).toMatchObject({ latitude: -13.957574, longitude: 33.793461 });
    expect(description.slice(0, before.start)).toBe(
      'Mwayi Banda changed the destination from (',
    );
    expect(description.slice(before.end, after.start)).toBe(') to ');
    expect(description.slice(after.end)).toBe('.');
    expect(description.slice(after.start, after.end)).toBe('-13.957574, 33.793461');
  });

  it.each([
    ['0, 0', 0, 0],
    ['Coordinates: -90, +180.', -90, 180],
    ['Pickup at (-13, 33.784115).', -13, 33.784115],
    ['Drop-off at +1.6e-7, -.314.', 1.6e-7, -0.314],
  ])('links %s', (description, latitude, longitude) => {
    expect(findRideAuditDescriptionCoordinates(description)).toEqual([
      expect.objectContaining({ latitude, longitude }),
    ]);
  });

  it('recognizes a recorded point even when the description uses whole numbers', () => {
    expect(
      findRideAuditDescriptionCoordinates('Observed (12, 34).', {
        latitude: 12,
        longitude: 34,
      }),
    ).toEqual([expect.objectContaining({ latitude: 12, longitude: 34 })]);
  });

  it.each([
    'Additional fare of MWK 2,000 requested.',
    'Amount: MK 12.50, 33.60.',
    'Refunded $12.50, 33.60 more due.',
    'Refunded 12.50, 33.60 MWK.',
    'Reference ID: 12.50, 33.60.',
    'IDs 12, 34 were recorded.',
    'Tracking value ab-13.95,33.74xy.',
    'Device /-13.95,33.74.',
    'Location −13.95, 33.74.',
    'Location -13.95, Infinity.',
    'Location 90.01, 180.000000.',
    'Location -90.000000, -180.000001.',
    'Malformed location -13.95, 33.74.1.',
    'Unexpected list -13.95, 33.74, 12.40, 35.50.',
  ])('leaves %s as prose', (description) => {
    expect(findRideAuditDescriptionCoordinates(description)).toEqual([]);
  });

  it('finds a valid point following an invalid pair', () => {
    expect(
      findRideAuditDescriptionCoordinates(
        'Destination changed from 100.00, 200.00 to -13.95, 33.74.',
      ),
    ).toEqual([expect.objectContaining({ latitude: -13.95, longitude: 33.74 })]);
  });
});

describe('getRideAuditStatus', () => {
  it.each([
    ['ride_requested', 'requested'],
    ['ride_scheduled', 'scheduled'],
    ['ride_accepted', 'accepted'],
    ['driver_arriving', 'driver_arriving'],
    ['driver_en_route', 'driver_en_route'],
    ['driver_arrived', 'driver_arrived'],
    ['trip_started', 'in_progress'],
    ['awaiting_payment', 'awaiting_payment'],
    ['awaiting_additional_payment', 'awaiting_additional_payment'],
    ['trip_completed', 'completed'],
    ['ride_completed', 'completed'],
    ['ride_cancelled', 'cancelled'],
  ])('maps the %s event to %s', (eventType, status) => {
    expect(getRideAuditStatus(eventType)).toBe(status);
  });

  it.each([
    'payment_collected',
    'wallet_settled',
    'admin_ride_completed',
    'admin_reassign',
    'ride_ended_early',
    'dropoff',
    'constructor',
    'future_event',
  ])('keeps %s as an audit action', (eventType) => {
    expect(getRideAuditStatus(eventType)).toBeUndefined();
  });
});

describe('formatAutomaticTripAttemptLabel', () => {
  it('names each phase of an automatic pickup and drop-off', () => {
    for (const phase of [
      'armed',
      'prepared',
      'committed',
      'cancelled',
      'rejected',
    ]) {
      expect(
        formatAutomaticTripAttemptLabel({ kind: 'auto_pickup', phase }),
      ).toBe(`Automatic pickup ${phase}`);
      expect(
        formatAutomaticTripAttemptLabel({ kind: 'auto_dropoff', phase }),
      ).toBe(`Automatic drop-off ${phase}`);
    }
  });

  it('falls back to readable labels for unknown or missing values', () => {
    expect(
      formatAutomaticTripAttemptLabel({
        kind: 'auto_pickup',
        phase: 'route_hash_changed',
      }),
    ).toBe('Automatic pickup route hash changed');
    expect(
      formatAutomaticTripAttemptLabel({ kind: 'auto_other', phase: 'armed' }),
    ).toBe('Automatic trip armed');
    expect(formatAutomaticTripAttemptLabel({ kind: null, phase: null })).toBe(
      'Automatic trip attempt',
    );
    expect(formatAutomaticTripAttemptLabel(null)).toBe(
      'Automatic trip attempt',
    );
  });

  it('does not read inherited object keys as labels', () => {
    expect(
      formatAutomaticTripAttemptLabel({
        kind: 'constructor',
        phase: '__proto__',
      }),
    ).toBe('Automatic trip proto');
    expect(
      formatAutomaticTripAttemptLabel({
        kind: 'auto_pickup',
        phase: 'toString',
      }),
    ).toBe('Automatic pickup tostring');
  });

  it('ignores case and surrounding spaces', () => {
    expect(
      formatAutomaticTripAttemptLabel({
        kind: ' Auto_Dropoff ',
        phase: 'COMMITTED',
      }),
    ).toBe('Automatic drop-off committed');
  });
});

describe('parseAutomaticTripAttemptDetails', () => {
  it('reads camelCase and PascalCase details', () => {
    expect(
      parseAutomaticTripAttemptDetails({
        kind: 'auto_pickup',
        phase: 'rejected',
        attemptId: 'a-1',
        reason: 'Route changed',
        occurredAtUtc: '2026-12-11T08:20:00Z',
      }),
    ).toEqual({
      kind: 'auto_pickup',
      phase: 'rejected',
      attemptId: 'a-1',
      reason: 'Route changed',
      occurredAtUtc: '2026-12-11T08:20:00Z',
    });
    expect(
      parseAutomaticTripAttemptDetails({
        Kind: 'auto_dropoff',
        Phase: 'armed',
      }),
    ).toMatchObject({ kind: 'auto_dropoff', phase: 'armed', reason: null });
  });

  it('treats invalid payloads and values as absent', () => {
    expect(parseAutomaticTripAttemptDetails(null)).toBeNull();
    expect(parseAutomaticTripAttemptDetails('auto_pickup')).toBeNull();
    expect(parseAutomaticTripAttemptDetails([])).toBeNull();
    expect(
      parseAutomaticTripAttemptDetails({ kind: 7, phase: ' ', reason: {} }),
    ).toEqual({
      kind: null,
      phase: null,
      attemptId: null,
      reason: null,
      occurredAtUtc: null,
    });
  });
});

describe('getAutomaticTripAttemptReason', () => {
  it('returns the reason whenever it is present', () => {
    expect(getAutomaticTripAttemptReason({ reason: 'Route changed' })).toBe(
      'Route changed',
    );
    expect(getAutomaticTripAttemptReason({ reason: null })).toBeNull();
    expect(getAutomaticTripAttemptReason({ reason: 'Route changed.' })).toBe(
      'Route changed',
    );
    expect(
      getAutomaticTripAttemptReason({ reason: 'Route changed...  ' }),
    ).toBe('Route changed');
    expect(getAutomaticTripAttemptReason({ reason: '.' })).toBeNull();
    expect(getAutomaticTripAttemptReason(null)).toBeNull();
  });
});

describe('getRideAuditEntryLocation', () => {
  it('returns a valid coordinate pair only', () => {
    expect(
      getRideAuditEntryLocation({ latitude: -13.98, longitude: 33.78 }),
    ).toEqual({ latitude: -13.98, longitude: 33.78 });
    expect(getRideAuditEntryLocation({})).toBeNull();
    expect(
      getRideAuditEntryLocation({ latitude: -13.98, longitude: null }),
    ).toBeNull();
    expect(
      getRideAuditEntryLocation({ latitude: 95, longitude: 33.78 }),
    ).toBeNull();
    expect(
      getRideAuditEntryLocation({ latitude: Number.NaN, longitude: 33.78 }),
    ).toBeNull();
  });
});

describe('ride payment descriptions', () => {
  it('replaces the legacy lowercase status with a sentence', () => {
    expect(
      formatRideAuditDescription({
        eventType: 'awaiting_additional_payment',
        description: 'awaiting additional payment.',
      }),
    ).toBe('The ride reached drop-off and is awaiting payment of the additional fare.');
  });

  it('preserves specific amounts, outcomes and other event descriptions', () => {
    const description = 'Additional fare of MWK 2,000 requested.';
    for (const eventType of ['awaiting_additional_payment', 'payment_initiated']) {
      expect(formatRideAuditDescription({ eventType, description })).toBe(description);
    }
  });
});
