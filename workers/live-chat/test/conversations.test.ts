import { env, exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import {
  type ConversationDto,
  type MessageDto,
  parseErrorResponse,
  parseListConversationsResponse,
  parseListMessagesResponse,
  parseMarkReadResponse,
  parseOpenDirectConversationResponse,
  parsePostMessageResponse
} from '../src/contract'
import { BASE_URL, call, newAdmin } from './helpers/chat'

type Admin = Awaited<ReturnType<typeof newAdmin>>

async function expectError(response: Response, status: number, code: string, field?: string): Promise<void> {
  expect(response.status).toBe(status)
  const parsed = parseErrorResponse(await response.json())
  expect(parsed.ok).toBe(true)
  if (!parsed.ok) return
  expect(parsed.value.error.code).toBe(code)
  if (field !== undefined) expect(parsed.value.error.field).toBe(field)
}

async function openDirect(caller: Admin, otherId: string): Promise<{ conversation: ConversationDto; created: boolean }> {
  const response = await call('/conversations/direct', {
    method: 'POST',
    token: caller.token,
    body: { adminId: otherId }
  })
  const parsed = parseOpenDirectConversationResponse(await response.json())
  if (!parsed.ok) throw parsed.error
  return parsed.value
}

async function post(caller: Admin, conversationId: string, body: string): Promise<MessageDto> {
  const response = await call(`/conversations/${conversationId}/messages`, {
    method: 'POST',
    token: caller.token,
    body: { body }
  })
  expect(response.status).toBe(201)
  const parsed = parsePostMessageResponse(await response.json())
  if (!parsed.ok) throw parsed.error
  return parsed.value.message
}

async function listConversations(caller: Admin): Promise<ConversationDto[]> {
  const response = await call('/conversations', { token: caller.token })
  expect(response.status).toBe(200)
  const parsed = parseListConversationsResponse(await response.json())
  if (!parsed.ok) throw parsed.error
  return parsed.value.conversations
}

async function listMessages(
  caller: Admin,
  conversationId: string,
  query = ''
): Promise<{ messages: MessageDto[]; nextCursor: string | null }> {
  const response = await call(`/conversations/${conversationId}/messages${query}`, { token: caller.token })
  expect(response.status).toBe(200)
  const parsed = parseListMessagesResponse(await response.json())
  if (!parsed.ok) throw parsed.error
  return parsed.value
}

async function markRead(caller: Admin, conversationId: string, messageId: string) {
  const response = await call(`/conversations/${conversationId}/read`, {
    method: 'POST',
    token: caller.token,
    body: { messageId }
  })
  expect(response.status).toBe(200)
  const parsed = parseMarkReadResponse(await response.json())
  if (!parsed.ok) throw parsed.error
  return parsed.value
}

/** Stores messages directly, to control `created_at` exactly. */
async function seedMessages(
  conversationId: string,
  senderId: string,
  rows: Array<{ id: string; createdAt: number }>
): Promise<void> {
  const insert = env.DB.prepare(
    'INSERT INTO messages (id, conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)'
  )
  await env.DB.batch(rows.map((row) => insert.bind(row.id, conversationId, senderId, `Body ${row.id}`, row.createdAt)))
}

describe('POST /conversations/direct', () => {
  it('creates a direct conversation with both participants', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]

    const response = await call('/conversations/direct', {
      method: 'POST',
      token: alice.token,
      body: { adminId: bob.id }
    })

    expect(response.status).toBe(201)
    const parsed = parseOpenDirectConversationResponse(await response.json())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.value.created).toBe(true)
    expect(parsed.value.conversation).toMatchObject({
      kind: 'direct',
      participantIds: [alice.id, bob.id].sort(),
      lastMessage: null,
      unreadCount: 0
    })
  })

  it('resolves the same pair to the same conversation, from either side', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]

    const first = await openDirect(alice, bob.id)
    const again = await openDirect(alice, bob.id)
    const reverse = await openDirect(bob, alice.id)

    expect(first.created).toBe(true)
    expect(again).toMatchObject({ created: false, conversation: { id: first.conversation.id } })
    expect(reverse).toMatchObject({ created: false, conversation: { id: first.conversation.id } })

    const stored = await env.DB.prepare('SELECT COUNT(*) AS total FROM conversation_participants WHERE conversation_id = ?')
      .bind(first.conversation.id)
      .first<{ total: number }>()
    expect(stored?.total).toBe(2)
  })

  it('resolves concurrent opens of the same pair to one conversation', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]

    const results = await Promise.all([openDirect(alice, bob.id), openDirect(bob, alice.id), openDirect(alice, bob.id)])

    expect(new Set(results.map((result) => result.conversation.id)).size).toBe(1)
    expect(results.filter((result) => result.created)).toHaveLength(1)
  })

  it('rejects a conversation with yourself', async () => {
    const alice = await newAdmin()

    const response = await call('/conversations/direct', {
      method: 'POST',
      token: alice.token,
      body: { adminId: alice.id }
    })

    await expectError(response, 400, 'bad_request', 'adminId')
  })

  it('rejects an invalid body', async () => {
    const alice = await newAdmin()
    const send = (options: { body?: unknown; rawBody?: string }) =>
      call('/conversations/direct', { method: 'POST', token: alice.token, ...options })

    await expectError(await send({ body: {} }), 400, 'bad_request', 'adminId')
    await expectError(await send({ body: { adminId: 7 } }), 400, 'bad_request', 'adminId')
    await expectError(await send({ rawBody: '{"adminId":' }), 400, 'bad_request')
    await expectError(await send({}), 400, 'bad_request')
  })

  it('rejects another method', async () => {
    const alice = await newAdmin()

    await expectError(await call('/conversations/direct', { token: alice.token }), 405, 'method_not_allowed')
  })
})

