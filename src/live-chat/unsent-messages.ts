import { storagePrefix } from '../config/portal-scope';
import { clientMessageIdFor, type PendingSend } from './thread';

/** A message without a yes, with the number of its tries that got no clear answer. */
interface OpenSend extends PendingSend {
  unanswered: number;
}

/** What the message box of one conversation holds. */
export interface UnsentMessage {
  text: string;
  /**
   * Every message without a yes from the Worker, the last try at the end. Sending the same text again reuses its id,
   * also after other messages or a reload, because the Worker can have stored it. Only an answer with this id settles
   * a message. The conversation cannot: it does not name the ids, and another tab can have sent the same text.
   */
  open: OpenSend[];
  isSending: boolean;
}

const EMPTY: UnsentMessage = { text: '', open: [], isSending: false };

/** The tab's own storage: it survives a reload and ends with the tab. */
type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY_PREFIX = `${storagePrefix}:live-chat-unsent:`;
export const unsentMessagesKey = (adminId: string) => KEY_PREFIX + adminId;

/** Without a session nobody owns the messages in this tab any more, also when it expired during a reload. */
export function forgetUnsentMessages(
  storage: Pick<Storage, 'length' | 'key' | 'removeItem'>,
) {
  Array.from({ length: storage.length }, (_, index) => storage.key(index))
    .filter((key) => key?.startsWith(KEY_PREFIX))
    .forEach((key) => storage.removeItem(key!));
}

const isOpenSend = (value: unknown): value is OpenSend => {
  const send = value as Partial<OpenSend> | null;
  return (
    typeof send?.body === 'string' && typeof send.clientMessageId === 'string'
  );
};

function parseOpen(raw: string | null): Array<[string, OpenSend[]]> {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value)
      ? value.filter(
          (entry): entry is [string, OpenSend[]] =>
            Array.isArray(entry) &&
            typeof entry[0] === 'string' &&
            Array.isArray(entry[1]) &&
            entry[1].length > 0 &&
            entry[1].every(isOpenSend),
        )
      : [];
  } catch {
    return [];
  }
}

/**
 * The text of every message box, by conversation, from the first letter until the Worker accepts it or we delete
 * it. It outlives the box, so a message under way is still there when we come back to its conversation. An answer
 * changes only the message with its own id.
 */
export function createUnsentMessages(getStorage?: () => TabStorage) {
  const messages = new Map<string, UnsentMessage>();
  const listeners = new Set<() => void>();
  let storageKey: string | null = null;

  const inStorage = (action: (storage: TabStorage, key: string) => void) => {
    try {
      if (getStorage && storageKey !== null) action(getStorage(), storageKey);
    } catch {
      // Without storage we remember the messages until the page is reloaded.
    }
  };
  const changed = () => listeners.forEach((listener) => listener());
  const set = (conversationId: string, message: UnsentMessage) => {
    const isOpenChanged = message.open !== get(conversationId).open;
    if (message.text === '' && message.open.length === 0)
      messages.delete(conversationId);
    else messages.set(conversationId, message);
    if (isOpenChanged)
      inStorage((storage, key) => {
        const open = [...messages]
          .filter(([, entry]) => entry.open.length > 0)
          .map(([id, entry]) => [id, entry.open]);
        if (open.length > 0) storage.setItem(key, JSON.stringify(open));
        else storage.removeItem(key);
      });
    changed();
  };
  const get = (conversationId: string) => messages.get(conversationId) ?? EMPTY;
  const isUnderWay = (conversationId: string, clientMessageId: string) => {
    const { open, isSending } = get(conversationId);
    return (
      isSending && open[open.length - 1]?.clientMessageId === clientMessageId
    );
  };
  /** False when an earlier answer has already settled this message. */
  const accepted = (conversationId: string, clientMessageId: string) => {
    const { text, open, isSending } = get(conversationId);
    const message = open.find(
      (send) => send.clientMessageId === clientMessageId,
    );
    if (!message) return false;
    set(conversationId, {
      // After a late answer the box can hold another text already.
      text: text.trim() === message.body ? '' : text,
      open: open.filter((send) => send !== message),
      isSending: isSending && !isUnderWay(conversationId, clientMessageId),
    });
    return true;
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get,
    /**
     * Opens the messages of this admin, with those that got no yes before a reload of the tab. Another admin, or
     * null when we sign out, ends the messages before that. The same admin again changes nothing.
     */
    belongTo: (key: string | null) => {
      if (key === storageKey) return;
      inStorage((storage, before) => storage.removeItem(before));
      messages.clear();
      storageKey = key;
      inStorage((storage, name) => {
        for (const [conversationId, open] of parseOpen(storage.getItem(name)))
          messages.set(conversationId, {
            text: open[open.length - 1].body,
            // An earlier version did not count the tries.
            open: open.map((send) => ({
              ...send,
              unanswered: send.unanswered ?? 1,
            })),
            isSending: false,
          });
      });
      changed();
    },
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
      const { text, open, isSending } = get(conversationId);
      const body = text.trim();
      if (body === '' || isSending) return null;
      const earlier = open.find((send) => send.body === body) ?? null;
      const next = {
        body,
        clientMessageId: clientMessageIdFor(body, earlier, createId),
      };
      set(conversationId, {
        text,
        open: [
          ...open.filter((send) => send !== earlier),
          { ...next, unanswered: (earlier?.unanswered ?? 0) + 1 },
        ],
        isSending: true,
      });
      return next;
    },
    accepted,
    /** False when the message is gone, for example because we signed out: then there is nothing to report. */
    failed: (conversationId: string, clientMessageId: string): boolean => {
      if (!isUnderWay(conversationId, clientMessageId)) return false;
      set(conversationId, { ...get(conversationId), isSending: false });
      return true;
    },
    /** One try got a refusal. The others of the same message keep their own answer. */
    refused: (conversationId: string, clientMessageId: string) => {
      const message = get(conversationId);
      set(conversationId, {
        ...message,
        open: message.open.map((send) =>
          send.clientMessageId === clientMessageId
            ? { ...send, unanswered: send.unanswered - 1 }
            : send,
        ),
      });
    },
    /** True when every try of this message got a refusal, so it did not arrive. */
    isRefused: (conversationId: string, clientMessageId: string): boolean =>
      get(conversationId).open.some(
        (send) =>
          send.clientMessageId === clientMessageId && send.unanswered === 0,
      ),
  };
}

export type UnsentMessages = ReturnType<typeof createUnsentMessages>;
