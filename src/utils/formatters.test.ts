import { describe, expect, it } from 'vitest';
import { formatMK, formatMKDecimal, formatMoney } from './formatters';

describe('formatMK', () => {
  it('joins the currency and a grouped whole amount with a no-break space', () => {
    expect(formatMK(1234567)).toBe('MWK 1,234,567');
  });

  it('prints an em dash for a missing amount and keeps zero', () => {
    expect(formatMK(null)).toBe('—');
    expect(formatMK(undefined)).toBe('—');
    expect(formatMK(0)).toBe('MWK 0');
  });
});

describe('formatMKDecimal', () => {
  it('always prints two decimals', () => {
    expect(formatMKDecimal(1234.5)).toBe('MWK 1,234.50');
  });
});

describe('formatMoney', () => {
  it('formats MWK like formatMK, whatever the case of the code', () => {
    expect(formatMoney(2500)).toBe(formatMK(2500));
    expect(formatMoney(2500, ' mwk ')).toBe(formatMK(2500));
  });

  it('prints a missing MWK amount as zero', () => {
    expect(formatMoney(null)).toBe('MWK 0');
  });
});
