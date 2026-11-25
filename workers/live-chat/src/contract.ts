/**
 * Live Chat wire contract: the request, response and realtime event shapes
 * shared by the Worker and the admin app, plus runtime parsers.
 *
 * This file has no imports and uses no Workers-only API, so the admin app can
 * import it directly.
 *
 * Parsers never throw. They return a `ParseResult`: either the validated value
 * or a `ContractError` that says which field failed and why.
 */

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------

/** Longest message body, in UTF-16 code units, after trimming. */
export const MESSAGE_BODY_MAX_LENGTH = 4000
export const MESSAGE_PAGE_DEFAULT_LIMIT = 50
export const MESSAGE_PAGE_MAX_LIMIT = 100
/** Longest id, cursor or key accepted from a client. */
export const ID_MAX_LENGTH = 128
export const PUSH_ENDPOINT_MAX_LENGTH = 2048
/** Longest message preview in a push notification, in code points, before the ellipsis. */
export const PUSH_PREVIEW_MAX_LENGTH = 100

// ---------------------------------------------------------------------------
// Typed parse errors
// ---------------------------------------------------------------------------

export type ContractErrorCode = 'invalid_json' | 'invalid_type' | 'missing_field' | 'invalid_value'

/** The typed error every parser reports. `field` is a dotted path, or '' for the root. */
export class ContractError extends Error {
  readonly code: ContractErrorCode
  readonly field: string

  constructor(code: ContractErrorCode, field: string, message: string) {
    super(message)
    this.name = 'ContractError'
    this.code = code
    this.field = field
  }
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: ContractError }

// ---------------------------------------------------------------------------
// Shared DTOs
// ---------------------------------------------------------------------------

export type ConversationKind = 'direct'

export interface MessageDto {
  id: string
  conversationId: string
  /** Admin id of the sender. */
  senderId: string
  body: string
  /** ISO 8601 UTC timestamp. */
  createdAt: string
}

