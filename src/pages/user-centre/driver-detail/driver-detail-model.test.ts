import { describe, expect, it } from 'vitest';
import type { AdminDriverAppSettings } from '../../../api';
import type { Driver, DriverAppVersionPolicy, User } from '../../../types';
import {
  accessState,
  approvalConditions,
  canApproveNow,
  deactivateBlock,
  driverProblems,
  driverRights,
  driverTabFrom,
  emailState,
  listStatus,
  phoneState,
  problemCount,
  refundText,
  registrationNote,
  restrictionBlocksPayouts,
  versionStopsRides,
  withDriverTab,
} from './driver-detail-model';

const NOW = Date.parse('2026-12-20T10:00:00Z');

const driver = (patch: Partial<Driver> = {}): Driver =>
  ({
    id: 'driver-1',
    userId: 'user-1',
    email: 'driver@example.com',
    phone: '+265000000000',
    fullName: 'Example Driver',
    isActive: true,
    status: 'online',
    approvalStatus: 'approved',
    approvedAt: '2026-11-02T08:00:00Z',
    createdAt: '2026-10-30T08:00:00Z',
    licenseExpiry: '2028-01-01T00:00:00Z',
    hasLicenseOnFile: true,
    registrationFeeStatus: 'paid',
    registrationFeeAmountMwk: 20000,
    defaultPayoutMethodMasked: '•••• 000',
    platform: 'android',
    appVersion: '1.0.54',
    vehicles: [
      {
        id: 'vehicle-1',
        licensePlate: 'EX 0000',
        isActive: true,
        documents: [
          { id: 'c', documentType: 'cof', status: 'valid', isExpired: false },
          {
            id: 'i',
            documentType: 'insurance',
            status: 'valid',
            isExpired: false,
          },
        ],
      },
    ],
    ...patch,
  }) as unknown as Driver;

const user = (
  role: string,
  approvalPrivileges: Record<string, boolean> = {},
): User =>
  ({
    role: 'admin',
    adminRole: role,
    accountContext: 'admin',
    approvalPrivileges,
  }) as unknown as User;

const confirmed = {
  phoneApprovalIssue: null,
  phoneVerifiedAt: '2026-11-01T08:00:00Z',
};
const keys = (list: { key: string }[]) => list.map((item) => item.key);

describe('tab address', () => {
  it('opens the named tab, and Driver info without or with an unknown name', () => {
    expect(driverTabFrom('money')).toBe('money');
    expect(driverTabFrom(null)).toBe('info');
    expect(driverTabFrom('constructor')).toBe('info');
  });

  it('keeps the other parameters of the address', () => {
    const next = withDriverTab(new URLSearchParams('a=1&tab=info'), 'access');
    expect(next.toString()).toBe('a=1&tab=access');
  });
});

describe('rights', () => {
  it('gives a super admin every action', () => {
    expect(Object.values(driverRights(user('super_admin')))).toEqual(
      Array(7).fill(true),
    );
  });

  it('gives an ordinary admin only the actions our server accepts', () => {
    expect(driverRights(user('admin'))).toEqual({
      decide: false,
      scheduleBatch: false,
      control: false,
      disburse: false,
      manage: true,
      reviewDocuments: false,
      reviewVehicleRequests: false,
    });
  });

  it('lets an admin with the approval right decide, but not control access', () => {
    const rights = driverRights(
      user('admin', {
        canApproveDriverRequests: true,
        canApproveDocumentRequests: true,
      }),
    );
    expect(rights).toMatchObject({
      decide: true,
      reviewDocuments: true,
      scheduleBatch: false,
      control: false,
    });
  });

  it('gives nobody nothing by accident', () => {
    expect(Object.values(driverRights(null))).toEqual(Array(7).fill(false));
  });
});

