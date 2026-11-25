import { UserFacingError } from '../utils/user-facing-error';
import {
  parseErrorResponse,
  parseHealthResponse,
  parseJson,
  parseListConversationsResponse,
  parseListMessagesResponse,
  parseMarkReadResponse,
  parseOpenDirectConversationResponse,
  parsePostMessageResponse,
  parsePushPublicKeyResponse,
  parsePushSubscriptionResponse,
  type HealthResponse,
  type ListConversationsResponse,
  type ListMessagesResponse,
  type MarkReadRequest,
  type MarkReadResponse,
  type OpenDirectConversationRequest,
  type OpenDirectConversationResponse,
  type ParseResult,
  type PostMessageRequest,
  type PostMessageResponse,
  type PushPublicKeyResponse,
  type PushSubscribeRequest,
  type PushSubscriptionResponse,
  type PushUnsubscribeRequest,
} from './contract';

/** First `Sec-WebSocket-Protocol` entry. The chat token is sent as the second. */
export const LIVE_CHAT_SOCKET_PROTOCOL = 'ecoride-live-chat.v1';
/** Path of the Worker's WebSocket upgrade route. */
export const LIVE_CHAT_SOCKET_PATH = '/ws';

/**
 * A Worker error response. `message` is the Worker's admin-safe text; `code`
 * and `field` come from the error body when it had them, so callers can
 * replace the text with their own for a known case.
 */
export class LiveChatRequestError extends UserFacingError {
  readonly code?: string;
  readonly field?: string;

  constructor(
    message: string,
    status: number,
    details: { code?: string; field?: string } = {},
  ) {
    // `name` stays 'UserFacingError': callers treat it as one.
    super(message, status);
    this.code = details.code;
    this.field = details.field;
  }
}

const NOT_CONFIGURED_MESSAGE = 'Live Chat is not set up for this portal.';
const UNREACHABLE_MESSAGE =
  'Live Chat could not be reached. Check your connection and try again.';
const UNEXPECTED_MESSAGE =
  'Live Chat returned an unexpected response. Please try again.';

/**
 * Normalises `VITE_LIVE_CHAT_URL` to an http(s) origin plus optional path,
 * with no trailing slash. Returns null when the value is unset or unusable.
 */
export function resolveLiveChatBaseUrl(
  configured: string | undefined,
): string | null {
  const trimmed = configured?.trim() ?? '';
  if (trimmed === '') return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

/** The WebSocket URL for a base URL. The token is never put in it. */
export function toLiveChatSocketUrl(baseUrl: string): string {
  return `${baseUrl.replace(/^http/i, 'ws')}${LIVE_CHAT_SOCKET_PATH}`;
}

export interface LiveChatClientOptions {
  /** From `resolveLiveChatBaseUrl`. Null turns every call into a clear error. */
  baseUrl: string | null;
  getToken: (forceRefresh?: boolean) => Promise<string>;
  fetch?: typeof fetch;
}

interface RequestOptions<T> {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  body?: unknown;
  parse: (input: unknown) => ParseResult<T>;
}

/** REST client for the Live Chat Worker. Every response goes through the shared contract. */
export function createLiveChatClient({
  baseUrl,
  getToken,
  fetch: fetchImpl = (input, init) => fetch(input, init),
}: LiveChatClientOptions) {
  const send = async (
    url: string,
    { method, body }: Pick<RequestOptions<unknown>, 'method' | 'body'>,
    forceRefresh: boolean,
  ): Promise<Response> => {
    const token = await getToken(forceRefresh);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    try {
      return await fetchImpl(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new UserFacingError(UNREACHABLE_MESSAGE);
    }
  };

  const request = async <T>(options: RequestOptions<T>): Promise<T> => {
    if (baseUrl === null) throw new UserFacingError(NOT_CONFIGURED_MESSAGE);
    const url = `${baseUrl}${options.path}`;

    let response = await send(url, options, false);
    // The Worker may reject a token the cache still trusts, for example after
    // clock drift. Mint a new one and try once more.
    if (response.status === 401) response = await send(url, options, true);

    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new UserFacingError(UNREACHABLE_MESSAGE, response.status);
    }
    const json = parseJson(text);

    if (!response.ok) {
      const failure = json.ok ? parseErrorResponse(json.value) : json;
      if (!failure.ok) {
        throw new LiveChatRequestError(UNEXPECTED_MESSAGE, response.status);
      }
      const { message, code, field } = failure.value.error;
      throw new LiveChatRequestError(message, response.status, { code, field });
    }

    const parsed = json.ok ? options.parse(json.value) : json;
    if (!parsed.ok) throw new UserFacingError(UNEXPECTED_MESSAGE);
    return parsed.value;
  };

  const conversationPath = (conversationId: string, leaf: string) =>
    `/conversations/${encodeURIComponent(conversationId)}/${leaf}`;

  return {
    isConfigured: baseUrl !== null,
    socketUrl: baseUrl === null ? null : toLiveChatSocketUrl(baseUrl),

    health: (): Promise<HealthResponse> =>
      request({ method: 'GET', path: '/health', parse: parseHealthResponse }),

    listConversations: (): Promise<ListConversationsResponse> =>
      request({
        method: 'GET',
        path: '/conversations',
        parse: parseListConversationsResponse,
      }),

    openDirectConversation: (
      adminId: string,
    ): Promise<OpenDirectConversationResponse> => {
      const body: OpenDirectConversationRequest = { adminId };
      return request({
        method: 'POST',
        path: '/conversations/direct',
        body,
        parse: parseOpenDirectConversationResponse,
      });
    },

    /** Newest first. Pass the previous page's `nextCursor` as `before`. */
    listMessages: (
      conversationId: string,
      page: { before?: string; limit?: number } = {},
    ): Promise<ListMessagesResponse> => {
      const params = new URLSearchParams();
      if (page.before !== undefined) params.set('before', page.before);
      if (page.limit !== undefined) params.set('limit', String(page.limit));
      const query = params.toString();
      return request({
        method: 'GET',
        path: `${conversationPath(conversationId, 'messages')}${query === '' ? '' : `?${query}`}`,
        parse: parseListMessagesResponse,
      });
    },

    postMessage: (
      conversationId: string,
      body: PostMessageRequest,
    ): Promise<PostMessageResponse> =>
      request({
        method: 'POST',
        path: conversationPath(conversationId, 'messages'),
        body,
        parse: parsePostMessageResponse,
      }),

    markRead: (
      conversationId: string,
      messageId: string,
    ): Promise<MarkReadResponse> => {
      const body: MarkReadRequest = { messageId };
      return request({
        method: 'POST',
        path: conversationPath(conversationId, 'read'),
        body,
        parse: parseMarkReadResponse,
      });
    },

    getPushPublicKey: (): Promise<PushPublicKeyResponse> =>
      request({
        method: 'GET',
        path: '/push/vapid-public-key',
        parse: parsePushPublicKeyResponse,
      }),

    subscribePush: (
      body: PushSubscribeRequest,
    ): Promise<PushSubscriptionResponse> =>
      request({
        method: 'POST',
        path: '/push/subscriptions',
        body,
        parse: parsePushSubscriptionResponse,
      }),

    unsubscribePush: (endpoint: string): Promise<PushSubscriptionResponse> => {
      const body: PushUnsubscribeRequest = { endpoint };
      return request({
        method: 'DELETE',
        path: '/push/subscriptions',
        body,
        parse: parsePushSubscriptionResponse,
      });
    },
  };
}

export type LiveChatClient = ReturnType<typeof createLiveChatClient>;
