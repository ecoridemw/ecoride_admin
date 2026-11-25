-- Live Chat schema, version 2.
-- Makes a retried "post a message" idempotent: the sender's optional
-- client-generated id is stored, and one sender can use an id only once per
-- conversation. Messages posted without an id are not affected.

ALTER TABLE messages ADD COLUMN client_message_id TEXT;

CREATE UNIQUE INDEX idx_messages_client_message_id
  ON messages (conversation_id, sender_id, client_message_id)
  WHERE client_message_id IS NOT NULL;
