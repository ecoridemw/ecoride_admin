import type { ConversationDto, MessageDto } from './contract'

/**
 * D1 queries for conversations, messages, read cursors and push subscriptions.
 *
 * Every function takes the caller's admin id from the verified chat token and
 * checks participation itself. `last_message_id` and the read-cursor columns
 * have no foreign key, so each query also checks that a message belongs to the
 * conversation it is used with.
 *
 * Messages are ordered by `(created_at, id)`. Two messages can share a
 * millisecond, so the id breaks the tie everywhere: paging, the last-message
 * pointer and unread counts.
 */

interface MessageRow {
  id: string
  conversation_id: string
  sender_id: string
  body: string
  created_at: number
}

interface ConversationRow {
  id: string
  created_at: number
  participant_ids: string
  message_id: string | null
  message_sender_id: string | null
  message_body: string | null
  message_created_at: number | null
  unread_count: number
}

/** A position in a conversation's message order. */
export interface MessagePosition {
  createdAt: number
  id: string
}

function toIso(epochMs: number): string {
  return new Date(epochMs).toISOString()
}

function toMessageDto(row: MessageRow): MessageDto {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: toIso(row.created_at)
  }
}

function toParticipantIds(json: string): string[] {
  const parsed: unknown = JSON.parse(json)
  if (!Array.isArray(parsed)) return []
  return parsed.filter((item): item is string => typeof item === 'string').sort()
}

function toConversationDto(row: ConversationRow): ConversationDto {
  const lastMessage: MessageDto | null =
    row.message_id !== null &&
    row.message_sender_id !== null &&
    row.message_body !== null &&
    row.message_created_at !== null
      ? {
          id: row.message_id,
          conversationId: row.id,
          senderId: row.message_sender_id,
          body: row.message_body,
          createdAt: toIso(row.message_created_at)
        }
      : null

  return {
    id: row.id,
    kind: 'direct',
    participantIds: toParticipantIds(row.participant_ids),
    lastMessage,
    unreadCount: row.unread_count,
    updatedAt: toIso(row.message_created_at ?? row.created_at)
  }
}

/**
 * Messages from other participants after the caller's read cursor. `?1` is the
 * caller, `c` the conversation and `rc` the caller's read cursor (LEFT JOIN).
 */
const UNREAD_COUNT_SQL = `(
  SELECT COUNT(*) FROM messages u
  WHERE u.conversation_id = c.id
    AND u.sender_id <> ?1
    AND (
      rc.last_read_message_id IS NULL
      OR u.created_at > rc.last_read_message_at
      OR (u.created_at = rc.last_read_message_at AND u.id > rc.last_read_message_id)
    )
)`

/** Selects conversations the caller (`?1`) participates in. */
const CONVERSATION_SELECT_SQL = `
  SELECT
    c.id,
    c.created_at,
    (
      SELECT json_group_array(p2.admin_id) FROM conversation_participants p2
      WHERE p2.conversation_id = c.id
    ) AS participant_ids,
    m.id AS message_id,
    m.sender_id AS message_sender_id,
    m.body AS message_body,
    m.created_at AS message_created_at,
    ${UNREAD_COUNT_SQL} AS unread_count
  FROM conversation_participants p
  JOIN conversations c ON c.id = p.conversation_id
  LEFT JOIN messages m ON m.id = c.last_message_id AND m.conversation_id = c.id
  LEFT JOIN read_cursors rc ON rc.conversation_id = c.id AND rc.admin_id = ?1
  WHERE p.admin_id = ?1`

/** The caller's conversations, most recently active first. */
export async function listConversations(db: D1Database, adminId: string): Promise<ConversationDto[]> {
  const { results } = await db
    .prepare(`${CONVERSATION_SELECT_SQL} ORDER BY COALESCE(m.created_at, c.created_at) DESC, c.id DESC`)
    .bind(adminId)
    .all<ConversationRow>()
  return results.map(toConversationDto)
}

/** One conversation, or null when it does not exist or the caller is not in it. */
export async function getConversation(
  db: D1Database,
  adminId: string,
  conversationId: string
): Promise<ConversationDto | null> {
  const row = await db
    .prepare(`${CONVERSATION_SELECT_SQL} AND c.id = ?2`)
    .bind(adminId, conversationId)
    .first<ConversationRow>()
  return row === null ? null : toConversationDto(row)
}

