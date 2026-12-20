import type { ReactNode } from 'react';
import { toTitleCase } from '../components';

export type StatusPillTone =
  'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand' | 'active-ride';

const statusToneMap: Record<string, StatusPillTone> = {
  active: 'success',
  sent: 'success',
  admin_credit: 'success',
  admin_allocation_credit: 'success',
  approved: 'success',
  completed: 'success',
  eligible: 'success',
  linked: 'success',
  online: 'success',
  paid: 'success',
  promo: 'warning',
  scheduled: 'success',
  posted: 'success',
  topup: 'success',
  resolved: 'success',
  dismissed: 'success',
  recorded: 'success',
  ready: 'success',
  credited: 'success',
  cleared: 'success',
  fleet_manager: 'success',
  referral_credit: 'success',
  success: 'success',
  succeeded: 'success',
  verified: 'success',
  live: 'success',
  authenticated: 'success',
  owed: 'success',
  healthy: 'success',
  accepted: 'info',
  queued: 'info',
  skipped: 'warning',
  assigned: 'info',
  reversed: 'info',
  preferred: 'info',
  priority: 'brand',
  driver_arrived: 'info',
  driver_arriving: 'info',
  driver_en_route: 'info',
  in_progress: 'info',
  estimated: 'neutral',
  on_trip: 'info',
  draw_review: 'info',
  awaiting_approval: 'info',
  running: 'info',
  admin: 'info',
  issued: 'info',
  partially_paid: 'info',
  void: 'info',
  cancelled: 'danger',
  reversal: 'success',
  expired: 'danger',
  failed_to_queue: 'danger',
  failed: 'danger',
  owing: 'danger',
  inactive: 'danger',
  rejected: 'danger',
  insufficient: 'danger',
  suspended: 'danger',
  blocked: 'danger',
  super_admin: 'danger',
  overdue: 'danger',
  ride_spend: 'danger',
  withdrawal: 'danger',
  p2p_transfer_out: 'warning',
  disabled: 'danger',
  stopped: 'danger',
  expiring_soon: 'warning',
  limit_reached: 'warning',
  ride_fare_debt: 'warning',
  ride_cancellation_penalty: 'warning',
  partially_failed: 'warning',
  due: 'warning',
  pending: 'warning',
  partial: 'warning',
  mock: 'warning',
  'wallet empty': 'warning',
  'refresh failed': 'warning',
  loading: 'warning',
  pending_approval: 'warning',
  requires_review: 'warning',
  submitted: 'warning',
  reserved: 'warning',
  unavailable: 'warning',
  paused: 'warning',
  new: 'warning',
  investigating: 'warning',
  action_pending: 'warning',
  waiting_external: 'warning',
  verifying: 'warning',
  confirmed: 'warning',
  corporate_admin: 'warning',
  processing: 'warning',
  draft: 'warning',
  restricted: 'warning',
  requested: 'warning',
  matching: 'warning',
  busy: 'warning',
  unlinked: 'warning',
  offline: 'neutral',
  ended: 'neutral',
  none: 'neutral',
  standard: 'neutral',
};

export function getStatusPillTone(
  status: string | null | undefined,
): StatusPillTone {
  return statusToneMap[status?.trim().toLowerCase() ?? ''] ?? 'neutral';
}

export function StatusPill({
  children,
  status,
  tone,
  className,
  title,
  'aria-label': ariaLabel,
}: {
  children?: ReactNode;
  status?: string | null;
  tone?: StatusPillTone;
  className?: string;
  title?: string;
  'aria-label'?: string;
}) {
  const resolvedTone = tone ?? getStatusPillTone(status);

  return (
    <span
      title={title}
      aria-label={ariaLabel}
      className={[
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
        'status-pill',
        `status-pill-${resolvedTone}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children ?? toTitleCase(status ?? '')}
    </span>
  );
}
