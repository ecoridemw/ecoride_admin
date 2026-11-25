import { ADMIN_HUB_NAME } from '../admin-hub'
import type { ChatIdentity } from '../auth'
import {
  type ConversationReadEvent,
  ContractError,
  ID_MAX_LENGTH,
  type ListConversationsResponse,
  type ListMessagesResponse,
  type MarkReadResponse,
  type MessageCreatedEvent,
  type OpenDirectConversationResponse,
  type ParseResult,
  type PostMessageResponse,
  type ServerEvent,
  parseJson,
  parseListMessagesQuery,
  parseMarkReadRequest,
  parseOpenDirectConversationRequest,
  parsePostMessageRequest
} from '../contract'
import { errorResponse, jsonResponse } from '../http'
import { sendMessagePush } from '../push'
import {
  type MessagePosition,
  isParticipant,
  listConversationParticipants,
  listConversations,
  listMessages,
  markRead,
  openDirectConversation,
  postMessage
} from '../store'

/** Largest request body read, in bytes. A full message fits many times over. */
const REQUEST_BODY_MAX_BYTES = 32_768

function contractFailure(error: ContractError): Response {
  return errorResponse(400, 'bad_request', error.message, error.field === '' ? undefined : error.field)
}

export function methodNotAllowed(allowed: string): Response {
  return errorResponse(405, 'method_not_allowed', `Use ${allowed} for this route.`)
}

/**
 * One answer for "no such conversation" and "not a participant", so a caller
 * cannot learn which conversation ids exist.
 */
function conversationNotFound(): Response {
  return errorResponse(404, 'not_found', 'No such conversation.')
}

function bodyTooLarge(): Response {
  return errorResponse(413, 'bad_request', 'The request body is too large.')
}

/**
 * Reads the body as UTF-8 text, or returns null once it passes the cap. A
 * declared Content-Length over the cap is refused unread; otherwise the stream
 * is counted as it arrives, so an oversized body is never buffered whole.
 */
async function readBodyText(request: Request): Promise<string | null> {
  const declared = request.headers.get('Content-Length')
  if (declared !== null && Number(declared) > REQUEST_BODY_MAX_BYTES) return null
  if (request.body === null) return ''

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > REQUEST_BODY_MAX_BYTES) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }

  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

export async function readBody<T>(
  request: Request,
  parse: (input: unknown) => ParseResult<T>
): Promise<{ ok: true; value: T } | { ok: false; response: Response }> {
  const text = await readBodyText(request)
  if (text === null) return { ok: false, response: bodyTooLarge() }
  const json = parseJson(text)
  const parsed = json.ok ? parse(json.value) : json
  return parsed.ok ? parsed : { ok: false, response: contractFailure(parsed.error) }
}

// The `before` cursor is opaque to clients: "<created_at ms>_<message id>".
function encodeCursor(position: MessagePosition): string {
  return `${position.createdAt}_${position.id}`
}

function decodeCursor(cursor: string): MessagePosition | null {
  const match = /^([0-9]{1,15})_(.+)$/.exec(cursor)
  if (match === null || match[1] === undefined || match[2] === undefined) return null
  return { createdAt: Number(match[1]), id: match[2] }
}

/**
 * Sends an event to every connected participant of a conversation through the
 * AdminHub. Handlers pass it to `ctx.waitUntil`, so a slow hub never delays
 * the response. It never throws: a failure is logged and the event is dropped.
 */
async function fanOut(env: Cloudflare.Env, conversationId: string, event: ServerEvent): Promise<void> {
  try {
    const participants = await listConversationParticipants(env.DB, conversationId)
    const hub = env.ADMIN_HUB.get(env.ADMIN_HUB.idFromName(ADMIN_HUB_NAME))
    await hub.broadcast(participants, event)
  } catch (error) {
    console.error(`Failed to fan out ${event.type} event:`, error instanceof Error ? error.message : 'unknown')
  }
}

async function handleListConversations(env: Cloudflare.Env, identity: ChatIdentity): Promise<Response> {
  const body: ListConversationsResponse = { conversations: await listConversations(env.DB, identity.adminId) }
  return jsonResponse(body)
}

async function handleOpenDirect(request: Request, env: Cloudflare.Env, identity: ChatIdentity): Promise<Response> {
  const parsed = await readBody(request, parseOpenDirectConversationRequest)
  if (!parsed.ok) return parsed.response
  if (parsed.value.adminId === identity.adminId) {
    return errorResponse(400, 'bad_request', 'You cannot open a conversation with yourself.', 'adminId')
  }

  const result = await openDirectConversation(env.DB, identity.adminId, parsed.value.adminId, Date.now())
  const body: OpenDirectConversationResponse = { conversation: result.conversation, created: result.created }
  return jsonResponse(body, result.created ? 201 : 200)
}