export interface ConversationDto {
  id: string
  kind: ConversationKind
  /** Admin ids of every participant, the caller included. */
  participantIds: string[]
  lastMessage: MessageDto | null
  /** Messages from other participants that the caller has not read. */
  unreadCount: number
  /** ISO 8601 UTC timestamp of the last message, or of creation when empty. */
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Errors on the wire
// ---------------------------------------------------------------------------

export type ErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'method_not_allowed'
  | 'conflict'
  | 'rate_limited'
  | 'not_implemented'
  | 'internal_error'

const ERROR_CODES: readonly ErrorCode[] = [
  'bad_request',
  'unauthorized',
  'forbidden',
  'not_found',
  'method_not_allowed',
  'conflict',
  'rate_limited',
  'not_implemented',
  'internal_error'
]

export interface ErrorResponse {
  error: {
    code: ErrorCode
    /** Safe to show to an admin. Never carries exception or SQL text. */
    message: string
    /** The request field at fault, when the error is a validation failure. */
    field?: string
  }
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

/** POST /conversations/direct */
export interface OpenDirectConversationRequest {
  /** The other admin. The caller's own id comes from the chat token. */
  adminId: string
}

/** GET /conversations/:id/messages?before=<cursor>&limit=<n> */
export interface ListMessagesQuery {
  /** Opaque cursor from `ListMessagesResponse.nextCursor`. Omit for the newest page. */
  before?: string
  limit: number
}

/** POST /conversations/:id/messages */
export interface PostMessageRequest {
  body: string
  /**
   * Client-generated id, echoed back so the sender can match an optimistic row.
   * It is also the idempotency key: a repeat by the same sender in the same
   * conversation stores nothing and returns the first message (200, not 201).
   */
  clientMessageId?: string
}

/** POST /conversations/:id/read */
export interface MarkReadRequest {
  /** The newest message the caller has seen. The read cursor never moves back. */
  messageId: string
}

/** POST /push/subscriptions. Mirrors `PushSubscription.toJSON()`. */
export interface PushSubscribeRequest {
  endpoint: string
  keys: { p256dh: string; auth: string }
  /** Unix epoch milliseconds, or null when the push service sets no expiry. */
  expirationTime: number | null
}

/** DELETE /push/subscriptions */
export interface PushUnsubscribeRequest {
  endpoint: string
}

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------

/** GET /health */
export interface HealthResponse {
  status: 'ok'
}

/** GET /conversations */
export interface ListConversationsResponse {
  conversations: ConversationDto[]
}

/** POST /conversations/direct */
export interface OpenDirectConversationResponse {
  conversation: ConversationDto
  /** False when the direct conversation already existed. */
  created: boolean
}

/** GET /conversations/:id/messages. Newest first. */
export interface ListMessagesResponse {
  messages: MessageDto[]
  /** Pass as `before` for the next older page. Null when there are no more. */
  nextCursor: string | null
}

/** POST /conversations/:id/messages */
export interface PostMessageResponse {
  message: MessageDto
  clientMessageId?: string
}

/** POST /conversations/:id/read */
export interface MarkReadResponse {
  conversationId: string
  /** The cursor after the call. Not the requested id when that one was older. */
  lastReadMessageId: string
  unreadCount: number
}

/** GET /push/vapid-public-key. Public: the route needs no token. */
export interface PushPublicKeyResponse {
  /** VAPID public key, base64url, for `pushManager.subscribe`. */
  publicKey: string
}

/** POST and DELETE /push/subscriptions */
export interface PushSubscriptionResponse {
  subscribed: boolean
}

// ---------------------------------------------------------------------------
// Push notification payload (Worker to service worker, via Web Push)
// ---------------------------------------------------------------------------

/**
 * The decrypted data of a Live Chat Web Push. It is kept small and never
 * carries the full message body: push services must only accept 4096 bytes,
 * and the preview may show on a lock screen.
 */
export interface PushMessagePayload {
  type: 'message.created'
  conversationId: string
  messageId: string
  /** The sender's display name from the chat token, or "An admin" when it has none. */
  senderName: string
  /** The message body with whitespace collapsed, cut to `PUSH_PREVIEW_MAX_LENGTH` plus an ellipsis. */
  preview: string
}

// ---------------------------------------------------------------------------
// Realtime events (server to client, over the AdminHub WebSocket)
// ---------------------------------------------------------------------------

/**
 * The WebSocket subprotocol for admin Live Chat. The browser passes
 * `["ecoride-live-chat.v1", <chat token>]` on connection; the Worker echoes
 * only `ecoride-live-chat.v1`.
 */
export const LIVE_CHAT_SUBPROTOCOL = 'ecoride-live-chat.v1'

/**
 * WebSocket close code when a session token expires.
 * RFC 6455 code 1008 (Policy Violation).
 */
export const WS_CLOSE_TOKEN_EXPIRED = 1008
export const WS_REASON_TOKEN_EXPIRED = 'Session expired'

export interface MessageCreatedEvent {
  type: 'message.created'
  message: MessageDto
}

export interface ConversationReadEvent {
  type: 'conversation.read'
  conversationId: string
  /** The admin who read the conversation. */
  adminId: string
  lastReadMessageId: string
}

export type ServerEvent = MessageCreatedEvent | ConversationReadEvent

// ---------------------------------------------------------------------------
// Parser building blocks
// ---------------------------------------------------------------------------

type JsonObject = Record<string, unknown>

function ok<T>(value: T): ParseResult<T> {
  return { ok: true, value }
}

function fail(code: ContractErrorCode, field: string, message: string): { ok: false; error: ContractError } {
  return { ok: false, error: new ContractError(code, field, message) }
}

function path(parent: string, key: string): string {
  return parent === '' ? key : `${parent}.${key}`
}

function asObject(input: unknown, field: string): ParseResult<JsonObject> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return fail('invalid_type', field, `${field === '' ? 'The payload' : field} must be an object.`)
  }
  return ok(input as JsonObject)
}

interface StringRules {
  maxLength: number
  /** Trim before checking. Ids are not trimmed: padding is rejected as invalid. */
  trim?: boolean
}

function readString(source: JsonObject, key: string, parent: string, rules: StringRules): ParseResult<string> {
  const field = path(parent, key)
  const raw = source[key]
  if (raw === undefined || raw === null) return fail('missing_field', field, `${field} is required.`)
  if (typeof raw !== 'string') return fail('invalid_type', field, `${field} must be a string.`)
  const value = rules.trim === true ? raw.trim() : raw
  if (value.length === 0) return fail('invalid_value', field, `${field} must not be empty.`)
  if (rules.trim !== true && value !== value.trim()) {
    return fail('invalid_value', field, `${field} must not start or end with whitespace.`)
  }
  if (value.length > rules.maxLength) {
    return fail('invalid_value', field, `${field} must be at most ${rules.maxLength} characters.`)
  }
  return ok(value)
}

