import { describe, expect, it } from 'vitest';
import { registerDate } from './admin-vehicle';

describe('vehicle register dates', () => {
  it('changes the display day at midnight in Malawi', () => {
    expect(registerDate('2026-12-31T21:59:59Z')).toBe('31-12-2026');
    expect(registerDate('2026-12-31T22:00:00Z')).toBe('01-01-2027');
  });

  it('leaves missing and invalid timestamps unknown', () => {
    expect(registerDate(null)).toBe('—');
    expect(registerDate('invalid')).toBe('—');
  });
});
