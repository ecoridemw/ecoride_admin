-- Live Chat schema, version 1.
-- Admin ids are the Ecoride admin user ids taken from the chat token `sub` claim.
-- Timestamps are Unix epoch milliseconds (UTC).

CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'direct' CHECK (kind IN ('direct')),
  -- For a direct conversation: the two admin ids, sorted and joined with ':'.
  -- The UNIQUE constraint makes "open a direct conversation" idempotent.
  direct_key TEXT UNIQUE,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_message_id TEXT,
  last_message_at INTEGER
);

CREATE TABLE conversation_participants (
  conversation_id TEXT NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  admin_id TEXT NOT NULL,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (conversation_id, admin_id)
);

CREATE INDEX idx_conversation_participants_admin
  ON conversation_participants (admin_id, conversation_id);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Serves "page messages, newest first" with (created_at, id) as the cursor.
CREATE INDEX idx_messages_conversation_created
  ON messages (conversation_id, created_at DESC, id DESC);

CREATE TABLE read_cursors (
  conversation_id TEXT NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  admin_id TEXT NOT NULL,
  last_read_message_id TEXT NOT NULL,
  -- created_at of the last read message; unread = messages after this point.
  last_read_message_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (conversation_id, admin_id)
);

CREATE TABLE push_subscriptions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  expiration_time INTEGER,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_success_at INTEGER
);

CREATE INDEX idx_push_subscriptions_admin ON push_subscriptions (admin_id);
