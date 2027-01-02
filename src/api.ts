import { cancelledRequest, NEVER_SENT } from './utils/cancelled-request';
import { validEmergencyOrder } from './utils/showcase-emergency';
import { combineCorporateCsv } from './utils/corporate-csv';
import { isVehicleCatalogAssets } from './utils/vehicle-catalog-validation';
import type { CorporateAccountHealthResponse, DeviceIdentity } from './types';
import type { VehicleCatalogAssets, VehicleCatalogRefresh } from './types';
import type { RedispatchOptionsResponse, RedispatchTierOption } from './types';
import type {
  AdminRideRating,
  DriverPerformanceMetric,
  DriverPerformanceRides,
} from './types';
import type { CaseStep } from './utils/linked-cases';
import { parseRiderAcquisitionMetrics } from './utils/rider-acquisition';
import {
  isMissingRestorePreviewEndpoint,
  parseRideRestorePreview,
} from './utils/ride-restore';
import type {
  SpecialRewardRequest,
  ReallocateSpecialRewardRequest,
  RewardReallocationReview,
  UpdateSpecialRewardRequest,
  AddSpecialRewardRidersRequest,
  SpecialRewardCampaign,
  MatchSpecialRewardRidersRequest,
  MatchSpecialRewardRidersResponse,
} from './types';
import type {
  PlatformFundingOptions,
  PlatformFundingRequest,
  PlatformFundingPayment,
} from './types';
import type {
  WalletAudienceFilter,
  WalletAudienceMember,
  WalletAllocation,
  WalletAllocationPreviewRequest,
  WalletAllocationRecipient,
  WalletAllocationOtp,
  AllocationPage,
  WalletAllocationHistoryItem,
} from './types';
import axios, { type InternalAxiosRequestConfig } from 'axios';
import type {
  DriverRevokeAndBlockPreview,
  RevokeAndBlockDriverRequest,
  RevokeAndBlockTermsRequest,
} from './types';
import type {
  AdminPasswordResetRequest,
  AdminLoginChallenge,
  AdminUsersListResponse,
  AdminUserSummary,
  AdminCredentialAction,
  AdminCredentialOtpResponse,
  AdminCredentialActionResponse,
  AuthResponse,
  User,
  Driver,
  DriverPerformance,
  DriverPerformancePeriod,
  DriversListResponse,
  RiderDetails,
  RidersListResponse,
  AdminStats,
  AdminShellSummary,
  AdminPlaceDetail,
  AdminPlaceKind,
  AdminPlacePage,
  AdminPlaceSaveRequest,
  AdminPlaceState,
  AdminReferralPage,
  AdminReferralQuery,
  AdminChartsResponse,
  AdminPulse,
  AdminGrowthFinance,
  VehicleCatalogMake,
  VehicleCatalogModel,
  RegisterDriverRequest,
  UpdateDriverRequest,
  VehicleRequest,
  Vehicle,
  VehicleActivityPage,
  VehicleRegisterItem,
  VehicleActivity,
  ListDriversQuery,
  ListRidersQuery,
  PendingDriversResponse,
  DriverApprovalRequest,
  ForceDriverApprovalResponse,
  RestrictDriverAccessRequest,
  SendDriverUpdateSmsRequest,
  SendDriverUpdateSmsResponse,
  DriverAppEnforcementMode,
  DriverAppVersionPolicy,
  DriverAppVersionPolicyStatus,
  AddServiceStatusUpdateRequest,
  AdminServiceStatusOverview,
  CreateServiceStatusIncidentRequest,
  ServerLoad,
  ServerLoadCause,
  ServerLoadLimit,
  ServerLoadMetric,
  ServerLoadPoint,
  ServerLoadRange,
  ServiceStatusComponent,
  ServiceStatusImpact,
  ServiceStatusIncident,
  ServiceStatusLevel,
  ServiceStatusState,
  ServiceStatusUpdate,
  UpdateServiceStatusComponentsRequest,
  GoogleMapsPlatformLimitsResponse,
  ResendUsage,
  ChangeAdminPasswordRequest,
  UpdateAdminMeRequest,
  AdminProfilePictureUploadResponse,
  EditAdminContactDetailsRequest,
  EditAdminContactDetailsResponse,
  GrantAdminAccessRequest,
  GrantAdminAccessOtpResponse,
  GrantAdminAccessPreviewResponse,
  GrantAdminAccessResponse,
  ListAdminUsersQuery,
  UpdateAdminUserRequest,
  Promotion,
  CreatePromotionRequest,
  UpdatePromotionRequest,
  AdminPromoStats,
  MarketingShowcaseCard,
  ShowcaseMeasurementScope,
  ShowcaseMetricsSummary,
  ShowcaseImpressionsPage,
  SaveMarketingShowcaseRequest,
  MarketingColorOption,
  // Fleet types
  Fleet,
  CreateFleetRequest,
  UpdateFleetRequest,
  FleetDriverSummary,
  FleetVehicle,
  // Vehicle request types
  DriverVehicleRequest,
  VehicleRequestApproval,
  BatchVehicleRequestApprovalRequest,
  CorporateDriverRequest,
  CorporateDriverRequestsListResponse,
  ReviewCorporateDriverRequestPayload,
  // Corporate types
  Company,
  CorporateHubArtworkTextTones,
  CreateCompanyRequest,
  UpdateCompanyRequest,
  CorporateUser,
  CsvImportResult,
  CorporateDashboardStats,
  // Compliance types
  VehicleDocument,
  VehicleDocumentRequest,
  ApproveDocumentRequest,
  DriverComplianceSummary,
  InsuranceCompany,
  ReactivateDriverRequest,
  FinanceSummaryResponse,
  FinanceOverviewResponse,
  PaymentProviderAdmin,
  AdminFinanceLedgerResponse,
  BankDto,
  DriverLedgerDetailResponse,
  AdminDriverDisbursementsResponse,
  DriverDisbursementBatch,
  DriverDisbursementBatchDetail,
  DriverDisbursementDetail,
  DisbursementRunPreview,
  ManualDisbursementImport,
  ManualDisbursementImportListItem,
  DriverFinancialPositionCandidatesResponse,
  DriverMaturityReleasePreview,
  DriverMaturityRelease,
  DriverOwingForgivenessOperation,
  DriverOwingForgivenessPreviewRequest,
  TargetedDisbursementRunResponse,
  PayChanguAccountBalanceHealth,
  AdminTransactionListResponse,
  AdminPayoutGroupResponse,
  CriticalityCaseListResponse,
  CriticalityCase,
  RefundToWalletResult,
  WalletWithdrawal,
  RefundNotificationMethod,
  AdminWalletSearchResponse,
  AdminWalletAudit,
  AdminDriverMapLocationsQuery,
  AdminDriverMapLocationsResponse,
  AdminDriverTrackingSnapshot,
} from './types';
import {
  normalizeSmsProviders,
  type SmsCountryRoute,
  type SmsProviders,
} from './utils/sms-providers';
import { portalScope } from './config/portal-scope';
import {
  UserFacingError,
  getUserFacingError,
  readApiErrorText,
} from './utils/user-facing-error';
import { getAdminRoles, isAdminPortalUser } from './utils/admin-access';
import { createRequestId } from './utils/request-id';
import {
  coordinateAdminCredentials,
  hasSettingsReservation,
  type SettingsReservation,
} from './utils/admin-browser-storage';
import { storagePrefix } from './config/portal-scope';
import {
  parseAdminDriverMapLocationsResponse,
  parseAdminDriverTrackingSnapshot,
} from './utils/admin-driver-tracking';

export { UserFacingError, getUserFacingError };

const ADMIN_TOKEN_STORAGE_KEY = `${storagePrefix}_token`;
const ADMIN_REFRESH_TOKEN_STORAGE_KEY = `${storagePrefix}_refresh_token`;
const ADMIN_EXPIRES_AT_STORAGE_KEY = `${storagePrefix}_expires_at`;
const ADMIN_USER_STORAGE_KEY = `${storagePrefix}_user`;
const ADMIN_LOGIN_SESSION_ID_STORAGE_KEY = `${storagePrefix}_login_session_id`;
const ADMIN_LOGIN_CHANGED_EVENT = 'admin-login-changed';

type AdminLoginRequestScope = {
  adminLoginSessionId: string | null;
  skipAuthRetry?: boolean;
};

type RetryableRequestConfig = InternalAxiosRequestConfig &
  Partial<AdminLoginRequestScope> & {
    _retry?: boolean;
    sentAdminToken?: string;
    observeDispatchedConfirmation?: boolean;
  };

function toApiError(error: unknown, fallbackMessage: string): Error {
  if (axios.isAxiosError(error)) {
    const apiMessage = readApiErrorText(error.response?.data);
    if (apiMessage)
      return new UserFacingError(apiMessage, error.response?.status);
  }

  if (error instanceof Error && error.message.trim()) {
    return error;
  }

  return new UserFacingError(fallbackMessage);
}

function stripTrailingSlash(url: string) {
  return url.endsWith('/') ? url.slice(0, -1) : url;
}

function resolveApiAssetUrl(value: string | null | undefined): string | null {
  if (!value || !value.trim()) return null;

  const trimmed = value.trim();
  if (/^(https?:|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }

  try {
    const base = API_BASE.endsWith('/') ? API_BASE : `${API_BASE}/`;
    return new URL(trimmed, base).toString();
  } catch {
    return trimmed;
  }
}

function resolveApiBase() {
  const configured = import.meta.env.VITE_API_URL;
  // Keep local development same-origin so Vite's /api proxy handles CORS.
  if (!configured)
    return import.meta.env.DEV ? '/api' : 'https://api.ecoridemw.com/api';

  const base = stripTrailingSlash(configured);
  // If a full origin is provided without /api, add it.
  if (/^https?:\/\//i.test(base) && !/\/api$/i.test(base)) {
    return `${base}/api`;
  }
  return base;
}

const API_BASE = resolveApiBase();

let pendingRefresh: {
  refreshToken: string;
  loginSessionId: string | null;
  promise: Promise<AuthResponse>;
} | null = null;

type LoginMetadata = {
  loginSessionId: string;
  bearerId: string | null;
  refreshDigest: string | null;
};

let observedLogin: { accessToken: string; loginSessionId: string } | undefined;

function readBearerClaims(accessToken: string) {
  try {
    const payload = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)) as {
      jti?: string;
      sub?: string;
      nameid?: string;
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'?: string;
    } | null;
  } catch {
    return null;
  }
}

async function refreshDigest(refreshToken: string): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(refreshToken));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

function readStoredAdminSession() {
  const accessToken = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  if (!accessToken || accessToken.startsWith('{')) {
    observedLogin = undefined;
    return null;
  }

  const refreshToken = localStorage.getItem(ADMIN_REFRESH_TOKEN_STORAGE_KEY);
  const expiresAt = localStorage.getItem(ADMIN_EXPIRES_AT_STORAGE_KEY);
  const user = parseStoredAdminUser(localStorage.getItem(ADMIN_USER_STORAGE_KEY));
  const claims = readBearerClaims(accessToken);
  const subject = claims?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] ??
    claims?.nameid ?? claims?.sub;
  let metadata: LoginMetadata | null = null;
  try {
    metadata = JSON.parse(localStorage.getItem(ADMIN_LOGIN_SESSION_ID_STORAGE_KEY) ?? 'null');
  } catch {
    // Older builds have no usable metadata.
  }
  if (localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) !== accessToken) return null;

  const id = claims?.jti;
  if (subject && subject !== user?.id) return null;
  const matchingMetadata = metadata && (
    id ? metadata.bearerId === id :
      observedLogin?.accessToken === accessToken &&
      observedLogin.loginSessionId === metadata.loginSessionId
  ) ? metadata : null;
  const loginSessionId = matchingMetadata?.loginSessionId ??
    (observedLogin?.accessToken === accessToken ? observedLogin.loginSessionId : createRequestId());
  observedLogin = { accessToken, loginSessionId };
  return { accessToken, refreshToken, expiresAt, user, loginSessionId, matchingMetadata };
}

function parseStoredAdminUser(raw: string | null): User | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as User;
    return isAdminPortalUser(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function detectBrowserName(userAgent: string) {
  if (/edg\//i.test(userAgent)) return 'Edge';
  if (/chrome|crios/i.test(userAgent) && !/edg\//i.test(userAgent))
    return 'Chrome';
  if (/firefox|fxios/i.test(userAgent)) return 'Firefox';
  if (/safari/i.test(userAgent) && !/chrome|crios|edg\//i.test(userAgent))
    return 'Safari';
  return 'Browser';
}

function detectOperatingSystem(userAgent: string, platform: string) {
  const macMatch = /Mac OS X ([\d_]+)/i.exec(userAgent);
  if (macMatch) return `macOS ${macMatch[1].replace(/_/g, '.')}`;

  const iosMatch = /(?:iPhone|CPU (?:iPhone )?OS) ([\d_]+)/i.exec(userAgent);
  if (iosMatch) return `iOS ${iosMatch[1].replace(/_/g, '.')}`;

  const androidMatch = /Android ([\d.]+)/i.exec(userAgent);
  if (androidMatch) return `Android ${androidMatch[1]}`;

  if (/Windows NT 10\.0/i.test(userAgent)) return 'Windows 10/11';
  if (/Windows NT 6\.3/i.test(userAgent)) return 'Windows 8.1';
  if (/Windows NT 6\.2/i.test(userAgent)) return 'Windows 8';
  if (/Windows NT 6\.1/i.test(userAgent)) return 'Windows 7';
  if (/Linux/i.test(platform) || /Linux/i.test(userAgent)) return 'Linux';

  return platform || undefined;
}

function getWebDeviceInfo() {
  if (typeof window === 'undefined') return undefined;

  const { navigator } = window;
  const userAgent = navigator.userAgent || '';
  const platform = navigator.platform || 'web';

  return {
    platform: 'web',
    manufacturer: navigator.vendor || undefined,
    model: detectBrowserName(userAgent),
    deviceName: platform || undefined,
    osVersion: detectOperatingSystem(userAgent, platform),
  };
}

function setAuthorizationHeader(config: { headers?: unknown }, token: string) {
  const headers = (config.headers ??= {} as Record<string, string>) as {
    Authorization?: string;
    set?: (name: string, value: string) => void;
  };

  if (typeof headers.set === 'function') {
    headers.set('Authorization', `Bearer ${token}`);
    return;
  }

  headers.Authorization = `Bearer ${token}`;
}

function shouldAttemptRefresh(url?: string) {
  const normalized = (url ?? '').toLowerCase();
  return !(
    normalized.includes('/auth/login') ||
    normalized.includes('/auth/admin/verify-login-otp') ||
    normalized.includes('/auth/admin/resend-login-otp') ||
    normalized.includes('/auth/refresh')
  );
}

function assertAdminUser(user: User) {
  if (!isAdminPortalUser(user)) {
    throw new UserFacingError('Access denied. Admin privileges required.');
  }

  if (!user.adminRole) {
    const primaryAdminRole = getAdminRoles(user)[0];
    if (primaryAdminRole) {
      user = { ...user, adminRole: primaryAdminRole };
    }
  }

  return user;
}

async function notifyAdminSessionExpired(expectedToken: string | null) {
  if (!await clearAdminSessionStorage(expectedToken) || getStoredAdminToken()) return;

  window.dispatchEvent(new Event('admin-auth-expired'));
  // Public reset links hold their one-time token in memory after clearing the fragment.
  if (
    window.location.pathname !== '/login' &&
    window.location.pathname.replace(/\/+$/, '') !== '/login/reset-credentials'
  ) {
    window.location.href = '/login';
  }
}

export function getStoredAdminToken() {
  const raw = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  return raw?.startsWith('{') ? null : raw;
}

export function getStoredAdminRefreshToken() {
  return localStorage.getItem(ADMIN_REFRESH_TOKEN_STORAGE_KEY);
}

export function getStoredAdminExpiresAt() {
  return localStorage.getItem(ADMIN_EXPIRES_AT_STORAGE_KEY);
}

export function getStoredAdminLoginSessionId() {
  return readStoredAdminSession()?.loginSessionId ?? null;
}

export function isStoredAdminLogin(loginSessionId: string | null, adminId: string) {
  const session = readStoredAdminSession();
  return !!session && session.loginSessionId === loginSessionId && session.user?.id === adminId;
}

export function subscribeAdminLoginChanges(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === ADMIN_TOKEN_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(ADMIN_LOGIN_CHANGED_EVENT, listener);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(ADMIN_LOGIN_CHANGED_EVENT, listener);
  };
}

export function getStoredAdminUser() {
  return parseStoredAdminUser(localStorage.getItem(ADMIN_USER_STORAGE_KEY));
}

export function persistAdminUser(user: User, expectedLogin = getStoredAdminLoginSessionId()) {
  const admin = assertAdminUser(user);
  return coordinateAdminCredentials(() => {
    if (!isStoredAdminLogin(expectedLogin, admin.id)) return false;
    localStorage.setItem(ADMIN_USER_STORAGE_KEY, JSON.stringify(admin));
    return true;
  });
}

function writeAdminCredentials(response: AuthResponse, user: User, metadata: LoginMetadata) {
  localStorage.setItem(ADMIN_REFRESH_TOKEN_STORAGE_KEY, response.refreshToken);
  localStorage.setItem(ADMIN_EXPIRES_AT_STORAGE_KEY, response.expiresAt);
  localStorage.setItem(ADMIN_USER_STORAGE_KEY, JSON.stringify(user));
  localStorage.setItem(ADMIN_LOGIN_SESSION_ID_STORAGE_KEY, JSON.stringify(metadata));
  observedLogin = { accessToken: response.accessToken, loginSessionId: metadata.loginSessionId };
  localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, response.accessToken);
}

async function loginMetadata(response: AuthResponse, loginSessionId: string): Promise<LoginMetadata> {
  return {
    loginSessionId,
    bearerId: readBearerClaims(response.accessToken)?.jti ?? null,
    refreshDigest: await refreshDigest(response.refreshToken),
  };
}

export async function persistAdminSession(response: AuthResponse) {
  const user = assertAdminUser(response.user);
  const loginSessionId = createRequestId();
  const metadata = {
    loginSessionId,
    bearerId: readBearerClaims(response.accessToken)?.jti ?? null,
    refreshDigest: null,
  };
  // Publish as soon as the credential transaction runs. The digest must
  // never delay an older login's publication until after a newer login.
  await coordinateAdminCredentials(() => writeAdminCredentials(response, user, metadata));
  window.dispatchEvent(new Event(ADMIN_LOGIN_CHANGED_EVENT));

  const digest = await refreshDigest(response.refreshToken).catch(() => null);
  if (digest) {
    await coordinateAdminCredentials(() => {
      const current = readStoredAdminSession();
      if (
        current?.loginSessionId === loginSessionId &&
        current.accessToken === response.accessToken &&
        current.refreshToken === response.refreshToken
      ) {
        localStorage.setItem(ADMIN_LOGIN_SESSION_ID_STORAGE_KEY, JSON.stringify({
          ...metadata,
          refreshDigest: digest,
        }));
      }
    }).catch(() => undefined);
  }
  return loginSessionId;
}

function removeAdminCredentials() {
  localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  localStorage.removeItem(ADMIN_REFRESH_TOKEN_STORAGE_KEY);
  localStorage.removeItem(ADMIN_EXPIRES_AT_STORAGE_KEY);
  localStorage.removeItem(ADMIN_USER_STORAGE_KEY);
  localStorage.removeItem(ADMIN_LOGIN_SESSION_ID_STORAGE_KEY);
  observedLogin = undefined;
}

export async function clearAdminSessionStorage(expectedToken = getStoredAdminToken()) {
  // Capture the physical key value as well so a legacy write cannot be
  // mistaken for an empty session when clearing old preview credentials.
  const raw = localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  const cleared = await coordinateAdminCredentials(() => {
    if (getStoredAdminToken() !== expectedToken || localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) !== raw) {
      return false;
    }
    removeAdminCredentials();
    return true;
  });
  if (cleared) window.dispatchEvent(new Event(ADMIN_LOGIN_CHANGED_EVENT));
  return cleared;
}

export async function refreshAdminSession(
  refreshToken: string,
  loginSessionId = getStoredAdminLoginSessionId(),
  requireBoundRefresh = false,
): Promise<AuthResponse> {
  const started = readStoredAdminSession();
  const currentRefresh = () => {
    const current = readStoredAdminSession();
    return !!current && current.accessToken === started?.accessToken &&
      current.loginSessionId === loginSessionId && current.refreshToken === refreshToken;
  };
  try {
    if (!started || !currentRefresh()) throw new axios.CanceledError();
    if (requireBoundRefresh && (
      !started.matchingMetadata?.refreshDigest ||
      await refreshDigest(refreshToken) !== started.matchingMetadata.refreshDigest ||
      !currentRefresh()
    )) {
      throw new axios.CanceledError();
    }

    const { data } = await axios.post<AuthResponse>(
      `${API_BASE}/auth/refresh`,
      { refreshToken },
      { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } },
    );
    const user = assertAdminUser(data.user);
    const metadata = await loginMetadata(data, started.loginSessionId);
    await coordinateAdminCredentials(() => {
      if (user.id !== started.user?.id || !currentRefresh()) throw new axios.CanceledError();
      writeAdminCredentials(data, user, metadata);
    });
    window.dispatchEvent(new Event(ADMIN_LOGIN_CHANGED_EVENT));
    return data;
  } catch (error) {
    if (axios.isAxiosError(error) && (error.response?.status === 401 || error.response?.status === 403)) {
      const cleared = await coordinateAdminCredentials(() => {
        if (!currentRefresh()) return false;
        removeAdminCredentials();
        return true;
      });
      if (cleared) window.dispatchEvent(new Event(ADMIN_LOGIN_CHANGED_EVENT));
      else throw new axios.CanceledError();
    }
    throw toApiError(error, 'Unable to refresh your session. Please try again.');
  }
}

/** Shares credential refresh between HTTP requests and real-time reconnects. */
export async function getValidAdminAccessToken(
  forceRefresh = false,
  expectedLoginSessionId?: string | null,
): Promise<string> {
  const session = readStoredAdminSession();
  if (expectedLoginSessionId !== undefined && session?.loginSessionId !== expectedLoginSessionId) {
    throw new axios.CanceledError();
  }
  if (!session?.refreshToken) throw new UserFacingError('Your session expired. Please sign in again.');
  const { accessToken, refreshToken, loginSessionId } = session;
  const expiresAt = Date.parse(session.expiresAt ?? '');
  if (!forceRefresh && Number.isFinite(expiresAt) && expiresAt > Date.now() + 60_000) {
    return accessToken;
  }
  // Do not join a generic refresh for a scoped request until the split keys
  // have been verified to belong to the same credential publication.
  if (expectedLoginSessionId !== undefined && (
    !session.matchingMetadata?.refreshDigest ||
    await refreshDigest(refreshToken) !== session.matchingMetadata.refreshDigest ||
    getStoredAdminToken() !== accessToken ||
    getStoredAdminRefreshToken() !== refreshToken
  )) {
    throw new axios.CanceledError();
  }
  if (
    pendingRefresh?.refreshToken !== refreshToken ||
    pendingRefresh.loginSessionId !== loginSessionId
  ) {
    const promise = refreshAdminSession(refreshToken, loginSessionId, expectedLoginSessionId !== undefined)
      .finally(() => {
        if (pendingRefresh?.promise === promise) pendingRefresh = null;
      });
    pendingRefresh = { refreshToken, loginSessionId, promise };
  }
  try {
    await pendingRefresh.promise;
    const refreshed = readStoredAdminSession();
    if (refreshed?.loginSessionId !== loginSessionId) throw new axios.CanceledError();
    return refreshed.accessToken;
  } catch (error) {
    if (!getStoredAdminToken() && !axios.isCancel(error)) {
      await notifyAdminSessionExpired(null);
      throw new UserFacingError('Your session expired. Please sign in again.');
    }
    throw error;
  }
}

// Create axios instance
const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

function tryGetFilenameFromContentDisposition(value: unknown): string | null {
  if (!value || typeof value !== 'string') return null;

  // Examples:
  // content-disposition: attachment; filename="growth-finance-30d-20251231.pdf"
  // content-disposition: attachment; filename=growth-finance-30d-20251231.pdf
  const match =
    /filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i.exec(
      value,
    );
  const candidate = decodeURIComponent(
    match?.[1] || match?.[2] || match?.[3] || '',
  ).trim();
  if (!candidate) return null;
  return candidate;
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

function isExpiredLoginRequest(
  config: RetryableRequestConfig,
  session = readStoredAdminSession(),
) {
  return config.adminLoginSessionId !== undefined &&
    (config.signal?.aborted || !session || config.adminLoginSessionId !== session.loginSessionId);
}

// Add auth token to requests
api.interceptors.request.use((config: RetryableRequestConfig) => {
  const session = readStoredAdminSession();
  if (isExpiredLoginRequest(config, session)) {
    if (config.skipAuthRetry) {
      throw new ConfirmSystemChangesAuthError();
    }
    throw cancelledRequest(NEVER_SENT);
  }
  if (session) {
    setAuthorizationHeader(config, session.accessToken);
    config.sentAdminToken = session.accessToken;
  }
  return config;
});

// Handle 401 responses
api.interceptors.response.use(
  (response) => {
    const config = response.config as RetryableRequestConfig;
    if (!config.observeDispatchedConfirmation && isExpiredLoginRequest(config)) {
      throw new axios.CanceledError();
    }
    return response;
  },
  async (error) => {
    if (!axios.isAxiosError(error)) {
      return Promise.reject(error);
    }

    const originalRequest = error.config as RetryableRequestConfig | undefined;
    if (originalRequest?.skipAuthRetry) return Promise.reject(error);
    if (originalRequest && isExpiredLoginRequest(originalRequest)) {
      // The next person sees nothing of the answer. Its status alone tells a payment whether it was refused.
      return Promise.reject(cancelledRequest(error));
    }

    const storedToken = getStoredAdminToken();
    if (error.response?.status === 401 && originalRequest?.sentAdminToken !== storedToken) {
      return Promise.reject(cancelledRequest(401));
    }
    const hasRefreshToken = !!getStoredAdminRefreshToken();

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      hasRefreshToken &&
      shouldAttemptRefresh(originalRequest.url)
    ) {
      originalRequest._retry = true;

      try {
        const accessToken = await getValidAdminAccessToken(
          true,
          originalRequest.adminLoginSessionId,
        );
        setAuthorizationHeader(originalRequest, accessToken);
        return api(originalRequest);
      } catch (refreshError) {
        if (!getStoredAdminToken() && !axios.isCancel(refreshError)) {
          await notifyAdminSessionExpired(null);
        }
        // Our server refused the old token, and there is no new one. So the request did nothing.
        return Promise.reject(
          refreshError instanceof Error
            ? Object.assign(refreshError, { status: NEVER_SENT })
            : refreshError,
        );
      }
    }

    if (error.response?.status === 401 && storedToken) {
      await notifyAdminSessionExpired(storedToken);
    }

    return Promise.reject(error);
  },
);

// =====================================================
// Auth API
// =====================================================

export async function login(
  email: string,
  password: string,
): Promise<AuthResponse> {
  try {
    const response = await api.post<AuthResponse>('/auth/login', {
      email,
      password,
      appSource: 'admin',
      portalScope,
      deviceInfo: getWebDeviceInfo(),
    });

    assertAdminUser(response.data.user);

    return response.data;
  } catch (error) {
    throw toApiError(error, 'Login failed. Please check your credentials.');
  }
}

export async function verifyAdminLoginOtp(
  challengeToken: string,
  otpCode: string,
): Promise<AuthResponse> {
  try {
    const response = await api.post<AuthResponse>(
      '/auth/admin/verify-login-otp',
      {
        challengeToken,
        otpCode,
        deviceInfo: getWebDeviceInfo(),
      },
    );

    assertAdminUser(response.data.user);

    return response.data;
  } catch (error) {
    throw toApiError(error, 'OTP verification failed. Please try again.');
  }
}

export async function resendAdminLoginOtp(
  challengeToken: string,
): Promise<AdminLoginChallenge> {
  try {
    const response = await api.post<AdminLoginChallenge>(
      '/auth/admin/resend-login-otp',
      {
        challengeToken,
      },
    );
    return response.data;
  } catch (error) {
    throw toApiError(error, 'Unable to resend the OTP right now.');
  }
}

export async function requestAdminPasswordResetOtp(
  email: string,
): Promise<void> {
  try {
    await api.post('/auth/request-otp', {
      email,
      purpose: 'password_reset',
      appSource: 'admin',
    });
  } catch (error) {
    throw toApiError(error, 'Unable to send a password reset OTP right now.');
  }
}

export async function resetAdminPassword(
  data: AdminPasswordResetRequest,
): Promise<void> {
  try {
    await api.post<AuthResponse>('/auth/password-reset', {
      email: data.email,
      otpCode: data.otpCode,
      newPassword: data.newPassword,
      appSource: 'admin',
    });
  } catch (error) {
    throw toApiError(error, 'Unable to reset the password right now.');
  }
}

// =====================================================
// Admin API
// =====================================================

export async function getAdminMe(): Promise<User> {
  const response = await api.get<User>('/admin/me');
  return response.data;
}

export async function updateAdminMe(data: UpdateAdminMeRequest): Promise<User> {
  const response = await api.put<User>('/admin/me', data);
  return response.data;
}

export async function uploadAdminMyProfilePicture(
  file: File,
): Promise<AdminProfilePictureUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<AdminProfilePictureUploadResponse>(
    '/admin/me/profile-picture',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    },
  );

  return response.data;
}

export async function uploadAdminProfilePicture(
  userId: string,
  file: File,
): Promise<AdminProfilePictureUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<AdminProfilePictureUploadResponse>(
    `/admin/admins/${encodeURIComponent(userId)}/profile-picture`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    },
  );

  return response.data;
}

export async function editAdminContactDetails(
  data: EditAdminContactDetailsRequest,
): Promise<EditAdminContactDetailsResponse> {
  const response = await api.post<EditAdminContactDetailsResponse>(
    '/auth/edit-details',
    data,
  );
  return response.data;
}

export async function changeAdminPassword(
  data: ChangeAdminPasswordRequest,
): Promise<void> {
  await api.post('/admin/me/change-password', data);
}

export async function grantAdminAccess(
  data: GrantAdminAccessRequest,
): Promise<GrantAdminAccessResponse> {
  const response = await api.post<GrantAdminAccessResponse>(
    '/admin/grant-access',
    data,
  );
  return response.data;
}

export async function requestGrantAdminOtp(
  data: GrantAdminAccessRequest,
): Promise<GrantAdminAccessOtpResponse> {
  const response = await api.post<GrantAdminAccessOtpResponse>(
    '/admin/grant-access/otp',
    data,
  );
  return response.data;
}

export async function previewGrantAdminAccess(
  data: GrantAdminAccessRequest,
): Promise<GrantAdminAccessPreviewResponse> {
  const response = await api.post<GrantAdminAccessPreviewResponse>(
    '/admin/grant-access/preview',
    data,
  );
  return response.data;
}

export async function getAdminUsers(
  query: ListAdminUsersQuery = {},
): Promise<AdminUsersListResponse> {
  const params = new URLSearchParams();
  if (query.page) params.append('page', query.page.toString());
  if (query.pageSize) params.append('pageSize', query.pageSize.toString());
  if (query.search) params.append('search', query.search);
  if (query.adminRole) params.append('adminRole', query.adminRole);
  if (query.sortBy) params.append('sortBy', query.sortBy);
  if (query.sortOrder) params.append('sortOrder', query.sortOrder);

  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await api.get<AdminUsersListResponse>(
    `/admin/users${suffix}`,
  );
  return response.data;
}

export async function updateAdminUser(
  id: string,
  data: UpdateAdminUserRequest,
): Promise<AdminUsersListResponse['users'][number]> {
  const response = await api.patch<AdminUsersListResponse['users'][number]>(
    `/admin/users/${id}`,
    data,
  );
  return response.data;
}

export async function requestAdminCredentialOtp(
  id: string,
  action: AdminCredentialAction,
): Promise<AdminCredentialOtpResponse> {
  const response = await api.post<AdminCredentialOtpResponse>(
    `/admin/users/${id}/credentials/otp`,
    { action },
  );
  return response.data;
}

export async function manageAdminCredentials(
  id: string,
  action: AdminCredentialAction,
  challengeId: string,
  otpCode: string,
  newPassword?: string,
): Promise<AdminCredentialActionResponse> {
  const response = await api.post<AdminCredentialActionResponse>(
    `/admin/users/${id}/credentials/${action}`,
    { challengeId, otpCode, newPassword },
  );
  return response.data;
}

export async function redeemAdminCredentialReset(
  resetId: string,
  token: string,
  newPassword: string,
): Promise<void> {
  await api.post('/auth/admin-credential-reset', {
    resetId,
    token,
    newPassword,
  });
}

export async function getStats(): Promise<AdminStats> {
  const response = await api.get<AdminStats>('/admin/stats');
  return response.data;
}

export async function getAdminShellSummary(): Promise<AdminShellSummary> {
  const response = await api.get<AdminShellSummary>('/admin/shell-summary');
  return response.data;
}

export type AdminCountResponse = {
  count: number;
  updatedAt: string;
};

export async function getPendingApprovalCount(): Promise<AdminCountResponse> {
  const response = await api.get<AdminCountResponse>(
    '/admin/counts/pending-approvals',
  );
  return response.data;
}

export async function getPendingDocumentsCount(): Promise<AdminCountResponse> {
  const response = await api.get<AdminCountResponse>(
    '/admin/counts/pending-documents',
  );
  return response.data;
}

export async function getPendingCorporateRequestsCount(): Promise<AdminCountResponse> {
  const response = await api.get<AdminCountResponse>(
    '/admin/counts/pending-corporate-requests',
  );
  return response.data;
}

export async function getPendingVehicleRequestsCount(): Promise<AdminCountResponse> {
  const response = await api.get<AdminCountResponse>(
    '/admin/counts/pending-vehicle-requests',
  );
  return response.data;
}

export async function getCharts(
  query:
    | number
    | {
        fromUtc?: string;
        toUtc?: string;
        unboundedFrom?: boolean;
        scope?: 'all' | 'normal' | 'corporate';
        includeHourly?: boolean;
      } = 14,
  signal?: AbortSignal,
): Promise<AdminChartsResponse> {
  const params = typeof query === 'number' ? { days: query } : query;
  const response = await api.get<AdminChartsResponse>('/admin/stats/charts', {
    params,
    signal,
  });
  if (
    typeof query !== 'number' &&
    response.data.timezone !== 'Africa/Blantyre'
  ) {
    throw new UserFacingError(
      'Dashboard period reporting is temporarily unavailable.',
    );
  }
  if (
    typeof query !== 'number' &&
    query.includeHourly &&
    (!Array.isArray(response.data.ridesPerHour) ||
      !Array.isArray(response.data.earningsPerHour) ||
      !Array.isArray(response.data.userSignupsPerHour) ||
      !Array.isArray(response.data.driverRegistrationsPerHour) ||
      !Array.isArray(response.data.driverApprovalsPerHour))
  ) {
    throw new UserFacingError(
      'Dashboard hourly reporting is temporarily unavailable.',
    );
  }
  return response.data;
}

