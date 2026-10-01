import { formatDate } from '../../utils/formatters';
import type { AfricasTalkingBalance } from '../../api';
import type {
  GoogleMapsPlatformLimitsResponse,
  ResendUsage,
} from '../../types';

export interface ExternalBalanceRow {
  id: string;
  provider: 'Resend' | 'Google Maps' | "Africa's Talking";
  resource: string;
  used: string;
  quota: string;
  remaining: string;
  period: string;
  status: string;
  note: string;
  checkedAt?: string;
}
const number = (value: number | null | undefined) =>
  value == null ? 'Unknown' : value.toLocaleString();

export function buildExternalBalanceRows(
  resend?: ResendUsage,
  maps?: GoogleMapsPlatformLimitsResponse,
  sms?: AfricasTalkingBalance,
): ExternalBalanceRow[] {
  const rows: ExternalBalanceRow[] =
    resend?.status === 'live' && resend.quotas.length
      ? resend.quotas
          .filter((quota) => quota.used != null)
          .map((quota, index) => ({
            id: `resend-${index}`,
            provider: 'Resend',
            resource: quota.resource,
            used: number(quota.used),
            quota: quota.isUnlimited ? 'No plan limit' : number(quota.limit),
            remaining: quota.isUnlimited
              ? 'No plan limit'
              : number(quota.remaining),
            period: quota.period,
            status:
              quota.used != null && (quota.isUnlimited || quota.limit != null)
                ? 'Live'
                : 'Partial',
            note: quota.resetsAt ? `Resets ${formatDate(quota.resetsAt)}` : '',
            checkedAt: resend.checkedAtUtc,
          }))
      : [];
  // Older API snapshots contained illustrative limits. Only accept the live monitoring contract.
  const snapshot = maps?.dataStatus ? maps : undefined;
  const services = new Map([
    ['static-maps-backend.googleapis.com', 'Static Maps'],
    ['routes.googleapis.com', 'Routes'],
    ['places.googleapis.com', 'Places · including autocomplete'],
    [
      'places-backend.googleapis.com',
      'Places (legacy) · including autocomplete',
    ],
  ]);
  for (const service of snapshot?.usage ?? [])
    services.set(service.serviceName, service.serviceTitle);
  for (const limit of snapshot?.limits ?? [])
    if (!services.has(limit.serviceName))
      services.set(limit.serviceName, limit.serviceTitle);
  for (const [id, title] of services) {
    const usage = snapshot?.usage?.find((item) => item.serviceName === id);
    if (usage?.requests == null) continue;
    const limits =
      snapshot?.limits.filter((item) => item.serviceName === id) ?? [];
    rows.push({
      id,
      provider: 'Google Maps',
      resource: title,
      used: number(usage?.requests),
      quota: limits.length
        ? limits
            .map(
              (limit) =>
                `${limit.metricDisplayName || limit.limitDisplayName}: ${limit.maxLimit === -1 ? 'Unlimited' : number(limit.maxLimit)} ${limit.unit} (${limit.duration})${
                  Object.keys(limit.dimensions ?? {}).length
                    ? ` · ${Object.entries(limit.dimensions!)
                        .map(([key, value]) => `${key}: ${value}`)
                        .join(', ')}`
                    : ''
                }`,
            )
            .join('\n')
        : 'Not reported',
      remaining: 'Not comparable',
      period: 'Last 24 hours',
      status: limits.length ? 'Live' : 'Partial',
      note: 'Request counts may overlap across quota buckets.',
      checkedAt: snapshot?.checkedAtUtc,
    });
  }
  const live = sms?.isLive && sms.status === 'active';
  rows.unshift({
    id: 'sms',
    provider: "Africa's Talking",
    resource: 'SMS wallet',
    used: '—',
    quota: 'Prepaid wallet',
    remaining: live ? sms.balance : 'Unavailable',
    period: 'Current balance',
    status: live ? 'Live' : sms?.status === 'mock' ? 'Mock' : 'Unavailable',
    note: live
      ? 'Available credit, not a count of remaining messages.'
      : 'A live wallet balance is not available.',
    checkedAt: sms?.checkedAt,
  });
  return rows;
}
