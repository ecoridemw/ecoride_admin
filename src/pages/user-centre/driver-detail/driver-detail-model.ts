import type { QueryClient } from '@tanstack/react-query';
import type {
  AdminDriverAppSettings,
  AdminDriverAppSettingsDevice,
  AdminLiveRide,
  BatchApprovalFailure,
} from '../../../api';
import type { StatusPillTone } from '../../../components';
import type {
  Driver,
  DriverAppVersionPolicy,
  DriverComplianceSummary,
  User,
  Vehicle,
  VehicleDocument,
} from '../../../types';
import { hasAdminTier, hasAnyAdminTier } from '../../../utils/admin-access';
import { driverVehicleCards } from '../../../utils/admin-vehicle';
import { formatDate, formatMK, formatOsLabel } from '../../../utils/formatters';
import {
  compareVersions,
  formatAppVersion,
} from '../../../utils/version-utils';

export type StatePill = { label: string; tone: StatusPillTone };

export const dateOnly = (value?: string | null) =>
  value ? formatDate(value, { mode: 'date' }) : '—';
export const inFuture = (value?: string | null, now = Date.now()) =>
  Boolean(value && new Date(value).getTime() > now);

const DAY_MS = 86_400_000;
/** How long before its end a licence counts as expiring. */
const LICENCE_WARNING_DAYS = 30;

// Tabs ---------------------------------------------------------------------

export const DRIVER_TABS = [
  { value: 'info', label: 'Driver info' },
  { value: 'stats', label: 'Stats & activity' },
  { value: 'devices', label: 'Devices' },
  { value: 'vehicles', label: 'Vehicles' },
  { value: 'money', label: 'Money' },
  { value: 'access', label: 'Access' },
] as const;
export type DriverTab = (typeof DRIVER_TABS)[number]['value'];

/** The tab named in the address (`?tab=`); Driver info when none or an unknown one is named. */
export function driverTabFrom(value: string | null): DriverTab {
  return DRIVER_TABS.find((tab) => tab.value === value)?.value ?? 'info';
}

/** The address of a tab: every other parameter stays. */
export function withDriverTab(
  current: URLSearchParams,
  tab: DriverTab,
): URLSearchParams {
  const next = new URLSearchParams(current);
  next.set('tab', tab);
  return next;
}

// Rights -------------------------------------------------------------------

export type DriverRights = {
  /** Approve, reject and reverse a rejection. */
  decide: boolean;
  scheduleBatch: boolean;
  /** Send offline, suspend, restrict, block sign-in, activate and deactivate. */
  control: boolean;
  disburse: boolean;
  /** Edit, corporate enrolment, update SMS and vehicle changes. */
  manage: boolean;
  reviewDocuments: boolean;
  reviewVehicleRequests: boolean;
};

/** Each action goes only to the people our server lets use it. The server stays the authority. */
export function driverRights(user: User | null | undefined): DriverRights {
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const privileges = user?.approvalPrivileges;
  return {
    decide: isSuperAdmin || privileges?.canApproveDriverRequests === true,
    scheduleBatch: isSuperAdmin,
    control: isSuperAdmin,
    disburse: isSuperAdmin,
    manage: hasAnyAdminTier(user, ['admin', 'super_admin']),
    reviewDocuments:
      isSuperAdmin || privileges?.canApproveDocumentRequests === true,
    reviewVehicleRequests:
      isSuperAdmin ||
      hasAdminTier(user, 'fleet_manager') ||
      privileges?.canApproveVehicleRequests === true,
  };
}

// State row ----------------------------------------------------------------

export type PhoneKind =
  'missing' | 'unknown' | 'foreign' | 'unconfirmed' | 'confirmed';

/**
 * Our server judges the number (`phoneApprovalIssue`). An absent answer (an API without the field) reads
 * "Not known", which differs from null: null means that the server accepts the number.
 */