describe('state row', () => {
  it('reads "Not known" until the API sends the phone state', () => {
    expect(phoneState(driver())).toMatchObject({
      kind: 'unknown',
      label: 'Not known',
    });
    expect(emailState(driver()).label).toBe('Not known');
    // A date alone does not tell us that our server accepts the number.
    expect(
      phoneState(driver({ phoneVerifiedAt: '2026-11-01T08:00:00Z' })).kind,
    ).toBe('unknown');
  });

  it('tells the phone states apart', () => {
    expect(phoneState(driver(confirmed)).label).toBe('Confirmed');
    const issue = (phoneApprovalIssue: string) =>
      phoneState(driver({ phoneApprovalIssue })).label;
    expect(issue('DRIVER_PHONE_NOT_CONFIRMED')).toBe('Not confirmed');
    expect(issue('DRIVER_PHONE_NOT_MALAWIAN')).toBe('Not Malawian');
    expect(issue('DRIVER_PHONE_MISSING')).toBe('No number');
    // A code we do not know yet is still a refusal.
    expect(issue('DRIVER_PHONE_NEW_RULE')).toBe('Not confirmed');
    expect(phoneState(driver({ ...confirmed, phone: ' ' })).label).toBe(
      'No number',
    );
    expect(emailState(driver({ emailVerifiedAt: null })).label).toBe(
      'Not confirmed',
    );
  });

  it('shows a rejected registration in the list before the online state', () => {
    expect(listStatus(driver({ approvalStatus: 'rejected' }))).toBe('rejected');
    expect(listStatus(driver({ isActive: false }))).toBe('inactive');
    expect(listStatus(driver())).toBe('online');
  });

  it('dates a rejection from registrationRejectedAt', () => {
    expect(
      registrationNote(
        driver({
          approvalStatus: 'rejected',
          registrationRejectedAt: '2026-12-01T08:00:00Z',
        }),
      ),
    ).toBe('01-12-2026');
  });

  it('shows an active suspension and drops one that has ended', () => {
    const until = (suspendedUntil: string) =>
      accessState(driver({ suspendedUntil }), NOW);
    expect(until('2026-12-27T10:00:00Z')).toEqual({
      pills: [{ label: 'Suspended', tone: 'danger' }],
      note: 'Suspended until 27-12-2026',
    });
    expect(until('2026-12-19T10:00:00Z').pills[0].label).toBe('Unrestricted');
  });

  it('calls only an approved account deactivated', () => {
    expect(accessState(driver({ isActive: false })).pills[0].label).toBe(
      'Deactivated',
    );
    expect(
      accessState(
        driver({ isActive: false, approvalStatus: 'pending_approval' }),
      ).pills[0].label,
    ).toBe('Inactive');
  });
});

describe('conditions for approval', () => {
  const pending = (patch: Partial<Driver> = {}) =>
    approvalConditions(
      driver({ approvalStatus: 'pending_approval', ...patch }),
    );

  it('does not lock Approve while the phone state is not known', () => {
    const conditions = pending();
    expect(conditions[0]).toMatchObject({ met: null, state: 'Not known' });
    expect(canApproveNow(conditions)).toBe(true);
  });

  it('locks Approve for a number we know is not confirmed', () => {
    expect(
      canApproveNow(
        pending({ phoneApprovalIssue: 'DRIVER_PHONE_NOT_CONFIRMED' }),
      ),
    ).toBe(false);
    expect(canApproveNow(pending(confirmed))).toBe(true);
  });

  it('locks Approve without the fee and while an earlier refund is open', () => {
    expect(
      canApproveNow(pending({ ...confirmed, registrationFeeStatus: 'unpaid' })),
    ).toBe(false);
    expect(
      canApproveNow(
        pending({ ...confirmed, registrationFeeRefundStatus: 'processing' }),
      ),
    ).toBe(false);
    expect(
      canApproveNow(
        pending({ ...confirmed, registrationFeeRefundStatus: 'succeeded' }),
      ),
    ).toBe(true);
  });
});

