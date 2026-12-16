import { describe, expect, it } from 'vitest';
import type { RiderAccountAuditChannel } from '../types';
import {
  formatAuditDate,
  getAuditChannels,
  getMfaSummary,
} from './rider-account-audit';

const noEvidence: RiderAccountAuditChannel = {
  hasContact: true,
  verifiedAt: null,
  mfaEnabled: false,
  mfaConfirmedAt: null,
};

describe('rider account audit display', () => {
  it('keeps current verification, MFA settings and historical evidence independent', () => {
    const [email, phone] = getAuditChannels(
      { email: 'rider@example.test', phone: '+265 000 000 018' },
      {
        email: { ...noEvidence, mfaEnabled: true },
        phone: {
          ...noEvidence,
          verifiedAt: '2026-12-04T07:20:00Z',
          mfaConfirmedAt: '2026-12-11T15:42:00Z',
        },
      },
    );

    expect(email).toMatchObject({
      verification: 'Unverified',
      verifiedAt: 'No record',
      mfaEnabled: true,
      mfaConfirmedAt: 'No record',
    });
    expect(phone).toMatchObject({
      contact: '+265 ••• ••• 018',
      verification: 'Verified',
      verifiedAt: '04-12-2026, 09:20:00',
      mfaEnabled: false,
      mfaConfirmedAt: '11-12-2026, 17:42:00',
    });
  });

  it('distinguishes a missing contact from unavailable fields and hides stale contact data', () => {
    const [email, phone] = getAuditChannels(
      { email: 'stale@example.test', phone: '+265 000 000 018' },
      {
        email: {
          ...noEvidence,
          hasContact: false,
          verifiedAt: '2026-12-04T07:20:00Z',
          mfaConfirmedAt: '2026-12-11T15:42:00Z',
        },
        phone: { hasContact: true, verifiedAt: 'bad date' },
      },
    );

    expect(email).toMatchObject({
      contact: null,
      verification: 'No contact',
      verifiedAt: 'No record',
      mfaConfirmedAt: 'No record',
    });
    expect(phone).toMatchObject({
      verification: 'Unavailable',
      verifiedAt: 'Unavailable',
      mfaEnabled: undefined,
      mfaConfirmedAt: 'Unavailable',
    });
    expect(
      getAuditChannels({}, undefined).map((channel) => channel.verification),
    ).toEqual(['Unavailable', 'Unavailable']);
  });

  it('reports explicit disabled settings and preserves uncertainty with a partial MFA response', () => {
    expect(getMfaSummary()).toEqual({ label: 'Unavailable', tone: 'neutral' });
    expect(getMfaSummary({ email: noEvidence, phone: noEvidence }).label).toBe(
      'Disabled',
    );
    expect(
      getMfaSummary({ phone: { ...noEvidence, mfaEnabled: true } }).label,
    ).toBe('Phone enabled · Email unavailable');
    const enabled = { ...noEvidence, mfaEnabled: true };
    expect(getMfaSummary({ email: enabled, phone: enabled }).label).toBe(
      'Email and phone enabled',
    );
  });

  it('uses CAT across midnight without interpreting API null as unavailable', () => {
    expect(formatAuditDate('2026-12-31T22:15:00Z')).toBe(
      '01-01-2027, 00:15:00',
    );
    expect(formatAuditDate(null)).toBe('No record');
    expect(formatAuditDate(undefined)).toBe('Unavailable');
  });
});