export function phoneState(
  driver: Pick<Driver, 'phone' | 'phoneApprovalIssue'>,
): StatePill & { kind: PhoneKind } {
  const issue = driver.phoneApprovalIssue;
  if (!driver.phone?.trim() || issue === 'DRIVER_PHONE_MISSING')
    return { kind: 'missing', label: 'No number', tone: 'danger' };
  if (issue === undefined)
    return { kind: 'unknown', label: 'Not known', tone: 'neutral' };
  if (issue === null)
    return { kind: 'confirmed', label: 'Confirmed', tone: 'success' };
  return issue === 'DRIVER_PHONE_NOT_MALAWIAN'
    ? { kind: 'foreign', label: 'Not Malawian', tone: 'danger' }
    : { kind: 'unconfirmed', label: 'Not confirmed', tone: 'danger' };
}

export function emailState(driver: Pick<Driver, 'emailVerifiedAt'>): StatePill {
  if (driver.emailVerifiedAt) return { label: 'Confirmed', tone: 'success' };
  return driver.emailVerifiedAt === undefined
    ? { label: 'Not known', tone: 'neutral' }
    : { label: 'Not confirmed', tone: 'warning' };
}

export function registrationNote(driver: Driver): string {
  if (driver.approvalStatus === 'approved')
    return `${dateOnly(driver.approvedAt)}${driver.approvedByName ? ` by ${driver.approvedByName}` : ''}`;
  if (driver.approvalStatus === 'rejected')
    return dateOnly(driver.registrationRejectedAt ?? driver.rejectedAt);
  return `Sent ${dateOnly(driver.createdAt)}`;
}

/** The status of the driver list: a registration that is not approved comes before the online state. */
export function listStatus(
  driver: Pick<Driver, 'approvalStatus' | 'isActive'> & { status: string },
): string {
  if (driver.approvalStatus && driver.approvalStatus !== 'approved')
    return driver.approvalStatus;
  return driver.isActive ? driver.status : 'inactive';
}

/** Why our server refuses an approved driver who wants to go online, apart from the limits an admin sets. */
export type RideBlock = {
  /** `documents`: our daily check found expired vehicle documents. Only its own address lifts that block. */
  kind: 'documents' | 'other';
  reason: string;
  /** What has to happen before we lift the block, or null when we can do it now. */
  first: string | null;
};

/**
 * "Activate" makes a driver eligible again but leaves the document block, so `isEligible` alone does not tell us
 * that a driver can go online. The compliance summary holds the block.
 */
export function rideBlock(
  driver: Driver,
  compliance?: DriverComplianceSummary,
): RideBlock | null {
  if (driver.approvalStatus !== 'approved') return null;
  if (compliance?.isDeactivatedForCompliance) {
    const isValid = (status: string) =>
      status === 'valid' || status === 'expiring_soon';
    const active = new Set(
      driver.vehicles.filter((item) => item.isActive).map((item) => item.id),
    );
    const hasValidVehicle = compliance.vehicles.some(
      (item) =>
        active.has(item.vehicleId) &&
        isValid(item.cofStatus) &&
        isValid(item.insuranceStatus),
    );
    return {
      kind: 'documents',
      // The saved reason of a deactivated account is about the deactivation. Lifting the block would erase it.
      reason:
        (driver.isActive && driver.ineligibilityReason) ||
        'Vehicle documents had expired',
      first: !driver.isActive
        ? 'Activate the account first.'
        : hasValidVehicle
          ? null
          : 'An active vehicle of the driver needs a valid Certificate of Fitness and a valid insurance first.',
    };
  }
  // A deactivated account shows its reason itself.
  return driver.isActive && driver.isEligible === false
    ? {
        kind: 'other',
        reason: driver.ineligibilityReason || 'No reason saved',
        first: null,
      }
    : null;
}

