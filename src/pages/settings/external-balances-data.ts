import {
  estimateSmsUsage,
  type MonthlySmsUsage,
} from './external-sms-usage';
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
  remainingDetail?: string;
  usageDetail?: string;
  period: string;
  status: string;
  note: string;
  checkedAt?: string;
}
export const SMS_WALLET_EMPTY_WARNING =
  "Wallet empty: Malawi SMS are rejected (OTPs fall back to Twilio; other SMS fail). Top up Africa's Talking.";
const number = (value: number | null | undefined) =>
  value == null ? 'Unknown' : value.toLocaleString();

export function buildExternalBalanceRows(
  resend?: ResendUsage,
  maps?: GoogleMapsPlatformLimitsResponse,
  sms?: AfricasTalkingBalance,
  smsUsage?: MonthlySmsUsage,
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
            quota: quota.isUnlimited
              ? 'No plan limit'
              : number(quota.limit),
            remaining: quota.isUnlimited
              ? 'No plan limit'
              : number(quota.remaining),
            period: quota.period,
            status:
              quota.used != null &&
              (quota.isUnlimited || quota.limit != null)
                ? 'Live'
                : 'Partial',
            note: quota.resetsAt
              ? `Resets ${formatDate(quota.resetsAt)}`
              : '',
            checkedAt: resend.checkedAtUtc,
          }))
      : [];
  // Older API snapshots contained illustrative limits. Only accept the live monitoring contract.
  const snapshot = maps?.dataStatus ? maps : undefined;
  const services = new Map([
    ['static-maps-backend.googleapis.com', 'Static Maps'],
    ['routes.googleapis.com', 'Routes'],
    [
      'places.googleapis.com',
      'Places · including autocomplete',
    ],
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
    const usage = snapshot?.usage?.find(
      (item) => item.serviceName === id,
    );
    if (usage?.requests == null) continue;
    const limits =
      snapshot?.limits.filter(
        (item) => item.serviceName === id,
      ) ?? [];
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
                    ? ` · ${Object.entries(
                        limit.dimensions!,
                      )
                        .map(
                          ([key, value]) =>
                            `${key}: ${value}`,
                        )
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
  // Africa's Talking rejects every send (405 InsufficientBalance) at or below zero.
  const walletEmpty =
    live && Number.isFinite(sms.amount) && sms.amount <= 0;
  const estimate = smsUsage
    ? estimateSmsUsage(smsUsage, sms)
    : undefined;
  const remainingDetail =
    estimate?.remainingMessages != null
      ? `≈ ${number(estimate.remainingMessages)} messages · ${estimate.remainingDays == null ? 'days unavailable (no sends this month)' : `≈ ${estimate.remainingDays.toLocaleString(undefined, { maximumFractionDigits: 1 })} days left`}`
      : undefined;
  const coverage = estimate?.partialMonth
    ? smsUsage?.trackingStartedAtUtc
      ? ` Tracking began ${formatDate(smsUsage.trackingStartedAtUtc)}; earlier sends are excluded.`
      : ' Tracking start is unavailable; this month may be incomplete.'
    : '';
  rows.unshift({
    id: 'sms',
    provider: "Africa's Talking",
    resource: 'SMS wallet',
    used: smsUsage ? number(smsUsage.count) : '—',
    usageDetail: estimate
      ? `≈ MWK ${number(estimate.estimatedCost)} · ${estimate.averagePerDay.toLocaleString(undefined, { maximumFractionDigits: 1 })}/day`
      : 'SMS usage unavailable',
    remainingDetail,
    quota: 'Prepaid wallet',
    remaining: live ? sms.balance : 'Unavailable',
    period: 'SMS sent this month · CAT',
    status: live
      ? walletEmpty
        ? 'Wallet empty'
        : 'Live'
      : sms?.status === 'mock'
        ? 'Mock'
        : 'Unavailable',
    note: `${walletEmpty ? SMS_WALLET_EMPTY_WARNING + ' ' : ''}Provider-accepted messages. Estimates use MWK 25/message and the monthly average, including today.${coverage}${!live ? ' A live wallet balance is not available.' : ''}`,
    checkedAt: sms?.checkedAt,
  });
  return rows;
}
