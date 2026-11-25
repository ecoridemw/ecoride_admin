import { afterEach, describe, expect, it, vi } from 'vitest';
import api, {
  getAdminMessageSummary,
  getExternalBalanceAlerts,
  normalizeAdminMessageSummary,
  normalizeAdminMessagesResponse,
  normalizeExternalBalanceAlerts,
} from './api';

const item = { messageId: 'm1', title: 'Fixture', isReadByMe: false };

describe('normalizeAdminMessagesResponse', () => {
  it('keeps the server total across pages', () => {
    const response = normalizeAdminMessagesResponse({
      items: [item],
      returned: 1,
      offset: 0,
      limit: 200,
      total: 986,
    });
    expect(response.total).toBe(986);
    expect(response.items).toHaveLength(1);
  });

  it('falls back to the loaded rows when an older API omits total', () => {
    expect(
      normalizeAdminMessagesResponse({
        Items: [item, { ...item, messageId: 'm2' }],
        Returned: 2,
      }).total,
    ).toBe(2);
  });
});

describe('normalizeAdminMessageSummary', () => {
  it('reads camelCase and PascalCase counts', () => {
    expect(
      normalizeAdminMessageSummary({
        total: 10,
        unread: 4,
        urgent: 3,
        urgentUnread: 2,
        system: 5,
        updatedAt: '2026-11-25T10:00:00Z',
      }),
    ).toEqual({
      total: 10,
      unread: 4,
      urgent: 3,
      urgentUnread: 2,
      system: 5,
      updatedAt: '2026-11-25T10:00:00Z',
    });
    expect(
      normalizeAdminMessageSummary({
        Total: 1,
        Unread: 1,
        Urgent: 0,
        System: 0,
      }),
    ).toEqual({
      total: 1,
      unread: 1,
      urgent: 0,
      urgentUnread: 0,
      system: 0,
      updatedAt: null,
    });
  });

  it.each([
    null,
    '',
    [],
    {},
    { total: 1, unread: 1, urgent: 0 },
    { total: -1, unread: 0, urgent: 0, system: 0 },
  ])('rejects %j', (value) => {
    expect(normalizeAdminMessageSummary(value)).toBeNull();
  });
});

describe('normalizeExternalBalanceAlerts', () => {
  it('reads exhausted providers', () => {
    expect(
      normalizeExternalBalanceAlerts({
        exhausted: 2,
        providers: ['resend', 7, 'africas_talking'],
      }),
    ).toEqual({ exhausted: 2, providers: ['resend', 'africas_talking'] });
    expect(normalizeExternalBalanceAlerts({ Exhausted: 0 })).toEqual({
      exhausted: 0,
      providers: [],
    });
  });

  it.each([
    null,
    {},
    { exhausted: '1' },
    { exhausted: Number.NaN },
    { count: 3 },
  ])('rejects %j', (value) => {
    expect(normalizeExternalBalanceAlerts(value)).toBeNull();
  });
});

describe('counter requests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls the summary and alerts endpoints', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValueOnce({
        data: { total: 3, unread: 1, urgent: 1, urgentUnread: 1, system: 2 },
      })
      .mockResolvedValueOnce({ data: { exhausted: 1, providers: ['resend'] } });

    await expect(getAdminMessageSummary()).resolves.toMatchObject({
      total: 3,
      unread: 1,
    });
    await expect(getExternalBalanceAlerts()).resolves.toEqual({
      exhausted: 1,
      providers: ['resend'],
    });
    expect(get.mock.calls.map(([url]) => url)).toEqual([
      '/admin/messages/summary',
      '/admin/external-balances/alerts',
    ]);
  });
});