/** What limits the driver now, hardest first. An empty list means nothing does. */
export function accessState(
  driver: Driver,
  now = Date.now(),
  block: RideBlock | null = null,
): { pills: StatePill[]; note: string | null } {
  const pills: StatePill[] = [];
  if (!driver.isActive)
    pills.push(
      driver.approvalStatus === 'approved'
        ? { label: 'Deactivated', tone: 'danger' }
        : { label: 'Inactive', tone: 'neutral' },
    );
  if (driver.signInBlock)
    pills.push({ label: 'Sign-in blocked', tone: 'danger' });
  const suspended = inFuture(driver.suspendedUntil, now);
  if (suspended) pills.push({ label: 'Suspended', tone: 'danger' });
  if (driver.isAccessRestricted)
    pills.push({ label: 'Restricted', tone: 'danger' });
  if (block) pills.push({ label: 'Not eligible', tone: 'danger' });
  const end = driver.signInBlock?.blockedUntil
    ? `Blocked until ${dateOnly(driver.signInBlock.blockedUntil)}`
    : suspended
      ? `Suspended until ${dateOnly(driver.suspendedUntil)}`
      : driver.accessRestriction?.restrictedUntil && driver.isAccessRestricted
        ? `Restricted until ${dateOnly(driver.accessRestriction.restrictedUntil)}`
        : null;
  return {
    pills: pills.length ? pills : [{ label: 'Unrestricted', tone: 'success' }],
    note: end,
  };
}

// Registration fee ---------------------------------------------------------

export function refundText(driver: Driver): string {
  const status = driver.registrationFeeRefundStatus;
  if (!status || status === 'not_required') return 'No refund needed';
  const amount =
    driver.registrationFeeRefundAmountMwk == null
      ? 'Refund'
      : `Refund of ${formatMK(driver.registrationFeeRefundAmountMwk)}`;
  const destination = driver.registrationFeeRefundMaskedDestination
    ? ` to ${driver.registrationFeeRefundMaskedDestination}`
    : '';
  if (status === 'succeeded')
    return `${amount} paid${destination}${driver.registrationFeeRefundedAt ? ` on ${dateOnly(driver.registrationFeeRefundedAt)}` : ''}`;
  return `${amount}${destination}: ${status.replace(/_/g, ' ')}`;
}

// Conditions for approval --------------------------------------------------

export type ApprovalCondition = {
  key: string;
  name: string;
  /** `null`: our API does not tell us; the server decides when we approve. */
  met: boolean | null;
  state: string;
  detail: string;
};

const PHONE_DETAILS: Record<PhoneKind, string> = {
  missing: 'The applicant adds a Malawian mobile number in the Driver app.',
  unknown: 'We cannot see here yet whether this number is confirmed.',
  foreign: 'The applicant adds a Malawian mobile number in the Driver app.',
  unconfirmed:
    'The applicant confirms it in the Driver app: Account, Login & Security, Phone Verification.',
  confirmed: '',
};

export function approvalConditions(driver: Driver): ApprovalCondition[] {
  const phone = phoneState(driver);
  const paid = driver.registrationFeeStatus === 'paid';
  const amount =
    driver.registrationFeeAmountMwk == null
      ? ''
      : formatMK(driver.registrationFeeAmountMwk);
  const conditions: ApprovalCondition[] = [
    {
      key: 'phone',
      name: 'Malawian phone number',
      met: phone.kind === 'unknown' ? null : phone.kind === 'confirmed',
      state: phone.label,
      detail:
        phone.kind === 'confirmed'
          ? driver.phoneVerifiedAt
            ? `On ${dateOnly(driver.phoneVerifiedAt)}`
            : ''
          : PHONE_DETAILS[phone.kind],
    },
    {
      key: 'fee',
      name: 'Registration fee',
      met: paid,
      state: paid ? 'Paid' : 'Unpaid',
      detail: paid
        ? [
            amount,
            driver.registrationFeePaidAt &&
              `on ${dateOnly(driver.registrationFeePaidAt)}`,
          ]
            .filter(Boolean)
            .join(' ')
        : amount && `${amount} due`,
    },
  ];
  const refund = driver.registrationFeeRefundStatus;
  if (refund && refund !== 'not_required' && refund !== 'succeeded')
    conditions.push({
      key: 'refund',
      name: 'Earlier fee refund',
      met: false,
      state: refund === 'failed' ? 'Failed' : 'Open',
      detail: 'We finish the refund of the earlier application first.',
    });
  return conditions;
}

