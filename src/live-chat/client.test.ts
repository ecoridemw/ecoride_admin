import { describe, expect, it, vi } from 'vitest';
import {
  createLiveChatClient,
  LiveChatRequestError,
  resolveLiveChatBaseUrl,
  toLiveChatSocketUrl,
} from './client';
import {
  parseHealthResponse,
  parsePushPublicKeyResponse,
  parsePushSubscriptionResponse,
  type ParseResult,
} from './contract';

const conversation = {
  id: 'c1',
  kind: 'direct',
  participantIds: ['a1', 'a2'],
  lastMessage: null,
  unreadCount: 0,
  updatedAt: '2026-11-25T10:00:00Z',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function setup(...responses: Response[]) {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      responses.shift() ?? json({}, 500),
  );
  const getToken = vi.fn(async (forceRefresh?: boolean) =>
    forceRefresh ? 'fresh-token' : 'cached-token',
  );
  const client = createLiveChatClient({
    baseUrl: 'https://chat.test',
    getToken,
    fetch: fetchMock,
  });
  const headersOf = (call: number) =>
    fetchMock.mock.calls[call][1]?.headers as Record<string, string>;
  return { client, fetchMock, getToken, headersOf };
}

describe('resolveLiveChatBaseUrl', () => {
  it('trims trailing slashes and rejects unusable values', () => {
    expect(resolveLiveChatBaseUrl('https://chat.test/')).toBe(
      'https://chat.test',
    );
    expect(resolveLiveChatBaseUrl(' http://localhost:8787 ')).toBe(
      'http://localhost:8787',
    );
    expect(resolveLiveChatBaseUrl(undefined)).toBeNull();
    expect(resolveLiveChatBaseUrl('')).toBeNull();
    expect(resolveLiveChatBaseUrl('chat.test')).toBeNull();
    expect(resolveLiveChatBaseUrl('ftp://chat.test')).toBeNull();
  });
});

describe('toLiveChatSocketUrl', () => {
  it('maps https to wss and http to ws', () => {
    expect(toLiveChatSocketUrl('https://chat.test')).toBe('wss://chat.test/ws');
    expect(toLiveChatSocketUrl('http://localhost:8787')).toBe(
      'ws://localhost:8787/ws',
    );
  });
});

