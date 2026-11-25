import type { AdminMessageItem, AdminMessageSummary } from '../api';

/** A sidebar badge value: a positive finite count, otherwise undefined so the pill stays hidden. */
export function toSidebarBadgeCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

export const isUrgentSeverity = (severity: string | null | undefined) =>
  ['high', 'critical'].includes((severity ?? '').toLowerCase());

export const isPostedBySystem = (message: AdminMessageItem) =>
  (message.postedByName ?? '').toLowerCase() === 'system';

export interface MessageInboxTiles {
  unread: number;
  urgent: number;
  system: number;
  /** Read messages (total minus unread). */
  read: number;
}

/**
 * System Messages tiles. The server summary covers the whole inbox; the loaded rows
 * are only a fallback for an older API that has no summary endpoint. With a summary,
 * `unreadCount` (the sidebar's unread-count value) wins so the tile and sidebar match.
 */
export function resolveMessageInboxTiles(
  summary: AdminMessageSummary | null | undefined,
  loaded: readonly AdminMessageItem[],
  unreadCount?: number | null,
): MessageInboxTiles {
  if (summary) {
    const unread =
      typeof unreadCount === 'number' && Number.isFinite(unreadCount)
        ? unreadCount
        : summary.unread;
    return {
      unread,
      urgent: summary.urgent,
      system: summary.system,
      read: Math.max(0, summary.total - unread),
    };
  }
  const unread = loaded.filter((message) => !message.isReadByMe).length;
  return {
    unread,
    urgent: loaded.filter((message) => isUrgentSeverity(message.severity))
      .length,
    system: loaded.filter(isPostedBySystem).length,
    read: loaded.length - unread,
  };
}

/** Optimistic summary after the caller opens one unread message. */
export function applyMessageReadToSummary(
  summary: AdminMessageSummary | null | undefined,
  message: Pick<AdminMessageItem, 'severity'>,
): AdminMessageSummary | null | undefined {
  if (!summary) return summary;
  return {
    ...summary,
    unread: Math.max(0, summary.unread - 1),
    urgentUnread: isUrgentSeverity(message.severity)
      ? Math.max(0, summary.urgentUnread - 1)
      : summary.urgentUnread,
  };
}

/** Optimistic summary after "Mark All Read". */
export function applyReadAllToSummary(
  summary: AdminMessageSummary | null | undefined,
): AdminMessageSummary | null | undefined {
  if (!summary) return summary;
  return { ...summary, unread: 0, urgentUnread: 0 };
}
