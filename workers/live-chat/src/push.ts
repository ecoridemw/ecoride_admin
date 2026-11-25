import { buildPushPayload, type VapidKeys } from '@block65/webcrypto-web-push'
import { type MessageDto, PUSH_PREVIEW_MAX_LENGTH, type PushMessagePayload } from './contract'
import {
  type StoredPushSubscription,
  deletePushSubscriptionsById,
  listRecipientPushSubscriptions,
  markPushSubscriptionsDelivered
} from './store'

/** How long a push service keeps an undelivered notification, in seconds (one day). */
export const PUSH_TTL_SECONDS = 86_400

const SENDER_NAME_MAX_LENGTH = 80
const SENDER_NAME_FALLBACK = 'An admin'

/**
 * The VAPID key pair and subject, or null when any of them is not configured.
 * RFC 8292 requires a `mailto:` or `https:` subject; any other subject counts
 * as not configured, so the public key route answers 503 and nothing is sent.
 */
export function readVapidKeys(env: Cloudflare.Env): VapidKeys | null {
  const read = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')
  const publicKey = read(env.VAPID_PUBLIC_KEY)
  const privateKey = read(env.VAPID_PRIVATE_KEY)
  const subject = read(env.VAPID_SUBJECT)
  if (publicKey.length === 0 || privateKey.length === 0) return null
  if (!/^(mailto:|https:\/\/)\S+$/.test(subject)) return null
  return { publicKey, privateKey, subject }
}

/** Cuts text to `max` code points, so a surrogate pair is never split. */
function truncate(text: string, max: number): string {
  const points = Array.from(text)
  return points.length <= max ? text : `${points.slice(0, max).join('').trimEnd()}…`
}

/** The notification data for a new message: ids, sender name and a short preview only. */
export function buildMessagePushPayload(message: MessageDto, senderName: string): PushMessagePayload {
  const name = senderName.replace(/\s+/g, ' ').trim()
  return {
    type: 'message.created',
    conversationId: message.conversationId,
    messageId: message.id,
    senderName: name.length === 0 ? SENDER_NAME_FALLBACK : truncate(name, SENDER_NAME_MAX_LENGTH),
    preview: truncate(message.body.replace(/\s+/g, ' ').trim(), PUSH_PREVIEW_MAX_LENGTH)
  }
}

type DeliveryOutcome = 'delivered' | 'gone' | 'failed'

async function deliver(
  subscription: StoredPushSubscription,
  payload: PushMessagePayload,
  vapid: VapidKeys
): Promise<DeliveryOutcome> {
  try {
    const { method, headers, body } = await buildPushPayload(
      { data: { ...payload }, options: { ttl: PUSH_TTL_SECONDS, urgency: 'high' } },
      subscription,
      vapid
    )
    const response = await fetch(subscription.endpoint, { method, headers, body })
    // Release the connection; the push service's body is not needed.
    await response.body?.cancel()
    if (response.ok) return 'delivered'
    // RFC 8030: 404 and 410 mean the subscription no longer exists.
    if (response.status === 404 || response.status === 410) return 'gone'
    // The endpoint is a capability URL, so only the row id and status are logged.
    console.error(`Push to subscription ${subscription.id} failed with status ${response.status}.`)
    return 'failed'
  } catch (error) {
    console.error(
      `Push to subscription ${subscription.id} failed:`,
      error instanceof Error ? error.message : 'unknown'
    )
    return 'failed'
  }
}

/**
 * Sends a Web Push for a new message to every subscription of every
 * participant except the sender. Rows the push service reports gone (404 or
 * 410) are deleted; other failures leave the row in place. Never throws, so
 * it is safe inside `ctx.waitUntil`.
 */
export async function sendMessagePush(env: Cloudflare.Env, message: MessageDto, senderName: string): Promise<void> {
  try {
    const vapid = readVapidKeys(env)
    if (vapid === null) return

    const now = Date.now()
    const subscriptions = await listRecipientPushSubscriptions(env.DB, message.conversationId, message.senderId, now)
    if (subscriptions.length === 0) return

    const payload = buildMessagePushPayload(message, senderName)
    const outcomes = await Promise.all(subscriptions.map((subscription) => deliver(subscription, payload, vapid)))

    const gone = subscriptions.filter((_, index) => outcomes[index] === 'gone').map((subscription) => subscription.id)
    const delivered = subscriptions
      .filter((_, index) => outcomes[index] === 'delivered')
      .map((subscription) => subscription.id)

    await deletePushSubscriptionsById(env.DB, gone)
    await markPushSubscriptionsDelivered(env.DB, delivered, now)
  } catch (error) {
    console.error('Failed to send message push:', error instanceof Error ? error.message : 'unknown')
  }
}