describe('GET /conversations', () => {
  it('lists only the caller’s conversations, most recently active first', async () => {
    const [alice, bob, carol, dave] = [await newAdmin(), await newAdmin(), await newAdmin(), await newAdmin()]
    const withBob = (await openDirect(alice, bob.id)).conversation
    const withCarol = (await openDirect(alice, carol.id)).conversation
    await openDirect(bob, dave.id)
    await seedMessages(withBob.id, bob.id, [{ id: `${withBob.id}-1`, createdAt: Date.now() + 60_000 }])
    await env.DB.prepare('UPDATE conversations SET last_message_id = ?, last_message_at = ? WHERE id = ?')
      .bind(`${withBob.id}-1`, Date.now() + 60_000, withBob.id)
      .run()

    const conversations = await listConversations(alice)

    expect(conversations.map((conversation) => conversation.id)).toEqual([withBob.id, withCarol.id])
    expect(await listConversations(dave)).toHaveLength(1)
  })

  it('carries the last-message preview and the unread count', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    await post(alice, conversation.id, 'First')
    const last = await post(alice, conversation.id, 'Second')

    const [forBob] = await listConversations(bob)
    const [forAlice] = await listConversations(alice)

    expect(forBob).toMatchObject({ id: conversation.id, lastMessage: last, unreadCount: 2, updatedAt: last.createdAt })
    // The sender's own messages are never unread.
    expect(forAlice).toMatchObject({ id: conversation.id, lastMessage: last, unreadCount: 0 })
  })

  it('ignores a last-message pointer to a message of another conversation', async () => {
    const [alice, bob, carol] = [await newAdmin(), await newAdmin(), await newAdmin()]
    const withBob = (await openDirect(alice, bob.id)).conversation
    const withCarol = (await openDirect(alice, carol.id)).conversation
    const foreign = await post(carol, withCarol.id, 'Private to Alice and Carol')
    await env.DB.prepare('UPDATE conversations SET last_message_id = ? WHERE id = ?').bind(foreign.id, withBob.id).run()

    const forBob = (await listConversations(bob)).find((item) => item.id === withBob.id)

    expect(forBob?.lastMessage).toBeNull()
  })
})

