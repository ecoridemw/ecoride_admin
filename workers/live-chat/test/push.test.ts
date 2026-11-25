import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  type MessageDto,
  PUSH_PREVIEW_MAX_LENGTH,
  parseErrorResponse,
  parseOpenDirectConversationResponse,
  parsePushPublicKeyResponse,
  parsePushSubscriptionResponse
} from '../src/contract'
import worker from '../src/index'
import { PUSH_TTL_SECONDS, buildMessagePushPayload, readVapidKeys } from '../src/push'
import { PUSH_SUBSCRIPTIONS_PER_ADMIN_MAX } from '../src/store'
import { ALLOWED_ORIGIN, BASE_URL, call, newAdmin } from './helpers/chat'

type Admin = Awaited<ReturnType<typeof newAdmin>>

interface BrowserSubscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
  expirationTime: number | null
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A subscription with real RFC 8291 keys, as `PushSubscription.toJSON()` returns it. */
async function browserSubscription(endpoint = `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`): Promise<BrowserSubscription> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits'
  ])) as CryptoKeyPair
  const raw = (await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer
  return {
    endpoint,
    keys: { p256dh: toBase64Url(new Uint8Array(raw)), auth: toBase64Url(crypto.getRandomValues(new Uint8Array(16))) },
    expirationTime: null
  }
}

async function subscribe(admin: Admin, subscription: BrowserSubscription): Promise<Response> {
  return call('/push/subscriptions', { method: 'POST', token: admin.token, body: subscription })
}

async function rowsFor(endpoint: string): Promise<{ admin_id: string; p256dh: string; last_success_at: number | null }[]> {
  const { results } = await env.DB.prepare(
    'SELECT admin_id, p256dh, last_success_at FROM push_subscriptions WHERE endpoint = ?1'
  )
    .bind(endpoint)
    .all<{ admin_id: string; p256dh: string; last_success_at: number | null }>()
  return results
}

async function openDirect(caller: Admin, otherId: string): Promise<string> {
  const response = await call('/conversations/direct', { method: 'POST', token: caller.token, body: { adminId: otherId } })
  const parsed = parseOpenDirectConversationResponse(await response.json())
  if (!parsed.ok) throw parsed.error
  return parsed.value.conversation.id
}