export async function getPulse(): Promise<AdminPulse> {
  const response = await api.get<AdminPulse>('/admin/stats/pulse');
  return response.data;
}

export async function getGrowthFinance(days = 30): Promise<AdminGrowthFinance> {
  const response = await api.get<AdminGrowthFinance>(
    `/admin/stats/growth?days=${days}`,
  );
  return response.data;
}

// =====================================================
// Finance API (AdminTier)
// =====================================================

export async function getFinanceOverview(params?: {
  fromUtc?: string;
  toUtc?: string;
  unboundedFrom?: boolean;
}): Promise<FinanceOverviewResponse> {
  const query = new URLSearchParams();
  if (params?.unboundedFrom) query.set('unboundedFrom', 'true');
  if (params?.fromUtc) query.set('fromUtc', params.fromUtc);
  if (params?.toUtc) query.set('toUtc', params.toUtc);

  const suffix = query.toString() ? `?${query.toString()}` : '';
  const response = await api.get<FinanceOverviewResponse>(
    `/admin/finances/overview${suffix}`,
  );
  return response.data;
}

export async function getFinanceSummary(params?: {
  fromUtc?: string;
  toUtc?: string;
}): Promise<FinanceSummaryResponse> {
  const query = new URLSearchParams();
  if (params?.fromUtc) query.set('fromUtc', params.fromUtc);
  if (params?.toUtc) query.set('toUtc', params.toUtc);

  const suffix = query.toString() ? `?${query.toString()}` : '';
  const response = await api.get<FinanceSummaryResponse>(
    `/admin/finances/summary${suffix}`,
  );
  return response.data;
}

export async function setPaymentProviderActive(
  code: string,
  isActive: boolean,
): Promise<PaymentProviderAdmin> {
  const response = await api.patch<PaymentProviderAdmin>(
    `/admin/finances/payment-providers/${encodeURIComponent(code)}/active`,
    { isActive },
  );
  return response.data;
}

/** Which provider sends our sign-up codes to which country. */
export async function getSmsProviders(
  signal?: AbortSignal,
): Promise<SmsProviders> {
  const response = await api.get<unknown>(
    '/admin/system-configurations/sms-providers',
    { signal },
  );
  return normalizeSmsProviders(response.data);
}

/** Super administrators only. 409 when somebody else saved this country first. */
export async function saveSmsCountryRoute(
  code: string,
  route: SmsCountryRoute,
): Promise<SmsProviders> {
  const response = await api.put<unknown>(
    `/admin/system-configurations/sms-providers/countries/${encodeURIComponent(code)}`,
    route,
  );
  return normalizeSmsProviders(response.data);
}

export async function getPaymentProviders(): Promise<PaymentProviderAdmin[]> {
  const response = await api.get<PaymentProviderAdmin[]>(
    '/admin/finances/payment-providers',
  );
  return response.data;
}

export async function getAdminFinanceLedger(params: {
  category: 'rides' | 'riders' | 'drivers';
  filter?: string;
  fromUtc?: string;
  toUtc?: string;
  unboundedFrom?: boolean;
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
}): Promise<AdminFinanceLedgerResponse> {
  const query = new URLSearchParams();
  if (params.unboundedFrom) query.set('unboundedFrom', 'true');
  query.set('category', params.category);
  if (params.filter) query.set('filter', params.filter);
  if (params.fromUtc) query.set('fromUtc', params.fromUtc);
  if (params.toUtc) query.set('toUtc', params.toUtc);
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));

  if (params.search) query.set('search', params.search);
  if (params.sortBy) query.set('sortBy', params.sortBy);
  if (params.sortOrder) query.set('sortOrder', params.sortOrder);

  const response = await api.get<AdminFinanceLedgerResponse>(
    `/admin/finances/ledger?${query.toString()}`,
  );
  return response.data;
}

export async function getAdminTransactions(
  params?: {
    rideId?: string;
    paymentId?: string;
    fromUtc?: string;
    toUtc?: string;
    inherentValue?: string;
    intent?: string;
    status?: string;
    page?: number;
    pageSize?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
  },
  signal?: AbortSignal,
): Promise<AdminTransactionListResponse> {
  const response = await api.get<AdminTransactionListResponse>(
    '/admin/finances/transactions',
    { params, signal },
  );
  return response.data;
}

export async function getAdminPayoutGroup(
  kind: string,
  id: string,
  page: number,
  signal?: AbortSignal,
): Promise<AdminPayoutGroupResponse> {
  return (
    await api.get<AdminPayoutGroupResponse>(
      `/admin/finances/transactions/payout-batches/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`,
      {
        params: { page, pageSize: 50 },
        signal,
      },
    )
  ).data;
}

export async function detectCriticalityCases(): Promise<{
  created: number;
}> {
  const response = await api.post<{ created: number }>(
    '/admin/criticality/detect',
  );
  return response.data;
}

export async function getCriticalityCases(
  params?: {
    rideId?: string;
    paymentId?: string;
    status?: string;
    category?: string;
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal,
): Promise<CriticalityCaseListResponse> {
  const response = await api.get<CriticalityCaseListResponse>(
    '/admin/criticality/cases',
    { params, signal },
  );
  return response.data;
}

export async function getCriticalityCase(id: string): Promise<CriticalityCase> {
  const readAt = Date.now();
  const response = await api.get<CriticalityCase>(
    `/admin/criticality/cases/${encodeURIComponent(id)}`,
  );
  return { ...response.data, readAt };
}

export async function claimCriticalityCase(
  id: string,
): Promise<CriticalityCase> {
  const response = await api.post<CriticalityCase>(
    `/admin/criticality/cases/${encodeURIComponent(id)}/claim`,
  );
  return response.data;
}

export async function transitionCriticalityCase(
  id: string,
  status: string,
  note?: string,
  resolutionCode?: string,
  playbookRevision?: number,
  followUpAt?: string,
): Promise<CriticalityCase> {
  const response = await api.post<CriticalityCase>(
    `/admin/criticality/cases/${encodeURIComponent(id)}/transition`,
    {
      status,
      note,
      resolutionCode,
      playbookRevision,
      followUpAt,
    },
  );
  return response.data;
}

/** A payment goes out with its key, and only under the sign-in that started it. */
export const paymentConfig = (
  requestId: string,
  adminLoginSessionId?: string | null,
) => ({ headers: { 'Idempotency-Key': requestId }, adminLoginSessionId });

export async function refundCriticalityCaseToWallet(
  id: string,
  amount?: number,
  note?: string,
  notificationMethod: RefundNotificationMethod = 'sms',
  reasonCode = 'service_not_honoured',
  requestId = createRequestId(),
  adminLoginSessionId?: string | null,
  step?: CaseStep,
): Promise<RefundToWalletResult> {
  const response = await api.post<RefundToWalletResult>(
    `/admin/criticality/cases/${encodeURIComponent(id)}/actions/refund-to-wallet`,
    {
      amount,
      reasonCode,
      note,
      notificationMethod,
      ...step,
    },
    paymentConfig(requestId, adminLoginSessionId),
  );
  return response.data;
}

export async function refundCriticalityCaseToSource(
  id: string,
  amount?: number,
  note?: string,
  notificationMethod: RefundNotificationMethod = 'sms',
  reasonCode = 'service_not_honoured',
  requestId = createRequestId(),
  adminLoginSessionId?: string | null,
  step?: CaseStep,
): Promise<RefundToWalletResult> {
  const response = await api.post<RefundToWalletResult>(
    `/admin/criticality/cases/${encodeURIComponent(id)}/actions/refund-to-source`,
    {
      amount,
      reasonCode,
      note,
      notificationMethod,
      ...step,
    },
    paymentConfig(requestId, adminLoginSessionId),
  );
  return response.data;
}

export type CasePlaybookStepStatus =
  'verified' | 'recorded' | 'skipped' | 'pending' | 'blocked';

export interface CasePlaybookStep {
  key: string;
  label: string;
  kind: 'automatic' | 'manual' | 'authorized_action';
  verified: boolean;
  outcome: string | null;
  note: string | null;
  actorId: string | null;
  recordedAt: string | null;
  evidence: string | null;
  order: number;
  status: CasePlaybookStepStatus;
  skippable: boolean;
  allowedOutcomes: string[] | null;
  actorName: string | null;
}

export interface CasePlaybook {
  supported: boolean;
  templateVersion: string | null;
  revision: number | null;
  closed: boolean;
  steps: CasePlaybookStep[];
  /** First step that still needs attention; null when every step is done. */
  currentStepKey: string | null;
}

export async function getCasePlaybook(
  id: string,
  signal?: AbortSignal,
): Promise<CasePlaybook> {
  return (
    await api.get<CasePlaybook>(
      `/admin/criticality/cases/${encodeURIComponent(id)}/playbook`,
      { signal },
    )
  ).data;
}
export async function startCasePlaybook(id: string): Promise<CasePlaybook> {
  return (
    await api.post<CasePlaybook>(
      `/admin/criticality/cases/${encodeURIComponent(id)}/playbook/start`,
    )
  ).data;
}
export async function updateCasePlaybook(
  id: string,
  request: {
    revision: number;
    stepKey: string;
    outcome: string;
    note: string;
    followUpAt?: string;
    evidenceId?: string;
    /** Required to change a step already recorded in this review cycle. */
    replace?: boolean;
  },
  requestId: string,
): Promise<CasePlaybook> {
  return (
    await api.post<CasePlaybook>(
      `/admin/criticality/cases/${encodeURIComponent(id)}/playbook/progress`,
      request,
      { headers: { 'Idempotency-Key': requestId } },
    )
  ).data;
}

export async function withdrawCriticalityWallet(
  id: string,
  grossAmount: number,
  providerCode: string,
  requestId: string,
  adminLoginSessionId?: string | null,
): Promise<WalletWithdrawal> {
  const response = await api.post<WalletWithdrawal>(
    `/admin/criticality/cases/${encodeURIComponent(id)}/actions/wallet-withdrawal`,
    { grossAmount, providerCode },
    paymentConfig(requestId, adminLoginSessionId),
  );
  return response.data;
}

export async function getDriverLedgerDetail(params: {
  driverId: string;
  fromUtc?: string;
  toUtc?: string;
  unboundedFrom?: boolean;
}): Promise<DriverLedgerDetailResponse> {
  const query = new URLSearchParams();
  if (params.unboundedFrom) query.set('unboundedFrom', 'true');
  if (params.fromUtc) query.set('fromUtc', params.fromUtc);
  if (params.toUtc) query.set('toUtc', params.toUtc);
  const response = await api.get<DriverLedgerDetailResponse>(
    `/admin/finances/drivers/${encodeURIComponent(params.driverId)}/ledger-detail?${query.toString()}`,
  );
  return {
    ...response.data,
    rides: response.data.rides.map((ride) => ({
      ...ride,
      routeSnapshotUrl: resolveApiAssetUrl(ride.routeSnapshotUrl) ?? undefined,
    })),
  };
}

export async function getDriverDisbursements(
  params?: {
    fromUtc?: string;
    toUtc?: string;
    dateBasis?: 'created' | 'disbursed';
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    status?: string;
    methodType?: string;
    providerCode?: string;
    source?: string;
    kind?: 'driver_payout' | 'ride_refund';
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal,
): Promise<AdminDriverDisbursementsResponse> {
  const response = await api.get<AdminDriverDisbursementsResponse>(
    '/admin/finances/disbursements',
    {
      params,
      signal,
    },
  );
  return response.data;
}

export async function getDriverDisbursementBatches(): Promise<
  DriverDisbursementBatch[]
> {
  const response = await api.get<DriverDisbursementBatch[]>(
    '/admin/finances/disbursement-batches',
  );
  return response.data;
}

export async function getDriverDisbursementBatch(
  id: string,
): Promise<DriverDisbursementBatchDetail> {
  const response = await api.get<DriverDisbursementBatchDetail>(
    `/admin/finances/disbursement-batches/${encodeURIComponent(id)}`,
  );
  return response.data;
}

export async function getDriverDisbursement(
  id: string,
  signal?: AbortSignal,
): Promise<DriverDisbursementDetail> {
  const response = await api.get<DriverDisbursementDetail>(
    `/admin/finances/disbursements/${encodeURIComponent(id)}`,
    { signal },
  );
  return response.data;
}

export type PayoutAccountTarget = {
  kind: 'driver' | 'disbursement';
  id: string;
};

export async function revealPayoutAccount(
  target: PayoutAccountTarget,
): Promise<string> {
  const id = encodeURIComponent(target.id);
  const path =
    target.kind === 'driver'
      ? `drivers/${id}/payout-account`
      : `disbursements/${id}/account`;
  const response = await api.get<{
    unmaskedAccountNumber: string;
  }>(`/admin/finances/${path}`);
  const number = response.data.unmaskedAccountNumber;
  if (typeof number !== 'string' || !number.trim()) {
    throw new UserFacingError('The payout account number is unavailable.');
  }
  return number;
}

export async function reconcileDriverDisbursement(
  id: string,
): Promise<DriverDisbursementDetail> {
  const response = await api.post<DriverDisbursementDetail>(
    `/admin/finances/disbursements/${encodeURIComponent(id)}/reconcile`,
  );
  return response.data;
}

export async function restartDriverDisbursementRetryCycle(
  id: string,
  reason: string,
): Promise<{ id: string; status: string; nextAutomaticRetryAt: string }> {
  const response = await api.post<{ id: string; status: string; nextAutomaticRetryAt: string }>(
    `/admin/finances/disbursements/${encodeURIComponent(id)}/restart-retry-cycle`,
    { reason },
  );
  return response.data;
}

export async function retryDriverDisbursement(
  id: string,
): Promise<DriverDisbursementDetail> {
  const response = await api.post<DriverDisbursementDetail>(
    `/admin/finances/disbursements/${encodeURIComponent(id)}/retry`,
  );
  return response.data;
}

export async function releaseHeldDriverDisbursement(
  id: string,
  reason: string,
  confirmedNoTransfer: boolean,
  confirmedProviderFailed?: boolean,
): Promise<{ id: string; status: string }> {
  const response = await api.post<{ id: string; status: string }>(
    `/admin/finances/disbursements/${encodeURIComponent(id)}/release-hold`,
    {
      reason,
      confirmedNoTransfer,
      ...(confirmedProviderFailed ? { confirmedProviderFailed } : {}),
    },
  );
  return response.data;
}

export async function resolveDriverDisbursementReview(
  id: string,
  status: 'succeeded' | 'failed',
  reason: string,
  providerReference?: string,
): Promise<DriverDisbursementDetail> {
  const response = await api.post<DriverDisbursementDetail>(
    `/admin/finances/disbursements/${encodeURIComponent(id)}/resolve-review`,
    { status, reason, providerReference },
  );
  return response.data;
}

export type ManualPayoutReconciliationEvidence = {
  reason: string;
  providerReference: string;
  paymentMethod: string;
};

export async function requestManualPayoutReconciliationOtp(
  id: string,
  evidence: ManualPayoutReconciliationEvidence,
): Promise<WalletAllocationOtp> {
  const response = await api.post<WalletAllocationOtp>(
    `/admin/finances/disbursements/${encodeURIComponent(id)}/manual-reconciliation/otp`,
    evidence,
  );
  return response.data;
}

export async function confirmManualPayoutReconciliation(
  id: string,
  evidence: ManualPayoutReconciliationEvidence & {
    otpId: string;
    otpCode: string;
  },
): Promise<{ id: string; status: string }> {
  const response = await api.post<{ id: string; status: string }>(
    `/admin/finances/disbursements/${encodeURIComponent(id)}/manual-reconciliation`,
    evidence,
  );
  return response.data;
}

/**
 * Reverses a successful payout as a clawback: the driver owes the amount.
 * Optionally links the reversal to the driver's fare dispute case.
 */
export async function reverseDriverDisbursement(
  id: string,
  reason: string,
  criticalityCaseId?: string,
): Promise<void> {
  await api.post(
    `/admin/finances/disbursements/${encodeURIComponent(id)}/reverse`,
    criticalityCaseId ? { reason, criticalityCaseId } : { reason },
  );
}

export type FareDisputeSummary = {
  open: number;
  awaitingProvider: number;
  openedLast30Days: number;
  resolvedLast30Days: number;
  averageHoursToResolve: number | null;
  openReportedAmount: number;
  refundedToRidersAmount: number;
  clawedBackFromDriversAmount: number;
  currency: string;
};

export async function getFareDisputeSummary(
  signal?: AbortSignal,
): Promise<FareDisputeSummary> {
  const response = await api.get<FareDisputeSummary>(
    '/admin/criticality/fare-disputes/summary',
    { signal },
  );
  return response.data;
}

export type FareDisputeDriverPayout = {
  id: string;
  amountMwk: number;
  currency: string;
  status: string;
  methodType?: string | null;
  accountLastFour?: string | null;
  succeededAt?: string | null;
  reversed: boolean;
};

/** Recent payouts of a fare dispute's driver, for a linked clawback. */
export async function getFareDisputeDriverPayouts(
  caseId: string,
  signal?: AbortSignal,
): Promise<FareDisputeDriverPayout[]> {
  const response = await api.get<FareDisputeDriverPayout[]>(
    `/admin/criticality/cases/${encodeURIComponent(caseId)}/driver-payouts`,
    { signal },
  );
  return response.data;
}

export async function previewDriverDisbursementRun(): Promise<DisbursementRunPreview> {
  const response = await api.post<DisbursementRunPreview>(
    '/admin/finances/disbursement-runs/preview',
  );
  return response.data;
}

export async function executeDriverDisbursementRun(): Promise<{
  id: string;
  scheduleKey: string;
  status: string;
  eligibleDriverCount: number;
}> {
  const response = await api.post('/admin/finances/disbursement-runs/execute');
  return response.data;
}

export async function previewDriverMaturityRelease(
  driverId: string,
  signal?: AbortSignal,
): Promise<DriverMaturityReleasePreview> {
  const response = await api.get<DriverMaturityReleasePreview>(
    `/admin/finances/drivers/${encodeURIComponent(driverId)}/maturity-release/preview`,
    { signal },
  );
  return response.data;
}

export async function confirmDriverMaturityRelease(
  driverId: string,
  request: { amountMwk: number; reason: string; requestId: string },
): Promise<DriverMaturityRelease> {
  const response = await api.post<DriverMaturityRelease>(
    `/admin/finances/drivers/${encodeURIComponent(driverId)}/maturity-release`,
    request,
  );
  return response.data;
}

export async function getDriverFinancialPositions(params?: {
  position?: 'owed' | 'owing' | 'all';
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<DriverFinancialPositionCandidatesResponse> {
  const response = await api.get<DriverFinancialPositionCandidatesResponse>(
    '/admin/finances/drivers/financial-positions',
    { params },
  );
  return response.data;
}

export async function previewDriverOwingForgiveness(
  request: DriverOwingForgivenessPreviewRequest,
) {
  return (
    await api.post<DriverOwingForgivenessOperation>(
      '/admin/finances/driver-owing-forgiveness/preview',
      request,
    )
  ).data;
}

export async function requestDriverOwingForgivenessOtp(operationId: string) {
  return (
    await api.post<WalletAllocationOtp>(
      `/admin/finances/driver-owing-forgiveness/${encodeURIComponent(operationId)}/otp`,
    )
  ).data;
}

export async function confirmDriverOwingForgiveness(
  operationId: string,
  otpId: string,
  otpCode: string,
) {
  return (
    await api.post<DriverOwingForgivenessOperation>(
      `/admin/finances/driver-owing-forgiveness/${encodeURIComponent(operationId)}/confirm`,
      { otpId, otpCode },
    )
  ).data;
}

export async function getPayChanguAccountBalanceHealth(): Promise<PayChanguAccountBalanceHealth> {
  const response = await api.get<PayChanguAccountBalanceHealth>(
    '/admin/finances/paychangu-account-balance',
  );
  return response.data;
}

export async function executeTargetedDriverDisbursementRun(
  driverIds: string[],
  requestId = createRequestId(),
): Promise<TargetedDisbursementRunResponse> {
  try {
    const response = await api.post<TargetedDisbursementRunResponse>(
      '/admin/finances/disbursement-runs/targeted',
      {
        requestId,
        driverIds,
      },
    );
    return response.data;
  } catch (error) {
    throw toApiError(
      error,
      'Unable to trigger this disbursement. Please try again.',
    );
  }
}

export async function requestDisbursementOtp(
  email: string,
): Promise<{ message: string }> {
  try {
    const response = await api.post<{ message: string }>('/auth/request-otp', {
      email,
      purpose: 'mfa',
      appSource: 'admin',
    });
    return response.data;
  } catch (error) {
    throw toApiError(
      error,
      'Unable to send disbursement verification code right now.',
    );
  }
}

export async function verifyDisbursementOtp(
  email: string,
  code: string,
): Promise<{ verified: boolean }> {
  try {
    const response = await api.post<{ verified: boolean }>('/auth/verify-otp', {
      email,
      code,
      appSource: 'admin',
    });
    return response.data;
  } catch (error) {
    throw toApiError(error, 'Unable to verify OTP code right now.');
  }
}

export async function downloadManualDisbursementTemplate(): Promise<void> {
  const response = await api.get(
    '/admin/finances/manual-disbursements/template',
    {
      responseType: 'blob',
    },
  );
  const href = URL.createObjectURL(response.data as Blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = 'ecoride-manual-driver-disbursements-v1.csv';
  anchor.click();
  URL.revokeObjectURL(href);
}

export async function previewManualDisbursementImport(
  file: File,
): Promise<ManualDisbursementImport> {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post<ManualDisbursementImport>(
    '/admin/finances/manual-disbursements/imports/preview',
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  );
  return response.data;
}

export async function getManualDisbursementImports(): Promise<
  ManualDisbursementImportListItem[]
> {
  const response = await api.get<ManualDisbursementImportListItem[]>(
    '/admin/finances/manual-disbursements/imports',
  );
  return response.data;
}

export async function getManualDisbursementImport(
  id: string,
): Promise<ManualDisbursementImport> {
  const response = await api.get<ManualDisbursementImport>(
    `/admin/finances/manual-disbursements/imports/${encodeURIComponent(id)}`,
  );
  return response.data;
}

export async function submitManualDisbursementImport(
  id: string,
): Promise<ManualDisbursementImport> {
  const response = await api.post<ManualDisbursementImport>(
    `/admin/finances/manual-disbursements/imports/${encodeURIComponent(id)}/submit`,
  );
  return response.data;
}

export async function approveManualDisbursementImport(
  id: string,
): Promise<ManualDisbursementImport> {
  const response = await api.post<ManualDisbursementImport>(
    `/admin/finances/manual-disbursements/imports/${encodeURIComponent(id)}/approve`,
  );
  return response.data;
}

export async function rejectManualDisbursementImport(
  id: string,
  reason: string,
): Promise<ManualDisbursementImport> {
  const response = await api.post<ManualDisbursementImport>(
    `/admin/finances/manual-disbursements/imports/${encodeURIComponent(id)}/reject`,
    { reason },
  );
  return response.data;
}

export async function getMalawiBanks(): Promise<BankDto[]> {
  const response = await api.get<BankDto[]>(`/payments/banks/malawi`);
  return response.data;
}

export async function getVehicleCatalogAssets(): Promise<VehicleCatalogAssets> {
  let data: unknown;
  try {
    data = (await api.get<unknown>('/vehicle-catalog/assets')).data;
  } catch (error: unknown) {
    if (!axios.isAxiosError(error) || error.response?.status !== 404)
      throw error;
    data = await loadLegacyVehicleCatalogAssets();
  }
  if (!isVehicleCatalogAssets(data))
    throw new UserFacingError('Car assets are unavailable. Please retry.');
  return data;
}

async function loadLegacyVehicleCatalogAssets(): Promise<unknown> {
  const makes = await getVehicleCatalogMakes();
  const result: Array<{
    id: string;
    name: string;
    aliases: string[];
    models: Array<{
      name: string;
      displayName: string;
      vehicleType: string;
      capacity: number;
      bodyStyle?: string;
    }>;
  }> = [];
  let cursor = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && cursor < makes.length) {
      const make = makes[cursor++];
      try {
        const aliases =
          make.id === 'vw'
            ? ['Volkswagen']
            : make.id === 'mercedes-benz'
              ? ['Mercedes Benz']
              : [];
        const models = await getVehicleCatalogModels(make.id);
        result.push({
          ...make,
          aliases,
          models: models.map((model) => {
            let displayName = model.model;
            for (const prefix of [make.name, ...aliases].sort(
              (a, b) => b.length - a.length,
            )) {
              if (
                displayName.toLowerCase().startsWith(`${prefix.toLowerCase()} `)
              ) {
                displayName = displayName.slice(prefix.length + 1).trim();
                break;
              }
            }
            const bodyStyle = ['wagon', 'convertible'].includes(
              model.vehicleType,
            )
              ? model.vehicleType
              : undefined;
            return {
              name: model.model,
              displayName,
              vehicleType: bodyStyle ? 'other' : model.vehicleType,
              capacity: model.capacity,
              ...(bodyStyle ? { bodyStyle } : {}),
            };
          }),
        });
      } catch (error: unknown) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, makes.length) }, worker));
  const snapshot = {
    schemaVersion: 1,
    makes: result.sort((a, b) => a.name.localeCompare(b.name)),
  };
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(snapshot)),
  );
  return {
    ...snapshot,
    version: Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join(''),
  };
}

export async function refreshVehicleCatalogAssets(): Promise<VehicleCatalogRefresh> {
  try {
    const response = await api.post<VehicleCatalogRefresh>(
      '/admin/vehicle-catalog/refresh',
    );
    return response.data;
  } catch (error: unknown) {
    throw toApiError(
      error,
      'Unable to refresh car assets. The previous catalogue remains available.',
    );
  }
}

export async function getVehicleCatalogMakes(): Promise<VehicleCatalogMake[]> {
  const response = await api.get<VehicleCatalogMake[]>(
    '/admin/vehicle-catalog/makes',
  );
  return response.data;
}

export async function getVehicleCatalogModels(
  makeId: string,
): Promise<VehicleCatalogModel[]> {
  const response = await api.get<VehicleCatalogModel[]>(
    `/admin/vehicle-catalog/makes/${encodeURIComponent(makeId)}`,
  );
  return response.data;
}

export async function downloadGrowthFinancePdf(days = 30): Promise<void> {
  const response = await api.get(
    `/admin/reports/growth-finance/pdf?days=${days}`,
    {
      responseType: 'blob',
    },
  );

  const filename =
    tryGetFilenameFromContentDisposition(
      response.headers?.['content-disposition'],
    ) || `growth-finance-${days}d.pdf`;

  triggerBrowserDownload(response.data as Blob, filename);
}

// =====================================================
// Hotspot Visualization API
// =====================================================

export type HotspotDemandType = 'pickup' | 'dropoff' | 'combined';

export type HotspotDemandBand = 'low' | 'moderate' | 'high' | 'peak';

export interface HotspotTierThresholds {
  lowMax: number;
  moderateMin: number;
  moderateMax: number;
  highMin: number;
  highMax: number;
  peakMin: number;
}

export interface HotspotTopCell {
  rank?: number;
  h3Index: string;
  label?: string | null;
  center: number[];
  demandBand: HotspotDemandBand;
  rawValue: number;
  normalizedValue?: number;
  completedRideCount: number;
  estimateIntentCount: number;
  weightedScore?: number;
  avgEarnings: number;
  onlineDriverCount: number;
  isSupplyGap: boolean;
}

export interface HotspotVisualizationRequest {
  startDate?: string;
  endDate?: string;
  metric?:
    | 'weighted_demand'
    | 'completed_ride_count'
    | 'estimate_intent_count'
    | 'total_earnings'
    | 'total_km'
    | 'avg_earnings'
    | 'avg_km';
  minValue?: number;
  maxValue?: number;
  resolution?: number;
  /** Filter and normalise intensity relative to this city's bounding box */
  city?: 'blantyre' | 'lilongwe' | 'zomba' | 'mzuzu' | 'mangochi';
  /** Demand spatial source: pickup origins, dropoff destinations, or combined */
  demandType?: HotspotDemandType;
}

export interface HotspotHexagon {
  h3Index: string;
  label?: string | null;
  boundary: number[][];
  center: number[];
  normalizedValue: number;
  rawValue: number;
  color: string;
  demandBand?: HotspotDemandBand;
  rideCount: number;
  completedRideCount: number;
  estimateIntentCount: number;
  weightedScore: number;
  totalEarnings: number;
  totalKm: number;
  avgEarnings: number;
  avgKm: number;
  onlineDriverCount?: number;
  isSupplyGap?: boolean;
}

export interface HotspotDebugInfo {
  dateRangeUtc: string;
  resolution: number;
  metric: string;
  demandType?: string;
  normMin: number;
  normMax: number;
  totalRides: number;
  totalIntents: number;
  cellsWithRidesOnly: number;
  cellsWithIntentsOnly: number;
  cellsWithBoth: number;
  boundaryFailures: number;
  legacyGridCellsReprojected?: number;
  /** [minLat, maxLat, minLng, maxLng] when a city filter was applied */
  appliedBbox?: number[];
}

export interface HotspotVisualizationResponse {
  hexagons: HotspotHexagon[];
  startDate: string;
  endDate: string;
  metric: string;
  demandType?: HotspotDemandType | string;
  minValue: number;
  maxValue: number;
  p50?: number;
  p95?: number;
  tierThresholds?: HotspotTierThresholds | null;
  topHotspots?: HotspotTopCell[];
  totalHexagons: number;
  resolution?: number;
  /** City filter applied server-side (null = no filter) */
  city?: string;
  /** Maximum raw metric value in the returned city dataset (use for legend) */
  cityMaxRawValue?: number;
  debug?: HotspotDebugInfo;
}

export async function getHotspotVisualization(
  params: HotspotVisualizationRequest = {},
): Promise<HotspotVisualizationResponse> {
  const queryParams = new URLSearchParams();
  if (params.startDate) queryParams.append('startDate', params.startDate);
  if (params.endDate) queryParams.append('endDate', params.endDate);
  if (params.metric) queryParams.append('metric', params.metric);
  if (params.minValue !== undefined)
    queryParams.append('minValue', params.minValue.toString());
  if (params.maxValue !== undefined)
    queryParams.append('maxValue', params.maxValue.toString());
  if (params.resolution !== undefined)
    queryParams.append('resolution', params.resolution.toString());
  if (params.city) queryParams.append('city', params.city);
  if (params.demandType) queryParams.append('demandType', params.demandType);

  const response = await api.get<HotspotVisualizationResponse>(
    `/admin/hotspots/visualization?${queryParams.toString()}`,
  );
  return response.data;
}

export interface BuildHotspotsResponse {
  success: boolean;
  message: string;
  date?: string;
  hotspotsGenerated?: number;
  totalHexagons?: number;
}

export async function buildHotspots(
  date: string = 'today',
): Promise<BuildHotspotsResponse> {
  const queryParams = new URLSearchParams();
  if (date) queryParams.append('date', date);

  const response = await api.post<BuildHotspotsResponse>(
    `/admin/hotspots/build?${queryParams.toString()}`,
  );
  return response.data;
}

export async function buildHotspotsForRange(params: {
  fromDate: string;
  toDate: string;
  resolution?: number;
  demandType?: HotspotDemandType;
}): Promise<BuildHotspotsResponse> {
  const queryParams = new URLSearchParams();
  queryParams.append('fromDate', params.fromDate);
  queryParams.append('toDate', params.toDate);
  if (params.resolution !== undefined) {
    queryParams.append('resolution', params.resolution.toString());
  }
  if (params.demandType) {
    queryParams.append('demandType', params.demandType);
  }

  const response = await api.post<BuildHotspotsResponse>(
    `/admin/hotspots/build-range?${queryParams.toString()}`,
  );
  return response.data;
}

export interface BackfillEstimateIntentsRequest {
  profile?: string;
  siteCount?: number;
  intentsPerSiteMin?: number;
  intentsPerSiteMax?: number;
  startUtc?: string;
  endUtc?: string;
  jitterRadiusMeters?: number;
  seed?: number;
  dryRun?: boolean;
  replaceExistingSeedBatch?: boolean;
  reason?: string;
}

export interface BackfillEstimateIntentsResult {
  dryRun: boolean;
  batchId: string | null;
  generatedCount: number;
  deletedCount: number;
  profile: string;
  dateRangeUtc: string;
  message: string;
}

export async function backfillEstimateIntents(
  params: BackfillEstimateIntentsRequest,
): Promise<BackfillEstimateIntentsResult> {
  const response = await api.post<BackfillEstimateIntentsResult>(
    '/admin/hotspots/estimate-intents/backfill',
    params,
  );
  return response.data;
}

export async function downloadGrowthFinanceXlsx(days = 30): Promise<void> {
  const response = await api.get(
    `/admin/reports/growth-finance/xlsx?days=${days}`,
    {
      responseType: 'blob',
    },
  );

  const filename =
    tryGetFilenameFromContentDisposition(
      response.headers?.['content-disposition'],
    ) || `growth-finance-${days}d.xlsx`;

  triggerBrowserDownload(response.data as Blob, filename);
}

export async function getDrivers(
  query: ListDriversQuery = {},
): Promise<DriversListResponse> {
  const params = new URLSearchParams();
  if (query.page) params.append('page', query.page.toString());
  if (query.pageSize) params.append('pageSize', query.pageSize.toString());
  if (query.search) params.append('search', query.search);
  if (query.status) params.append('status', query.status);
  if (query.isCorporateDriver !== undefined)
    params.append('isCorporateDriver', query.isCorporateDriver.toString());
  if (query.approvalStatus)
    params.append('approvalStatus', query.approvalStatus);
  if (query.isActive !== undefined)
    params.append('isActive', query.isActive.toString());
  if (query.isRestricted !== undefined)
    params.append('isRestricted', query.isRestricted.toString());
  if (query.versionStatus) params.append('versionStatus', query.versionStatus);
  if (query.platform) params.append('platform', query.platform);
  if (query.minVersion) params.append('minVersion', query.minVersion);
  if (query.sortBy) params.append('sortBy', query.sortBy);
  if (query.sortOrder) params.append('sortOrder', query.sortOrder);

  const response = await api.get<DriversListResponse>(
    `/admin/drivers?${params.toString()}`,
  );
  return response.data;
}

