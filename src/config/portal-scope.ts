import type { User } from '../types';
import { hasAnyAdminTier } from '../utils/admin-access';

export type PortalScope = 'operations' | 'corporate';

const configuredScope =
  import.meta.env.VITE_PORTAL_SCOPE?.trim().toLowerCase();

export const portalScope: PortalScope =
  configuredScope === 'corporate'
    ? 'corporate'
    : 'operations';

export const isCorporatePortal =
  portalScope === 'corporate';
export const storagePrefix = isCorporatePortal
  ? 'ecoride_corporate'
  : 'ecoride_admin';

export function isExpectedCorporateHost(
  hostname = window.location.hostname,
): boolean {
  if (!isCorporatePortal) return true;

  if (import.meta.env.DEV) return true;

  const expectedHost =
    import.meta.env.VITE_CORPORATE_PORTAL_HOST?.trim().toLowerCase();
  return (
    Boolean(expectedHost) &&
    hostname.toLowerCase() === expectedHost
  );
}

export function isPortalCompatibleUser(
  user?: User | null,
): boolean {
  if (!user) return false;
  if (isCorporatePortal) {
    return (
      hasAnyAdminTier(user, ['corporate_admin']) &&
      Boolean(user.companyId)
    );
  }
  return hasAnyAdminTier(user, ['admin', 'super_admin']);
}