async function handleListMessages(
  url: URL,
  env: Cloudflare.Env,
  identity: ChatIdentity,
  conversationId: string
): Promise<Response> {
  const query = parseListMessagesQuery(url.searchParams)
  if (!query.ok) return contractFailure(query.error)

  let before: MessagePosition | null = null
  if (query.value.before !== undefined) {
    before = decodeCursor(query.value.before)
    if (before === null) return errorResponse(400, 'bad_request', 'before is not a valid cursor.', 'before')
  }

  if (!(await isParticipant(env.DB, identity.adminId, conversationId))) return conversationNotFound()

  const page = await listMessages(env.DB, conversationId, before, query.value.limit)
  const body: ListMessagesResponse = {
    messages: page.messages,
    nextCursor: page.next === null ? null : encodeCursor(page.next)
  }
  return jsonResponse(body)
}

async function handlePostMessage(
  request: Request,
  env: Cloudflare.Env,
  ctx: ExecutionContext,
  identity: ChatIdentity,
  conversationId: string
): Promise<Response> {
  const parsed = await readBody(request, parsePostMessageRequest)
  if (!parsed.ok) return parsed.response

  if (!(await isParticipant(env.DB, identity.adminId, conversationId))) return conversationNotFound()

  const { clientMessageId } = parsed.value
  const result = await postMessage(
    env.DB,
    conversationId,
    identity.adminId,
    parsed.value.body,
    clientMessageId,
    Date.now()
  )

  if (result.created) {
    // Web Push and the hub fan-out run after the response; neither throws.
    ctx.waitUntil(sendMessagePush(env, result.message, identity.name))
    const event: MessageCreatedEvent = { type: 'message.created', message: result.message }
    ctx.waitUntil(fanOut(env, conversationId, event))
  }

  const body: PostMessageResponse =
    clientMessageId === undefined ? { message: result.message } : { message: result.message, clientMessageId }
  // 200, not 201, when a retry matched a message that was already stored.
  return jsonResponse(body, result.created ? 201 : 200)
}

async function handleMarkRead(
  request: Request,
  env: Cloudflare.Env,
  ctx: ExecutionContext,
  identity: ChatIdentity,
  conversationId: string
): Promise<Response> {
  const parsed = await readBody(request, parseMarkReadRequest)
  if (!parsed.ok) return parsed.response

  if (!(await isParticipant(env.DB, identity.adminId, conversationId))) return conversationNotFound()

  const result = await markRead(env.DB, conversationId, identity.adminId, parsed.value.messageId, Date.now())
  if (result === null) {
    return errorResponse(404, 'not_found', 'No such message in this conversation.', 'messageId')
  }

  // The hub fan-out runs after the response and never throws.
  const event: ConversationReadEvent = {
    type: 'conversation.read',
    conversationId,
    adminId: identity.adminId,
    lastReadMessageId: result.lastReadMessageId
  }
  ctx.waitUntil(fanOut(env, conversationId, event))

  const body: MarkReadResponse = {
    conversationId,
    lastReadMessageId: result.lastReadMessageId,
    unreadCount: result.unreadCount
  }
  return jsonResponse(body)
}

/**
 * Serves the `/conversations` routes for an authenticated caller. Returns
 * null when the path is not one of them.
 */
export async function handleConversationRoutes(
  request: Request,
  url: URL,
  env: Cloudflare.Env,
  ctx: ExecutionContext,
  identity: ChatIdentity
): Promise<Response | null> {
  const segments = url.pathname.split('/').filter((segment) => segment.length > 0)
  if (segments[0] !== 'conversations') return null

  if (segments.length === 1) {
    return request.method === 'GET' ? handleListConversations(env, identity) : methodNotAllowed('GET')
  }

  if (segments.length === 2 && segments[1] === 'direct') {
    return request.method === 'POST' ? handleOpenDirect(request, env, identity) : methodNotAllowed('POST')
  }

  if (segments.length !== 3 || segments[1] === undefined) return null

  let conversationId: string
  try {
    conversationId = decodeURIComponent(segments[1])
  } catch {
    return conversationNotFound()
  }
  if (conversationId.length > ID_MAX_LENGTH) return conversationNotFound()

  if (segments[2] === 'messages') {
    if (request.method === 'GET') return handleListMessages(url, env, identity, conversationId)
    if (request.method === 'POST') return handlePostMessage(request, env, ctx, identity, conversationId)
    return methodNotAllowed('GET or POST')
  }

  if (segments[2] === 'read') {
    return request.method === 'POST'
      ? handleMarkRead(request, env, ctx, identity, conversationId)
      : methodNotAllowed('POST')
  }

  return null
}
