// Repository:
// - Types of entities used across the admin dashboard application, including users, drivers,
// vehicles, promotions, fleets, companies, and related request/response types for API interactions.
// - Interface that respresents data structures used adn loaded into page states by React Query hooks,
// and passed as props to components for rendering and interaction handling.
// Note: This file is intended to be a central place for all type definitions. In a larger application,
// it may be beneficial to split these into multiple files based on domain (e.g., user.ts, driver.ts, fleet.ts, etc.)
// for better organization and maintainability.

import type { CaseClosing, CaseOutcome } from './utils/linked-cases';

// User Data Fetch
export type AdminRole =
  'admin' | 'super_admin' | 'fleet_manager' | 'corporate_admin';

export interface UserRoleSummary {
  role: 'rider' | 'driver' | 'admin';
  adminRole?: AdminRole;
  roleOrder?: number;
  grantedAt?: string;
}

export interface User {
  id: string;
  identityGroupId?: string;
  email: string;
  phone?: string;
  accountContext?: 'consumer' | 'admin';
  emailVerified?: boolean;
  phoneVerified?: boolean;
  mfaPhoneEnabled?: boolean;
  mfaEmailEnabled?: boolean;
  firstName: string;
  lastName: string;
  profilePictureUrl?: string;
  role: 'rider' | 'driver' | 'admin';
  adminRole?: AdminRole;
  adminRoles?: AdminRole[];
  approvalPrivileges?: AdminApprovalPrivileges;
  roles?: UserRoleSummary[];
  fleetId?: string;
  companyId?: string;
  companyName?: string;
  isCorporate?: boolean;
  kycStatus: string;
}

// Auth Response which stores auth status and user data after login
export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: User;
  requiresTwoFactorVerification?: boolean;
  loginChallenge?: AdminLoginChallenge | null;
  isNewUser?: boolean;
  requiresPhoneVerification?: boolean;
}

// Admin Login Challenge for OTP-based 2FA during login
export interface AdminLoginChallenge {
  challengeToken: string;
  deliveryDestination: string;
  maskedDestination: string;
  deliveryChannel: 'email' | 'phone';
  expiresAt: string;
  resendAvailableAt: string;
  resendAvailableInSeconds: number;
  usesExistingOtp?: boolean;
}

// Union type for login result which can be either authenticated or require OTP verification
export type LoginResult =
  | {
      status: 'authenticated';
      user: User;
    }
  | {
      status: 'otp_required';
      user: User;
      challenge: AdminLoginChallenge;
    };

// Request types for admin profile updates, password changes, and granting access to other admins
export interface UpdateAdminMeRequest {
  firstName?: string;
  lastName?: string;
}

export interface AdminProfilePictureUploadResponse {
  userId: string;
  url: string;
  hash: string;
}

export interface EditAdminContactDetailsRequest {
  email?: string;
  phone?: string;
  otpCode?: string;
}

export interface EditAdminContactDetailsResponse {
  message: string;
  requiresOtp: boolean;
  otpSentTo?: string;
  user?: User;
}

// Separate request type for changing password to avoid confusion with profile updates
export interface ChangeAdminPasswordRequest {
  currentPassword: string;
  newPassword: string;
}

// Request and response types for granting admin access to another user, with role and optional fleet/company association
export interface GrantAdminAccessRequest {
  email: string;
  adminRole: AdminRole;
  firstName?: string;
  lastName?: string;
  phone?: string;
  fleetId?: string; // Required for fleet_manager role
  companyId?: string; // Required for corporate_admin role
  otpCode?: string;
}

export interface GrantAdminAccessOtpResponse {
  message: string;
  emailHint: string;
}

export interface GrantAdminAccessPreviewResponse {
  existingAdminAccountFound: boolean;
  existingAdminUserId?: string;
  existingAdminEmail?: string;
  existingAdminRole?: AdminRole;
  linkedConsumerMatchFound: boolean;
  linkedConsumerUserId?: string;
  linkedConsumerName?: string;
  linkedConsumerEmail?: string;
  linkedConsumerPhone?: string;
  linkedConsumerRoles?: Array<'rider' | 'driver' | 'admin'>;
  linkedConsumerDriverId?: string;
  linkedConsumerMatchedBy?: 'email' | 'phone' | 'email_and_phone';
  // Retained for older API clients; false for valid same-account sibling matches and true for ambiguity conflicts.
  requiresDistinctAdminEmail: boolean;
  lockIdentityFields: boolean;
  suggestedFirstName?: string;
  suggestedLastName?: string;
  suggestedPhone?: string;
  notice?: string;
}

// Response type for granting admin access, which includes details about the granted user and whether a new account was created
export interface GrantAdminAccessResponse {
  userId: string;
  identityGroupId?: string;
  email: string;
  role: 'admin';
  accountContext?: 'admin';
  adminRole?: AdminRole;
  adminRoles?: AdminRole[];
  fleetId?: string;
  companyId?: string;
  created: boolean;
  temporaryPassword?: string;
  linkedConsumerLinked?: boolean;
  linkedConsumerUserId?: string;
  linkedConsumerName?: string;
  linkedConsumerEmail?: string;
  linkedConsumerPhone?: string;
  linkedConsumerRoles?: Array<'rider' | 'driver' | 'admin'>;
  linkedConsumerDriverId?: string;
  linkedConsumerMatchedBy?: 'email' | 'phone' | 'email_and_phone';
  notice?: string;
}

export interface AdminApprovalPrivileges {
  canApproveDriverRequests: boolean;
  canApproveVehicleRequests: boolean;
  canApproveDocumentRequests: boolean;
}

export interface UpdateAdminUserRequest {
  adminRole?: AdminRole;
  approvalPrivileges?: Partial<AdminApprovalPrivileges>;
}

export interface ListAdminUsersQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  adminRole?: AdminRole;
  sortBy?: 'created_at' | 'name' | 'role' | 'status' | 'last_session';
  sortOrder?: 'asc' | 'desc';
}

export interface AdminUserSummary {
  id: string;
  identityGroupId?: string;
  email: string;
  phone?: string;
  firstName: string;
  lastName: string;
  fullName: string;
  profilePictureUrl?: string;
  accountContext?: 'admin';
  adminRole: AdminRole;
  adminRoles?: AdminRole[];
  approvalPrivileges: AdminApprovalPrivileges;
  isActive: boolean;
  fleetId?: string;
  fleetName?: string;
  companyId?: string;
  companyName?: string;
  createdAt: string;
  createdAtSAST: string;
  lastSessionAt?: string | null;
}