describe('POST /conversations/:id/messages', () => {
  it('stores a trimmed message from the token subject and echoes the client id', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)

    const response = await call(`/conversations/${conversation.id}/messages`, {
      method: 'POST',
      token: alice.token,
      body: { body: '  Hello Bob  ', clientMessageId: 'tmp-1', senderId: bob.id }
    })

    expect(response.status).toBe(201)
    const parsed = parsePostMessageResponse(await response.json())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.value.clientMessageId).toBe('tmp-1')
    expect(parsed.value.message).toMatchObject({
      conversationId: conversation.id,
      senderId: alice.id,
      body: 'Hello Bob'
    })
  })

  it('does not store a retried message twice', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    const send = (caller: Admin) =>
      call(`/conversations/${conversation.id}/messages`, {
        method: 'POST',
        token: caller.token,
        body: { body: 'Once', clientMessageId: 'retry-1' }
      })

    const first = await send(alice)
    const retry = await send(alice)
    // The key is per sender: Bob can use the same client id.
    const fromBob = await send(bob)

    expect(first.status).toBe(201)
    expect(retry.status).toBe(200)
    expect(fromBob.status).toBe(201)
    const firstBody = parsePostMessageResponse(await first.json())
    const retryBody = parsePostMessageResponse(await retry.json())
    expect(firstBody.ok && retryBody.ok && retryBody.value.message).toEqual(firstBody.ok && firstBody.value.message)
    expect((await listMessages(alice, conversation.id)).messages).toHaveLength(2)
    expect((await listConversations(bob))[0]?.unreadCount).toBe(1)
  })

  it('rejects an invalid body', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    const send = (body: unknown) =>
      call(`/conversations/${conversation.id}/messages`, { method: 'POST', token: alice.token, body })

    await expectError(await send({ body: '   ' }), 400, 'bad_request', 'body')
    await expectError(await send({ body: 'x'.repeat(4001) }), 400, 'bad_request', 'body')
    await expectError(await send({ body: 'x'.repeat(40_000) }), 413, 'bad_request')
    await expectError(await send({}), 400, 'bad_request', 'body')
  })

  describe('body size cap', () => {
    const postStream = (
      admin: Admin,
      conversationId: string,
      body: ReadableStream,
      headers: Record<string, string> = {}
    ) =>
      exports.default.fetch(
        new Request(`${BASE_URL}/conversations/${conversationId}/messages`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json', ...headers },
          body
        })
      )

    it('refuses a declared Content-Length over the cap without reading the body', async () => {
      const [alice, bob] = [await newAdmin(), await newAdmin()]
      const { conversation } = await openDirect(alice, bob.id)
      // Reading this body fails, so only the header check can answer 413.
      const body = new ReadableStream({
        pull(controller) {
          controller.error(new Error('the body was read'))
        }
      })

      const response = await postStream(alice, conversation.id, body, { 'Content-Length': '32769' })
      await expectError(response, 413, 'bad_request')
    })

    it('stops reading a body without Content-Length once it passes the cap', async () => {
      const [alice, bob] = [await newAdmin(), await newAdmin()]
      const { conversation } = await openDirect(alice, bob.id)
      const chunk = new TextEncoder().encode('x'.repeat(8192))
      let chunks = 0
      // Never ends: only a capped read can answer.
      const body = new ReadableStream({
        pull(controller) {
          chunks += 1
          controller.enqueue(chunk)
        }
      })

      await expectError(await postStream(alice, conversation.id, body), 413, 'bad_request')
      expect(chunks).toBeLessThan(10)
      expect((await listMessages(alice, conversation.id)).messages).toHaveLength(0)
    })

    it('accepts a streamed body under the cap', async () => {
      const [alice, bob] = [await newAdmin(), await newAdmin()]
      const { conversation } = await openDirect(alice, bob.id)
      const bytes = new TextEncoder().encode(JSON.stringify({ body: 'Hello in parts' }))
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.slice(0, 5))
          controller.enqueue(bytes.slice(5))
          controller.close()
        }
      })

      const response = await postStream(alice, conversation.id, body)
      expect(response.status).toBe(201)
      expect((await listMessages(alice, conversation.id)).messages[0]?.body).toBe('Hello in parts')
    })
  })
})

