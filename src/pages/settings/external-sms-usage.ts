import {
  getSmsUsageActivity,
  type AfricasTalkingBalance,
} from '../../api';

const CAT_OFFSET = 2 * 60 * 60 * 1000;
export const SMS_ESTIMATED_UNIT_COST = 25;

export function smsMonthWindow(now = new Date()) {
  const local = new Date(now.getTime() + CAT_OFFSET);
  return {
    fromUtc: new Date(
      Date.UTC(
        local.getUTCFullYear(),
        local.getUTCMonth(),
        1,
      ) - CAT_OFFSET,
    ).toISOString(),
    toUtc: now.toISOString(),
    // Calendar days elapsed this month, including today, in Africa/Blantyre.
    days: local.getUTCDate(),
  };
}

export interface MonthlySmsUsage {
  count: number;
  fromUtc: string;
  toUtc: string;
  days: number;
  trackingStartedAtUtc: string | null;
}

export async function loadMonthlySmsUsage(
  signal?: AbortSignal,
): Promise<MonthlySmsUsage> {
  const window = smsMonthWindow();
  const ids = new Set<string>();
  const cursors = new Set<string>();
  let cursor: string | undefined;
  let trackingStartedAtUtc: string | null = null;
  do {
    const page = await getSmsUsageActivity(
      window.fromUtc,
      window.toUtc,
      cursor,
      signal,
    );
    for (const send of page.sends) ids.add(send.id);
    trackingStartedAtUtc = page.trackingStartedAtUtc;
    cursor = page.nextCursor ?? undefined;
    if (cursor && cursors.has(cursor))
      throw new Error(
        'SMS activity pagination did not advance.',
      );
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return {
    ...window,
    count: ids.size,
    trackingStartedAtUtc,
  };
}

export function estimateSmsUsage(
  usage: MonthlySmsUsage,
  balance?: AfricasTalkingBalance,
) {
  const averagePerDay = usage.count / usage.days;
  const remainingMessages =
    balance?.isLive &&
    balance.status === 'active' &&
    balance.currency?.toUpperCase() === 'MWK' &&
    Number.isFinite(balance.amount)
      ? Math.floor(
          Math.max(0, balance.amount) /
            SMS_ESTIMATED_UNIT_COST,
        )
      : null;
  return {
    estimatedCost: usage.count * SMS_ESTIMATED_UNIT_COST,
    averagePerDay,
    remainingMessages,
    remainingDays:
      remainingMessages === null || averagePerDay === 0
        ? null
        : remainingMessages / averagePerDay,
    partialMonth:
      !usage.trackingStartedAtUtc ||
      Date.parse(usage.trackingStartedAtUtc) >
        Date.parse(usage.fromUtc),
  };
}