function readOptionalString(
  source: JsonObject,
  key: string,
  parent: string,
  rules: StringRules
): ParseResult<string | undefined> {
  if (source[key] === undefined || source[key] === null) return ok(undefined)
  return readString(source, key, parent, rules)
}

function readIsoTimestamp(source: JsonObject, key: string, parent: string): ParseResult<string> {
  const text = readString(source, key, parent, { maxLength: 40 })
  if (!text.ok) return text
  if (Number.isNaN(Date.parse(text.value))) {
    return fail('invalid_value', path(parent, key), `${path(parent, key)} must be an ISO 8601 timestamp.`)
  }
  return text
}

function readCount(source: JsonObject, key: string, parent: string): ParseResult<number> {
  const field = path(parent, key)
  const raw = source[key]
  if (raw === undefined || raw === null) return fail('missing_field', field, `${field} is required.`)
  if (typeof raw !== 'number') return fail('invalid_type', field, `${field} must be a number.`)
  if (!Number.isSafeInteger(raw) || raw < 0) {
    return fail('invalid_value', field, `${field} must be a whole number, zero or more.`)
  }
  return ok(raw)
}

function readArray<T>(
  source: JsonObject,
  key: string,
  parent: string,
  parseItem: (item: unknown, field: string) => ParseResult<T>
): ParseResult<T[]> {
  const field = path(parent, key)
  const raw = source[key]
  if (raw === undefined || raw === null) return fail('missing_field', field, `${field} is required.`)
  if (!Array.isArray(raw)) return fail('invalid_type', field, `${field} must be an array.`)
  const items: T[] = []
  for (let index = 0; index < raw.length; index += 1) {
    const item = parseItem(raw[index], `${field}[${index}]`)
    if (!item.ok) return item
    items.push(item.value)
  }
  return ok(items)
}

const ID_RULES: StringRules = { maxLength: ID_MAX_LENGTH }

/**
 * Parse JSON text without throwing. Use it on request bodies and WebSocket
 * frames before handing the value to a typed parser.
 */
export function parseJson(text: string): ParseResult<unknown> {
  try {
    return ok(JSON.parse(text) as unknown)
  } catch {
    return fail('invalid_json', '', 'The payload is not valid JSON.')
  }
}

// ---------------------------------------------------------------------------
// Request parsers (used by the Worker on untrusted input)
// ---------------------------------------------------------------------------

export function parseOpenDirectConversationRequest(input: unknown): ParseResult<OpenDirectConversationRequest> {
  const body = asObject(input, '')
  if (!body.ok) return body
  const adminId = readString(body.value, 'adminId', '', ID_RULES)
  if (!adminId.ok) return adminId
  return ok({ adminId: adminId.value })
}

/** Parses the query string of GET /conversations/:id/messages. */
export function parseListMessagesQuery(params: URLSearchParams): ParseResult<ListMessagesQuery> {
  const query: ListMessagesQuery = { limit: MESSAGE_PAGE_DEFAULT_LIMIT }

  const before = params.get('before')
  if (before !== null) {
    if (before.length === 0 || before.length > ID_MAX_LENGTH) {
      return fail('invalid_value', 'before', `before must be 1 to ${ID_MAX_LENGTH} characters.`)
    }
    query.before = before
  }

  const limit = params.get('limit')
  if (limit !== null) {
    if (!/^[0-9]{1,4}$/.test(limit)) return fail('invalid_type', 'limit', 'limit must be a whole number.')
    const parsed = Number(limit)
    if (parsed < 1 || parsed > MESSAGE_PAGE_MAX_LIMIT) {
      return fail('invalid_value', 'limit', `limit must be between 1 and ${MESSAGE_PAGE_MAX_LIMIT}.`)
    }
    query.limit = parsed
  }

  return ok(query)
}

export function parsePostMessageRequest(input: unknown): ParseResult<PostMessageRequest> {
  const body = asObject(input, '')
  if (!body.ok) return body
  const text = readString(body.value, 'body', '', { maxLength: MESSAGE_BODY_MAX_LENGTH, trim: true })
  if (!text.ok) return text
  const clientMessageId = readOptionalString(body.value, 'clientMessageId', '', ID_RULES)
  if (!clientMessageId.ok) return clientMessageId
  return ok(
    clientMessageId.value === undefined
      ? { body: text.value }
      : { body: text.value, clientMessageId: clientMessageId.value }
  )
}