/** A condition we cannot see does not lock Approve: our server decides. */
export const canApproveNow = (conditions: ApprovalCondition[]) =>
  conditions.every((condition) => condition.met !== false);

/**
 * Puts the driver our server saved on the page at once, so a failed reload cannot leave the old state there.
 * A field that is missing in the answer keeps its value.
 */
export const keepSavedDriver = (queryClient: QueryClient, saved: Driver) =>
  queryClient.setQueryData<Driver>(['driver', saved.id], (current) => ({
    ...current,
    ...saved,
  }));

/** The refusals of our server that have no `code` yet. */
const OWN_REFUSAL = /^Driver (registration fee|is not pending approval)/;

/** Why a batch left a driver out. Our server also sends the text of unexpected errors, which stays out of the page. */
export const batchRefusal = ({
  error,
  code,
}: Pick<BatchApprovalFailure, 'error' | 'code'>) =>
  code || OWN_REFUSAL.test(error)
    ? error
    : 'Our server could not approve this driver. Open the driver and try again.';

// Vehicle documents --------------------------------------------------------

export function documentState(document?: VehicleDocument): StatePill {
  if (!document) return { label: 'Missing', tone: 'neutral' };
  if (
    document.isExpired ||
    document.status === 'expired' ||
    (document.daysUntilExpiry != null && document.daysUntilExpiry < 0)
  )
    return { label: 'Expired', tone: 'danger' };
  // Our server clears the reason on a new upload and on approval, but keeps the date of an earlier approval.
  if (document.rejectionReason) return { label: 'Rejected', tone: 'danger' };
  if (document.status === 'pending_review')
    return { label: 'Pending Review', tone: 'info' };
  if (document.status === 'expiring_soon')
    return { label: 'Expiring Soon', tone: 'warning' };
  return { label: 'Valid', tone: 'success' };
}

export function documentReview(document: VehicleDocument): string {
  if (document.rejectionReason) return `Rejected: ${document.rejectionReason}`;
  if (document.status === 'pending_review')
    return document.approvedAt
      ? `Waits for our review. Earlier approval: ${dateOnly(document.approvedAt)}`
      : 'Waits for our review';
  return document.approvedAt
    ? `Approved ${formatDate(document.approvedAt)}${document.approvedByName ? ` by ${document.approvedByName}` : ''}`
    : '—';
}

export const documentName = (type: VehicleDocument['documentType']) =>
  type === 'cof' ? 'Certificate of Fitness' : 'Insurance';
export const documentExpiry = (document?: VehicleDocument) =>
  document?.documentType === 'insurance'
    ? document.insuranceExpiryDate
    : document?.cofExpiryDate;

// Devices ------------------------------------------------------------------

const READINESS_LABELS: Record<string, string> = {
  LOCATION_SERVICE_DISABLED: 'Location services off',
  LOCATION_PERMISSION_REQUIRED: 'Location permission needed',
  LOCATION_PRECISE_REQUIRED: 'Precise location needed',
  LOCATION_BACKGROUND_REQUIRED: 'Background location needed',
  LOCATION_FIX_UNAVAILABLE: 'No recent GPS fix',
  NOTIFICATIONS_REQUIRED: 'Notifications needed',
  RIDE_OFFER_CHANNEL_REQUIRED: 'Ride-offer channel needed',
  FULL_SCREEN_ACCESS_REQUIRED: 'Full-screen access needed',
};

export function readinessPill(device: AdminDriverAppSettingsDevice): StatePill {
  if (!device.isFresh) return { label: 'Stale report', tone: 'neutral' };
  if (device.issueCode === 'ready') return { label: 'Ready', tone: 'success' };
  const label = READINESS_LABELS[device.issueCode];
  return label
    ? { label, tone: 'danger' }
    : { label: 'Settings unknown', tone: 'neutral' };
}

const releaseNumber = (version: string) =>
  version.replace(/^v/i, '').split('.').slice(0, 3).join('.');

/**
 * Our server refuses rides to an old app only in strict mode, and it compares the first three numbers
 * with the minimum of the platform. An unknown version or platform counts as too old there.
 */
