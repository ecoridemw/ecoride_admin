import { formatDate } from '../utils/formatters';
import type {
  ConversationDto,
  ListConversationsResponse,
  ListMessagesResponse,
  MessageDto,
} from './contract';
import { readErrorStatus } from './session-token';

/**
 * Pure helpers for the Live Chat thread pane: paging, merging realtime and
 * sent messages, grouping messages into blocks, and cache updates for the
 * conversation list. Nothing here touches React, the network or the DOM.
 */

/** Messages from one sender within this gap share a block. */
export const MESSAGE_BLOCK_GAP_MS = 5 * 60_000;

/** The shape React Query keeps for the paged message list, newest page first. */
export interface MessagePages {
  pages: ListMessagesResponse[];
  pageParams: unknown[];
}

function compareMessages(a: MessageDto, b: MessageDto): number {
  if (a.createdAt !== b.createdAt) {
    return Date.parse(a.createdAt) - Date.parse(b.createdAt);
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Every loaded message, oldest first, each id once. Pages arrive newest first
 * and can overlap when a refetch shifts the page boundaries.
 */
export function flattenMessagePages(
  pages: readonly ListMessagesResponse[],
): MessageDto[] {
  const byId = new Map<string, MessageDto>();
  for (const page of pages) {
    for (const message of page.messages) byId.set(message.id, message);
  }
  return [...byId.values()].sort(compareMessages);
}

/**
 * Adds a message to the newest page unless it is already loaded. Realtime
 * events and the send response can both deliver the same message.
 */
export function insertMessage<T extends MessagePages>(
  data: T | undefined,
  message: MessageDto,
): T | undefined {
  if (!data || data.pages.length === 0) return data;
  const known = data.pages.some((page) =>
    page.messages.some((existing) => existing.id === message.id),
  );
  if (known) return data;
  const [newest, ...older] = data.pages;
  return {
    ...data,
    pages: [{ ...newest, messages: [message, ...newest.messages] }, ...older],
  };
}

export interface MessageBlock {
  key: string;
  senderId: string;
  /** Time of the block's first message. */
  createdAt: string;
  messages: MessageDto[];
}

export interface MessageDay {
  key: string;
  /** `Today` or `DD-MM-YYYY`. */
  label: string;
  blocks: MessageBlock[];
}

/** `Today` for the current local day, otherwise `DD-MM-YYYY`. */
export function formatThreadDay(value: string, now: Date = new Date()): string {
  const day = formatDate(value, { mode: 'date' });
  return day === formatDate(now.toISOString(), { mode: 'date' })
    ? 'Today'
    : day;
}

/** `HH:mm` in local time, from the shared `formatDate`. */
export function formatMessageTime(value: string): string {
  const full = formatDate(value);
  const day = formatDate(value, { mode: 'date' });
  // `formatDate` returns `DD-MM-YYYY, HH:mm:ss`, or the empty marker.
  return full === day ? full : full.slice(day.length + 2, day.length + 7);
}

/**
 * Groups oldest-first messages by local day, then into blocks: consecutive
 * messages from one sender, each within `MESSAGE_BLOCK_GAP_MS` of the last.
 */
export function groupMessages(
  messages: readonly MessageDto[],
  now: Date = new Date(),
): MessageDay[] {
  const days: MessageDay[] = [];
  let previous: MessageDto | null = null;
  for (const message of messages) {
    const dayKey = formatDate(message.createdAt, { mode: 'date' });
    let day: MessageDay | undefined = days[days.length - 1];
    if (!day || day.key !== dayKey) {
      day = {
        key: dayKey,
        label: formatThreadDay(message.createdAt, now),
        blocks: [],
      };
      days.push(day);
      previous = null;
    }
    const block: MessageBlock | undefined = day.blocks[day.blocks.length - 1];
    const continues =
      block !== undefined &&
      previous !== null &&
      previous.senderId === message.senderId &&
      Date.parse(message.createdAt) - Date.parse(previous.createdAt) <=
        MESSAGE_BLOCK_GAP_MS;
    if (continues) {
      block.messages.push(message);
    } else {
      day.blocks.push({
        key: message.id,
        senderId: message.senderId,
        createdAt: message.createdAt,
        messages: [message],
      });
    }
    previous = message;
  }
  return days;
}

/** Sets one conversation's unread count in the cached list. */
export function setConversationUnread(
  data: ListConversationsResponse | undefined,
  conversationId: string,
  unreadCount: number,
): ListConversationsResponse | undefined {
  if (!data) return data;
  return {
    conversations: data.conversations.map((conversation) =>
      conversation.id === conversationId
        ? { ...conversation, unreadCount }
        : conversation,
    ),
  };
}

/** Puts a conversation into the cached list, replacing an older copy. */
export function upsertConversation(
  data: ListConversationsResponse | undefined,
  conversation: ConversationDto,
): ListConversationsResponse | undefined {
  if (!data) return data;
  return {
    conversations: [
      conversation,
      ...data.conversations.filter((item) => item.id !== conversation.id),
    ],
  };
}

/** Records a message as the conversation's latest in the cached list. */
export function applyMessageToConversations(
  data: ListConversationsResponse | undefined,
  message: MessageDto,
): ListConversationsResponse | undefined {
  if (!data) return data;
  return {
    conversations: data.conversations.map((conversation) => {
      if (conversation.id !== message.conversationId) return conversation;
      const last = conversation.lastMessage;
      if (last && compareMessages(last, message) >= 0) return conversation;
      return {
        ...conversation,
        lastMessage: message,
        updatedAt: message.createdAt,
      };
    }),
  };
}

/** The existing direct conversation between the caller and another admin. */
export function findDirectConversation(
  conversations: readonly ConversationDto[],
  currentAdminId: string,
  otherAdminId: string,
): ConversationDto | null {
  return (
    conversations.find(
      (conversation) =>
        conversation.kind === 'direct' &&
        conversation.participantIds.length === 2 &&
        conversation.participantIds.includes(currentAdminId) &&
        conversation.participantIds.includes(otherAdminId),
    ) ?? null
  );
}

/**
 * Whether the open conversation should be marked read: it has unread
 * messages and its newest loaded message was not marked yet.
 */
export function shouldMarkRead({
  unreadCount,
  newestMessageId,
  lastMarkedMessageId,
}: {
  unreadCount: number;
  newestMessageId: string | null;
  lastMarkedMessageId: string | null;
}): boolean {
  return (
    unreadCount > 0 &&
    newestMessageId !== null &&
    newestMessageId !== lastMarkedMessageId
  );
}

/**
 * Without an answer that we can read, or after an error of the Worker, the same request can go out again. That holds
 * for a yes too when we could not read the rest of it. A refusal stays one.
 */
export const canRepeat = (error: unknown): boolean => {
  const status = readErrorStatus(error) ?? 500;
  return status >= 500 || status < 400;
};

export interface PendingSend {
  body: string;
  clientMessageId: string;
}

/**
 * The `clientMessageId` for a send. Retrying the same text reuses the failed
 * attempt's id, so the Worker stores the message once even when the first
 * response was lost. Edited text gets a new id.
 */
export function clientMessageIdFor(
  body: string,
  failed: PendingSend | null,
  createId: () => string,
): string {
  return failed !== null && failed.body === body
    ? failed.clientMessageId
    : createId();
}
