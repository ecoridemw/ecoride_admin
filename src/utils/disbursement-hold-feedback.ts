import type { Driver } from '../types';
import { formatDate } from './formatters';

const methodChangeReasons = new Set([
  'payout method changed; security cooldown in progress.',
  'default payout method changed; security cooldown in progress.',
  'payout method removed; security cooldown in progress.',
]);

export function describeHoldTiming(
  until: string | null | undefined,
  now: number,
): string {
  if (!until)
    return 'No automatic expiry; administrator action is required.';
  const remaining = new Date(until).getTime() - now;
  if (!Number.isFinite(remaining))
    return 'Release time unavailable; refresh the driver details.';
  if (remaining <= 0)
    return `Expired at ${formatDate(until)}. Eligibility will be rechecked when triggered.`;
  const minutes = Math.ceil(remaining / 60000);
  const duration =
    minutes >= 60
      ? `${Math.floor(minutes / 60)}h ${minutes % 60}m`
      : `${minutes}m`;
  return `Releases at ${formatDate(until)} (in ${duration}, local time).`;
}

export function describeDriverPayoutHolds(
  driver: Pick<
    Driver,
    | 'accessRestriction'
    | 'disbursementHoldUntil'
    | 'disbursementHoldReason'
  >,
  now: number,
): string[] {
  const warnings: string[] = [];
  const restriction = driver.accessRestriction;
  const capabilities = restriction?.restrictedCapabilities;
  if (
    restriction?.isRestricted &&
    (!restriction.restrictedUntil ||
      new Date(restriction.restrictedUntil).getTime() >
        now) &&
    (!capabilities?.length ||
      capabilities.includes('all') ||
      capabilities.includes('payouts'))
  ) {
    warnings.push(
      `Payout access restricted: ${restriction.customReason || restriction.reasonType.replace(/_/g, ' ')}. ${describeHoldTiming(restriction.restrictedUntil, now)} Manual disbursement cannot bypass this restriction.`,
    );
  }
  if (
    driver.disbursementHoldUntil &&
    new Date(driver.disbursementHoldUntil).getTime() > now
  ) {
    const reason =
      driver.disbursementHoldReason ||
      'Payout hold; no reason was recorded.';
    const bypass = methodChangeReasons.has(
      reason.toLowerCase(),
    );
    warnings.push(
      `${reason} ${describeHoldTiming(driver.disbursementHoldUntil, now)} ${
        bypass
          ? 'Manual admin disbursement bypasses this method-change hold.'
          : 'Manual disbursement cannot bypass this hold.'
      }`,
    );
  }
  return warnings;
}