export function parseMarkReadRequest(input: unknown): ParseResult<MarkReadRequest> {
  const body = asObject(input, '')
  if (!body.ok) return body
  const messageId = readString(body.value, 'messageId', '', ID_RULES)
  if (!messageId.ok) return messageId
  return ok({ messageId: messageId.value })
}

/** Push service hosts accepted exactly. */
const PUSH_SERVICE_HOSTS: readonly string[] = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com']
/** Push service domains whose subdomains are accepted (the bare domain is not). */
const PUSH_SERVICE_HOST_SUFFIXES: readonly string[] = ['.push.services.mozilla.com', '.notify.windows.com', '.push.apple.com']

/**
 * True when `hostname` (lower case, as `URL` returns it) belongs to a browser
 * push service: Chrome and Edge (FCM), Firefox (Mozilla autopush), Windows
 * (WNS) or Safari (Apple).
 */
export function isPushServiceHost(hostname: string): boolean {
  // IP literals and localhost never match the names below; refused explicitly
  // so the rule does not depend on the list.
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) return false
  if (hostname.startsWith('[') || /^[0-9.]+$/.test(hostname)) return false
  if (PUSH_SERVICE_HOSTS.includes(hostname)) return true
  return PUSH_SERVICE_HOST_SUFFIXES.some(
    (suffix) => hostname.endsWith(suffix) && hostname.length > suffix.length
  )
}

function readPushEndpoint(source: JsonObject): ParseResult<string> {
  const endpoint = readString(source, 'endpoint', '', { maxLength: PUSH_ENDPOINT_MAX_LENGTH })
  if (!endpoint.ok) return endpoint
  let url: URL
  try {
    url = new URL(endpoint.value)
  } catch {
    return fail('invalid_value', 'endpoint', 'endpoint must be an absolute URL.')
  }
  // Push services are HTTPS only, on known hosts. Refusing anything else
  // keeps the Worker from being pointed at arbitrary targets.
  if (url.protocol !== 'https:') return fail('invalid_value', 'endpoint', 'endpoint must be an https URL.')
  if (url.username !== '' || url.password !== '' || !isPushServiceHost(url.hostname)) {
    return fail('invalid_value', 'endpoint', 'endpoint must be on a known browser push service.')
  }
  return endpoint
}

const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/

function readPushKey(source: JsonObject, key: string): ParseResult<string> {
  const value = readString(source, key, 'keys', { maxLength: 256 })
  if (!value.ok) return value
  if (!BASE64URL.test(value.value)) {
    return fail('invalid_value', `keys.${key}`, `keys.${key} must be base64url text.`)
  }
  return value
}

export function parsePushSubscribeRequest(input: unknown): ParseResult<PushSubscribeRequest> {
  const body = asObject(input, '')
  if (!body.ok) return body
  const endpoint = readPushEndpoint(body.value)
  if (!endpoint.ok) return endpoint

  if (body.value['keys'] === undefined || body.value['keys'] === null) {
    return fail('missing_field', 'keys', 'keys is required.')
  }
  const keys = asObject(body.value['keys'], 'keys')
  if (!keys.ok) return keys
  const p256dh = readPushKey(keys.value, 'p256dh')
  if (!p256dh.ok) return p256dh
  const auth = readPushKey(keys.value, 'auth')
  if (!auth.ok) return auth

  const rawExpiry = body.value['expirationTime']
  let expirationTime: number | null = null
  if (rawExpiry !== undefined && rawExpiry !== null) {
    if (typeof rawExpiry !== 'number') return fail('invalid_type', 'expirationTime', 'expirationTime must be a number or null.')
    if (!Number.isFinite(rawExpiry) || rawExpiry < 0) {
      return fail('invalid_value', 'expirationTime', 'expirationTime must be zero or more.')
    }
    expirationTime = Math.floor(rawExpiry)
  }

  return ok({ endpoint: endpoint.value, keys: { p256dh: p256dh.value, auth: auth.value }, expirationTime })
}

export function parsePushUnsubscribeRequest(input: unknown): ParseResult<PushUnsubscribeRequest> {
  const body = asObject(input, '')
  if (!body.ok) return body
  const endpoint = readPushEndpoint(body.value)
  if (!endpoint.ok) return endpoint
  return ok({ endpoint: endpoint.value })
}

// ---------------------------------------------------------------------------
// Response and event parsers (used by the admin app on Worker output)
// ---------------------------------------------------------------------------