export async function isParticipant(db: D1Database, adminId: string, conversationId: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 AS present FROM conversation_participants WHERE conversation_id = ?1 AND admin_id = ?2')
    .bind(conversationId, adminId)
    .first<{ present: number }>()
  return row !== null
}

/** The two admin ids, sorted and joined with ':' (see migration 0001). */
function directKey(adminId: string, otherAdminId: string): string {
  return [adminId, otherAdminId].sort().join(':')
}

/**
 * Finds or creates the direct conversation between two admins. The UNIQUE
 * `direct_key` makes concurrent calls for the same pair resolve to one row.
 */
export async function openDirectConversation(
  db: D1Database,
  adminId: string,
  otherAdminId: string,
  now: number
): Promise<{ conversation: ConversationDto; created: boolean }> {
  const key = directKey(adminId, otherAdminId)
  const addParticipant = `
    INSERT INTO conversation_participants (conversation_id, admin_id, joined_at)
    SELECT id, ?2, ?3 FROM conversations WHERE direct_key = ?1
    ON CONFLICT (conversation_id, admin_id) DO NOTHING`

  // One batch is one transaction: the conversation never exists without both
  // participants.
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO conversations (id, kind, direct_key, created_by, created_at)
         VALUES (?1, 'direct', ?2, ?3, ?4)
         ON CONFLICT (direct_key) DO NOTHING`
      )
      .bind(crypto.randomUUID(), key, adminId, now),
    db.prepare(addParticipant).bind(key, adminId, now),
    db.prepare(addParticipant).bind(key, otherAdminId, now)
  ])

  const row = await db
    .prepare(`${CONVERSATION_SELECT_SQL} AND c.direct_key = ?2`)
    .bind(adminId, key)
    .first<ConversationRow>()
  if (row === null) throw new Error('The direct conversation is missing after it was opened.')

  return { conversation: toConversationDto(row), created: (inserted?.meta.changes ?? 0) > 0 }
}

/**
 * One page of a conversation's messages, newest first. Fetches one row more
 * than the limit to learn whether an older page exists.
 */
export async function listMessages(
  db: D1Database,
  conversationId: string,
  before: MessagePosition | null,
  limit: number
): Promise<{ messages: MessageDto[]; next: MessagePosition | null }> {
  const statement =
    before === null
      ? db
          .prepare(
            `SELECT id, conversation_id, sender_id, body, created_at FROM messages
             WHERE conversation_id = ?1
             ORDER BY created_at DESC, id DESC LIMIT ?2`
          )
          .bind(conversationId, limit + 1)
      : db
          .prepare(
            `SELECT id, conversation_id, sender_id, body, created_at FROM messages
             WHERE conversation_id = ?1
               AND (created_at < ?3 OR (created_at = ?3 AND id < ?4))
             ORDER BY created_at DESC, id DESC LIMIT ?2`
          )
          .bind(conversationId, limit + 1, before.createdAt, before.id)

  const { results } = await statement.all<MessageRow>()
  const page = results.slice(0, limit)
  const last = page[page.length - 1]
  const next = results.length > limit && last !== undefined ? { createdAt: last.created_at, id: last.id } : null
  return { messages: page.map(toMessageDto), next }
}

/**
 * Stores a message and moves the conversation's last-message pointer forward.
 * A repeat of the same `clientMessageId` by the same sender stores nothing and
 * returns the first message, so a retried POST is safe.
 */
export async function postMessage(
  db: D1Database,
  conversationId: string,
  senderId: string,
  body: string,
  clientMessageId: string | undefined,
  now: number
): Promise<{ message: MessageDto; created: boolean }> {
  const id = crypto.randomUUID()

  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO messages (id, conversation_id, sender_id, body, created_at, client_message_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT DO NOTHING`
      )
      .bind(id, conversationId, senderId, body, now, clientMessageId ?? null),
    // Skipped when the insert was a duplicate, and never moves the pointer
    // back when two posts race.
    db
      .prepare(
        `UPDATE conversations SET last_message_id = ?1, last_message_at = ?2
         WHERE id = ?3
           AND EXISTS (SELECT 1 FROM messages WHERE id = ?1 AND conversation_id = ?3)
           AND (
             last_message_at IS NULL
             OR last_message_at < ?2
             OR (last_message_at = ?2 AND last_message_id < ?1)
           )`
      )
      .bind(id, now, conversationId)
  ])

  if ((inserted?.meta.changes ?? 0) > 0) {
    return {
      message: { id, conversationId, senderId, body, createdAt: toIso(now) },
      created: true
    }
  }

  const existing = await db
    .prepare(
      `SELECT id, conversation_id, sender_id, body, created_at FROM messages
       WHERE conversation_id = ?1 AND sender_id = ?2 AND client_message_id = ?3`
    )
    .bind(conversationId, senderId, clientMessageId ?? null)
    .first<MessageRow>()
  if (existing === null) throw new Error('The message was not stored.')
  return { message: toMessageDto(existing), created: false }
}

