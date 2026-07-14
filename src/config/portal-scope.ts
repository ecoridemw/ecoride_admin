import type { User } from '../types';
import { getPrimaryAdminRole, hasAnyAdminTier } from '../utils/admin-access';

export type PortalScope = 'operations' | 'corporate';

const configuredScope = import.meta.env.VITE_PORTAL_SCOPE?.trim().toLowerCase();

export const portalScope: PortalScope =
  configuredScope === 'corporate' ? 'corporate' : 'operations';

export const isCorporatePortal = portalScope === 'corporate';
export const storagePrefix = isCorporatePortal ? 'ecoride_corporate' : 'ecoride_admin';

export function isExpectedCorporateHost(hostname = window.location.hostname): boolean {
  if (!isCorporatePortal) return true;

  const expectedHost = import.meta.env.VITE_CORPORATE_PORTAL_HOST?.trim().toLowerCase();
  if (import.meta.env.DEV && (hostname === 'localhost' || hostname === '127.0.0.1')) return true;
  return Boolean(expectedHost) && hostname.toLowerCase() === expectedHost;
}

export function isPortalCompatibleUser(user?: User | null): boolean {
  if (!user) return false;
  if (isCorporatePortal) {
    return getPrimaryAdminRole(user) === 'corporate_admin' && Boolean(user.companyId);
  }
  return hasAnyAdminTier(user, ['admin', 'super_admin', 'fleet_manager']);
}
