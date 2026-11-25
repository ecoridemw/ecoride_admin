import { describe, expect, it } from 'vitest'
import {
  ContractError,
  MESSAGE_BODY_MAX_LENGTH,
  MESSAGE_PAGE_DEFAULT_LIMIT,
  MESSAGE_PAGE_MAX_LIMIT,
  type ParseResult,
  parseJson,
  parseListConversationsResponse,
  parseListMessagesQuery,
  parseListMessagesResponse,
  parseMarkReadRequest,
  parseOpenDirectConversationRequest,
  parsePostMessageRequest,
  parsePushSubscribeRequest,
  parsePushUnsubscribeRequest,
  parseServerEvent
} from '../src/contract'

function expectError(result: ParseResult<unknown>, code: ContractError['code'], field: string): void {
  expect(result.ok).toBe(false)
  if (result.ok) return
  expect(result.error).toBeInstanceOf(ContractError)
  expect({ code: result.error.code, field: result.error.field }).toEqual({ code, field })
}

const message = {
  id: 'm1',
  conversationId: 'c1',
  senderId: 'a1',
  body: 'Hello',
  createdAt: '2026-11-25T08:00:00.000Z'
}

describe('parseJson', () => {
  it('returns the value for valid JSON', () => {
    expect(parseJson('{"a":1}')).toEqual({ ok: true, value: { a: 1 } })
  })

  it('reports invalid JSON as a typed error instead of throwing', () => {
    expectError(parseJson('{"a":'), 'invalid_json', '')
  })
})

describe('request parsers', () => {
  it('accepts a direct conversation request', () => {
    expect(parseOpenDirectConversationRequest({ adminId: 'a2' })).toEqual({ ok: true, value: { adminId: 'a2' } })
  })

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'a2'],
    ['a number', 7]
  ])('rejects %s as the payload', (_label, input) => {
    expectError(parseOpenDirectConversationRequest(input), 'invalid_type', '')
  })

  it('rejects a missing, mistyped, empty, padded or oversized admin id', () => {
    expectError(parseOpenDirectConversationRequest({}), 'missing_field', 'adminId')
    expectError(parseOpenDirectConversationRequest({ adminId: 7 }), 'invalid_type', 'adminId')
    expectError(parseOpenDirectConversationRequest({ adminId: '' }), 'invalid_value', 'adminId')
    expectError(parseOpenDirectConversationRequest({ adminId: ' a2 ' }), 'invalid_value', 'adminId')
    expectError(parseOpenDirectConversationRequest({ adminId: 'x'.repeat(129) }), 'invalid_value', 'adminId')
  })

  it('trims a message body and keeps the client message id', () => {
    expect(parsePostMessageRequest({ body: '  Hi  ', clientMessageId: 'tmp-1' })).toEqual({
      ok: true,
      value: { body: 'Hi', clientMessageId: 'tmp-1' }
    })
    expect(parsePostMessageRequest({ body: 'Hi' })).toEqual({ ok: true, value: { body: 'Hi' } })
  })

  it('rejects a blank or oversized message body', () => {
    expectError(parsePostMessageRequest({ body: '   ' }), 'invalid_value', 'body')
    expectError(parsePostMessageRequest({ body: 'x'.repeat(MESSAGE_BODY_MAX_LENGTH + 1) }), 'invalid_value', 'body')
    expectError(parsePostMessageRequest({ body: 'Hi', clientMessageId: 5 }), 'invalid_type', 'clientMessageId')
  })

  it('validates a mark-read request', () => {
    expect(parseMarkReadRequest({ messageId: 'm1' })).toEqual({ ok: true, value: { messageId: 'm1' } })
    expectError(parseMarkReadRequest({ messageId: null }), 'missing_field', 'messageId')
  })

  it('applies the default page size and validates the query', () => {
    expect(parseListMessagesQuery(new URLSearchParams())).toEqual({
      ok: true,
      value: { limit: MESSAGE_PAGE_DEFAULT_LIMIT }
    })
    expect(parseListMessagesQuery(new URLSearchParams('before=cur&limit=10'))).toEqual({
      ok: true,
      value: { before: 'cur', limit: 10 }
    })
    expectError(parseListMessagesQuery(new URLSearchParams('limit=abc')), 'invalid_type', 'limit')
    expectError(parseListMessagesQuery(new URLSearchParams('limit=0')), 'invalid_value', 'limit')
    expectError(
      parseListMessagesQuery(new URLSearchParams(`limit=${MESSAGE_PAGE_MAX_LIMIT + 1}`)),
      'invalid_value',
      'limit'
    )
    expectError(parseListMessagesQuery(new URLSearchParams('before=')), 'invalid_value', 'before')
  })

  it('validates a push subscription', () => {
    const subscription = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: { p256dh: 'BPubKey_-', auth: 'authKey' },
      expirationTime: null
    }
    expect(parsePushSubscribeRequest(subscription)).toEqual({ ok: true, value: subscription })
    expect(parsePushSubscribeRequest({ endpoint: subscription.endpoint, keys: subscription.keys })).toEqual({
      ok: true,
      value: subscription
    })

    expectError(parsePushSubscribeRequest({ ...subscription, endpoint: 'not a url' }), 'invalid_value', 'endpoint')
    expectError(
      parsePushSubscribeRequest({ ...subscription, endpoint: 'http://fcm.googleapis.com/fcm/send/x' }),
      'invalid_value',
      'endpoint'
    )
    expectError(parsePushSubscribeRequest({ endpoint: subscription.endpoint }), 'missing_field', 'keys')
    expectError(parsePushSubscribeRequest({ ...subscription, keys: 'x' }), 'invalid_type', 'keys')
    expectError(parsePushSubscribeRequest({ ...subscription, keys: { p256dh: 'ok' } }), 'missing_field', 'keys.auth')
    expectError(
      parsePushSubscribeRequest({ ...subscription, keys: { p256dh: 'not base64!', auth: 'ok' } }),
      'invalid_value',
      'keys.p256dh'
    )
    expectError(parsePushSubscribeRequest({ ...subscription, expirationTime: 'soon' }), 'invalid_type', 'expirationTime')
    expectError(parsePushUnsubscribeRequest({}), 'missing_field', 'endpoint')
  })

  it('accepts push endpoints on known browser push services only', () => {
    const keys = { p256dh: 'BPubKey_-', auth: 'authKey' }
    const accepted = [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://eu.push.services.mozilla.com/wpush/v2/abc',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
      'https://web.push.apple.com/QGxJ',
      'https://api.push.apple.com/3/device/abc',
      'https://FCM.GoogleAPIs.com/fcm/send/abc'
    ]
    for (const endpoint of accepted) {
      expect(parsePushSubscribeRequest({ endpoint, keys }).ok, endpoint).toBe(true)
      expect(parsePushUnsubscribeRequest({ endpoint }).ok, endpoint).toBe(true)
    }

    const refused = [
      'https://push.example.com/send/abc',
      'https://localhost/send',
      'https://push.localhost/send',
      'https://127.0.0.1/send',
      'https://0x7f.1/send',
      'https://[::1]/send',
      'https://10.0.0.5/send',
      'https://push.services.mozilla.com/send',
      'https://notify.windows.com/send',
      'https://push.apple.com/send',
      'https://fcm.googleapis.com.evil.example/send',
      'https://evilfcm.googleapis.com/send',
      'https://evilpush.apple.com/send',
      'https://user:pass@fcm.googleapis.com/fcm/send/abc'
    ]
    for (const endpoint of refused) {
      expectError(parsePushSubscribeRequest({ endpoint, keys }), 'invalid_value', 'endpoint')
      expectError(parsePushUnsubscribeRequest({ endpoint }), 'invalid_value', 'endpoint')
    }
  })
})

