import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import type { AdminDriverAppSettings } from '../../../api';
import type {
  Driver,
  DriverAppVersionPolicy,
  DriverComplianceSummary,
  DriverVehicleRequest,
  User,
  VehicleDocument,
} from '../../../types';
import {
  accessState,
  approvalConditions,
  batchRefusal,
  canApproveNow,
  deactivateBlock,
  documentReview,
  documentState,
  driverProblems,
  driverRights,
  driverTabFrom,
  emailState,
  failedChecks,
  keepSavedDriver,
  listStatus,
  phoneState,
  problemCount,
  refundText,
  registrationNote,
  restrictionBlocksPayouts,
  rideBlock,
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
    expect(
      keys(driverProblems(driver(), { failed: ['devices'] }, NOW)),
    ).toEqual(['unchecked-devices']);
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

describe('vehicle documents', () => {
  /** Our server keeps `approvedAt` of the first approval through a renewal and its rejection. */
  const renewed = (patch: Partial<VehicleDocument> = {}) =>
    ({
      id: 'document-1',
      documentType: 'cof',
      status: 'pending_review',
      daysUntilExpiry: 300,
      cofExpiryDate: '2027-10-01T00:00:00Z',
      approvedAt: '2026-01-05T08:00:00Z',
      approvedByName: 'Example Admin',
      ...patch,
    }) as VehicleDocument;

  it('shows a rejected renewal with its reason, although an earlier approval is on file', () => {
    const document = renewed({ rejectionReason: 'The picture is cut off.' });
    expect(documentState(document).label).toBe('Rejected');
    expect(documentReview(document)).toBe('Rejected: The picture is cut off.');
  });

  it('does not call a renewal approved before we have reviewed it', () => {
    expect(documentState(renewed()).label).toBe('Pending Review');
    expect(documentReview(renewed())).toBe(
      'Waits for our review. Earlier approval: 05-01-2026',
    );
  });

  it('names the approval once the document is valid', () => {
    expect(documentReview(renewed({ status: 'valid' }))).toMatch(
      /^Approved 05-01-2026, .* by Example Admin$/,
    );
  });

  it('puts the reason of a rejected renewal into the open problems', () => {
    const vehicle = {
      ...driver().vehicles[0],
      isActive: true,
      documents: [renewed({ rejectionReason: 'The picture is cut off.' })],
    };
    const problem = driverProblems(
      driver({ vehicles: [vehicle] }),
      {},
      NOW,
    ).find(({ key }) => key === `${vehicle.id}-cof`);
    expect(problem?.title).toMatch(/was rejected$/);
    expect(problem?.body).toBe('The picture is cut off.');
  });
});

describe('driver who is not eligible', () => {
  const summary = (isDeactivatedForCompliance = true) =>
    ({
      isDeactivatedForCompliance,
      vehicles: [],
    }) as unknown as DriverComplianceSummary;
  const paper = (
    documentType: 'cof' | 'insurance',
    status: string,
    daysUntilExpiry: number,
  ) => {
    const expiry = new Date(NOW + daysUntilExpiry * 86_400_000).toISOString();
    return {
      id: documentType,
      documentType,
      status,
      daysUntilExpiry,
      cofExpiryDate: expiry,
      insuranceExpiryDate: expiry,
    } as unknown as VehicleDocument;
  };
  const vehicle = (documents: VehicleDocument[], patch = {}) => ({
    ...driver().vehicles[0],
    documents,
    ...patch,
  });
  const valid = [paper('cof', 'valid', 340), paper('insurance', 'valid', 150)];
  const blocked = (
    vehicles: Driver['vehicles'] = [vehicle(valid)],
    patch: Partial<Driver> = {},
  ) =>
    driver({
      isEligible: false,
      ineligibilityReason: 'Vehicle compliance documents have expired',
      vehicles,
      ...patch,
    });
  const first = (vehicles: Driver['vehicles']) =>
    rideBlock(blocked(vehicles), summary(), NOW)?.first;

  it('is never called unrestricted or free of problems', () => {
    const block = rideBlock(blocked(), summary(), NOW);
    expect(accessState(blocked(), NOW, block).pills).toEqual([
      { label: 'Not eligible', tone: 'danger' },
    ]);
    const [problem] = driverProblems(blocked(), { compliance: summary() }, NOW);
    expect(problem).toMatchObject({
      tone: 'error',
      title: 'Not eligible for rides',
      tab: 'access',
    });
    expect(problem.body).toContain(
      'Saved reason: Vehicle compliance documents have expired.',
    );
  });

  it('can be freed when our server has both documents saved as valid', () => {
    expect(first([vehicle(valid)])).toBeNull();
  });

  it('stays closed for a document that expires soon, and names it', () => {
    // Our server compares the saved status, so a date in the future is not enough.
    expect(
      first([vehicle([valid[0], paper('insurance', 'expiring_soon', 20)])]),
    ).toContain('Insurance of EX 0000 (20 days left)');
  });

  it('names each document in the way, on the vehicle that needs the least', () => {
    const worse = vehicle([], { id: 'vehicle-2', licensePlate: 'EX 0002' });
    const text = first([
      worse,
      vehicle([valid[0], paper('insurance', 'pending_review', 300)]),
    ]);
    expect(text).toContain('Insurance of EX 0000 (waits for our review)');
    expect(text).not.toContain('EX 0002');
    expect(first([worse])).toContain(
      'Certificate of Fitness of EX 0002 (missing), Insurance of EX 0002 (missing)',
    );
    expect(
      first([vehicle([valid[0], paper('insurance', 'valid', -1)])]),
    ).toContain('(expired)');
    expect(
      first([
        vehicle([
          valid[0],
          {
            ...paper('insurance', 'pending_review', 300),
            rejectionReason: 'Cut off',
          },
        ]),
      ]),
    ).toContain('(rejected)');
  });

  it('says that a renewal waits for our review, not that the older document expired', () => {
    const expired = paper('insurance', 'expired', -3);
    const renewal = {
      status: 'pending',
      requestType: 'update',
      driverId: driver().id,
      vehicleId: driver().vehicles[0].id,
      insurancePictureUrl: 'renewal.jpg',
    } as DriverVehicleRequest;
    const text = (
      documents: VehicleDocument[],
      requests: DriverVehicleRequest[] = [],
    ) =>
      rideBlock(blocked([vehicle(documents)]), summary(), NOW, requests)?.first;
    const waits = 'Insurance of EX 0000 (waits for our review)';

    // A renewal can come in a vehicle request. The older document then stays until we approve the request.
    expect(text([valid[0], expired], [renewal])).toContain(waits);
    expect(
      text([valid[0], expired, paper('insurance', 'pending_review', 300)]),
    ).toContain(waits);

    const others: Partial<DriverVehicleRequest>[] = [
      { status: 'rejected' },
      { vehicleId: 'vehicle-2' },
      { insurancePictureUrl: undefined, cofPictureUrl: 'other.jpg' },
    ];
    for (const other of others)
      expect(text([valid[0], expired], [{ ...renewal, ...other }])).toContain(
        'Insurance of EX 0000 (expired)',
      );
    // A waiting renewal does not lift the block, and does not hold back a document that is still valid.
    expect(text(valid, [renewal])).toBeNull();
  });

  it('does not count an inactive vehicle', () => {
    expect(first([vehicle(valid, { isActive: false })])).toContain(
      'no active vehicle',
    );
  });

  it('does not call our own text a saved reason', () => {
    // "Activate" makes the driver eligible and clears the reason, but leaves the document block.
    const activated = blocked(undefined, {
      isEligible: true,
      ineligibilityReason: undefined,
    });
    expect(rideBlock(activated, summary(), NOW)).toMatchObject({
      kind: 'documents',
      savedReason: null,
    });
    const body = driverProblems(activated, { compliance: summary() }, NOW)[0]
      .body;
    expect(body).not.toContain('Saved reason');
    expect(body).toContain('expired vehicle documents');
    const other = blocked(undefined, { ineligibilityReason: undefined });
    expect(driverProblems(other, {}, NOW)[0].body).toContain(
      'No reason is saved.',
    );
  });

  it('keeps the reason of a deactivated account out of the document block', () => {
    const deactivated = blocked(undefined, {
      isActive: false,
      ineligibilityReason: 'Asked us to close the account',
    });
    expect(rideBlock(deactivated, summary(), NOW)).toEqual({
      kind: 'documents',
      savedReason: null,
      first: 'Activate the account first.',
    });
  });

  it('gets Activate for any other reason, also when the summary is not there', () => {
    const licence = blocked(undefined, {
      ineligibilityReason: "Driver's license has expired",
    });
    expect(rideBlock(licence, summary(false), NOW)?.kind).toBe('other');
    expect(rideBlock(licence, undefined, NOW)?.kind).toBe('other');
  });

  it('is a matter for approved drivers only', () => {
    expect(
      rideBlock(blocked(undefined, { approvalStatus: 'pending_approval' })),
    ).toBeNull();
    expect(
      rideBlock(driver({ isEligible: true }), summary(false), NOW),
    ).toBeNull();
  });
});

describe('failed checks', () => {
  const fine = { isError: false, data: {} };
  const checks = {
    policy: fine,
    settings: fine,
    requests: fine,
    compliance: fine,
  };

  it('reports a failed reload of the document block, also with older data on the page', () => {
    expect(failedChecks(checks)).toEqual([]);
    expect(
      failedChecks({ ...checks, compliance: { isError: true, data: {} } }),
    ).toEqual(['documents']);
    expect(failedChecks({ ...checks, compliance: { isError: true } })).toEqual([
      'documents',
    ]);
  });

  it('reports the other checks when they never loaded', () => {
    expect(
      failedChecks({
        ...checks,
        settings: { isError: true },
        requests: { isError: true },
      }),
    ).toEqual(['devices', 'requests']);
  });

  it('names a failed load of the vehicle requests in the Vehicles tab', () => {
    const problems = driverProblems(driver(), { failed: ['requests'] }, NOW);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({
      title: 'We could not check for vehicle requests',
      tab: 'vehicles',
    });
  });

  it('keeps the failed checks apart', () => {
    const problems = driverProblems(
      driver(),
      { failed: ['devices', 'requests', 'documents'] },
      NOW,
    );
    expect(problems.map(({ tab }) => tab)).toEqual([
      'devices',
      'vehicles',
      'access',
    ]);
  });
});

describe('after a decision', () => {
  it('shows what our server saved, also when the reload fails', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(
      ['driver', 'driver-1'],
      driver({ approvalStatus: 'pending_approval', phoneApprovalIssue: null }),
    );
    keepSavedDriver(queryClient, driver({ approvalStatus: 'approved' }));
    expect(queryClient.getQueryData(['driver', 'driver-1'])).toMatchObject({
      approvalStatus: 'approved',
      // An answer without the field does not erase what we know.
      phoneApprovalIssue: null,
    });
  });
});

describe('batch approval', () => {
  it('shows our own refusals and hides any other server text', () => {
    expect(
      batchRefusal({
        error: 'The phone number is not confirmed.',
        code: 'DRIVER_PHONE_NOT_CONFIRMED',
      }),
    ).toBe('The phone number is not confirmed.');
    expect(
      batchRefusal({
        error:
          'Driver registration fee has not been paid. Confirm payment before approval.',
      }),
    ).toMatch(/^Driver registration fee has not been paid/);
    expect(
      batchRefusal({
        error: '23505: duplicate key value violates unique constraint',
      }),
    ).toBe(
      'Our server could not approve this driver. Open the driver and try again.',
    );
  });
});