export function versionStopsRides(
  policy: DriverAppVersionPolicy | undefined,
  driver: Pick<Driver, 'platform' | 'appVersion'>,
): boolean {
  if (policy?.enforcementMode !== 'strict') return false;
  const platform = driver.platform?.trim().toLowerCase();
  const minimum =
    platform === 'android'
      ? policy.minVersionAndroid
      : platform === 'ios'
        ? policy.minVersionIos
        : null;
  if (!minimum || !driver.appVersion) return true;
  return (
    compareVersions(releaseNumber(driver.appVersion), releaseNumber(minimum)) <
    0
  );
}

/** The newer of the app's own report and the sign-in session, so we never show two versions for one device. */
export function driverDeviceIdentity(
  driver: Driver,
  settings: AdminDriverAppSettings | undefined,
) {
  const reported =
    settings?.driverId === driver.id
      ? settings.devices.find((device) => device.isCurrent)
      : undefined;
  const reportedAt = Date.parse(reported?.receivedAtUtc ?? '');
  const signInAt = Date.parse(driver.lastSeenAt ?? '');
  if (
    reported &&
    Number.isFinite(reportedAt) &&
    (!Number.isFinite(signInAt) || reportedAt > signInAt)
  )
    return {
      appVersion: reported.appVersion,
      buildNumber: reported.buildNumber,
      platform: reported.device.platform ?? driver.platform,
      deviceModel: reported.device.model ?? driver.deviceModel,
      operatingSystem:
        formatOsLabel(reported.device.platform, reported.device.osVersion) ||
        driver.operatingSystem,
      asOf: reported.receivedAtUtc,
    };
  return {
    appVersion: driver.appVersion,
    buildNumber: null,
    platform: driver.platform,
    deviceModel: driver.deviceModel,
    operatingSystem: driver.operatingSystem,
    asOf: null,
  };
}

// Current ride and the rule for Deactivate ---------------------------------

/** The statuses in which our server counts a driver as engaged (RideTrackingLifecyclePolicy). */
export const ENGAGED_RIDE_STATUSES = [
  'awaiting_rider_payment',
  'accepted',
  'driver_arriving',
  'driver_en_route',
  'driver_arrived',
  'in_progress',
  'awaiting_payment',
  'awaiting_additional_payment',
];

export type CurrentRides = {
  rides?: Pick<AdminLiveRide, 'id' | 'status'>[];
  isError: boolean;
};

/** Why we cannot deactivate now, or null when we can. An unanswered check blocks as well. */
export function deactivateBlock({
  rides,
  isError,
}: CurrentRides): string | null {
  if (isError)
    return 'We could not check whether the driver has a ride. Try again before you deactivate.';
  if (!rides) return 'We check whether the driver has a ride.';
  return rides.length
    ? 'The driver has an accepted or running ride. We can deactivate the account when the ride has ended.'
    : null;
}

// Open problems ------------------------------------------------------------

export type DriverProblem = {
  key: string;
  tone: 'error' | 'warning';
  title: string;
  body?: string;
  /** The tab the problem belongs to: its button opens it and its number counts it. */
  tab?: DriverTab;
  actionLabel?: string;
};

export type FailedCheck = 'devices' | 'requests' | 'documents';

const FAILED_CHECKS: Record<
  FailedCheck,
  Pick<DriverProblem, 'title' | 'tab' | 'actionLabel'>
> = {
  devices: {
    title: 'We could not check the app version and device settings',
    tab: 'devices',
    actionLabel: 'View devices',
  },
  requests: {
    title: 'We could not check for vehicle requests',
    tab: 'vehicles',
    actionLabel: 'View vehicles',
  },
  documents: {
    title: 'We could not check whether expired documents block the driver',
    tab: 'access',
    actionLabel: 'View access controls',
  },
};

export type DriverChecks = {
  policy?: DriverAppVersionPolicy;
  settings?: AdminDriverAppSettings;
  compliance?: DriverComplianceSummary;
  /** Checks that failed, so "No open problems" would be a guess. */
  failed?: FailedCheck[];
  hasVehicleRequest?: boolean;
};