describe('GET /conversations/:id/messages', () => {
  it('returns an empty page for a new conversation', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)

    expect(await listMessages(alice, conversation.id)).toEqual({ messages: [], nextCursor: null })
  })

  it('pages newest first by cursor, without gaps or repeats', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    // m3 and m4 share a millisecond: the id breaks the tie.
    await seedMessages(conversation.id, alice.id, [
      { id: 'm1', createdAt: 1000 },
      { id: 'm2', createdAt: 2000 },
      { id: 'm3', createdAt: 3000 },
      { id: 'm4', createdAt: 3000 },
      { id: 'm5', createdAt: 4000 }
    ])

    const seen: string[] = []
    const sizes: number[] = []
    let query = '?limit=2'
    for (let page = 0; page < 5; page += 1) {
      const result = await listMessages(bob, conversation.id, query)
      seen.push(...result.messages.map((message) => message.id))
      sizes.push(result.messages.length)
      if (result.nextCursor === null) break
      query = `?limit=2&before=${encodeURIComponent(result.nextCursor)}`
    }

    expect(seen).toEqual(['m5', 'm4', 'm3', 'm2', 'm1'])
    expect(sizes).toEqual([2, 2, 1])
  })

  it('reports no next page when the page ends exactly at the oldest message', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    await seedMessages(conversation.id, alice.id, [
      { id: 'e1', createdAt: 1000 },
      { id: 'e2', createdAt: 2000 }
    ])

    const result = await listMessages(bob, conversation.id, '?limit=2')

    expect(result.messages.map((message) => message.id)).toEqual(['e2', 'e1'])
    expect(result.nextCursor).toBeNull()
  })

  it('uses the default page size', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    await seedMessages(
      conversation.id,
      alice.id,
      Array.from({ length: 51 }, (_, index) => ({ id: `d${String(index).padStart(2, '0')}`, createdAt: 1000 + index }))
    )

    const result = await listMessages(bob, conversation.id)

    expect(result.messages).toHaveLength(50)
    expect(result.messages[0]?.id).toBe('d50')
    expect(result.nextCursor).not.toBeNull()
  })

  it('rejects an invalid limit or cursor', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    const get = (query: string) => call(`/conversations/${conversation.id}/messages${query}`, { token: alice.token })

    await expectError(await get('?limit=0'), 400, 'bad_request', 'limit')
    await expectError(await get('?limit=101'), 400, 'bad_request', 'limit')
    await expectError(await get('?limit=abc'), 400, 'bad_request', 'limit')
    await expectError(await get('?before=not-a-cursor'), 400, 'bad_request', 'before')
    await expectError(await get('?before='), 400, 'bad_request', 'before')
  })
})