describe('createLiveChatClient', () => {
  it('sends the chat token and parses the response with the contract', async () => {
    const { client, fetchMock, headersOf } = setup(
      json({ conversations: [conversation] }),
    );

    const result = await client.listConversations();

    expect(result.conversations).toEqual([conversation]);
    expect(fetchMock.mock.calls[0][0]).toBe('https://chat.test/conversations');
    expect(headersOf(0).Authorization).toBe('Bearer cached-token');
  });

  it('encodes ids and paging into the messages URL', async () => {
    const { client, fetchMock } = setup(
      json({ messages: [], nextCursor: null }),
    );

    await client.listMessages('c/1', { before: 'cur sor', limit: 20 });

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://chat.test/conversations/c%2F1/messages?before=cur+sor&limit=20',
    );
  });

  it('posts a JSON body', async () => {
    const { client, fetchMock, headersOf } = setup(
      json({ conversation, created: true }),
    );

    await client.openDirectConversation('a2');

    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[0][1]?.body).toBe('{"adminId":"a2"}');
    expect(headersOf(0)['Content-Type']).toBe('application/json');
  });

  it('retries once with a new token after a 401', async () => {
    const { client, getToken, headersOf } = setup(
      json({ error: { code: 'unauthorized', message: 'Expired.' } }, 401),
      json({ conversations: [] }),
    );

    await expect(client.listConversations()).resolves.toEqual({
      conversations: [],
    });
    expect(getToken).toHaveBeenNthCalledWith(2, true);
    expect(headersOf(1).Authorization).toBe('Bearer fresh-token');
  });

  it('surfaces the Worker error message and status', async () => {
    const { client } = setup(
      json(
        { error: { code: 'forbidden', message: 'Not your conversation.' } },
        403,
      ),
    );

    await expect(client.markRead('c1', 'm1')).rejects.toMatchObject({
      name: 'UserFacingError',
      message: 'Not your conversation.',
      status: 403,
    });
  });

  it('keeps the Worker error code and field for callers', async () => {
    const { client } = setup(
      json(
        {
          error: {
            code: 'bad_request',
            message: 'endpoint must be on a known browser push service.',
            field: 'endpoint',
          },
        },
        400,
      ),
      json({ error: { code: 'internal_error', message: 'Try again.' } }, 500),
    );

    const subscribe = () =>
      client.subscribePush({
        endpoint: 'https://push.test/1',
        keys: { p256dh: 'p', auth: 'a' },
        expirationTime: null,
      });
    const rejected = await subscribe().catch((error: unknown) => error);
    expect(rejected).toBeInstanceOf(LiveChatRequestError);
    expect(rejected).toMatchObject({
      name: 'UserFacingError',
      status: 400,
      code: 'bad_request',
      field: 'endpoint',
    });
    await expect(subscribe()).rejects.toMatchObject({
      status: 500,
      code: 'internal_error',
      field: undefined,
    });
  });

  it('rejects a response that does not match the contract', async () => {
    const { client } = setup(json({ conversations: [{ id: 'c1' }] }));

    await expect(client.listConversations()).rejects.toMatchObject({
      name: 'UserFacingError',
      message: 'Live Chat returned an unexpected response. Please try again.',
    });
  });

  it('hides network failures behind a fixed message', async () => {
    const { client, fetchMock } = setup();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(client.getPushPublicKey()).rejects.toMatchObject({
      name: 'UserFacingError',
      message:
        'Live Chat could not be reached. Check your connection and try again.',
    });
  });

  it('parses the health and push responses', async () => {
    const { client, fetchMock } = setup(
      json({ status: 'ok' }),
      json({ publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9' }),
      json({ subscribed: false }),
    );

    await expect(client.health()).resolves.toEqual({ status: 'ok' });
    await expect(client.getPushPublicKey()).resolves.toEqual({
      publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9',
    });
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://chat.test/push/vapid-public-key',
    );
    await expect(
      client.unsubscribePush('https://push.test/1'),
    ).resolves.toEqual({ subscribed: false });
  });

  it('fails clearly and sends nothing when no Worker URL is set', async () => {
    const fetchMock = vi.fn();
    const client = createLiveChatClient({
      baseUrl: null,
      getToken: async () => 'token',
      fetch: fetchMock,
    });

    expect(client.isConfigured).toBe(false);
    expect(client.socketUrl).toBeNull();
    await expect(client.listConversations()).rejects.toThrow(
      'Live Chat is not set up for this portal.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

function expectRejected(
  result: ParseResult<unknown>,
  code: string,
  field: string,
) {
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect({ code: result.error.code, field: result.error.field }).toEqual({
    code,
    field,
  });
}

describe('health and push response parsers', () => {
  it('rejects a health response without status "ok"', () => {
    expectRejected(
      parseHealthResponse({ status: 'degraded' }),
      'invalid_value',
      'status',
    );
    expectRejected(parseHealthResponse({}), 'invalid_value', 'status');
    expectRejected(
      parseHealthResponse({ status: true }),
      'invalid_value',
      'status',
    );
    expectRejected(parseHealthResponse('ok'), 'invalid_type', '');
    expectRejected(parseHealthResponse(null), 'invalid_type', '');
  });

  it('rejects a push public key that is missing, not base64url or too long', () => {
    expectRejected(
      parsePushPublicKeyResponse({}),
      'missing_field',
      'publicKey',
    );
    expectRejected(
      parsePushPublicKeyResponse({ publicKey: 42 }),
      'invalid_type',
      'publicKey',
    );
    expectRejected(
      parsePushPublicKeyResponse({ publicKey: 'BEl62+iUYg/Uiv' }),
      'invalid_value',
      'publicKey',
    );
    expectRejected(
      parsePushPublicKeyResponse({ publicKey: 'key with spaces' }),
      'invalid_value',
      'publicKey',
    );
    expect(parsePushPublicKeyResponse({ publicKey: 'A'.repeat(256) }).ok).toBe(
      true,
    );
    expectRejected(
      parsePushPublicKeyResponse({ publicKey: 'A'.repeat(257) }),
      'invalid_value',
      'publicKey',
    );
    expectRejected(parsePushPublicKeyResponse([]), 'invalid_type', '');
  });

  it('rejects a push subscription response without a boolean subscribed', () => {
    expectRejected(
      parsePushSubscriptionResponse({}),
      'missing_field',
      'subscribed',
    );
    expectRejected(
      parsePushSubscriptionResponse({ subscribed: null }),
      'missing_field',
      'subscribed',
    );
    expectRejected(
      parsePushSubscriptionResponse({ subscribed: 'true' }),
      'invalid_type',
      'subscribed',
    );
    expectRejected(
      parsePushSubscriptionResponse({ subscribed: 1 }),
      'invalid_type',
      'subscribed',
    );
  });

  it('surfaces a rejected response as a generic error, not the parser detail', async () => {
    const { client } = setup(json({ publicKey: 'not/base64url' }));

    await expect(client.getPushPublicKey()).rejects.toMatchObject({
      name: 'UserFacingError',
      message: 'Live Chat returned an unexpected response. Please try again.',
    });
  });
});
