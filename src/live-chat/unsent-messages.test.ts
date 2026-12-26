import { describe, expect, it } from 'vitest';
import { createUnsentMessages } from './unsent-messages';

const start = () => {
  let count = 0;
  const unsent = createUnsentMessages();
  const send = (conversationId: string, text?: string) => {
    if (text !== undefined) unsent.edit(conversationId, text);
    return unsent.start(conversationId, () => `id-${++count}`);
  };
  return { unsent, send };
};

describe('unsent messages', () => {
  it('shows a message under way, and nothing else can go out or change meanwhile', () => {
    const { unsent, send } = start();
    expect(send('a', ' Slow one ')).toEqual({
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

  it('gives another text, and a text that we deleted and typed again, a new id', () => {
    const { unsent, send } = start();
    send('a', 'First');
    unsent.failed('a', 'id-1');
    expect(send('a', 'Second')?.clientMessageId).toBe('id-2');
    unsent.failed('a', 'id-2');
    unsent.edit('a', '');
    expect(send('a', 'Second')?.clientMessageId).toBe('id-3');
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
    expect(unsent.get('a')).toMatchObject({ text: 'Second', attempt: null });
  });

  it('forgets everything when we sign out, and reports no failure after that', () => {
    const { unsent, send } = start();
    let changes = 0;
    send('a', 'First');
    unsent.subscribe(() => changes++);
    unsent.clear();
    expect(changes).toBe(1);
    expect(unsent.failed('a', 'id-1')).toBe(false);
    expect(unsent.get('a').text).toBe('');
  });
});