export interface AdminUsersListResponse {
  users: AdminUserSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export type AdminCredentialAction = 'reset' | 'resend' | 'set';

export interface AdminCredentialOtpResponse {
  challengeId: string;
  emailHint: string;
  expiresAt: string;
}

export interface AdminCredentialActionResponse {
  message: string;
}

export interface AdminPasswordResetRequest {
  email: string;
  otpCode: string;
  newPassword: string;
}

export type DriverRestrictionReasonType =
  | 'outdated_app_version'
  | 'compliance_pending'
  | 'safety_flag'
  | 'administrative_hold'
  | 'arbitrary_block'
  | 'other';

export type DriverCapability = 'accept_rides' | 'go_online' | 'payouts' | 'all';

export interface DriverAccessRestriction {
  isRestricted: boolean;
  reasonType: DriverRestrictionReasonType;
  customReason?: string;
  restrictedAt?: string;
  restrictedUntil?: string | null;
  restrictedBy?: string;
  restrictedByEmail?: string;
  restrictionNotes?: string;
  restrictedCapabilities?: DriverCapability[];
}

/** Active Revoke & Block: driver-app sign-in is refused. Null/absent when none. */
export interface DriverSignInBlock {
  blockedAt?: string | null;
  /** Null means the block has no end date. */
  blockedUntil?: string | null;
  blockedBy?: string | null;
  reason?: string | null;
}

export interface RevokeAndBlockTermsRequest {
  durationDays: number | null;
  indefinite: boolean;
  reason: string;
}

export interface RevokeAndBlockDriverRequest extends RevokeAndBlockTermsRequest {
  otpId: string;
  otpCode: string;
}

export interface DriverRevokeAndBlockSessionCount {
  appSource: string;
  count: number;
}

export interface DriverRevokeAndBlockNotification {
  channel: string;
  willSend: boolean;
  note?: string | null;
}

export interface DriverRevokeAndBlockPreview {
  driverId: string;
  driverName: string;
  alreadyBlocked: boolean;
  currentBlock?: DriverSignInBlock | null;
  allowedDurationDays: number[];
  blockStartsAt: string;
  blockEndsAt?: string | null;
  indefinite: boolean;
  activeSessions: DriverRevokeAndBlockSessionCount[];
  driverSessionsToRevoke: number;
  riderAccessAffected: boolean;
  notifications: DriverRevokeAndBlockNotification[];
}

export interface RestrictDriverAccessRequest {
  driverId?: string;
  isRestricted: boolean;
  reasonType: DriverRestrictionReasonType;
  customReason?: string;
  restrictedUntil?: string | null;
  restrictionNotes?: string;
  restrictedCapabilities?: DriverCapability[];
}

export interface SendDriverUpdateSmsRequest {
  driverIds: string[];
  messageText: string;
  targetVersion?: string;
}

export interface SendDriverUpdateSmsResponse {
  requestedCount: number;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
  sentAt: string;
  skippedDriverIds: string[];
  failedDriverIds: string[];
}

export type DriverAppEnforcementMode = 'loose' | 'strict';

export interface DriverAppVersionPolicy {
  currentVersion: string;
  minVersionAndroid: string;
  minVersionIos: string;
  latestVersionAndroid?: string;
  latestVersionIos?: string;
  enforceMinVersion: boolean;
  /** Absent on older APIs: derive it from `enforceMinVersion` (strict = true). */
  enforcementMode?: DriverAppEnforcementMode;
  mandatoryUpdateMessage?: string;
  androidDownloadUrl?: string;
  iosDownloadUrl?: string;
}

export interface DriverAppVersionPolicyStatus {
  mode: DriverAppEnforcementMode;
  minAndroid: string;
  minIos: string;
  outdatedAndroid: number;
  outdatedIos: number;
  unknownVersion: number;
  checkedDrivers: number;
  nextReminderUtc?: string | null;
}

// Service status (ecoridemw.com/status). The admin contract is
// `api/admin/system-configurations/service-status` (ecoridemw/ecoride#634).
// `normalizeServiceStatusOverview` in api.ts is the one place that maps the
// response onto these types.

/** Derived status of a component or of the whole service. */
export type ServiceStatusLevel =
  | 'operational'
  | 'degraded'
  | 'partial_outage'
  | 'major_outage'
  | 'maintenance';

export type ServiceStatusIncidentKind = 'incident' | 'maintenance';

export type ServiceStatusImpact =
  | 'degraded'
  | 'partial_outage'
  | 'major_outage'
  | 'maintenance';

export type ServiceStatusIncidentState =
  | 'investigating'
  | 'identified'
  | 'monitoring'
  | 'resolved';

export type ServiceStatusMaintenanceState =
  | 'scheduled'
  | 'in_progress'
  | 'completed';

export type ServiceStatusState =
  | ServiceStatusIncidentState
  | ServiceStatusMaintenanceState;

export interface ServiceStatusComponent {
  /** Stable identifier; never changes once created. */
  key: string;
  name: string;
  description: string;
  sortOrder: number;
  isPublic: boolean;
  status: ServiceStatusLevel;
}

/** One public timeline entry. */
export interface ServiceStatusUpdate {
  id: string;
  state: ServiceStatusState;
  message: string;
  createdAt: string;
}

export interface ServiceStatusIncident {
  id: string;
  title: string;
  kind: ServiceStatusIncidentKind;
  impact: ServiceStatusImpact;
  state: ServiceStatusState;
  componentKeys: string[];
  scheduledStart: string | null;
  scheduledEnd: string | null;
  startedAt: string | null;
  resolvedAt: string | null;
  createdAt: string | null;
  /** Newest first. */
  updates: ServiceStatusUpdate[];
}

export interface AdminServiceStatusOverview {
  overall: ServiceStatusLevel;
  components: ServiceStatusComponent[];
  /** Open incidents and maintenance that is scheduled or in progress. */
  openIncidents: ServiceStatusIncident[];
  /** Resolved incidents and completed maintenance from the last 90 days, newest first. */
  history: ServiceStatusIncident[];
}

export interface CreateServiceStatusIncidentRequest {
  title: string;
  kind: ServiceStatusIncidentKind;
  impact: ServiceStatusImpact;
  componentKeys: string[];
  /** The first public update. */
  message: string;
  /** Maintenance only (ISO 8601). */
  scheduledStart?: string;
  scheduledEnd?: string;
}

export interface AddServiceStatusUpdateRequest {
  state: ServiceStatusState;
  message: string;
}

export interface ServiceStatusComponentInput {
  key: string;
  name: string;
  description: string;
  sortOrder: number;
  isPublic: boolean;
}

export interface UpdateServiceStatusComponentsRequest {
  components: ServiceStatusComponentInput[];
}

export interface GoogleMapsQuotaLimit {
  defaultLimit?: number | null;
  dimensions?: Record<string, string>;
  serviceName: string;
  serviceTitle: string;
  metricName: string;
  metricDisplayName: string;
  limitName: string;
  limitDisplayName: string;
  maxLimit: number;
  unit: string;
  duration: string;
  status: string;
  policyNotes: string;
}

export interface ResendUsage {
  status: 'live' | 'not_configured' | 'unavailable';
  message: string;
  checkedAtUtc: string;
  quotas: Array<{
    resource: string;
    period: string;
    used: number | null;
    limit: number | null;
    isUnlimited: boolean;
    remaining: number | null;
    resetsAt: string | null;
  }>;
}

export interface GoogleMapsPlatformLimitsResponse {
  dataStatus?: 'live' | 'partial' | 'unavailable';
  credentialStatus?: string;
  credentialSource?: string;
  windowStartUtc?: string;
  windowEndUtc?: string;
  isCached?: boolean;
  usage?: GoogleMapsServiceUsage[];
  issues?: Array<{
    scope: string;
    code: string;
    message: string;
  }>;
  projectId: string;
  isProjectIdConfigured: boolean;
  isServiceAccountConfigured: boolean;
  isApiKeyConfigured: boolean;
  apiKeyStatus: string;
  serviceAccountEmail: string;
  requiredEnvironmentVariables: string[];
  limits: GoogleMapsQuotaLimit[];
  policyGuidelines: string[];
  checkedAtUtc: string;
}

export interface GoogleMapsServiceUsage {
  serviceName: string;
  serviceTitle: string;
  quotaStatus: string;
  usageStatus: string;
  requests: number | null;
  errorRequests: number | null;
  lastSampleUtc: string | null;
  metricSource: string | null;
}

export type DriverPerformancePeriod = 'today' | 'week' | 'month' | 'all';
export type DriverPerformanceMetric =
  'activity' | 'effectiveness' | 'cancellation' | 'acceptance';

export interface DriverPerformanceRide {
  ratings?: AdminRideRating[];
  rideId: string;
  riderId: string;
  riderName: string;
  status: string;
  rideType: string;
  requestedAt: string;
  cancelledAt?: string | null;
  completedAt?: string | null;
  pickupLabel: string;
  destinationLabel: string;
  fare?: number | null;
  cancellationReason?: string | null;
  cancellationReasonCode?: string | null;
  cancelledBy?: string | null;
  driverAttributedCancellation: boolean;
  offered: boolean;
  accepted: boolean;
  declined: boolean;
  drivenHours: number;
  routeSnapshotUrl?: string | null;
}

export interface DriverPerformanceRides {
  rides: DriverPerformanceRide[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface MetricPercentile {
  percentile: number;
  cohortSize: number;
}
export interface DriverRanks {
  period: string;
  calculatedAt: string;
  periodStartUtc: string;
  periodEndUtc: string;
  status: 'ranked' | 'insufficient_data';
  overallPercentile?: number | null;
  cohortSize: number;
  score?: number | null;
  minimumCompletedTrips: number;
  metrics: Partial<
    Record<
      | 'earnings'
      | 'earningsPerTrip'
      | 'rating'
      | 'cancellation'
      | 'acceptance'
      | 'onTime'
      | 'effectiveness',
      MetricPercentile | null
    >
  >;
}

export interface DriverPerformance {
  ranks?: DriverRanks | null;
  driverId: string;
  period: DriverPerformancePeriod;
  timezone: string;
  periodStartUtc: string;
  periodEndUtc: string;
  earnings: number;
  completedTrips: number;
  onlineHoursAvailable: boolean;
  relevantCancelledTrips: number;
  onTimeTrips: number;
  onTimeEligibleTrips: number;
  metrics: {
    averageRating: number;
    acceptanceRate: number;
    cancelRate: number;
    effectivenessRate: number;
    onTimeRate: number;
    earningsPerHour: number;
    drivenHours: number;
    onlineHours: number;
    offeredCount: number;
    acceptedCount: number;
    declinedCount: number;
    driverCancelledCount: number;
  };
}

/** Device identity from the API (ecoride #148); null or absent on older APIs. */
export interface DeviceIdentity {
  platform: string | null;
  manufacturer: string | null;
  rawModel: string | null;
  brand: string | null;
  marketingName: string | null;
  displayName: string | null;
  label: string | null;
  nameSource: 'catalogue' | 'raw' | 'fallback' | (string & {});
  osVersion: string | null;
  appVersion: string | null;
  source: 'readiness_report' | 'session' | (string & {});
  asOfUtc: string | null;
}

export interface Driver {
  suspendedAt?: string | null;
  suspendedUntil?: string | null;
  suspensionReason?: string | null;
  id: string;
  userId: string;
  email: string;
  phone?: string;
  firstName: string;
  lastName: string;
  fullName: string;
  profilePictureUrl?: string;
  kycStatus: string;
  isActive: boolean;
  licenseUrl?: string | null;
  hasLicenseOnFile?: boolean;
  licenseNumber: string;
  licenseExpiry: string;
  status: 'offline' | 'online' | 'busy' | 'on_trip';
  isCorporateDriver: boolean;
  rating: number;
  totalTrips: number;
  totalEarnings: number;
  actualEarnings: number;
  createdAt: string;
  updatedAt: string;
  vehicles: Vehicle[];
  guestVehicles?: (Vehicle & { primaryDriverId: string })[];
  // New fields for approval workflow and statistics
  nationalId?: string;
  approvalStatus: 'pending_approval' | 'approved' | 'rejected' | 'suspended';
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  registeredAtSast: string; // UTC+2 formatted timestamp
  totalKilometres: number;
  totalHours: number;
  /** Absent until our live API sends them (ecoridemw/ecoride#837): show "Not known", never guess. */
  phoneVerifiedAt?: string | null;
  emailVerifiedAt?: string | null;
  /** Why our server refuses this number for approval; null when it accepts the number. */
  phoneApprovalIssue?: string | null;
  approvedByName?: string | null;
  approvalNotes?: string | null;
  isEligible?: boolean;
  /** Also carries the reason a super admin gave when deactivating the driver. */
  ineligibilityReason?: string | null;
  // Corporate driver specific fields
  registrationFeeAmountMwk?: number;
  registrationFeePaidAt?: string;
  registrationFeeStatus?: 'paid' | 'unpaid';
  registrationFeeNotes?: string;
  registrationFeeSettlementMode?: RegistrationFeeSettlementMode;
  registrationFeeRefundStatus?: RegistrationFeeRefundStatus;
  registrationFeeRefundAmountMwk?: number | null;
  registrationFeeRefundedAt?: string | null;
  registrationFeeRefundMaskedDestination?: string | null;
  registrationFeeDeferralAllowed?: boolean;
  registrationFeePaymentRequired?: boolean;
  registrationRejectedAt?: string | null;
  rejectionCorrectionCode?: DriverRegistrationCorrectionCode | null;
  currentNetBalance: number;
  matureAvailableBalance: number;
  pendingDisbursementAmount: number;
  lifetimeDisbursedAmount: number;
  lastSuccessfulDisbursementAt?: string | null;
  defaultPayoutMethodMasked?: string | null;
  defaultPayoutMethodType?: string | null;
  financialPositionStatus: string;
  disbursementHoldUntil?: string | null;
  disbursementHoldReason?: string | null;
  // App Version & Device Intelligence
  platform?: 'ios' | 'android' | 'web' | string;
  appVersion?: string;
  deviceModel?: string;
  deviceIdentity?: DeviceIdentity | null;
  operatingSystem?: string;
  lastSeenAt?: string;
  isVersionOutdated?: boolean;
  // Access Restriction
  isAccessRestricted?: boolean;
  restrictionReason?: string;
  accessRestriction?: DriverAccessRestriction | null;
  signInBlock?: DriverSignInBlock | null;
  corporatePreferences?: DriverCorporatePreference[];
  registrationRequestIp?: string | null;
  registrationCity?: string | null;
  registrationCountryCode?: string | null;
  registrationSource?: string | null;
}

export type AdminMapCity =
  'blantyre' | 'lilongwe' | 'zomba' | 'mzuzu' | 'mangochi';
export type AdminDriverOperationalState =
  'available' | 'engaged' | 'busy' | 'offline' | 'unknown';
export type AdminDriverTrackingSource =
  'ride_signalr' | 'driver_rest' | 'ride_snapshot' | 'driver_persisted';

export interface AdminDriverCoordinate {
  latitude: number;
  longitude: number;
  heading: number | null;
  speed: number | null;
}

export interface AdminDriverMapLocation {
  driverId: string;
  displayName: string;
  status: Driver['status'] | string;
  operationalState: AdminDriverOperationalState;
  activeRideId: string | null;
  rideStatus: string | null;
  location: AdminDriverCoordinate;
  locationUpdatedAtUtc: string | null;
}

export interface AdminDriverMapLocationsResponse {
  generatedAtUtc: string;
  total: number;
  limit: number;
  truncated: boolean;
  drivers: AdminDriverMapLocation[];
}

export interface AdminDriverMapLocationsQuery {
  city: AdminMapCity;
  status?: Array<Driver['status']>;
  limit?: number;
}

export interface AdminTrackedDriver {
  driverId: string;
  displayName: string;
  status: Driver['status'] | string;
  operationalState: AdminDriverOperationalState;
}

export interface AdminDriverTrackingLocation extends AdminDriverCoordinate {
  timestamp: string | null;
  source: AdminDriverTrackingSource;
  isRecordedSample?: boolean;
}

export interface AdminDriverActiveRide {
  rideId: string;
  status: string;
  rideType: string;
  routePhase: string | null;
  pickup: AdminDriverCoordinate;
  destination: AdminDriverCoordinate;
  pickupLabel: string;
  destinationLabel: string;
  routePolyline: string | null;
  routeSource?: 'live' | 'booked' | null;
  routeUpdatedAt?: string | null;
  etaSource?: 'live' | 'booked' | null;
  etaSeconds: number | null;
  distanceMeters: number | null;
}

export interface AdminDriverTrackingSnapshot {
  generatedAtUtc: string;
  driver: AdminTrackedDriver;
  location: AdminDriverTrackingLocation | null;
  activeRide: AdminDriverActiveRide | null;
}

export interface AdminDriverLocationUpdated {
  driverId: string;
  rideId: string | null;
  driverStatus: Driver['status'] | string;
  rideStatus: string | null;
  operationalState: AdminDriverOperationalState;
  location: AdminDriverCoordinate;
  routePolyline: string | null;
  routePhase: string | null;
  etaSeconds: number | null;
  distanceMeters: number | null;
  source: Extract<AdminDriverTrackingSource, 'ride_signalr' | 'driver_rest'>;
  timestamp: string;
}

export interface AdminDriverTrackingStateChanged {
  driverId: string;
  activeRideId: string | null;
  driverStatus: Driver['status'] | string;
  rideStatus: string;
  timestamp: string;
}

export interface DriverCorporatePreference {
  companyId: string;
  companyName: string;
  status: string;
  addedAt: string;
  complianceExpiresAt?: string;
}

export interface DriverSummary {
  suspendedAt?: string | null;
  suspendedUntil?: string | null;
  suspensionReason?: string | null;
  id: string;
  userId: string;
  email: string;
  phone?: string;
  fullName: string;
  profilePictureUrl?: string;
  licenseUrl?: string | null;
  hasLicenseOnFile?: boolean;
  insurancePictureUrl?: string | null;
  cofPictureUrl?: string | null;
  licenseNumber: string;
  status: string;
  inProgressRideId?: string | null;
  rating: number;
  totalTrips: number;
  totalEarnings?: number;
  isActive: boolean;
  vehicleCount: number;
  createdAt: string;
  kycStatus?: string;
  licenseExpiry?: string;
  // New fields
  nationalId?: string;
  approvalStatus: 'pending_approval' | 'approved' | 'rejected' | 'suspended';
  registeredAtSast: string;
  totalKilometres: number;
  totalHours: number;
  /** Absent until our live API sends them (ecoridemw/ecoride#837): show "Not known", never guess. */
  phoneVerifiedAt?: string | null;
  emailVerifiedAt?: string | null;
  /** Why our server refuses this number for approval; null when it accepts the number. */
  phoneApprovalIssue?: string | null;
  isCorporateDriver: boolean;
  registrationFeeStatus?: 'paid' | 'unpaid';
  registrationFeeAmountMwk?: number;
  registrationFeePaidAt?: string;
  registrationFeeNotes?: string;
  registrationFeeSettlementMode?: RegistrationFeeSettlementMode;
  registrationFeeRefundStatus?: RegistrationFeeRefundStatus;
  registrationFeeRefundAmountMwk?: number | null;
  registrationFeeRefundedAt?: string | null;
  registrationFeeRefundMaskedDestination?: string | null;
  registrationFeeDeferralAllowed?: boolean;
  registrationFeePaymentRequired?: boolean;
  registrationRejectedAt?: string | null;
  rejectionCorrectionCode?: DriverRegistrationCorrectionCode | null;
  currentNetBalance: number;
  matureAvailableBalance: number;
  pendingDisbursementAmount: number;
  lifetimeDisbursedAmount: number;
  financialPositionStatus: string;
  payoutMethodRequired: boolean;
  defaultPayoutMethodMasked?: string | null;
  defaultPayoutMethodType?: string | null;
  defaultPayoutMethodVerified: boolean;
  defaultPayoutMethodCooldownUntil?: string | null;
  disbursementHoldUntil?: string | null;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  updatedAt?: string;
  // App Version & Device Intelligence
  platform?: 'ios' | 'android' | 'web' | string;
  appVersion?: string;
  deviceModel?: string;
  deviceIdentity?: DeviceIdentity | null;
  operatingSystem?: string;
  lastSeenAt?: string;
  isVersionOutdated?: boolean;
  // Access Restriction
  isAccessRestricted?: boolean;
  restrictionReason?: string;
  accessRestriction?: DriverAccessRestriction | null;
  registrationRequestIp?: string | null;
  registrationCity?: string | null;
  registrationCountryCode?: string | null;
  registrationSource?: string | null;
}

export interface Vehicle {
  isShared?: boolean;
  id: string;
  make: string;
  model: string;
  year: number;
  color: string;
  licensePlate: string;
  licensePlateColor: 'blackyellow' | 'redwhite' | 'blackwhite' | 'bluewhite';
  vehicleType:
    | 'sedan'
    | 'suv'
    | 'van'
    | 'luxury'
    | 'compact'
    | 'truck'
    | 'other'
    | 'hatchback';
  capacity: number;
  isActive: boolean;
  createdAt: string;
  totalRides?: number | null;
  completedRides?: number | null;
  // Compliance documents
  documents?: VehicleDocument[];
  complianceStatus?:
    | 'compliant'
    | 'documents_expiring'
    | 'documents_expired'
    | 'pending_documents';
  hasValidCof?: boolean;
  hasValidInsurance?: boolean;
}

export interface VehicleRegisterDriver {
  driverId: string;
  name: string;
  role: 'primary' | 'guest';
  phoneNumber?: string | null;
  email?: string | null;
  profilePhotoUrl?: string | null;
}

export interface VehicleRegisterItem extends Vehicle {
  driverId: string;
  updatedAt: string | null;
  isShared: boolean;
  isFleetVehicle: boolean;
  fleetId?: string | null;
  rideCount: number;
  updateCount: number;
  drivers: VehicleRegisterDriver[];
}

export interface VehicleActivityPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface VehicleRide {
  id: string;
  status: string;
  requestedAt: string;
  completedAt?: string | null;
  totalFare?: number | null;
  actualDistanceMeters?: number | null;
}

export interface VehicleAuditEntry {
  id: string;
  action: string;
  actorName?: string | null;
  actorType?: string | null;
  createdAt: string;
  changes: Array<{
    field: string;
    before: string | null;
    after: string | null;
  }>;
}

export interface VehicleActivity {
  vehicleId: string;
  driverId: string;
  updatedAt: string;
  isPreferred: boolean;
  isLuxuryEnabled: boolean;
  isFleetVehicle: boolean;
  fleetId?: string | null;
  vehicleCode?: string | null;
  totalRides: number;
  completedRides: number;
  cancelledRides: number;
  completedFareTotal: number;
  lastRideAt?: string | null;
  rides: VehicleActivityPage<VehicleRide>;
  audit: VehicleActivityPage<VehicleAuditEntry>;
}

export interface VehicleDocument {
  id: string;
  vehicleId: string;
  driverId?: string;
  driverName?: string;
  vehicleMakeModel?: string;
  vehiclePlateNumber?: string;
  documentType: 'cof' | 'insurance';
  status: 'valid' | 'expiring_soon' | 'expired' | 'pending_review';
  // COF fields
  cofNumber?: string;
  cofExpiryDate?: string;
  cofExpiryDateFormatted?: string;
  cofPictureUrl?: string;
  // Insurance fields
  insuranceNumber?: string;
  insuranceProvider?: string;
  insuranceProviderDisplayName?: string;
  insuranceExpiryDate?: string;
  insuranceExpiryDateFormatted?: string;
  insurancePictureUrl?: string;
  // Computed fields
  daysUntilExpiry?: number;
  isExpired: boolean;
  isExpiringSoon: boolean;
  canRenew: boolean;
  // Approval tracking
  approvedAt?: string;
  approvedBy?: string;
  approvedByName?: string;
  rejectionReason?: string;
  // Timestamps
  createdAt: string;
  updatedAt: string;
}

export interface VehicleDocumentRequest {
  documentType: 'cof' | 'insurance';
  // COF fields
  cofNumber?: string;
  cofExpiryDate?: string;
  cofPictureUrl?: string;
  // Insurance fields
  insuranceNumber?: string;
  insuranceProvider?: string;
  insuranceExpiryDate?: string;
  insurancePictureUrl?: string;
}

export interface ApproveDocumentRequest {
  approved: boolean;
  rejectionReason?: string;
}

export interface DriverComplianceSummary {
  driverId: string;
  driverName: string;
  complianceStatus:
    | 'compliant'
    | 'documents_expiring'
    | 'documents_expired'
    | 'pending_documents';
  isDeactivatedForCompliance: boolean;
  vehicles: VehicleComplianceSummary[];
}

export interface VehicleComplianceSummary {
  vehicleId: string;
  licensePlate: string;
  cofStatus:
    'valid' | 'expiring_soon' | 'expired' | 'missing' | 'pending_review';
  cofExpiryDate?: string;
  cofDaysUntilExpiry?: number;
  insuranceStatus:
    'valid' | 'expiring_soon' | 'expired' | 'missing' | 'pending_review';
  insuranceExpiryDate?: string;
  insuranceDaysUntilExpiry?: number;
}

export interface InsuranceCompany {
  code: string;
  displayName: string;
  contactName?: string;
  contactNumber?: string;
  contactEmail?: string;
}

export interface ReactivateDriverRequest {
  notes?: string;
}

export interface DriversListResponse {
  drivers: DriverSummary[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ListRidersQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  isActive?: boolean;
  acquisitionWindowDays?: number;
  fromUtc?: string;
  toUtc?: string;
  sortBy?:
    | 'created_at'
    | 'name'
    | 'status'
    | 'rides'
    | 'spent'
    | 'wallet_balance'
    | 'rating'
    | 'app_version'
    | 'last_ride'
    | 'last_session';
  sortOrder?: 'asc' | 'desc';
}

export interface RiderSummary {
  rating?: number | null;
  id: string;
  email?: string | null;
  phone?: string;
  firstName: string;
  lastName: string;
  fullName: string;
  profilePictureUrl?: string;
  isActive: boolean;
  totalRides: number;
  totalAmountSpent: number;
  totalWalletBalance?: number;
  createdAt: string;
  createdAtSAST: string;
  lastRideAt?: string;
  lastRideAtSAST?: string;
  lastSessionAt?: string | null;
  platform?: 'ios' | 'android';
  appVersion?: string;
}

export interface RidersListResponse {
  riders: RiderSummary[];
  sessionMetrics?: {
    acquisitionWindowDays?: number;
    acquisitionMode?: 'selected_period' | 'legacy_rolling';
    acquisitionFromUtc?: string | null;
    acquisitionToUtc?: string | null;
    recentlyAcquiredRiders?: number;
    recentAcquisitionPercentage?: number;
    activityWindowDays: number;
    recentlyActiveRiders: number;
    activeRiderPercentage: number;
    enabledRiders: number;
    androidRiders: number;
    iosRiders: number;
    otherOrUnknownRiders: number;
  };
  lifecycleMetrics?: {
    windowDays: number;
    currentRiders: number;
    recentlyActiveRiders: number;
    permanentlyDeletedRiders: number;
    population: number;
    activePercentage: number;
    deletedPercentage: number;
    deletionTrackingStartedAt?: string | null;
    hasFullDeletionWindow: boolean;
  };
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AdminRideRating {
  forgiven?: boolean;
  reviewRequired?: boolean;
  reasons?: string | null;
  eventId: string;
  rating: number;
  direction: 'rider_to_driver' | 'driver_to_rider';
  source: 'rider' | 'driver' | 'automatic';
  occurredAt: string;
  actorId?: string | null;
  targetUserId?: string | null;
  targetName?: string | null;
  comment?: string | null;
}

export interface RiderRideSummary {
  ratingGiven?: AdminRideRating | null;
  ratingReceived?: AdminRideRating | null;
  automaticDriverRating?: AdminRideRating | null;
  rideId: string;
  status: string;
  rideType: string;
  paymentType: string;
  isCorporateRide: boolean;
  grossFare: number;
  actualFare: number;
  requestTime: string;
  startedAt?: string;
  completedAt?: string;
  durationSeconds?: number;
  distanceMeters?: number;
  pickupLabel: string;
  dropoffLabel: string;
  driverName?: string;
  routeSnapshotUrl?: string;
}

export interface RiderAccountAuditChannel {
  hasContact: boolean;
  verifiedAt: string | null;
  mfaEnabled: boolean;
  mfaConfirmedAt: string | null;
}

export interface RiderAccountAudit {
  phone: RiderAccountAuditChannel;
  email: RiderAccountAuditChannel;
  isActive: boolean | null;
  accountContext: string | null;
  role: string;
  kycStatus: string;
  isCorporate: boolean;
  deletionState: 'none' | 'requested' | 'anonymised';
  deletionRequestedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  hasPassword: boolean;
  linkedProviders: string[];
  rideHubPassEnabled: boolean;
  sharePhoneNumberWithDriver: boolean;
  rideSuggestionsEnabled: boolean;
  autoApplyRideHubBalance: boolean;
  settleOverdriveFromWalletWhenEligible: boolean;
  refundsToRideHubWallet: boolean;
}

export interface RiderDetails {
  id: string;
  email?: string | null;
  phone?: string;
  firstName: string;
  lastName: string;
  fullName: string;
  profilePictureUrl?: string;
  isActive: boolean;
  totalRides: number;
  totalAmountSpent: number;
  createdAt: string;
  createdAtSAST: string;
  lastRideAt?: string;
  lastRideAtSAST?: string;
  platform?: 'ios' | 'android';
  appVersion?: string;
  deviceIdentity?: DeviceIdentity | null;
  rides: RiderRideSummary[];
  accountAudit?: RiderAccountAudit | null;
}

export interface AdminStats {
  totalDrivers: number;
  activeDrivers: number;
  onlineDrivers: number;
  onTripDrivers: number;
  totalVehicles: number;
  totalRidesToday: number;
  totalEarningsToday: number;
  pendingKycCount: number;
  expiringLicensesCount: number;
  pendingApprovalCount: number; // Drivers awaiting approval
  pendingVehicleRequestCount: number; // Vehicle requests awaiting review
  flaggedDriversCount?: number; // Distinct drivers with pending KYC or expiring license
  deactivatedDriversCount?: number; // Drivers whose account is not active
  recentActivity: RecentActivity[];
}

export interface AdminShellSummary {
  /** What this API offers beyond the older ones; missing from those. */
  features?: string[];
  pendingApprovals: number;
  pendingDocuments: number;
  pendingCorporateRequests: number;
  pendingVehicleRequests: number;
  unreadMessages: number;
  upcomingCalendar: number;
  totalDrivers: number;
  totalVehicles?: number;
  totalRiders: number;
  totalAdminUsers?: number | null;
  /** Unexpired login sessions across all apps; super admins only (null otherwise). */
  activeSessions?: number | null;
  totalSystemConfigurations?: number;
  totalTransactions: number;
  totalDriverPayments?: number;
  totalRevenueMwk?: number;
  totalPromotions?: number;
  totalMarketingShowcases?: number;
  totalFleets?: number;
  totalReferrals?: number;
  totalWallets: number;
  unassignedOpenCriticality: number;
  activePromotions: number;
  activeMarketingShowcases: number;
  activeFleets: number;
  totalCompanies: number;
  totalRides: number;
  normalRides: number;
  corporateRides: number;
  totalRevenueLast30DaysMwk: number;
  driversOwed: number;
  driversOwing: number;
  disbursementsRequiringReview: number;
  /** Fare disputes that are not resolved or dismissed. */
  openFareDisputes?: number;
  /** Active rider-driver favorite relations. */
  totalFavoriteRelations?: number;
  /** Admin Actions entries from the last 24 hours visible to the caller. */
  adminActionsLast24Hours?: number;
  /** Every marketing message campaign; the Marketing Messages "Sent" total. Older APIs omit it. */
  marketingCampaignsSent?: number;
  /** Places with 3 or more requests that riders see without a name. Older APIs omit it. */
  placesWithoutName?: number;
  updatedAt: string;
}

// All places: the contract of `/admin/places` (ecoride#719).
export type AdminPlaceState =
  'no_name' | 'suggested' | 'internal' | 'published' | 'hidden';

export type AdminPlaceKind =
  | 'shop'
  | 'fuel'
  | 'school'
  | 'health'
  | 'worship'
  | 'transport'
  | 'office'
  | 'other';

export type AdminPlaceNameSource = 'own' | 'openstreetmap' | 'overture';

export interface AdminPlaceListItem {
  id: string;
  name: string | null;
  /** Address text of the latest request: what riders see without a name of ours. */
  currentText: string | null;
  kind: AdminPlaceKind | null;
  /** Null outside our cities. */
  city: string | null;
  requests: number;
  riders: number;
  /** At most one rider has used the place, so it can be a home. */
  possiblyPrivate: boolean;
  lastRequestAt: string;
  state: AdminPlaceState;
  /** Set when `name`, `kind` and `state` come from a published place nearby. */
  namedBy: { id: string; distanceMeters: number } | null;
}

export interface AdminPlaceSuggestion {
  name: string;
  kind: AdminPlaceKind;
  source: Exclude<AdminPlaceNameSource, 'own'>;
  distanceMeters: number;
  latitude: number;
  longitude: number;
}

export interface AdminPlaceDetail extends AdminPlaceListItem {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  nameSource: AdminPlaceNameSource | null;
  /** 0 while nobody has saved or hidden the place. Every change sends it back. */
  version: number;
  updatedAt: string | null;
  suggestions: AdminPlaceSuggestion[];
  /** Null when the place is not in the filtered list of places without a name. */
  position: number | null;
  withoutNameCount: number;
  /** The next place without a name; null when there is no other. */
  nextId: string | null;
}

export interface AdminPlaceSummary {
  withoutName: number;
  withSuggestion: number;
  requestsWithoutName: number;
  requestsTotal: number;
  internal: number;
  published: number;
  hidden: number;
}

export interface AdminPlacePage {
  items: AdminPlaceListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  summary: AdminPlaceSummary;
  cities: { key: string; name: string }[];
}

export interface AdminPlaceSaveRequest {
  name: string;
  kind: AdminPlaceKind;
  radiusMeters: number;
  nameSource: AdminPlaceNameSource;
  publish: boolean;
  confirmPossiblyPrivate: boolean;
  version: number;
}

export interface DailyMetricPoint {
  date: string; // YYYY-MM-DD, or an offset timestamp for hourly buckets
  value: number;
}

export interface CategoryMetricPoint {
  category: string;
  value: number;
}

export interface AdminChartsResponse {
  days: number;
  timezone?: string;
  ridesPerDay: DailyMetricPoint[];
  earningsPerDay: DailyMetricPoint[];
  ridesPerHour?: DailyMetricPoint[];
  earningsPerHour?: DailyMetricPoint[];
  userSignupsPerHour?: DailyMetricPoint[];
  driverRegistrationsPerHour?: DailyMetricPoint[];
  driverApprovalsPerHour?: DailyMetricPoint[];
  userSignupsPerDay: DailyMetricPoint[];
  driverRegistrationsPerDay: DailyMetricPoint[];
  driverApprovalsPerDay: DailyMetricPoint[];
  driversByApprovalStatus: CategoryMetricPoint[];
  driversByKycStatus: CategoryMetricPoint[];
  driversByRegistrationFeeStatus: CategoryMetricPoint[];
}

export interface AdminPulse {
  asOf: string;
  activeRidersToday: number;
  onlineDrivers: number;
  riderToDriverRatio: number | null;
  totalRidesRequestedToday: number;
  totalRidesCompletedToday: number;
  fulfillmentRateTodayPercent: number;
  /** Today's average wait for a driver decision: acceptance, else cancellation/expiry. */
  averageWaitTimeMinutesToday: number | null;
  /** The same wait measure over every ride (API 1.00.097-beta+). */
  averageWaitTimeMinutesAllTime?: number | null;
  totalKilometresDrivenToday: number;
  totalKilometresDrivenAllTime: number;
  onlineHoursToday: number | null;
  onTripHoursToday: number;
}

export interface AdminGrowthFinance {
  days: number;
  windowStart: string;
  windowEnd: string;
  newRiders: number;
  ridersRequestedRide: number;
  ridersCompletedRide: number;
  arpuRiderMwk: number | null;
  arpuDriverMwk: number | null;
  riderChurnRatePercent: number | null;
  driverChurnRatePercent: number | null;
  cacMwk: number | null;
}

export interface RecentActivity {
  driverId: string;
  driverName: string;
  activityType: string;
  description: string;
  timestamp: string;
}

// Request types
export interface RegisterDriverRequest {
  email: string;
  phone?: string;
  firstName: string;
  lastName: string;
  nationalId: string; // National ID or passport number
  profilePictureUrl?: string;
  licenseNumber: string;
  licenseExpiry: string;
  isCorporateDriver?: boolean;
  registrationFeeAmountMwk?: number;
  registrationFeePaid?: boolean;
  registrationFeeNotes?: string;
  vehicle?: VehicleRequest;
  /** Shared registration draft consumed by this registration. */
  creationDraftId?: string;
  draftRevision?: number;
}

export interface VehicleRequest {
  make: string;
  model: string;
  year: number;
  color: string;
  licensePlate: string;
  licensePlateColor: 'blackyellow' | 'redwhite' | 'blackwhite' | 'bluewhite';
  vehicleType:
    | 'sedan'
    | 'suv'
    | 'van'
    | 'luxury'
    | 'compact'
    | 'truck'
    | 'other'
    | 'hatchback';
  capacity: number;
  // Compliance documents (optional at registration)
  cofDocument?: VehicleDocumentRequest;
  insuranceDocument?: VehicleDocumentRequest;
}

export interface VehicleCatalogMake {
  id: string;
  name: string;
}

export interface VehicleCatalogModel {
  model: string;
  vehicleType: string;
  capacity: number;
}

export interface UpdateDriverRequest {
  email?: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  profilePictureUrl?: string;
  isActive?: boolean;
  licenseNumber?: string;
  licenseExpiry?: string;
  status?: string;
  isCorporateDriver?: boolean;
}

export interface ListDriversQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  isCorporateDriver?: boolean;
  approvalStatus?: 'pending_approval' | 'approved' | 'rejected' | 'suspended';
  isActive?: boolean;
  isRestricted?: boolean;
  versionStatus?: 'all' | 'outdated' | 'up_to_date';
  platform?: string;
  minVersion?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

// Approval workflow types
export type DriverRegistrationCorrectionCode =
  'licence' | 'profile' | 'vehicle' | 'support';
export type RegistrationFeeSettlementMode =
  | 'unpaid'
  | 'mobile_money'
  | 'bank_transfer'
  | 'manual_capture'
  | 'ledger_deferred'
  | 'ambiguous';
export type RegistrationFeeRefundStatus =
  | 'not_required'
  | 'action_pending'
  | 'processing'
  | 'unknown'
  | 'failed'
  | 'succeeded';

export interface DriverApprovalRequest {
  approved: boolean;
  notes?: string;
  rejectionReason?: string;
  correctionCode?: DriverRegistrationCorrectionCode;
}

export interface ForceDriverApprovalResponse {
  driver: Driver;
  adjustmentId: string;
  amountMwk: number;
  currency: string;
  registrationFeePaidAt: string;
  wasAlreadyApproved: boolean;
}

export interface PendingDriversResponse {
  drivers: DriverSummary[];
  totalCount: number;
}

export type PromotionDiscountType = 'percentage' | 'fixed' | 'upgrade';

export type PromotionCadenceType = 'daily' | 'weekly' | 'monthly' | 'none';

export type PromotionPaymentMethods =
  'all' | 'cash' | 'wallet' | 'mobile_money';

export interface Promotion {
  discountImpactMwk?: number | null;
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: PromotionDiscountType;
  discountValue: number;
  maxDiscount?: number;
  minRideFare?: number;
  maxUsesPerUser?: number;
  maxUsesPerUserPerCadence?: number;
  cadenceType?: PromotionCadenceType;
  startsOnDayPeriod?: number;
  endsOnDayPeriod?: number;
  minCompletedRidesForPush: number;
  totalMaxUses?: number;
  usageCount: number;
  icon?: string;
  startsAt: string;
  expiresAt?: string;
  isActive: boolean;
  stoppedAt?: string;
  isReferralPromo: boolean;
  eligibleRideTypes?: string;
  eligiblePaymentMethods?: PromotionPaymentMethods;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePromotionRequest {
  creationDraftId?: string;
  draftRevision?: number;
  code: string;
  title: string;
  description: string;
  discountType: PromotionDiscountType;
  discountValue: number;
  maxDiscount?: number;
  minRideFare?: number;
  maxUsesPerUser?: number;
  maxUsesPerUserPerCadence?: number;
  cadenceType?: PromotionCadenceType;
  startsOnDayPeriod?: number;
  endsOnDayPeriod?: number;
  minCompletedRidesForPush?: number;
  totalMaxUses?: number;
  icon?: string;
  startsAt?: string;
  expiresAt?: string;
  eligibleRideTypes?: string;
  eligiblePaymentMethods?: PromotionPaymentMethods;
  isReferralPromo?: boolean;
  sendRiderPushOverride?: boolean;
}

export interface UpdatePromotionRequest {
  title?: string;
  description?: string;
  discountValue?: number;
  maxDiscount?: number;
  minRideFare?: number;
  maxUsesPerUser?: number;
  maxUsesPerUserPerCadence?: number;
  clearMaxUsesPerUser?: boolean;
  clearMaxUsesPerUserPerCadence?: boolean;
  cadenceType?: PromotionCadenceType;
  startsOnDayPeriod?: number;
  endsOnDayPeriod?: number;
  minCompletedRidesForPush?: number;
  totalMaxUses?: number;
  icon?: string;
  startsAt?: string;
  expiresAt?: string;
  isActive?: boolean;
  eligibleRideTypes?: string;
  eligiblePaymentMethods?: PromotionPaymentMethods;
  sendRiderPushOverride?: boolean;
}

export type MarketingShowcaseAction =
  | { type: 'internalRoute'; target: string }
  | { type: 'externalUrl'; target: string };

export interface MarketingShowcaseCard {
  id: string;
  sponsorCompanyId?: string;
  badgeText?: string;
  eyebrowText?: string;
  heroText: string;
  supportingText: string;
  imageUrl?: string;
  backgroundStartColor: string;
  backgroundStartColorToken?: string;
  backgroundEndColor?: string;
  backgroundEndColorToken?: string;
  textColor: string;
  textColorToken?: string;
  action?: MarketingShowcaseAction;
  displayOrder: number;
  isEmergency?: boolean;
  startsAt?: string;
  endsAt?: string;
  isActive: boolean;
  audienceMode: 'allRiders' | 'selectedCompanies';
  audienceCompanyIds: string[];
  targetLatitude?: number;
  targetLongitude?: number;
  targetRadiusMeters?: number;
  minRating?: number;
  maxRating?: number;
  minCompletedRides?: number;
  maxCompletedRides?: number;
  minTotalSpentMwk?: number;
  maxTotalSpentMwk?: number;
  maxAppVersion?: string | null;
  imageWidth?: number;
  imageHeight?: number;
  createdAt: string;
  updatedAt: string;
}

export type SaveMarketingShowcaseRequest = Omit<
  MarketingShowcaseCard,
  | 'id'
  | 'imageUrl'
  | 'imageWidth'
  | 'imageHeight'
  | 'createdAt'
  | 'updatedAt'
  | 'backgroundStartColorToken'
  | 'backgroundEndColorToken'
  | 'textColorToken'
>;
export interface MarketingColorOption {
  name: string;
  value: string;
  group: 'ecoride' | 'material';
}

// =====================================================
// Fleet Types
// =====================================================

export interface Fleet {
  id: string;
  fleetCode: string;
  fleetName: string;
  ownerName?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  totalVehicles: number;
  activeVehicles: number;
  totalDrivers: number;
  activeDrivers: number;
  isActive: boolean;
  totalTrips?: number;
  totalEarnings?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFleetRequest {
  fleetName: string;
  ownerName?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
}

export interface UpdateFleetRequest {
  fleetName?: string;
  ownerName?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  isActive?: boolean;
}

// Fields used by the fleet detail panel. The manager directory uses FleetDriverInfo.
export type FleetDriverSummary = Pick<
  Driver,
  'id' | 'status' | 'createdAt' | 'profilePictureUrl'
> & {
  name: string;
  email: string | null;
  phone: string | null;
};

export interface FleetVehicle {
  id: string;
  vehicleCode: string;
  make: string;
  model: string;
  year: number;
  color: string;
  licensePlate: string;
  vehicleType: string;
  isActive: boolean;
  currentDriverName: string | null;
}

// =====================================================
// Vehicle Request Types (Driver submissions for approval)
// =====================================================

export type VehicleRequestType = 'add' | 'update' | 'remove' | 'link_fleet';
export type VehicleRequestStatus = 'pending' | 'approved' | 'rejected';

export interface DriverVehicleRequest {
  licensePlateColor?: string | null;
  id: string;
  driverId: string;
  driverName?: string;
  requestType: VehicleRequestType;
  status: VehicleRequestStatus;
  vehicleId?: string;
  fleetId?: string;
  vehicleCode?: string;
  isFleetVehicle: boolean;
  make?: string;
  model?: string;
  year?: number;
  color?: string;
  licensePlate?: string;
  vehicleType?: string;
  capacity?: number;
  notes?: string;
  rejectionReason?: string;
  cofNumber?: string;
  cofExpiryDate?: string;
  cofPictureUrl?: string;
  cofPictureHash?: string;
  insuranceNumber?: string;
  insuranceProvider?: string;
  insuranceDocumentExpiryDate?: string;
  insurancePictureUrl?: string;
  insurancePictureHash?: string;
  isDriverActive?: boolean;
  driverApprovalStatus?: string;
  createdAt: string;
  reviewedAt?: string;
  reviewedByName?: string;
}

export interface VehicleRequestApproval {
  approved: boolean;
  rejectionReason?: string;
  notes?: string;
}

export interface BatchVehicleRequestApprovalRequest {
  requestIds: string[];
  approved: boolean;
  rejectionReason?: string;
  notes?: string;
}

export type CorporateDriverRequestStatus = 'pending' | 'approved' | 'rejected';

export interface CorporateDriverRequest {
  id: string;
  driverId: string;
  driverName: string;
  driverEmail?: string;
  driverPhone?: string;
  licenseNumber: string;
  isCorporateDriver: boolean;
  termsAccepted: boolean;
  status: CorporateDriverRequestStatus;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  nextEligibleAt?: string;
}

export interface CorporateDriverRequestsListResponse {
  requests: CorporateDriverRequest[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ReviewCorporateDriverRequestPayload {
  approved: boolean;
  notes?: string;
  rejectionReason?: string;
}

// =====================================================
// Corporate Types
// =====================================================

export type CorporateHubTextTone = 'dark' | 'light';

export interface CorporateHubArtworkTextTones {
  headerTextTone: CorporateHubTextTone;
  metricTextTone: CorporateHubTextTone;
}

export interface Company {
  id: string;
  companyName: string;
  companyCode: string;
  contactEmail?: string;
  contactEmails: string[];
  contactPhone?: string;
  billingAddress?: string;
  taxId?: string;
  totalEmployees: number;
  activeEmployees: number;
  totalRides: number;
  totalSpend: number;
  isActive: boolean;
  hubDecorationUrl?: string;
  hubDecorationHeaderTextTone?: CorporateHubTextTone;
  hubDecorationMetricTextTone?: CorporateHubTextTone;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCompanyRequest {
  companyName: string;
  contactEmail?: string;
  contactEmails: string[];
  contactPhone?: string;
  billingAddress?: string;
  taxId?: string;
}

export interface UpdateCompanyRequest {
  companyName?: string;
  contactEmail?: string;
  contactEmails?: string[];
  contactPhone?: string;
  billingAddress?: string;
  taxId?: string;
  isActive?: boolean;
}

export type CorporateLinkingMethod = 'phone' | 'email';

export interface CorporateUser {
  id: string;
  companyId: string;
  companyName?: string;
  userId?: string;
  employeeId?: string;
  phone?: string;
  email?: string;
  linkingMethod: CorporateLinkingMethod;
  firstName: string;
  lastName: string;
  department?: string;
  costCenter?: string;
  monthlyRideLimit?: number;
  perRideLimit?: number;
  isLinked: boolean;
  isActive: boolean;
  totalRides: number;
  totalSpend: number;
  totalDistanceKm?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CorporateUsersListResponse {
  users: CorporateUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CsvImportResult {
  id: string;
  companyId: string;
  filename: string;
  totalRows: number;
  successfulRows: number;
  failedRows: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface CorporateDashboardStats {
  totalCompanies: number;
  totalCorporateUsers: number;
  linkedUsers: number;
  totalCorporateRides: number;
  totalCorporateSpend: number;
  companiesByRides: Array<{
    companyName: string;
    rides: number;
    spend: number;
  }>;
}

// =====================================================
// Corporate Admin Types (for corporate_admin role)
// =====================================================

export interface CorporateAdminDashboardStats {
  companyId: string;
  companyName: string;
  companyCode: string;
  totalEmployees: number;
  linkedAccounts: number;
  totalRides: number;
  totalDistanceKm: number;
  totalSpend: number;
  ridesToday: number;
  ridesThisWeek: number;
  ridesThisMonth: number;
  spendThisMonth: number;
  billingCycle: string;
  creditLimit?: number;
  currentBalance: number;
}

export interface CorporateReportingQuery {
  from?: string;
  to?: string;
  timezone?: string;
}

export interface CorporateReportingPeriod {
  fromUtc: string;
  toUtcExclusive: string;
  timezone: string;
  dateBasis: 'requested_at';
}

export interface CorporatePeriodMetric {
  value: number;
  previousValue: number;
  changePercent: number;
}

export interface CorporateDailyTrendItem {
  date: string;
  rides: number;
  completedRides: number;
  cancelledRides: number;
  spend: number;
}

export interface CorporateDepartmentAnalyticsItem extends DepartmentSpendingItem {
  averageFare: number;
  spendChangePercent: number;
  spendSharePercent: number;
}

export interface CorporateAttentionItem {
  type: string;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
  route: string;
  count: number;
}

export interface CorporateActiveRideItem {
  rideId: string;
  status: string;
  requestedAt: string;
  employeeName: string;
  department?: string;
  driverName?: string;
  pickupAddress: string;
  dropoffAddress: string;
}

export interface CorporateAdminOverviewResponse {
  companyId: string;
  companyName: string;
  companyCode: string;
  period: CorporateReportingPeriod;
  activeEmployees: number;
  linkedAccounts: number;
  linkedAccountRate: number;
  activeRides: number;
  totalSpend: CorporatePeriodMetric;
  totalRides: CorporatePeriodMetric;
  completedRides: CorporatePeriodMetric;
  completionRate: number;
  cancellationRate: number;
  averageFare: number;
  totalDistanceKm: number;
  billingCycle: string;
  creditLimit?: number;
  currentBalance: number;
  remainingCredit?: number;
  creditUtilisationPercent?: number;
  trend: CorporateDailyTrendItem[];
  departments: CorporateDepartmentAnalyticsItem[];
  attentionItems: CorporateAttentionItem[];
  activeRideItems: CorporateActiveRideItem[];
  generatedAt: string;
}

export interface CorporateAccountHealthResponse {
  companyId: string;
  generatedAt: string;
  period: CorporateReportingPeriod;
  dateBasis: string;
  previousFromUtc: string;
  recentCompletionCutoffUtc: string;
  requestedRides: number;
  completedRides: number;
  previousCompletedRides: number;
  openRides: number;
  employeesWithCompletedRides: number;
  enabledEmployees: number;
  linkedEnabledEmployees: number;
  unlinkedEnabledEmployees: number;
  disabledLinkedAccounts: number;
  noRecentCompletedRideEmployees: number;
  neverRecordedCompletedRideEmployees: number;
  previouslyUsedNoRecentRideEmployees: number;
  unknownUsageHistoryEmployees: number;
  unattributedRidesInPeriod: number;
  conflictingAffiliationRidesInPeriod: number;
  differentRecordedCompanyRidesInPeriod: number;
  overdueInvoiceCount: number;
  overdueInvoiceBalanceMwk: number;
  outstandingInvoicesWithoutDueDate: number;
  pendingTransferCount: number;
  pendingTransferAmountMwk: number;
  trackedOpenCaseCount: number;
  trackedCases: Array<{
    id: string;
    caseNumber: number;
    rideId: string;
    companyId: string;
    category: string;
    status: string;
    summary: string;
    createdAt: string;
    evidenceSource: string;
  }>;
  employeeUsage: Array<{
    corporateUserId: string;
    name: string;
    department?: string | null;
    state: string;
    lastRecordedCompletionAt?: string | null;
    linkedAccountDisabled: boolean;
  }>;
  evidenceNotes: string[];
}

export interface CorporatePolicy {
  id?: string;
  allowedRideTypes: string[];
  pickupZones: string[];
  destinationZones: string[];
  allowedDays: number[];
  earliestPickupTime?: string;
  latestPickupTime?: string;
  maximumFare?: number;
  maximumDistanceKm?: number;
  maximumSurgeMultiplier?: number;
  allowAirport: boolean;
  allowIntercity: boolean;
  allowAfterHours: boolean;
  allowWeekends: boolean;
  enablePerRideDetails: boolean;
  requireCostCentre: boolean;
  requireProjectCode: boolean;
  requireRidePurpose: boolean;
  approvalFareThreshold?: number;
  baseFare?: number;
  billingBaseFare?: number;
  billingPerKilometreRate?: number;
  vatRate: number;
  isActive: boolean;
}

export interface CorporateCostCentre {
  id: string;
  code: string;
  name: string;
  department?: string;
  projectCode?: string;
  ownerUserId?: string;
  monthlyBudget?: number;
  isActive: boolean;
}

export interface CorporateBudget {
  id: string;
  scopeType: 'company' | 'department' | 'employee' | 'project';
  scopeReference?: string;
  limitAmount: number;
  committedAmount: number;
  spentAmount: number;
  remainingAmount: number;
  usagePercent: number;
  forecastAmount: number;
  controlMode: 'warn' | 'block';
  periodStart: string;
  periodEnd: string;
  thresholds: number[];
  isActive: boolean;
}

export interface CorporateApproval {
  id: string;
  corporateUserId: string;
  rideId?: string;
  reason: string;
  triggerType: string;
  estimatedFare?: number;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  assignedApproverId?: string;
  decidedBy?: string;
  decisionReason?: string;
  expiresAt: string;
  decidedAt?: string;
  createdAt: string;
}

export interface CorporateInvoice {
  id: string;
  invoiceNumber: string;
  periodStart: string;
  periodEnd: string;
  subtotal: number;
  adjustments: number;
  credits: number;
  total: number;
  status: string;
  issuedAt?: string;
  dueAt?: string;
  paidAt?: string;
  totalDistanceKm: number;
  perKilometreRate: number;
  vatRate: number;
  vatAmount: number;
  amountPaid: number;
  balanceDue: number;
  currency: string;
  bankAccountId?: string;
  bankName: string;
  bankBranch: string;
  accountName: string;
  maskedAccountNumber: string;
  rideCount: number;
  notes?: string;
}

export interface CorporateBillingSummary {
  creditLimit?: number;
  currentBalance: number;
  availableCredit: number;
  billingCycle: string;
  currency: string;
  outstandingBalance: number;
  pendingPaymentsAmount: number;
  clearedPaymentsAmount: number;
  unappliedCredit: number;
  paymentsMade: number;
  paymentsCleared: number;
  invoices: CorporateInvoice[];
  payments: CorporatePayment[];
  bankAccounts: EcorideBankAccount[];
}

export interface EcorideBankAccount {
  id: string;
  bankName: string;
  branchName: string;
  accountName: string;
  accountNumber: string;
  currency: string;
  isActive: boolean;
  isDefault: boolean;
  displayOrder: number;
  updatedAt: string;
}

export interface CorporatePaymentAllocation {
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
}

export interface CorporatePayment {
  id: string;
  companyId: string;
  companyName: string;
  bankAccountId: string;
  bankName: string;
  accountName: string;
  maskedAccountNumber: string;
  transactionReference: string;
  amount: number;
  currency: string;
  paidAt: string;
  status: string;
  notes?: string;
  recordedBy: string;
  createdAt: string;
  clearedBy?: string;
  clearedAt?: string;
  reconciliationNotes?: string;
  allocations: CorporatePaymentAllocation[];
}

export interface CorporateInvoiceRide {
  rideId: string;
  requestedAt: string;
  pickupTime?: string;
  dropoffTime?: string;
  billingDistanceKm: number;
  usedRequestedDistance: boolean;
  actualFare?: number;
  originalFare?: number;
  riderName: string;
  driverName: string;
  pickupLocation: string;
  dropoffLocation: string;
  promotionCode?: string;
}

export interface CorporateInvoiceDetail {
  invoice: CorporateInvoice;
  rides: CorporateInvoiceRide[];
  clearedAllocations: CorporatePaymentAllocation[];
}

export interface CorporateSustainability {
  from: string;
  to: string;
  completedRides: number;
  distanceKm: number;
  estimatedKgCo2: number;
  estimatedAvoidedKgCo2: number;
  methodology: string;
}

export interface CorporateAnomaly {
  id: string;
  corporateUserId?: string;
  rideId?: string;
  anomalyType: string;
  summary: string;
  riskScore: number;
  status: 'open' | 'reviewed' | 'dismissed' | 'escalated';
  reviewedBy?: string;
  reviewNotes?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface CorporateRideHistoryItem {
  riderId?: string | null;
  driverId?: string | null;
  actualDropoffLatitude?: number | null;
  actualDropoffLongitude?: number | null;
  adminBookingId?: string | null;
  rideId: string;
  requestedAt: string;
  completedAt?: string;
  riderName: string;
  riderEmployeeId?: string;
  riderDepartment?: string;
  driverName?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleLicensePlate?: string;
  pickupAddress: string;
  dropoffAddress: string;
  status: string;
  distanceKm?: number;
  durationMinutes?: number;
  fare?: number;
  routeSnapshotUrl?: string;
  originLatitude?: number;
  originLongitude?: number;
  destinationLatitude?: number;
  destinationLongitude?: number;
  estimatedDistanceMeters?: number;
  estimatedDurationSeconds?: number;
  actualDistanceMeters?: number;
  actualDurationSeconds?: number;
  pickupLabel?: string;
  destinationLabel?: string;
  paymentType?: string;
  paymentStatus?: string;
  baseFare?: number;
  distanceFare?: number;
  timeFare?: number;
  serviceFare?: number;
  driverEarnings?: number;
  promoDiscount?: number;
  isOverDriven?: boolean;
  overdrivenFare?: number;
  overdrivenExtraDistanceMeters?: number;
  cancelledBy?: string;
  cancellationReason?: string;
}

export interface CorporateRideHistoryQuery {
  page?: number;
  pageSize?: number;
  from?: string;
  to?: string;
  search?: string;
  status?: string;
  department?: string;
  sortBy?: string;
  sortOrder?: string;
}
export interface CorporateRideHistoryResponse {
  rides: CorporateRideHistoryItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  completedRides: number;
  totalSpend: number;
  totalDistanceKm: number;
}

export interface CorporateDriverInfo {
  driverId: string;
  fullName: string;
  licenseNumber?: string;
  rating: number;
  tripsForCompany: number;
  completedTripsForCompany: number;
  cancelledTripsForCompany: number;
  completionRate: number;
  lastCorporateTripAt?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleLicensePlate?: string;
}

export interface CorporateDriversResponse {
  drivers: CorporateDriverInfo[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CorporatePreferredDriver {
  driverId: string;
  fullName: string;
  rating: number;
  totalTrips: number;
  availability: string;
  isOnline: boolean;
  complianceStatus: string;
  licenseExpiry: string;
  isPreferred: boolean;
  complianceExpiresAt?: string;
  notes?: string;
  assignmentStatus: 'active' | 'pending' | 'paused' | 'ended';
  priorityStatus: 'priority' | 'preferred' | 'standard' | 'none';
  priorityAssignedAt?: string;
  assignmentStartedAt?: string;
  assignmentEndedAt?: string;
  statusReason?: string;
  nextAction?: string;
  corporateAccessStatus: 'active' | 'restricted' | 'disabled';
  corporateAccessRestrictionCode?: string;
  corporateAccessRestrictionMessage?: string;
  corporateAccessNextAction?: string;
}

export interface UpdateCorporateDriverAssignmentInput {
  assignmentStatus: CorporatePreferredDriver['assignmentStatus'];
  priorityStatus: CorporatePreferredDriver['priorityStatus'];
  statusReason?: string;
  nextAction?: string;
  complianceExpiresAt?: string;
}

export interface UpdateCorporateDriverAccessInput {
  status: CorporatePreferredDriver['corporateAccessStatus'];
  restrictionCode?: string;
  restrictionMessage?: string;
  nextAction?: string;
}

export interface CorporateDriverAccessAdmin {
  driverId: string;
  fullName: string;
  corporateEnabled: boolean;
  status: CorporatePreferredDriver['corporateAccessStatus'];
  enabledAt?: string;
  restrictionCode?: string;
  restrictionMessage?: string;
  nextAction?: string;
  restrictedAt?: string;
}
export interface CorporateGuestTrip {
  id: string;
  guestName: string;
  guestPhone: string;
  hostContact: string;
  pickupAddress: string;
  destinationAddress: string;
  pickupInstructions?: string;
  spendCap: number;
  expiresAt: string;
  status: string;
  rideId?: string;
}
export interface CorporateManifest {
  id: string;
  name: string;
  serviceDate: string;
  recurrenceRule?: string;
  pickupWindowMinutes: number;
  cancellationCutoffMinutes: number;
  driverId?: string;
  status: string;
  stops: Array<{
    corporateUserId: string;
    employeeName: string;
    pickupAddress: string;
    instructions?: string;
    attendance: string;
  }>;
  currentStopIndex: number;
}
export interface CorporateDutyOfCare {
  activeRides: Array<{
    id: string;
    status: string;
    employee: string;
    requestTime: string;
    driver?: string;
    latitude?: number;
    longitude?: number;
    overdue: boolean;
    unusualStop: boolean;
  }>;
  incidents: Array<{
    id: string;
    rideId: string;
    incidentType: string;
    summary: string;
    status: string;
    createdAt: string;
  }>;
}

export interface DepartmentSpendingItem {
  department: string;
  employeeCount: number;
  rideCount: number;
  totalSpend: number;
  totalDistanceKm: number;
}

export interface DepartmentSpendingResponse {
  companyId: string;
  companyName: string;
  period?: CorporateReportingPeriod;
  departments: DepartmentSpendingItem[];
  grandTotalSpend: number;
  grandTotalRides: number;
}

// =====================================================
// Promo Stats Types
// =====================================================

export interface PromoUsageItem {
  promotionId: string;
  code: string;
  title: string;
  usageCount: number;
  totalDiscountMwk: number;
}

export interface DailyPromoUsage {
  date: string;
  redemptions: number;
  discountMwk: number;
}

export interface AdminPromoStats {
  mode?: 'legacy' | 'completed_impact';
  dateBasis?: 'request' | 'completion';
  fromUtc?: string | null;
  toUtcExclusive?: string | null;
  missingRequiredDateRides?: number;
  missingFareEvidenceRides?: number;
  completedServiceFareMwk?: number | null;
  completedRiderPayableMwk?: number | null;
  days: number;
  totalRedemptions: number;
  totalDiscountMwk: number;
  totalOriginalFareMwk: number;
  totalActualFareMwk: number;
  topPromos: PromoUsageItem[];
  dailyUsage: DailyPromoUsage[];
}

// =====================================================
// Fleet Manager Types
// =====================================================

export interface FleetRecentRide {
  rideId: string;
  driverId?: string | null;
  driverName: string;
  pickupAddress: string;
  dropoffAddress: string;
  fare: number;
  status: string;
  completedAt: string;
}

export interface FleetManagerDashboardStats {
  fleetName: string;
  fleetCode: string;
  totalDrivers: number;
  onlineDrivers: number;
  offlineDrivers: number;
  pendingDrivers: number;
  deactivatedDrivers: number;
  totalVehicles: number;
  activeVehicles: number;
  pendingVehicleRequests: number;
  totalTripsToday: number;
  totalTripsThisWeek: number;
  totalTripsThisMonth: number;
  totalEarningsToday: number;
  totalEarningsThisWeek: number;
  totalEarningsThisMonth: number;
  totalCommissionThisMonth: number;
  recentRides: FleetRecentRide[];
}

export interface FleetDriverInfo {
  driverId: string;
  userId: string;
  name: string;
  email: string;
  phone?: string;
  profilePictureUrl?: string;
  status: string;
  approvalStatus: string;
  rating: number;
  totalTrips: number;
  totalEarnings: number;
  vehicleId?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  licensePlate?: string;
  vehicleCode?: string;
  joinedAt: string;
  lastActiveAt?: string;
}

export interface FleetDriversResponse {
  drivers: FleetDriverInfo[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface FleetDriversQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  approvalStatus?: string;
  sortBy?: string;
  sortOrder?: string;
}

export interface DeactivateFleetDriverRequest {
  reason: string;
}

export interface RequestDriverRegistrationDto {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  licenseNumber?: string;
  notes?: string;
}

// =====================================================
// Finance (Admin)
// =====================================================

export interface PaymentMethodBreakdown {
  method: 'cash' | 'mobile_money' | 'corporate' | string;
  providerCode?: string | null;
  count: number;
  amount: number;
  currency: string;
}

export interface FinanceKpi {
  rideCount: number;
  totalFare: number;
  driverEarnings: number;
  promoDiscounts: number;
  referralBalanceUsed: number;
}

export interface DiscountReferralKpi {
  ridesWithPromo: number;
  ridesWithReferralBalance: number;
  promoDiscounts: number;
  referralBalanceUsed: number;
  otherDiscounts: number;
  referralEventsCompleted: number;
  referralRewardsTotal: number;
}

export interface PaymentProviderAdmin {
  name: string;
  code: string;
  phonePrefix: string;
  operatorId: string;
  isActive: boolean;
  logoUrl?: string | null;
}

export interface FinanceSummaryResponse {
  fromUtc: string;
  toUtc: string;
  paymentsByMethod: PaymentMethodBreakdown[];
  fleetEarnings: FinanceKpi;
  pureDriverEarnings: FinanceKpi;
  corporateSpending: FinanceKpi;
  promosDiscountsReferrals: DiscountReferralKpi;
  mobileMoneyProviders: PaymentProviderAdmin[];
}

export interface FinanceOverviewMetric {
  key: string;
  label: string;
  currentValue: number;
  previousValue: number;
  deltaPercent: number;
  count: number;
  currency: string;
  note?: string | null;
  color?: 'green' | 'red' | 'default';
}

export interface FinanceTrendPoint {
  dayUtc: string;
  revenue: number;
  disbursements: number;
}

export interface FinanceBreakdownSlice {
  key: string;
  label: string;
  value: number;
  count: number;
}

export interface DriverEarningsBreakdown {
  total: number;
  slices: FinanceBreakdownSlice[];
}

export interface RevenueTypeBreakdown {
  totalRideFares: number;
  slices: FinanceBreakdownSlice[];
}

export interface DiscountsBreakdown {
  discountedRideRevenue: number;
  fullFareRideRevenue: number;
  discountedRideCount: number;
  fullFareRideCount: number;
  totalDiscountValue: number;
}

export interface FinanceOverviewResponse {
  fromUtc: string;
  toUtc: string;
  headlineMetrics: FinanceOverviewMetric[];
  revenueVsDisbursements: FinanceTrendPoint[];
  driverEarnings: DriverEarningsBreakdown;
  revenueTypes: RevenueTypeBreakdown;
  discountsBreakdown: DiscountsBreakdown;
}

export interface AdminFinanceLedgerItem {
  id: string;
  category: string;
  type: string;
  subject: string;
  detail?: string | null;
  amount: number;
  currency: string;
  status: string;
  reference?: string | null;
  createdAt: string;
  userId?: string | null;
  rideId?: string | null;
  paymentId?: string | null;
  paymentType?: string | null;
  providerCode?: string | null;
}

export interface AdminFinanceLedgerResponse {
  category: string;
  filter: string;
  page: number;
  pageSize: number;
  totalCount: number;
  items: AdminFinanceLedgerItem[];
}

export interface DriverLedgerDetailRide {
  rideId: string;
  completedAt: string;
  startedAt?: string;
  rideType: string;
  isCorporateRide: boolean;
  grossFare: number;
  actualFare: number;
  cashCollected: number;
  netEntitled: number;
  estCorporateEarnings: number;
  durationSeconds?: number;
  distanceMeters?: number;
  pickupLabel?: string;
  dropoffLabel?: string;
  riderName?: string;
  routeSnapshotUrl?: string;
}

export interface DriverLedgerDetailResponse {
  driverId: string;
  driverName: string;
  status: string;
  totalRides: number;
  grossFareTotal: number;
  actualFareTotal: number;
  netEntitledTotal: number;
  estCorporateEarningsTotal: number;
  cashCollectedTotal: number;
  netBalance: number;
  matureAvailableBalance: number;
  pendingReservedAmount: number;
  lifetimeDisbursedAmount: number;
  currency: string;
  rides: DriverLedgerDetailRide[];
  disbursements: Array<{
    id: string;
    amountMwk: number;
    currency: string;
    source: string;
    methodType: string;
    providerCode?: string | null;
    maskedAccountNumber: string;
    status: string;
    reference?: string | null;
    failureMessage?: string | null;
    createdAtUtc: string;
    completedAtUtc?: string | null;
  }>;
}

export interface AdminDriverDisbursementItem {
  disbursedAt?: string | null;
  id: string;
  kind: string;
  status: string;
  userId: string;
  driverId?: string | null;
  userEmail?: string | null;
  userPhone?: string | null;
  userName: string;
  methodType: string;
  providerCode?: string | null;
  providerName?: string | null;
  amount: number;
  currency: string;
  reference?: string | null;
  createdAt: string;
}

export interface AdminDriverDisbursementsResponse {
  page: number;
  pageSize: number;
  totalCount: number;
  totalSucceededMwk?: number;
  totalSucceededCount?: number;
  items: AdminDriverDisbursementItem[];
}

export interface DriverDisbursementBatch {
  id: string;
  scheduleKey: string;
  cadence: string;
  timeZone: string;
  windowStartUtc: string;
  windowEndUtc: string;
  eligibilityCutoffUtc: string;
  settlementDelayDaysSnapshot: number;
  status: string;
  eligibleDriverCount: number;
  totalReservedMwk: number;
  totalSucceededMwk: number;
  totalFailedMwk: number;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface DriverDisbursementBatchDetail extends DriverDisbursementBatch {
  disbursements: Array<{
    id: string;
    driverId: string;
    driverName: string;
    amountMwk: number;
    methodType: string;
    source: string;
    status: string;
    providerReference?: string | null;
    failureMessage?: string | null;
  }>;
}

export interface DriverDisbursementDetail {
  id: string;
  batchId?: string | null;
  driverId: string;
  driverName: string;
  amountMwk: number;
  currency: string;
  source: string;
  methodType: string;
  providerCode?: string | null;
  bankNameSnapshot?: string | null;
  accountNameSnapshot: string;
  maskedAccountNumber: string;
  status: string;
  reservedAt?: string | null;
  submittedAt?: string | null;
  succeededAt?: string | null;
  failedAt?: string | null;
  providerReference?: string | null;
  bankTransactionReference?: string | null;
  failureCode?: string | null;
  failureMessage?: string | null;
  nextAutomaticRetryAt?: string | null;
  canRestartRetryCycle?: boolean;
  canReleaseHold?: boolean;
  /**
   * True when our payment provider said "on its way", so we release only with its word that the transfer failed.
   * Missing when our server cannot tell. Then we ask too.
   */
  releaseNeedsProviderFailure?: boolean;
  canResolveReview?: boolean;
  createdAt: string;
  updatedAt: string;
  attempts: Array<{
    id: string;
    attemptNumber: number;
    providerChargeId: string;
    providerReference?: string | null;
    providerTransactionId?: string | null;
    status: string;
    errorCode?: string | null;
    sanitizedErrorMessage?: string | null;
    initiatedAt: string;
    verifiedAt?: string | null;
    completedAt?: string | null;
  }>;
}

export interface DisbursementRunPreviewCandidate {
  id: string;
  name: string;
  currentNetBalance: number;
  matureAvailableBalance: number;
  pendingReservedAmount: number;
  proposedAmountMwk: number;
  eligible: boolean;
  methodRequired: boolean;
  disbursementHoldUntil?: string | null;
  disbursementHoldReason?: string | null;
}

export interface DisbursementRunPreview {
  cadence: string;
  settlementDelayDays: number;
  runLocalTime: string;
  timeZone: string;
  dryRun: boolean;
  eligibleDriverCount: number;
  proposedTotalMwk: number;
  candidates: DisbursementRunPreviewCandidate[];
}

export interface ManualDisbursementImportRow {
  id: string;
  rowNumber: number;
  externalReference: string;
  driverId?: string | null;
  driverName?: string | null;
  amountMwk: number;
  paidAtUtc?: string | null;
  bankName: string;
  accountName: string;
  maskedAccountNumber: string;
  bankTransactionReference: string;
  isValid: boolean;
  validationErrors: string[];
  availableBalanceAtPreviewMwk?: number | null;
  projectedBalanceAfterMwk?: number | null;
}

export interface ManualDisbursementImport {
  id: string;
  fileName: string;
  status: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  totalAmountMwk: number;
  createdAtUtc: string;
  rows: ManualDisbursementImportRow[];
}

export interface ManualDisbursementImportListItem {
  id: string;
  fileName: string;
  status: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  totalAmountMwk: number;
  uploadedBy: string;
  approvedBy?: string | null;
  createdAt: string;
  submittedAt?: string | null;
  approvedAt?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
}

export interface DriverFinancialPositionCandidate {
  driverId: string;
  driverName: string;
  email?: string | null;
  phone?: string | null;
  currentNetBalance: number;
  matureAvailableBalance: number;
  pendingReservedAmount: number;
  immatureBalance?: number;
  pendingDisbursementId?: string | null;
  position: 'owed' | 'owing' | 'settled';
  eligibleForDisbursement: boolean;
  ineligibilityReason?: string | null;
  payoutMethodType?: string | null;
  payoutMethodMasked?: string | null;
  disbursementHoldUntil?: string | null;
}

export interface DriverMaturityReleasePreview {
  driverId: string;
  currentNetBalance: number;
  matureLedgerBalance: number;
  pendingReservedAmount: number;
  immatureBalance: number;
  matureAvailableBalance: number;
  eligibleAmount: number;
  currency: string;
  asOfUtc: string;
}

export interface DriverMaturityRelease extends DriverMaturityReleasePreview {
  releaseId: string;
  amountMwk: number;
  reason: string;
  requestId: string;
  releasedAtUtc: string;
}

export interface DriverFinancialPositionCandidatesResponse {
  page: number;
  pageSize: number;
  totalCount: number;
  items: DriverFinancialPositionCandidate[];
}

export interface DriverOwingForgivenessPreviewRequest {
  requestId: string;
  driverIds: string[];
  reason: string;
}

export interface DriverOwingForgivenessItem {
  driverId: string;
  driverName: string;
  currentNetBalance: number;
  forgivenessAmountMwk: number;
}

export interface DriverOwingForgivenessOperation {
  id: string;
  requestId: string;
  status: string;
  reason: string;
  totalAmountMwk: number;
  driverCount: number;
  createdAt: string;
  expiresAt: string;
  items: DriverOwingForgivenessItem[];
}

export interface PayChanguAccountBalanceHealth {
  currency: string;
  environment?: string | null;
  mainBalance?: number | null;
  collectionBalance?: number | null;
  matureDriverBalancesMwk: number;
  shortfallMwk: number;
  hasSufficientBalance: boolean;
  healthStatus: 'healthy' | 'insufficient' | 'unavailable' | string;
  message: string;
  checkedAtUtc: string;
  isConfigured: boolean;
}

export interface TargetedDisbursementRunResponse {
  id: string;
  scheduleKey: string;
  status: string;
  eligibleDriverCount: number;
  totalReservedMwk: number;
  driverIds: string[];
}

export interface BankDto {
  uuid: string;
  name: string;
}

export interface AdminTransaction {
  counterpartyName?: string | null;
  counterpartyMaskedPhone?: string | null;
  paymentMethod?: string | null;
  description?: string | null;
  isWalletTransaction: boolean;
  payoutGroupId?: string | null;
  payoutGroupKind?: 'batch' | 'import' | 'single' | null;
  driverPayoutCount: number;
  id: string;
  sourceType: string;
  direction: 'in' | 'out' | 'internal' | string;
  intent: string;
  status: string;
  fulfilmentStatus: string;
  amount: number;
  feeAmount?: number | null;
  netAmount?: number | null;
  currency: string;
  userId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  maskedPhone?: string | null;
  rideId?: string | null;
  paymentId?: string | null;
  criticalityCaseId?: string | null;
  providerCode?: string | null;
  reference?: string | null;
  occurredAt: string;
}

export interface AdminTransactionSummary {
  walletTransactions: number;
  inwardTransactions: number;
  outwardTransactions: number;
  otherTransactions: number;
}

export interface AdminPayoutGroupResponse {
  page: number;
  pageSize: number;
  totalCount: number;
  items: Array<{
    id: string;
    driverId: string;
    driverName: string;
    maskedPhone?: string | null;
    amount: number;
    currency: string;
    status: string;
    methodType: string;
    providerCode?: string | null;
    maskedDestination?: string | null;
    reference?: string | null;
    createdAt: string;
    completedAt?: string | null;
  }>;
}

export interface AdminTransactionListResponse {
  summary: AdminTransactionSummary;
  page: number;
  pageSize: number;
  totalCount: number;
  items: AdminTransaction[];
}

export interface CriticalityCaseActor {
  role: 'rider' | 'driver' | 'opened_by' | 'owner' | 'contributor';
  userId: string;
  name: string;
}

export interface CriticalityEvent {
  id: string;
  eventType: string;
  actorId?: string | null;
  actorName?: string | null;
  actorType: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface CriticalityCase {
  id: string;
  /** When `getCriticalityCase` sent its request, by our own clock. Lists do not have it. */
  readAt?: number;
  /** How many other cases are in its group. Missing from an API without linked cases, like the next three. */
  linkedCaseCount?: number;
  canCreditTopup?: boolean;
  closedWith?: CaseClosing | null;
  waitsFor?: CaseClosing | null;
  caseNumber: number;
  category: string;
  severity: string;
  priorityScore: number;
  status: string;
  source: string;
  summary: string;
  followUpAt?: string | null;
  resolutionCode?: string | null;
  resolutionSummary?: string | null;
  resolvedAt?: string | null;
  fareDispute?: {
    complaintType: string;
    reportedAmount: number | null;
  } | null;
  userId?: string | null;
  userName?: string | null;
  userProfilePictureUrl?: string | null;
  customerDriverId?: string | null;
  userEmail?: string | null;
  maskedPhone?: string | null;
  phoneVerified: boolean;
  driverId?: string | null;
  rideId?: string | null;
  paymentId?: string | null;
  refundId?: string | null;
  withdrawalId?: string | null;
  refundStatus?: string | null;
  refundNotificationStatus?: string | null;
  refundNotificationMethod?: string | null;
  refundProviderCode?: string | null;
  refundMaskedDestination?: string | null;
  registrationFeeSettlementMode?: RegistrationFeeSettlementMode | null;
  registrationRejectedAt?: string | null;
  rejectionReason?: string | null;
  rejectionCorrectionCode?: DriverRegistrationCorrectionCode | null;
  registrationFeeDeferralAllowed?: boolean | null;
  amountAtRisk?: number | null;
  currency: string;
  assignedTo?: string | null;
  slaDueAt?: string | null;
  createdAt: string;
  updatedAt: string;
  events: CriticalityEvent[];
  /** Fare disputes: rider, driver, opener, owner and contributing administrators. */
  actors?: CriticalityCaseActor[];
}

export interface CriticalityCaseListResponse {
  page: number;
  pageSize: number;
  totalCount: number;
  items: CriticalityCase[];
}

export interface WalletWithdrawal {
  id: string;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  currency: string;
  providerCode: string;
  status: string;
  failureMessage?: string | null;
  requestedAt: string;
  completedAt?: string | null;
}

export interface RefundToWalletResult {
  /** What the refund did to each case that we named. */
  cases?: CaseOutcome[];
  refundId: string;
  walletTransactionId: string;
  amount: number;
  balanceAfter: number;
  status: string;
  communicationStatus: string;
  notificationMethod?: RefundNotificationMethod | null;
}

export type RefundNotificationMethod = 'sms' | 'push' | 'email';

export interface AdminWalletMetrics {
  totalUserWallets: number;
  grossCirculatingWalletBalance: number;
  activeP2pTransfers: number;
  totalP2pVolume: number;
  currency: string;
}

export interface AdminWalletSearchItem {
  userId: string;
  walletHandle: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  rideHubBalance: number;
  referralBalance?: number;
  totalDisplayedBalance?: number;
  reservedBalance: number;
  availableBalance: number;
  isActive: boolean;
  lastTransactionAt?: string | null;
  restrictedCreditBalance?: number;
  restrictedCreditReservedBalance?: number;
}

export interface AdminWalletSearchResponse {
  metrics: AdminWalletMetrics;
  wallets: AdminWalletSearchItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminWalletBreakdown {
  topUps: number;
  p2pSent: number;
  p2pReceived: number;
  rideSpend: number;
  refunds: number;
  withdrawals: number;
}

export interface AdminWalletTransactionAudit {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  currency: string;
  description: string;
  rideId?: string | null;
  paymentId?: string | null;
  metadata?: string | null;
  createdAt: string;
}

export interface AdminWalletAudit {
  userId: string;
  walletHandle: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  isActive: boolean;
  rideHubBalance: number;
  rideHubReservedBalance: number;
  rideHubAvailableBalance: number;
  referralBalance: number;
  referralReservedBalance: number;
  restrictedCreditBalance?: number;
  restrictedCreditReservedBalance?: number;
  totalDisplayedBalance: number;
  breakdown: AdminWalletBreakdown;
  latestLedgerBalance?: number | null;
  reconciliationVariance: number;
  isReconciled: boolean;
  transactions: AdminWalletTransactionAudit[];
  totalTransactions: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface WalletAudienceFilter {
  search?: string;
  balanceBasis?: 'total' | 'cash_available' | 'restricted';
  minBalance?: number;
  maxBalance?: number;
  minRating?: number;
  maxRating?: number;
  minSpend?: number;
  maxSpend?: number;
  minTrips?: number;
  maxTrips?: number;
  minEstimates?: number;
  maxEstimates?: number;
  minAppVersion?: string;
  maxAppVersion?: string;
  joinedFromUtc?: string;
  joinedToUtc?: string;
  activityFromUtc?: string;
  activityToUtc?: string;
  observationFromUtc?: string;
  observationToUtc?: string;
}
export interface WalletAudienceMember {
  userId: string;
  name: string;
  walletHandle?: string;
  balance: number;
  rating: number;
  spend: number;
  trips: number;
  joinedAt: string;
  lastTransactionAt?: string;
}
export interface WalletAllocation {
  unapprovedCount?: number;
  reallocation?: RewardReallocationReview;
  reallocationAppliedAt?: string;
  awaitingClaimCount?: number;
  claimExpiresAt?: string;
  id: string;
  actorId: string;
  approverId?: string;
  status: string;
  reason: string;
  amountPerUser: number;
  budget: number;
  totalAmount: number;
  recipientCount: number;
  creditedCount: number;
  failedCount: number;
  pushAcceptedCount: number;
  pushPendingCount: number;
  requiresApproval: boolean;
  snapshotHash: string;
  createdAt: string;
  expiresAt: string;
}
export interface WalletAllocationPreviewRequest {
  importReviewId?: string;
  importSnapshotHash?: string;
  importRowIds?: string[];
  claimExpiresAt?: string;
  requestId: string;
  amountPerUser: number;
  budget: number;
  reason: string;
  userIds?: string[];
  filter?: WalletAudienceFilter;
}
export interface WalletAllocationRecipient {
  approvalStatus?: 'unapproved' | 'awaiting_approval' | 'approved' | 'revoked';
  contactStatus?: string;
  contactChannel?: string;
  claimExpiresAt?: string;
  id: string;
  userId: string;
  name: string;
  walletHandle?: string;
  amount: number;
  status: string;
  ledgerId?: string;
  pushStatus: string;
  failureCode?: string;
}
export interface WalletAllocationOtp {
  otpId: string;
  destinationMasked: string;
  expiresAt: string;
}
export interface AllocationPage<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
}
export interface WalletAllocationHistoryItem {
  id: string;
  actorId: string;
  status: string;
  reason: string;
  totalAmount: number;
  recipientCount: number;
  createdAt: string;
}

export interface PlatformFundingOptions {
  mobileMoneyEnabled: boolean;
  bankDepositEnabled: boolean;
  mockMode: boolean;
  maxAmount: number;
  bankDetails?: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    reference?: string;
  };
  providers: Array<{
    name: string;
    code: string;
    phonePrefix: string;
    logoUrl?: string;
  }>;
}
export interface PlatformFundingRequest {
  requestId: string;
  amount: number;
  providerCode: string;
  phoneNumber: string;
}
export interface PlatformFundingPayment {
  paymentId: string;
  amount: number;
  currency: string;
  status: string;
  reference?: string;
  message: string;
  mockMode: boolean;
  createdAt: string;
}

export interface RewardReallocationReview {
  campaignId: string;
  expectedTermsHash: string;
  rewardType: 'raffle' | 'targeted' | 'upload';
  reclaimedAmount: number;
  sources: {
    grantId: string;
    recipientId: string;
    userId: string;
    name: string;
    amount: number;
  }[];
}
export interface ReallocateSpecialRewardRequest {
  requestId: string;
  expectedTermsHash: string;
  rewardType: 'raffle' | 'targeted' | 'upload';
  prize: number;
  maxAwards: number;
  audience?: WalletAudienceFilter;
  userIds?: string[];
  importReviewId?: string;
  importSnapshotHash?: string;
  importRowIds?: string[];
}
export interface SpecialRewardRequest {
  creationDraftId?: string;
  draftRevision?: number;
  importReviewId?: string;
  importSnapshotHash?: string;
  importRowIds?: string[];
  claimExpiresAt?: string;
  requestId: string;
  name: string;
  rewardType: 'signup' | 'raffle' | 'upload' | 'targeted';
  prize: number;
  budget: number;
  maxAwards: number;
  startsAt: string;
  endsAt: string;
  audience?: WalletAudienceFilter;
  userIds?: string[];
}
export interface SpecialRewardCampaign {
  additionalAllocationIds?: string[];
  canEditTerms?: boolean;
  discountImpactMwk?: number;
  id: string;
  actorId: string;
  approverId?: string;
  name: string;
  rewardType: 'signup' | 'raffle' | 'upload' | 'targeted';
  prize: number;
  budget: number;
  maxAwards: number;
  reservedAmount: number;
  reservedAwards: number;
  creditedCount: number;
  status: string;
  canResume: boolean;
  availableCredit: number;
  frozenCredit: number;
  removedCredit: number;
  rideReservedCredit: number;
  requiresApproval: boolean;
  termsHash: string;
  drawBatchId?: string;
  drawStatus?: string;
  startsAt: string;
  endsAt: string;
  createdAt: string;
}

export interface UpdateSpecialRewardRequest {
  expectedTermsHash: string;
  name: string;
  endsAt: string;
  startsAt?: string;
  prize?: number;
  budget?: number;
  maxAwards?: number;
}

export interface AddSpecialRewardRidersRequest {
  requestId: string;
  expectedTermsHash: string;
  budget: number;
  userIds?: string[];
  importReviewId?: string;
  importSnapshotHash?: string;
  importRowIds?: string[];
}

export interface MatchRiderPhoneItem {
  phone: string;
  name?: string;
}

export interface MatchSpecialRewardRidersRequest {
  items: MatchRiderPhoneItem[];
}

export interface MatchedSpecialRewardRiderDto {
  userId: string;
  name: string;
  phone: string;
  normalizedPhone: string;
  uploadedName?: string;
  walletBalance: number;
  rating: number;
  completedTrips: number;
  isActive: boolean;
}

export interface UnmatchedSpecialRewardRiderDto {
  phone: string;
  name?: string;
  normalizedPhone: string;
  reason: string;
}

export interface MatchSpecialRewardRidersResponse {
  matched: MatchedSpecialRewardRiderDto[];
  unmatched: UnmatchedSpecialRewardRiderDto[];
}

export interface AdminReferral {
  id: string;
  referralCodeId: string;
  code: string;
  codeIsActive: boolean;
  referrerUserId: string;
  referrerName: string;
  referrerPhone?: string | null;
  referrerWalletHandle?: string | null;
  referredUserId: string;
  referredName: string;
  referredPhone?: string | null;
  referredWalletHandle?: string | null;
  status: string;
  referrerReward: number;
  referredReward: number;
  createdAt: string;
  completedAt?: string | null;
}

export interface AdminReferralPage {
  items: AdminReferral[];
  totalCount: number;
  page: number;
  pageSize: number;
  summary: {
    totalReferrals: number;
    pendingReferrals: number;
    completedReferrals: number;
    expiredReferrals: number;
    rewardsCreditedMwk: number;
  };
}

export interface AdminReferralQuery {
  search?: string;
  status?: string;
  fromUtc?: string;
  toUtc?: string;
  page: number;
  pageSize: number;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
}

export interface VehicleCatalogAssetModel {
  name: string;
  displayName: string;
  vehicleType: VehicleRequest['vehicleType'];
  capacity: number;
  bodyStyle?: string | null;
}
export interface VehicleCatalogAssetMake {
  id: string;
  name: string;
  aliases: string[];
  models: VehicleCatalogAssetModel[];
}
export interface VehicleCatalogAssets {
  schemaVersion: 1;
  version: string;
  makes: VehicleCatalogAssetMake[];
}
export interface VehicleCatalogRefresh {
  version: string;
  makeCount: number;
  modelCount: number;
  changed: boolean;
}

export interface ShowcaseMeasurementScope {
  fromUtc?: string;
  toUtc?: string;
  sponsorId?: string;
  audienceId?: string;
  placement?: ShowcasePlacement;
}
export type ShowcasePlacement = 'mobile_home' | 'web_home' | 'mobile_ride';
export interface ShowcaseMetrics {
  impressions: number;
  uniqueViewers: number;
  interactions: number;
  clickedImpressions: number;
  visibleMilliseconds: number;
  actionsOpened: number;
  actionsFailed: number;
  ctrPercent: number;
  lastReceivedAt?: string;
}
export interface ShowcaseMetricsSummary {
  metrics: ShowcaseMetrics;
  cards: Array<{
    cardId: string;
    metrics: ShowcaseMetrics;
  }>;
}
export interface ShowcaseImpressionsPage {
  metrics: ShowcaseMetrics;
  daily: Array<{
    date: string;
    impressions: number;
    interactions: number;
  }>;
  items: Array<{
    exposureId: string;
    revision: string;
    heroText: string;
    sponsorName?: string;
    sponsorCompanyId?: string;
    audienceCompanyIds: string[];
    placement: string;
    occurredAt: string;
    receivedAt: string;
    visibleMilliseconds: number;
    interactions: number;
  }>;
  totalCount: number;
  page: number;
  pageSize: number;
}

// Server load, contract version 2 (ecoridemw/ecoride#760). `normalizeServerLoad`
// in api.ts is the one place that maps the answer. A value that the API does
// not know is `null`, never 0.
export type ServerLoadRange = 'hour' | 'day' | 'week';
export type ServerLoadState = 'measuring' | 'stopped' | 'none';
export type ServerLoadMetric =
  | 'memory'
  | 'swap'
  | 'processor'
  | 'disk'
  | 'connections'
  | 'opening'
  | 'requests'
  | 'slow'
  | 'errors'
  | 'phones';

export type ServerLoadPoint = Record<ServerLoadMetric, number | null> & {
  at: string;
  /** Minutes of this point without a measurement. */
  missingMinutes: number;
  /** Database connections that could not be opened. */
  failed: number | null;
};

export interface ServerLoadLimit {
  worse: 'high' | 'low';
  high: number;
  critical: number;
}

/** Why database connections failed. The first of a list explains most. */
export type ServerLoadCause = 'full' | 'timeout' | 'refused' | 'pool';

export interface ServerLoadOutage {
  at: string;
  minutes: number;
  ongoing: boolean;
  openingSeconds: number | null;
  failed: number | null;
  errors: number | null;
  /** Empty when we do not know the cause, as with version 1 of the contract. */
  causes: ServerLoadCause[];
}

export interface ServerLoadDay {
  at: string;
  outages: number;
  measuredMinutes: number;
  missingMinutes: number;
}

export interface ServerLoad {
  range: ServerLoadRange;
  bucketMinutes: number;
  /** Time of the API. We compare with this, not with the clock of the browser. */
  now: string;
  from: string;
  state: ServerLoadState;
  lastMeasuredAt: string | null;
  staleAfterMinutes: number;
  historyAvailable: boolean;
  sizes: Record<'memory' | 'swap' | 'disk' | 'connections', number | null>;
  usual: Record<'requests' | 'phones', number | null>;
  /** `null`: we do not know the limit, so the figure has no level. */
  limits: Record<ServerLoadMetric, ServerLoadLimit | null>;
  /** The last 5 minutes, the same in all ranges. */
  recent: ServerLoadPoint[];
  points: ServerLoadPoint[];
  outages: ServerLoadOutage[];
  outageCount: number;
  days: ServerLoadDay[];
  /** The causes of the last measured minute. */
  currentCauses: ServerLoadCause[];
}

// Re-Dispatch tier switching (contract: ecoride tasks/ridetier-plan.md)
export type RedispatchSettlement =
  | 'none'
  | 'refund_wallet'
  | 'refund_mobile_money'
  | 'additional_fare';

export interface RedispatchTierOption {
  rideType: string;
  label: string;
  available: boolean;
  unavailableReason: string | null;
  fare: number | null;
  promoKept: boolean;
  promoDiscount: number;
  walletReservedBefore: number;
  walletReservedAfter: number;
  settlement: RedispatchSettlement;
  settlementAmount: number;
}

export interface RedispatchOptionsResponse {
  rideId: string;
  currentType: string;
  currency: string;
  currentFare: number;
  options: RedispatchTierOption[];
}