/** Posts through the Worker's own handler and waits for its `waitUntil` work. */
async function postAndSettle(
  caller: Admin,
  conversationId: string,
  body: string,
  workerEnv: Cloudflare.Env = env
): Promise<Response> {
  const ctx = createExecutionContext()
  const response = await worker.fetch(
    new Request(`${BASE_URL}/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${caller.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ body })
    }),
    workerEnv,
    ctx
  )
  await waitOnExecutionContext(ctx)
  return response
}

/** Replaces the global fetch the push sender uses. Answers each endpoint with the given status. */
function stubPushService(statuses: Record<string, number | 'throw'> = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = input instanceof Request ? input.url : String(input)
    const status = statuses[url] ?? 201
    if (status === 'throw') throw new Error('network down')
    return new Response(null, { status })
  })
}

function pushedEndpoints(spy: ReturnType<typeof stubPushService>): string[] {
  return spy.mock.calls.map(([input]) => (input instanceof Request ? input.url : String(input))).sort()
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('GET /push/vapid-public-key', () => {
  it('returns the VAPID public key without a token', async () => {
    const response = await call('/push/vapid-public-key', { headers: { Origin: ALLOWED_ORIGIN } })

    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED_ORIGIN)
    const parsed = parsePushPublicKeyResponse(await response.json())
    expect(parsed).toEqual({ ok: true, value: { publicKey: env.VAPID_PUBLIC_KEY } })
  })

  it('refuses other methods', async () => {
    const response = await call('/push/vapid-public-key', { method: 'POST' })
    expect(response.status).toBe(405)
  })

  it('answers 503 when VAPID_SUBJECT is not a mailto: or https:// URI', async () => {
    for (const subject of ['ops@example.com', 'http://example.com', 'mailto:', '']) {
      const response = await worker.fetch(
        new Request(`${BASE_URL}/push/vapid-public-key`),
        { ...env, VAPID_SUBJECT: subject },
        createExecutionContext()
      )
      expect(response.status, subject).toBe(503)
    }
    expect(readVapidKeys({ ...env, VAPID_SUBJECT: 'https://ecoride.example/contact' })).not.toBeNull()
    expect(readVapidKeys({ ...env, VAPID_SUBJECT: 'mailto:ops@example.com' })).not.toBeNull()
  })
})

describe('push subscriptions', () => {
  it('allows DELETE in a preflight', async () => {
    const response = await call('/push/subscriptions', {
      method: 'OPTIONS',
      headers: { Origin: ALLOWED_ORIGIN, 'Access-Control-Request-Method': 'DELETE' }
    })
    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('DELETE')
  })

  it('needs a chat token', async () => {
    const response = await call('/push/subscriptions', { method: 'POST', body: await browserSubscription() })
    expect(response.status).toBe(401)
  })

  it('stores one row per endpoint when the same browser subscribes twice', async () => {
    const admin = await newAdmin()
    const first = await browserSubscription()
    const renewed = await browserSubscription(first.endpoint)

    const response = await subscribe(admin, first)
    expect(response.status).toBe(200)
    expect(parsePushSubscriptionResponse(await response.json())).toEqual({ ok: true, value: { subscribed: true } })
    expect((await subscribe(admin, renewed)).status).toBe(200)

    const rows = await rowsFor(first.endpoint)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.admin_id).toBe(admin.id)
    expect(rows[0]?.p256dh).toBe(renewed.keys.p256dh)
  })

  it('moves the endpoint to another admin who signs in on the same browser', async () => {
    const first = await newAdmin()
    const second = await newAdmin()
    const subscription = await browserSubscription()

    await subscribe(first, subscription)
    await env.DB.prepare('UPDATE push_subscriptions SET last_success_at = 1 WHERE endpoint = ?1')
      .bind(subscription.endpoint)
      .run()
    await subscribe(second, subscription)

    const rows = await rowsFor(subscription.endpoint)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.admin_id).toBe(second.id)
    expect(rows[0]?.last_success_at).toBeNull()
  })

  it('refuses an endpoint that is not on a known push service', async () => {
    const admin = await newAdmin()
    for (const endpoint of ['https://localhost/send', 'https://127.0.0.1/send', 'https://push.example.com/send']) {
      const response = await subscribe(admin, await browserSubscription(endpoint))
      expect(response.status, endpoint).toBe(400)
      const parsed = parseErrorResponse(await response.json())
      expect(parsed.ok && parsed.value.error.field).toBe('endpoint')
      expect(await rowsFor(endpoint)).toHaveLength(0)
    }
  })

  it('keeps each admin to the newest subscriptions', async () => {
    const admin = await newAdmin()
    const other = await newAdmin()
    const otherSubscription = await browserSubscription()
    await subscribe(other, otherSubscription)

    const subscriptions: BrowserSubscription[] = []
    for (let index = 0; index <= PUSH_SUBSCRIPTIONS_PER_ADMIN_MAX; index += 1) {
      const subscription = await browserSubscription()
      subscriptions.push(subscription)
      expect((await subscribe(admin, subscription)).status).toBe(200)
    }

    const { results } = await env.DB.prepare('SELECT endpoint FROM push_subscriptions WHERE admin_id = ?1')
      .bind(admin.id)
      .all<{ endpoint: string }>()
    expect(results).toHaveLength(PUSH_SUBSCRIPTIONS_PER_ADMIN_MAX)
    expect(await rowsFor(subscriptions[0]?.endpoint ?? '')).toHaveLength(0)
    expect(results.map((row) => row.endpoint).sort()).toEqual(subscriptions.slice(1).map((s) => s.endpoint).sort())
    // Another admin's rows are not counted or touched.
    expect(await rowsFor(otherSubscription.endpoint)).toHaveLength(1)
  })

  it('refuses keys of the wrong size', async () => {
    const admin = await newAdmin()
    const subscription = await browserSubscription()

    const shortKey = await subscribe(admin, { ...subscription, keys: { ...subscription.keys, p256dh: 'BPubKey_-' } })
    expect(shortKey.status).toBe(400)
    const parsed = parseErrorResponse(await shortKey.json())
    expect(parsed.ok && parsed.value.error.field).toBe('keys.p256dh')

    const shortAuth = await subscribe(admin, { ...subscription, keys: { ...subscription.keys, auth: 'abcd' } })
    expect(shortAuth.status).toBe(400)
    expect(await rowsFor(subscription.endpoint)).toHaveLength(0)
  })

  it('removes only the caller’s own subscription on DELETE', async () => {
    const owner = await newAdmin()
    const other = await newAdmin()
    const subscription = await browserSubscription()
    await subscribe(owner, subscription)

    const byOther = await call('/push/subscriptions', {
      method: 'DELETE',
      token: other.token,
      body: { endpoint: subscription.endpoint }
    })
    expect(byOther.status).toBe(200)
    expect(await rowsFor(subscription.endpoint)).toHaveLength(1)

    const byOwner = await call('/push/subscriptions', {
      method: 'DELETE',
      token: owner.token,
      body: { endpoint: subscription.endpoint }
    })
    expect(byOwner.status).toBe(200)
    expect(parsePushSubscriptionResponse(await byOwner.json())).toEqual({ ok: true, value: { subscribed: false } })
    expect(await rowsFor(subscription.endpoint)).toHaveLength(0)
  })

  it('refuses other methods', async () => {
    const admin = await newAdmin()
    expect((await call('/push/subscriptions', { token: admin.token })).status).toBe(405)
  })
})

describe('push on a new message', () => {
  it('pushes to every recipient subscription, not the sender, with TTL and VAPID headers', async () => {
    const sender = await newAdmin()
    const recipient = await newAdmin()
    const conversationId = await openDirect(sender, recipient.id)
    const phone = await browserSubscription()
    const laptop = await browserSubscription()
    const senderBrowser = await browserSubscription()
    await subscribe(recipient, phone)
    await subscribe(recipient, laptop)
    await subscribe(sender, senderBrowser)

    const spy = stubPushService()
    const response = await postAndSettle(sender, conversationId, 'Hello there')

    expect(response.status).toBe(201)
    expect(pushedEndpoints(spy)).toEqual([laptop.endpoint, phone.endpoint].sort())
    for (const [, init] of spy.mock.calls) {
      const headers = new Headers(init?.headers)
      expect(init?.method?.toUpperCase()).toBe('POST')
      expect(headers.get('TTL')).toBe(String(PUSH_TTL_SECONDS))
      expect(headers.get('Urgency')).toBe('high')
      expect(headers.get('Content-Encoding')).toBe('aes128gcm')
      expect(headers.get('Authorization')).toMatch(new RegExp(`^vapid t=[^,]+, k=${env.VAPID_PUBLIC_KEY}$`))
    }

    expect((await rowsFor(phone.endpoint))[0]?.last_success_at).toEqual(expect.any(Number))
    expect((await rowsFor(senderBrowser.endpoint))[0]?.last_success_at).toBeNull()
  })

  it('deletes subscriptions answered 404 or 410 and keeps the others', async () => {
    const sender = await newAdmin()
    const recipient = await newAdmin()
    const conversationId = await openDirect(sender, recipient.id)
    const notFound = await browserSubscription()
    const gone = await browserSubscription()
    const serverError = await browserSubscription()
    const tooMany = await browserSubscription()
    for (const subscription of [notFound, gone, serverError, tooMany]) await subscribe(recipient, subscription)

    const spy = stubPushService({
      [notFound.endpoint]: 404,
      [gone.endpoint]: 410,
      [serverError.endpoint]: 500,
      [tooMany.endpoint]: 429
    })
    const response = await postAndSettle(sender, conversationId, 'Are you there?')

    expect(response.status).toBe(201)
    expect(spy).toHaveBeenCalledTimes(4)
    expect(await rowsFor(notFound.endpoint)).toHaveLength(0)
    expect(await rowsFor(gone.endpoint)).toHaveLength(0)
    expect(await rowsFor(serverError.endpoint)).toHaveLength(1)
    expect(await rowsFor(tooMany.endpoint)).toHaveLength(1)
    expect((await rowsFor(serverError.endpoint))[0]?.last_success_at).toBeNull()
  })

  it('still answers 201 when the push service is unreachable', async () => {
    const sender = await newAdmin()
    const recipient = await newAdmin()
    const conversationId = await openDirect(sender, recipient.id)
    const subscription = await browserSubscription()
    await subscribe(recipient, subscription)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const spy = stubPushService({ [subscription.endpoint]: 'throw' })
    const response = await postAndSettle(sender, conversationId, 'Hello')

    expect(response.status).toBe(201)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(await rowsFor(subscription.endpoint)).toHaveLength(1)
  })

  it('sends nothing when VAPID_SUBJECT is not a mailto: or https:// URI', async () => {
    const sender = await newAdmin()
    const recipient = await newAdmin()
    const conversationId = await openDirect(sender, recipient.id)
    await subscribe(recipient, await browserSubscription())
    const spy = stubPushService()

    const response = await postAndSettle(sender, conversationId, 'Hello', { ...env, VAPID_SUBJECT: 'ops@example.com' })

    expect(response.status).toBe(201)
    expect(spy).not.toHaveBeenCalled()
  })

  it('sends nothing for a retried post that stored no new message', async () => {
    const sender = await newAdmin()
    const recipient = await newAdmin()
    const conversationId = await openDirect(sender, recipient.id)
    await subscribe(recipient, await browserSubscription())
    const spy = stubPushService()

    const send = async () => {
      const ctx = createExecutionContext()
      const response = await worker.fetch(
        new Request(`${BASE_URL}/conversations/${conversationId}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${sender.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ body: 'Once', clientMessageId: 'retry-1' })
        }),
        env,
        ctx
      )
      await waitOnExecutionContext(ctx)
      return response.status
    }

    expect(await send()).toBe(201)
    expect(await send()).toBe(200)
    expect(spy).toHaveBeenCalledTimes(1)
  })
})