describe('POST /conversations/:id/read', () => {
  it('moves the read cursor and returns the remaining unread count', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    const first = await post(alice, conversation.id, 'One')
    await seedMessages(conversation.id, alice.id, [
      { id: 'later-1', createdAt: Date.now() + 1000 },
      { id: 'later-2', createdAt: Date.now() + 2000 }
    ])

    expect(await markRead(bob, conversation.id, first.id)).toEqual({
      conversationId: conversation.id,
      lastReadMessageId: first.id,
      unreadCount: 2
    })
    expect(await markRead(bob, conversation.id, 'later-2')).toMatchObject({ lastReadMessageId: 'later-2', unreadCount: 0 })
    expect((await listConversations(bob))[0]?.unreadCount).toBe(0)
  })

  it('counts a message in the same millisecond as the read one as unread', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    await seedMessages(conversation.id, alice.id, [
      { id: 'tie-a', createdAt: 5000 },
      { id: 'tie-b', createdAt: 5000 },
      { id: 'tie-c', createdAt: 5000 }
    ])

    expect((await markRead(bob, conversation.id, 'tie-a')).unreadCount).toBe(2)
    expect((await markRead(bob, conversation.id, 'tie-b')).unreadCount).toBe(1)
    expect((await listConversations(bob))[0]?.unreadCount).toBe(1)
  })

  it('never moves the read cursor back', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    await seedMessages(conversation.id, alice.id, [
      { id: 'back-1', createdAt: 1000 },
      { id: 'back-2', createdAt: 2000 }
    ])

    await markRead(bob, conversation.id, 'back-2')

    expect(await markRead(bob, conversation.id, 'back-1')).toMatchObject({ lastReadMessageId: 'back-2', unreadCount: 0 })
  })

  it('rejects a message that belongs to another conversation', async () => {
    const [alice, bob, carol] = [await newAdmin(), await newAdmin(), await newAdmin()]
    const withBob = (await openDirect(alice, bob.id)).conversation
    const withCarol = (await openDirect(alice, carol.id)).conversation
    const foreign = await post(alice, withCarol.id, 'For Carol')
    const send = (messageId: string) =>
      call(`/conversations/${withBob.id}/read`, { method: 'POST', token: bob.token, body: { messageId } })

    await expectError(await send(foreign.id), 404, 'not_found', 'messageId')
    await expectError(await send('no-such-message'), 404, 'not_found', 'messageId')

    const cursors = await env.DB.prepare('SELECT COUNT(*) AS total FROM read_cursors WHERE conversation_id = ?')
      .bind(withBob.id)
      .first<{ total: number }>()
    expect(cursors?.total).toBe(0)
  })

  it('rejects an invalid body', async () => {
    const [alice, bob] = [await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)

    const response = await call(`/conversations/${conversation.id}/read`, {
      method: 'POST',
      token: alice.token,
      body: {}
    })

    await expectError(response, 400, 'bad_request', 'messageId')
  })
})

describe('an admin who is not a participant', () => {
  it('cannot read, post to or mark read a conversation', async () => {
    const [alice, bob, mallory] = [await newAdmin(), await newAdmin(), await newAdmin()]
    const { conversation } = await openDirect(alice, bob.id)
    const message = await post(alice, conversation.id, 'Between Alice and Bob')

    await expectError(
      await call(`/conversations/${conversation.id}/messages`, { token: mallory.token }),
      404,
      'not_found'
    )
    await expectError(
      await call(`/conversations/${conversation.id}/messages`, {
        method: 'POST',
        token: mallory.token,
        body: { body: 'Let me in' }
      }),
      404,
      'not_found'
    )
    await expectError(
      await call(`/conversations/${conversation.id}/read`, {
        method: 'POST',
        token: mallory.token,
        body: { messageId: message.id }
      }),
      404,
      'not_found'
    )

    expect(await listConversations(mallory)).toEqual([])
    expect((await listMessages(alice, conversation.id)).messages).toHaveLength(1)
    const cursors = await env.DB.prepare('SELECT COUNT(*) AS total FROM read_cursors WHERE admin_id = ?')
      .bind(mallory.id)
      .first<{ total: number }>()
    expect(cursors?.total).toBe(0)
  })

  it('gets the same answer for a conversation that does not exist', async () => {
    const mallory = await newAdmin()

    await expectError(await call('/conversations/no-such-conversation/messages', { token: mallory.token }), 404, 'not_found')
  })
})