/**
 * Moves the caller's read cursor to a message of this conversation. The cursor
 * only moves forward: marking an older message read changes nothing. Returns
 * null when the message is not in the conversation.
 */
export async function markRead(
  db: D1Database,
  conversationId: string,
  adminId: string,
  messageId: string,
  now: number
): Promise<{ lastReadMessageId: string; unreadCount: number } | null> {
  const message = await db
    .prepare('SELECT id, created_at FROM messages WHERE id = ?1 AND conversation_id = ?2')
    .bind(messageId, conversationId)
    .first<{ id: string; created_at: number }>()
  if (message === null) return null

  await db
    .prepare(
      `INSERT INTO read_cursors (conversation_id, admin_id, last_read_message_id, last_read_message_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT (conversation_id, admin_id) DO UPDATE SET
         last_read_message_id = excluded.last_read_message_id,
         last_read_message_at = excluded.last_read_message_at,
         updated_at = excluded.updated_at
       WHERE excluded.last_read_message_at > read_cursors.last_read_message_at
          OR (
            excluded.last_read_message_at = read_cursors.last_read_message_at
            AND excluded.last_read_message_id > read_cursors.last_read_message_id
          )`
    )
    .bind(conversationId, adminId, message.id, message.created_at, now)
    .run()

  const state = await db
    .prepare(
      `SELECT rc.last_read_message_id AS last_read_message_id, ${UNREAD_COUNT_SQL} AS unread_count
       FROM conversations c
       JOIN read_cursors rc ON rc.conversation_id = c.id AND rc.admin_id = ?1
       WHERE c.id = ?2`
    )
    .bind(adminId, conversationId)
    .first<{ last_read_message_id: string; unread_count: number }>()
  if (state === null) throw new Error('The read cursor is missing after it was written.')

  return { lastReadMessageId: state.last_read_message_id, unreadCount: state.unread_count }
}

/**
 * Returns the admin IDs of all participants in a conversation.
 */
export async function listConversationParticipants(
  db: D1Database,
  conversationId: string
): Promise<string[]> {
  const { results } = await db
    .prepare('SELECT admin_id FROM conversation_participants WHERE conversation_id = ?1')
    .bind(conversationId)
    .all<{ admin_id: string }>()
  return results.map((row) => row.admin_id)
}

// ---------------------------------------------------------------------------
// Push subscriptions
// ---------------------------------------------------------------------------

/** A stored browser push subscription, in the shape the push library takes. */
export interface StoredPushSubscription {
  id: string
  endpoint: string
  keys: { p256dh: string; auth: string }
  expirationTime: number | null
}

interface PushSubscriptionRow {
  id: string
  endpoint: string
  p256dh: string
  auth: string
  expiration_time: number | null
}

/** Most subscriptions pushed for one message. Keeps a post under the Free plan's 50 subrequests. */
export const PUSH_SUBSCRIPTIONS_PER_MESSAGE_MAX = 20

/** Most subscriptions one admin keeps. Subscribing past it drops the admin's oldest rows. */
export const PUSH_SUBSCRIPTIONS_PER_ADMIN_MAX = 10

/** D1 allows 100 bound parameters per query. */
const ID_BATCH_SIZE = 90

/**
 * Stores a browser subscription for the caller. The endpoint is unique: a
 * repeat subscribe updates the one row, and a different admin signing in on
 * the same browser takes the row over. A row that changes owner forgets its
 * last delivery time. In the same batch, the caller's rows past
 * `PUSH_SUBSCRIPTIONS_PER_ADMIN_MAX` are deleted, oldest first; the row just
 * written is always kept.
 */