function vehicleProblems(vehicle: Vehicle): DriverProblem[] {
  if (!vehicle.isActive) return [];
  return (['cof', 'insurance'] as const).flatMap((type) => {
    const document = vehicle.documents?.find(
      (item) => item.documentType === type,
    );
    const { label } = documentState(document);
    if (label === 'Valid') return [];
    const name = `${documentName(type)} of ${vehicle.licensePlate}`;
    const expiry = dateOnly(documentExpiry(document));
    const texts: Record<string, string> = {
      Missing: `${name} is missing`,
      Expired: `${name} expired on ${expiry}`,
      Rejected: `${name} was rejected`,
      'Pending Review': `${name} waits for our review`,
      'Expiring Soon': `${name} expires on ${expiry}`,
    };
    return [
      {
        key: `${vehicle.id}-${type}`,
        tone: label === 'Expired' ? ('error' as const) : ('warning' as const),
        title: texts[label],
        body:
          label === 'Expired'
            ? `This vehicle is not eligible for rides.${document?.rejectionReason ? ` We rejected the new document: ${document.rejectionReason}` : ''}`
            : label === 'Rejected'
              ? document?.rejectionReason
              : undefined,
        tab: 'vehicles' as const,
        actionLabel:
          label === 'Pending Review' ? 'Review document' : 'View vehicle',
      },
    ];
  });
}

