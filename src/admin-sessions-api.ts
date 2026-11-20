import api from './api';
import type { DeviceIdentity } from './types';

export type AdminSessionView = 'all' | 'rider' | 'driver' | 'admin';

/** `driver_no_profile` is a driver-app user without a driver row. */
export type AdminSessionUserKind =
  'rider' | 'driver' | 'admin' | 'driver_no_profile';

export interface AdminSession {
  sessionId: string;
  userId: string;
  userName: string;
  userKind: AdminSessionUserKind | (string & {});
  driverId: string | null;
  appSource: string;
  appVersion: string | null;
  devicePlatform: string | null;
  deviceModel: string | null;
  deviceOsVersion: string | null;
  device: string | null;
  /** Absent on APIs older than the device catalogue. */
  deviceIdentity?: DeviceIdentity | null;
  ipAddress: string | null;
  createdAt: string;
  /** The session's updated_at: sign-in and token refresh, not user activity. */
  lastActiveAt: string;
  expiresAt: string;
  absoluteExpiresAt: string | null;
}

export interface AdminSessionsQuery {
  appSource?: Exclude<AdminSessionView, 'all'>;
  search: string;
  page: number;
  pageSize: number;
}

export interface AdminSessionsResponse {
  items: AdminSession[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface AdminSessionCounts {
  total: number;
  rider: number;
  driver: number;
  admin: number;
  generatedAt: string;
}

export interface AdminSessionApiError {
  messageId: string;
  /** Absent from APIs older than client error recording, which only return API errors. */
  type?: 'api_error' | 'client_error';
  title: string;
  message: string;
  severity: string | null;
  httpMethod: string | null;
  endpoint: string | null;
  httpStatus: number | null;
  traceId: string | null;
  createdAt: string;
}

export async function getAdminSessions(
  query: AdminSessionsQuery,
  signal?: AbortSignal,
): Promise<AdminSessionsResponse> {
  const response = await api.get<AdminSessionsResponse>('/admin/sessions', {
    params: query,
    signal,
  });
  return response.data;
}

export async function getAdminSessionCounts(
  signal?: AbortSignal,
): Promise<AdminSessionCounts> {
  const response = await api.get<AdminSessionCounts>('/admin/sessions/counts', {
    signal,
  });
  return response.data;
}

export async function getAdminSessionApiErrors(
  sessionId: string,
  signal?: AbortSignal,
): Promise<AdminSessionApiError[]> {
  const response = await api.get<AdminSessionApiError[]>(
    `/admin/sessions/${encodeURIComponent(sessionId)}/api-errors`,
    { signal },
  );
  return response.data;
}
