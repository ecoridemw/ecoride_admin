import { beforeEach, describe, expect, it } from 'vitest';
import type { MessageDto } from './contract';
import { createUnsentMessages } from './unsent-messages';

const tab = () => {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
};
let count = 0;
beforeEach(() => {
  count = 0;
});
const start = (storage = tab()) => {
  const unsent = createUnsentMessages(() => storage);
  unsent.belongTo('admin-1');
  const send = (conversationId: string, text?: string) => {
    if (text !== undefined) unsent.edit(conversationId, text);
    return unsent.start(conversationId, () => `id-${++count}`);
  };
  return { unsent, send };
};

describe('unsent messages', () => {
  it('shows a message under way, and nothing else can go out or change meanwhile', () => {
    const { unsent, send } = start();
    expect(send('a', ' Slow one ')).toMatchObject({
      body: 'Slow one',
      clientMessageId: 'id-1',
    });
    expect(send('a', 'Another one')).toBeNull();
    expect(unsent.get('a')).toMatchObject({
      text: ' Slow one ',
      isSending: true,
    });
    expect(unsent.get('b')).toMatchObject({ text: '', isSending: false });
    unsent.accepted('a', 'id-1');
    expect(unsent.get('a')).toMatchObject({ text: '', isSending: false });
  });

  it('keeps a failed text per conversation and reuses its id', () => {
    const { unsent, send } = start();
    send('a', 'First');
    unsent.edit('b', 'Draft');
    expect(unsent.failed('a', 'id-1')).toBe(true);
    expect(unsent.get('a')).toMatchObject({ text: 'First', isSending: false });
    expect(unsent.get('b').text).toBe('Draft');
    expect(send('a')?.clientMessageId).toBe('id-1');
  });

  it('gives another text a new id', () => {
    const { unsent, send } = start();
    send('a', 'First');
    unsent.failed('a', 'id-1');
    expect(send('a', 'Second')?.clientMessageId).toBe('id-2');
  });

  it('keeps the id when we empty the box and type the same text again', () => {
    const { unsent, send } = start();
    send('a', 'First');
    unsent.failed('a', 'id-1');
    unsent.edit('a', '');
    expect(unsent.get('a').text).toBe('');
    expect(send('a', 'First')?.clientMessageId).toBe('id-1');
    unsent.accepted('a', 'id-1');
    // The first one is stored now, so the same text is a new message.
    expect(send('a', 'First')?.clientMessageId).toBe('id-2');
  });

  it('forgets the id when a late answer comes while the box is empty', () => {
    const { unsent, send } = start();
    send('a', 'First');
    unsent.failed('a', 'id-1');
    unsent.edit('a', '');
    unsent.accepted('a', 'id-1');
    expect(send('a', 'First')?.clientMessageId).toBe('id-2');
  });

  it('knows whether a late refusal belongs to the last try', () => {
    const { unsent, send } = start();
    const first = send('a', 'First')!;
    expect(unsent.isLastTry('a', first)).toBe(false);
    unsent.failed('a', 'id-1');
    expect(unsent.isLastTry('a', first)).toBe(true);
    // The same id, but a newer try with its own answer.
    const second = send('a')!;
    unsent.failed('a', 'id-1');
    expect(unsent.isLastTry('a', first)).toBe(false);
    expect(unsent.isLastTry('a', second)).toBe(true);
    unsent.belongTo(null);
    expect(unsent.isLastTry('a', second)).toBe(false);
  });

  it('lets an answer change only the message with its own id', () => {
    const { unsent, send } = start();
    send('a', 'First');
    unsent.failed('a', 'id-1');
    send('a', 'Second');
    unsent.accepted('a', 'id-1');
    expect(unsent.failed('a', 'id-1')).toBe(false);
    expect(unsent.get('a')).toMatchObject({ text: 'Second', isSending: true });
  });

  it('keeps the text that we typed before a late answer', () => {
    const { unsent, send } = start();
    send('a', 'First');
    unsent.failed('a', 'id-1');
    unsent.edit('a', 'Second');
    unsent.accepted('a', 'id-1');
    expect(unsent.get('a')).toMatchObject({ text: 'Second', open: [] });
  });

  it('keeps every unclear message by itself', () => {
    const { unsent, send } = start();
    const first = send('a', 'First')!;
    unsent.failed('a', 'id-1');
    send('a', 'Second');
    unsent.accepted('a', 'id-2');
    expect(unsent.isLastTry('a', first)).toBe(true);
    expect(send('a', 'First')?.clientMessageId).toBe('id-1');
  });

  it('keeps the unclear messages through a reload, for the same admin only', () => {
    const storage = tab();
    const { unsent, send } = start(storage);
    send('a', 'First');
    unsent.failed('a', 'id-1');
    send('a', 'Second');
    unsent.edit('b', 'Draft');

    // React can mount the page twice for the same admin.
    const reloaded = start(storage);
    reloaded.unsent.belongTo('admin-1');
    expect(reloaded.unsent.get('a')).toMatchObject({
      text: 'Second',
      isSending: false,
    });
    expect(reloaded.unsent.get('b').text).toBe('');
    expect(reloaded.send('a')?.clientMessageId).toBe('id-2');
    reloaded.unsent.accepted('a', 'id-2');
    expect(reloaded.send('a', 'First')?.clientMessageId).toBe('id-1');

    const other = createUnsentMessages(() => storage);
    other.belongTo('admin-2');
    expect(other.get('a').text).toBe('');
    reloaded.unsent.belongTo(null);
    expect(start(storage).unsent.get('a').text).toBe('');
  });

  it.each(['broken', '{}', '[["a",[]]]', '[["a",[{"body":1}]]]'])(
    'starts empty when the storage holds something else (%s)',
    (value) => {
      const storage = tab();
      storage.setItem('admin-1', value);
      expect(start(storage).unsent.get('a').text).toBe('');
    },
  );

  it('works without storage', () => {
    const unsent = createUnsentMessages(() => {
      throw new Error('example');
    });
    unsent.belongTo('admin-1');
    unsent.edit('a', 'First');
    expect(unsent.start('a', () => 'id-1')?.clientMessageId).toBe('id-1');
  });

  it('closes a message that the conversation shows, but not because of an older one', () => {
    const { unsent, send } = start();
    const sent = (createdAt: string) =>
      [{ body: 'Yes', createdAt }] as MessageDto[];
    unsent.edit('a', 'Yes');
    unsent.start('a', () => 'id-0', '2026-12-29T10:00:00Z');
    unsent.failed('a', 'id-0');
    unsent.arrived('a', sent('2026-12-29T10:00:00Z'));
    expect(unsent.get('a').text).toBe('Yes');
    unsent.arrived('a', sent('2026-12-29T10:00:01Z'));
    expect(unsent.get('a')).toMatchObject({ text: '', open: [] });
    expect(send('a', 'Yes')?.clientMessageId).toBe('id-1');
  });

  it('forgets everything when we sign out, and reports no failure after that', () => {
    const { unsent, send } = start();
    let changes = 0;
    send('a', 'First');
    unsent.subscribe(() => changes++);
    unsent.belongTo(null);
    expect(changes).toBe(1);
    expect(unsent.failed('a', 'id-1')).toBe(false);
    expect(unsent.get('a').text).toBe('');
  });
});
