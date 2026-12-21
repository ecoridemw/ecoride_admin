import { describe, expect, it, vi } from 'vitest';
import { stopContactActivation } from './active-contact-details';

describe('contact link keyboard propagation', () => {
  it.each(['Enter', ' '])('keeps %j from activating the row', (key) => {
    const stopPropagation = vi.fn();
    stopContactActivation({ key, stopPropagation });
    expect(stopPropagation).toHaveBeenCalledOnce();
  });

  it.each(['Escape', 'Tab', 'ArrowDown', 'a'])(
    'lets %j reach the surrounding panel',
    (key) => {
      const stopPropagation = vi.fn();
      stopContactActivation({ key, stopPropagation });
      expect(stopPropagation).not.toHaveBeenCalled();
    },
  );
});
