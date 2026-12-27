import { clientMessageIdFor, type PendingSend } from './thread';

/** What the message box of one conversation holds. */
export interface UnsentMessage {
  text: string;
  /**
   * The last try that the Worker has not accepted. Sending the same text again reuses its id, also after we emptied
   * the box in between, because the Worker can have stored it.
   */
  attempt: PendingSend | null;
  isSending: boolean;
}

const EMPTY: UnsentMessage = { text: '', attempt: null, isSending: false };

/**
 * The text of every message box, by conversation, from the first letter until the Worker accepts it or we delete
 * it. It outlives the box, so a message under way is still there when we come back to its conversation. An answer
 * changes only the message with its own id.
 */
export function createUnsentMessages() {
  const messages = new Map<string, UnsentMessage>();
  const listeners = new Set<() => void>();

  const set = (conversationId: string, message: UnsentMessage) => {
    if (message.text === '' && message.attempt === null)
      messages.delete(conversationId);
    else messages.set(conversationId, message);
    listeners.forEach((listener) => listener());
  };
  const get = (conversationId: string) => messages.get(conversationId) ?? EMPTY;
  const isLatest = (conversationId: string, clientMessageId: string) =>
    get(conversationId).attempt?.clientMessageId === clientMessageId;

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get,
    /** The text of a message under way does not change, so a failure leaves exactly what we sent. */
    edit: (conversationId: string, text: string) => {
      const message = get(conversationId);
      if (!message.isSending) set(conversationId, { ...message, text });
    },
    /** Marks the text as under way. Null when there is nothing to send, or a send is under way. */
    start: (
      conversationId: string,
      createId: () => string,
    ): PendingSend | null => {
      const { text, attempt, isSending } = get(conversationId);
      const body = text.trim();
      if (body === '' || isSending) return null;
      const clientMessageId = clientMessageIdFor(body, attempt, createId);
      const next = { body, clientMessageId };
      set(conversationId, { text, attempt: next, isSending: true });
      return next;
    },
    accepted: (conversationId: string, clientMessageId: string) => {
      if (!isLatest(conversationId, clientMessageId)) return;
      const { text, attempt } = get(conversationId);
      // After a late answer the box can hold another text already.
      const isSameText = text.trim() === attempt?.body;
      set(conversationId, isSameText ? EMPTY : { ...EMPTY, text });
    },
    /** False when the message is gone, for example because we signed out: then there is nothing to report. */
    failed: (conversationId: string, clientMessageId: string): boolean => {
      if (!isLatest(conversationId, clientMessageId)) return false;
      set(conversationId, { ...get(conversationId), isSending: false });
      return true;
    },
    /** True when this try has ended and no newer one has started. */
    isLastTry: (conversationId: string, attempt: PendingSend): boolean => {
      const message = get(conversationId);
      return message.attempt === attempt && !message.isSending;
    },
    clear: () => {
      messages.clear();
      listeners.forEach((listener) => listener());
    },
  };
}

export type UnsentMessages = ReturnType<typeof createUnsentMessages>;