describe('open problems', () => {
  const policy = (enforcementMode: 'loose' | 'strict') =>
    ({
      currentVersion: '1.0.60',
      minVersionAndroid: '1.0.55.101',
      minVersionIos: '1.0.50',
      enforcementMode,
    }) as DriverAppVersionPolicy;

  it('finds none for a driver in order, also when the phone state is not known', () => {
    expect(driverProblems(driver(), {}, NOW)).toEqual([]);
  });

  it('counts a failed check instead of reporting that all is well', () => {
    expect(keys(driverProblems(driver(), { failed: true }, NOW))).toEqual([
      'unchecked',
    ]);
  });

  it('names an old app only when it stops rides', () => {
    expect(driverProblems(driver(), { policy: policy('loose') }, NOW)).toEqual(
      [],
    );
    expect(
      keys(driverProblems(driver(), { policy: policy('strict') }, NOW)),
    ).toEqual(['version']);
    expect(
      versionStopsRides(policy('strict'), {
        platform: 'android',
        appVersion: '1.0.55.100',
      }),
    ).toBe(false);
    expect(versionStopsRides(policy('strict'), {})).toBe(true);
  });

  it('names a missing device setting only when we enforce it', () => {
    const settings = (enforcementEnabled: boolean) =>
      ({
        driverId: 'driver-1',
        enforcementEnabled,
        devices: [
          {
            isCurrent: true,
            isFresh: true,
            issueCode: 'LOCATION_BACKGROUND_REQUIRED',
          },
        ],
      }) as unknown as AdminDriverAppSettings;
    expect(
      driverProblems(driver(), { settings: settings(false) }, NOW),
    ).toEqual([]);
    expect(
      driverProblems(driver(), { settings: settings(true) }, NOW)[0].title,
    ).toBe('Background location needed');
  });

  it('puts errors first and counts each problem in its own tab', () => {
    const problems = driverProblems(
      driver({
        defaultPayoutMethodMasked: null,
        licenseExpiry: '2026-12-01T00:00:00Z',
        suspendedUntil: '2026-12-27T10:00:00Z',
      }),
      { hasVehicleRequest: true },
      NOW,
    );
    expect(keys(problems)).toEqual([
      'suspended',
      'licence',
      'vehicle-request',
      'payout',
    ]);
    expect(problemCount(problems, 'access')).toBe(1);
    expect(problemCount(problems, 'devices')).toBeUndefined();
  });

  it('ignores the documents of an inactive vehicle', () => {
    const vehicles = driver().vehicles.map((vehicle) => ({
      ...vehicle,
      isActive: false,
      documents: [],
    }));
    expect(keys(driverProblems(driver({ vehicles }), {}, NOW))).toEqual([
      'no-vehicle',
    ]);
  });
});

describe('deactivate', () => {
  it('is free only when we know that there is no ride', () => {
    expect(deactivateBlock({ rides: [], isError: false })).toBeNull();
    expect(
      deactivateBlock({
        rides: [{ id: 'ride-1', status: 'accepted' }],
        isError: false,
      }),
    ).toContain('accepted or running ride');
    expect(deactivateBlock({ isError: false })).not.toBeNull();
    expect(deactivateBlock({ rides: [], isError: true })).toContain(
      'could not check',
    );
  });
});

describe('money', () => {
  it('tells a payout restriction from other restrictions', () => {
    const restricted = (capability: string) =>
      restrictionBlocksPayouts(
        driver({
          isAccessRestricted: true,
          accessRestriction: {
            restrictedCapabilities: [capability],
          } as unknown as Driver['accessRestriction'],
        }),
      );
    expect(restricted('payouts')).toBe(true);
    expect(restricted('all')).toBe(true);
    expect(restricted('go_online')).toBe(false);
  });

  it('writes the refund without inventing an amount', () => {
    expect(refundText(driver())).toBe('No refund needed');
    expect(
      refundText(driver({ registrationFeeRefundStatus: 'action_pending' })),
    ).toBe('Refund: action pending');
  });
});