function parseMessageAt(input: unknown, field: string): ParseResult<MessageDto> {
  const source = asObject(input, field)
  if (!source.ok) return source
  const id = readString(source.value, 'id', field, ID_RULES)
  if (!id.ok) return id
  const conversationId = readString(source.value, 'conversationId', field, ID_RULES)
  if (!conversationId.ok) return conversationId
  const senderId = readString(source.value, 'senderId', field, ID_RULES)
  if (!senderId.ok) return senderId
  const body = readString(source.value, 'body', field, { maxLength: MESSAGE_BODY_MAX_LENGTH, trim: true })
  if (!body.ok) return body
  const createdAt = readIsoTimestamp(source.value, 'createdAt', field)
  if (!createdAt.ok) return createdAt
  return ok({
    id: id.value,
    conversationId: conversationId.value,
    senderId: senderId.value,
    body: body.value,
    createdAt: createdAt.value
  })
}

function parseConversationAt(input: unknown, field: string): ParseResult<ConversationDto> {
  const source = asObject(input, field)
  if (!source.ok) return source
  const id = readString(source.value, 'id', field, ID_RULES)
  if (!id.ok) return id
  if (source.value['kind'] !== 'direct') {
    return fail('invalid_value', path(field, 'kind'), `${path(field, 'kind')} must be "direct".`)
  }
  const participantIds = readArray(source.value, 'participantIds', field, (item, itemField) =>
    typeof item === 'string' && item.length > 0 && item.length <= ID_MAX_LENGTH
      ? ok(item)
      : fail('invalid_type', itemField, `${itemField} must be a non-empty string.`)
  )
  if (!participantIds.ok) return participantIds

  let lastMessage: MessageDto | null = null
  const rawLastMessage = source.value['lastMessage']
  if (rawLastMessage !== undefined && rawLastMessage !== null) {
    const parsed = parseMessageAt(rawLastMessage, path(field, 'lastMessage'))
    if (!parsed.ok) return parsed
    lastMessage = parsed.value
  }

  const unreadCount = readCount(source.value, 'unreadCount', field)
  if (!unreadCount.ok) return unreadCount
  const updatedAt = readIsoTimestamp(source.value, 'updatedAt', field)
  if (!updatedAt.ok) return updatedAt

  return ok({
    id: id.value,
    kind: 'direct',
    participantIds: participantIds.value,
    lastMessage,
    unreadCount: unreadCount.value,
    updatedAt: updatedAt.value
  })
}

export function parseMessageDto(input: unknown): ParseResult<MessageDto> {
  return parseMessageAt(input, '')
}

export function parseConversationDto(input: unknown): ParseResult<ConversationDto> {
  return parseConversationAt(input, '')
}

export function parseListConversationsResponse(input: unknown): ParseResult<ListConversationsResponse> {
  const source = asObject(input, '')
  if (!source.ok) return source
  const conversations = readArray(source.value, 'conversations', '', parseConversationAt)
  if (!conversations.ok) return conversations
  return ok({ conversations: conversations.value })
}

export function parseOpenDirectConversationResponse(input: unknown): ParseResult<OpenDirectConversationResponse> {
  const source = asObject(input, '')
  if (!source.ok) return source
  const conversation = parseConversationAt(source.value['conversation'], 'conversation')
  if (!conversation.ok) return conversation
  const created = source.value['created']
  if (typeof created !== 'boolean') return fail('invalid_type', 'created', 'created must be a boolean.')
  return ok({ conversation: conversation.value, created })
}

export function parseListMessagesResponse(input: unknown): ParseResult<ListMessagesResponse> {
  const source = asObject(input, '')
  if (!source.ok) return source
  const messages = readArray(source.value, 'messages', '', parseMessageAt)
  if (!messages.ok) return messages
  const nextCursor = readOptionalString(source.value, 'nextCursor', '', ID_RULES)
  if (!nextCursor.ok) return nextCursor
  return ok({ messages: messages.value, nextCursor: nextCursor.value ?? null })
}

export function parsePostMessageResponse(input: unknown): ParseResult<PostMessageResponse> {
  const source = asObject(input, '')
  if (!source.ok) return source
  const message = parseMessageAt(source.value['message'], 'message')
  if (!message.ok) return message
  const clientMessageId = readOptionalString(source.value, 'clientMessageId', '', ID_RULES)
  if (!clientMessageId.ok) return clientMessageId
  return ok(
    clientMessageId.value === undefined
      ? { message: message.value }
      : { message: message.value, clientMessageId: clientMessageId.value }
  )
}

