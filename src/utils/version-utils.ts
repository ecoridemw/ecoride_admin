/**
 * Utility functions for driver app version comparison, compliance, and SMS update notifications.
 */
import { DRIVER_APP_STORE_URL, DRIVER_PLAY_STORE_URL } from '@/hooks/use-driver-download-url';
// import { useRiderDownloadUrl } from '@/hooks/use-rider-download-url';
export const DEFAULT_CURRENT_DRIVER_VERSION = '1.0.25.77';

export const ANDROID_DRIVER_APP_DOWNLOAD_URL = DRIVER_PLAY_STORE_URL;
export const IOS_DRIVER_APP_DOWNLOAD_URL = DRIVER_APP_STORE_URL;
/**
 * Compares two semantic version strings (e.g. "1.0.25.77" vs "1.0.25.80").
 * Returns:
 *  -1 if v1 < v2
 *   0 if v1 === v2
 *   1 if v1 > v2
 */
export function compareVersions(v1?: string | null, v2?: string | null): number {
  if (!v1 && !v2) return 0;
  if (!v1) return -1;
  if (!v2) return 1;

  const cleanV1 = v1.replace(/^v/i, '').trim();
  const cleanV2 = v2.replace(/^v/i, '').trim();

  const parts1 = cleanV1.split('.').map((p) => parseInt(p, 10) || 0);
  const parts2 = cleanV2.split('.').map((p) => parseInt(p, 10) || 0);

  const maxLength = Math.max(parts1.length, parts2.length);

  for (let i = 0; i < maxLength; i++) {
    const p1 = parts1[i] ?? 0;
    const p2 = parts2[i] ?? 0;

    if (p1 > p2) return 1;
    if (p1 < p2) return -1;
  }

  return 0;
}

/**
 * Checks if a driver's app version is below the target required version.
 */
export function isDriverVersionOutdated(
  driverVersion?: string | null,
  minRequiredVersion: string = DEFAULT_CURRENT_DRIVER_VERSION,
): boolean {
  if (!driverVersion) return true;
  return compareVersions(driverVersion, minRequiredVersion) < 0;
}

/**
 * Formats app version with "v" prefix if present.
 */
export function formatAppVersion(version?: string | null): string {
  if (!version) return '—';
  const clean = version.trim().replace(/^v/i, '');
  return `v${clean}`;
}

/**
 * Resolves the download URL based on driver platform ('android' | 'ios').
 */
export function getAppDownloadUrlForPlatform(platform?: string | null): string {
  const norm = (platform || '').toLowerCase();
  if (norm.includes('ios') || norm.includes('apple') || norm.includes('iphone')) {
    return IOS_DRIVER_APP_DOWNLOAD_URL;
  }
  return ANDROID_DRIVER_APP_DOWNLOAD_URL;
}

/**
 * Builds standard SMS body enforcing driver app update, attaching platform download link.
 */
export function buildVersionUpdateSmsText({
  driverName,
  currentVersion,
  requiredVersion = DEFAULT_CURRENT_DRIVER_VERSION,
  platform,
  customLink,
}: {
  driverName: string;
  currentVersion?: string;
  requiredVersion?: string;
  platform?: string;
  customLink?: string;
}): string {
  const firstName = driverName.split(' ')[0] || 'Driver';
  const downloadUrl = customLink || getAppDownloadUrlForPlatform(platform);
  const currentVerStr = currentVersion ? ` (v${currentVersion.replace(/^v/i, '')})` : '';

  return `Dear ${firstName}, your Ecoride Driver App${currentVerStr} is outdated. Please update to v${requiredVersion.replace(/^v/i, '')} to continue accepting rides: ${downloadUrl}`;
}
