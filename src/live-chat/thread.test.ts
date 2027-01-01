import { describe, expect, it } from 'vitest';
import { UserFacingError } from '../utils/user-facing-error';
import type { ConversationDto, MessageDto } from './contract';
import {
  applyMessageToConversations,
  canRepeat,
  clientMessageIdFor,
  findDirectConversation,
  flattenMessagePages,
  formatMessageTime,
  formatThreadDay,
  groupMessages,
  insertMessage,
  setConversationUnread,
  shouldMarkRead,
  upsertConversation,
  type MessagePages,
} from './thread';

// Local-time dates, so the expectations hold in any time zone.
const at = (day: number, hours: number, minutes: number) =>
  new Date(2026, 10, day, hours, minutes, 0).toISOString();
const now = new Date(2026, 10, 25, 15, 0, 0);

const message = (
  id: string,
  senderId: string,
  createdAt: string,
  conversationId = 'c1',
): MessageDto => ({ id, conversationId, senderId, body: id, createdAt });

const conversation = (
  id: string,
  participantIds: string[],
  unreadCount = 0,
): ConversationDto => ({
  id,
  kind: 'direct',
  participantIds,
  lastMessage: null,
  unreadCount,
  updatedAt: at(20, 8, 0),
});

describe('canRepeat', () => {
  it('repeats without an answer or after an error of the Worker, not after a refusal', () => {
    expect(canRepeat(new TypeError('Failed to fetch'))).toBe(true);
    expect(canRepeat(new UserFacingError('Not reachable.'))).toBe(true);
    expect(canRepeat(new UserFacingError('Broken off.', 503))).toBe(true);
    expect(canRepeat(new UserFacingError('Not allowed.', 403))).toBe(false);
  });

  it('does not call a yes that we could not read a refusal', () => {
    expect(canRepeat(new UserFacingError('Not reachable.', 201))).toBe(true);
  });
});