export function parseMarkReadResponse(input: unknown): ParseResult<MarkReadResponse> {
  const source = asObject(input, '')
  if (!source.ok) return source
  const conversationId = readString(source.value, 'conversationId', '', ID_RULES)
  if (!conversationId.ok) return conversationId
  const lastReadMessageId = readString(source.value, 'lastReadMessageId', '', ID_RULES)
  if (!lastReadMessageId.ok) return lastReadMessageId
  const unreadCount = readCount(source.value, 'unreadCount', '')
  if (!unreadCount.ok) return unreadCount
  return ok({
    conversationId: conversationId.value,
    lastReadMessageId: lastReadMessageId.value,
    unreadCount: unreadCount.value
  })
}

export function parseErrorResponse(input: unknown): ParseResult<ErrorResponse> {
  const source = asObject(input, '')
  if (!source.ok) return source
  if (source.value['error'] === undefined || source.value['error'] === null) {
    return fail('missing_field', 'error', 'error is required.')
  }
  const error = asObject(source.value['error'], 'error')
  if (!error.ok) return error
  const code = error.value['code']
  if (typeof code !== 'string' || !(ERROR_CODES as readonly string[]).includes(code)) {
    return fail('invalid_value', 'error.code', 'error.code is not a known error code.')
  }
  const message = readString(error.value, 'message', 'error', { maxLength: 500, trim: true })
  if (!message.ok) return message
  const field = readOptionalString(error.value, 'field', 'error', { maxLength: 200 })
  if (!field.ok) return field
  return ok({
    error:
      field.value === undefined
        ? { code: code as ErrorCode, message: message.value }
        : { code: code as ErrorCode, message: message.value, field: field.value }
  })
}

/** Parses one decoded WebSocket frame from the AdminHub. */
export function parseServerEvent(input: unknown): ParseResult<ServerEvent> {
  const source = asObject(input, '')
  if (!source.ok) return source
  const type = source.value['type']
  if (type === undefined || type === null) return fail('missing_field', 'type', 'type is required.')

  if (type === 'message.created') {
    const message = parseMessageAt(source.value['message'], 'message')
    if (!message.ok) return message
    return ok({ type, message: message.value })
  }

  if (type === 'conversation.read') {
    const conversationId = readString(source.value, 'conversationId', '', ID_RULES)
    if (!conversationId.ok) return conversationId
    const adminId = readString(source.value, 'adminId', '', ID_RULES)
    if (!adminId.ok) return adminId
    const lastReadMessageId = readString(source.value, 'lastReadMessageId', '', ID_RULES)
    if (!lastReadMessageId.ok) return lastReadMessageId
    return ok({
      type,
      conversationId: conversationId.value,
      adminId: adminId.value,
      lastReadMessageId: lastReadMessageId.value
    })
  }

  return fail('invalid_value', 'type', 'type is not a known event.')
}

// ---------------------------------------------------------------------------
// Health and push response parsers (used by the admin app on Worker output)
// ---------------------------------------------------------------------------

export function parseHealthResponse(input: unknown): ParseResult<HealthResponse> {
  const source = asObject(input, '')
  if (!source.ok) return source
  if (source.value['status'] !== 'ok') return fail('invalid_value', 'status', 'status must be "ok".')
  return ok({ status: 'ok' })
}

export function parsePushPublicKeyResponse(input: unknown): ParseResult<PushPublicKeyResponse> {
  const source = asObject(input, '')
  if (!source.ok) return source
  const publicKey = readString(source.value, 'publicKey', '', { maxLength: 256 })
  if (!publicKey.ok) return publicKey
  if (!BASE64URL.test(publicKey.value)) {
    return fail('invalid_value', 'publicKey', 'publicKey must be base64url text.')
  }
  return ok({ publicKey: publicKey.value })
}

export function parsePushSubscriptionResponse(input: unknown): ParseResult<PushSubscriptionResponse> {
  const source = asObject(input, '')
  if (!source.ok) return source
  const subscribed = source.value['subscribed']
  if (subscribed === undefined || subscribed === null) {
    return fail('missing_field', 'subscribed', 'subscribed is required.')
  }
  if (typeof subscribed !== 'boolean') return fail('invalid_type', 'subscribed', 'subscribed must be a boolean.')
  return ok({ subscribed })
}