export function driverProblems(
  driver: Driver,
  checks: DriverChecks = {},
  now = Date.now(),
): DriverProblem[] {
  const problems: DriverProblem[] = [];
  const add = (problem: DriverProblem) => problems.push(problem);
  const approved = driver.approvalStatus === 'approved';
  const toAccess = {
    tab: 'access' as const,
    actionLabel: 'View access controls',
  };
  const toLicence = { tab: 'info' as const, actionLabel: 'View licence' };

  if (driver.signInBlock)
    add({
      key: 'block',
      tone: 'error',
      title: driver.signInBlock.blockedUntil
        ? `Sign-in blocked until ${dateOnly(driver.signInBlock.blockedUntil)}`
        : 'Sign-in blocked until we lift it',
      body: driver.signInBlock.reason ?? undefined,
      ...toAccess,
    });
  if (approved && !driver.isActive)
    add({
      key: 'inactive',
      tone: 'error',
      title: 'Account deactivated',
      body: 'The driver cannot sign in or take rides until a super admin activates the account.',
      ...toAccess,
    });
  if (inFuture(driver.suspendedUntil, now))
    add({
      key: 'suspended',
      tone: 'error',
      title: `Suspended until ${dateOnly(driver.suspendedUntil)}`,
      body: driver.suspensionReason ?? undefined,
      ...toAccess,
    });
  if (driver.isAccessRestricted)
    add({
      key: 'restricted',
      tone: 'error',
      title: driver.accessRestriction?.restrictedUntil
        ? `Access restricted until ${dateOnly(driver.accessRestriction.restrictedUntil)}`
        : 'Access restricted until we lift it',
      body: driver.restrictionReason,
      ...toAccess,
    });

  const block = rideBlock(driver, checks.compliance);
  if (block)
    add({
      key: 'ride-block',
      tone: 'error',
      title: 'Not eligible for rides',
      body: `Saved reason: ${block.reason}. ${
        block.kind === 'other'
          ? 'A super admin can activate the driver when the licence and the vehicle documents are valid.'
          : (block.first ??
            'The documents are valid now. Next step: lift the block in Access.')
      }`,
      ...toAccess,
    });

  // A pending driver reads the phone state in the conditions for approval.
  const phone = phoneState(driver);
  if (approved && phone.kind !== 'confirmed' && phone.kind !== 'unknown')
    add({
      key: 'phone',
      tone: 'error',
      title: {
        missing: 'No phone number',
        foreign: 'Phone number is not Malawian',
        unconfirmed: 'Phone not confirmed',
      }[phone.kind],
      body: 'Riders call this number, and mobile money payouts need it. The driver confirms a Malawian mobile number in the Driver app.',
    });

  if (approved && versionStopsRides(checks.policy, driver))
    add({
      key: 'version',
      tone: 'error',
      title: driver.appVersion
        ? `Driver app ${formatAppVersion(driver.appVersion)} is too old for rides`
        : 'Driver app version not known, so our server offers no rides',
      body: 'We require the minimum version now. The driver must update the app.',
      tab: 'devices',
      actionLabel: 'View devices',
    });
  const device = checks.settings?.devices.find((item) => item.isCurrent);
  if (checks.settings?.enforcementEnabled && device) {
    const readiness = readinessPill(device);
    if (readiness.tone === 'danger')
      add({
        key: 'readiness',
        tone: 'error',
        title: readiness.label,
        body: 'We require this setting now, so the driver gets no rides.',
        tab: 'devices',
        actionLabel: 'View devices',
      });
  }

  const vehicles = driverVehicleCards(driver).map((card) => card.vehicle);
  vehicles.forEach((vehicle) => vehicleProblems(vehicle).forEach(add));
  if (checks.hasVehicleRequest)
    add({
      key: 'vehicle-request',
      tone: 'warning',
      title: 'A vehicle request waits for our review',
      tab: 'vehicles',
      actionLabel: 'View vehicles',
    });
  if (!vehicles.some((vehicle) => vehicle.isActive))
    add({
      key: 'no-vehicle',
      tone: 'warning',
      title: vehicles.length ? 'No active vehicle' : 'No vehicle registered',
      tab: 'vehicles',
      actionLabel: 'View vehicles',
    });

  const licenceEnds = Date.parse(driver.licenseExpiry ?? '');
  if (!driver.licenseUrl && !driver.hasLicenseOnFile)
    add({
      key: 'licence-missing',
      tone: 'warning',
      title: "No driver's licence uploaded",
      ...toLicence,
    });
  if (
    Number.isFinite(licenceEnds) &&
    licenceEnds < now + LICENCE_WARNING_DAYS * DAY_MS
  )
    add({
      key: 'licence',
      tone: licenceEnds < now ? 'error' : 'warning',
      title: `Driver's licence ${licenceEnds < now ? 'expired' : 'expires'} on ${dateOnly(driver.licenseExpiry)}`,
      ...toLicence,
    });
  if (driver.registrationFeeRefundStatus === 'failed')
    add({
      key: 'refund',
      tone: 'error',
      title: 'Refund of the registration fee failed',
      tab: 'info',
      actionLabel: 'View registration fee',
    });
  if (approved && !driver.defaultPayoutMethodMasked)
    add({
      key: 'payout',
      tone: 'warning',
      title: 'No payout account',
      body: 'We cannot pay this driver until they save an account in the Driver app.',
      tab: 'money',
      actionLabel: 'View money',
    });
  if (inFuture(driver.disbursementHoldUntil, now))
    add({
      key: 'hold',
      tone: 'warning',
      title: `Payouts on hold until ${dateOnly(driver.disbursementHoldUntil)}`,
      body: driver.disbursementHoldReason ?? undefined,
      tab: 'money',
      actionLabel: 'View money',
    });
  for (const check of checks.failed ?? [])
    add({
      key: `unchecked-${check}`,
      tone: 'warning',
      ...FAILED_CHECKS[check],
    });

  return problems.sort(
    (a, b) => Number(a.tone === 'warning') - Number(b.tone === 'warning'),
  );
}

/** A tab shows a number only when something in it needs our attention. */
export const problemCount = (problems: DriverProblem[], tab: DriverTab) =>
  problems.filter((problem) => problem.tab === tab).length || undefined;

/** True when a restriction, and not the payout hold, keeps the driver from being paid. */
export const restrictionBlocksPayouts = (driver: Driver) =>
  Boolean(
    driver.isAccessRestricted &&
    driver.accessRestriction?.restrictedCapabilities?.some(
      (capability) => capability === 'payouts' || capability === 'all',
    ),
  );