describe('response and event parsers', () => {
  it('parses a conversation list', () => {
    const conversation = {
      id: 'c1',
      kind: 'direct',
      participantIds: ['a1', 'a2'],
      lastMessage: message,
      unreadCount: 2,
      updatedAt: message.createdAt
    }
    expect(parseListConversationsResponse({ conversations: [conversation] })).toEqual({
      ok: true,
      value: { conversations: [conversation] }
    })
    expectError(
      parseListConversationsResponse({ conversations: [{ ...conversation, unreadCount: -1 }] }),
      'invalid_value',
      'conversations[0].unreadCount'
    )
    expectError(
      parseListConversationsResponse({ conversations: [{ ...conversation, kind: 'group' }] }),
      'invalid_value',
      'conversations[0].kind'
    )
    expectError(parseListConversationsResponse({ conversations: {} }), 'invalid_type', 'conversations')
  })

  it('parses a message page and reports the failing item', () => {
    expect(parseListMessagesResponse({ messages: [message], nextCursor: null })).toEqual({
      ok: true,
      value: { messages: [message], nextCursor: null }
    })
    expectError(
      parseListMessagesResponse({ messages: [message, { ...message, createdAt: 'yesterday' }] }),
      'invalid_value',
      'messages[1].createdAt'
    )
  })

  it('parses realtime events and rejects unknown ones', () => {
    expect(parseServerEvent({ type: 'message.created', message })).toEqual({
      ok: true,
      value: { type: 'message.created', message }
    })
    const read = { type: 'conversation.read', conversationId: 'c1', adminId: 'a2', lastReadMessageId: 'm1' }
    expect(parseServerEvent(read)).toEqual({ ok: true, value: read })

    expectError(parseServerEvent({ type: 'message.deleted' }), 'invalid_value', 'type')
    expectError(parseServerEvent({}), 'missing_field', 'type')
    expectError(parseServerEvent({ type: 'message.created' }), 'invalid_type', 'message')
    expectError(parseServerEvent('ping'), 'invalid_type', '')
  })
})
