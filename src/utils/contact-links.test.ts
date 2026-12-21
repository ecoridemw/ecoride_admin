import { describe, expect, it } from 'vitest';
import { contactPhone, emailLink } from './contact-links';

describe('visible contact actions', () => {
  it.each([
    '+265 999 000 001',
    '0999000001',
    '265999000001',
    '00265999000001',
    '999000001',
  ])('normalizes %s', (phone) => {
    expect(contactPhone(phone)).toBe('265999000001');
  });

  it('retains international calling codes and email tags', () => {
    expect(contactPhone('+27 82 123 4567')).toBe('27821234567');
    expect(emailLink(' rider+tag@example.org ')).toBe(
      'mailto:rider+tag@example.org',
    );
  });

  it.each([
    undefined,
    null,
    '',
    '-',
    '+26599****001',
    '0999xxx001',
    '+265 999…001',
    '12345',
    '+2650999000001',
    '265 999000001 ext 23',
    '+999999999999',
    '265+999000001',
  ])('leaves phone %s inert', (phone) => {
    expect(contactPhone(phone)).toBeNull();
  });

  it.each([
    undefined,
    null,
    '',
    'a***@example.org',
    'xxx@example.org',
    'a…@example.org',
    'rider@example',
    'a..b@example.org',
    'a@example..org',
    'a@example.org?bcc=b@example.org',
    'a@-example.org',
  ])('leaves email %s inert', (email) => {
    expect(emailLink(email)).toBeNull();
  });
});