export async function getDriver(id: string): Promise<Driver> {
  const response = await api.get<Driver>(`/admin/drivers/${id}`);
  return response.data;
}

export async function suspendDriver(
  id: string,
  days: number,
  reason: string,
): Promise<void> {
  await api.post(`/admin/drivers/${encodeURIComponent(id)}/suspend`, {
    days,
    reason,
  });
}

export async function getDriverPerformanceRides(
  id: string,
  period: DriverPerformancePeriod,
  metric: DriverPerformanceMetric,
  page: number,
  signal?: AbortSignal,
): Promise<DriverPerformanceRides> {
  const response = await api.get<DriverPerformanceRides>(
    `/admin/drivers/${encodeURIComponent(id)}/performance/rides`,
    {
      params: { period, metric, page, pageSize: 20 },
      signal,
    },
  );
  return {
    ...response.data,
    rides: response.data.rides.map((ride) => ({
      ...ride,
      routeSnapshotUrl: resolveApiAssetUrl(ride.routeSnapshotUrl) ?? undefined,
    })),
  };
}

export async function getDriverPerformance(
  id: string,
  period: DriverPerformancePeriod,
  signal?: AbortSignal,
): Promise<DriverPerformance> {
  const response = await api.get<DriverPerformance>(
    `/admin/drivers/${encodeURIComponent(id)}/performance`,
    {
      params: { period },
      signal,
    },
  );
  return response.data;
}

export async function getAdminDriverMapLocations(
  query: AdminDriverMapLocationsQuery,
): Promise<AdminDriverMapLocationsResponse> {
  try {
    const params = new URLSearchParams({
      city: query.city,
    });
    query.status?.forEach((status) => params.append('status', status));
    if (query.limit !== undefined) params.set('limit', query.limit.toString());

    const response = await api.get<unknown>(
      `/admin/drivers/map-locations?${params.toString()}`,
    );
    return parseAdminDriverMapLocationsResponse(response.data);
  } catch (error) {
    throw toApiError(error, 'Unable to load live driver locations.');
  }
}

/** Client-reported state; `enabled | disabled | unknown | notApplicable`. */
export type DriverSettingState =
  'enabled' | 'disabled' | 'unknown' | 'notApplicable';
/** OEM confirmation vocabulary used by the driver app. */
export type DriverOemConfirmation =
  'userConfirmed' | 'unknown' | 'notApplicable';

/** One reported device (7Nov26 driver settings research §6.2). Values are reported, not verified. */
export interface AdminDriverAppSettingsDevice {
  sessionId: string;
  isCurrent: boolean;
  device: {
    platform: string | null;
    manufacturer: string | null;
    model: string | null;
    osVersion: string | null;
    apiLevel: number | null;
    capabilities: string[];
    pushTokenUpdatedAt: string | null;
    /** Absent on APIs older than the device catalogue. */
    identity?: DeviceIdentity | null;
  };
  presence: {
    requestedOnline: boolean;
    isForeground: boolean;
    lastHeartbeatAt: string;
  } | null;
  appVersion: string;
  buildNumber: string;
  schemaVersion: number;
  policyVersion: number;
  observedAtUtc: string;
  settingsObservedAtUtc: string | null;
  receivedAtUtc: string | null;
  isFresh: boolean;
  /** `ready`, `LOCATION_*`, `NOTIFICATIONS_REQUIRED`, `RIDE_OFFER_CHANNEL_REQUIRED`, `FULL_SCREEN_ACCESS_REQUIRED`, `DEVICE_SETTINGS_UNKNOWN` or `unreported`. */
  issueCode: string;
  eligible: boolean;
  enforced: boolean;
  location: {
    service: DriverSettingState;
    authorization: string;
    precision: string;
    backgroundGrant: DriverSettingState;
    backgroundExecutionSupported: DriverSettingState;
    backgroundExecutionActive: DriverSettingState;
  } | null;
  tracking: {
    stream: string;
    lastAcceptedGpsAgeMs: number | null;
    lastLocationAcknowledgementAgeMs: number | null;
    connection: string;
  } | null;
  notifications: {
    permission: DriverSettingState;
    channel: DriverSettingState;
    highImportance: DriverSettingState;
    sound: DriverSettingState;
    nativeScreen: DriverSettingState;
    fullScreen: DriverSettingState;
    oemBackground: DriverOemConfirmation;
  } | null;
  diagnostics: {
    backgroundRestricted: DriverSettingState;
    ignoringBatteryOptimizations: DriverSettingState;
    powerSaveMode: DriverSettingState;
    backgroundRefresh: DriverSettingState;
    locationBackgroundMode: DriverSettingState;
  } | null;
  /** Null for app versions that do not send preferences; each value is null when that build does not report it. */
  preferences: {
    themeMode: 'system' | 'light' | 'dark' | null;
    pendingRideSoundAlerts: boolean | null;
    favoriteRidersAndChat: boolean | null;
    manualPayouts: boolean | null;
    externalMapClients: boolean | null;
    oemAutostart: DriverOemConfirmation | null;
    oemBatterySaver: DriverOemConfirmation | null;
  } | null;
}

/** `GET /api/admin/drivers/{driverId}/app-settings`; `devices` is empty when nothing was reported. */
export interface AdminDriverAppSettings {
  driverId: string;
  generatedAtUtc: string;
  lifetimeSeconds: number;
  /** False: readiness issues are advisory and do not block dispatch. */
  enforcementEnabled: boolean;
  account: { dailyGoalMwk: number | null };
  devices: AdminDriverAppSettingsDevice[];
}

export async function getAdminDriverAppSettings(
  driverId: string,
  signal?: AbortSignal,
): Promise<AdminDriverAppSettings> {
  const response = await api.get<AdminDriverAppSettings>(
    `/admin/drivers/${encodeURIComponent(driverId)}/app-settings`,
    { signal },
  );
  return response.data;
}

export async function getAdminDriverTrackingSnapshot(
  driverId: string,
): Promise<AdminDriverTrackingSnapshot> {
  try {
    const response = await api.get<unknown>(
      `/admin/drivers/${encodeURIComponent(driverId)}/tracking-snapshot`,
    );
    return parseAdminDriverTrackingSnapshot(response.data);
  } catch (error) {
    throw toApiError(error, 'Unable to load driver tracking.');
  }
}

export interface AdminDriverRideMovementItem {
  rideId: string;
  status: string;
  cancelledBy: string | null;
  pickupLabel: string;
  destinationLabel: string;
  acceptedAt: string | null;
  driverArrivedAt: string | null;
  pickupAt: string | null;
  endedAt: string | null;
  approachDistanceMeters: number | null;
  inProgressDistanceMeters: number | null;
  approachPolyline: string | null;
  inProgressPolyline: string | null;
  hasTimestampedSamples: boolean;
  pointsOfInterest: {
    accepted: AdminRoutePointOfInterest | null;
    pickup: AdminRoutePointOfInterest | null;
    destination: AdminRoutePointOfInterest | null;
    actualDropoff: AdminRoutePointOfInterest | null;
    cancelled: AdminRoutePointOfInterest | null;
  };
  approachPoints: AdminRouteTrailSample[];
  inProgressPoints: AdminRouteTrailSample[];
}

export interface AdminDriverRideMovementsResponse {
  driverId: string;
  driverName: string;
  requestedLimit: number;
  rides: AdminDriverRideMovementItem[];
}

export async function getAdminDriverRideMovements(
  driverId: string,
  limit = 5,
  signal?: AbortSignal,
): Promise<AdminDriverRideMovementsResponse> {
  try {
    const response = await api.get<AdminDriverRideMovementsResponse>(
      `/admin/drivers/${encodeURIComponent(driverId)}/ride-movements`,
      {
        params: { limit },
        signal,
      },
    );
    return response.data;
  } catch (error) {
    throw toApiError(error, 'Unable to load driver ride movements.');
  }
}

export async function getRiders(
  query: ListRidersQuery = {},
): Promise<RidersListResponse> {
  const params = new URLSearchParams();
  if (query.page) params.append('page', query.page.toString());
  if (query.pageSize) params.append('pageSize', query.pageSize.toString());
  if (query.search) params.append('search', query.search);
  if (query.isActive !== undefined)
    params.append('isActive', query.isActive.toString());
  if (query.sortBy) params.append('sortBy', query.sortBy);
  if (query.sortOrder) params.append('sortOrder', query.sortOrder);

  if (query.fromUtc) params.set('fromUtc', query.fromUtc);
  if (query.toUtc) params.set('toUtc', query.toUtc);
  if (query.acquisitionWindowDays !== undefined)
    params.set('acquisitionWindowDays', String(query.acquisitionWindowDays));

  const response = await api.get<RidersListResponse>(
    `/admin/riders?${params.toString()}`,
  );
  const data = response.data;
  if (!data.sessionMetrics) return data;
  return {
    ...data,
    sessionMetrics: {
      ...data.sessionMetrics,
      acquisitionWindowDays: undefined,
      acquisitionMode: undefined,
      acquisitionFromUtc: undefined,
      acquisitionToUtc: undefined,
      recentlyAcquiredRiders: undefined,
      recentAcquisitionPercentage: undefined,
      ...parseRiderAcquisitionMetrics(data.sessionMetrics),
    },
  };
}

export async function getRider(
  id: string,
  options?: { signal?: AbortSignal; adminLoginSessionId?: string },
): Promise<RiderDetails> {
  const response = await api.get<RiderDetails>(`/admin/riders/${id}`, options);
  return {
    ...response.data,
    rides: response.data.rides.map((ride) => ({
      ...ride,
      routeSnapshotUrl: resolveApiAssetUrl(ride.routeSnapshotUrl) ?? undefined,
    })),
  };
}

export async function downloadDriverReportPdf(
  driverId: string,
  fallbackName?: string,
): Promise<void> {
  const response = await api.get(`/admin/drivers/${driverId}/report`, {
    responseType: 'blob',
  });

  const safeName = (fallbackName || 'driver')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-_.]/gi, '');
  const filename =
    tryGetFilenameFromContentDisposition(
      response.headers?.['content-disposition'],
    ) || `driver-report-${safeName}.pdf`;

  triggerBrowserDownload(response.data as Blob, filename);
}

export async function registerDriver(
  data: RegisterDriverRequest,
): Promise<Driver> {
  const response = await api.post<Driver>('/admin/drivers', data);
  return response.data;
}

/** Normalizes an API field key ("Vehicle.LicensePlate", "$.vehicle.year") to the request's camelCase path. */
function toRequestFieldPath(key: string): string {
  return key
    .replace(/^\$\.?/, '')
    .split('.')
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toLowerCase() + segment.slice(1))
    .join('.');
}

export interface DriverRegistrationErrorDetails {
  message: string;
  /** Messages keyed by request field path, e.g. `licenseNumber` or `vehicle.licensePlate`. */
  fieldErrors: Record<string, string>;
}

/**
 * Reads a failed driver registration. Only validation responses (400/409) supply user-facing detail:
 * the API's `error` message and its `errors` map, or ASP.NET model-state errors. Other failures use a
 * stable message, never a raw exception.
 */
export function driverRegistrationError(
  error: unknown,
  fallback = 'The driver could not be registered. Please try again.',
): DriverRegistrationErrorDetails {
  if (!axios.isAxiosError(error)) return { message: fallback, fieldErrors: {} };
  const status = error.response?.status;
  if (status === 403)
    return {
      message: 'You do not have permission to register drivers.',
      fieldErrors: {},
    };
  if (status !== 400 && status !== 409)
    return { message: fallback, fieldErrors: {} };

  const data: unknown = error.response?.data;
  const fieldErrors: Record<string, string> = {};
  let message: string | null = null;
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    const errors = record.errors;
    if (errors && typeof errors === 'object') {
      for (const [key, value] of Object.entries(errors)) {
        const first = Array.isArray(value) ? value[0] : value;
        if (typeof first === 'string' && first.trim())
          fieldErrors[toRequestFieldPath(key)] = first.trim();
      }
    }
    const candidate = record.error ?? record.message;
    if (typeof candidate === 'string' && candidate.trim())
      message = candidate.trim();
  }
  return {
    message:
      message ??
      (Object.keys(fieldErrors).length
        ? 'Check the highlighted fields and try again.'
        : 'Check the registration details and try again.'),
    fieldErrors,
  };
}

/** Upload a registered driver's profile picture on their behalf. */
export async function uploadAdminDriverProfilePicture(
  driverId: string,
  file: File,
): Promise<{ url: string; hash: string }> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<{
    url: string;
    hash: string;
  }>(
    `/admin/drivers/${encodeURIComponent(driverId)}/profile-picture`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    },
  );
  return response.data;
}

export async function uploadDriverLicense(
  driverId: string,
  file: File,
): Promise<{ url: string; hash: string }> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<{
    url: string;
    hash: string;
  }>(`/admin/drivers/${driverId}/license`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
}

export type UploadVehicleComplianceDocumentRequest =
  | {
      documentType: 'cof';
      file: File;
      cofNumber?: string;
      cofExpiryDate?: string;
    }
  | {
      documentType: 'insurance';
      file: File;
      insuranceNumber?: string;
      insuranceProvider?: string;
      insuranceExpiryDate?: string;
    };

/**
 * Upload a compliance document file (COF/Insurance) for a vehicle.
 * Backend stores the file in R2 and creates/updates the document record.
 */
export async function uploadVehicleComplianceDocument(
  vehicleId: string,
  request: UploadVehicleComplianceDocumentRequest,
): Promise<VehicleDocument> {
  const formData = new FormData();
  formData.append('documentType', request.documentType);
  formData.append('file', request.file);

  if (request.documentType === 'cof') {
    if (request.cofNumber) formData.append('cofNumber', request.cofNumber);
    if (request.cofExpiryDate)
      formData.append('cofExpiryDate', request.cofExpiryDate);
  } else {
    if (request.insuranceNumber)
      formData.append('insuranceNumber', request.insuranceNumber);
    if (request.insuranceProvider)
      formData.append('insuranceProvider', request.insuranceProvider);
    if (request.insuranceExpiryDate)
      formData.append('insuranceExpiryDate', request.insuranceExpiryDate);
  }

  const response = await api.post<VehicleDocument>(
    `/compliance/vehicles/${vehicleId}/documents/upload`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    },
  );

  return response.data;
}

export async function updateDriver(
  id: string,
  data: UpdateDriverRequest,
): Promise<Driver> {
  const response = await api.put<Driver>(`/admin/drivers/${id}`, data);
  return response.data;
}

export async function sendDriverOffline(id: string): Promise<void> {
  await api.post(`/admin/drivers/${encodeURIComponent(id)}/send-offline`);
}

export async function deactivateDriver(
  id: string,
  reason: string,
): Promise<void> {
  await api.delete(`/admin/drivers/${encodeURIComponent(id)}`, {
    data: { reason },
  });
}

export async function activateDriver(id: string): Promise<void> {
  await api.post(`/admin/drivers/${id}/activate`);
}

export async function releaseStaleOnTripDriver(id: string): Promise<{
  driverId: string;
  previousStatus: string;
  newStatus: string;
}> {
  const response = await api.post<{
    driverId: string;
    previousStatus: string;
    newStatus: string;
  }>(`/admin/drivers/${id}/release-stale-on-trip`);
  return response.data;
}

export async function restrictDriverAccess(
  id: string,
  payload: RestrictDriverAccessRequest,
): Promise<Driver> {
  const response = await api.post<Driver>(
    `/admin/drivers/${id}/restrict-access`,
    payload,
  );
  return response.data;
}

export async function liftDriverRestriction(
  id: string,
  notes?: string,
): Promise<Driver> {
  const response = await api.post<Driver>(
    `/admin/drivers/${id}/lift-restriction`,
    { notes },
  );
  return response.data;
}

export async function previewDriverRevokeAndBlock(
  id: string,
  terms: RevokeAndBlockTermsRequest,
): Promise<DriverRevokeAndBlockPreview> {
  const response = await api.post<DriverRevokeAndBlockPreview>(
    `/admin/drivers/${encodeURIComponent(id)}/revoke-and-block/preview`,
    terms,
  );
  return response.data;
}

export async function requestDriverRevokeAndBlockOtp(
  id: string,
  terms: RevokeAndBlockTermsRequest,
): Promise<WalletAllocationOtp> {
  const response = await api.post<WalletAllocationOtp>(
    `/admin/drivers/${encodeURIComponent(id)}/revoke-and-block/otp`,
    terms,
  );
  return response.data;
}

export async function revokeAndBlockDriver(
  id: string,
  request: RevokeAndBlockDriverRequest,
): Promise<Driver> {
  const response = await api.post<Driver>(
    `/admin/drivers/${encodeURIComponent(id)}/revoke-and-block`,
    request,
  );
  return response.data;
}

export async function liftDriverRevokeAndBlock(
  id: string,
  notes?: string,
): Promise<Driver> {
  const response = await api.post<Driver>(
    `/admin/drivers/${encodeURIComponent(id)}/revoke-and-block/lift`,
    { notes },
  );
  return response.data;
}

export async function sendDriverAppUpdateSms(
  payload: SendDriverUpdateSmsRequest,
): Promise<SendDriverUpdateSmsResponse> {
  const response = await api.post<SendDriverUpdateSmsResponse>(
    '/admin/drivers/send-update-sms',
    payload,
  );
  return response.data;
}

// =====================================================
// Driver Approval API
// =====================================================

export async function getPendingDrivers(): Promise<PendingDriversResponse> {
  const response = await api.get<PendingDriversResponse>(
    '/admin/drivers/pending',
  );
  return response.data;
}

export async function approveDriver(id: string): Promise<Driver> {
  const response = await api.post<Driver>(`/admin/drivers/${id}/approval`, {
    approved: true,
  } satisfies DriverApprovalRequest);
  return response.data;
}

export async function reverseDriverRejection(id: string): Promise<Driver> {
  try {
    const response = await api.post<Driver>(
      `/admin/drivers/${encodeURIComponent(id)}/rejection/reverse`,
    );
    return response.data;
  } catch (error: unknown) {
    throw toApiError(error, 'Unable to reverse this rejection.');
  }
}

export async function forceApproveDriver(
  id: string,
): Promise<ForceDriverApprovalResponse> {
  try {
    const response = await api.post<ForceDriverApprovalResponse>(
      `/admin/drivers/${encodeURIComponent(id)}/force-approval`,
    );
    return response.data;
  } catch (error: unknown) {
    throw toApiError(error, 'Unable to force approve this driver.');
  }
}

export async function rejectDriver(
  id: string,
  rejectionReason: string,
  correctionCode: import('./types').DriverRegistrationCorrectionCode,
  notes?: string,
): Promise<Driver> {
  const response = await api.post<Driver>(`/admin/drivers/${id}/approval`, {
    approved: false,
    rejectionReason,
    correctionCode,
    notes,
  } satisfies DriverApprovalRequest);
  return response.data;
}

export async function getCorporateDriverRequests(
  params: {
    status?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<CorporateDriverRequestsListResponse> {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.search) query.set('search', params.search);
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));

  const suffix = query.toString() ? `?${query.toString()}` : '';
  const response = await api.get<CorporateDriverRequestsListResponse>(
    `/admin/corporate-driver-requests${suffix}`,
  );
  return response.data;
}

export async function reviewCorporateDriverRequest(
  id: string,
  payload: ReviewCorporateDriverRequestPayload,
): Promise<CorporateDriverRequest> {
  const response = await api.post<CorporateDriverRequest>(
    `/admin/corporate-driver-requests/${encodeURIComponent(id)}/review`,
    payload,
  );
  return response.data;
}

// =====================================================
// Vehicle API
// =====================================================

export async function addVehicle(
  driverId: string,
  data: VehicleRequest,
): Promise<Vehicle> {
  const response = await api.post<Vehicle>(
    `/admin/drivers/${driverId}/vehicles`,
    data,
  );
  return response.data;
}

export async function updateVehicle(
  vehicleId: string,
  data: VehicleRequest,
): Promise<Vehicle> {
  const response = await api.put<Vehicle>(`/admin/vehicles/${vehicleId}`, data);
  return response.data;
}

export async function deactivateVehicle(vehicleId: string): Promise<void> {
  await api.delete(`/admin/vehicles/${vehicleId}`);
}

export async function activateVehicle(vehicleId: string): Promise<Vehicle> {
  const response = await api.post<Vehicle>(
    `/admin/vehicles/${encodeURIComponent(vehicleId)}/activate`,
  );
  return response.data;
}

export type VehicleRegisterQuery = {
  page: number;
  pageSize: number;
  search: string;
  status: 'active' | 'inactive' | 'all';
  sharing: 'shared' | 'private' | 'fleet' | 'all';
  sortBy: 'licensePlate' | 'createdAt' | 'updatedAt';
  sortDirection: 'asc' | 'desc';
};

type VehicleRegisterPage = VehicleActivityPage<VehicleRegisterItem> & {
  sharedCount: number;
};

export async function getVehicleRegister(
  params: VehicleRegisterQuery,
): Promise<VehicleRegisterPage> {
  const response = await api.get<VehicleRegisterPage>('/admin/vehicles', {
    params,
  });
  return response.data;
}

export async function getVehicleActivity(
  vehicleId: string,
  params: {
    ridePage: number;
    auditPage: number;
    pageSize: number;
  },
): Promise<VehicleActivity> {
  const response = await api.get<VehicleActivity>(
    `/admin/vehicles/${encodeURIComponent(vehicleId)}/activity`,
    {
      params,
    },
  );
  return response.data;
}

/** The filters of the page that also limit "1 of 6 without a name" and the next place. */
export type AdminPlaceScope = {
  /** `all`, `other` (outside our cities) or a key from `cities` of the list. */
  city: string;
  minRequests: number;
};

export type AdminPlacesQuery = AdminPlaceScope & {
  page: number;
  pageSize: number;
  search: string;
  state: 'all' | 'without_name' | AdminPlaceState;
  kind: 'all' | AdminPlaceKind;
  sortBy:
    | 'priority'
    | 'requests'
    | 'lastRequestAt'
    | 'name'
    | 'city'
    | 'riders'
    | 'state';
  sortDirection: 'asc' | 'desc';
};

export async function getAdminPlaces(
  params: AdminPlacesQuery,
  signal?: AbortSignal,
): Promise<AdminPlacePage> {
  const response = await api.get<AdminPlacePage>('/admin/places', {
    params: { ...params, search: params.search || undefined },
    signal,
  });
  return response.data;
}

export async function getAdminPlace(
  id: string,
  scope: AdminPlaceScope,
  signal?: AbortSignal,
): Promise<AdminPlaceDetail> {
  const response = await api.get<AdminPlaceDetail>(
    `/admin/places/${encodeURIComponent(id)}`,
    { params: scope, signal },
  );
  return response.data;
}

export async function saveAdminPlace(
  id: string,
  scope: AdminPlaceScope,
  data: AdminPlaceSaveRequest,
): Promise<AdminPlaceDetail> {
  const response = await api.put<AdminPlaceDetail>(
    `/admin/places/${encodeURIComponent(id)}`,
    data,
    { params: scope },
  );
  return response.data;
}

export async function hideAdminPlace(
  id: string,
  scope: AdminPlaceScope,
  version: number,
): Promise<AdminPlaceDetail> {
  const response = await api.post<AdminPlaceDetail>(
    `/admin/places/${encodeURIComponent(id)}/hide`,
    { version },
    { params: scope },
  );
  return response.data;
}

export type LiveRideStatus =
  | 'requested'
  | 'matching'
  | 'accepted'
  | 'en_route'
  | 'arrived'
  | 'in_progress'
  | 'awaiting_payment'
  | 'awaiting_additional_payment'
  | 'completed'
  | 'cancelled';

export type AdminRideMapPosition = {
  rideId: string;
  riderId: string;
  driverId: string | null;
  status: LiveRideStatus | string;
  requestedAt: string;
  originLatitude: number;
  originLongitude: number;
};

export type AdminRideMapPositionsResponse = {
  positions: AdminRideMapPosition[];
};

export interface RiderCancellationAssessment {
  reason: string;
  progressPercent?: number | null;
  approachThresholdPercent?: number | null;
  driverPositionAgeSeconds?: number | null;
  secondsSinceApproachStart?: number | null;
  expectedArrivalSeconds?: number | null;
  expectedArrivalSource?: string | null;
  isDriverLate?: boolean;
  applies?: boolean;
  amount?: number | null;
  freeWindowSeconds?: number | null;
  drivenDistanceMeters?: number | null;
  initialDistanceMeters?: number | null;
  remainingDistanceMeters?: number | null;
}

export type AdminRideDriverAssignmentStatus =
  | 'withdrawn'
  | 'reassigned'
  | 'cancelled'
  | 'completed'
  | 'active'
  | string;

export interface AdminRideDriverAssignment {
  sequence: number;
  driverId: string;
  driverUserId?: string | null;
  driverName?: string | null;
  vehicleId?: string | null;
  dispatchGeneration?: number | null;
  dispatchRoundId?: string | null;
  status: AdminRideDriverAssignmentStatus;
  acceptedAt?: string | null;
  driverArrivedAt?: string | null;
  endedAt?: string | null;
  cancelledBy?: string | null;
  cancellationReasonCode?: string | null;
  cancellationReason?: string | null;
  fault?: string | null;
  driverWaitSeconds?: number | null;
  acceptedLatitude?: number | null;
  acceptedLongitude?: number | null;
  cancelledLatitude?: number | null;
  cancelledLongitude?: number | null;
  /** Per-driver lifecycle (C3). Absent on older API builds. */
  pickupAt?: string | null;
  pickupLatitude?: number | null;
  pickupLongitude?: number | null;
  /** A driver observation at an admin start does not establish pickup coordinates. */
  startedByAdmin?: boolean | null;
  driverAtStartLatitude?: number | null;
  driverAtStartLongitude?: number | null;
  driverAtStartCapturedAt?: string | null;
  driverAtStartSource?: string | null;
  automaticPickup?: boolean;
  completedLatitude?: number | null;
  completedLongitude?: number | null;
  automaticDropoff?: boolean;
  approachDistanceMeters?: number | null;
  hasApproachRoute?: boolean;
  driverCancellationPenaltyApplied?: boolean;
  riderCancellationFee?: number | null;
  riderCancellationPenaltyAssessment?: RiderCancellationAssessment | null;
}

export type AdminRideStop = {
  order: number;
  latitude: number;
  longitude: number;
  name?: string | null;
  address?: string | null;
  placeId?: string | null;
  poiNameCity?: string | null;
  isCompleted: boolean;
  /** When the driver completed the stop (C4). Absent on older API builds. */
  completedAt?: string | null;
  completedLatitude?: number | null;
  completedLongitude?: number | null;
};

export type AdminLiveRide = {
  adjustments?: AdminRideAdjustment[];
  driverAssignments?: AdminRideDriverAssignment[];
  actualDropoffLatitude?: number | null;
  actualDropoffLongitude?: number | null;
  adminBookingId?: string | null;
  id: string;
  riderId: string;
  riderName: string;
  driverId: string | null;
  driverName: string | null;
  lastAssignedDriverId: string | null;
  lastAssignedDriverName: string | null;
  dispatchOffers: AdminRideDispatchOffer[];
  dispatchStartedAt?: string | null;
  dispatchGeneration?: number | null;
  status: LiveRideStatus | string;
  completionOutcome: 'completed' | 'ended_early' | string | null;
  rideType: string;
  driverSelectionMode: string;
  pickupLabel: string;
  pickupAddress: string;
  destinationLabel: string;
  destinationAddress: string;
  fare: number | null;
  actualFare: number | null;
  fareCollected: number | null;
  baseFare: number | null;
  distanceFare: number | null;
  timeFare: number | null;
  serviceFare: number | null;
  originalFare: number | null;
  driverEarnings: number | null;
  promoDiscount: number | null;
  appliedPromotionId: string | null;
  referralBalanceUsed: number | null;
  rideHubBalanceReservedAmount: number | null;
  walletReservationStatus: string;
  distanceMeters: number | null;
  estimatedDistanceMeters: number | null;
  actualDistanceMeters: number | null;
  etaMinutes: number | null;
  estimatedDurationSeconds: number | null;
  actualDurationSeconds: number | null;
  requestedAt: string;
  acceptedAt: string | null;
  scheduledAt: string | null;
  driverArrivedAt: string | null;
  /** Waiting fee frozen at trip start; null when off or not started. */
  waitingFee?: number | null;
  pickupTime: string | null;
  dropoffTime: string | null;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  originLatitude: number;
  originLongitude: number;
  destinationLatitude: number;
  destinationLongitude: number;
  paymentType: string;
  paymentStatus: string;
  paymentId: string | null;
  paymentMethodId: string | null;
  actualCashCollected: number | null;
  changeGiven: number | null;
  creditedToRider: number | null;
  isOverDriven: boolean;
  overdrivenOriginalFare: number | null;
  overdrivenFare: number | null;
  overdrivenExtraDistanceMeters: number | null;
  overdrivenDetectedAt: string | null;
  pendingAdditionalFare: number | null;
  outstandingBalanceAppliedAmount: number;
  cancellationReason: string | null;
  cancellationReasonCode: string | null;
  cancelledBy: string | null;
  corporateUserId: string | null;
  vehicleId: string | null;
  routeSnapshotUrl: string | null;
  // Pre-pickup cancellation evidence.
  acceptedLatitude?: number | null;
  acceptedLongitude?: number | null;
  cancelledLatitude?: number | null;
  cancelledLongitude?: number | null;
  driverWaitSeconds?: number | null;
  hasApproachRoute?: boolean;
  cancelledRouteSnapshotUrl?: string | null;
  driverCancellationPenaltyApplied?: boolean;
  /** MWK charged to the rider for cancelling after most of the approach; null when none. */
  riderCancellationFee?: number | null;
  /** Why a rider cancellation was or was not charged; null for older cancellations. */
  riderCancellationAssessment?: RiderCancellationAssessment | null;
  /** Server-measured metres driven from acceptance to pickup or a pre-pickup ending. */
  approachDistanceMeters?: number | null;
  waitingFeeForgivenAt?: string | null;
  waitingFeeForgivenAmount?: number | null;
  /** Automatic pickup and drop-off detection; absent on older APIs, null when the ride never had automatic trip state. */
  automaticTripDetection?: AdminAutomaticTripDetection | null;
  stops?: AdminRideStop[];
  completedStopCount?: number;
  stopProgressUpdatedAt?: string | null;
  stopsSurcharge?: number | null;
};

/** One step (pickup or drop-off) of the automatic trip detection summary. */
export type AdminAutomaticTripDetectionStep = {
  /** The transition was committed automatically. */
  automatic: boolean;
  /** Evidence boundary of the automatic transition; null when it was not automatic. */
  boundaryUtc: string | null;
  /** Attempts armed for this step; null when the ride predates the counter. */
  attempts: number | null;
  /** Attempts the app cancelled for broken evidence; null with `attempts`. */
  brokenAttempts: number | null;
  /** Reason of the latest app cancel of this step; null when it carried none. */
  lastCancelReason: string | null;
};

export type AdminAutomaticTripDetection = {
  pickup: AdminAutomaticTripDetectionStep;
  dropoff: AdminAutomaticTripDetectionStep;
};

export type AdminRideDispatchOffer = {
  dispatchRound?: number;
  offerId: string;
  driverUserId: string;
  driverId: string | null;
  driverName: string | null;
  offeredAt: string;
  expiresAt: string | null;
  etaSeconds: number | null;
  pickupDistanceMeters: number | null;
  radiusMeters: number | null;
  offerIndex: number | null;
  dispatchTier: string;
  driverStatusAtOffer: string | null;
  driverLocationUpdatedAt: string | null;
  outcome: string;
  /** The dispatch generation the offer belonged to. Absent on older API builds. */
  dispatchGeneration?: number | null;
};

