import {
  createExecutionContext,
  evictDurableObject,
  runDurableObjectAlarm,
  runInDurableObject,
  waitOnExecutionContext
} from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { ADMIN_HUB_NAME, type AdminHub } from '../src/admin-hub'
import {
  type ConversationReadEvent,
  LIVE_CHAT_SUBPROTOCOL,
  type MessageCreatedEvent,
  type ServerEvent,
  WS_CLOSE_TOKEN_EXPIRED,
  WS_REASON_TOKEN_EXPIRED,
  parseErrorResponse,
  parseServerEvent
} from '../src/contract'
import worker from '../src/index'
import { ALLOWED_ORIGIN, BASE_URL, call, mintToken, newAdmin } from './helpers/chat'

interface ConnectOptions {
  token?: string
  subprotocols?: string[]
  origin?: string | null
  headers?: Record<string, string>
}

/**
 * Opens /ws through the Worker. Read or cancel the body of every non-101
 * response: an unread hub response keeps a request open on the AdminHub, and
 * evictDurableObject then waits for it to drain.
 */
async function connectWs(options: ConnectOptions = {}): Promise<Response> {
  const headers = new Headers(options.headers)
  if (!headers.has('Upgrade')) headers.set('Upgrade', 'websocket')
  if (options.origin !== undefined) {
    if (options.origin !== null) headers.set('Origin', options.origin)
  } else {
    headers.set('Origin', ALLOWED_ORIGIN)
  }

  if (options.subprotocols !== undefined) {
    headers.set('Sec-WebSocket-Protocol', options.subprotocols.join(', '))
  } else if (options.token !== undefined) {
    headers.set('Sec-WebSocket-Protocol', `${LIVE_CHAT_SUBPROTOCOL}, ${options.token}`)
  }

  return exports.default.fetch(new Request(`${BASE_URL}/ws`, { headers }))
}

function collectEvents(ws: WebSocket): ServerEvent[] {
  const events: ServerEvent[] = []
  ws.addEventListener('message', (event) => {
    try {
      const data = typeof event.data === 'string' ? JSON.parse(event.data) : null
      const parsed = parseServerEvent(data)
      if (parsed.ok) events.push(parsed.value)
    } catch {}
  })
  return events
}

function waitForEvent<T extends ServerEvent = ServerEvent>(
  ws: WebSocket,
  predicate: (event: ServerEvent) => boolean,
  timeoutMs = 2000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for event after ${timeoutMs}ms`))
    }, timeoutMs)

    ws.addEventListener('message', (event) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : null
        const parsed = parseServerEvent(data)
        if (parsed.ok && predicate(parsed.value)) {
          clearTimeout(timer)
          resolve(parsed.value as T)
        }
      } catch (err) {
        clearTimeout(timer)
        reject(err)
      }
    })
  })
}

function waitForClose(ws: WebSocket, timeoutMs = 2000): Promise<{ code: number; reason: string }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for close after ${timeoutMs}ms`))
    }, timeoutMs)

    ws.addEventListener('close', (event) => {
      clearTimeout(timer)
      resolve({ code: event.code, reason: event.reason })
    })
  })
}

