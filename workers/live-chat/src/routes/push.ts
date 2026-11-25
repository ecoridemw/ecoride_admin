import type { ChatIdentity } from '../auth'
import {
  type PushPublicKeyResponse,
  type PushSubscriptionResponse,
  parsePushPublicKeyResponse,
  parsePushSubscribeRequest,
  parsePushUnsubscribeRequest
} from '../contract'
import { errorResponse, jsonResponse } from '../http'
import { readVapidKeys } from '../push'
import { deletePushSubscription, upsertPushSubscription } from '../store'
import { methodNotAllowed, readBody } from './conversations'

export const PUSH_PUBLIC_KEY_PATH = '/push/vapid-public-key'
const PUSH_SUBSCRIPTIONS_PATH = '/push/subscriptions'

/** Longest User-Agent stored with a subscription. */
const USER_AGENT_MAX_LENGTH = 256

/** Decodes base64url (padding optional), or returns null. */
function decodeBase64Url(text: string): Uint8Array | null {
  try {
    const base64 = text.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
    return Uint8Array.from(binary, (char) => char.charCodeAt(0))
  } catch {
    return null
  }
}

/** The fixed key sizes of RFC 8291, so a bad key is refused now rather than failing every push later. */
function keySizeError(p256dh: string, auth: string): Response | null {
  const point = decodeBase64Url(p256dh)
  // An uncompressed P-256 point: 0x04 followed by 32-byte x and y.
  if (point === null || point.length !== 65 || point[0] !== 0x04) {
    return errorResponse(400, 'bad_request', 'keys.p256dh must be an uncompressed P-256 public key.', 'keys.p256dh')
  }
  const secret = decodeBase64Url(auth)
  if (secret === null || secret.length !== 16) {
    return errorResponse(400, 'bad_request', 'keys.auth must be a 16-byte secret.', 'keys.auth')
  }
  return null
}

/**
 * GET /push/vapid-public-key: the VAPID public key for `pushManager.subscribe`.
 * Public, like /health: the key is not a secret.
 */
export function handlePushPublicKey(request: Request, env: Cloudflare.Env): Response {
  if (request.method !== 'GET') return methodNotAllowed('GET')
  const vapid = readVapidKeys(env)
  // Checked with the admin app's parser, so a malformed setting is reported
  // here instead of failing in the browser.
  const parsed = vapid === null ? null : parsePushPublicKeyResponse({ publicKey: vapid.publicKey })
  if (parsed === null || !parsed.ok) {
    return errorResponse(503, 'not_implemented', 'Push notifications are not configured.')
  }
  const body: PushPublicKeyResponse = parsed.value
  return jsonResponse(body)
}

async function handleSubscribe(request: Request, env: Cloudflare.Env, identity: ChatIdentity): Promise<Response> {
  const parsed = await readBody(request, parsePushSubscribeRequest)
  if (!parsed.ok) return parsed.response
  const { endpoint, keys, expirationTime } = parsed.value

  const invalidKey = keySizeError(keys.p256dh, keys.auth)
  if (invalidKey !== null) return invalidKey

  const userAgent = request.headers.get('User-Agent')
  await upsertPushSubscription(
    env.DB,
    identity.adminId,
    { endpoint, p256dh: keys.p256dh, auth: keys.auth, expirationTime },
    userAgent === null ? null : userAgent.slice(0, USER_AGENT_MAX_LENGTH),
    Date.now()
  )
  const body: PushSubscriptionResponse = { subscribed: true }
  return jsonResponse(body)
}

async function handleUnsubscribe(request: Request, env: Cloudflare.Env, identity: ChatIdentity): Promise<Response> {
  const parsed = await readBody(request, parsePushUnsubscribeRequest)
  if (!parsed.ok) return parsed.response
  // Idempotent: an unknown endpoint, or another admin's, answers the same.
  await deletePushSubscription(env.DB, identity.adminId, parsed.value.endpoint)
  const body: PushSubscriptionResponse = { subscribed: false }
  return jsonResponse(body)
}

/**
 * Serves the authenticated `/push` routes. Returns null when the path is not
 * one of them.
 */
export async function handlePushRoutes(
  request: Request,
  url: URL,
  env: Cloudflare.Env,
  identity: ChatIdentity
): Promise<Response | null> {
  if (url.pathname !== PUSH_SUBSCRIPTIONS_PATH) return null
  if (request.method === 'POST') return handleSubscribe(request, env, identity)
  if (request.method === 'DELETE') return handleUnsubscribe(request, env, identity)
  return methodNotAllowed('POST or DELETE')
}