describe('flattenMessagePages', () => {
  it('returns oldest first and drops duplicates across pages', () => {
    const pages = [
      {
        messages: [
          message('m4', 'a', at(25, 9, 4)),
          message('m3', 'a', at(25, 9, 3)),
        ],
        nextCursor: 'm3',
      },
      {
        messages: [
          message('m3', 'a', at(25, 9, 3)),
          message('m1', 'b', at(25, 9, 1)),
        ],
        nextCursor: null,
      },
    ];
    expect(flattenMessagePages(pages).map((item) => item.id)).toEqual([
      'm1',
      'm3',
      'm4',
    ]);
  });

  it('orders messages with the same timestamp by id', () => {
    const same = at(25, 9, 0);
    const pages = [
      {
        messages: [message('b', 'a', same), message('a', 'a', same)],
        nextCursor: null,
      },
    ];
    expect(flattenMessagePages(pages).map((item) => item.id)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('insertMessage', () => {
  const data: MessagePages = {
    pages: [
      { messages: [message('m2', 'a', at(25, 9, 2))], nextCursor: 'm2' },
      { messages: [message('m1', 'a', at(25, 9, 1))], nextCursor: null },
    ],
    pageParams: [undefined, 'm2'],
  };

  it('adds a new message to the newest page', () => {
    const next = insertMessage(data, message('m3', 'b', at(25, 9, 3)));
    expect(next?.pages[0].messages.map((item) => item.id)).toEqual([
      'm3',
      'm2',
    ]);
    expect(next?.pages[1]).toBe(data.pages[1]);
  });

  it('ignores a message that is already loaded on any page', () => {
    expect(insertMessage(data, message('m1', 'a', at(25, 9, 1)))).toBe(data);
  });

  it('leaves an unloaded thread alone', () => {
    expect(
      insertMessage(undefined, message('m1', 'a', at(25, 9, 1))),
    ).toBeUndefined();
  });
});

describe('formatThreadDay and formatMessageTime', () => {
  it('labels today and older days', () => {
    expect(formatThreadDay(at(25, 8, 0), now)).toBe('Today');
    expect(formatThreadDay(at(24, 23, 59), now)).toBe('24-11-2026');
  });

  it('shows HH:mm, or the empty marker for a bad value', () => {
    expect(formatMessageTime(at(24, 7, 5))).toBe('07:05');
    expect(formatMessageTime('not-a-date')).toBe('—');
  });
});

describe('groupMessages', () => {
  it('splits by day, sender and a gap over five minutes', () => {
    const days = groupMessages(
      [
        message('m1', 'a', at(24, 9, 0)),
        message('m2', 'a', at(24, 9, 4)),
        message('m3', 'b', at(24, 9, 5)),
        message('m4', 'b', at(24, 9, 11)),
        message('m5', 'b', at(25, 8, 0)),
      ],
      now,
    );
    expect(days.map((day) => day.label)).toEqual(['24-11-2026', 'Today']);
    expect(
      days[0].blocks.map((block) => block.messages.map((item) => item.id)),
    ).toEqual([['m1', 'm2'], ['m3'], ['m4']]);
    expect(days[1].blocks.map((block) => block.key)).toEqual(['m5']);
  });

  it('returns no days for an empty thread', () => {
    expect(groupMessages([], now)).toEqual([]);
  });
});

describe('conversation cache updates', () => {
  const list = {
    conversations: [
      conversation('c1', ['me', 'a'], 3),
      conversation('c2', ['me', 'b'], 1),
    ],
  };

  it('sets one unread count', () => {
    const next = setConversationUnread(list, 'c1', 0);
    expect(next?.conversations.map((item) => item.unreadCount)).toEqual([0, 1]);
  });

  it('puts an opened conversation first without duplicating it', () => {
    const next = upsertConversation(list, conversation('c2', ['me', 'b'], 0));
    expect(
      next?.conversations.map((item) => [item.id, item.unreadCount]),
    ).toEqual([
      ['c2', 0],
      ['c1', 3],
    ]);
  });

  it('records a newer message as the latest and ignores an older one', () => {
    const newer = applyMessageToConversations(
      list,
      message('m9', 'me', at(25, 9, 0)),
    );
    expect(newer?.conversations[0].lastMessage?.id).toBe('m9');
    expect(newer?.conversations[0].updatedAt).toBe(at(25, 9, 0));
    const older = applyMessageToConversations(
      newer,
      message('m1', 'a', at(24, 9, 0)),
    );
    expect(older?.conversations[0].lastMessage?.id).toBe('m9');
  });

  it('leaves an unloaded list alone', () => {
    expect(setConversationUnread(undefined, 'c1', 0)).toBeUndefined();
    expect(
      upsertConversation(undefined, conversation('c1', ['me', 'a'])),
    ).toBeUndefined();
  });
});

describe('findDirectConversation', () => {
  const conversations = [
    conversation('c1', ['me', 'a']),
    conversation('c2', ['b', 'me']),
  ];

  it('finds the direct conversation in either participant order', () => {
    expect(findDirectConversation(conversations, 'me', 'b')?.id).toBe('c2');
  });

  it('returns null when none exists', () => {
    expect(findDirectConversation(conversations, 'me', 'z')).toBeNull();
  });
});

describe('shouldMarkRead', () => {
  it('marks an unread conversation once per newest message', () => {
    expect(
      shouldMarkRead({
        unreadCount: 2,
        newestMessageId: 'm2',
        lastMarkedMessageId: null,
      }),
    ).toBe(true);
    expect(
      shouldMarkRead({
        unreadCount: 2,
        newestMessageId: 'm2',
        lastMarkedMessageId: 'm2',
      }),
    ).toBe(false);
    expect(
      shouldMarkRead({
        unreadCount: 1,
        newestMessageId: 'm3',
        lastMarkedMessageId: 'm2',
      }),
    ).toBe(true);
  });

  it('skips a read or unloaded conversation', () => {
    expect(
      shouldMarkRead({
        unreadCount: 0,
        newestMessageId: 'm2',
        lastMarkedMessageId: null,
      }),
    ).toBe(false);
    expect(
      shouldMarkRead({
        unreadCount: 2,
        newestMessageId: null,
        lastMarkedMessageId: null,
      }),
    ).toBe(false);
  });
});

describe('clientMessageIdFor', () => {
  let counter = 0;
  const createId = () => `id-${(counter += 1)}`;

  it('reuses the failed id when the same text is retried', () => {
    expect(
      clientMessageIdFor(
        'hello',
        { body: 'hello', clientMessageId: 'first' },
        createId,
      ),
    ).toBe('first');
  });

  it('creates a new id for new or edited text', () => {
    expect(clientMessageIdFor('hello', null, createId)).toBe('id-1');
    expect(
      clientMessageIdFor(
        'hello!',
        { body: 'hello', clientMessageId: 'first' },
        createId,
      ),
    ).toBe('id-2');
  });
});
