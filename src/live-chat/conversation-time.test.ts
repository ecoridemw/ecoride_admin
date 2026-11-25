import { describe, expect, it } from 'vitest';
import { formatConversationTime } from './conversation-time';

// Local-time dates, so the expectations hold in any time zone.
const now = new Date(2026, 10, 25, 15, 0, 0);

describe('formatConversationTime', () => {
  it('shows HH:mm for a message sent today', () => {
    const sent = new Date(2026, 10, 25, 8, 5, 42).toISOString();
    expect(formatConversationTime(sent, now)).toBe('08:05');
  });

  it('shows DD-MM-YYYY for an older message', () => {
    const sent = new Date(2026, 10, 24, 23, 59, 0).toISOString();
    expect(formatConversationTime(sent, now)).toBe('24-11-2026');
  });

  it('shows the empty marker for an invalid timestamp', () => {
    expect(formatConversationTime('not-a-date', now)).toBe('—');
  });
});
