import { describe, expect, it } from 'vitest';
import { validateEmergencyOrder, validEmergencyOrder } from './showcase-emergency';

describe('emergency showcase order', () => {
  it.each([-2147483648, -99, 0, 2147483647])('accepts %i', (order) => {
    expect(validEmergencyOrder(order)).toBe(true);
    expect(validateEmergencyOrder(String(order), 'int')).toBeNull();
  });

  it.each(['', ' ', '-2147483649', '2147483648', '1.2', '1e2', '0xff'])(
    'rejects %s before staging',
    (value) => {
      expect(validateEmergencyOrder(value, 'int')).toBeTruthy();
    },
  );

  it('requires numeric client data and an integer setting', () => {
    expect(validEmergencyOrder('-99')).toBe(false);
    expect(validEmergencyOrder(undefined)).toBe(false);
    expect(validateEmergencyOrder('-99', 'string')).toBeTruthy();
  });
});