/** Posts through the Worker's own handler and waits for its `waitUntil` work, the hub fan-out included. */
async function postAndSettle(token: string, conversationId: string, body: unknown): Promise<Response> {
  const ctx = createExecutionContext()
  const response = await worker.fetch(
    new Request(`${BASE_URL}/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }),
    env,
    ctx
  )
  await waitOnExecutionContext(ctx)
  return response
}

function hubStub(): DurableObjectStub<AdminHub> {
  return env.ADMIN_HUB.get(env.ADMIN_HUB.idFromName(ADMIN_HUB_NAME))
}

function readAlarm(): Promise<number | null> {
  return runInDurableObject(hubStub(), (_instance, state) => state.storage.getAlarm())
}

/**
 * Moves the scheduled alarm an hour out, so the runtime cannot fire it while a
 * test waits for a token to expire. runDurableObjectAlarm still runs it at once,
 * so the test, not the clock, decides when alarm() runs.
 */
async function holdAlarm(): Promise<void> {
  await runInDurableObject(hubStub(), (_instance, state) => state.storage.setAlarm(Date.now() + 3_600_000))
}

/** Connects an admin whose chat token expires in the given number of seconds. */
async function connectExpiring(
  expiresIn: number
): Promise<{ adminId: string; ws: WebSocket; expiresAtMs: number }> {
  const admin = await newAdmin()
  const before = Math.floor(Date.now() / 1000)
  const response = await connectWs({ token: await mintToken({ sub: admin.id, expiresIn }) })
  expect(response.status).toBe(101)
  const ws = response.webSocket!
  ws.accept()
  return { adminId: admin.id, ws, expiresAtMs: (before + expiresIn) * 1000 }
}

describe('WebSocket upgrade handshake and authentication', () => {
  it('successfully upgrades with echoed subprotocol only', async () => {
    const admin = await newAdmin()
    const response = await connectWs({ token: admin.token })

    expect(response.status).toBe(101)
    expect(response.headers.get('Sec-WebSocket-Protocol')).toBe(LIVE_CHAT_SUBPROTOCOL)
    // The chat token must never be echoed in the response headers.
    expect(response.headers.get('Sec-WebSocket-Protocol')).not.toContain(admin.token)
    expect(response.webSocket).not.toBeNull()

    const ws = response.webSocket!
    ws.accept()
    ws.close()
  })

  it('rejects upgrade when origin is missing or disallowed', async () => {
    const token = await mintToken()

    // Missing Origin
    const noOrigin = await connectWs({ token, origin: null })
    expect(noOrigin.status).toBe(403)
    const parsedNoOrigin = parseErrorResponse(await noOrigin.json())
    expect(parsedNoOrigin.ok && parsedNoOrigin.value.error.code).toBe('forbidden')

    // Disallowed Origin
    const evilOrigin = await connectWs({ token, origin: 'https://evil.com' })
    expect(evilOrigin.status).toBe(403)
    const parsedEvil = parseErrorResponse(await evilOrigin.json())
    expect(parsedEvil.ok && parsedEvil.value.error.code).toBe('forbidden')

    // Wildcard origin
    const wildcardOrigin = await connectWs({ token, origin: '*' })
    expect(wildcardOrigin.status).toBe(403)
    await wildcardOrigin.body?.cancel()
  })

  it('rejects upgrade when token is missing or protocol format is invalid', async () => {
    // Missing Sec-WebSocket-Protocol header entirely
    const noHeader = await connectWs({ origin: ALLOWED_ORIGIN })
    expect(noHeader.status).toBe(401)
    const parsedNoHeader = parseErrorResponse(await noHeader.json())
    expect(parsedNoHeader.ok && parsedNoHeader.value.error.code).toBe('unauthorized')

    // Only subprotocol name without token
    const noToken = await connectWs({ subprotocols: [LIVE_CHAT_SUBPROTOCOL] })
    expect(noToken.status).toBe(401)
    await noToken.body?.cancel()

    // Wrong subprotocol name
    const token = await mintToken()
    const wrongProtocol = await connectWs({ subprotocols: ['other-protocol.v1', token] })
    expect(wrongProtocol.status).toBe(401)
    await wrongProtocol.body?.cancel()

    // Extra subprotocols
    const extraProtocols = await connectWs({ subprotocols: [LIVE_CHAT_SUBPROTOCOL, token, 'extra'] })
    expect(extraProtocols.status).toBe(401)
    await extraProtocols.body?.cancel()
  })

  it.each<[string, Parameters<typeof mintToken>[0]]>([
    ['an expired token', { expiresIn: -60 }],
    ['a token signed with another key', { secret: 'wrong-key-secret-that-fails' }],
    ['a token for another audience', { audience: 'ecoride-admin' }],
    ['a token from another issuer', { issuer: 'another-issuer' }],
    ['a token without admin role', { roles: ['driver'] }],
    ['a token with no roles', { roles: [] }]
  ])('rejects upgrade with %s', async (_label, options) => {
    const token = await mintToken(options)
    const response = await connectWs({ token })

    expect(response.status).toBe(401)
    const parsed = parseErrorResponse(await response.json())
    expect(parsed.ok && parsed.value.error.code).toBe('unauthorized')
  })

  it('rejects upgrade with invalid non-JWT string', async () => {
    const response = await connectWs({ token: 'not-a-valid-jwt' })

    expect(response.status).toBe(401)
    const parsed = parseErrorResponse(await response.json())
    expect(parsed.ok && parsed.value.error.code).toBe('unauthorized')
  })

  it('rejects non-GET request to /ws', async () => {
    const token = await mintToken()
    const response = await exports.default.fetch(
      new Request(`${BASE_URL}/ws`, {
        method: 'POST',
        headers: {
          Origin: ALLOWED_ORIGIN,
          'Sec-WebSocket-Protocol': `${LIVE_CHAT_SUBPROTOCOL}, ${token}`
        }
      })
    )

    expect(response.status).toBe(405)
  })

  it('rejects request to /ws without Upgrade header', async () => {
    const token = await mintToken()
    const response = await exports.default.fetch(
      new Request(`${BASE_URL}/ws`, {
        method: 'GET',
        headers: {
          Origin: ALLOWED_ORIGIN,
          'Sec-WebSocket-Protocol': `${LIVE_CHAT_SUBPROTOCOL}, ${token}`
        }
      })
    )

    expect(response.status).toBe(400)
    await response.body?.cancel()
  })

  it('answers ping with pong via auto-response without waking the object', async () => {
    const admin = await newAdmin()
    const response = await connectWs({ token: admin.token })
    expect(response.status).toBe(101)

    const ws = response.webSocket!
    ws.accept()

    // Hibernate the hub; the socket stays open.
    await evictDurableObject(hubStub())

    const pongPromise = new Promise<string>((resolve) => {
      ws.addEventListener('message', (event) => {
        if (event.data === 'pong') resolve('pong')
      })
    })

    ws.send('ping')
    expect(await pongPromise).toBe('pong')

    // Eviction rejects when the object is not running, so the runtime
    // answered the ping without constructing the hub again.
    await expect(evictDurableObject(hubStub())).rejects.toThrow()
    ws.close()
  })
})

describe('Realtime fan-out and scoping', () => {
  it('fans out new message and mark read events to conversation participants', async () => {
    const admin1 = await newAdmin()
    const admin2 = await newAdmin()

    // 1. Open direct conversation between admin1 and admin2
    const openRes = await call('/conversations/direct', {
      method: 'POST',
      token: admin1.token,
      body: { adminId: admin2.id }
    })
    expect(openRes.status).toBe(201)
    const { conversation } = (await openRes.json()) as { conversation: { id: string } }
    const conversationId = conversation.id

    // 2. Connect both admins to /ws
    const ws1Res = await connectWs({ token: admin1.token })
    const ws2Res = await connectWs({ token: admin2.token })
    expect(ws1Res.status).toBe(101)
    expect(ws2Res.status).toBe(101)

    const ws1 = ws1Res.webSocket!
    const ws2 = ws2Res.webSocket!
    ws1.accept()
    ws2.accept()

    // 3. Post a message from admin1
    const msg1Promise = waitForEvent<MessageCreatedEvent>(ws1, (e) => e.type === 'message.created')
    const msg2Promise = waitForEvent<MessageCreatedEvent>(ws2, (e) => e.type === 'message.created')

    const postRes = await call(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      token: admin1.token,
      body: { body: 'Hello Admin 2!' }
    })
    expect(postRes.status).toBe(201)
    const postBody = (await postRes.json()) as { message: { id: string; body: string } }

    const event1 = await msg1Promise
    const event2 = await msg2Promise

    expect(event1.type).toBe('message.created')
    expect(event1.message.id).toBe(postBody.message.id)
    expect(event1.message.body).toBe('Hello Admin 2!')
    expect(event1.message.senderId).toBe(admin1.id)

    expect(event2.type).toBe('message.created')
    expect(event2.message.id).toBe(postBody.message.id)
    expect(event2.message.body).toBe('Hello Admin 2!')
    expect(event2.message.senderId).toBe(admin1.id)

    // 4. Mark read from admin2
    const read1Promise = waitForEvent<ConversationReadEvent>(ws1, (e) => e.type === 'conversation.read')
    const read2Promise = waitForEvent<ConversationReadEvent>(ws2, (e) => e.type === 'conversation.read')

    const readRes = await call(`/conversations/${conversationId}/read`, {
      method: 'POST',
      token: admin2.token,
      body: { messageId: postBody.message.id }
    })
    expect(readRes.status).toBe(200)

    const readEvent1 = await read1Promise
    const readEvent2 = await read2Promise

    expect(readEvent1.type).toBe('conversation.read')
    expect(readEvent1.conversationId).toBe(conversationId)
    expect(readEvent1.adminId).toBe(admin2.id)
    expect(readEvent1.lastReadMessageId).toBe(postBody.message.id)

    expect(readEvent2.type).toBe('conversation.read')
    expect(readEvent2.conversationId).toBe(conversationId)
    expect(readEvent2.adminId).toBe(admin2.id)
    expect(readEvent2.lastReadMessageId).toBe(postBody.message.id)

    ws1.close()
    ws2.close()
  })

  it('does not leak events to admins outside the conversation', async () => {
    const admin1 = await newAdmin()
    const admin2 = await newAdmin()
    const admin3 = await newAdmin() // Outside conversation

    // Open direct conversation between admin1 and admin2
    const openRes = await call('/conversations/direct', {
      method: 'POST',
      token: admin1.token,
      body: { adminId: admin2.id }
    })
    const { conversation } = (await openRes.json()) as { conversation: { id: string } }
    const conversationId = conversation.id

    // Connect admin2 and admin3
    const ws2Res = await connectWs({ token: admin2.token })
    const ws3Res = await connectWs({ token: admin3.token })
    const ws2 = ws2Res.webSocket!
    const ws3 = ws3Res.webSocket!
    ws2.accept()
    ws3.accept()

    const admin3Events = collectEvents(ws3)

    // Admin1 posts a message
    const msg2Promise = waitForEvent<MessageCreatedEvent>(ws2, (e) => e.type === 'message.created')
    const postRes = await call(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      token: admin1.token,
      body: { body: 'Confidential discussion' }
    })
    expect(postRes.status).toBe(201)
    const postBody = (await postRes.json()) as { message: { id: string } }
    await msg2Promise

    // Admin2 marks read
    const read2Promise = waitForEvent<ConversationReadEvent>(ws2, (e) => e.type === 'conversation.read')
    await call(`/conversations/${conversationId}/read`, {
      method: 'POST',
      token: admin2.token,
      body: { messageId: postBody.message.id }
    })
    await read2Promise

    // Give a brief tick to confirm no stray frames reached admin3
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(admin3Events).toHaveLength(0)

    ws2.close()
    ws3.close()
  })

  it('delivers events to all open tabs for a connected participant', async () => {
    const admin1 = await newAdmin()
    const admin2 = await newAdmin()

    // Open direct conversation
    const openRes = await call('/conversations/direct', {
      method: 'POST',
      token: admin1.token,
      body: { adminId: admin2.id }
    })
    const { conversation } = (await openRes.json()) as { conversation: { id: string } }

    // Admin2 connects two tabs
    const ws2Tab1Res = await connectWs({ token: admin2.token })
    const ws2Tab2Res = await connectWs({ token: admin2.token })
    const tab1 = ws2Tab1Res.webSocket!
    const tab2 = ws2Tab2Res.webSocket!
    tab1.accept()
    tab2.accept()

    const tab1Promise = waitForEvent<MessageCreatedEvent>(tab1, (e) => e.type === 'message.created')
    const tab2Promise = waitForEvent<MessageCreatedEvent>(tab2, (e) => e.type === 'message.created')

    // Admin1 sends a message
    await call(`/conversations/${conversation.id}/messages`, {
      method: 'POST',
      token: admin1.token,
      body: { body: 'Multi-tab test' }
    })

    const event1 = await tab1Promise
    const event2 = await tab2Promise

    expect(event1.message.body).toBe('Multi-tab test')
    expect(event2.message.body).toBe('Multi-tab test')

    tab1.close()
    tab2.close()
  })

  it('does not fan out a duplicate event on an idempotent postMessage retry', async () => {
    const admin1 = await newAdmin()
    const admin2 = await newAdmin()

    const openRes = await call('/conversations/direct', {
      method: 'POST',
      token: admin1.token,
      body: { adminId: admin2.id }
    })
    const { conversation } = (await openRes.json()) as { conversation: { id: string } }

    const ws2Res = await connectWs({ token: admin2.token })
    const ws2 = ws2Res.webSocket!
    ws2.accept()

    const events = collectEvents(ws2)
    const clientMessageId = crypto.randomUUID()

    // First post: wait for its fan-out and for the frame to arrive.
    const firstEvent = waitForEvent(ws2, (e) => e.type === 'message.created')
    const firstPost = await postAndSettle(admin1.token, conversation.id, { body: 'First attempt', clientMessageId })
    expect(firstPost.status).toBe(201)
    await firstEvent
    expect(events).toHaveLength(1)

    // Idempotent retry with the same clientMessageId. Settling its execution
    // context means any fan-out it started has already been sent.
    const retryPost = await postAndSettle(admin1.token, conversation.id, { body: 'First attempt', clientMessageId })
    expect(retryPost.status).toBe(200)

    // Give a stray frame a tick to land before asserting none came.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(events).toHaveLength(1)

    ws2.close()
  })
})

describe('Socket lifecycle and token expiry', () => {
  it('closes the socket when its token expires via DO alarm', async () => {
    const { ws, expiresAtMs } = await connectExpiring(2)

    // The alarm is scheduled for the token expiry.
    expect(await readAlarm()).toBe(expiresAtMs)
    await holdAlarm()

    await new Promise((resolve) => setTimeout(resolve, 2100))
    // Listen only now: the held alarm means nothing closes the socket before
    // runDurableObjectAlarm, and the close wait times out after 2 seconds.
    const closePromise = waitForClose(ws)

    expect(await runDurableObjectAlarm(hubStub())).toBe(true)

    const closeResult = await closePromise
    expect(closeResult.code).toBe(WS_CLOSE_TOKEN_EXPIRED)
    expect(closeResult.reason).toBe(WS_REASON_TOKEN_EXPIRED)
  })

  it('reschedules the alarm to the next expiry after closing an expired socket', async () => {
    const early = await connectExpiring(2)
    const late = await connectExpiring(60)

    // The earlier expiry wins the first alarm.
    expect(await readAlarm()).toBe(early.expiresAtMs)
    await holdAlarm()

    await new Promise((resolve) => setTimeout(resolve, 2100))
    const earlyClose = waitForClose(early.ws)

    expect(await runDurableObjectAlarm(hubStub())).toBe(true)

    expect((await earlyClose).code).toBe(WS_CLOSE_TOKEN_EXPIRED)
    expect(await readAlarm()).toBe(late.expiresAtMs)

    late.ws.close()
  })

  it('closes a socket whose attachment carries no expiry', async () => {
    const { adminId, ws } = await connectExpiring(60)
    const closePromise = waitForClose(ws)

    await runInDurableObject(hubStub(), async (instance, state) => {
      for (const socket of state.getWebSockets(adminId)) socket.serializeAttachment(null)
      await instance['checkExpiredSockets']()
    })

    const closeResult = await closePromise
    expect(closeResult.code).toBe(WS_CLOSE_TOKEN_EXPIRED)
  })
})
