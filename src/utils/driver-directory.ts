import type { AdminStats } from '../types';

export type DriverDirectoryView =
  'active' | 'deactivated' | 'flagged' | 'restricted' | 'unrestricted';

export const driverDirectoryLabels: Record<DriverDirectoryView, string> = {
  active: 'Active Drivers',
  deactivated: 'Deactivated/Removed',
  flagged: 'Flagged Drivers',
  restricted: 'Restricted Access',
  unrestricted: 'Unrestricted Access',
};

/**
 * How many drivers the tab "Deactivated/Removed" holds. An older API does not send the number. There
 * the active drivers are all active accounts, so the rest is this tab.
 */
export function deactivatedDriverCount(
  stats: Pick<
    AdminStats,
    'totalDrivers' | 'activeDrivers' | 'deactivatedDriversCount'
  >,
): number {
  return (
    stats.deactivatedDriversCount ??
    Math.max(stats.totalDrivers - stats.activeDrivers, 0)
  );
}

interface FoundDriver {
  isActive: boolean;
  approvalStatus?: string;
  isAccessRestricted?: boolean;
}

function viewOf(driver: FoundDriver): DriverDirectoryView {
  if (!driver.isActive) return 'deactivated';
  if (driver.isAccessRestricted) return 'restricted';
  // Registrations that are rejected or wait for approval have no tab of their own.
  return driver.approvalStatus === 'approved' ? 'active' : 'unrestricted';
}

/** Where to look for drivers that the search finds, but not in the open tab. */
export function otherViewHint(
  found: FoundDriver[],
  open: DriverDirectoryView,
): string | undefined {
  const views = [...new Set(found.map(viewOf))].filter((view) => view !== open);
  if (views.length === 0) return undefined;
  const labels = views.map((view) => driverDirectoryLabels[view]).join(' or ');
  return `Not in ${driverDirectoryLabels[open]}. Look in ${labels}.`;
}
