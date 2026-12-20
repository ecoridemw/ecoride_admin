import { describe, expect, it } from 'vitest';
import { toggleFilterValue } from './selector-menu';

describe('multiple selector values', () => {
  it('keeps other selections when adding and removing an option', () => {
    const initial = ['P0', 'P1'];
    const next = toggleFilterValue(initial, 'P2');
    expect(next).toEqual(['P0', 'P1', 'P2']);
    expect(toggleFilterValue(next, 'P1')).toEqual(['P0', 'P2']);
    expect(initial).toEqual(['P0', 'P1']);
  });

  it('returns to unrestricted when the final option is removed or All is chosen', () => {
    expect(toggleFilterValue(['active'], 'active')).toEqual([]);
    expect(toggleFilterValue(['active', 'scheduled'], 'all')).toEqual([]);
    expect(toggleFilterValue(['Ride', 'Vehicle'], '', '')).toEqual([]);
    expect(toggleFilterValue([], 'Ride', '')).toEqual(['Ride']);
  });
});
