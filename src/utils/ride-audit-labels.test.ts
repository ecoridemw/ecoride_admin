import { describe, expect, it } from 'vitest';
import {
  formatAutomaticTripAttemptLabel,
  getAutomaticTripAttemptReason,
  getRideAuditEntryLocation,
  parseAutomaticTripAttemptDetails,
} from './ride-audit-labels';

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
  it('returns the reason unless the description already states it', () => {
    expect(
      getAutomaticTripAttemptReason(
        { description: 'automatic trip attempt.' },
        { reason: 'Route changed' },
      ),
    ).toBe('Route changed');
    expect(
      getAutomaticTripAttemptReason(
        { description: 'Automatic pickup rejected: route changed.' },
        { reason: 'Route changed' },
      ),
    ).toBeNull();
    expect(
      getAutomaticTripAttemptReason({ description: 'x' }, { reason: null }),
    ).toBeNull();
    expect(
      getAutomaticTripAttemptReason({ description: 'x' }, null),
    ).toBeNull();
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
