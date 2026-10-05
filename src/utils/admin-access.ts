import type { User } from '../types';

const ADMIN_TIERS = [
  'admin',
  'super_admin',
  'fleet_manager',
  'corporate_admin',
] as const;

export type AdminTier = (typeof ADMIN_TIERS)[number];

type AdminAccessUser = Pick<
  User,
  'role' | 'accountContext' | 'adminRole' | 'adminRoles'
>;

function normalizeAdminTier(
  value: unknown,
): AdminTier | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  return (ADMIN_TIERS as readonly string[]).includes(
    normalized,
  )
    ? (normalized as AdminTier)
    : null;
}

export function getAdminRoles(
  user?: Partial<AdminAccessUser> | null,
): AdminTier[] {
  if (!user) {
    return [];
  }

  const collected = new Set<AdminTier>();

  for (const role of user.adminRoles ?? []) {
    const normalized = normalizeAdminTier(role);
    if (normalized) {
      collected.add(normalized);
    }
  }

  const primaryRole = normalizeAdminTier(user.adminRole);
  if (primaryRole) {
    collected.add(primaryRole);
  }

  if (collected.size === 0 && user.role === 'admin') {
    collected.add('admin');
  }

  return Array.from(collected);
}

export function getPrimaryAdminRole(
  user?: Partial<AdminAccessUser> | null,
): AdminTier | undefined {
  return (
    normalizeAdminTier(user?.adminRole) ??
    getAdminRoles(user)[0]
  );
}

export function hasAdminTier(
  user: Partial<AdminAccessUser> | null | undefined,
  tier: AdminTier,
): boolean {
  return getAdminRoles(user).includes(tier);
}

export function hasAnyAdminTier(
  user: Partial<AdminAccessUser> | null | undefined,
  tiers: readonly AdminTier[],
): boolean {
  const activeTiers = getAdminRoles(user);
  return tiers.some((tier) => activeTiers.includes(tier));
}

export function isAdminPortalUser(
  user?: Partial<AdminAccessUser> | null,
): boolean {
  if (!user) {
    return false;
  }

  const accountContext = user.accountContext
    ?.trim()
    .toLowerCase();
  const isAdminContext =
    accountContext === 'admin' || user.role === 'admin';

  return isAdminContext && getAdminRoles(user).length > 0;
}