export async function upsertPushSubscription(
  db: D1Database,
  adminId: string,
  subscription: { endpoint: string; p256dh: string; auth: string; expirationTime: number | null },
  userAgent: string | null,
  now: number
): Promise<void> {
  const upsert = db
    .prepare(
      `INSERT INTO push_subscriptions
         (id, admin_id, endpoint, p256dh, auth, expiration_time, user_agent, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
       ON CONFLICT (endpoint) DO UPDATE SET
         admin_id = excluded.admin_id,
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         expiration_time = excluded.expiration_time,
         user_agent = excluded.user_agent,
         updated_at = excluded.updated_at,
         last_success_at = CASE
           WHEN push_subscriptions.admin_id = excluded.admin_id THEN push_subscriptions.last_success_at
           ELSE NULL
         END`
    )
    .bind(
      crypto.randomUUID(),
      adminId,
      subscription.endpoint,
      subscription.p256dh,
      subscription.auth,
      subscription.expirationTime,
      userAgent,
      now
    )

  // Ordered newest first by update time, then by insertion order (rowid), so
  // rows written in the same millisecond still have a stable age.
  const trim = db
    .prepare(
      `DELETE FROM push_subscriptions
       WHERE admin_id = ?1
         AND id NOT IN (
           SELECT id FROM push_subscriptions
           WHERE admin_id = ?1
           ORDER BY (endpoint = ?2) DESC, updated_at DESC, rowid DESC
           LIMIT ?3
         )`
    )
    .bind(adminId, subscription.endpoint, PUSH_SUBSCRIPTIONS_PER_ADMIN_MAX)

  await db.batch([upsert, trim])
}

/** Removes the caller's subscription for an endpoint. Another admin's row is never touched. */
export async function deletePushSubscription(db: D1Database, adminId: string, endpoint: string): Promise<void> {
  await db
    .prepare('DELETE FROM push_subscriptions WHERE endpoint = ?1 AND admin_id = ?2')
    .bind(endpoint, adminId)
    .run()
}

/**
 * The unexpired subscriptions of every participant except the sender, most
 * recently updated first, capped at `PUSH_SUBSCRIPTIONS_PER_MESSAGE_MAX`.
 */
export async function listRecipientPushSubscriptions(
  db: D1Database,
  conversationId: string,
  senderId: string,
  now: number
): Promise<StoredPushSubscription[]> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.endpoint, s.p256dh, s.auth, s.expiration_time
       FROM push_subscriptions s
       JOIN conversation_participants p ON p.admin_id = s.admin_id
       WHERE p.conversation_id = ?1
         AND s.admin_id <> ?2
         AND (s.expiration_time IS NULL OR s.expiration_time > ?3)
       ORDER BY s.updated_at DESC, s.id
       LIMIT ?4`
    )
    .bind(conversationId, senderId, now, PUSH_SUBSCRIPTIONS_PER_MESSAGE_MAX)
    .all<PushSubscriptionRow>()
  return results.map((row) => ({
    id: row.id,
    endpoint: row.endpoint,
    keys: { p256dh: row.p256dh, auth: row.auth },
    expirationTime: row.expiration_time
  }))
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) chunks.push(items.slice(index, index + size))
  return chunks
}

/** Deletes subscriptions by row id, for endpoints the push service reported gone. */
export async function deletePushSubscriptionsById(db: D1Database, ids: readonly string[]): Promise<void> {
  for (const batch of chunk(ids, ID_BATCH_SIZE)) {
    const placeholders = batch.map((_, index) => `?${index + 1}`).join(', ')
    await db
      .prepare(`DELETE FROM push_subscriptions WHERE id IN (${placeholders})`)
      .bind(...batch)
      .run()
  }
}

/** Records a delivery the push service accepted. */
export async function markPushSubscriptionsDelivered(db: D1Database, ids: readonly string[], now: number): Promise<void> {
  for (const batch of chunk(ids, ID_BATCH_SIZE)) {
    const placeholders = batch.map((_, index) => `?${index + 2}`).join(', ')
    await db
      .prepare(`UPDATE push_subscriptions SET last_success_at = ?1 WHERE id IN (${placeholders})`)
      .bind(now, ...batch)
      .run()
  }
}