describe('push payload', () => {
  const message: MessageDto = {
    id: 'm1',
    conversationId: 'c1',
    senderId: 'a1',
    body: 'x',
    createdAt: '2026-11-25T10:00:00.000Z'
  }

  it('carries ids, the sender name and a short preview only', () => {
    const body = `Line one\n\n  line two ${'word '.repeat(200)}`
    const payload = buildMessagePushPayload({ ...message, body }, '  Jane   Banda ')

    expect(Object.keys(payload).sort()).toEqual(['conversationId', 'messageId', 'preview', 'senderName', 'type'])
    expect(payload).toMatchObject({ type: 'message.created', conversationId: 'c1', messageId: 'm1', senderName: 'Jane Banda' })
    expect(payload.preview.startsWith('Line one line two word')).toBe(true)
    expect(payload.preview.endsWith('…')).toBe(true)
    expect(Array.from(payload.preview).length).toBeLessThanOrEqual(PUSH_PREVIEW_MAX_LENGTH + 1)
  })

  it('keeps a short body whole and never splits an emoji', () => {
    expect(buildMessagePushPayload({ ...message, body: 'Hi 👋' }, '').preview).toBe('Hi 👋')
    const emoji = buildMessagePushPayload({ ...message, body: '👋'.repeat(PUSH_PREVIEW_MAX_LENGTH + 5) }, 'A')
    expect(emoji.preview).toBe(`${'👋'.repeat(PUSH_PREVIEW_MAX_LENGTH)}…`)
  })

  it('names an admin without a display name', () => {
    expect(buildMessagePushPayload(message, '   ').senderName).toBe('An admin')
  })
})
