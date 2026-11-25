import { describe, expect, it } from 'vitest';
import type { AdminMessageItem, AdminMessageSummary } from '../api';
import {
  applyMessageReadToSummary,
  applyReadAllToSummary,
  resolveMessageInboxTiles,
  toSidebarBadgeCount,
} from './admin-message-counters';

const message = (
  id: string,
  overrides: Partial<AdminMessageItem> = {},
): AdminMessageItem => ({
  messageId: id,
  type: 'admin_activity',
  severity: 'info',
  title: id,
  message: 'Body',
  createdAt: '2026-11-25T10:00:00Z',
  postedByUserId: null,
  postedByName: 'Admin',
  postedByEmail: null,
  recipientCount: 1,
  readCount: 0,
  readByOtherAdminsCount: 0,
  isReadByMe: false,
  metadata: {},
  ...overrides,
});

const summary: AdminMessageSummary = {
  total: 986,
  unread: 812,
  urgent: 140,
  urgentUnread: 90,
  system: 600,
  updatedAt: '2026-11-25T10:00:00Z',
};

describe('toSidebarBadgeCount', () => {
  it('keeps positive counts', () => {
    expect(toSidebarBadgeCount(3)).toBe(3);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, undefined, null, '4'])(
    'hides %s',
    (value) => {
      expect(toSidebarBadgeCount(value)).toBeUndefined();
    },
  );
});

describe('resolveMessageInboxTiles', () => {
  const loaded = [
    message('a', { severity: 'HIGH', postedByName: 'System' }),
    message('b', { severity: 'critical', isReadByMe: true }),
    message('c', { postedByName: 'system' }),
  ];

  it('uses the server summary, not the loaded rows', () => {
    expect(resolveMessageInboxTiles(summary, loaded)).toEqual({
      unread: 812,
      urgent: 140,
      system: 600,
      read: 174,
    });
  });

  it('uses the sidebar unread count for the Unread tile when present', () => {
    expect(resolveMessageInboxTiles(summary, loaded, 800)).toEqual({
      unread: 800,
      urgent: 140,
      system: 600,
      read: 186,
    });
    expect(resolveMessageInboxTiles(summary, loaded, null).unread).toBe(812);
    expect(resolveMessageInboxTiles(summary, loaded, Number.NaN).unread).toBe(
      812,
    );
  });

  it('falls back to the loaded rows when the API has no summary', () => {
    expect(resolveMessageInboxTiles(null, loaded)).toEqual({
      unread: 2,
      urgent: 2,
      system: 2,
      read: 1,
    });
    expect(resolveMessageInboxTiles(undefined, [])).toEqual({
      unread: 0,
      urgent: 0,
      system: 0,
      read: 0,
    });
  });
});

describe('optimistic summary updates', () => {
  it('drops unread by one, and urgent unread only for urgent messages', () => {
    expect(applyMessageReadToSummary(summary, { severity: 'info' })).toEqual({
      ...summary,
      unread: 811,
    });
    expect(
      applyMessageReadToSummary(summary, { severity: 'Critical' }),
    ).toEqual({ ...summary, unread: 811, urgentUnread: 89 });
  });

  it('never goes below zero', () => {
    const empty = { ...summary, unread: 0, urgentUnread: 0 };
    expect(applyMessageReadToSummary(empty, { severity: 'high' })).toEqual(
      empty,
    );
  });

  it('clears unread on read-all and keeps totals', () => {
    expect(applyReadAllToSummary(summary)).toEqual({
      ...summary,
      unread: 0,
      urgentUnread: 0,
    });
  });

  it('leaves a missing summary alone', () => {
    expect(applyMessageReadToSummary(undefined, { severity: 'high' })).toBe(
      undefined,
    );
    expect(applyReadAllToSummary(null)).toBeNull();
  });
});