export type AdminLiveRidesResponse = {
  rides: AdminLiveRide[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type ReverseGeocodedLocation = {
  formattedAddress?: string | null;
  name?: string | null;
  poiName?: string | null;
  poiNameCity?: string | null;
};

export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<ReverseGeocodedLocation> {
  const response = await api.get<ReverseGeocodedLocation>(
    '/places/reverse-geocode',
    {
      params: { lat: latitude, lng: longitude },
      signal,
    },
  );
  return response.data;
}

export type EstimateFareAudit = {
  isScheduled?: boolean | null;
  scheduledAtUtc?: string | null;
  quotedFareBeforeDiscount?: number | null;
  roundingAdjustment?: number | null;
  version: number;
  capturedAtUtc: string;
  routedDistanceMeters: number;
  pricingDistanceMeters: number;
  durationSeconds: number;
  stops: {
    latitude: number;
    longitude: number;
    name?: string | null;
    address?: string | null;
    poiNameCity?: string | null;
  }[];
  pricingRuleId: string | null;
  perKmRate: number | null;
  perMinuteRate: number | null;
  minimumFare: number | null;
  baseFare: number;
  distanceFare: number;
  timeFare: number;
  baseSurgeMultiplier: number | null;
  surgeMultiplier: number;
  extraChargesStops: number | null;
  minimumFareAdjustment: number;
  reservationFee: number;
  paymentType: string;
  paymentChannelFee: number;
  promotionDiscount: number;
  quotedFareBeforeWalletAndDebt: number;
  walletCreditApplied: number;
  outstandingBalanceApplied: number;
  quotedPayableFare: number;
};

export type AdminEstimateActivity = {
  fareAudit?: EstimateFareAudit | null;
  id: string;
  riderId: string | null;
  riderName: string;
  pickupLabel: string;
  pickupAddress: string;
  destinationLabel: string;
  destinationAddress: string;
  originLatitude: number | null;
  originLongitude: number | null;
  destinationLatitude: number;
  destinationLongitude: number;
  estimatedDistanceMeters: number | null;
  ecorideFastFare: number | null;
  createdAt: string;
  source: string | null;
  nearbyDrivers: AdminEstimateDriverProximity[];
};

export type AdminEstimateDriverProximity = {
  driverId: string | null;
  driverName: string;
  driverStatusAtEstimate: string;
  distanceMeters: number;
  driverLocationUpdatedAt: string | null;
  capturedAt: string;
};

export type AdminRidePassengerSummary = {
  bookingRiderTravels: boolean;
  activePassengerCount: number;
  solePassengerName: string | null;
};

export type AdminRidePassenger = {
  key: string;
  displayName: string;
  riderId: string | null;
  profilePictureUrl: string | null;
  phone: string | null;
  email: string | null;
};

export type AdminRidePassengersResponse = {
  passengers: AdminRidePassenger[];
};

export type AdminRideActivityItem =
  | {
      activityType: 'ride';
      occurredAt: string;
      ride: AdminLiveRide;
      estimate: null;
      passengerSummary?: AdminRidePassengerSummary | null;
    }
  | {
      activityType: 'estimate';
      occurredAt: string;
      ride: null;
      estimate: AdminEstimateActivity;
    };

export type AdminRideActivityMetrics = {
  requestedRideCount: number;
  estimatedIntentCount: number;
  conversionRatePercent: number | null;
};

export type LiveDispatchSummary = {
  observedAtUtc: string;
  scopeCount: number;
  withActiveOffers: number;
  withoutActiveOffers: number;
  neverOffered: number;
  activeOfferCount: number;
  oldestDispatchAtUtc: string | null;
};

export type AdminRideActivityResponse = {
  liveDispatch?: LiveDispatchSummary | null;
  items: AdminRideActivityItem[];
  metrics: AdminRideActivityMetrics;
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type GetRideActivityQuery = {
  liveDispatches?: boolean;
  offerState?: 'all' | 'active' | 'inactive' | 'none';
  activityType?: 'all' | 'ride' | 'estimate';
  funnelStage?: string;
  schedule?: 'all' | 'instant' | 'scheduled';
  paymentMethod?:
    'all' | 'cash' | 'cash_wallet' | 'wallet' | 'mobile_money' | 'corporate';
  city?: string;
  cityAddress?: 'pickup' | 'destination' | 'either';
  riderId?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  toExclusive?: boolean;
  page?: number;
  pageSize?: number;
  status?: string;
  fromUtc?: string;
  toUtc?: string;
  scope?: 'all' | 'normal' | 'corporate';
};

export type RiderAccountAction = {
  id: string;
  source: string;
  occurredAt: string;
  action: string;
  detail: string;
};

export type RiderAccountHistoryResponse = {
  items: RiderAccountAction[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export async function getRiderAccountHistory(
  riderId: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<RiderAccountHistoryResponse> {
  const response = await api.get<RiderAccountHistoryResponse>(
    `/admin/riders/${encodeURIComponent(riderId)}/account-actions`,
    { params: { page, pageSize }, signal },
  );
  return response.data;
}

export type RideFunnelFilter = Pick<
  GetRideActivityQuery,
  | 'fromUtc'
  | 'toUtc'
  | 'toExclusive'
  | 'scope'
  | 'paymentMethod'
  | 'city'
  | 'cityAddress'
  | 'riderId'
  | 'search'
  | 'schedule'
>;
export interface RideFunnelResponse {
  generatedAt: string;
  requested: number;
  scheduled: number;
  futureScheduled: number;
  cancelled: number;
  expired: number;
  open: number;
  adminCompleted: number;
  endedEarly: number;
  stages: {
    key: string;
    label: string;
    count: number;
    denominator: number | null;
    ratePercent: number | null;
    missingPrerequisites: number;
    timestampCoverage: number;
  }[];
  durations: {
    key: string;
    label: string;
    samples: number;
    medianSeconds: number | null;
    p90Seconds: number | null;
  }[];
  settlement: Record<string, number>;
  warnings: string[];
  quotes?: {
    organicViewed: number;
    booked: number;
    noRequestYet: number;
    accepted: number;
    completed: number;
    openLinkedQuotes: number;
    distinctLinkedRequests: number;
    deletedLinkedRequests: number;
    requestsWithoutObservedQuote: number;
    unknownSourceQuotes: number;
    missingClientVersionQuotes: number;
    legacyDestinationIntents: number;
    excludedSeededIntents: number;
    requestFiltersApplied: boolean;
    bookingRatePercent: number | null;
    clientSources: Record<string, number>;
    notes: string[];
  } | null;
}
export async function getRideFunnel(
  filter: RideFunnelFilter,
  signal?: AbortSignal,
): Promise<RideFunnelResponse> {
  return (
    await api.get<RideFunnelResponse>('/admin/rides/funnel', {
      params: filter,
      signal,
    })
  ).data;
}

export type GetLiveRidesQuery = {
  limit?: number;
  page?: number;
  pageSize?: number;
  status?: string;
  fromUtc?: string;
  toUtc?: string;
  liveOnly?: boolean;
  driverId?: string;
  scope?: 'all' | 'normal' | 'corporate';
};

export async function getAdminRideMapPositions(
  params: { limit?: number; liveOnly?: boolean } = {},
): Promise<AdminRideMapPositionsResponse> {
  const query = new URLSearchParams();
  query.set('limit', String(params.limit ?? 100));
  query.set('liveOnly', String(params.liveOnly ?? true));

  const response = await api.get<AdminRideMapPositionsResponse>(
    `/admin/rides/map-positions?${query.toString()}`,
  );
  return response.data;
}

export async function getLiveRides(
  query: GetLiveRidesQuery = {},
): Promise<AdminLiveRidesResponse> {
  const {
    limit = 50,
    page = 1,
    pageSize = 50,
    status,
    fromUtc,
    toUtc,
    liveOnly = true,
    driverId,
    scope = 'all',
  } = query;

  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  params.set('liveOnly', String(liveOnly));
  params.set('scope', scope);
  if (status && status.trim().length > 0) {
    params.set('status', status.trim());
  }
  if (fromUtc && fromUtc.trim().length > 0) {
    params.set('fromUtc', fromUtc.trim());
  }
  if (toUtc && toUtc.trim().length > 0) {
    params.set('toUtc', toUtc.trim());
  }
  if (driverId && driverId.trim().length > 0) {
    params.set('driverId', driverId.trim());
  }

  const response = await api.get<AdminLiveRidesResponse>(
    `/admin/rides/live?${params.toString()}`,
  );
  return {
    ...response.data,
    rides: response.data.rides.map((ride) => ({
      ...ride,
      routeSnapshotUrl: resolveApiAssetUrl(ride.routeSnapshotUrl),
    })),
  };
}

export type DriverLeaderboardPeriod = 'today' | 'week' | 'month' | 'all';

export interface DriverLeaderboardEntry {
  rank: number;
  driverId: string;
  name: string;
  profilePictureUrl?: string | null;
  score: number;
  overallPercentile?: number | null;
}

/** Top drivers by rank score; `calculatedAt` is null until rankings are warm. */
export interface DriverLeaderboard {
  period: DriverLeaderboardPeriod;
  calculatedAt: string | null;
  periodStartUtc: string | null;
  cohortSize: number;
  entries: DriverLeaderboardEntry[];
}

export async function getDriverLeaderboard(
  period: DriverLeaderboardPeriod,
  limit = 10,
  signal?: AbortSignal,
): Promise<DriverLeaderboard> {
  const response = await api.get<DriverLeaderboard>(
    '/admin/drivers/leaderboard',
    { params: { period, limit }, signal },
  );
  return response.data;
}

/** Live driver position for an accepted or in-progress ride; speed is m/s, heading degrees from north. */
export interface AdminRideLiveLocation {
  rideId: string;
  driverId: string;
  status: string;
  /** Distance-only responses omit the GPS fix. */
  latitude?: number | null;
  longitude?: number | null;
  heading?: number | null;
  speed?: number | null;
  timestamp?: string | null;
  /** In-progress rides only (7Nov26 live telemetry contract §1); metres and seconds. */
  remainingDistanceMeters?: number | null;
  etaSeconds?: number | null;
  /** Snapshot time; data older than 120 seconds is stale. */
  etaUpdatedAt?: string | null;
  travelledDistanceMeters?: number | null;
  travelledDistanceUpdatedAt?: string | null;
  /** False when tracking had gaps: the travelled distance is partial. */
  travelledDistanceHealthy?: boolean | null;
  /** 0–100: route remaining when fresh, else the raw counter. */
  progressPercent?: number | null;
  progressSource?: AdminRideProgressSource | null;
  elapsedSeconds?: number | null;
}

/** Progress / x-position source names from the API (`RideSpeedLogPolicy`). */
export type AdminRideProgressSource = 'route_remaining' | 'telemetry_counter';

/** One `bucketMeters` bucket of the speed log; distanceMeters is the bucket end. Speeds are km/h. */
export interface AdminRideSpeedLogPoint {
  distanceMeters: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  minSpeedKmh: number;
  samples: number;
  lastSampleAt: string;
}

/** One time bucket of the speed log; elapsedSeconds is the bucket end, counted from the series' startedAt. Speeds are km/h. */
export interface AdminRideSpeedLogTimePoint {
  elapsedSeconds: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  minSpeedKmh: number;
  samples: number;
  lastSampleAt: string;
}

/** Time-keyed speed log of one phase. `isDerived` is true when built from the distance points (approximate). */
export interface AdminRideSpeedLogTimeSeries {
  /** 0 for a derived series. */
  bucketSeconds: number;
  /** Origin of elapsedSeconds. */
  startedAt: string;
  /** Origin → last sample. */
  durationSeconds: number;
  /** Rounded up to a 60 s tick. */
  axisMaxSeconds: number;
  isDerived: boolean;
  points: AdminRideSpeedLogTimePoint[];
  stats: AdminRideSpeedLog['stats'];
}

/** One phase of the speed log (contract §2.6); points sit on 0 → distanceMeters. */
export interface AdminRideSpeedLogPhase {
  bucketMeters: number;
  /** Metres driven in this phase. */
  distanceMeters: number;
  axisMaxMeters: number;
  points: AdminRideSpeedLogPoint[];
  stats: AdminRideSpeedLog['stats'];
  /** Time series for acceptance → pickup; absent on older APIs. */
  time?: AdminRideSpeedLogTimeSeries | null;
}

/** A pickup or drop-off on the speed log. Distances are null when the marker cannot be placed on that axis. */
export interface AdminRideSpeedLogMarker {
  type: 'pickup' | 'auto_pickup' | 'dropoff' | 'auto_dropoff';
  /** Automatic: the evidence boundary. Manual: the status event time. */
  occurredAtUtc: string;
  /** Metres on the pickup → drop-off axis. */
  tripDistanceMeters: number | null;
  /** Metres on the acceptance → drop-off axis. */
  assignmentDistanceMeters: number | null;
}

/** Live speed log for one ride (7Nov26 live telemetry contract §2.2). */
export interface AdminRideSpeedLog {
  rideId: string;
  isLive: boolean;
  /** Pinned per ride at its first sample; varies between rides. */
  bucketMeters: number;
  axisMaxMeters: number;
  points: AdminRideSpeedLogPoint[];
  /** Speed values are null when the log is empty. */
  stats: {
    maxSpeedKmh: number | null;
    minSpeedKmh: number | null;
    averageSpeedKmh: number | null;
    currentSpeedKmh: number | null;
    sampleCount: number;
    rejectedSampleCount: number;
  };
  /** Null, with coverageHealthy and updatedAt, when the log is empty. */
  distanceSource: AdminRideProgressSource | null;
  coverageHealthy: boolean | null;
  updatedAt: string | null;
  /** Acceptance → pickup (contract §2.6). The top-level fields are pickup → drop-off. */
  approach?: AdminRideSpeedLogPhase | null;
  /** Time series for pickup → drop-off; absent on older APIs, null when there are no samples. */
  time?: AdminRideSpeedLogTimeSeries | null;
  /** Pickup then drop-off; absent on older APIs, empty before pickup. */
  markers?: AdminRideSpeedLogMarker[];
}

/** Bucketed live speed log; an empty points list means no samples yet. */
export async function getAdminRideSpeedLog(
  rideId: string,
  signal?: AbortSignal,
): Promise<AdminRideSpeedLog> {
  const response = await api.get<AdminRideSpeedLog>(
    `/admin/rides/${encodeURIComponent(rideId)}/speed-log`,
    { signal },
  );
  return response.data;
}

export interface AdminRouteCoordinate {
  latitude: number;
  longitude: number;
}

export interface AdminRouteBounds {
  southWest: AdminRouteCoordinate;
  northEast: AdminRouteCoordinate;
}

export interface AdminRoutePointOfInterest {
  latitude: number;
  longitude: number;
  label: string;
  address: string | null;
  recordedAt: string | null;
}

export interface AdminRouteStopPointOfInterest {
  order: number;
  latitude: number;
  longitude: number;
  label?: string | null;
  address?: string | null;
  isCompleted: boolean;
  recordedAt?: string | null;
}

export interface AdminRouteSnapshotPointsOfInterest {
  accepted: AdminRoutePointOfInterest | null;
  pickup: AdminRoutePointOfInterest | null;
  destination: AdminRoutePointOfInterest | null;
  actualDropoff: AdminRoutePointOfInterest | null;
  cancelled: AdminRoutePointOfInterest | null;
  stops?: AdminRouteStopPointOfInterest[];
}

export interface AdminRouteTrailSample {
  latitude: number;
  longitude: number;
  recordedAt: string;
  speedKmh: number | null;
  heading: number | null;
}

export interface AdminRideDriverRouteSegment {
  sequence: number;
  driverId: string;
  driverName?: string | null;
  dispatchGeneration?: number | null;
  status: AdminRideDriverAssignmentStatus;
  cancelledBy?: string | null;
  cancellationReason?: string | null;
  acceptedAt?: string | null;
  driverArrivedAt?: string | null;
  pickupAt?: string | null;
  endedAt?: string | null;
  approachPolyline?: string | null;
  inProgressPolyline?: string | null;
  approachDistanceMeters?: number | null;
  inProgressDistanceMeters?: number | null;
  hasRecordedMovement?: boolean;
  staticSnapshotUrl?: string | null;
  pointsOfInterest: AdminRouteSnapshotPointsOfInterest;
  approachPoints?: AdminRouteTrailSample[];
  inProgressPoints?: AdminRouteTrailSample[];
}

export interface AdminRideRouteSnapshot {
  rideId: string;
  status: string;
  cancelledBy: string | null;
  cancellationReason: string | null;
  approachPolyline: string | null;
  inProgressPolyline: string | null;
  approachDistanceMeters: number | null;
  inProgressDistanceMeters: number | null;
  hasRecordedMovement: boolean;
  staticSnapshotUrl: string | null;
  timestamps: {
    requestedAt: string | null;
    acceptedAt: string | null;
    driverArrivedAt: string | null;
    pickupAt: string | null;
    dropoffAt: string | null;
    cancelledAt: string | null;
  };
  pointsOfInterest: AdminRouteSnapshotPointsOfInterest;
  defaultBounds: AdminRouteBounds | null;
  maxBounds: AdminRouteBounds | null;
  approachPoints: AdminRouteTrailSample[];
  inProgressPoints: AdminRouteTrailSample[];
  driverSegments?: AdminRideDriverRouteSegment[];
}

/** Dual-phase route snapshot and POI bounds for an admin ride audit view. */
export async function getAdminRideRouteSnapshot(
  rideId: string,
  signal?: AbortSignal,
): Promise<AdminRideRouteSnapshot> {
  const response = await api.get<AdminRideRouteSnapshot>(
    `/admin/rides/${encodeURIComponent(rideId)}/route-snapshot`,
    { signal },
  );
  return {
    ...response.data,
    staticSnapshotUrl: resolveApiAssetUrl(response.data.staticSnapshotUrl),
    driverSegments: response.data.driverSegments?.map((segment) => ({
      ...segment,
      staticSnapshotUrl: resolveApiAssetUrl(segment.staticSnapshotUrl ?? null),
    })),
  };
}

/** Batch live locations for up to 100 rides; rides that are not accepted or in progress are omitted. */
export async function getAdminRideLiveLocations(
  rideIds: string[],
  signal?: AbortSignal,
): Promise<AdminRideLiveLocation[]> {
  const params = new URLSearchParams({ includeDistanceOnly: 'true' });
  rideIds.slice(0, 100).forEach((id) => params.append('rideId', id));
  const response = await api.get<AdminRideLiveLocation[]>(
    `/admin/rides/live-locations?${params.toString()}`,
    { signal },
  );
  return response.data;
}

export async function getAdminRidePassengers(
  rideId: string,
  signal?: AbortSignal,
): Promise<AdminRidePassengersResponse> {
  const { data } = await api.get<AdminRidePassengersResponse>(
    `/admin/rides/${encodeURIComponent(rideId)}/passengers`,
    { signal },
  );
  return {
    passengers: data.passengers.map((passenger) => ({
      ...passenger,
      profilePictureUrl: resolveApiAssetUrl(passenger.profilePictureUrl),
    })),
  };
}

export async function getRideActivity(
  query: GetRideActivityQuery = {},
  signal?: AbortSignal,
): Promise<AdminRideActivityResponse> {
  const {
    page = 1,
    pageSize = 50,
    status,
    fromUtc,
    toUtc,
    scope = 'all',
    search,
    sortBy,
    sortOrder,
  } = query;
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  params.set('scope', scope);
  if (query.liveDispatches) {
    params.set('liveDispatches', 'true');
    if (query.offerState) params.set('offerState', query.offerState);
  }
  if (query.activityType && query.activityType !== 'all')
    params.set('activityType', query.activityType);
  if (query.toExclusive) params.set('toExclusive', 'true');
  if (query.funnelStage) params.set('funnelStage', query.funnelStage);
  if (query.schedule) params.set('schedule', query.schedule);
  if (query.riderId) params.set('riderId', query.riderId);
  if (query.paymentMethod && query.paymentMethod !== 'all')
    params.set('paymentMethod', query.paymentMethod);
  if (query.city?.trim()) {
    params.set('city', query.city.trim());
    params.set('cityAddress', query.cityAddress ?? 'pickup');
  }
  if (status && status.trim().length > 0) {
    params.set('status', status.trim());
  }
  if (fromUtc && fromUtc.trim().length > 0) {
    params.set('fromUtc', fromUtc.trim());
  }
  if (toUtc && toUtc.trim().length > 0) {
    params.set('toUtc', toUtc.trim());
  }
  if (search && search.trim().length > 0) {
    params.set('search', search.trim());
  }
  if (sortBy && sortBy.trim().length > 0) {
    params.set('sortBy', sortBy.trim());
  }
  if (sortOrder) {
    params.set('sortOrder', sortOrder);
  }

  const response = await api.get<AdminRideActivityResponse>(
    `/admin/rides/activity?${params.toString()}`,
    { signal },
  );
  return {
    ...response.data,
    items: response.data.items.map((item) =>
      item.activityType === 'ride'
        ? {
            ...item,
            ride: {
              ...item.ride,
              routeSnapshotUrl: resolveApiAssetUrl(item.ride.routeSnapshotUrl),
              cancelledRouteSnapshotUrl: resolveApiAssetUrl(
                item.ride.cancelledRouteSnapshotUrl,
              ),
            },
          }
        : item,
    ),
  };
}

export async function createFareDispute(
  request: {
    rideId: string;
    complaintType: string;
    description: string;
    reportedAmount?: number;
  },
  requestId: string,
): Promise<CriticalityCase> {
  return (
    await api.post<CriticalityCase>(
      '/admin/criticality/cases/fare-disputes',
      request,
      { headers: { 'Idempotency-Key': requestId } },
    )
  ).data;
}

export async function getAdminRideEvidence(
  rideId: string,
  signal?: AbortSignal,
): Promise<AdminLiveRide> {
  const result = await getRideActivity(
    {
      search: rideId,
      scope: 'all',
      status: 'all',
      page: 1,
      pageSize: 1,
    },
    signal,
  );
  const match = result.items.find(
    (item) =>
      item.activityType === 'ride' &&
      item.ride.id.toLowerCase() === rideId.toLowerCase(),
  );
  if (!match || match.activityType !== 'ride')
    throw new UserFacingError('Ride evidence is unavailable.');
  return match.ride;
}

export type RidePaymentStatus = {
  paymentId: string;
  rideId: string;
  status: string;
  paymentType: string;
  amount: number;
  currency: string;
  completedAt: string | null;
  providerCode?: string | null;
  paymentMethod?: string | null;
  initiatedAt?: string | null;
  confirmationExpiresAtUtc?: string | null;
  recovery?: {
    id: string;
    revision: number;
    state: string;
    paymentId?: string | null;
    providerCode?: string | null;
    applyWallet?: boolean;
    paymentExpiresAtUtc?: string | null;
    selectionExpiresAtUtc?: string | null;
  } | null;
};

export async function getRidePaymentStatus(
  paymentId: string,
  signal?: AbortSignal,
): Promise<RidePaymentStatus> {
  const response = await api.get<RidePaymentStatus>(
    `/payments/${encodeURIComponent(paymentId)}`,
    { signal },
  );
  return response.data;
}

export type AdminPaymentAttemptEvidence = {
  paymentId: string;
  paymentType?: string | null;
  purpose: string;
  status: string;
  amount: number;
  currency: string;
  providerCode: string | null;
  reference: string | null;
  initiatedAt: string;
  completedAt: string | null;
  lastVerifiedAt: string | null;
  verifyAttempts: number;
  disposition: string;
  appliedToFare: number | null;
  walletCredited: number;
  refundedToSource: number;
  pendingRefund: number;
  caseIds: string[];
  warnings: string[];
};

export type AdminPaymentInvestigation = {
  userId: string;
  rideId: string | null;
  generatedAt: string;
  page: number;
  pageSize: number;
  totalAttempts: number;
  attempts: AdminPaymentAttemptEvidence[];
  events: Array<{
    source: string;
    sourceId: string;
    paymentId: string;
    action: string;
    occurredAt: string;
    amount: number | null;
    currency: string;
    status: string;
    isMirror: boolean;
  }>;
  warnings: string[];
};

export async function getAdminPaymentInvestigation(
  paymentId: string,
  signal?: AbortSignal,
): Promise<AdminPaymentInvestigation> {
  return (
    await api.get<AdminPaymentInvestigation>(
      `/admin/payments/${encodeURIComponent(paymentId)}/investigation`,
      { signal },
    )
  ).data;
}

export async function getAdminRidePaymentInvestigation(
  rideId: string,
  page = 1,
  signal?: AbortSignal,
): Promise<AdminPaymentInvestigation> {
  return (
    await api.get<AdminPaymentInvestigation>(
      `/admin/rides/${encodeURIComponent(rideId)}/payment-investigation`,
      { params: { page, pageSize: 25 }, signal },
    )
  ).data;
}

/** Charges the usual cancellation rating deduction for a driver cancellation that carried none. */
export async function chargeDriverCancellationRating(
  rideId: string,
): Promise<void> {
  await api.post(
    `/admin/rides/${encodeURIComponent(rideId)}/charge-cancellation-rating`,
  );
}

export async function createAdminRideTrackingLink(
  rideId: string,
): Promise<{ trackingUrl: string; expiresAt: string }> {
  const response = await api.post<{
    trackingUrl: string;
    expiresAt: string;
  }>(`/admin/rides/${encodeURIComponent(rideId)}/tracking-link`);
  return response.data;
}

export async function adminCancelRide(
  rideId: string,
  body?: { reason?: string },
): Promise<{ rideId: string; status: string }> {
  const response = await api.post<{
    rideId: string;
    status: string;
  }>(`/admin/rides/${rideId}/cancel`, body ?? {});
  return response.data;
}

export type AdminRideReassignmentDriver = {
  driverId: string;
  name: string;
  vehicle: string;
  status: string;
};
export type AdminRideReassignmentOtp = {
  challengeId: string;
  emailHint: string;
  expiresAt: string;
  quote?: RedispatchTierOption | null;
};
export async function getRideReassignmentDrivers(
  rideId: string,
  search: string,
  signal?: AbortSignal,
): Promise<AdminRideReassignmentDriver[]> {
  const response = await api.get<AdminRideReassignmentDriver[]>(
    `/admin/rides/${rideId}/reassignment-drivers`,
    {
      params: { search },
      signal,
    },
  );
  return response.data;
}
export async function requestRideReassignmentOtp(
  rideId: string,
  driverId: string,
  reason: string,
): Promise<AdminRideReassignmentOtp> {
  const response = await api.post<AdminRideReassignmentOtp>(
    `/admin/rides/${rideId}/reassign-otp`,
    {
      driverId,
      reason,
    },
  );
  return response.data;
}
export async function adminReassignRide(
  rideId: string,
  challengeId: string,
  otpCode: string,
): Promise<{
  success: boolean;
  driverId: string | null;
  status: string;
}> {
  const response = await api.post<{
    success: boolean;
    driverId: string;
    status: string;
  }>(`/admin/rides/${rideId}/reassign`, {
    challengeId,
    otpCode,
  });
  return response.data;
}

export type AdminCompleteRideRequest = {
  reason: string;
  removeWalletCredit?: boolean;
  recordAsCash?: boolean;
  /** The only way to reprice an admin completion (0.1–500 km, one decimal). */
  overdrivenKilometres?: number;
};

export type AdminCompleteRideResponse = {
  ride: {
    id: string;
    status: string;
    completionOutcome: string;
  };
  waivedAdditionalFare: number;
  cashReceived: number;
  changeReturned: number;
  resultingDebt: number;
  bookedFare: number;
  chargedFare: number;
  overdrivenKilometres?: number | null;
};

export type AdminCompletionBlocker =
  | 'additional_fare_applied'
  | 'additional_payment_processing'
  | 'fare_evidence_unavailable'
  | 'ride_not_completable';

export type AdminAdditionalPaymentAttemptStatus =
  | 'none'
  | 'pending'
  | 'processing'
  | 'verification_timeout'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'refunded';

export type AdminCompletionPreview = {
  rideId: string;
  status: string;
  paymentType: string;
  /** Completion charge before any manual distance adjustment. */
  bookedFare: number;
  bookedServiceFare?: number | null;
  estimatedDistanceMeters?: number | null;
  estimatedDurationSeconds?: number | null;
  measuredDistanceMeters?: number | null;
  elapsedSeconds?: number | null;
  liveEstimatedFare: number;
  overdrivenKilometres?: number | null;
  repricedFare?: number | null;
  overdriveAlreadyPaid: boolean;
  /** Optional during a mixed deployment. The drawer requires the new evidence to complete. */
  originalFare?: {
    bookedTotal: number;
    walletApplied: number;
    /** Booking obligation after wallet funding and before cash or provider collections. */
    netPayable: number;
    /** Remaining booking obligation after recorded collections. */
    balanceDue: number;
  } | null;
  additionalFare?: {
    assessedAmount: number;
    walletApplied: number;
    externalApplied: number;
    cashApplied: number;
    balanceDue: number;
    settlementState: string;
  } | null;
  additionalPaymentMethod?: 'cash' | 'mobile_money' | null;
  additionalPaymentAttemptStatus?: AdminAdditionalPaymentAttemptStatus | null;
  additionalPaymentAttemptDisposition?:
    | 'applied'
    | 'credited'
    | 'partially_credited'
    | null;
  completionEligibility?: {
    allowed: boolean;
    blockers: AdminCompletionBlocker[];
  };
};

export async function getAdminCompletionPreview(
  rideId: string,
  overdrivenKilometres?: number,
  signal?: AbortSignal,
): Promise<AdminCompletionPreview> {
  const response = await api.get<AdminCompletionPreview>(
    `/admin/rides/${rideId}/completion-preview`,
    {
      params:
        overdrivenKilometres === undefined
          ? undefined
          : { overdrivenKilometres },
      signal,
    },
  );
  return response.data;
}

export async function adminCompleteRide(
  rideId: string,
  request: AdminCompleteRideRequest,
): Promise<AdminCompleteRideResponse> {
  const response = await api.post<AdminCompleteRideResponse>(
    `/admin/rides/${rideId}/complete`,
    request,
  );
  return response.data;
}

export type AdminCorrectCashOverchargeRequest = {
  reason: string;
  cashKeptByDriver: number;
};

export type AdminCorrectCashOverchargeResponse = {
  ride: {
    id: string;
    status: string;
  };
  walletRefunded: number;
  previousCashRetained: number;
  cashKeptByDriver: number;
  /** Signed driver ledger posting; negative reduces what Ecoride owes the driver. */
  driverLedgerAdjustment: number;
  riderDebtAdded: number;
  riderCreditAdded: number;
};

export async function adminCorrectCashOvercharge(
  rideId: string,
  request: AdminCorrectCashOverchargeRequest,
): Promise<AdminCorrectCashOverchargeResponse> {
  const response = await api.post<AdminCorrectCashOverchargeResponse>(
    `/admin/rides/${rideId}/correct-cash-overcharge`,
    request,
  );
  return response.data;
}

export type AdminRideDeletionOtpResponse = {
  message: string;
  emailHint: string;
};

export type AdminRideDeletionResponse = {
  rideId: string;
  deleted: boolean;
  driverReleasedFromOnTrip: boolean;
};

export async function requestAdminRideDeletionOtp(
  rideId: string,
): Promise<AdminRideDeletionOtpResponse> {
  const response = await api.post<AdminRideDeletionOtpResponse>(
    `/admin/rides/${rideId}/delete-otp`,
    {},
  );
  return response.data;
}

export async function deleteAdminRide(
  rideId: string,
  otpCode: string,
): Promise<AdminRideDeletionResponse> {
  const response = await api.delete<AdminRideDeletionResponse>(
    `/admin/rides/${rideId}`,
    {
      data: { otpCode },
    },
  );
  return response.data;
}

export async function adminStartRide(
  rideId: string,
  request: { reason: string },
): Promise<{ id: string; status: string }> {
  const response = await api.post<{ id: string; status: string }>(
    `/admin/rides/${rideId}/start`,
    request,
  );
  return response.data;
}

/** Records the ride's next pending stop for the driver, at the booked stop location. */
export async function adminCompleteRideStop(
  rideId: string,
  stopIndex: number,
  request: { reason: string },
): Promise<{ id: string; status: string }> {
  const response = await api.post<{ id: string; status: string }>(
    `/admin/rides/${rideId}/stops/${stopIndex}/complete`,
    request,
  );
  return response.data;
}

export async function requestAdminRideRestoreOtp(
  rideId: string,
): Promise<AdminRideDeletionOtpResponse> {
  const response = await api.post<AdminRideDeletionOtpResponse>(
    `/admin/rides/${rideId}/restore-otp`,
    {},
  );
  return response.data;
}

/** A driver payout already made outside Ecoride, recorded with the restore. */
export type AdminExternalDriverPayoutRequest = {
  amountMwk: number;
  /** UTC ISO 8601; not in the future. */
  paidAtUtc: string;
  bankName: string;
  /** Unique across driver disbursements. */
  bankTransactionReference: string;
  note?: string;
};

/** How a restore settles wallet credit refunded at cancellation (C2). */
export type AdminRestoreWalletCreditResolution =
  | 'reclaim_from_wallet'
  | 'driver_collected_cash';

export type AdminRestoreCancelledRideRequest = {
  reason: string;
  otpCode: string;
  /** Omitted means the ride's current driver. */
  driverId?: string;
  /** Omitted when the driver was not paid outside Ecoride. */
  externalDriverPayout?: AdminExternalDriverPayoutRequest;
  /** Required when the restore preview has wallet credit; omitted otherwise. */
  walletCreditResolution?: AdminRestoreWalletCreditResolution;
};

/** Wallet credit a cancelled ride used, from the restore preview (C1). MWK. */
export type AdminRideRestoreWalletCreditPreview = {
  amount: number;
  referral: number;
  restricted: number;
  rideHub: number;
  refundedAtCancellation: boolean;
  /** How much of `amount` the rider can spend now, in the same buckets. */
  riderAvailable: number;
  canReclaim: boolean;
  /** Cash fare the driver holds when the rider keeps the refunded credit. */
  cashFareIfDriverCollected: number;
};

/** Promotion a cancelled ride used, from the restore preview (C1). */
export type AdminRideRestorePromoPreview = {
  code: string | null;
  discount: number;
  releasedAtCancellation: boolean;
  canReconsume: boolean;
};

/** Read-only restore check, run before any verification code is sent (C1). */
export type AdminRideRestorePreview = {
  eligible: boolean;
  /** The user-facing refusal the restore would give; null when eligible. */
  blockReason: string | null;
  bookedFare: number;
  walletCredit: AdminRideRestoreWalletCreditPreview | null;
  promo: AdminRideRestorePromoPreview | null;
};

/**
 * Restore preview for a cancelled ride. Resolves to null when the API does not
 * serve the preview yet (a bare 404), so the dialog keeps its earlier flow. A
 * 404 with an API error, such as a missing ride, is thrown and shown.
 */
export async function getAdminRideRestorePreview(
  rideId: string,
  signal?: AbortSignal,
): Promise<AdminRideRestorePreview | null> {
  try {
    const response = await api.get<unknown>(
      `/admin/rides/${encodeURIComponent(rideId)}/restore-preview`,
      { signal },
    );
    const preview = parseRideRestorePreview(response.data);
    if (!preview) {
      throw new UserFacingError(
        'The restore check returned an unexpected response. Please retry.',
      );
    }
    return preview;
  } catch (error: unknown) {
    if (
      axios.isAxiosError(error) &&
      isMissingRestorePreviewEndpoint(
        error.response?.status,
        error.response?.data,
      )
    ) {
      return null;
    }
    throw error;
  }
}

export type AdminExternalDriverPayoutResult = {
  disbursementId: string;
  amountMwk: number;
  /** The credited driver's entitlement for this ride. */
  entitlementMwk: number;
  /** Payout above the entitlement, absorbed by Ecoride; 0 when none. */
  absorbedAdjustmentMwk: number;
};

export type AdminRestoreCancelledRideResponse = AdminCompleteRideResponse & {
  externalDriverPayout?: AdminExternalDriverPayoutResult | null;
};

export async function restoreAdminCancelledRide(
  rideId: string,
  request: AdminRestoreCancelledRideRequest,
): Promise<AdminRestoreCancelledRideResponse> {
  const response = await api.post<AdminRestoreCancelledRideResponse>(
    `/admin/rides/${rideId}/restore-completed`,
    request,
  );
  return response.data;
}

// =====================================================
// Promotions API
// =====================================================

export async function getAdminReferrals(
  query: AdminReferralQuery,
  signal?: AbortSignal,
): Promise<AdminReferralPage> {
  return (
    await api.get<AdminReferralPage>('/admin/referrals', {
      params: query,
      signal,
    })
  ).data;
}

export async function getPromotions(
  includeInactive = true,
): Promise<Promotion[]> {
  const response = await api.get<Promotion[]>(
    `/promotions/admin/all?includeInactive=${includeInactive}`,
  );
  return response.data;
}

export async function getPromotion(id: string): Promise<Promotion> {
  const response = await api.get<Promotion>(`/promotions/admin/${id}`);
  return response.data;
}

export async function createPromotion(
  data: CreatePromotionRequest,
): Promise<Promotion> {
  const response = await api.post<Promotion>('/promotions/admin/create', data);
  return response.data;
}

export async function updatePromotion(
  id: string,
  data: UpdatePromotionRequest,
): Promise<Promotion> {
  const response = await api.put<Promotion>(`/promotions/admin/${id}`, data);
  return response.data;
}

export async function stopPromotion(id: string): Promise<Promotion> {
  return (
    await api.post<Promotion>(
      `/promotions/admin/${encodeURIComponent(id)}/stop`,
    )
  ).data;
}

export async function deletePromotion(id: string): Promise<void> {
  await api.delete(`/promotions/admin/${id}`);
}

export async function getPromoStats(
  days = 30,
  options?: {
    mode: 'completed_impact';
    dateBasis: 'request' | 'completion';
    fromUtc?: string;
    toUtc?: string;
  },
  signal?: AbortSignal,
): Promise<AdminPromoStats> {
  const response = await api.get<AdminPromoStats>(
    `/promotions/admin/stats?days=${days}`,
    { params: options, signal },
  );
  return response.data;
}

export async function getShowcaseEmergencyOrder(signal?: AbortSignal) {
  const { data } = await api.get<{ showcaseEmergencyDisplayOrder?: number }>(
    '/config/client', { signal },
  );
  const order = data?.showcaseEmergencyDisplayOrder;
  if (!validEmergencyOrder(order)) {
    throw new UserFacingError('Emergency order is unavailable.');
  }
  return order;
}

export async function getMarketingShowcases(
  includeInactive = true,
): Promise<MarketingShowcaseCard[]> {
  const response = await api.get<MarketingShowcaseCard[]>(
    '/marketing-showcase-cards/admin',
    {
      params: { includeInactive },
    },
  );
  return response.data;
}
export async function getMarketingRouteOptions(): Promise<
  Array<{ path: string; label: string }>
> {
  return (
    await api.get<Array<{ path: string; label: string }>>(
      '/marketing-showcase-cards/admin/routes',
    )
  ).data;
}

export async function createMarketingShowcase(
  data: SaveMarketingShowcaseRequest,
): Promise<MarketingShowcaseCard> {
  try {
    return (
      await api.post<MarketingShowcaseCard>(
        '/marketing-showcase-cards/admin',
        data,
      )
    ).data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 400)
      throw toApiError(error, 'Unable to save showcase.');
    throw new UserFacingError(
      'Unable to save showcase. Refresh the page and try again.',
    );
  }
}
export async function updateMarketingShowcase(
  id: string,
  data: SaveMarketingShowcaseRequest & { specialCase?: boolean },
): Promise<MarketingShowcaseCard> {
  try {
    return (
      await api.put<MarketingShowcaseCard>(
        `/marketing-showcase-cards/admin/${id}`,
        data,
      )
    ).data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 400)
      throw toApiError(error, 'Unable to save showcase.');
    if (axios.isAxiosError(error) && error.response?.status === 409 &&
        error.response.data?.code === 'showcase_emergency_conflict') {
      const name = error.response.data.existingCardName;
      const holder = typeof name === 'string' && name.trim()
        ? name.trim()
        : 'Another showcase';
      throw new UserFacingError(
        `${holder} already has emergency priority. Remove its priority before choosing another showcase.`,
        409,
      );
    }
    if (axios.isAxiosError(error) && error.response?.status === 404)
      throw new UserFacingError(
        'This showcase no longer exists. Refresh the page and try again.',
      );
    throw new UserFacingError(
      'Unable to save showcase. Refresh the page and try again.',
    );
  }
}
export async function deactivateMarketingShowcase(id: string): Promise<void> {
  await api.delete(`/marketing-showcase-cards/admin/${id}`);
}
export async function deleteMarketingShowcase(id: string): Promise<void> {
  await api.delete(`/marketing-showcase-cards/admin/${id}/permanent`);
}
export async function uploadMarketingShowcaseImage(
  id: string,
  image: File,
): Promise<MarketingShowcaseCard> {
  const form = new FormData();
  form.append('image', image);
  return (
    await api.post<MarketingShowcaseCard>(
      `/marketing-showcase-cards/admin/${id}/image`,
      form,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      },
    )
  ).data;
}
export async function removeMarketingShowcaseImage(id: string): Promise<void> {
  await api.delete(`/marketing-showcase-cards/admin/${id}/image`);
}
export async function getMarketingColorOptions(): Promise<
  MarketingColorOption[]
> {
  return (
    await api.get<MarketingColorOption[]>(
      '/marketing-showcase-cards/admin/color-options',
    )
  ).data;
}

// =====================================================
// Fleet API
// =====================================================

export async function getFleets(): Promise<Fleet[]> {
  const response = await api.get<unknown>('/fleets', {
    params: {
      page: 1,
      pageSize: 200,
      sortBy: 'fleet_name',
      sortOrder: 'asc',
    },
  });

  const data = response.data;
  if (Array.isArray(data)) return data as Fleet[];
  if (
    typeof data === 'object' &&
    data !== null &&
    'fleets' in data &&
    Array.isArray((data as { fleets?: unknown }).fleets)
  ) {
    return (data as { fleets: Fleet[] }).fleets;
  }
  return [];
}

export async function getFleet(id: string): Promise<Fleet> {
  const response = await api.get<Fleet>(`/fleets/${id}`);
  return response.data;
}

export async function createFleet(data: CreateFleetRequest): Promise<Fleet> {
  const response = await api.post<Fleet>('/fleets', data);
  return response.data;
}

export async function updateFleet(
  id: string,
  data: UpdateFleetRequest,
): Promise<Fleet> {
  const response = await api.put<Fleet>(`/fleets/${id}`, data);
  return response.data;
}

export async function deleteFleet(id: string): Promise<void> {
  await api.delete(`/fleets/${id}`);
}

export async function getFleetVehicles(
  fleetId: string,
): Promise<FleetVehicle[]> {
  const response = await api.get<FleetVehicle[]>(`/fleets/${fleetId}/vehicles`);
  return response.data;
}

export async function getFleetDrivers(
  fleetId: string,
): Promise<FleetDriverSummary[]> {
  const response = await api.get<FleetDriverSummary[]>(
    `/fleets/${fleetId}/drivers`,
  );
  return response.data;
}

export async function assignFleetManager(
  fleetId: string,
  userId: string,
): Promise<void> {
  await api.post(`/fleets/${fleetId}/managers`, { userId });
}

export async function removeFleetManager(
  fleetId: string,
  userId: string,
): Promise<void> {
  await api.delete(`/fleets/${fleetId}/managers/${userId}`);
}

// =====================================================
// Vehicle Requests API (Driver submissions for approval)
// =====================================================

type VehicleRequestsListResponse = {
  requests: Array<{
    id: string;
    driverId: string;
    driverName: string;
    requestType: string;
    status: string;
    vehicleId?: string | null;
    fleetId?: string | null;
    fleetName?: string | null;
    vehicleCode?: string | null;
    isFleetVehicle: boolean;
    make?: string | null;
    model?: string | null;
    year?: number | null;
    color?: string | null;
    licensePlate?: string | null;
    licensePlateColor?: string | null;
    vehicleType?: string | null;
    capacity?: number | null;
    notes?: string | null;
    rejectionReason?: string | null;
    cofNumber?: string | null;
    cofExpiryDate?: string | null;
    cofPictureUrl?: string | null;
    cofPictureHash?: string | null;
    insuranceNumber?: string | null;
    insuranceProvider?: string | null;
    insuranceDocumentExpiryDate?: string | null;
    insurancePictureUrl?: string | null;
    insurancePictureHash?: string | null;
    reviewerName?: string | null;
    reviewedAt?: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export function mapVehicleRequestToUi(
  request: VehicleRequestsListResponse['requests'][number],
): DriverVehicleRequest {
  return {
    id: request.id,
    driverId: request.driverId,
    driverName: request.driverName,
    requestType: request.requestType as DriverVehicleRequest['requestType'],
    status: request.status as DriverVehicleRequest['status'],
    vehicleId: request.vehicleId ?? undefined,
    fleetId: request.fleetId ?? undefined,
    vehicleCode: request.vehicleCode ?? undefined,
    isFleetVehicle: request.isFleetVehicle,
    make: request.make ?? undefined,
    model: request.model ?? undefined,
    year: request.year ?? undefined,
    color: request.color ?? undefined,
    licensePlate: request.licensePlate ?? undefined,
    licensePlateColor: request.licensePlateColor,
    vehicleType: request.vehicleType ?? undefined,
    capacity: request.capacity ?? undefined,
    notes: request.notes ?? undefined,
    rejectionReason: request.rejectionReason ?? undefined,
    cofNumber: request.cofNumber ?? undefined,
    cofExpiryDate: request.cofExpiryDate ?? undefined,
    cofPictureUrl: request.cofPictureUrl ?? undefined,
    cofPictureHash: request.cofPictureHash ?? undefined,
    insuranceNumber: request.insuranceNumber ?? undefined,
    insuranceProvider: request.insuranceProvider ?? undefined,
    insuranceDocumentExpiryDate:
      request.insuranceDocumentExpiryDate ?? undefined,
    insurancePictureUrl: request.insurancePictureUrl ?? undefined,
    insurancePictureHash: request.insurancePictureHash ?? undefined,
    createdAt: request.createdAt,
    reviewedAt: request.reviewedAt ?? undefined,
    reviewedByName: request.reviewerName ?? undefined,
  };
}

export async function getVehicleRequests(
  status?: 'pending' | 'approved' | 'rejected',
): Promise<DriverVehicleRequest[]> {
  const response = await api.get<VehicleRequestsListResponse>(
    '/vehicle-requests',
    {
      params: {
        status,
        page: 1,
        pageSize: 200,
        sortBy: 'created_at',
        sortOrder: 'desc',
      },
    },
  );

  return response.data.requests.map(mapVehicleRequestToUi);
}

export async function getVehicleRequest(
  id: string,
): Promise<DriverVehicleRequest> {
  const response = await api.get<
    VehicleRequestsListResponse['requests'][number]
  >(`/vehicle-requests/${id}`);
  return mapVehicleRequestToUi(response.data);
}

export async function reviewVehicleRequest(
  id: string,
  data: VehicleRequestApproval,
): Promise<DriverVehicleRequest> {
  const response = await api.post<
    VehicleRequestsListResponse['requests'][number]
  >(`/vehicle-requests/${id}/review`, data);
  return mapVehicleRequestToUi(response.data);
}

export interface BatchVehicleRequestApprovalFailure {
  requestId: string;
  error: string;
}

export interface BatchVehicleRequestApprovalResponse {
  succeeded: string[];
  failed: BatchVehicleRequestApprovalFailure[];
  totalRequested: number;
  totalSucceeded: number;
  totalFailed: number;
}

export async function batchReviewVehicleRequests(
  payload: BatchVehicleRequestApprovalRequest,
): Promise<BatchVehicleRequestApprovalResponse> {
  const response = await api.post<BatchVehicleRequestApprovalResponse>(
    '/vehicle-requests/batch-review',
    payload,
  );
  return response.data;
}

// =====================================================
// Corporate API
// =====================================================

type BackendCorporateDashboardStats = {
  totalCompanies: number;
  totalEmployees: number;
  totalMatchedRiders: number;
  totalRides: number;
  totalSpend: number;
  topCompanies: Array<{
    companyId: string;
    companyName: string;
    totalRides: number;
    totalDistanceKm: number;
    totalSpend: number;
  }>;
};

type BackendCompaniesListResponse = {
  companies: Array<{
    id: string;
    companyName: string;
    companyCode: string;
    contactEmail?: string | null;
    contactEmails?: string[] | null;
    contactPhone?: string | null;
    billingAddress?: string | null;
    totalEmployees: number;
    totalActiveRiders: number;
    totalRides: number;
    totalSpend: number;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
  }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

type BackendCorporateUsersListResponse = {
  users: Array<{
    id: string;
    companyId: string;
    companyName: string;
    userId?: string | null;
    employeeId?: string | null;
    phone?: string | null;
    email?: string | null;
    linkingMethod?: CorporateUser['linkingMethod'] | null;
    firstName: string;
    lastName: string;
    department?: string | null;
    jobTitle?: string | null;
    isMatched: boolean;
    isActive: boolean;
    totalRides: number;
    totalDistanceKm: number;
    totalSpend: number;
    createdAt: string;
    updatedAt: string;
  }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

function mapBackendCorporateUser(
  user: BackendCorporateUsersListResponse['users'][number],
): CorporateUser {
  return {
    id: user.id,
    companyId: user.companyId,
    companyName: user.companyName,
    userId: user.userId ?? undefined,
    employeeId: user.employeeId ?? undefined,
    phone: user.phone ?? undefined,
    email: user.email ?? undefined,
    linkingMethod: user.linkingMethod === 'email' ? 'email' : 'phone',
    firstName: user.firstName,
    lastName: user.lastName,
    department: user.department ?? undefined,
    isLinked: user.isMatched,
    isActive: user.isActive,
    totalRides: user.totalRides,
    totalDistanceKm: user.totalDistanceKm,
    totalSpend: user.totalSpend,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

type BackendCsvImportResponse = {
  importId: string;
  companyId: string;
  fileName: string;
  totalRows: number;
  rowsCreated: number;
  rowsUpdated: number;
  rowsFailed: number;
  status: string;
  createdAt: string;
  completedAt?: string | null;
};

type BackendCsvImportHistoryResponse = {
  imports: BackendCsvImportResponse[];
  total: number;
};

export async function getCorporateStats(): Promise<CorporateDashboardStats> {
  const response = await api.get<BackendCorporateDashboardStats>(
    '/corporate/dashboard',
  );
  return {
    totalCompanies: response.data.totalCompanies,
    totalCorporateUsers: response.data.totalEmployees,
    linkedUsers: response.data.totalMatchedRiders,
    totalCorporateRides: response.data.totalRides,
    totalCorporateSpend: response.data.totalSpend,
    companiesByRides: response.data.topCompanies.map((company) => ({
      companyName: company.companyName,
      rides: company.totalRides,
      spend: company.totalSpend,
    })),
  };
}

export async function getCompanies(): Promise<Company[]> {
  const response = await api.get<BackendCompaniesListResponse>(
    '/corporate/companies',
    {
      params: {
        page: 1,
        pageSize: 200,
        sortBy: 'company_name',
        sortOrder: 'asc',
      },
    },
  );

  return response.data.companies.map((company) => ({
    id: company.id,
    companyName: company.companyName,
    companyCode: company.companyCode,
    contactEmail: company.contactEmail ?? undefined,
    contactEmails:
      company.contactEmails ??
      (company.contactEmail ? [company.contactEmail] : []),
    contactPhone: company.contactPhone ?? undefined,
    billingAddress: company.billingAddress ?? undefined,
    totalEmployees: company.totalEmployees,
    activeEmployees: company.totalActiveRiders,
    totalRides: company.totalRides,
    totalSpend: company.totalSpend,
    isActive: company.isActive,
    createdAt: company.createdAt,
    updatedAt: company.updatedAt,
  }));
}

export async function getCompany(id: string): Promise<Company> {
  const response = await api.get<Company>(`/corporate/companies/${id}`);
  return response.data;
}

export async function createCompany(
  data: CreateCompanyRequest,
): Promise<Company> {
  const response = await api.post<Company>('/corporate/companies', data);
  return response.data;
}

export async function updateCompany(
  id: string,
  data: UpdateCompanyRequest,
): Promise<Company> {
  const response = await api.put<Company>(`/corporate/companies/${id}`, data);
  return response.data;
}

export async function deleteCompany(id: string): Promise<void> {
  await api.delete(`/corporate/companies/${id}`);
}

export async function uploadCompanyHubDecoration(
  id: string,
  image: Blob | File,
  tones: CorporateHubArtworkTextTones,
): Promise<Company> {
  const form = new FormData();
  form.append('file', image);
  form.append('headerTextTone', tones.headerTextTone);
  form.append('metricTextTone', tones.metricTextTone);
  return (
    await api.post<Company>(
      `/corporate/companies/${id}/decoration-image`,
      form,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      },
    )
  ).data;
}

export async function deleteCompanyHubDecoration(id: string): Promise<Company> {
  return (
    await api.delete<Company>(`/corporate/companies/${id}/decoration-image`)
  ).data;
}

export async function getCompanyUsers(
  companyId: string,
): Promise<CorporateUser[]> {
  const response = await api.get<BackendCorporateUsersListResponse>(
    `/corporate/companies/${companyId}/users`,
    {
      params: {
        page: 1,
        pageSize: 500,
        sortBy: 'last_name',
        sortOrder: 'asc',
      },
    },
  );

  return response.data.users.map((user) => ({
    id: user.id,
    companyId: user.companyId,
    companyName: user.companyName,
    userId: user.userId ?? undefined,
    employeeId: user.employeeId ?? undefined,
    phone: user.phone ?? undefined,
    email: user.email ?? undefined,
    linkingMethod: user.linkingMethod === 'email' ? 'email' : 'phone',
    firstName: user.firstName,
    lastName: user.lastName,
    department: user.department ?? undefined,
    isLinked: user.isMatched,
    isActive: user.isActive,
    totalRides: user.totalRides,
    totalSpend: user.totalSpend,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }));
}

export async function uploadCorporateCsv(
  companyId: string,
  file: File,
): Promise<CsvImportResult> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<BackendCsvImportResponse>(
    `/corporate/companies/${companyId}/import-csv`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    },
  );
  return {
    id: response.data.importId,
    companyId: response.data.companyId,
    filename: response.data.fileName,
    totalRows: response.data.totalRows,
    successfulRows: response.data.rowsCreated + response.data.rowsUpdated,
    failedRows: response.data.rowsFailed,
    status: response.data.status as CsvImportResult['status'],
    createdAt: response.data.createdAt,
    completedAt: response.data.completedAt ?? undefined,
  };
}

export async function uploadCorporateXlsx(
  companyId: string,
  file: File,
): Promise<CsvImportResult> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<BackendCsvImportResponse>(
    `/corporate/companies/${companyId}/import-xlsx`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    },
  );
  return {
    id: response.data.importId,
    companyId: response.data.companyId,
    filename: response.data.fileName,
    totalRows: response.data.totalRows,
    successfulRows: response.data.rowsCreated + response.data.rowsUpdated,
    failedRows: response.data.rowsFailed,
    status: response.data.status as CsvImportResult['status'],
    createdAt: response.data.createdAt,
    completedAt: response.data.completedAt ?? undefined,
  };
}

export async function getCsvImportHistory(
  companyId: string,
): Promise<CsvImportResult[]> {
  const response = await api.get<BackendCsvImportHistoryResponse>(
    `/corporate/companies/${companyId}/imports`,
  );
  return response.data.imports.map((imp) => ({
    id: imp.importId,
    companyId: imp.companyId,
    filename: imp.fileName,
    totalRows: imp.totalRows,
    successfulRows: imp.rowsCreated + imp.rowsUpdated,
    failedRows: imp.rowsFailed,
    status: imp.status as CsvImportResult['status'],
    createdAt: imp.createdAt,
    completedAt: imp.completedAt ?? undefined,
  }));
}

export async function downloadCsvTemplate(): Promise<void> {
  const csvHeader =
    'phone,first_name,last_name,email,employee_id,department,job_title,linking_method\n';
  const blob = new Blob([csvHeader], {
    type: 'text/csv;charset=utf-8',
  });
  triggerBrowserDownload(blob, 'corporate-users-template.csv');
}

export async function downloadCorporateXlsxTemplate(): Promise<void> {
  const response = await api.get(`/corporate/companies/import-template-xlsx`, {
    responseType: 'blob',
  });
  const filename =
    tryGetFilenameFromContentDisposition(
      response.headers?.['content-disposition'],
    ) || 'corporate-users-template.xlsx';
  triggerBrowserDownload(response.data as Blob, filename);
}

// =====================================================
// Compliance API
// =====================================================

/**
 * Get list of available insurance companies for dropdown
 */
export async function getInsuranceCompanies(): Promise<InsuranceCompany[]> {
  const response = await api.get<InsuranceCompany[]>(
    '/compliance/insurance-companies',
  );
  return response.data;
}

/**
 * Get all compliance documents for a vehicle
 */
export async function getVehicleDocuments(
  vehicleId: string,
): Promise<VehicleDocument[]> {
  const response = await api.get<VehicleDocument[]>(
    `/compliance/vehicles/${vehicleId}/documents`,
  );
  return response.data;
}

/**
 * Get a specific compliance document
 */
export async function getDocument(
  documentId: string,
): Promise<VehicleDocument> {
  const response = await api.get<VehicleDocument>(
    `/compliance/documents/${documentId}`,
  );
  return response.data;
}

/**
 * Add or update a compliance document for a vehicle
 */
export async function addOrUpdateDocument(
  vehicleId: string,
  request: VehicleDocumentRequest,
): Promise<VehicleDocument> {
  const response = await api.post<VehicleDocument>(
    `/compliance/vehicles/${vehicleId}/documents`,
    request,
  );
  return response.data;
}

/**
 * Get all pending compliance documents across the system
 */
export async function getPendingDocuments(): Promise<VehicleDocument[]> {
  const response = await api.get<VehicleDocument[]>(
    '/compliance/documents/pending',
  );
  return response.data.map((document) => {
    const hasCofEvidence = Boolean(
      document.cofPictureUrl ||
      document.cofNumber ||
      document.cofExpiryDate ||
      document.cofExpiryDateFormatted,
    );
    const hasInsuranceEvidence = Boolean(
      document.insurancePictureUrl ||
      document.insuranceNumber ||
      document.insuranceProvider ||
      document.insuranceExpiryDate ||
      document.insuranceExpiryDateFormatted,
    );

    let normalizedType: VehicleDocument['documentType'] = document.documentType;
    if (hasCofEvidence && !hasInsuranceEvidence) {
      normalizedType = 'cof';
    } else if (hasInsuranceEvidence && !hasCofEvidence) {
      normalizedType = 'insurance';
    }

    return {
      ...document,
      documentType: normalizedType,
    };
  });
}

/**
 * Approve or reject a compliance document
 */
export async function approveDocument(
  documentId: string,
  request: ApproveDocumentRequest,
): Promise<VehicleDocument> {
  const response = await api.post<VehicleDocument>(
    `/compliance/documents/${documentId}/approve`,
    request,
  );
  return response.data;
}

/**
 * Delete a compliance document
 */
export async function deleteDocument(documentId: string): Promise<void> {
  await api.delete(`/compliance/documents/${documentId}`);
}

/**
 * Get compliance summary for a driver
 */
export async function getDriverComplianceSummary(
  driverId: string,
): Promise<DriverComplianceSummary> {
  const response = await api.get<DriverComplianceSummary>(
    `/compliance/drivers/${driverId}/summary`,
  );
  return response.data;
}

/**
 * Check if a driver can go online (has valid compliance documents)
 */
export async function canDriverGoOnline(driverId: string): Promise<boolean> {
  const response = await api.get<{ canGoOnline: boolean }>(
    `/compliance/drivers/${driverId}/can-go-online`,
  );
  return response.data.canGoOnline;
}

/**
 * Reactivate a driver who was deactivated for compliance issues
 */
export async function reactivateDriverForCompliance(
  driverId: string,
  request: ReactivateDriverRequest,
): Promise<Driver> {
  const response = await api.post<Driver>(
    `/compliance/drivers/${driverId}/reactivate`,
    request,
  );
  return response.data;
}

// =====================================================
// Corporate Admin API Functions
// =====================================================

import type {
  CorporateAdminDashboardStats,
  CorporateAdminOverviewResponse,
  CorporateReportingQuery,
  CorporateRideHistoryQuery,
  CorporateRideHistoryResponse,
  CorporateDriversResponse,
  CorporateUsersListResponse,
  DepartmentSpendingResponse,
  CorporatePolicy,
  CorporateCostCentre,
  CorporateBudget,
  CorporateApproval,
  CorporateBillingSummary,
  CorporateInvoice,
  CorporateInvoiceDetail,
  CorporatePayment,
  EcorideBankAccount,
  CorporateSustainability,
  CorporateAnomaly,
  CorporatePreferredDriver,
  CorporateDriverAccessAdmin,
  UpdateCorporateDriverAccessInput,
  UpdateCorporateDriverAssignmentInput,
  CorporateGuestTrip,
  CorporateManifest,
  CorporateDutyOfCare,
} from './types';

/**
 * Get dashboard statistics for corporate admin (own company only)
 */
export async function getCorporateAdminDashboard(): Promise<CorporateAdminDashboardStats> {
  const response = await api.get<CorporateAdminDashboardStats>(
    '/corporate/admin/dashboard',
  );
  return response.data;
}

export async function getCorporateAdminOverview(
  query: CorporateReportingQuery = {},
): Promise<CorporateAdminOverviewResponse> {
  const response = await api.get<CorporateAdminOverviewResponse>(
    '/corporate/admin/overview',
    {
      params: {
        from: query.from,
        to: query.to,
        timezone: query.timezone ?? 'Africa/Blantyre',
      },
    },
  );
  return response.data;
}

export async function downloadCorporateAdminOverviewExport(
  query: CorporateReportingQuery = {},
): Promise<void> {
  const response = await api.get('/corporate/admin/overview/export', {
    params: query,
    responseType: 'blob',
  });
  triggerBrowserDownload(
    response.data as Blob,
    'corporate-operations-report.csv',
  );
}

/**
 * Get ride history for corporate admin (own company's rides only)
 */
export async function getCorporateAdminRides(
  query: CorporateRideHistoryQuery = {},
): Promise<CorporateRideHistoryResponse> {
  const response = await api.get<CorporateRideHistoryResponse>(
    '/corporate/admin/rides',
    {
      params: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        from: query.from,
        to: query.to,
        search: query.search,
        status: query.status,
        department: query.department,
        sortBy: query.sortBy ?? 'requested_at',
        sortOrder: query.sortOrder ?? 'desc',
      },
    },
  );
  return {
    ...response.data,
    rides: response.data.rides.map((ride) => ({
      ...ride,
      routeSnapshotUrl: resolveApiAssetUrl(ride.routeSnapshotUrl) ?? undefined,
    })),
  };
}

async function downloadCorporateExport<T extends object>(
  path: string,
  query: T | T[],
  filename: string,
): Promise<void> {
  const parts: Blob[] = [];
  for (const params of Array.isArray(query) ? query : [query]) {
    const response = await api.get<Blob>(path, {
      params,
      responseType: 'blob',
    });
    parts.push(response.data);
  }
  triggerBrowserDownload(await combineCorporateCsv(parts), filename);
}

export async function downloadCorporateAdminRidesExport(
  query: CorporateRideHistoryQuery | CorporateRideHistoryQuery[] = {},
): Promise<void> {
  return downloadCorporateExport(
    '/corporate/admin/rides/export',
    query,
    'corporate-rides.csv',
  );
}

/**
 * Get drivers who have served the corporate admin's company
 */
export async function getCorporateAdminDrivers(
  page = 1,
  pageSize = 20,
): Promise<CorporateDriversResponse> {
  const response = await api.get<CorporateDriversResponse>(
    '/corporate/admin/drivers',
    {
      params: { page, pageSize },
    },
  );
  return response.data;
}

export async function getCorporateGuests(): Promise<CorporateGuestTrip[]> {
  return (await api.get('/corporate/admin/guests')).data;
}
export async function createCorporateGuest(input: {
  guestName: string;
  guestPhone: string;
  hostContact: string;
  pickupAddress: string;
  destinationAddress: string;
  pickupInstructions?: string;
  spendCap: number;
  expiresAt: string;
}): Promise<{ id: string; link: string }> {
  return (await api.post('/corporate/admin/guests', input)).data;
}
export async function getCorporateManifests(): Promise<CorporateManifest[]> {
  return (await api.get('/corporate/admin/manifests')).data;
}
export async function saveCorporateManifest(input: {
  id?: string;
  name: string;
  serviceDate: string;
  recurrenceRule?: string;
  pickupWindowMinutes: number;
  cancellationCutoffMinutes: number;
  driverId?: string;
  status: string;
  stops: CorporateManifest['stops'];
}): Promise<{ id: string; status: string }> {
  return (await api.post('/corporate/admin/manifests', input)).data;
}
export async function getCorporateDutyOfCare(): Promise<CorporateDutyOfCare> {
  return (await api.get('/corporate/admin/duty-of-care')).data;
}
export async function createCorporateIncident(input: {
  rideId: string;
  incidentType: string;
  summary: string;
}): Promise<void> {
  await api.post('/corporate/admin/duty-of-care/incidents', input);
}

/**
 * Get employees (corporate users) for corporate admin's company
 */
export async function getCorporateAdminEmployees(
  query: {
    userId?: string;
    page?: number;
    pageSize?: number;
    search?: string;
    department?: string;
    isActive?: boolean;
    isMatched?: boolean;
    sortBy?: string;
    sortOrder?: string;
  } = {},
): Promise<CorporateUsersListResponse> {
  const response = await api.get<BackendCorporateUsersListResponse>(
    '/corporate/admin/employees',
    {
      params: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        search: query.search,
        department: query.department,
        isActive: query.isActive,
        isMatched: query.isMatched,
        sortBy: query.sortBy ?? 'last_name',
        sortOrder: query.sortOrder ?? 'asc',
      },
    },
  );
  return {
    users: response.data.users.map(mapBackendCorporateUser),
    total: response.data.total,
    page: response.data.page,
    pageSize: response.data.pageSize,
    totalPages: response.data.totalPages,
  };
}

export type CorporateEmployeeUpsertInput = {
  id?: string;
  companyId: string;
  employeeId?: string;
  email?: string;
  phone?: string;
  linkingMethod: CorporateUser['linkingMethod'];
  firstName: string;
  lastName: string;
  department?: string;
  jobTitle?: string;
  isActive: boolean;
};

export async function upsertCorporateEmployee(
  input: CorporateEmployeeUpsertInput,
): Promise<CorporateUser> {
  const response = await api.post<
    BackendCorporateUsersListResponse['users'][number]
  >('/corporate/users', input);
  return mapBackendCorporateUser(response.data);
}

type EmployeeExportQuery = Pick<
  NonNullable<Parameters<typeof getCorporateAdminEmployees>[0]>,
  'search' | 'department' | 'isActive' | 'isMatched'
>;

export async function downloadCorporateAdminEmployeesExport(
  query: EmployeeExportQuery | EmployeeExportQuery[] = {},
): Promise<void> {
  return downloadCorporateExport(
    '/corporate/admin/employees/export',
    query,
    'corporate-employees.csv',
  );
}

/**
 * Get spending breakdown by department for the corporate admin's company
 */
export async function getCorporateAdminDepartmentSpending(
  query: CorporateReportingQuery = {},
): Promise<DepartmentSpendingResponse> {
  const response = await api.get<DepartmentSpendingResponse>(
    '/corporate/admin/department-spending',
    { params: query },
  );
  return response.data;
}

export async function getCorporatePolicy(): Promise<CorporatePolicy> {
  return (await api.get<CorporatePolicy>('/corporate/admin/policy')).data;
}

function normalizeCorporatePolicyTime(value?: string): string | undefined {
  const normalized = value?.trim();
  if (!normalized) return undefined;
  return /^\d{2}:\d{2}$/.test(normalized) ? `${normalized}:00` : normalized;
}

export async function saveCorporatePolicy(
  policy: CorporatePolicy,
): Promise<CorporatePolicy> {
  const payload = {
    allowedRideTypes: policy.allowedRideTypes,
    pickupZones: policy.pickupZones,
    destinationZones: policy.destinationZones,
    allowedDays: policy.allowedDays,
    earliestPickupTime: normalizeCorporatePolicyTime(policy.earliestPickupTime),
    latestPickupTime: normalizeCorporatePolicyTime(policy.latestPickupTime),
    maximumFare: policy.maximumFare,
    maximumDistanceKm: policy.maximumDistanceKm,
    maximumSurgeMultiplier: policy.maximumSurgeMultiplier,
    allowAirport: policy.allowAirport,
    allowIntercity: policy.allowIntercity,
    allowAfterHours: policy.allowAfterHours,
    allowWeekends: policy.allowWeekends,
    requireCostCentre: policy.requireCostCentre,
    requireProjectCode: policy.requireProjectCode,
    requireRidePurpose: policy.requireRidePurpose,
    approvalFareThreshold: policy.approvalFareThreshold,
    billingBaseFare: policy.billingBaseFare,
    billingPerKilometreRate: policy.billingPerKilometreRate,
    vatRate: policy.vatRate,
    isActive: policy.isActive,
    enablePerRideDetails: policy.enablePerRideDetails,
  };

  try {
    return (await api.put<CorporatePolicy>('/corporate/admin/policy', payload))
      .data;
  } catch (error) {
    throw toApiError(error, 'The travel policy could not be saved.');
  }
}

export async function getCorporateCostCentres(): Promise<
  CorporateCostCentre[]
> {
  return (await api.get<CorporateCostCentre[]>('/corporate/admin/cost-centres'))
    .data;
}

export async function saveCorporateCostCentre(
  input: Partial<CorporateCostCentre> &
    Pick<CorporateCostCentre, 'code' | 'name'>,
): Promise<CorporateCostCentre> {
  return (
    await api.post<CorporateCostCentre>('/corporate/admin/cost-centres', input)
  ).data;
}

export async function getCorporateBudgets(): Promise<CorporateBudget[]> {
  return (await api.get<CorporateBudget[]>('/corporate/admin/budgets')).data;
}

export async function saveCorporateBudget(
  input: Partial<CorporateBudget> &
    Pick<
      CorporateBudget,
      'scopeType' | 'limitAmount' | 'controlMode' | 'periodStart' | 'periodEnd'
    >,
): Promise<CorporateBudget> {
  return (await api.post<CorporateBudget>('/corporate/admin/budgets', input))
    .data;
}

export async function getCorporateApprovals(
  status = 'pending',
): Promise<CorporateApproval[]> {
  return (
    await api.get<CorporateApproval[]>('/corporate/admin/approvals', {
      params: { status },
    })
  ).data;
}

export async function decideCorporateApproval(
  id: string,
  decision: 'approved' | 'rejected',
  reason?: string,
): Promise<CorporateApproval> {
  return (
    await api.patch<CorporateApproval>(`/corporate/admin/approvals/${id}`, {
      decision,
      reason,
    })
  ).data;
}

export async function getCorporateBilling(
  from?: string,
  to?: string,
): Promise<CorporateBillingSummary> {
  return (
    await api.get<CorporateBillingSummary>('/corporate/admin/finance', {
      params: { from, to },
    })
  ).data;
}

export async function getCorporateInvoice(
  invoiceId: string,
): Promise<CorporateInvoiceDetail> {
  return (
    await api.get<CorporateInvoiceDetail>(
      `/corporate/admin/finance/invoices/${invoiceId}`,
    )
  ).data;
}

export async function downloadCorporateInvoice(
  invoiceId: string,
  invoiceNumber: string,
): Promise<void> {
  const response = await api.get(
    `/corporate/admin/finance/invoices/${invoiceId}/pdf`,
    { responseType: 'blob' },
  );
  triggerBrowserDownload(response.data as Blob, `${invoiceNumber}-invoice.pdf`);
}

export async function downloadCorporateDigitalLogbook(
  invoiceId: string,
  invoiceNumber: string,
): Promise<void> {
  const response = await api.get(
    `/corporate/admin/finance/invoices/${invoiceId}/logbook.pdf`,
    {
      responseType: 'blob',
    },
  );
  triggerBrowserDownload(
    response.data as Blob,
    `${invoiceNumber}-digital-logbook.pdf`,
  );
}

export async function getCorporateAllocatedDrivers(): Promise<
  CorporatePreferredDriver[]
> {
  return (
    await api.get<CorporatePreferredDriver[]>(
      '/corporate/admin/finance/allocated-drivers',
    )
  ).data;
}

export async function getAdminCorporateBillingSummary(
  companyId: string,
  from?: string,
  to?: string,
): Promise<CorporateBillingSummary> {
  return (
    await api.get<CorporateBillingSummary>(
      `/admin/corporate-billing/companies/${companyId}/summary`,
      {
        params: { from, to },
      },
    )
  ).data;
}

export async function getAdminCompanyOverview(
  companyId: string,
  params: CorporateReportingQuery,
  signal?: AbortSignal,
): Promise<CorporateAdminOverviewResponse> {
  return (
    await api.get<CorporateAdminOverviewResponse>(
      `/admin/corporate-billing/companies/${companyId}/overview`,
      { params, signal },
    )
  ).data;
}

export async function getAdminCompanyHealth(
  companyId: string,
  params: CorporateReportingQuery,
  signal?: AbortSignal,
): Promise<CorporateAccountHealthResponse> {
  return (
    await api.get<CorporateAccountHealthResponse>(
      `/admin/corporate-billing/companies/${companyId}/health`,
      { params, signal },
    )
  ).data;
}

export async function createAdminCorporateInvoice(
  companyId: string,
  input: {
    periodStart: string;
    periodEnd: string;
    bankAccountId: string;
    dueAt?: string;
    adjustments?: number;
    credits?: number;
    notes?: string;
  },
): Promise<CorporateInvoice> {
  return (
    await api.post<CorporateInvoice>(
      `/admin/corporate-billing/companies/${companyId}/invoices`,
      input,
    )
  ).data;
}

export async function downloadAdminCorporateInvoice(
  companyId: string,
  invoiceId: string,
  invoiceNumber: string,
): Promise<void> {
  const response = await api.get(
    `/admin/corporate-billing/companies/${companyId}/invoices/${invoiceId}/pdf`,
    {
      responseType: 'blob',
    },
  );
  triggerBrowserDownload(response.data as Blob, `${invoiceNumber}-invoice.pdf`);
}

export async function downloadAdminCorporateDigitalLogbook(
  companyId: string,
  invoiceId: string,
  invoiceNumber: string,
): Promise<void> {
  const response = await api.get(
    `/admin/corporate-billing/companies/${companyId}/invoices/${invoiceId}/logbook.pdf`,
    {
      responseType: 'blob',
    },
  );
  triggerBrowserDownload(
    response.data as Blob,
    `${invoiceNumber}-digital-logbook.pdf`,
  );
}

export async function recordAdminCorporatePayment(
  companyId: string,
  input: {
    bankAccountId: string;
    transactionReference: string;
    amount: number;
    paidAt: string;
    notes?: string;
    allocations?: Array<{
      invoiceId: string;
      amount: number;
    }>;
  },
): Promise<CorporatePayment> {
  return (
    await api.post<CorporatePayment>(
      `/admin/corporate-billing/companies/${companyId}/payments`,
      input,
    )
  ).data;
}

export async function reconcileAdminCorporatePayment(
  paymentId: string,
  status: 'cleared' | 'rejected',
  notes?: string,
): Promise<CorporatePayment> {
  return (
    await api.patch<CorporatePayment>(
      `/admin/corporate-billing/payments/${paymentId}/reconcile`,
      { status, notes },
    )
  ).data;
}

export async function getEcorideBankAccounts(
  includeInactive = true,
): Promise<EcorideBankAccount[]> {
  return (
    await api.get<EcorideBankAccount[]>(
      '/admin/corporate-billing/bank-accounts',
      { params: { includeInactive } },
    )
  ).data;
}

export async function saveEcorideBankAccount(
  input: Omit<EcorideBankAccount, 'id' | 'updatedAt'> & {
    id?: string;
  },
): Promise<EcorideBankAccount> {
  const { id, ...body } = input;
  return id
    ? (
        await api.put<EcorideBankAccount>(
          `/admin/corporate-billing/bank-accounts/${id}`,
          body,
        )
      ).data
    : (
        await api.post<EcorideBankAccount>(
          '/admin/corporate-billing/bank-accounts',
          body,
        )
      ).data;
}

export async function getAdminCorporateTravelPolicy(
  companyId: string,
): Promise<CorporatePolicy> {
  return (
    await api.get<CorporatePolicy>(
      `/admin/corporate-billing/companies/${companyId}/travel-policy`,
    )
  ).data;
}

export async function saveAdminCorporateTravelPolicy(
  companyId: string,
  policy: CorporatePolicy,
): Promise<CorporatePolicy> {
  return (
    await api.put<CorporatePolicy>(
      `/admin/corporate-billing/companies/${companyId}/travel-policy`,
      policy,
    )
  ).data;
}

export async function getAdminCorporateAllocatedDrivers(
  companyId: string,
): Promise<CorporatePreferredDriver[]> {
  return (
    await api.get<CorporatePreferredDriver[]>(
      `/admin/corporate-billing/companies/${companyId}/allocated-drivers`,
    )
  ).data;
}

export async function getAdminCorporateDriverAssignments(
  companyId: string,
): Promise<CorporatePreferredDriver[]> {
  return (
    await api.get<CorporatePreferredDriver[]>(
      `/admin/corporate-billing/companies/${companyId}/driver-assignments`,
    )
  ).data;
}

export async function getAdminCorporateDriverCandidates(
  companyId: string,
  search?: string,
): Promise<CorporatePreferredDriver[]> {
  return (
    await api.get<CorporatePreferredDriver[]>(
      `/admin/corporate-billing/companies/${companyId}/allocated-driver-candidates`,
      { params: { search } },
    )
  ).data;
}

export async function replaceAdminCorporateAllocatedDrivers(
  companyId: string,
  driverIds: string[],
  notes?: string,
): Promise<CorporatePreferredDriver[]> {
  return (
    await api.put<CorporatePreferredDriver[]>(
      `/admin/corporate-billing/companies/${companyId}/allocated-drivers`,
      {
        driverIds,
        notes,
      },
    )
  ).data;
}

export async function updateAdminCorporateDriverAssignment(
  companyId: string,
  driverId: string,
  input: UpdateCorporateDriverAssignmentInput,
): Promise<CorporatePreferredDriver> {
  return (
    await api.patch<CorporatePreferredDriver>(
      `/admin/corporate-billing/companies/${companyId}/driver-assignments/${driverId}`,
      input,
    )
  ).data;
}

export async function updateAdminCorporateDriverAccess(
  driverId: string,
  input: UpdateCorporateDriverAccessInput,
): Promise<CorporateDriverAccessAdmin> {
  return (
    await api.patch<CorporateDriverAccessAdmin>(
      `/admin/corporate-billing/drivers/${driverId}/corporate-access`,
      input,
    )
  ).data;
}

export async function downloadCorporateAccountingExport(
  from?: string,
  to?: string,
): Promise<void> {
  const response = await api.get('/corporate/admin/accounting/export', {
    params: { from, to },
    responseType: 'blob',
  });
  triggerBrowserDownload(response.data as Blob, 'corporate-accounting.csv');
}

export async function getCorporateSustainability(
  from?: string,
  to?: string,
): Promise<CorporateSustainability> {
  return (
    await api.get<CorporateSustainability>('/corporate/admin/sustainability', {
      params: { from, to },
    })
  ).data;
}

export async function getCorporateAnomalies(
  status = 'open',
): Promise<CorporateAnomaly[]> {
  return (
    await api.get<CorporateAnomaly[]>('/corporate/admin/anomalies', {
      params: { status },
    })
  ).data;
}

export async function reviewCorporateAnomaly(
  id: string,
  status: 'reviewed' | 'dismissed' | 'escalated',
  notes?: string,
): Promise<CorporateAnomaly> {
  return (
    await api.patch<CorporateAnomaly>(`/corporate/admin/anomalies/${id}`, {
      status,
      notes,
    })
  ).data;
}

// =====================================================
// Fleet Manager API Functions
// =====================================================

import type {
  FleetManagerDashboardStats,
  FleetDriversResponse,
  FleetDriversQuery,
  DeactivateFleetDriverRequest,
  RequestDriverRegistrationDto,
} from './types';

/**
 * Get fleet manager dashboard stats
 */
export async function getFleetManagerDashboard(): Promise<FleetManagerDashboardStats> {
  const response = await api.get<FleetManagerDashboardStats>(
    '/fleets/manager/dashboard',
  );
  return response.data;
}

/**
 * Get fleet drivers list for fleet manager
 */
export async function getFleetManagerDrivers(
  query: FleetDriversQuery = {},
): Promise<FleetDriversResponse> {
  const response = await api.get<FleetDriversResponse>(
    '/fleets/manager/drivers',
    {
      params: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        search: query.search,
        status: query.status,
        approvalStatus: query.approvalStatus,
        sortBy: query.sortBy ?? 'name',
        sortOrder: query.sortOrder ?? 'asc',
      },
    },
  );
  return response.data;
}

/**
 * Deactivate a fleet driver (fleet manager only)
 */
export async function deactivateFleetDriver(
  driverId: string,
  request: DeactivateFleetDriverRequest,
): Promise<void> {
  await api.post(`/fleets/manager/drivers/${driverId}/deactivate`, request);
}

/**
 * Request driver registration for fleet (fleet manager only, pending super admin approval)
 */
export async function requestDriverRegistration(
  request: RequestDriverRegistrationDto,
): Promise<{ requestId: string }> {
  const response = await api.post<{
    message: string;
    requestId: string;
  }>('/fleets/manager/drivers/request', request);
  return { requestId: response.data.requestId };
}

// =====================================================
// System Configurations
// =====================================================

export interface SystemConfiguration {
  id: string;
  key: string;
  value: string;
  description: string;
  dataType: string;
  isActive: boolean;
  effectiveValue?: string;
  effectiveSource?: 'database' | 'environment' | 'default' | 'unavailable';
  label?: string | null;
  category?: string | null;
  campaignManaged?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUpdateSystemConfigurationDto {
  key: string;
  value: string;
  description: string;
  dataType: string;
  isActive: boolean;
}

export interface ConfigCatalogueEntry {
  key: string;
  label: string;
  description: string;
  dataType: string;
  defaultValue: string;
  fallbackSource?: 'environment' | 'default';
  deploymentValue?: string | null;
  layer: 'db' | 'appsettings';
  category: string;
  campaignManaged?: boolean;
}

export interface ConfigChangelogEntry {
  auditId: string;
  entityType: string;
  entityId: string;
  action: string;
  createdAt: string;
  actorId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  description?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  oldDescription?: string | null;
  newDescription?: string | null;
  oldIsActive?: boolean | null;
  newIsActive?: boolean | null;
}

export interface PendingSystemConfigurationChange {
  operation: 'create' | 'update' | 'delete';
  key: string;
  value?: string;
  description?: string;
  dataType?: string;
  isActive?: boolean;
  expectedUpdatedAt?: string;
}

export interface PendingPricingRuleChange {
  operation: 'create' | 'update' | 'delete';
  id?: string;
  rideType: string;
  baseFare: number;
  perKmRate: number;
  perMinuteRate: number;
  minimumFare: number;
  surgeMultiplier: number;
  luxuryMarkupPercent: number;
  // Omitted on update when the rule has no known value, so the server keeps
  // its stored value.
  stopSurchargePercent?: number;
  isActive: boolean;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
  expectedUpdatedAt?: string;
}

export interface ConfirmSystemChangesRequest {
  configChanges: PendingSystemConfigurationChange[];
  expectedDriverCampaignRevisionId?: string | null;
  driverCampaignKind?: DriverPromotionKind;
  sendPushWhenPublished?: boolean;
  pricingRuleChanges: PendingPricingRuleChange[];
  sendEmailNotification?: boolean;
}

export interface ConfirmSystemChangesResponse {
  appliedConfigChanges: number;
  appliedPricingRuleChanges: number;
  auditEntriesWritten: number;
  conflictCount: number;
  conflicts: string[];
  appliedSummaries: string[];
  emailNotificationRequested: boolean;
  emailNotificationSent: boolean;
  adminHubNotificationSent: boolean;
  emailRecipients: string[];
}

export interface AdminMessageItem {
  messageId: string;
  type: string;
  severity: 'info' | 'success' | 'warning' | 'error' | string;
  title: string;
  message: string;
  route?: string;
  createdAt: string;
  postedByUserId?: string | null;
  postedByName?: string | null;
  postedByEmail?: string | null;
  recipientCount: number;
  readCount: number;
  readByOtherAdminsCount: number;
  isReadByMe: boolean;
  metadata: Record<string, unknown>;
}

export interface AdminMessagesResponse {
  items: AdminMessageItem[];
  returned: number;
  offset: number;
  limit: number;
  /** Every message in the caller's inbox, across all pages. Older APIs omit it; then it is items.length. */
  total: number;
}

/** Counts over the caller's whole inbox (`GET admin/messages/summary`). Unread matches `unread-count`. */
export interface AdminMessageSummary {
  total: number;
  unread: number;
  /** Severity high or critical, read or unread. */
  urgent: number;
  /** Severity high or critical, and unread. */
  urgentUnread: number;
  /** Posted by "System". */
  system: number;
  updatedAt: string | null;
}

export interface AdminMessageReadResult {
  messageId: string;
  updatedRows: number;
  seenAt: string;
}

export interface AdminMessageReadAllResult {
  updatedRows: number;
  seenAt: string;
}

export interface AdminMessageRecipient {
  userId: string;
  entityId: string;
  audience: 'driver' | 'rider';
  fullName: string;
  isActive: boolean;
  driverStatus?: string | null;
  hasPushDevice: boolean;
  hasSmsDestination: boolean;
  hasEmailDestination: boolean;
  maskedPhone?: string | null;
  maskedEmail?: string | null;
}

export interface AdminMessageRecipientsResponse {
  items: AdminMessageRecipient[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminMessageCampaign {
  id: string;
  clientRequestId: string;
  createdByAdminUserId: string;
  createdByName: string;
  title: string;
  body: string;
  channels: Array<'push' | 'sms' | 'email'>;
  riderContextRoute?: string | null;
  riderExternalUrl?: string | null;
  driverContextRoute?: string | null;
  driverExternalUrl?: string | null;
  riderActionType?: AdminMessageActionType | null;
  riderWidget?: AdminMessageWidget | null;
  driverActionType?: AdminMessageActionType | null;
  driverWidget?: AdminMessageWidget | null;
  excludePositiveReviewUsers?: boolean;
  excludeFrictionCooldownUsers?: boolean;
  excludedCount?: number;
  excludedReasons?:
    | Record<string, number>
    | AdminMessageExclusionReasonCount[]
    | null;
  status: string;
  recipientCount: number;
  deliveryCount: number;
  queuedCount: number;
  acceptedCount: number;
  skippedCount: number;
  failedCount: number;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface AdminMessageDelivery {
  id: string;
  userId: string | null;
  audience: 'driver' | 'rider';
  channel: 'push' | 'sms' | 'email';
  recipientName: string;
  destinationMasked?: string | null;
  status: string;
  failureCode?: string | null;
  createdAt: string;
  attemptedAt?: string | null;
  completedAt?: string | null;
}

export interface AdminMessageCampaignDetail extends AdminMessageCampaign {
  deliveries: AdminMessageDelivery[];
}

export interface AdminMessageCampaignListResponse {
  items: AdminMessageCampaign[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreateAdminMessageCampaignRequest {
  clientRequestId: string;
  title: string;
  body: string;
  channels: Array<'push' | 'sms' | 'email'>;
  recipients: Array<{
    userId: string;
    audience: 'driver' | 'rider';
  }>;
  acknowledgeInactiveRecipients: boolean;
  /** Rider app page the push opens; omitted opens the app home. */
  riderContextRoute?: string;
  riderExternalUrl?: string;
  /** Driver app page the push opens; omitted opens the app home. */
  driverContextRoute?: string;
  driverExternalUrl?: string;
  riderActionType?: AdminMessageActionType;
  /** Rider widget dialog content; sent only with riderActionType 'widget'. */
  riderWidget?: AdminMessageWidget;
  driverActionType?: AdminMessageActionType;
  /** Driver widget dialog content; sent only with driverActionType 'widget'. */
  driverWidget?: AdminMessageWidget;
  /** Rate-app audience filter: skip users who already opened the store review page (default true). */
  excludePositiveReviewUsers?: boolean;
  /** Rate-app audience filter: skip users in friction cooldown (default true). */
  excludeFrictionCooldownUsers?: boolean;
}

export type AdminMessageActionType = 'route' | 'url' | 'widget' | 'rate_app';

/** Alias kept for compatibility with existing imports. */
export type AdminMessageRiderActionType = AdminMessageActionType;

export interface AdminMessageExclusionReasonCount {
  reason: string;
  count: number;
}

export interface PreviewAdminMessageCampaignRequest {
  recipients: Array<{
    userId: string;
    audience: 'driver' | 'rider';
  }>;
  excludePositiveReviewUsers?: boolean;
  excludeFrictionCooldownUsers?: boolean;
  excludeRecentRateAppDays?: number;
  /** Client-side batch metadata kept optional for compatibility; omitted on `/admin/messages/rate-app/preview`. */
  channels?: Array<'push' | 'sms' | 'email'>;
  riderActionType?: AdminMessageActionType;
  driverActionType?: AdminMessageActionType;
}

export interface AdminMessageCampaignPreview {
  eligibleCount: number;
  excludedCount: number;
  reasons: AdminMessageExclusionReasonCount[];
}

export type AdminMessageWidgetTextStyle = 'heading' | 'body' | 'emphasis';

export interface AdminMessageWidgetListItem {
  text: string;
  detail?: string | null;
}

/** One rider widget block (schema v1). Images are uploads only. */
export type AdminMessageWidgetBlock =
  | {
      type: 'image';
      url: string;
      alt: string;
      aspect: 1.5;
    }
  | {
      type: 'text';
      style: AdminMessageWidgetTextStyle;
      text: string;
    }
  | {
      type: 'list';
      variant: 'rows';
      items: AdminMessageWidgetListItem[];
    };

/** The widget's single button: dismiss, or open an allow-listed rider page. */
export interface AdminMessageWidgetAction {
  kind: 'dismiss' | 'route';
  label: string;
  route?: string | null;
}

export interface AdminMessageWidget {
  schemaVersion: 1;
  primaryAction: AdminMessageWidgetAction;
  blocks: AdminMessageWidgetBlock[];
}

export interface AdminMessageWidgetImage {
  url: string;
  objectKey: string;
  width: number;
  height: number;
  sha256: string;
}

/** An app page a custom message push can open, from GET /admin/messages/routes. */
export interface AdminMessageAppRoute {
  path: string;
  label: string;
  group: string;
  /** Where the app's back button lands when opened from the notification; null when there is none. */
  backRoute: string | null;
  isTab: boolean;
  requiresActiveRide: boolean;
}

export interface AdminMessageRouteCatalog {
  rider: AdminMessageAppRoute[];
  driver: AdminMessageAppRoute[];
  /** Features:RiderWidgetMessagesEnabled; absent on older APIs. */
  riderWidgetEnabled?: boolean;
  /** Features:DriverWidgetMessagesEnabled; absent on older APIs. */
  driverWidgetEnabled?: boolean;
}

function toObjectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toStringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function toNullableStringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function toNumberValue(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function toBooleanValue(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function toOptionalBooleanValue(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function normalizeAdminMessageAppRoute(
  value: unknown,
): AdminMessageAppRoute | null {
  const record = toObjectRecord(value);
  if (!record) return null;
  const path = toNullableStringValue(record.path ?? record.Path);
  if (!path) return null;
  return {
    path,
    label: toStringValue(record.label ?? record.Label, path),
    group: toStringValue(record.group ?? record.Group),
    backRoute: toNullableStringValue(record.backRoute ?? record.BackRoute),
    isTab: toBooleanValue(record.isTab ?? record.IsTab),
    requiresActiveRide: toBooleanValue(
      record.requiresActiveRide ?? record.RequiresActiveRide,
    ),
  };
}

/**
 * Normalizes `GET /admin/messages/routes`, preserving explicit boolean flags
 * and leaving missing or non-boolean flags absent (`undefined`).
 */
export function normalizeAdminMessageRouteCatalog(
  value: unknown,
): AdminMessageRouteCatalog {
  const record = toObjectRecord(value);
  if (!record) {
    return { rider: [], driver: [] };
  }
  const rawRider = record.rider ?? record.Rider;
  const rawDriver = record.driver ?? record.Driver;
  const riderWidgetEnabled = toOptionalBooleanValue(
    record.riderWidgetEnabled ?? record.RiderWidgetEnabled,
  );
  const driverWidgetEnabled = toOptionalBooleanValue(
    record.driverWidgetEnabled ?? record.DriverWidgetEnabled,
  );
  return {
    rider: Array.isArray(rawRider)
      ? rawRider
          .map(normalizeAdminMessageAppRoute)
          .filter((route): route is AdminMessageAppRoute => route !== null)
      : [],
    driver: Array.isArray(rawDriver)
      ? rawDriver
          .map(normalizeAdminMessageAppRoute)
          .filter((route): route is AdminMessageAppRoute => route !== null)
      : [],
    ...(riderWidgetEnabled !== undefined ? { riderWidgetEnabled } : {}),
    ...(driverWidgetEnabled !== undefined ? { driverWidgetEnabled } : {}),
  };
}

function normalizeAdminMessageItem(value: unknown): AdminMessageItem | null {
  const record = toObjectRecord(value);
  if (!record) {
    return null;
  }

  const metadata = toObjectRecord(record.metadata ?? record.Metadata) ?? {};
  const messageId = toStringValue(record.messageId ?? record.MessageId);

  if (!messageId) {
    return null;
  }

  return {
    messageId,
    type: toStringValue(record.type ?? record.Type, 'admin_activity'),
    severity: toStringValue(record.severity ?? record.Severity, 'info'),
    title: toStringValue(record.title ?? record.Title),
    message: toStringValue(record.message ?? record.Message),
    route: toNullableStringValue(record.route ?? record.Route) ?? undefined,
    createdAt: toStringValue(record.createdAt ?? record.CreatedAt),
    postedByUserId: toNullableStringValue(
      record.postedByUserId ?? record.PostedByUserId,
    ),
    postedByName: toNullableStringValue(
      record.postedByName ?? record.PostedByName,
    ),
    postedByEmail: toNullableStringValue(
      record.postedByEmail ?? record.PostedByEmail,
    ),
    recipientCount: toNumberValue(
      record.recipientCount ?? record.RecipientCount,
    ),
    readCount: toNumberValue(record.readCount ?? record.ReadCount),
    readByOtherAdminsCount: toNumberValue(
      record.readByOtherAdminsCount ?? record.ReadByOtherAdminsCount,
    ),
    isReadByMe: toBooleanValue(record.isReadByMe ?? record.IsReadByMe),
    metadata,
  };
}

export function normalizeAdminMessagesResponse(
  value: unknown,
): AdminMessagesResponse {
  const record = toObjectRecord(value) ?? {};
  const rawItems = record.items ?? record.Items;
  const items = Array.isArray(rawItems)
    ? rawItems
        .map((item) => normalizeAdminMessageItem(item))
        .filter((item): item is AdminMessageItem => item !== null)
    : [];

  return {
    items,
    returned: toNumberValue(record.returned ?? record.Returned, items.length),
    offset: toNumberValue(record.offset ?? record.Offset),
    limit: toNumberValue(record.limit ?? record.Limit, items.length),
    total: toNumberValue(record.total ?? record.Total, items.length),
  };
}

function toCountValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

/** Returns null unless the core counts are present, so an older or unexpected response never fills the tiles. */
export function normalizeAdminMessageSummary(
  value: unknown,
): AdminMessageSummary | null {
  const record = toObjectRecord(value);
  if (!record) return null;
  const total = toCountValue(record.total ?? record.Total);
  const unread = toCountValue(record.unread ?? record.Unread);
  const urgent = toCountValue(record.urgent ?? record.Urgent);
  const system = toCountValue(record.system ?? record.System);
  if (total === null || unread === null || urgent === null || system === null) {
    return null;
  }
  return {
    total,
    unread,
    urgent,
    urgentUnread: toCountValue(record.urgentUnread ?? record.UrgentUnread) ?? 0,
    system,
    updatedAt: toNullableStringValue(record.updatedAt ?? record.UpdatedAt),
  };
}

function parseExclusionReasonList(
  value: unknown,
): AdminMessageExclusionReasonCount[] {
  if (Array.isArray(value)) {
    const out: AdminMessageExclusionReasonCount[] = [];
    for (const entry of value) {
      const item = toObjectRecord(entry);
      if (!item) continue;
      const reason = toNullableStringValue(
        item.reason ?? item.Reason ?? item.code ?? item.Code,
      );
      const count = toCountValue(item.count ?? item.Count);
      if (reason && count !== null && count > 0) {
        out.push({ reason, count });
      }
    }
    return out;
  }
  const map = toObjectRecord(value);
  if (map) {
    const out: AdminMessageExclusionReasonCount[] = [];
    for (const [reason, rawCount] of Object.entries(map)) {
      const count = toCountValue(rawCount);
      if (reason.trim() && count !== null && count > 0) {
        out.push({ reason: reason.trim(), count });
      }
    }
    return out;
  }
  return [];
}

/**
 * Normalizes a rate-app exclusion preview payload from the API.
 * Returns null when exclusion counts are absent (e.g. an older API build).
 */
export function normalizeAdminMessageCampaignPreview(
  value: unknown,
  fallbackSelectedCount?: number,
): AdminMessageCampaignPreview | null {
  const record = toObjectRecord(value);
  if (!record) return null;

  const excludedCount = toCountValue(
    record.excludedCount ?? record.ExcludedCount,
  );
  if (excludedCount === null) return null;

  const explicitEligible = toCountValue(
    record.eligibleCount ??
      record.EligibleCount ??
      record.recipientCount ??
      record.RecipientCount,
  );
  const totalRecipients = toCountValue(
    record.totalRecipients ?? record.TotalRecipients,
  );
  const baseRecipientCount =
    typeof fallbackSelectedCount === 'number' &&
    Number.isFinite(fallbackSelectedCount)
      ? fallbackSelectedCount
      : totalRecipients;
  const eligibleCount =
    explicitEligible !== null
      ? explicitEligible
      : baseRecipientCount !== null
        ? Math.max(0, baseRecipientCount - excludedCount)
        : 0;

  let reasons = parseExclusionReasonList(
    record.reasons ??
      record.Reasons ??
      record.excludedReasons ??
      record.ExcludedReasons ??
      record.exclusionReasons ??
      record.ExclusionReasons ??
      record.excludedByReason ??
      record.ExcludedByReason ??
      record.exclusions ??
      record.Exclusions,
  );

  if (reasons.length === 0) {
    const flatReasons: Array<[string, unknown]> = [
      [
        'positive',
        record.excludedPositiveCount ??
          record.ExcludedPositiveCount ??
          record.positiveExcludedCount ??
          record.PositiveExcludedCount,
      ],
      [
        'friction_cooldown',
        record.excludedFrictionCooldownCount ??
          record.ExcludedFrictionCooldownCount ??
          record.excludedFrictionCount ??
          record.ExcludedFrictionCount ??
          record.frictionCooldownExcludedCount ??
          record.FrictionCooldownExcludedCount,
      ],
      [
        'recent_rate_app',
        record.excludedRecentRateAppCount ??
          record.ExcludedRecentRateAppCount ??
          record.recentRateAppExcludedCount ??
          record.RecentRateAppExcludedCount ??
          record.cooldown90dExcludedCount ??
          record.Cooldown90dExcludedCount,
      ],
    ];
    reasons = flatReasons
      .map(([reason, raw]) => ({ reason, count: toCountValue(raw) }))
      .filter(
        (entry): entry is AdminMessageExclusionReasonCount =>
          entry.count !== null && entry.count > 0,
      );
  }

  return { eligibleCount, excludedCount, reasons };
}

/** Providers whose quota or wallet is exhausted (`GET admin/external-balances/alerts`). */
export interface ExternalBalanceAlerts {
  exhausted: number;
  providers: string[];
}

/** Returns null when `exhausted` is missing or invalid, so the sidebar badge stays hidden. */
export function normalizeExternalBalanceAlerts(
  value: unknown,
): ExternalBalanceAlerts | null {
  const record = toObjectRecord(value);
  if (!record) return null;
  const exhausted = toCountValue(record.exhausted ?? record.Exhausted);
  if (exhausted === null) return null;
  const rawProviders = record.providers ?? record.Providers;
  return {
    exhausted,
    providers: Array.isArray(rawProviders)
      ? rawProviders.filter(
          (provider): provider is string => typeof provider === 'string',
        )
      : [],
  };
}

export async function getSystemConfigurations(
  signal?: AbortSignal,
  scope?: AdminLoginRequestScope,
): Promise<SystemConfiguration[]> {
  const res = await api.get<SystemConfiguration[]>(
    '/admin/system-configurations',
    { signal, ...scope },
  );
  return res.data;
}

export type DriverPromotionKind = 'shortRidesChampion' | 'mostRides';
export type DriverPromotionStatus = 'draft' | 'scheduled' | 'active' | 'ended' | 'paused';

export type DriverPromotionAwardCadence = 'daily' | 'weekly' | 'monthly' | 'yearly';

interface DriverPromotionAwardTerms {
  awardCadence?: DriverPromotionAwardCadence | null;
  awardDay?: number | null;
  awardMonth?: number | null;
}

export interface DriverPromotionDefinition {
  awardCadenceEnabled?: boolean;
  kind: string;
  multipleWinnersEnabled?: boolean;
  displayName: string;
  keyPrefix: string;
  fields: { name: string; key: string; dataType: string }[];
  setupStatus: 'unconfigured' | 'configured' | 'invalid';
  managementAvailable: boolean;
  managementUnavailableReason: string | null;
  admissionStatus: 'enabled' | 'disabled';
  settlementStatus: 'held' | 'available';
  currentRevisionId: string | null;
  currentCampaignId: string | null;
  currentCampaignTitle: string | null;
  hasPastRevisions: boolean;
  actions: string[];
}

export interface DriverPromotionDefinitions {
  publicationPushAvailable?: boolean;
  sharedPreferences: {
    key: string;
    displayName: string;
    dataType: string;
    options: { value: string; label: string }[];
  }[];
  definitions: DriverPromotionDefinition[];
}

export const DRIVER_PROMOTION_DEFINITIONS_QUERY_KEY = ['adminDriverPromotionDefinitions'] as const;

export function getDriverPromotionDefinitionsQueryKey(
  adminId: string | undefined,
  loginSessionId: string | null,
) {
  return [...DRIVER_PROMOTION_DEFINITIONS_QUERY_KEY, adminId, loginSessionId] as const;
}

function validDriverPromotionDefinitions(data: DriverPromotionDefinitions): boolean {
  const optionalText = (value: unknown) => value === null || typeof value === 'string';
  return Array.isArray(data?.definitions) && Array.isArray(data.sharedPreferences) &&
    new Set(data.definitions.map((definition) => definition?.kind)).size === data.definitions.length &&
    data.definitions.every((definition) => definition &&
      typeof definition.kind === 'string' && definition.kind.length > 0 &&
      typeof definition.displayName === 'string' &&
      typeof definition.keyPrefix === 'string' &&
      Array.isArray(definition.fields) && definition.fields.every((field) => field &&
        typeof field.name === 'string' && typeof field.key === 'string' && typeof field.dataType === 'string') &&
      ['configured', 'unconfigured', 'invalid'].includes(definition.setupStatus) &&
      ['enabled', 'disabled'].includes(definition.admissionStatus) &&
      ['available', 'held'].includes(definition.settlementStatus) &&
      typeof definition.managementAvailable === 'boolean' && optionalText(definition.managementUnavailableReason) &&
      optionalText(definition.currentRevisionId) && optionalText(definition.currentCampaignId) &&
      optionalText(definition.currentCampaignTitle) && typeof definition.hasPastRevisions === 'boolean' &&
      Array.isArray(definition.actions) && definition.actions.every((action) => typeof action === 'string')) &&
    data.sharedPreferences.every((preference) => preference &&
      typeof preference.key === 'string' && typeof preference.displayName === 'string' &&
      typeof preference.dataType === 'string' && Array.isArray(preference.options) &&
      preference.options.every((option) => option && typeof option.value === 'string' && typeof option.label === 'string'));
}

export async function getDriverPromotionDefinitions(
  signal?: AbortSignal,
  scope?: AdminLoginRequestScope,
): Promise<DriverPromotionDefinitions> {
  const response = await api.get<DriverPromotionDefinitions>(
    '/admin/driver-promotions/definitions',
    { signal, ...scope },
  );
  if (!validDriverPromotionDefinitions(response.data)) {
    throw new Error('Campaign definitions are unavailable.');
  }
  return response.data;
}

export interface DriverPromotionCampaign extends DriverPromotionAwardTerms {
  awardCount?: number | null;
  firstSettlementLocal?: string | null;
  lastSettlementLocal?: string | null;
  campaignId: string;
  winnerCount?: number;
  kind: DriverPromotionKind;
  status: DriverPromotionStatus;
  title: string;
  description: string;
  icon: string | null;
  startsOn: string | null;
  endsOn: string | null;
  cutoffLocalTime: string | null;
  paymentLocalTime: string | null;
  exclusiveDistanceLimitMeters: number | null;
  minimumCompletedRides: number | null;
  rewardAmount: number | null;
  budgetAmount: number | null;
  postedAwards: number;
  creditedAmount: number;
  periodPostedAwards: number;
  periodCreditedAmount: number;
  revisionId: string | null;
  editable: boolean;
  enabled: boolean;
  pauseSettlement: boolean;
  announceEnabled?: boolean | null;
  notifyWinnerEnabled?: boolean | null;
  reportFareThresholdMwk?: number | null;
  reportAcceptanceMinutes?: number | null;
}

export interface DriverPromotionDraft extends DriverPromotionAwardTerms {
  campaignId: string;
  winnerCount?: number;
  title: string;
  description: string;
  icon: string | null;
  kind: DriverPromotionKind;
  enabled: boolean;
  pauseSettlement: boolean;
  startsOn: string;
  endsOn: string;
  cutoffLocalTime: string;
  paymentLocalTime: string;
  minimumCompletedRides: number;
  rewardAmount: number;
  budgetAmount: number;
  exclusiveDistanceLimitMeters?: number;
  announceEnabled?: boolean;
  notifyWinnerEnabled?: boolean;
  reportFareThresholdMwk?: number;
  reportAcceptanceMinutes?: number;
}

export type DriverPromotionSafetyAction = 'stop' | 'hold';

export interface DriverPromotionPreview {
  awardCount?: number | null;
  configChanges: PendingSystemConfigurationChange[];
  validationError: string | null;
  maximumLiabilityMwk: number | null;
  firstSettlementUtc: string | null;
  lastSettlementUtc: string | null;
  firstSettlementLocal: string | null;
  lastSettlementLocal: string | null;
  revisionId: string | null;
  publicationPush?: { title: string; body: string; audience: string } | null;
}

export async function previewDriverPromotion(
  draft: DriverPromotionDraft,
  expectedRevisionId: string | null,
  signal?: AbortSignal,
  scope?: AdminLoginRequestScope,
  sendPushWhenPublished = false,
): Promise<DriverPromotionPreview> {
  const response = await api.post<DriverPromotionPreview>(
    '/admin/driver-promotions/preview',
    { draft, expectedRevisionId, ...(sendPushWhenPublished ? { sendPushWhenPublished } : {}) },
    { signal, ...scope },
  );
  return response.data;
}

export async function getDriverPromotionCampaigns(
  params: { settledFrom?: string; settledThrough?: string },
  signal?: AbortSignal,
  scope?: AdminLoginRequestScope,
): Promise<DriverPromotionCampaign[]> {
  const response = await api.get<DriverPromotionCampaign[]>('/admin/driver-promotions', {
    params,
    signal,
    ...scope,
  });
  return response.data;
}

export async function previewDriverPromotionSafetyAction(
  kind: DriverPromotionKind,
  expectedRevisionId: string | null,
  action: DriverPromotionSafetyAction,
  signal?: AbortSignal,
  scope?: AdminLoginRequestScope,
): Promise<DriverPromotionPreview> {
  const response = await api.post<DriverPromotionPreview>(
    '/admin/driver-promotions/safety-preview',
    { kind, expectedRevisionId, action },
    { signal, ...scope },
  );
  return response.data;
}

export interface ShortRidesChampionPreview {
  isUnconfigured?: boolean;
  enabled: boolean;
  pauseSettlement: boolean;
  revisionId: string | null;
  validationError: string | null;
}

export async function getShortRidesChampionPreview(
  signal?: AbortSignal,
  scope?: AdminLoginRequestScope,
): Promise<ShortRidesChampionPreview> {
  const response = await api.get<ShortRidesChampionPreview>(
    '/admin/system-configurations/short-rides-champion/preview',
    { signal, ...scope },
  );
  return response.data;
}

export async function getConfigCatalogue(
  signal?: AbortSignal,
  scope?: AdminLoginRequestScope,
): Promise<ConfigCatalogueEntry[]> {
  const res = await api.get<ConfigCatalogueEntry[]>(
    '/admin/system-configurations/catalogue',
    { signal, ...scope },
  );
  return res.data;
}

export async function getSystemConfiguration(
  key: string,
): Promise<SystemConfiguration> {
  const res = await api.get<SystemConfiguration>(
    `/admin/system-configurations/${key}`,
  );
  // const res = await api.get<SystemConfiguration>('/admin/system-configurations/by-key', {
  //   params: { key }
  // });
  return res.data;
}

export async function getSystemConfigurationChangelog(
  key: string,
  signal?: AbortSignal,
  scope?: AdminLoginRequestScope,
): Promise<ConfigChangelogEntry[]> {
  const res = await api.get<ConfigChangelogEntry[]>(
    `/admin/system-configurations/${encodeURIComponent(key)}/changelog`,
    { signal, ...scope },
  );
  return res.data;
}

export async function createSystemConfiguration(
  dto: CreateUpdateSystemConfigurationDto,
): Promise<SystemConfiguration> {
  const res = await api.post<SystemConfiguration>(
    '/admin/system-configurations',
    dto,
  );
  return res.data;
}

export async function updateSystemConfiguration(
  key: string,
  dto: CreateUpdateSystemConfigurationDto,
): Promise<SystemConfiguration> {
  const res = await api.put<SystemConfiguration>(
    `/admin/system-configurations/${encodeURIComponent(key)}`,
    dto,
  );
  return res.data;
}

export async function deleteSystemConfiguration(key: string): Promise<void> {
  await api.delete(`/admin/system-configurations/${encodeURIComponent(key)}`);
}

/** Reference PDFs published to the private admin documentation bucket. */
export type AdminDocumentSlug = 'system-configs' | 'pricing-rules';

/** Short-lived presigned link; `sha256` identifies the exact PDF content. */
export interface AdminDocumentLink {
  slug: AdminDocumentSlug;
  title: string;
  sha256: string;
  bytes: number;
  publishedAt: string;
  url: string;
  expiresAt: string;
}

export async function getAdminDocumentLink(
  slug: AdminDocumentSlug,
): Promise<AdminDocumentLink> {
  const res = await api.get<AdminDocumentLink>(
    `/admin/documents/${encodeURIComponent(slug)}`,
  );
  return res.data;
}

/** A short-lived token for the Live Chat Worker. It is not an admin access token. */
export interface LiveChatSessionResponse {
  accessToken: string;
  expiresAt: string;
}

export interface LiveChatDirectoryEntry {
  id: string;
  name: string;
  role: 'admin' | 'super_admin';
}

/** Mints a new Live Chat token. Call it through the token cache in `src/live-chat`. */
export async function createLiveChatSession(): Promise<LiveChatSessionResponse> {
  const res = await api.post<LiveChatSessionResponse>(
    '/admin/live-chat/session',
  );
  return res.data;
}

export async function getLiveChatDirectory(): Promise<
  LiveChatDirectoryEntry[]
> {
  const res = await api.get<LiveChatDirectoryEntry[]>(
    '/admin/live-chat/directory',
  );
  return res.data;
}

const driverAppConfigurationKeys = {
  currentVersion: ['CurrentDriverAppVersion', 'current_driver_app_version'],
  minimumAndroid: [
    'MinimumDriverAppVersionAndroid',
    'min_driver_app_version_android',
  ],
  minimumIos: ['MinimumDriverAppVersionIos', 'min_driver_app_version_ios'],
  latestAndroid: [
    'LatestDriverAppVersionAndroid',
    'latest_driver_app_version_android',
  ],
  latestIos: ['LatestDriverAppVersionIos', 'latest_driver_app_version_ios'],
  enforceMinimum: ['EnforceMinimumDriverVersion', 'enforce_min_driver_version'],
  updateMessage: [
    'DriverVersionUpdateMessage',
    'driver_version_update_message',
  ],
  androidDownloadUrl: [
    'DriverAppAndroidDownloadUrl',
    'driver_app_android_download_url',
  ],
  iosDownloadUrl: ['DriverAppIosDownloadUrl', 'driver_app_ios_download_url'],
} as const;

function getDriverAppConfigurationValue(
  configs: SystemConfiguration[],
  keys: readonly [canonical: string, legacy: string],
): string | undefined {
  return (
    configs.find((config) => config.key === keys[0])?.value ??
    configs.find((config) => config.key === keys[1])?.value
  );
}

async function updateDriverAppConfiguration(
  keys: readonly [canonical: string, legacy: string],
  value: string,
  description: string,
  dataType = 'string',
): Promise<void> {
  const dto: CreateUpdateSystemConfigurationDto = {
    key: keys[0],
    value,
    description,
    dataType,
    isActive: true,
  };

  try {
    await updateSystemConfiguration(keys[0], dto);
  } catch {
    await updateSystemConfiguration(keys[1], {
      ...dto,
      key: keys[1],
    });
  }
}

/** Reads `enforcementMode`, or derives it from the legacy `enforceMinVersion` flag on older APIs. */
export function resolveDriverAppEnforcementMode(
  policy: Pick<DriverAppVersionPolicy, 'enforcementMode' | 'enforceMinVersion'>,
): DriverAppEnforcementMode {
  const mode = String(policy.enforcementMode ?? '').toLowerCase();
  if (mode === 'strict' || mode === 'loose') return mode;
  return policy.enforceMinVersion ? 'strict' : 'loose';
}

function withDriverAppEnforcementMode(
  policy: DriverAppVersionPolicy,
): DriverAppVersionPolicy {
  const enforcementMode = resolveDriverAppEnforcementMode(policy);
  return {
    ...policy,
    enforcementMode,
    enforceMinVersion: enforcementMode === 'strict',
  };
}

/** Live outdated-driver counts. Resolves to null when the API has no status endpoint (older API). */
export async function getDriverAppVersionPolicyStatus(): Promise<DriverAppVersionPolicyStatus | null> {
  try {
    const res = await api.get<DriverAppVersionPolicyStatus>(
      '/admin/system-configurations/driver-app-version-policy/status',
    );
    const data = res.data;
    if (!data || typeof data.outdatedAndroid !== 'number') return null;
    return data;
  } catch {
    return null;
  }
}

export async function getDriverAppVersionPolicy(): Promise<DriverAppVersionPolicy> {
  try {
    const res = await api.get<DriverAppVersionPolicy>(
      '/admin/system-configurations/driver-app-version-policy',
    );
    return withDriverAppEnforcementMode(res.data);
  } catch {
    // Fallback if dedicated endpoint is pending backend update
    const configs = await getSystemConfigurations();
    const current = getDriverAppConfigurationValue(
      configs,
      driverAppConfigurationKeys.currentVersion,
    );
    if (!current?.trim()) {
      throw new Error('CurrentDriverAppVersion is not configured.');
    }
    const minAndroid =
      getDriverAppConfigurationValue(
        configs,
        driverAppConfigurationKeys.minimumAndroid,
      ) || current;
    const minIos =
      getDriverAppConfigurationValue(
        configs,
        driverAppConfigurationKeys.minimumIos,
      ) || current;
    const latestAndroid =
      getDriverAppConfigurationValue(
        configs,
        driverAppConfigurationKeys.latestAndroid,
      ) || current;
    const latestIos =
      getDriverAppConfigurationValue(
        configs,
        driverAppConfigurationKeys.latestIos,
      ) || current;
    const enforce =
      getDriverAppConfigurationValue(
        configs,
        driverAppConfigurationKeys.enforceMinimum,
      )?.toLowerCase() !== 'false';
    const message =
      getDriverAppConfigurationValue(
        configs,
        driverAppConfigurationKeys.updateMessage,
      ) || 'Please update your Ecoride Driver App to continue accepting rides.';
    const androidUrl =
      getDriverAppConfigurationValue(
        configs,
        driverAppConfigurationKeys.androidDownloadUrl,
      ) ||
      'https://play.google.com/store/apps/details?id=com.computemore.ecoridedriver';
    const iosUrl =
      getDriverAppConfigurationValue(
        configs,
        driverAppConfigurationKeys.iosDownloadUrl,
      ) || 'https://apps.apple.com/za/app/ecoride-driver/id6765518718';

    return {
      currentVersion: current,
      minVersionAndroid: minAndroid,
      minVersionIos: minIos,
      latestVersionAndroid: latestAndroid,
      latestVersionIos: latestIos,
      enforceMinVersion: enforce,
      enforcementMode: enforce ? 'strict' : 'loose',
      mandatoryUpdateMessage: message,
      androidDownloadUrl: androidUrl,
      iosDownloadUrl: iosUrl,
    };
  }
}

export async function updateDriverAppVersionPolicy(
  input: DriverAppVersionPolicy,
): Promise<DriverAppVersionPolicy> {
  // Send both fields: `enforcementMode` for the new API, `enforceMinVersion` for older ones.
  const policy = withDriverAppEnforcementMode(input);
  try {
    const res = await api.put<DriverAppVersionPolicy>(
      '/admin/system-configurations/driver-app-version-policy',
      policy,
    );
    return withDriverAppEnforcementMode({ ...policy, ...res.data });
  } catch (error) {
    // A validation rejection (for example an unparsable minimum version) must reach the form,
    // not be retried through the legacy keys.
    if (
      axios.isAxiosError(error) &&
      (error.response?.status === 400 || error.response?.status === 422)
    ) {
      throw error;
    }
    // Mixed-deployment fallback: canonical keys first, legacy aliases only if
    // the older API cannot resolve the new route key yet.
    await updateDriverAppConfiguration(
      driverAppConfigurationKeys.currentVersion,
      policy.currentVersion,
      'Current standard driver app release version reference',
    );
    await updateDriverAppConfiguration(
      driverAppConfigurationKeys.minimumAndroid,
      policy.minVersionAndroid,
      'Minimum required Android app version for drivers',
    );
    await updateDriverAppConfiguration(
      driverAppConfigurationKeys.minimumIos,
      policy.minVersionIos,
      'Minimum required iOS app version for drivers',
    );
    if (policy.latestVersionAndroid) {
      await updateDriverAppConfiguration(
        driverAppConfigurationKeys.latestAndroid,
        policy.latestVersionAndroid,
        'Latest released Android app version for drivers',
      );
    }
    if (policy.latestVersionIos) {
      await updateDriverAppConfiguration(
        driverAppConfigurationKeys.latestIos,
        policy.latestVersionIos,
        'Latest released iOS app version for drivers',
      );
    }
    await updateDriverAppConfiguration(
      driverAppConfigurationKeys.enforceMinimum,
      policy.enforceMinVersion ? 'true' : 'false',
      'Whether to enforce minimum driver app version gate strictly',
      'bool',
    );
    if (policy.mandatoryUpdateMessage) {
      await updateDriverAppConfiguration(
        driverAppConfigurationKeys.updateMessage,
        policy.mandatoryUpdateMessage,
        'Mandatory update notification text displayed to drivers on outdated versions',
      );
    }
    if (policy.androidDownloadUrl) {
      await updateDriverAppConfiguration(
        driverAppConfigurationKeys.androidDownloadUrl,
        policy.androidDownloadUrl,
        'Download link for Android Driver APK / Play Store',
      );
    }
    if (policy.iosDownloadUrl) {
      await updateDriverAppConfiguration(
        driverAppConfigurationKeys.iosDownloadUrl,
        policy.iosDownloadUrl,
        'Download link for iOS Driver App / App Store',
      );
    }
    return policy;
  }
}

// Server load, contract version 1 in ecoridemw/ecoride#760.
const SERVER_LOAD_METRICS: readonly ServerLoadMetric[] = [
  'memory',
  'swap',
  'processor',
  'disk',
  'connections',
  'opening',
  'requests',
  'slow',
  'errors',
  'phones',
];

type ServerLoadRecord = Record<string, unknown>;

function serverLoadRecord(value: unknown): ServerLoadRecord {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as ServerLoadRecord)
    : {};
}

/** A figure or `null`. A missing figure never becomes 0. */
function serverLoadNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function serverLoadTime(value: unknown): string | null {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
    ? value
    : null;
}

/** The records of a list that have a readable time. */
function serverLoadList<T>(
  value: unknown,
  map: (record: ServerLoadRecord, at: string) => T,
): T[] {
  return (Array.isArray(value) ? value : []).flatMap((entry) => {
    const record = serverLoadRecord(entry);
    const at = serverLoadTime(record.at);
    return at ? [map(record, at)] : [];
  });
}

function serverLoadFigures<K extends string, T>(
  keys: readonly K[],
  value: unknown,
  map: (entry: unknown) => T,
): Record<K, T> {
  const record = serverLoadRecord(value);
  return Object.fromEntries(
    keys.map((key) => [key, map(record[key])]),
  ) as Record<K, T>;
}

function serverLoadPoint(
  record: ServerLoadRecord,
  at: string,
): ServerLoadPoint {
  return {
    ...serverLoadFigures(SERVER_LOAD_METRICS, record, serverLoadNumber),
    at,
    missingMinutes: serverLoadNumber(record.missingMinutes) ?? 0,
    failed: serverLoadNumber(record.failed),
  };
}

/** The causes that this page knows, in the order of the contract. */
function serverLoadCauses(value: unknown): ServerLoadCause[] {
  const causes: unknown[] = Array.isArray(value) ? value : [];
  return (['full', 'timeout', 'refused', 'pool'] as const).filter((cause) =>
    causes.includes(cause),
  );
}

function serverLoadLimit(value: unknown): ServerLoadLimit | null {
  const record = serverLoadRecord(value);
  const high = serverLoadNumber(record.high);
  const critical = serverLoadNumber(record.critical);
  if (high === null || critical === null) return null;
  return { worse: record.worse === 'low' ? 'low' : 'high', high, critical };
}

/**
 * Maps the answer. It throws when the answer is not a server load, so that a
 * page of a proxy or a broken answer shows as a failure and never as "fine".
 */
export function normalizeServerLoad(
  raw: unknown,
  range: ServerLoadRange,
): ServerLoad {
  const record = serverLoadRecord(raw);
  const now = serverLoadTime(record.now);
  const from = serverLoadTime(record.from);
  const state = (['measuring', 'stopped', 'none'] as const).find(
    (entry) => entry === record.state,
  );
  if (!now || !from || !state || !Array.isArray(record.points)) {
    throw new Error('The server load answer is not complete.');
  }
  return {
    range,
    bucketMinutes:
      serverLoadNumber(record.bucketMinutes) ??
      { hour: 1, day: 5, week: 60 }[range],
    now,
    from,
    state,
    lastMeasuredAt: serverLoadTime(record.lastMeasuredAt),
    staleAfterMinutes: serverLoadNumber(record.staleAfterMinutes) ?? 3,
    historyAvailable: record.historyAvailable !== false,
    sizes: serverLoadFigures(
      ['memory', 'swap', 'disk', 'connections'],
      record.sizes,
      serverLoadNumber,
    ),
    usual: serverLoadFigures(
      ['requests', 'phones'],
      record.usual,
      serverLoadNumber,
    ),
    limits: serverLoadFigures(
      SERVER_LOAD_METRICS,
      record.limits,
      serverLoadLimit,
    ),
    recent: serverLoadList(record.recent, serverLoadPoint),
    points: serverLoadList(record.points, serverLoadPoint),
    outages: serverLoadList(record.outages, (outage, at) => ({
      at,
      minutes: serverLoadNumber(outage.minutes) ?? 1,
      ongoing: outage.ongoing === true,
      openingSeconds: serverLoadNumber(outage.openingSeconds),
      failed: serverLoadNumber(outage.failed),
      errors: serverLoadNumber(outage.errors),
      causes: serverLoadCauses(outage.causes),
    })),
    outageCount: serverLoadNumber(record.outageCount) ?? 0,
    currentCauses: serverLoadCauses(record.currentCauses),
    days: serverLoadList(record.days, (day, at) => ({
      at,
      outages: serverLoadNumber(day.outages) ?? 0,
      measuredMinutes: serverLoadNumber(day.measuredMinutes) ?? 0,
      missingMinutes: serverLoadNumber(day.missingMinutes) ?? 0,
    })),
  };
}

export async function getServerLoad(
  range: ServerLoadRange,
  signal?: AbortSignal,
): Promise<ServerLoad> {
  const res = await api.get<unknown>('/admin/server-load', {
    params: { range },
    signal,
  });
  return normalizeServerLoad(res.data, range);
}

// Service status (ecoridemw.com/status), contract in ecoridemw/ecoride#634.
const SERVICE_STATUS_PATH = '/admin/system-configurations/service-status';

const SERVICE_STATUS_SEVERITY: readonly ServiceStatusLevel[] = [
  'operational',
  'maintenance',
  'degraded',
  'partial_outage',
  'major_outage',
];
const SERVICE_STATUS_IMPACTS: readonly ServiceStatusImpact[] = [
  'degraded',
  'partial_outage',
  'major_outage',
  'maintenance',
];
const SERVICE_STATUS_STATES: readonly ServiceStatusState[] = [
  'investigating',
  'identified',
  'monitoring',
  'resolved',
  'scheduled',
  'in_progress',
  'completed',
];

function serviceStatusRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function serviceStatusText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function serviceStatusEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T | null {
  const text = serviceStatusText(value)?.toLowerCase();
  return allowed.find((entry) => entry === text) ?? null;
}

function serviceStatusList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function newestFirst(a: string | null, b: string | null): number {
  return (Date.parse(b ?? '') || 0) - (Date.parse(a ?? '') || 0);
}

function normalizeServiceStatusUpdate(raw: unknown): ServiceStatusUpdate | null {
  const record = serviceStatusRecord(raw);
  const id = serviceStatusText(record?.id);
  const state = serviceStatusEnum(record?.state, SERVICE_STATUS_STATES);
  const createdAt = serviceStatusText(record?.createdAt);
  if (!record || !id || !state || !createdAt) return null;
  return {
    id,
    state,
    message: serviceStatusText(record.message) ?? '',
    createdAt,
  };
}

function normalizeServiceStatusIncident(
  raw: unknown,
): ServiceStatusIncident | null {
  const record = serviceStatusRecord(raw);
  const id = serviceStatusText(record?.id);
  const kind = serviceStatusEnum(record?.kind, ['incident', 'maintenance']);
  if (!record || !id || !kind) return null;
  // States and impacts must belong to the item's kind (docs/api/ServiceStatus.md).
  const states: readonly ServiceStatusState[] =
    kind === 'maintenance'
      ? ['scheduled', 'in_progress', 'completed']
      : ['investigating', 'identified', 'monitoring', 'resolved'];
  const impacts: readonly ServiceStatusImpact[] =
    kind === 'maintenance'
      ? SERVICE_STATUS_IMPACTS
      : ['degraded', 'partial_outage', 'major_outage'];
  const impact = serviceStatusEnum(record.impact, impacts);
  const state = serviceStatusEnum(record.state, states);
  if (!impact || !state) return null;
  const keys = serviceStatusList(record.componentKeys).filter(
    (key): key is string => typeof key === 'string',
  );
  const updates = serviceStatusList(record.updates)
    .map(normalizeServiceStatusUpdate)
    .filter(
      (update): update is ServiceStatusUpdate =>
        update !== null && states.includes(update.state),
    )
    .sort((a, b) => newestFirst(a.createdAt, b.createdAt));
  return {
    id,
    title: serviceStatusText(record.title) ?? 'Untitled',
    kind,
    impact,
    state,
    componentKeys: keys,
    scheduledStart: serviceStatusText(record.scheduledStart),
    scheduledEnd: serviceStatusText(record.scheduledEnd),
    startedAt: serviceStatusText(record.startedAt),
    resolvedAt: serviceStatusText(record.resolvedAt),
    createdAt: serviceStatusText(record.createdAt),
    updates,
  };
}

const SERVICE_STATUS_UNREADABLE = 'Could not read the service status.';

function readServiceStatusComponent(entry: unknown): ServiceStatusComponent {
  const component = serviceStatusRecord(entry);
  const key = serviceStatusText(component?.key);
  const status = serviceStatusEnum(component?.status, SERVICE_STATUS_SEVERITY);
  // A missing status or visibility must not turn into "operational" or "public".
  if (
    !component ||
    !key ||
    !status ||
    typeof component.isPublic !== 'boolean' ||
    typeof component.sortOrder !== 'number' ||
    !Number.isFinite(component.sortOrder)
  ) {
    throw new UserFacingError(SERVICE_STATUS_UNREADABLE);
  }
  return {
    key,
    name: serviceStatusText(component.name) ?? key,
    description: serviceStatusText(component.description) ?? '',
    sortOrder: component.sortOrder,
    isPublic: component.isPublic,
    status,
  };
}

/**
 * Maps `AdminServiceStatusResponse` (docs/api/ServiceStatus.md in the API) onto our types.
 * Open items are `activeIncidents` followed by `scheduledMaintenance`. A response without a
 * known `overall`, without the four lists, or with a component missing its status,
 * visibility or order, is refused. Malformed incidents (unknown kind, or an impact or state
 * that does not belong to the kind) and updates are dropped rather than shown.
 */
export function normalizeServiceStatusOverview(
  raw: unknown,
): AdminServiceStatusOverview {
  const record = serviceStatusRecord(raw);
  const overall = serviceStatusEnum(record?.overall, SERVICE_STATUS_SEVERITY);
  if (
    !record ||
    !overall ||
    !Array.isArray(record.components) ||
    !Array.isArray(record.activeIncidents) ||
    !Array.isArray(record.scheduledMaintenance) ||
    !Array.isArray(record.history)
  ) {
    throw new UserFacingError(SERVICE_STATUS_UNREADABLE);
  }
  const components = record.components
    .map(readServiceStatusComponent)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const toIncidents = (entries: unknown[]) =>
    entries
      .map(normalizeServiceStatusIncident)
      .filter((entry): entry is ServiceStatusIncident => entry !== null);
  return {
    overall,
    components,
    openIncidents: toIncidents([
      ...record.activeIncidents,
      ...record.scheduledMaintenance,
    ]),
    history: toIncidents(record.history).sort((a, b) =>
      newestFirst(a.resolvedAt ?? a.createdAt, b.resolvedAt ?? b.createdAt),
    ),
  };
}

export async function getAdminServiceStatus(): Promise<AdminServiceStatusOverview> {
  const res = await api.get<unknown>(SERVICE_STATUS_PATH);
  return normalizeServiceStatusOverview(res.data);
}

export async function createServiceStatusIncident(
  input: CreateServiceStatusIncidentRequest,
): Promise<void> {
  await api.post(`${SERVICE_STATUS_PATH}/incidents`, input);
}

export async function addServiceStatusUpdate(
  incidentId: string,
  input: AddServiceStatusUpdateRequest,
): Promise<void> {
  await api.post(
    `${SERVICE_STATUS_PATH}/incidents/${encodeURIComponent(incidentId)}/updates`,
    input,
  );
}

/** Super admins only. */
export async function updateServiceStatusComponents(
  input: UpdateServiceStatusComponentsRequest,
): Promise<void> {
  await api.put(`${SERVICE_STATUS_PATH}/components`, input);
}

export async function getGoogleMapsPlatformLimits(
  refresh = false,
  signal?: AbortSignal,
): Promise<GoogleMapsPlatformLimitsResponse> {
  const res = await api.get<GoogleMapsPlatformLimitsResponse>(
    '/admin/system-configurations/google-maps-limits',
    {
      params: { refresh },
      signal,
    },
  );
  return res.data;
}

export async function getResendUsage(
  refresh = false,
  signal?: AbortSignal,
): Promise<ResendUsage> {
  const response = await api.get<ResendUsage>(
    '/admin/external-balances/resend',
    { params: { refresh }, signal },
  );
  return response.data;
}

export async function getExternalBalanceAlerts(
  signal?: AbortSignal,
): Promise<ExternalBalanceAlerts | null> {
  const response = await api.get<unknown>('/admin/external-balances/alerts', {
    signal,
  });
  return normalizeExternalBalanceAlerts(response.data);
}

export class ConfirmSystemChangesAuthError extends Error {
  constructor() {
    super('Could not verify your session. Changes were not submitted. Try again.');
  }
}

export const settingsConfirmationEnabled =
  import.meta.env.VITE_ADMIN_SETTINGS_CONFIRMATION_ENABLED === 'true';
const settingsConfirmationPath = '/admin/system-configurations/confirm-changes';
export const QA_DUMMY_USER_PAIRS_KEY = 'Qa:DummyUserPairs';
export const QA_DUMMY_USERS_ENABLED_KEY = 'Qa:DummyUsersEnabled';

export function requiresKeyedConfirmation(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  return normalized === QA_DUMMY_USER_PAIRS_KEY.toLowerCase() ||
    normalized === QA_DUMMY_USERS_ENABLED_KEY.toLowerCase();
}

export class SettingsConfirmationUnavailableError extends Error {
  constructor() {
    super('Settings confirmation is unavailable. Try again when the service is ready.');
  }
}

export async function checkSettingsConfirmationCapability(
  adminLoginSessionId: string | null,
  signal?: AbortSignal,
) {
  if (!settingsConfirmationEnabled) return false;
  const scope = {
    adminLoginSessionId,
    skipAuthRetry: true,
    signal,
    params: { check: createRequestId() },
  };
  const { status, data } = await api.get<{ attemptResolution?: boolean }>(
    `${settingsConfirmationPath}/capability`, scope,
  );
  return status === 200 && data?.attemptResolution === true;
}

export type SettingsConfirmationOutcome = 'committed' | 'closed' | 'pending';

export async function resolveSettingsConfirmation(
  attemptId: string,
  adminLoginSessionId: string | null,
  signal: AbortSignal,
): Promise<SettingsConfirmationOutcome> {
  await getValidAdminAccessToken(false, adminLoginSessionId);
  const scope = { adminLoginSessionId, skipAuthRetry: true, signal };
  const { status, data } = await api.post<{ attemptId?: string; status?: string }>(
    `${settingsConfirmationPath}/resolve`, { attemptId }, scope,
  );
  if (data?.attemptId === attemptId) {
    if (status === 202 && data.status === 'pending') return 'pending';
    if (status === 200 && (data.status === 'committed' || data.status === 'closed')) return data.status;
  }
  throw new SettingsConfirmationUnavailableError();
}

export async function prepareSettingsConfirmation(adminLoginSessionId: string | null) {
  try {
    await getValidAdminAccessToken(false, adminLoginSessionId);
  } catch {
    throw new ConfirmSystemChangesAuthError();
  }
  if (settingsConfirmationEnabled &&
    !await checkSettingsConfirmationCapability(adminLoginSessionId).catch(() => false)) {
    throw new SettingsConfirmationUnavailableError();
  }
}

export async function confirmSystemChanges(
  payload: ConfirmSystemChangesRequest,
  adminLoginSessionId: string | null,
  reservation: SettingsReservation,
  isCurrent: () => boolean,
): Promise<ConfirmSystemChangesResponse> {
  const attemptId = reservation.legacy ? undefined : reservation.attemptId;
  if (
    settingsConfirmationEnabled !== (attemptId !== undefined) ||
    (attemptId === undefined && payload.configChanges.some(({ key }) => requiresKeyedConfirmation(key)))
  ) {
    throw new SettingsConfirmationUnavailableError();
  }
  const transport = axios.getAdapter(api.defaults.adapter);
  const options = {
    adminLoginSessionId,
    skipAuthRetry: true,
    observeDispatchedConfirmation: true,
    adapter: async (config: InternalAxiosRequestConfig) => {
      if (!await hasSettingsReservation(reservation) || !isCurrent()) {
        throw new ConfirmSystemChangesAuthError();
      }
      const session = readStoredAdminSession();
      if (!session || session.loginSessionId !== adminLoginSessionId) {
        throw new ConfirmSystemChangesAuthError();
      }
      setAuthorizationHeader(config, session.accessToken);
      return transport(config);
    },
  };
  const res = await api.post<ConfirmSystemChangesResponse>(
    settingsConfirmationPath,
    attemptId === undefined ? payload : { ...payload, attemptId },
    options,
  );
  if (res.status !== 200 || !Array.isArray(res.data?.appliedSummaries) || res.data.conflictCount !== 0) {
    throw new SettingsConfirmationUnavailableError();
  }
  return res.data;
}

export async function getAdminMessages(
  limit = 100,
  offset = 0,
): Promise<AdminMessagesResponse> {
  const res = await api.get<AdminMessagesResponse>('/admin/messages', {
    params: { limit, offset },
  });
  return normalizeAdminMessagesResponse(res.data);
}

export interface PendingApprovalsReminderResponse {
  emailId: string;
  recipientCount: number;
  status: 'queued';
}

export async function sendPendingApprovalsReminder(
  requestId = createRequestId(),
): Promise<PendingApprovalsReminderResponse> {
  try {
    const response = await api.post<PendingApprovalsReminderResponse>(
      '/admin/operations/pending-approvals-reminder',
      { requestId },
    );
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 409) {
      throw toApiError(error, 'Operations email is not configured.');
    }
    throw new UserFacingError(
      'Could not queue the operations reminder. Please try again.',
    );
  }
}

/** Pending Approvals item kinds that can be assigned to an actor. */
export type ApprovalAssignmentKind =
  | 'driver_registration'
  | 'compliance_document'
  | 'corporate_enrolment'
  | 'vehicle_request';

/** Advisory follow-up owner of a pending item. Any admin can still approve or reject it. */
export interface PendingApprovalAssignment {
  itemKind: ApprovalAssignmentKind;
  itemId: string;
  assigneeUserId: string;
  assigneeName: string;
  assignedByUserId: string;
  assignedByName: string;
  assignedAt: string;
}

export interface ApprovalAssignmentActor {
  id: string;
  fullName: string;
  adminRole: 'admin' | 'super_admin';
}

export interface AssignPendingApprovalsResult {
  assignedCount: number;
  unassignedCount: number;
  emailQueued: boolean;
  emailId?: string | null;
}

export async function getPendingApprovalAssignments(
  kind: ApprovalAssignmentKind,
): Promise<PendingApprovalAssignment[]> {
  const response = await api.get<PendingApprovalAssignment[]>(
    '/admin/approval-assignments',
    { params: { kind } },
  );
  return response.data;
}

export async function getApprovalAssignmentActors(
  kind: ApprovalAssignmentKind,
): Promise<ApprovalAssignmentActor[]> {
  const response = await api.get<ApprovalAssignmentActor[]>(
    '/admin/approval-assignments/actors',
    { params: { kind } },
  );
  return response.data;
}

/** Assigns the items to `assigneeUserId`, or unassigns them when it is null. */
export async function assignPendingApprovals({
  kind,
  itemIds,
  assigneeUserId,
  requestId = createRequestId(),
}: {
  kind: ApprovalAssignmentKind;
  itemIds: string[];
  assigneeUserId: string | null;
  requestId?: string;
}): Promise<AssignPendingApprovalsResult> {
  try {
    const response = await api.post<AssignPendingApprovalsResult>(
      '/admin/approval-assignments',
      { requestId, kind, itemIds, assigneeUserId },
    );
    return response.data;
  } catch (error) {
    throw toApiError(
      error,
      'Could not update the assignment. Please try again.',
    );
  }
}

export async function getAdminUnreadMessageCount(): Promise<AdminCountResponse> {
  const res = await api.get<AdminCountResponse>('/admin/messages/unread-count');
  return res.data;
}

export async function getAdminMessageSummary(
  signal?: AbortSignal,
): Promise<AdminMessageSummary | null> {
  const res = await api.get<unknown>('/admin/messages/summary', { signal });
  return normalizeAdminMessageSummary(res.data);
}

export interface AfricasTalkingBalance {
  balance: string;
  currency: string;
  amount: number;
  isConfigured: boolean;
  isLive: boolean;
  status: 'active' | 'not_configured' | 'mock' | 'error' | string;
  checkedAt: string;
}

export async function getAfricasTalkingBalance(
  refresh = false,
): Promise<AfricasTalkingBalance> {
  const res = await api.get<AfricasTalkingBalance>(
    '/admin/messages/africas-talking-balance',
    {
      params: { refresh },
    },
  );
  return res.data;
}

export interface SmsUsageActivity {
  sends: { id: string; sentAtUtc: string }[];
  nextCursor: string | null;
  trackingStartedAtUtc: string | null;
}

export async function getSmsUsageActivity(
  fromUtc: string,
  toUtc: string,
  cursor?: string,
  signal?: AbortSignal,
): Promise<SmsUsageActivity> {
  const res = await api.get<SmsUsageActivity>(
    '/admin/external-balances/sms-activity',
    {
      params: { fromUtc, toUtc, cursor },
      signal,
    },
  );
  return res.data;
}

export async function markAdminMessageRead(
  messageId: string,
): Promise<AdminMessageReadResult> {
  const res = await api.post<AdminMessageReadResult>(
    `/admin/messages/${encodeURIComponent(messageId)}/read`,
  );
  return res.data;
}

export async function markAllAdminMessagesRead(): Promise<AdminMessageReadAllResult> {
  const res = await api.post<AdminMessageReadAllResult>(
    '/admin/messages/read-all',
  );
  return res.data;
}

/** Most user ids `getAdminMessageRecipients` accepts in one `ids` lookup. */
export const ADMIN_MESSAGE_RECIPIENT_IDS_PER_REQUEST = 150;

/**
 * Lists message recipients of one app. With `ids` (at most
 * `ADMIN_MESSAGE_RECIPIENT_IDS_PER_REQUEST` user ids) the API returns every
 * matching recipient of that app in one page, inactive ones included, and
 * ignores `page`, `pageSize` and `includeInactive`; unknown ids are absent.
 */
export async function getAdminMessageRecipients(params: {
  audience: 'driver' | 'rider';
  search?: string;
  includeInactive?: boolean;
  page?: number;
  pageSize?: number;
  ids?: string[];
}): Promise<AdminMessageRecipientsResponse> {
  const res = await api.get<AdminMessageRecipientsResponse>(
    '/admin/messages/recipients',
    // ASP.NET binds repeated `ids=a&ids=b`; the default `ids[]=a` binds as null
    // and would return the normal paged audience instead.
    { params, paramsSerializer: { indexes: null } },
  );
  return res.data;
}

export async function getAdminMessageRoutes(): Promise<AdminMessageRouteCatalog> {
  const res = await api.get<unknown>('/admin/messages/routes');
  return normalizeAdminMessageRouteCatalog(res.data);
}

/** Uploads a cropped, compressed rider widget image; the API re-encodes it as WebP in R2. */
export async function uploadAdminMessageWidgetImage(
  image: File,
): Promise<AdminMessageWidgetImage> {
  const form = new FormData();
  form.append('image', image);
  try {
    return (
      await api.post<AdminMessageWidgetImage>(
        '/admin/messages/widget-images',
        form,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        },
      )
    ).data;
  } catch (error) {
    throw toApiError(error, 'Unable to upload this image.');
  }
}

export async function getAdminMessageCampaigns(
  page = 1,
  pageSize = 50,
  sortBy = 'created_at',
  sortOrder = 'desc',
): Promise<AdminMessageCampaignListResponse> {
  const res = await api.get<AdminMessageCampaignListResponse>(
    '/admin/messages/campaigns',
    {
      params: { page, pageSize, sortBy, sortOrder },
    },
  );
  return res.data;
}

export async function getAdminMessageCampaign(
  campaignId: string,
): Promise<AdminMessageCampaignDetail> {
  const res = await api.get<AdminMessageCampaignDetail>(
    `/admin/messages/campaigns/${encodeURIComponent(campaignId)}`,
  );
  return res.data;
}

export async function createAdminMessageCampaign(
  request: CreateAdminMessageCampaignRequest,
): Promise<AdminMessageCampaign> {
  try {
    const res = await api.post<AdminMessageCampaign>(
      '/admin/messages/campaigns',
      request,
    );
    return res.data;
  } catch (error) {
    throw toApiError(error, 'Unable to queue this message campaign.');
  }
}

/**
 * Previews eligible and excluded recipients (with reasons) for a campaign.
 * Returns null when the API does not yet expose the preview endpoint or omits exclusion counts.
 */
export async function previewAdminMessageCampaign(
  request: PreviewAdminMessageCampaignRequest,
  signal?: AbortSignal,
): Promise<AdminMessageCampaignPreview | null> {
  const payload = {
    recipients: request.recipients,
    excludePositiveReviewUsers: request.excludePositiveReviewUsers,
    excludeFrictionCooldownUsers: request.excludeFrictionCooldownUsers,
    ...(request.excludeRecentRateAppDays !== undefined
      ? { excludeRecentRateAppDays: request.excludeRecentRateAppDays }
      : {}),
  };
  try {
    const res = await api.post<unknown>(
      '/admin/messages/rate-app/preview',
      payload,
      { signal },
    );
    return normalizeAdminMessageCampaignPreview(
      res.data,
      request.recipients.length,
    );
  } catch (error) {
    const status = (error as { response?: { status?: number } })?.response
      ?.status;
    if (status === 404 || status === 405 || status === 501) {
      return null;
    }
    throw toApiError(error, 'Unable to preview recipient exclusions.');
  }
}

// =====================================================
// Pricing Rules
// =====================================================

export interface PricingRule {
  id: string;
  rideType: string;
  baseFare: number;
  perKmRate: number;
  perMinuteRate: number;
  minimumFare: number;
  surgeMultiplier: number;
  luxuryMarkupPercent: number;
  // Percent of the subtotal added per intermediate stop; an older API omits it.
  stopSurchargePercent?: number | null;
  isActive: boolean;
  effectiveFrom: string;
  effectiveUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUpdatePricingRuleDto {
  rideType: string;
  baseFare: number;
  perKmRate: number;
  perMinuteRate: number;
  minimumFare: number;
  surgeMultiplier: number;
  luxuryMarkupPercent: number;
  // Omitted on update to keep the stored value; the API defaults a create to 10.
  stopSurchargePercent?: number;
  isActive: boolean;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
}

export async function getPricingRules(
  signal?: AbortSignal,
  scope?: AdminLoginRequestScope,
): Promise<PricingRule[]> {
  const res = await api.get<PricingRule[]>('/admin/pricing-rules', { signal, ...scope });
  return res.data;
}

export async function getPricingRule(id: string): Promise<PricingRule> {
  const res = await api.get<PricingRule>(`/admin/pricing-rules/${id}`);
  return res.data;
}

export async function getPricingRuleChangelog(
  id: string,
): Promise<ConfigChangelogEntry[]> {
  const res = await api.get<ConfigChangelogEntry[]>(
    `/admin/pricing-rules/${id}/changelog`,
  );
  return res.data;
}

export async function createPricingRule(
  dto: CreateUpdatePricingRuleDto,
): Promise<PricingRule> {
  const res = await api.post<PricingRule>('/admin/pricing-rules', dto);
  return res.data;
}

export async function updatePricingRule(
  id: string,
  dto: CreateUpdatePricingRuleDto,
): Promise<PricingRule> {
  const res = await api.put<PricingRule>(`/admin/pricing-rules/${id}`, dto);
  return res.data;
}

export async function deletePricingRule(id: string): Promise<void> {
  await api.delete(`/admin/pricing-rules/${id}`);
}

// =====================================================
// Batch Driver Operations
// =====================================================

export interface BatchApprovalRequest {
  driverIds: string[];
  approved: boolean;
  rejectionReason?: string;
  notes?: string;
  correctionCode?: import('./types').DriverRegistrationCorrectionCode;
}

export interface BatchApprovalFailure {
  driverId: string;
  error: string;
  /** Set when one of our own rules refused the driver. Absent on an older API. */
  code?: string | null;
}

export interface BatchApprovalResponse {
  succeeded: string[];
  failed: BatchApprovalFailure[];
  totalRequested: number;
  totalSucceeded: number;
  totalFailed: number;
  financialOutcomes?: Array<{
    driverId: string;
    settlementMode: string;
    refundStatus: string;
    refundAmountMwk?: number | null;
    maskedDestination?: string | null;
  }>;
}

export async function batchApproveDrivers(
  payload: BatchApprovalRequest,
): Promise<BatchApprovalResponse> {
  const res = await api.post<BatchApprovalResponse>(
    '/admin/drivers/batch-approval',
    payload,
  );
  return res.data;
}

export async function downloadDriverBatchReportZip(
  driverIds: string[],
): Promise<void> {
  const params = new URLSearchParams();
  driverIds.forEach((id) => params.append('driverIds', id));
  const res = await api.get(
    `/admin/drivers/batch-report?${params.toString()}`,
    {
      responseType: 'blob',
    },
  );
  const url = URL.createObjectURL(
    new Blob([res.data as BlobPart], {
      type: 'application/zip',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `driver-reports-${new Date().toISOString().slice(0, 10)}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// =====================================================
// Verification Meetings
// =====================================================

export interface MeetingAttendeeResponse {
  id: string;
  driverId: string;
  driverName: string;
  driverPhone: string | null;
  driverEmail: string | null;
  attendanceStatus: string;
  notifiedAt: string | null;
  confirmedAt: string | null;
  attendedAt: string | null;
  notes: string | null;
}

export interface VerificationMeetingResponse {
  id: string;
  scheduledByAdminId: string | null;
  scheduledByAdminName: string | null;
  meetingDate: string; // "yyyy-MM-dd"
  meetingTime: string; // "HH:mm:ss"
  meetingEndTime: string; // "HH:mm:ss"
  locationName: string;
  locationAddress: string | null;
  inspectionReason: string;
  locationLatitude: number | null;
  locationLongitude: number | null;
  notes: string | null;
  driverNotificationChannel: 'push' | 'email';
  status: string;
  maxCapacity: number | null;
  invitedCount: number;
  confirmedCount: number;
  attendedCount: number;
  createdAt: string;
  updatedAt: string;
  attendees: MeetingAttendeeResponse[];
}

export interface VerificationMeetingsListResponse {
  meetings: VerificationMeetingResponse[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface CreateVerificationMeetingRequest {
  meetingDate: string; // "yyyy-MM-dd"
  meetingTime: string; // "HH:mm"
  meetingEndTime?: string; // "HH:mm"
  locationName: string;
  locationAddress?: string;
  inspectionReason?: string;
  locationLatitude?: number;
  locationLongitude?: number;
  notes?: string;
  driverNotificationChannel?: 'push' | 'email';
  maxCapacity?: number;
  driverIds?: string[];
}

export interface UpdateVerificationMeetingRequest {
  meetingDate?: string;
  meetingTime?: string;
  meetingEndTime?: string;
  locationName?: string;
  locationAddress?: string;
  inspectionReason?: string;
  locationLatitude?: number;
  locationLongitude?: number;
  notes?: string;
  driverNotificationChannel?: 'push' | 'email';
  status?: string;
  maxCapacity?: number;
}

export interface InviteDriversToMeetingRequest {
  driverIds: string[];
  sendNotifications?: boolean;
}

export interface RemoveDriversFromMeetingRequest {
  driverIds: string[];
  sendNotifications?: boolean;
}

export interface PendingDriverInfo {
  driverId: string;
  userId: string;
  name: string;
  phone: string | null;
  email: string | null;
  approvalStatus: string;
  registeredAt: string;
  daysPending: number;
  alreadyInvited: boolean;
  lastMeetingInvitedTo: string | null;
}

export interface PendingDriversForMeetingResponse {
  drivers: PendingDriverInfo[];
  totalCount: number;
}

export interface AdminCalendarEventResponse {
  id: string;
  companyId?: string | null;
  taskRevision?: number;
  sourceId: string;
  eventType: string;
  title: string;
  subtitle: string | null;
  status: string;
  colorToken: 'amber' | 'green' | 'red' | 'blue' | string;
  startAt: string;
  endAt: string;
  locationName: string;
  locationAddress: string | null;
  inspectionReason: string | null;
  scheduledByAdminName: string | null;
  driverNotificationChannel: 'push' | 'email' | null;
  invitedCount: number;
  confirmedCount: number;
  attendedCount: number;
  canEdit: boolean;
}

export interface AdminCalendarRangeResponse {
  fromDate: string;
  toDate: string;
  events: AdminCalendarEventResponse[];
}

export interface AdminCalendarUpcomingResponse {
  limit: number;
  items: AdminCalendarEventResponse[];
}

export interface AdminCalendarTaskWatcherResponse {
  adminUserId: string;
  displayName: string;
  email: string | null;
  adminRole: string | null;
}

export interface AdminCalendarTaskResponse {
  id: string;
  companyId?: string | null;
  companyName?: string | null;
  revision?: number;
  createdByAdminId: string;
  createdByAdminName: string;
  ownerAdminId: string;
  ownerAdminName: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  watchers: AdminCalendarTaskWatcherResponse[];
}

export interface CreateAdminCalendarTaskRequest {
  title: string;
  companyId?: string;
  description?: string;
  startAt: string;
  endAt: string;
  ownerAdminId: string;
  watcherAdminIds?: string[];
  status?: string;
}

export interface UpdateAdminCalendarTaskRequest {
  title?: string;
  companyId?: string;
  clearCompany?: boolean;
  expectedRevision?: number;
  description?: string;
  startAt?: string;
  endAt?: string;
  ownerAdminId?: string;
  watcherAdminIds?: string[];
  status?: string;
}

function normalizeVerificationMeetingTime(
  meetingTime?: string,
): string | undefined {
  if (!meetingTime) {
    return meetingTime;
  }

  const trimmed = meetingTime.trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }

  return trimmed;
}

export async function createVerificationMeeting(
  request: CreateVerificationMeetingRequest,
): Promise<VerificationMeetingResponse> {
  const res = await api.post<VerificationMeetingResponse>(
    '/admin/verification-meetings',
    {
      ...request,
      meetingTime:
        normalizeVerificationMeetingTime(request.meetingTime) ??
        request.meetingTime,
      meetingEndTime:
        normalizeVerificationMeetingTime(request.meetingEndTime) ??
        request.meetingEndTime,
    },
  );
  return res.data;
}

export async function getVerificationMeeting(
  meetingId: string,
): Promise<VerificationMeetingResponse> {
  const res = await api.get<VerificationMeetingResponse>(
    `/admin/verification-meetings/${meetingId}`,
  );
  return res.data;
}

export async function getVerificationMeetings(
  params: {
    status?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<VerificationMeetingsListResponse> {
  const res = await api.get<VerificationMeetingsListResponse>(
    '/admin/verification-meetings',
    { params },
  );
  return res.data;
}

export async function updateVerificationMeeting(
  meetingId: string,
  request: UpdateVerificationMeetingRequest,
): Promise<VerificationMeetingResponse> {
  const res = await api.patch<VerificationMeetingResponse>(
    `/admin/verification-meetings/${meetingId}`,
    {
      ...request,
      meetingTime: normalizeVerificationMeetingTime(request.meetingTime),
      meetingEndTime: normalizeVerificationMeetingTime(request.meetingEndTime),
    },
  );
  return res.data;
}

export async function deleteVerificationMeeting(
  meetingId: string,
): Promise<void> {
  await api.delete(`/admin/verification-meetings/${meetingId}`);
}

export async function inviteDriversToMeeting(
  meetingId: string,
  request: InviteDriversToMeetingRequest,
): Promise<VerificationMeetingResponse> {
  const res = await api.post<VerificationMeetingResponse>(
    `/admin/verification-meetings/${meetingId}/invite`,
    request,
  );
  return res.data;
}

export async function removeDriversFromMeeting(
  meetingId: string,
  request: RemoveDriversFromMeetingRequest,
): Promise<VerificationMeetingResponse> {
  try {
    const res = await api.delete<VerificationMeetingResponse>(
      `/admin/verification-meetings/${meetingId}/invite`,
      {
        data: request,
      },
    );
    return res.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      if (status === 404 || status === 405) {
        try {
          const fallback = await api.post<VerificationMeetingResponse>(
            `/admin/verification-meetings/${meetingId}/invite/remove`,
            request,
          );
          return fallback.data;
        } catch (fallbackError) {
          if (axios.isAxiosError(fallbackError)) {
            const fallbackStatus = fallbackError.response?.status;
            if (fallbackStatus === 404 || fallbackStatus === 405) {
              throw new Error(
                'Removing invitees is not supported by the current backend API.',
              );
            }
          }
          throw fallbackError;
        }
      }
    }

    throw error;
  }
}

export async function getPendingDriversForMeeting(): Promise<PendingDriversForMeetingResponse> {
  const res = await api.get<PendingDriversForMeetingResponse>(
    '/admin/verification-meetings/pending-drivers',
  );
  return res.data;
}

export async function getAdminCalendarRange(params: {
  fromDate: string;
  toDate: string;
  status?: string;
}): Promise<AdminCalendarRangeResponse> {
  const res = await api.get<AdminCalendarRangeResponse>(
    '/admin/calendar/events',
    { params },
  );
  return res.data;
}

export async function getAdminCalendarUpcoming(
  params: { limit?: number } = {},
): Promise<AdminCalendarUpcomingResponse> {
  const res = await api.get<AdminCalendarUpcomingResponse>(
    '/admin/calendar/upcoming',
    { params },
  );
  return res.data;
}

export async function getAdminUpcomingCalendarCount(): Promise<AdminCountResponse> {
  const res = await api.get<AdminCountResponse>(
    '/admin/counts/upcoming-calendar',
  );
  return res.data;
}

export async function createAdminCalendarTask(
  request: CreateAdminCalendarTaskRequest,
): Promise<AdminCalendarTaskResponse> {
  const res = await api.post<AdminCalendarTaskResponse>(
    '/admin/calendar/tasks',
    request,
  );
  return res.data;
}

export async function getAdminCalendarTask(
  taskId: string,
  signal?: AbortSignal,
): Promise<AdminCalendarTaskResponse> {
  const res = await api.get<AdminCalendarTaskResponse>(
    `/admin/calendar/tasks/${taskId}`,
    { signal },
  );
  return res.data;
}

export interface AdminCompanyCalendarTasksResponse {
  companyId: string;
  totalVisible: number;
  page: number;
  pageSize: number;
  items: AdminCalendarTaskResponse[];
}

export async function getCompanyCalendarTasks(
  companyId: string,
  signal?: AbortSignal,
): Promise<AdminCompanyCalendarTasksResponse> {
  return (
    await api.get<AdminCompanyCalendarTasksResponse>('/admin/calendar/tasks', {
      params: {
        companyId,
        activeOnly: true,
        page: 1,
        pageSize: 20,
      },
      signal,
    })
  ).data;
}

export async function updateAdminCalendarTask(
  taskId: string,
  request: UpdateAdminCalendarTaskRequest,
): Promise<AdminCalendarTaskResponse> {
  const res = await api.patch<AdminCalendarTaskResponse>(
    `/admin/calendar/tasks/${taskId}`,
    request,
  );
  return res.data;
}

export async function searchAdminWallets(
  params: {
    query?: string;
    search?: string;
    q?: string;
    page?: number;
    pageSize?: number;
    sortBy?: string;
    fromUtc?: string;
    toUtc?: string;
  },
  signal?: AbortSignal,
): Promise<AdminWalletSearchResponse> {
  const queryVal = params.query ?? params.search ?? params.q;
  const cleanParams: Record<string, unknown> = {};
  if (queryVal !== undefined && queryVal !== '') {
    cleanParams.query = queryVal;
    cleanParams.search = queryVal;
    cleanParams.q = queryVal;
  }
  if (params.page !== undefined) cleanParams.page = params.page;
  if (params.pageSize !== undefined) cleanParams.pageSize = params.pageSize;
  if (params.sortBy !== undefined) cleanParams.sortBy = params.sortBy;
  if (params.fromUtc !== undefined) cleanParams.fromUtc = params.fromUtc;
  if (params.toUtc !== undefined) cleanParams.toUtc = params.toUtc;

  const response = await api.get<AdminWalletSearchResponse>(
    '/admin/wallets/search',
    {
      params: cleanParams,
      signal,
    },
  );
  return response.data;
}

export async function getAdminWalletAudit(
  userId: string,
  params: {
    rideId?: string;
    paymentId?: string;
    transactionType?: string;
    fromUtc?: string;
    toUtc?: string;
    page?: number;
    pageSize?: number;
  } = {},
  signal?: AbortSignal,
): Promise<AdminWalletAudit> {
  const response = await api.get<AdminWalletAudit>(
    `/admin/wallets/audit/${encodeURIComponent(userId)}`,
    { params, signal },
  );
  return response.data;
}

export default api;

export type AdminRideAdjustment = {
  id: string;
  action: string;
  occurredAt: string;
  adminId?: string;
  adminName?: string;
  reason?: string;
  previousDriverId?: string;
  driverId?: string;
  outcome: string;
};
export type AdminRideAuditEntry = {
  id: string;
  eventType: string;
  occurredAt: string;
  description: string;
  actorId?: string;
  actorName?: string;
  actorType?: string;
  driverId?: string;
  relatedDriverId?: string;
  relatedDriverName?: string;
  /**
   * The ride event's details, for events the timeline reads in full such as
   * `automatic_trip_attempt` (C5). Untrusted: parse before use. Absent on
   * older API builds.
   */
  details?: unknown;
  /** Where the event was recorded, when the call carried a fix. */
  latitude?: number | null;
  longitude?: number | null;
};
export type AdminUserActivity = {
  user: AdminUserSummary;
  totalActions: number;
  recentActions: number;
  lastActionAt?: string;
  page: number;
  pageSize: number;
  totalCount: number;
  canViewAllActions: boolean;
  actions: {
    id: string;
    occurredAt: string;
    action: string;
    entityType: string;
    entityId: string;
    description: string;
  }[];
};
export async function getAdminUserActivity(
  id: string,
  page = 1,
): Promise<AdminUserActivity> {
  return (
    await api.get<AdminUserActivity>(`/admin/users/${id}/activity`, {
      params: { page, pageSize: 10 },
    })
  ).data;
}
export type AdminActionAttachment = {
  name: string;
  url: string | null;
  contentType: string | null;
  sizeBytes: number | null;
};

/** One admin action; `source` tells whether it came from audit logs or ride events. */
export type AdminActionLogEntry = {
  id: string;
  source: 'audit' | 'ride_event';
  allocationIds?: string[];
  awardCount?: number | null;
  amount?: number | null;
  actedAt: string;
  action: string;
  entityType: string;
  entityId: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  comment: string | null;
  /** Raw JSON from the server; validate before rendering. */
  beforeState: unknown;
  changes: unknown;
  attachments: AdminActionAttachment[];
  oldStatus: string | null;
  newStatus: string | null;
  ipAddress: string | null;
  userAgent: string | null;
};

export type AdminActionLogResponse = {
  page: number;
  pageSize: number;
  totalCount: number;
  items: AdminActionLogEntry[];
  canViewAllActions: boolean;
};

export type GetAdminActionsQuery = {
  entityId?: string;
  includeRelated?: boolean;
  page?: number;
  pageSize?: number;
  search?: string;
  entityType?: string;
  fromUtc?: string;
  /** Exclusive end, as produced by the admin period selector. */
  toUtc?: string;
  sort?: 'actedAt' | 'action' | 'entityType';
  direction?: 'asc' | 'desc';
};

export async function getAdminActions(
  query: GetAdminActionsQuery = {},
  signal?: AbortSignal,
): Promise<AdminActionLogResponse> {
  const params = new URLSearchParams();
  params.set('page', String(query.page ?? 1));
  params.set('pageSize', String(query.pageSize ?? 25));
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.entityType) params.set('entityType', query.entityType);
  if (query.entityId) params.set('entityId', query.entityId);
  if (query.includeRelated) params.set('includeRelated', 'true');
  if (query.fromUtc) params.set('from', query.fromUtc);
  if (query.toUtc) params.set('to', query.toUtc);
  if (query.sort) params.set('sort', query.sort);
  if (query.direction) params.set('direction', query.direction);
  return (
    await api.get<AdminActionLogResponse>(
      `/admin/actions?${params.toString()}`,
      { signal },
    )
  ).data;
}

export async function getRideAuditHistory(
  id: string,
  signal?: AbortSignal,
): Promise<{
  timeline: AdminRideAuditEntry[];
  ratings?: AdminRideRating[];
}> {
  return (
    await api.get<{
      timeline: AdminRideAuditEntry[];
      ratings?: AdminRideRating[];
    }>(`/admin/rides/${id}/history`, { signal })
  ).data;
}
export async function requestRideRedispatchOtp(
  id: string,
  reason: string,
  rideType?: string,
): Promise<AdminRideReassignmentOtp> {
  return (
    await api.post<AdminRideReassignmentOtp>(
      `/admin/rides/${id}/redispatch-otp`,
      rideType ? { reason, rideType } : { reason },
    )
  ).data;
}
export async function getRideRedispatchOptions(
  id: string,
  signal?: AbortSignal,
): Promise<RedispatchOptionsResponse> {
  return (
    await api.get<RedispatchOptionsResponse>(
      `/admin/rides/${id}/redispatch-options`,
      { signal },
    )
  ).data;
}
export async function adminRedispatchRide(
  id: string,
  challengeId: string,
  otpCode: string,
): Promise<void> {
  await api.post(`/admin/rides/${id}/redispatch`, {
    challengeId,
    otpCode,
  });
}

const walletAllocationsPath = '/admin/wallets/allocations';
export async function searchWalletAllocationAudience(
  filter: WalletAudienceFilter,
  page = 1,
  signal?: AbortSignal,
) {
  return (
    await api.post<AllocationPage<WalletAudienceMember>>(
      `${walletAllocationsPath}/search`,
      filter,
      {
        params: { page, pageSize: 20 },
        signal,
      },
    )
  ).data;
}
export async function previewWalletAllocation(
  request: WalletAllocationPreviewRequest,
) {
  return (
    await api.post<WalletAllocation>(
      `${walletAllocationsPath}/preview`,
      request,
    )
  ).data;
}
export async function listWalletAllocations(page = 1, signal?: AbortSignal) {
  return (
    await api.get<AllocationPage<WalletAllocationHistoryItem>>(
      walletAllocationsPath,
      {
        params: { page, pageSize: 20 },
        signal,
      },
    )
  ).data;
}
export async function getWalletAllocation(id: string, signal?: AbortSignal) {
  return (
    await api.get<WalletAllocation>(
      `${walletAllocationsPath}/${encodeURIComponent(id)}`,
      { signal },
    )
  ).data;
}
export async function getSpecialRewardRecipients(
  id: string,
  page = 1,
  signal?: AbortSignal,
  filters?: {
    creditStatus: string;
    allocationStatus: string;
    search?: string;
  },
) {
  return (
    await api.get<
      AllocationPage<{
        batchId: string;
        creditStatus?: string;
        isReallocated?: boolean;
        isDeallocated?: boolean;
        recipient: WalletAllocationRecipient;
      }>
    >(`/admin/promotions/special/${encodeURIComponent(id)}/recipients`, {
      params: { page, pageSize: 20, ...filters },
      signal,
    })
  ).data;
}

export async function getWalletAllocationRecipients(
  id: string,
  page = 1,
  signal?: AbortSignal,
) {
  return (
    await api.get<AllocationPage<WalletAllocationRecipient>>(
      `${walletAllocationsPath}/${encodeURIComponent(id)}/recipients`,
      { params: { page, pageSize: 20 }, signal },
    )
  ).data;
}
export async function requestWalletAllocationOtp(id: string) {
  return (
    await api.post<WalletAllocationOtp>(
      `${walletAllocationsPath}/${encodeURIComponent(id)}/otp`,
    )
  ).data;
}
export async function submitWalletAllocation(
  id: string,
  otpId: string,
  otpCode: string,
  snapshotHash: string,
  recipientIds?: string[],
) {
  return (
    await api.post<WalletAllocation>(
      `${walletAllocationsPath}/${encodeURIComponent(id)}/submit`,
      {
        otpId,
        otpCode,
        snapshotHash,
        recipientIds,
      },
    )
  ).data;
}
export async function approveWalletAllocation(id: string) {
  return (
    await api.post<WalletAllocation>(
      `${walletAllocationsPath}/${encodeURIComponent(id)}/approve`,
    )
  ).data;
}
export async function approveSelectedWalletAllocation(
  id: string,
  recipientIds: string[],
) {
  return (
    await api.post<WalletAllocation>(
      `${walletAllocationsPath}/${encodeURIComponent(id)}/approve-selected`,
      { recipientIds },
    )
  ).data;
}
export async function resumeWalletAllocation(id: string) {
  return (
    await api.post<WalletAllocation>(
      `${walletAllocationsPath}/${encodeURIComponent(id)}/execute`,
    )
  ).data;
}

export async function getPlatformFundingOptions(signal?: AbortSignal) {
  return (
    await api.get<PlatformFundingOptions>('/admin/platform-funding/options', {
      signal,
    })
  ).data;
}
export async function initiatePlatformFunding(request: PlatformFundingRequest) {
  return (
    await api.post<PlatformFundingPayment>(
      '/admin/platform-funding/mobile-money',
      request,
    )
  ).data;
}
export async function getPlatformFunding(id: string, signal?: AbortSignal) {
  return (
    await api.get<PlatformFundingPayment>(
      `/admin/platform-funding/${encodeURIComponent(id)}`,
      { signal },
    )
  ).data;
}
export async function verifyPlatformFunding(id: string) {
  return (
    await api.post<PlatformFundingPayment>(
      `/admin/platform-funding/${encodeURIComponent(id)}/verify`,
    )
  ).data;
}
export async function listPlatformFunding(signal?: AbortSignal) {
  return (
    await api.get<PlatformFundingPayment[]>('/admin/platform-funding', {
      signal,
    })
  ).data;
}

export async function getSpecialRewards(signal?: AbortSignal) {
  return (
    await api.get<SpecialRewardCampaign[]>('/admin/promotions/special', {
      signal,
    })
  ).data;
}
export async function createSpecialReward(request: SpecialRewardRequest) {
  return (
    await api.post<SpecialRewardCampaign>('/admin/promotions/special', request)
  ).data;
}
export async function getRewardReallocationSources(
  id: string,
  signal?: AbortSignal,
) {
  return (
    await api.get<RewardReallocationReview>(
      `/admin/promotions/special/${encodeURIComponent(id)}/reallocation`,
      { signal },
    )
  ).data;
}
export async function reallocateSpecialReward(
  id: string,
  request: ReallocateSpecialRewardRequest,
) {
  return (
    await api.post<WalletAllocation>(
      `/admin/promotions/special/${encodeURIComponent(id)}/reallocation`,
      request,
    )
  ).data;
}
export async function updateSpecialReward(
  id: string,
  request: UpdateSpecialRewardRequest,
) {
  return (
    await api.put<SpecialRewardCampaign>(
      `/admin/promotions/special/${encodeURIComponent(id)}`,
      request,
    )
  ).data;
}
export async function addSpecialRewardRiders(
  id: string,
  request: AddSpecialRewardRidersRequest,
) {
  return (
    await api.post<{
      campaign: SpecialRewardCampaign;
      allocation: WalletAllocation;
    }>(`/admin/promotions/special/${encodeURIComponent(id)}/riders`, request)
  ).data;
}
export async function requestSpecialRewardOtp(id: string) {
  return (
    await api.post<WalletAllocationOtp>(
      `/admin/promotions/special/${encodeURIComponent(id)}/otp`,
    )
  ).data;
}
export async function activateSpecialReward(
  id: string,
  otpId: string,
  otpCode: string,
  termsHash: string,
) {
  return (
    await api.post<SpecialRewardCampaign>(
      `/admin/promotions/special/${encodeURIComponent(id)}/activate`,
      {
        otpId,
        otpCode,
        termsHash,
      },
    )
  ).data;
}
export async function approveSpecialReward(id: string) {
  return (
    await api.post<SpecialRewardCampaign>(
      `/admin/promotions/special/${encodeURIComponent(id)}/approve`,
    )
  ).data;
}
export async function pauseSpecialReward(id: string) {
  return (
    await api.post<SpecialRewardCampaign>(
      `/admin/promotions/special/${encodeURIComponent(id)}/pause`,
    )
  ).data;
}
export async function resumeSpecialReward(id: string) {
  return (
    await api.post<SpecialRewardCampaign>(
      `/admin/promotions/special/${encodeURIComponent(id)}/resume`,
    )
  ).data;
}
export async function stopSpecialReward(id: string) {
  return (
    await api.post<SpecialRewardCampaign>(
      `/admin/promotions/special/${encodeURIComponent(id)}/stop`,
    )
  ).data;
}
export async function drawSpecialReward(id: string) {
  return (
    await api.post<WalletAllocation>(
      `/admin/promotions/special/${encodeURIComponent(id)}/draw`,
    )
  ).data;
}

export async function matchSpecialRewardRiders(
  request: MatchSpecialRewardRidersRequest,
) {
  return (
    await api.post<MatchSpecialRewardRidersResponse>(
      '/admin/promotions/special/match-riders',
      request,
    )
  ).data;
}

export async function continueSpecialReward(
  id: string,
  expectedActorId: string,
  termsHash: string,
) {
  return (
    await api.post<SpecialRewardCampaign>(
      `/admin/promotions/special/${encodeURIComponent(id)}/continue`,
      {
        expectedActorId,
        termsHash,
      },
    )
  ).data;
}

export async function forgiveRiderRating(
  eventId: string,
  reason: string,
): Promise<void> {
  await api.post(`/admin/ratings/${eventId}/forgive`, {
    reason,
  });
}

export async function getMarketingShowcaseMetrics(
  scope: ShowcaseMeasurementScope,
  signal?: AbortSignal,
): Promise<ShowcaseMetricsSummary> {
  return (
    await api.get<ShowcaseMetricsSummary>(
      '/marketing-showcase-cards/admin/metrics',
      { params: scope, signal },
    )
  ).data;
}
export async function getMarketingShowcaseImpressions(
  id: string,
  scope: ShowcaseMeasurementScope & {
    page: number;
    pageSize: number;
  },
  signal?: AbortSignal,
): Promise<ShowcaseImpressionsPage> {
  return (
    await api.get<ShowcaseImpressionsPage>(
      `/marketing-showcase-cards/admin/${id}/impressions`,
      { params: scope, signal },
    )
  ).data;
}
